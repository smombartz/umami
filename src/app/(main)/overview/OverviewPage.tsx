'use client';
import { Column, Heading, Row, Text } from '@umami/react-zen';
import { useMemo, useState } from 'react';
import { WebsiteSparkline } from '@/app/(main)/websites/WebsiteSparkline';
import { Favicon } from '@/components/common/Favicon';
import Link from '@/components/common/Link';
import { LoadingPanel } from '@/components/common/LoadingPanel';
import { PageBody } from '@/components/common/PageBody';
import { useMessages, useUserWebsitesQuery } from '@/components/hooks';
import { useWebsiteOverviewQuery } from '@/components/hooks/queries/useWebsiteOverviewQuery';
import { FilterButtons } from '@/components/input/FilterButtons';
import { formatLongNumber } from '@/lib/format';
import styles from './OverviewPage.module.css';
import { buildOverview, DEFAULT_PERIOD, PERIODS } from './overview';

const MAX_WEBSITES = 100; // /websites/overview caps ids at 100

/** Every website with its visitors and trend for one period. Tap a row for the details. */
export function OverviewPage() {
  const { t, labels } = useMessages();
  const [periodId, setPeriodId] = useState(DEFAULT_PERIOD);
  const period = PERIODS.find(({ id }) => id === periodId) ?? PERIODS[0];
  const days = Number(period.id);

  // includeTeams adds websites owned by teams the user owns or manages
  const websitesQuery = useUserWebsitesQuery({}, { pageSize: MAX_WEBSITES, includeTeams: true });
  const websites = useMemo(() => websitesQuery.data?.data ?? [], [websitesQuery.data]);
  const websiteIds = useMemo(() => websites.map((w: any) => w.id), [websites]);
  const overviewQuery = useWebsiteOverviewQuery(websiteIds, days, period.buckets);

  const { sites, visitors, change } = useMemo(
    () => buildOverview(websites, overviewQuery.data?.data ?? {}, days),
    [websites, overviewQuery.data, days],
  );

  return (
    <PageBody maxWidth="800px">
      <Column gap="5" paddingY="4">
        <Row alignItems="center" justifyContent="space-between" gap="3" wrap="wrap">
          <Heading size="xl">{t(labels.overview)}</Heading>
          <FilterButtons items={PERIODS} value={periodId} onChange={setPeriodId} />
        </Row>
        <LoadingPanel
          data={sites}
          isLoading={websitesQuery.isLoading || overviewQuery.isLoading}
          error={websitesQuery.error || overviewQuery.error}
          minHeight="200px"
        >
          <Column gap="1">
            <span className={styles.total}>{visitors.toLocaleString()}</span>
            <Row gap="2" alignItems="center">
              <Text color="muted">{t(labels.visitors)}</Text>
              {change !== null && (
                <>
                  <Change value={change} />
                  <Text color="muted" size="sm">
                    vs previous {period.label}
                  </Text>
                </>
              )}
            </Row>
          </Column>
          <ul className={styles.list}>
            {sites.map(site => (
              <li key={site.id}>
                <Link href={`/websites/${site.id}`} className={styles.row}>
                  <Favicon domain={site.domain} />
                  <span className={styles.name} title={site.name}>
                    {site.name}
                  </span>
                  <WebsiteSparkline values={site.values} total={site.visitors} />
                  <span className={styles.visitors}>{formatLongNumber(site.visitors)}</span>
                  <Change value={site.change} />
                </Link>
              </li>
            ))}
          </ul>
        </LoadingPanel>
      </Column>
    </PageBody>
  );
}

export function Change({ value }: { value: number | null }) {
  if (!value) {
    return <span className={`${styles.change} ${styles.flat}`}>{value === null ? '–' : '0%'}</span>;
  }

  return (
    <span className={`${styles.change} ${value > 0 ? styles.up : styles.down}`}>
      {value > 0 ? '↑' : '↓'} {formatLongNumber(Math.abs(value))}%
    </span>
  );
}
