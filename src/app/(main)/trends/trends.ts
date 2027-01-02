import { formatInTimeZone } from 'date-fns-tz';
import { getChange } from '@/app/(main)/overview/overview';
import type { WebsiteTrendsResponse } from '@/components/hooks/queries/useWebsiteTrendsQuery';

export interface TrendSite {
  id: string;
  name: string;
  domain: string;
  visitors: number;
  /** percent change on the previous period, or null when there is nothing fair to compare with */
  change: number | null;
  /** visitors per date, or null for dates before the site was added */
  values: (number | null)[];
}

/** Joins websites with their numbers, busiest first. */
export function buildTrends(
  websites: { id: string; name: string; domain: string; createdAt: string | Date }[],
  response: WebsiteTrendsResponse | undefined,
  timezone: string,
): TrendSite[] {
  if (!response) {
    return [];
  }

  const { dates, previousStart, data } = response;

  const sites = websites.map(({ id, name, domain, createdAt }) => {
    const { visitors, previous, values } = data[id] ?? {
      visitors: 0,
      previous: 0,
      values: dates.map(() => 0),
    };
    const addedOn = formatInTimeZone(createdAt, timezone, 'yyyy-MM-dd');
    // The point that contains the day the site was added. Imported visits can be older.
    const addedIndex = dates.findLastIndex(date => date <= addedOn);
    const firstVisitIndex = values.findIndex(value => value > 0);
    const firstIndex = firstVisitIndex < 0 ? addedIndex : Math.min(addedIndex, firstVisitIndex);
    const isComparable = new Date(createdAt) <= new Date(previousStart);

    return {
      id,
      name,
      domain,
      visitors,
      change: isComparable ? getChange(visitors, previous) : null,
      values: values.map((value, index) => (index < firstIndex ? null : value)),
    };
  });

  return sites.sort((a, b) => b.visitors - a.visitors || a.name.localeCompare(b.name));
}
