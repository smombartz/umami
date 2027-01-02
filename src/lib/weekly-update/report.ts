import { formatInTimeZone, fromZonedTime } from 'date-fns-tz';
import { addDays, getTrendWindow, type TrendWindow } from '@/lib/trends';
import type { WebsiteTrendData } from '@/queries/sql/getWebsiteTrends';

/** Also the timezone of the schedule in vercel.json. Change them together. */
export const TIMEZONE = 'Europe/Malta';

const WEEKS = 12;
// A usual week is the median of this many weeks before the reported one
const USUAL_WEEKS = 4;
// Below this, a handful of visitors looks like a big swing
export const MIN_VISITORS = 10;
export const MIN_CHANGE = 25;

const TRENDS = ['up', 'new', 'down', 'steady'] as const;

export interface ReportSite {
  id: string;
  name: string;
  visitors: number;
  /** visitors in a usual week, or null for a site too new to have one */
  usual: number | null;
  /** percent off the usual week, or null when there is nothing to divide by */
  change: number | null;
  trend: (typeof TRENDS)[number];
  /** visitors per week, or null for weeks before the site was added */
  values: (number | null)[];
}

export interface WeeklyReport {
  /** the Monday of each week, YYYY-MM-DD, oldest first. The last one is the reported week. */
  dates: string[];
  visitors: number;
  usual: number;
  change: number | null;
  /** sites with enough visitors to judge */
  sites: ReportSite[];
  small: ReportSite[];
  /** small sites that had visitors before, but none in the reported week */
  silent: ReportSite[];
}

/** The Monday of the last week that is over. */
export function getLastFullWeek(now: Date = new Date()) {
  return getTrendWindow('year', TIMEZONE, now).dates.at(-2);
}

/** The full weeks a report covers, ending with the given one. */
export function getReportWindow(week: string): TrendWindow {
  const dates = Array.from({ length: WEEKS }, (_, index) => addDays(week, (index - WEEKS + 1) * 7));
  const startDate = fromZonedTime(`${dates[0]}T00:00:00`, TIMEZONE);

  return {
    unit: 'week',
    dates,
    startDate,
    endDate: fromZonedTime(`${addDays(week, 7)}T00:00:00`, TIMEZONE),
    // The report compares weeks within the window, so the period before it is empty
    previousStart: startDate,
    previousEnd: startDate,
  };
}

function getMedian(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);

  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

function compare(values: number[]) {
  const visitors = values.at(-1);
  const usual = getMedian(values.slice(-USUAL_WEEKS - 1, -1));

  return { visitors, usual, change: usual ? Math.round((visitors / usual - 1) * 100) : null };
}

function getTrend({ visitors, change }: { visitors: number; change: number | null }) {
  if (change === null) {
    return visitors > 0 ? 'up' : 'steady';
  }

  if (Math.abs(change) < MIN_CHANGE) {
    return 'steady';
  }

  return change > 0 ? 'up' : 'down';
}

export function buildReport(
  websites: { id: string; name: string; createdAt: string | Date | null }[],
  dates: string[],
  data: Record<string, WebsiteTrendData>,
): WeeklyReport {
  const weeks = websites.map(({ id }) => data[id]?.values ?? dates.map(() => 0));

  const sites = websites
    .map(({ id, name, createdAt }, index): ReportSite => {
      const values = weeks[index];
      const stats = compare(values);
      const addedOn = formatInTimeZone(createdAt ?? 0, TIMEZONE, 'yyyy-MM-dd');
      const isNew = addedOn > dates.at(-USUAL_WEEKS - 1);
      // The week the site was added in, or its first visit if that is older
      const firstVisit = values.findIndex(value => value > 0);
      const added = dates.findLastIndex(date => date <= addedOn);
      const first = firstVisit < 0 ? added : Math.min(added, firstVisit);

      return {
        id,
        name,
        ...stats,
        ...(isNew && { usual: null, change: null }),
        trend: isNew ? 'new' : getTrend(stats),
        values: values.map((value, week) => (week < first ? null : value)),
      };
    })
    .sort((a, b) => b.visitors - a.visitors || a.name.localeCompare(b.name));

  const isBig = ({ visitors, usual }: ReportSite) => Math.max(visitors, usual ?? 0) >= MIN_VISITORS;

  return {
    dates,
    ...compare(dates.map((_, week) => weeks.reduce((sum, values) => sum + values[week], 0))),
    sites: TRENDS.flatMap(trend => sites.filter(site => site.trend === trend && isBig(site))),
    small: sites.filter(site => !isBig(site) && site.visitors > 0),
    silent: sites.filter(
      site =>
        !isBig(site) &&
        site.visitors === 0 &&
        (site.trend === 'new' ? site.values.some(value => value > 0) : site.usual > 0),
    ),
  };
}
