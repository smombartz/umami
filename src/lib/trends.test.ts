import { describe, expect, it } from 'vitest';
import { getTrendWindow } from './trends';

const iso = (date: Date) => date.toISOString();

describe('getTrendWindow', () => {
  const now = new Date('2027-01-02T12:00:00Z'); // a Saturday

  it('covers the last 7 or 30 days, today included', () => {
    const week = getTrendWindow('week', 'UTC', now);
    const month = getTrendWindow('month', 'UTC', now);

    expect(week.unit).toBe('day');
    expect(week.dates).toEqual([
      '2026-12-27',
      '2026-12-28',
      '2026-12-29',
      '2026-12-30',
      '2026-12-31',
      '2027-01-01',
      '2027-01-02',
    ]);
    expect(month.unit).toBe('day');
    expect(month.dates).toHaveLength(30);
    expect(month.dates[0]).toBe('2026-12-04');
  });

  it('covers 52 weeks starting on Mondays, this week included', () => {
    const { unit, dates, previousStart, previousEnd } = getTrendWindow('year', 'UTC', now);

    expect(unit).toBe('week');
    expect(dates).toHaveLength(52);
    expect(dates.at(-1)).toBe('2026-12-28');
    expect(dates.every(date => new Date(date).getUTCDay() === 1)).toBe(true);
    expect(iso(previousStart)).toBe('2025-01-06T00:00:00.000Z');
    expect(iso(previousEnd)).toBe('2026-01-03T12:00:00.000Z');
  });

  it('puts a Sunday in the week that began the Monday before', () => {
    const { dates } = getTrendWindow('year', 'UTC', new Date('2027-01-03T12:00:00Z'));

    expect(dates.at(-1)).toBe('2026-12-28');
  });

  it('compares up to the same local time across a clock change', () => {
    // New York moved from UTC-5 to UTC-4 on 2026-03-08
    const window = getTrendWindow('week', 'America/New_York', new Date('2026-03-10T16:00:00Z'));

    expect(iso(window.startDate)).toBe('2026-03-04T05:00:00.000Z');
    expect(iso(window.endDate)).toBe('2026-03-10T16:00:00.000Z');
    expect(iso(window.previousStart)).toBe('2026-02-25T05:00:00.000Z');
    expect(iso(window.previousEnd)).toBe('2026-03-03T17:00:00.000Z');
  });

  it('uses the date where the viewer is', () => {
    const { dates } = getTrendWindow('week', 'Pacific/Auckland', now);

    expect(dates.at(-1)).toBe('2027-01-03');
  });
});
