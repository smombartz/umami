import { describe, expect, it } from 'vitest';
import { buildTrends } from './trends';

const site = (id: string, createdAt = '2026-01-01T00:00:00Z') => ({
  id,
  name: id,
  domain: `${id}.com`,
  createdAt,
});

const response = (data: Record<string, any>) => ({
  unit: 'day' as const,
  dates: ['2026-12-31', '2027-01-01', '2027-01-02'],
  previousStart: '2026-12-28T00:00:00.000Z',
  data,
});

const build = (sites: any[], data: Record<string, any>, timezone = 'UTC') =>
  buildTrends(sites, response(data), timezone);

describe('buildTrends', () => {
  it('sorts busiest first, with the change on the previous period', () => {
    const sites = build([site('a'), site('b')], {
      a: { visitors: 10, previous: 20, values: [5, 3, 2] },
      b: { visitors: 50, previous: 20, values: [10, 30, 10] },
    });

    expect(sites.map(({ id, change }) => [id, change])).toEqual([
      ['b', 150],
      ['a', -50],
    ]);
  });

  it('starts the line of a new site on the day it was added, without a change', () => {
    const [added] = build([site('a', '2027-01-01T15:00:00Z')], {
      a: { visitors: 5, previous: 1, values: [0, 0, 5] },
    });

    expect(added.values).toEqual([null, 0, 5]);
    expect(added.change).toBeNull();
  });

  it('uses the date where the viewer is for the day a site was added', () => {
    const [added] = build(
      [site('a', '2027-01-01T15:00:00Z')],
      { a: { visitors: 5, previous: 0, values: [0, 0, 5] } },
      'Pacific/Auckland',
    );

    expect(added.values).toEqual([null, null, 5]);
  });

  it('still draws visits recorded before the site was added', () => {
    const [imported] = build([site('a', '2027-01-02T00:00:00Z')], {
      a: { visitors: 9, previous: 0, values: [0, 4, 5] },
    });

    expect(imported.values).toEqual([null, 4, 5]);
  });

  it('draws one point for a site added today', () => {
    const [added] = build([site('a', '2027-01-02T09:00:00Z')], {
      a: { visitors: 0, previous: 0, values: [0, 0, 0] },
    });

    expect(added.values).toEqual([null, null, 0]);
  });

  it('draws a flat line for a site without visitors or data', () => {
    const sites = build([site('b'), site('a')], {
      a: { visitors: 0, previous: 0, values: [0, 0, 0] },
    });

    expect(sites.map(({ id, values, change }) => [id, values, change])).toEqual([
      ['a', [0, 0, 0], null],
      ['b', [0, 0, 0], null],
    ]);
  });

  it('returns nothing until the numbers are loaded', () => {
    expect(buildTrends([site('a')], undefined, 'UTC')).toEqual([]);
  });
});
