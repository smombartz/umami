import type { WebsiteOverviewData } from '@/queries/sql/getWebsiteOverview';
import { useApi } from '../useApi';

export function useWebsiteOverviewQuery(websiteIds: string[], days: number, buckets: number) {
  const { get, useQuery } = useApi();
  const ids = [...websiteIds].sort().join(',');

  return useQuery<{ data: Record<string, WebsiteOverviewData> }>({
    queryKey: ['websites:overview', { ids, days, buckets }],
    queryFn: () => get('/websites/overview', { ids, days, buckets }),
    enabled: !!ids,
    staleTime: 60 * 1000,
  });
}
