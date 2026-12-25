import { EVENT_TYPE } from '@/lib/constants';
import { CLICKHOUSE, notImplemented, PRISMA, runQuery } from '@/lib/db';
import prisma from '@/lib/prisma';

const FUNCTION_NAME = 'getWebsiteOverview';

interface OverviewRow {
  websiteId: string;
  isCurrent: boolean;
  isTotal: boolean;
  bucket: number | null;
  visitors: number;
}

export interface WebsiteOverviewData {
  visitors: number;
  previous: number;
  /** visitors per equal slice of the window, oldest first */
  values: number[];
}

/**
 * Visitors for many websites in one window, in the equally long window before it, and
 * split into equal slices for a trend line. Visitors are distinct sessions, the same
 * definition as getWebsiteStats and getWebsiteListCharts.
 *
 * Slices are measured from the window's start rather than aligned to calendar days, so
 * the last one is always complete and the trend never ends in a false dip.
 */
export async function getWebsiteOverview(
  websiteIds: string[],
  options: { startDate: Date; endDate: Date; buckets: number },
): Promise<Record<string, WebsiteOverviewData>> {
  if (!websiteIds.length) {
    return {};
  }

  return runQuery({
    [PRISMA]: () => relationalQuery(websiteIds, options),
    [CLICKHOUSE]: () => notImplemented(),
  });
}

async function relationalQuery(
  websiteIds: string[],
  { startDate, endDate, buckets }: { startDate: Date; endDate: Date; buckets: number },
) {
  const duration = endDate.getTime() - startDate.getTime();
  const previousDate = new Date(startDate.getTime() - duration);
  const bucketSeconds = duration / 1000 / buckets;

  const rows: OverviewRow[] = await prisma.rawQuery(
    `
    select
      "websiteId",
      "isCurrent",
      grouping(bucket) = 1 as "isTotal",
      bucket,
      count(distinct session_id) as visitors
    from (
      select
        website_event.website_id as "websiteId",
        website_event.session_id,
        website_event.created_at >= {{startDate}} as "isCurrent",
        case when website_event.created_at >= {{startDate}} then
          floor(extract(epoch from (website_event.created_at - {{startDate}})) / ${bucketSeconds})::int
        end as bucket
      from website_event
      where website_event.website_id = any({{websiteIds}}::uuid[])
        and website_event.event_type NOT IN (${EVENT_TYPE.customEvent}, ${EVENT_TYPE.performance})
        and website_event.created_at >= {{previousDate}}
        and website_event.created_at < {{endDate}}
    ) as events
    group by grouping sets (("websiteId", "isCurrent"), ("websiteId", "isCurrent", bucket))
    `,
    { websiteIds, startDate, endDate, previousDate },
    FUNCTION_NAME,
  );

  return formatOverview(rows, websiteIds, buckets);
}

export function formatOverview(rows: OverviewRow[], websiteIds: string[], buckets: number) {
  const result: Record<string, WebsiteOverviewData> = Object.fromEntries(
    websiteIds.map(id => [
      id,
      { visitors: 0, previous: 0, values: Array.from({ length: buckets }, () => 0) },
    ]),
  );

  rows.forEach(({ websiteId, isCurrent, isTotal, bucket, visitors }) => {
    const site = result[websiteId];

    if (!site) {
      return;
    }

    if (isTotal) {
      site[isCurrent ? 'visitors' : 'previous'] = Number(visitors);
    } else if (bucket !== null && Number(bucket) < buckets) {
      site.values[Number(bucket)] = Number(visitors);
    }
  });

  return result;
}
