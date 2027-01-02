import { EVENT_TYPE } from '@/lib/constants';
import { CLICKHOUSE, notImplemented, PRISMA, runQuery } from '@/lib/db';
import prisma from '@/lib/prisma';
import type { TrendWindow } from '@/lib/trends';

const FUNCTION_NAME = 'getWebsiteTrends';

// Same rules as the "Humans (no datacenter)" segment, which scripts/add-human-segments.py in
// the umami-ops repo writes to every website. Keep the two in step.
const EXCLUDED_CITIES = [
  'Boardman',
  'Ashburn',
  'Dulles Town Center',
  'Centreville',
  'Council Bluffs',
  'Des Moines',
  'Santa Clara',
];
const EXCLUDED_COUNTRIES = ['HK', 'SG', 'CN'];

interface TrendRow {
  websiteId: string;
  isCurrent: boolean;
  isTotal: boolean;
  date: string | null;
  visitors: number;
}

export interface WebsiteTrendData {
  visitors: number;
  previous: number;
  /** visitors per date of the window, oldest first */
  values: number[];
}

/**
 * Visitors for many websites per calendar day or week, over the whole window, and over the
 * window before it. Visitors are distinct sessions, as in getWebsiteStats, minus known
 * data-center traffic. Sessions without a location are kept.
 */
export async function getWebsiteTrends(
  websiteIds: string[],
  window: TrendWindow,
  timezone: string,
): Promise<Record<string, WebsiteTrendData>> {
  if (!websiteIds.length) {
    return {};
  }

  return runQuery({
    [PRISMA]: () => relationalQuery(websiteIds, window, timezone),
    [CLICKHOUSE]: () => notImplemented(),
  });
}

async function relationalQuery(
  websiteIds: string[],
  { unit, dates, startDate, endDate, previousStart, previousEnd }: TrendWindow,
  timezone: string,
) {
  const rows: TrendRow[] = await prisma.rawQuery(
    `
    select
      "websiteId",
      "isCurrent",
      grouping("date") = 1 as "isTotal",
      "date",
      count(distinct session_id) as visitors
    from (
      select
        website_event.website_id as "websiteId",
        website_event.session_id,
        website_event.created_at >= {{startDate}} as "isCurrent",
        case when website_event.created_at >= {{startDate}} then
          to_char(
            date_trunc('${unit}', website_event.created_at at time zone {{timezone::text}}),
            'YYYY-MM-DD'
          )
        end as "date"
      from website_event
      left join session on session.session_id = website_event.session_id
      where website_event.website_id = any({{websiteIds}}::uuid[])
        and website_event.event_type NOT IN (${EVENT_TYPE.customEvent}, ${EVENT_TYPE.performance})
        and (
          (website_event.created_at >= {{startDate}} and website_event.created_at < {{endDate}})
          or (
            website_event.created_at >= {{previousStart}}
            and website_event.created_at < {{previousEnd}}
          )
        )
        and (session.country is null or session.country::text <> all({{countries}}::text[]))
        and (session.city is null or session.city <> all({{cities}}::text[]))
    ) as events
    group by grouping sets (("websiteId", "isCurrent"), ("websiteId", "isCurrent", "date"))
    `,
    {
      websiteIds,
      timezone,
      startDate,
      endDate,
      previousStart,
      previousEnd,
      countries: EXCLUDED_COUNTRIES,
      cities: EXCLUDED_CITIES,
    },
    FUNCTION_NAME,
  );

  return formatTrends(rows, websiteIds, dates);
}

export function formatTrends(rows: TrendRow[], websiteIds: string[], dates: string[]) {
  const indexes = new Map(dates.map((date, index) => [date, index]));
  const result: Record<string, WebsiteTrendData> = Object.fromEntries(
    websiteIds.map(id => [id, { visitors: 0, previous: 0, values: dates.map(() => 0) }]),
  );

  rows.forEach(({ websiteId, isCurrent, isTotal, date, visitors }) => {
    const site = result[websiteId];

    if (!site) {
      return;
    }

    if (isTotal) {
      site[isCurrent ? 'visitors' : 'previous'] = Number(visitors);
    } else if (date !== null && indexes.has(date)) {
      site.values[indexes.get(date)] = Number(visitors);
    }
  });

  return result;
}
