import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ImageResponse } from 'next/og';
import { notFound } from '@/lib/response';
import { loadReport } from '@/lib/weekly-update/data';
import { isValidSignature } from '@/lib/weekly-update/sign';
import { getImageSize, WeeklyImage } from './WeeklyImage';

const readFont = (file: string) =>
  readFile(join(process.cwd(), 'src/app/weekly-update/image/fonts', file));

/** The graphs in the weekly Slack message. Public, but only at the address Umami signed. */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const week = searchParams.get('week') ?? '';

  if (!isValidSignature(week, searchParams.get('signature'))) {
    return notFound();
  }

  const { sites, dates } = await loadReport(week);

  if (!sites.length) {
    return notFound();
  }

  const [regular, bold] = await Promise.all([
    readFont('Geist-Regular.ttf'),
    readFont('Geist-Bold.ttf'),
  ]);

  return new ImageResponse(<WeeklyImage sites={sites} dates={dates} />, {
    ...getImageSize(sites),
    fonts: [
      { name: 'Geist', data: regular, weight: 400 },
      { name: 'Geist', data: bold, weight: 700 },
    ],
  });
}
