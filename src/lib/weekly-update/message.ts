import { addDays } from '@/lib/trends';
import { MIN_CHANGE, MIN_VISITORS, type ReportSite, type WeeklyReport } from './report';

const ARROWS = { up: '▲ ', down: '▼ ', new: '', steady: '' };

const formatNumber = (value: number) => Math.round(value).toLocaleString('en-US');

// Slack reads <, > and & as markup, and | as the end of a link's address
const escapeText = (text: string) =>
  text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('|', '¦');

const section = (text: string) => ({ type: 'section', text: { type: 'mrkdwn', text } });

function getHeadline({ visitors, change }: WeeklyReport) {
  const count = `${formatNumber(visitors)} ${visitors === 1 ? 'visitor' : 'visitors'}`;

  if (change === null) {
    return `📊 ${count}`;
  }

  if (change === 0) {
    return `📊 ${count}, same as usual`;
  }

  const emoji = Math.abs(change) < MIN_CHANGE ? '📊' : change > 0 ? '📈' : '📉';

  return `${emoji} ${count}, ${Math.abs(change)}% ${change > 0 ? 'above' : 'below'} usual`;
}

export function formatDay(date: string) {
  return new Date(date).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
}

/** Such as "Dec 21–27" or "Dec 28 – Jan 3" */
function formatWeek(week: string) {
  const [start, end] = [formatDay(week), formatDay(addDays(week, 6))];
  const [month, day] = end.split(' ');

  return start.startsWith(month) ? `${start}–${day}` : `${start} – ${end}`;
}

/** The Slack message for a report, as an incoming webhook takes it. */
export function buildMessage(
  report: WeeklyReport,
  { baseUrl, imageUrl }: { baseUrl: string; imageUrl?: string },
) {
  const headline = getHeadline(report);
  const link = ({ id, name }: ReportSite) => `<${baseUrl}/websites/${id}|${escapeText(name)}>`;

  const compareToUsual = ({ trend, usual }: ReportSite) => {
    if (trend === 'new') {
      return 'new';
    }

    return trend === 'steady' ? 'about as usual' : `usually ${formatNumber(usual)}`;
  };

  const lines = report.sites.map(
    site =>
      `• ${ARROWS[site.trend]}*${link(site)}* ${formatNumber(site.visitors)}, ${compareToUsual(site)}`,
  );

  const small = report.small.map(
    site => `${link(site)} ${site.visitors}${site.trend === 'new' ? ' (new)' : ''}`,
  );
  const silent = report.silent.map(
    site =>
      `${link(site)} (${site.trend === 'new' ? 'new' : `usually ${formatNumber(site.usual)}`})`,
  );
  const rest = [
    small.length && `*Under ${MIN_VISITORS} visitors:* ${small.join(', ')}`,
    silent.length && `*No visitors:* ${silent.join(', ')}`,
  ].filter(Boolean);

  return {
    // Notifications show this instead of the blocks
    text: headline,
    unfurl_links: false,
    unfurl_media: false,
    blocks: [
      { type: 'header', text: { type: 'plain_text', text: headline } },
      {
        type: 'context',
        elements: [{ type: 'mrkdwn', text: `${formatWeek(report.dates.at(-1))}, all sites` }],
      },
      ...(lines.length ? [section(lines.join('\n'))] : []),
      ...(rest.length ? [section(rest.join('\n'))] : []),
      ...(imageUrl
        ? [
            {
              type: 'image',
              image_url: imageUrl,
              alt_text: 'Visitors per week for each site, over the last 12 weeks',
            },
          ]
        : []),
      section(`*<${baseUrl}/trends|See all trends>*`),
    ],
  };
}
