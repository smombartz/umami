import { z } from 'zod';
import { parseRequest } from '@/lib/request';
import { json, unauthorized } from '@/lib/response';
import { timezoneParam } from '@/lib/schema';
import { getTrendWindow, TREND_PERIODS } from '@/lib/trends';
import { canViewBatchWebsites } from '@/permissions/website';
import { getWebsiteTrends } from '@/queries/sql/getWebsiteTrends';

const schema = z.object({
  ids: z
    .string()
    .transform(value =>
      value
        .split(',')
        .map(item => item.trim())
        .filter(Boolean),
    )
    .pipe(z.array(z.uuid()).min(1).max(100)),
  period: z.enum(TREND_PERIODS),
  timezone: timezoneParam,
});

export async function GET(request: Request) {
  const { auth, query, error } = await parseRequest(request, schema);

  if (error) {
    return error();
  }

  // Signed-in users only. canViewBatchWebsites accepts any share of a website without checking
  // which sections it allows, so the share token must never reach it.
  if (!auth?.user) {
    return unauthorized();
  }

  const websiteIds = await canViewBatchWebsites({ user: auth.user }, query.ids);
  const window = getTrendWindow(query.period, query.timezone);
  const data = await getWebsiteTrends(websiteIds, window, query.timezone);

  return json({
    unit: window.unit,
    dates: window.dates,
    previousStart: window.previousStart,
    data,
  });
}
