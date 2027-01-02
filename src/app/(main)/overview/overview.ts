import type { WebsiteOverviewData } from '@/queries/sql/getWebsiteOverview';

const DAY_MS = 86_400_000;

export const PERIODS = [
  { id: '1', label: '24h', buckets: 12 },
  { id: '7', label: '7d', buckets: 7 },
  { id: '30', label: '30d', buckets: 30 },
  { id: '90', label: '90d', buckets: 13 },
  { id: '365', label: '1y', buckets: 12 },
];

export const DEFAULT_PERIOD = '7';

export interface OverviewSite extends WebsiteOverviewData {
  id: string;
  name: string;
  domain: string;
  /** percent change on the previous period, or null when there is nothing fair to compare with */
  change: number | null;
}

export function getChange(visitors: number, previous: number) {
  return previous > 0 ? Math.round(((visitors - previous) / previous) * 100) : null;
}

/**
 * Joins websites with their numbers, busiest first. A website added after the previous
 * period began was only partly measured in it, so it gets no change and is left out of
 * the total's change too; otherwise new sites would always look like huge growth.
 */
export function buildOverview(
  websites: { id: string; name: string; domain: string; createdAt: string | Date }[],
  stats: Record<string, WebsiteOverviewData>,
  days: number,
  now = Date.now(),
) {
  const previousStart = now - 2 * days * DAY_MS;
  let visitors = 0;
  let comparableVisitors = 0;
  let comparablePrevious = 0;

  const sites: OverviewSite[] = websites.map(({ id, name, domain, createdAt }) => {
    const data = stats[id] ?? { visitors: 0, previous: 0, values: [] };
    const isComparable = new Date(createdAt).getTime() <= previousStart;

    visitors += data.visitors;

    if (isComparable) {
      comparableVisitors += data.visitors;
      comparablePrevious += data.previous;
    }

    return {
      id,
      name,
      domain,
      ...data,
      change: isComparable ? getChange(data.visitors, data.previous) : null,
    };
  });

  sites.sort((a, b) => b.visitors - a.visitors || a.name.localeCompare(b.name));

  return { sites, visitors, change: getChange(comparableVisitors, comparablePrevious) };
}
