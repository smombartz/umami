import { addDays } from '@/lib/trends';
import { formatDay } from '@/lib/weekly-update/message';
import type { ReportSite } from '@/lib/weekly-update/report';

const MAX_SITES = 8;
const WIDTH = 1200;
const PADDING = 48;
const GAP = 56;
const ROW_HEIGHT = 300;
const FOOTER_HEIGHT = 50;
const GRAPH_WIDTH = (WIDTH - 2 * PADDING - GAP) / 2;
const GRAPH_HEIGHT = 150;
// Room around the plot, so lines and the dot at its edges show whole
const INSET = 10;

const LINE = '#257de0';
const ARROWS = {
  up: { color: '#008a17', path: 'M0 20h22L11 0z' },
  down: { color: '#d03232', path: 'M0 0h22L11 20z' },
};

/** The sites that get a graph, busiest first */
export function getGraphSites(sites: ReportSite[]) {
  return [...sites].sort((a, b) => b.visitors - a.visitors).slice(0, MAX_SITES);
}

export function getImageSize(sites: ReportSite[]) {
  const rows = Math.ceil(getGraphSites(sites).length / 2);

  return { width: WIDTH, height: 2 * PADDING + rows * ROW_HEIGHT + FOOTER_HEIGHT };
}

function Graph({ values, usual }: ReportSite) {
  const max = Math.max(1, usual ?? 0, ...values);
  const x = (index: number) =>
    INSET + (index * (GRAPH_WIDTH - 2 * INSET)) / Math.max(1, values.length - 1);
  const y = (value: number) => GRAPH_HEIGHT - INSET - (value / max) * (GRAPH_HEIGHT - 2 * INSET);
  const points = values.flatMap((value, index) =>
    value === null ? [] : [`${x(index)} ${y(value)}`],
  );
  const bottom = y(0);

  return (
    <svg width={GRAPH_WIDTH} height={GRAPH_HEIGHT} viewBox={`0 0 ${GRAPH_WIDTH} ${GRAPH_HEIGHT}`}>
      <path d={`M0 ${bottom}H${GRAPH_WIDTH}`} stroke="#dcdcdc" strokeWidth={2} />
      {usual !== null && (
        <path
          d={`M0 ${y(usual)}H${GRAPH_WIDTH}`}
          stroke="#a8a8a8"
          strokeWidth={2.5}
          strokeDasharray="4 8"
        />
      )}
      <path
        d={`M${points.join('L')}`}
        fill="none"
        stroke={LINE}
        strokeWidth={5}
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      <circle cx={x(values.length - 1)} cy={y(values.at(-1) ?? 0)} r={INSET} fill={LINE} />
    </svg>
  );
}

function Site(site: ReportSite) {
  const { name, visitors, change, trend } = site;
  const arrow = change ? ARROWS[change > 0 ? 'up' : 'down'] : null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', width: GRAPH_WIDTH }}>
      <div style={{ display: 'block', fontSize: 30, fontWeight: 700, lineClamp: 1 }}>{name}</div>
      <div style={{ display: 'flex', alignItems: 'center', height: 64, marginBottom: 8 }}>
        <div style={{ fontSize: 48, fontWeight: 700, marginRight: 16 }}>
          {visitors.toLocaleString('en-US')}
        </div>
        {arrow && (
          <svg width={22} height={20} viewBox="0 0 22 20" style={{ marginRight: 8 }}>
            <path d={arrow.path} fill={arrow.color} />
          </svg>
        )}
        <div style={{ fontSize: 30, color: '#444444' }}>
          {trend === 'new' ? 'new' : change === null ? '' : `${Math.abs(change)}%`}
        </div>
      </div>
      <Graph {...site} />
    </div>
  );
}

/** One small graph per site, each on its own scale. Drawn by ImageResponse, not by a browser. */
export function WeeklyImage({ sites, dates }: { sites: ReportSite[]; dates: string[] }) {
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        width: '100%',
        height: '100%',
        padding: PADDING,
        backgroundColor: '#ffffff',
        color: '#191919',
        fontFamily: 'Geist',
      }}
    >
      <div style={{ display: 'flex', flexWrap: 'wrap', columnGap: GAP }}>
        {getGraphSites(sites).map(site => (
          <div key={site.id} style={{ display: 'flex', height: ROW_HEIGHT }}>
            <Site {...site} />
          </div>
        ))}
      </div>
      <div style={{ fontSize: 26, color: '#666666' }}>
        {`Visitors per week, ${formatDay(dates[0])} – ${formatDay(addDays(dates.at(-1), 6))}. Dotted line = usual week. Each graph has its own scale.`}
      </div>
    </div>
  );
}
