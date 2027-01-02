import type { TrendPeriod } from '@/lib/trends';
import type { WebsiteTrendData } from '@/queries/sql/getWebsiteTrends';
import { useApi } from '../useApi';
import { useTimezone } from '../useTimezone';

export interface WebsiteTrendsResponse {
  unit: 'day' | 'week';
  dates: string[];
  previousStart: string;
  data: Record<string, WebsiteTrendData>;
}

export function useWebsiteTrendsQuery(websiteIds: string[], period: TrendPeriod) {
  const { get, useQuery } = useApi();
  const { timezone: userTimezone, canonicalizeTimezone } = useTimezone();
  const timezone = canonicalizeTimezone(userTimezone);
  const ids = [...websiteIds].sort().join(',');

  return useQuery<WebsiteTrendsResponse>({
    queryKey: ['websites:trends', { ids, period, timezone }],
    queryFn: () => get('/websites/trends', { ids, period, timezone }),
    enabled: !!ids,
    staleTime: 60 * 1000,
  });
}
