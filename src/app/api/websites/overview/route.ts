import { z } from 'zod';
import { parseRequest } from '@/lib/request';
import { json, unauthorized } from '@/lib/response';
import { canViewBatchWebsites } from '@/permissions/website';
import { getWebsiteOverview } from '@/queries/sql/getWebsiteOverview';

const DAY_MS = 86_400_000;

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
  days: z.coerce.number().int().min(1).max(1095),
  buckets: z.coerce.number().int().min(2).max(100),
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
  const endDate = new Date();
  const startDate = new Date(endDate.getTime() - query.days * DAY_MS);

  const data = await getWebsiteOverview(websiteIds, {
    startDate,
    endDate,
    buckets: query.buckets,
  });

  return json({ data });
}
