import prisma from '@/lib/prisma';
import { getWebsiteTrends } from '@/queries/sql/getWebsiteTrends';
import { buildReport, getReportWindow, TIMEZONE } from './report';

/** The report on every website, for the week that starts on the given Monday. */
export async function loadReport(week: string) {
  const websites = await prisma.client.website.findMany({
    where: { deletedAt: null },
    select: { id: true, name: true, createdAt: true },
  });
  const window = getReportWindow(week);
  const ids = websites.map(({ id }) => id);

  return buildReport(websites, window.dates, await getWebsiteTrends(ids, window, TIMEZONE));
}
