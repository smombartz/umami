'use client';
import { Column, Heading, Row } from '@umami/react-zen';
import { useMemo, useState } from 'react';
import { Change } from '@/app/(main)/overview/OverviewPage';
import { Favicon } from '@/components/common/Favicon';
import Link from '@/components/common/Link';
import { LoadingPanel } from '@/components/common/LoadingPanel';
import { PageBody } from '@/components/common/PageBody';
import { useMessages, useTimezone, useUserWebsitesQuery } from '@/components/hooks';
import { useWebsiteTrendsQuery } from '@/components/hooks/queries/useWebsiteTrendsQuery';
import { FilterButtons } from '@/components/input/FilterButtons';
import type { TrendPeriod } from '@/lib/trends';
import { TrendChart } from './TrendChart';
import styles from './TrendsPage.module.css';
import { buildTrends } from './trends';

const MAX_WEBSITES = 100; // /websites/trends caps ids at 100

const PERIODS: { id: TrendPeriod; label: string }[] = [
  { id: 'week', label: 'Week' },
  { id: 'month', label: 'Month' },
  { id: 'year', label: 'Year' },
];

/** One full-width visitors graph per website for the last week, month or year. */
export function TrendsPage() {
  const { t, labels } = useMessages();
  const { timezone, canonicalizeTimezone } = useTimezone();
  const [period, setPeriod] = useState<TrendPeriod>('month');

  // includeTeams adds websites owned by teams the user owns or manages
  const websitesQuery = useUserWebsitesQuery({}, { pageSize: MAX_WEBSITES, includeTeams: true });
  const websites = useMemo(() => websitesQuery.data?.data ?? [], [websitesQuery.data]);
  const websiteIds = useMemo(() => websites.map((w: any) => w.id), [websites]);
  const trendsQuery = useWebsiteTrendsQuery(websiteIds, period);
  const trends = trendsQuery.data;

  const sites = useMemo(
    () => buildTrends(websites, trends, canonicalizeTimezone(timezone)),
    [websites, trends, timezone],
  );

  return (
    <PageBody maxWidth="100%">
      <Column gap="5" paddingY="4">
        <Row alignItems="center" justifyContent="space-between" gap="3" wrap="wrap">
          <Heading size="xl">Trends</Heading>
          <FilterButtons
            items={PERIODS}
            value={period}
            onChange={value => setPeriod(value as TrendPeriod)}
          />
        </Row>
        <LoadingPanel
          data={sites}
          isLoading={websitesQuery.isLoading || trendsQuery.isLoading}
          error={websitesQuery.error || trendsQuery.error}
          minHeight="200px"
        >
          <ul className={styles.list}>
            {sites.map(site => (
              <li key={site.id} className={styles.site}>
                <div className={styles.header}>
                  <Favicon domain={site.domain} />
                  <Link href={`/websites/${site.id}`} className={styles.name} title={site.name}>
                    {site.name}
                  </Link>
                  <span className={styles.visitors}>
                    {site.visitors.toLocaleString()} {t(labels.visitors).toLocaleLowerCase()}
                  </span>
                  <Change value={site.change} />
                </div>
                <TrendChart dates={trends.dates} values={site.values} unit={trends.unit} />
              </li>
            ))}
          </ul>
        </LoadingPanel>
      </Column>
    </PageBody>
  );
}
