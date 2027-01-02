import { formatInTimeZone, fromZonedTime } from 'date-fns-tz';

const DAY_MS = 86_400_000;

export const TREND_PERIODS = ['week', 'month', 'year'] as const;

export type TrendPeriod = (typeof TREND_PERIODS)[number];

export interface TrendWindow {
  unit: 'day' | 'week';
  /** first day of each point, YYYY-MM-DD in the viewer's timezone, oldest first */
  dates: string[];
  startDate: Date;
  endDate: Date;
  previousStart: Date;
  previousEnd: Date;
}

const SHAPES: Record<TrendPeriod, { unit: 'day' | 'week'; count: number }> = {
  week: { unit: 'day', count: 7 },
  month: { unit: 'day', count: 30 },
  year: { unit: 'week', count: 52 },
};

// Dates are moved as plain calendar dates, so neither clock changes nor the server's own
// timezone can shift them.
export function addDays(date: string, days: number) {
  return new Date(Date.parse(date) + days * DAY_MS).toISOString().slice(0, 10);
}

/**
 * The calendar days or weeks (from Monday) a trend covers, ending with the current one, and
 * the equally long period before it. That one stops at the same local time of day as now, so
 * an unfinished day is compared with an equally unfinished one.
 */
export function getTrendWindow(
  period: TrendPeriod,
  timezone: string,
  now: Date = new Date(),
): TrendWindow {
  const { unit, count } = SHAPES[period];
  const unitDays = unit === 'week' ? 7 : 1;
  const today = formatInTimeZone(now, timezone, 'yyyy-MM-dd');
  const time = formatInTimeZone(now, timezone, 'HH:mm:ss.SSS');
  const daysSinceMonday = (new Date(today).getUTCDay() + 6) % 7;
  const lastDate = unit === 'week' ? addDays(today, -daysSinceMonday) : today;
  const dates = Array.from({ length: count }, (_, index) =>
    addDays(lastDate, (index - count + 1) * unitDays),
  );
  const periodDays = count * unitDays;

  return {
    unit,
    dates,
    startDate: fromZonedTime(`${dates[0]}T00:00:00`, timezone),
    endDate: now,
    previousStart: fromZonedTime(`${addDays(dates[0], -periodDays)}T00:00:00`, timezone),
    previousEnd: fromZonedTime(`${addDays(today, -periodDays)}T${time}`, timezone),
  };
}
