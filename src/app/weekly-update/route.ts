import { json, serverError, unauthorized } from '@/lib/response';
import { loadReport } from '@/lib/weekly-update/data';
import { buildMessage } from '@/lib/weekly-update/message';
import { getLastFullWeek } from '@/lib/weekly-update/report';
import { isSame, signWeek } from '@/lib/weekly-update/sign';

const BASE_URL = process.env.WEEKLY_UPDATE_BASE_URL || 'https://analytics.mombartz.com';
const TIMEOUT_MS = 30_000;

/** Slack refuses a message whose image it can't load, so make sure that it can. */
async function isReachable(url: string) {
  try {
    return (await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) })).ok;
  } catch {
    return false;
  }
}

/** Posts last week's numbers to Slack. Called by the schedule in vercel.json. */
export async function GET(request: Request) {
  const { CRON_SECRET, SLACK_WEBHOOK_URL } = process.env;

  if (
    !CRON_SECRET ||
    !isSame(request.headers.get('authorization') ?? '', `Bearer ${CRON_SECRET}`)
  ) {
    return unauthorized();
  }

  if (!SLACK_WEBHOOK_URL) {
    return serverError('SLACK_WEBHOOK_URL is not set');
  }

  const week = getLastFullWeek();
  const report = await loadReport(week);
  const query = new URLSearchParams({ week, signature: signWeek(week) });
  const imageUrl = `${BASE_URL}/weekly-update/image?${query}`;
  const hasImage = report.sites.length > 0 && (await isReachable(imageUrl));
  const message = buildMessage(report, {
    baseUrl: BASE_URL,
    imageUrl: hasImage ? imageUrl : undefined,
  });

  // Errors from fetch can contain the webhook's address, which is a secret: never log them
  const response = await fetch(SLACK_WEBHOOK_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(message),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  }).catch(() => null);

  if (!response?.ok) {
    const reason = response ? `${response.status} ${await response.text()}` : 'no response';

    console.error(`Weekly update: Slack did not take the message (${reason})`);

    return serverError('Slack did not take the message');
  }

  return json({ week, hasImage });
}
