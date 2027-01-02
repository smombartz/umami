import { useTheme } from '@umami/react-zen';
import { useMemo } from 'react';
import { Chart } from '@/components/charts/Chart';
import { useLocale, useMessages } from '@/components/hooks';
import { renderNumberLabels } from '@/lib/charts';
import { getThemeColors } from '@/lib/colors';
import styles from './TrendsPage.module.css';

// Dates are plain calendar dates (YYYY-MM-DD), which Date reads as UTC
function formatDay(date: string, locale: string, options: Intl.DateTimeFormatOptions) {
  return new Intl.DateTimeFormat(locale, { ...options, timeZone: 'UTC' }).format(new Date(date));
}

/** One site's visitors as a line on its own scale. The unfinished last day or week is dashed. */
export function TrendChart({
  dates,
  values,
  unit,
}: {
  dates: string[];
  values: (number | null)[];
  unit: 'day' | 'week';
}) {
  const { theme } = useTheme();
  const { locale } = useLocale();
  const { t, labels } = useMessages();
  const { colors } = useMemo(() => getThemeColors(theme), [theme]);
  const visitorsLabel = t(labels.visitors);
  const lastIndex = dates.length - 1;

  const chartData: any = useMemo(() => {
    const color = colors.chart.visitors.borderColor;
    const isSinglePoint = values.filter(value => value !== null).length === 1;

    return {
      labels: dates,
      datasets: [
        {
          label: visitorsLabel,
          data: values,
          borderColor: color,
          backgroundColor: color,
          borderWidth: 2,
          pointRadius: isSinglePoint ? 3 : 0,
          pointHoverRadius: 4,
          // Let lines and dots at 0 or at the right edge show whole
          clip: 6,
          segment: {
            borderDash: ({ p1DataIndex }: { p1DataIndex: number }) =>
              p1DataIndex === lastIndex ? [4, 4] : undefined,
          },
        },
      ],
    };
  }, [dates, values, colors, visitorsLabel, lastIndex]);

  const chartOptions: any = useMemo(
    () => ({
      interaction: { mode: 'index', intersect: false },
      layout: { padding: { right: 6 } },
      plugins: {
        // The page already says these are visitors, so Chart must not add a legend
        legend: { display: false, labels: { generateLabels: () => [] } },
        tooltip: {
          displayColors: false,
          callbacks: {
            title: ([point]: any[]) => {
              const day = formatDay(dates[point.dataIndex], locale, {
                weekday: unit === 'day' ? 'short' : undefined,
                month: 'short',
                day: 'numeric',
                year: 'numeric',
              });

              return `${unit === 'week' ? 'Week of ' : ''}${day}${
                point.dataIndex === lastIndex ? ' (so far)' : ''
              }`;
            },
            label: ({ parsed }: any) =>
              `${parsed.y.toLocaleString()} ${visitorsLabel.toLocaleLowerCase()}`,
          },
        },
      },
      scales: {
        x: {
          grid: { display: false },
          border: { color: colors.chart.line },
          ticks: {
            color: colors.chart.text,
            maxRotation: 0,
            autoSkipPadding: 16,
            callback: (index: number) =>
              formatDay(dates[index], locale, { month: 'short', day: 'numeric' }),
          },
        },
        y: {
          min: 0,
          suggestedMax: 4,
          grid: { color: colors.chart.line },
          border: { display: false },
          ticks: {
            color: colors.chart.text,
            precision: 0,
            maxTicksLimit: 5,
            callback: renderNumberLabels,
          },
        },
      },
    }),
    [dates, unit, locale, colors, visitorsLabel, lastIndex],
  );

  return (
    <Chart
      type="line"
      className={styles.chart}
      chartData={chartData}
      chartOptions={chartOptions}
      animationDuration={0}
    />
  );
}
