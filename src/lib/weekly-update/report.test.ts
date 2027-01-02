import { describe, expect, it } from 'vitest';
import { buildReport, getLastFullWeek, getReportWindow } from './report';

const { dates } = getReportWindow('2026-12-21');

// Seven weeks at the first number, the four that set the usual, then the reported week
function weeks(previous: number[], current: number) {
  return [...Array(7).fill(previous[0]), ...previous, current];
}

function build(
  sites: { id: string; values: number[]; createdAt?: string }[],
): ReturnType<typeof buildReport> {
  return buildReport(
    sites.map(({ id, createdAt = '2026-01-01T12:00:00Z' }) => ({ id, name: id, createdAt })),
    dates,
    Object.fromEntries(
      sites.map(({ id, values }) => [id, { visitors: 0, previous: 0, values }] as const),
    ),
  );
}

describe('getLastFullWeek', () => {
  it('is the week that ended the day before a Monday morning', () => {
    expect(getLastFullWeek(new Date('2026-12-28T08:00:00Z'))).toBe('2026-12-21');
  });

  it('does not count a week that still has a minute to go', () => {
    expect(getLastFullWeek(new Date('2026-12-27T22:59:00Z'))).toBe('2026-12-14');
  });

  it('turns over at midnight in Malta, not in UTC', () => {
    expect(getLastFullWeek(new Date('2026-12-27T23:00:00Z'))).toBe('2026-12-21');
  });
});

describe('getReportWindow', () => {
  it('covers 12 full weeks, each from local midnight, across a clock change', () => {
    const window = getReportWindow('2026-12-21');

    expect(window.unit).toBe('week');
    expect(window.dates).toHaveLength(12);
    expect(window.dates[0]).toBe('2026-10-05');
    expect(window.dates.at(-1)).toBe('2026-12-21');
    // Malta moved from UTC+2 to UTC+1 on 2026-10-25
    expect(window.startDate.toISOString()).toBe('2026-10-04T22:00:00.000Z');
    expect(window.endDate.toISOString()).toBe('2026-12-27T23:00:00.000Z');
  });
});

describe('buildReport', () => {
  it('compares with the median of the four weeks before, so a spike does not count', () => {
    const { sites } = build([{ id: 'a', values: weeks([7, 8, 4, 41], 16) }]);

    expect(sites[0]).toMatchObject({ visitors: 16, usual: 7.5, change: 113, trend: 'up' });
  });

  it('calls a site up or down from 25% off its usual, rounded', () => {
    const { sites } = build([
      { id: 'down', values: weeks([1000, 1000, 1000, 1000], 752) },
      { id: 'steady', values: weeks([1000, 1000, 1000, 1000], 756) },
    ]);

    expect(sites.map(({ id, trend }) => [id, trend])).toEqual([
      ['down', 'down'],
      ['steady', 'steady'],
    ]);
  });

  it('lists up, new, down and steady sites in that order, busiest first', () => {
    const { sites } = build([
      { id: 'steady', values: weeks([500, 500, 500, 500], 500) },
      { id: 'down', values: weeks([500, 500, 500, 500], 100) },
      { id: 'new', values: weeks([0, 0, 0, 0], 20), createdAt: '2026-12-22T12:00:00Z' },
      { id: 'up', values: weeks([20, 20, 20, 20], 40) },
      { id: 'up-more', values: weeks([20, 20, 20, 20], 60) },
    ]);

    expect(sites.map(({ id }) => id)).toEqual(['up-more', 'up', 'new', 'down', 'steady']);
  });

  it('lists a site with 10 visitors this week or in a usual week', () => {
    const { sites, small } = build([
      { id: 'now', values: weeks([2, 2, 2, 2], 10) },
      { id: 'before', values: weeks([10, 10, 10, 10], 0) },
      { id: 'small', values: weeks([9, 9, 9, 9], 9) },
    ]);

    expect(sites.map(({ id }) => id)).toEqual(['now', 'before']);
    expect(small.map(({ id }) => id)).toEqual(['small']);
  });

  it('names small sites that went silent, but not those that already were', () => {
    const { sites, small, silent } = build([
      { id: 'went-silent', values: weeks([8, 9, 8, 9], 0) },
      { id: 'always-silent', values: weeks([0, 0, 0, 0], 0) },
    ]);

    expect(sites).toEqual([]);
    expect(small).toEqual([]);
    expect(silent.map(({ id }) => id)).toEqual(['went-silent']);
  });

  it('names a new site that had visitors before and then none', () => {
    const { silent } = build([
      { id: 'stopped', values: weeks([0, 50, 80, 90], 0), createdAt: '2026-12-02T12:00:00Z' },
      { id: 'not-started', values: weeks([0, 0, 0, 0], 0), createdAt: '2026-12-02T12:00:00Z' },
    ]);

    expect(silent.map(({ id }) => id)).toEqual(['stopped']);
  });

  it('treats a site without a creation date as an old one', () => {
    const { sites } = buildReport([{ id: 'a', name: 'a', createdAt: null }], dates, {
      a: { visitors: 0, previous: 0, values: weeks([20, 20, 20, 20], 20) },
    });

    expect(sites[0]).toMatchObject({ trend: 'steady', usual: 20 });
  });

  it('calls a site new until it has four full weeks to compare with', () => {
    const values = weeks([5, 30, 30, 30], 30);
    const { sites } = build([
      // The four weeks before the reported one start on Monday 2026-11-23
      { id: 'new', values, createdAt: '2026-11-24T12:00:00Z' },
      { id: 'known', values, createdAt: '2026-11-23T12:00:00Z' },
    ]);
    const find = (id: string) => sites.find(site => site.id === id);

    expect(find('new')).toMatchObject({ trend: 'new', usual: null, change: null });
    expect(find('known')).toMatchObject({ trend: 'steady', usual: 30 });
  });

  it('starts the line in the week a site was added', () => {
    const { sites } = build([
      { id: 'new', values: weeks([0, 0, 0, 12], 24), createdAt: '2026-12-16T12:00:00Z' },
    ]);

    expect(sites[0].values).toEqual([...Array(10).fill(null), 12, 24]);
  });

  it('calls a site up when its usual week has no visitors, without a percentage', () => {
    const { sites } = build([{ id: 'a', values: weeks([0, 0, 0, 0], 10) }]);

    expect(sites[0]).toMatchObject({ trend: 'up', usual: 0, change: null });
  });

  it('adds up all sites, small ones included', () => {
    const report = build([
      { id: 'big', values: weeks([90, 90, 90, 90], 45) },
      { id: 'small', values: weeks([5, 5, 5, 5], 5) },
    ]);

    expect(report).toMatchObject({ visitors: 50, usual: 95, change: -47 });
  });

  it('copes with a website the query returned nothing for', () => {
    const report = buildReport([{ id: 'a', name: 'a', createdAt: '2026-01-01' }], dates, {});

    expect(report).toMatchObject({ visitors: 0, usual: 0, change: null, sites: [], silent: [] });
  });
});
