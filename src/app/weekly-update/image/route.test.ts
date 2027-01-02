import { beforeEach, expect, it, vi } from 'vitest';
import { loadReport } from '@/lib/weekly-update/data';
import { signWeek } from '@/lib/weekly-update/sign';
import { GET } from './route';
import { getGraphSites } from './WeeklyImage';

vi.mock('@/lib/weekly-update/data', () => ({ loadReport: vi.fn() }));

const WEEK = '2026-12-21';
const site = (values: (number | null)[], rest = {}) => ({
  id: `${values}`,
  name: 'example.com',
  visitors: values.at(-1),
  usual: 20,
  change: 0,
  trend: 'steady' as const,
  values,
  ...rest,
});
const report = (sites: ReturnType<typeof site>[]) =>
  ({
    dates: ['2026-12-14', WEEK],
    visitors: 0,
    usual: 0,
    change: 0,
    sites,
    small: [],
    silent: [],
  }) as any;

const get = (query: Record<string, string>) =>
  GET(new Request(`http://localhost/weekly-update/image?${new URLSearchParams(query)}`));

beforeEach(() => {
  // jsdom has its own Uint8Array, which the image library doesn't recognize. Use Node's.
  vi.stubGlobal('Uint8Array', Object.getPrototypeOf(Buffer));
  vi.stubEnv('APP_SECRET', 'test-secret');
  vi.mocked(loadReport)
    .mockReset()
    .mockResolvedValue(report([site([10, 20])]));
});

it('hides the image from anyone without its signature', async () => {
  const other = signWeek('2026-12-14');

  for (const query of [{}, { week: WEEK }, { week: WEEK, signature: other }]) {
    expect((await get(query)).status).toBe(404);
  }

  expect(loadReport).not.toHaveBeenCalled();
});

// Width and height sit at fixed places in a PNG's header
async function getSize(sites: ReturnType<typeof site>[]) {
  vi.mocked(loadReport).mockResolvedValue(report(sites));

  const response = await get({ week: WEEK, signature: signWeek(WEEK) });
  const image = Buffer.from(await response.arrayBuffer());

  expect(response.status).toBe(200);
  expect(response.headers.get('content-type')).toBe('image/png');
  expect(image.toString('latin1', 1, 4)).toBe('PNG');

  return [image.readUInt32BE(16), image.readUInt32BE(20)];
}

it('draws two graphs per row, for at most 8 sites', async () => {
  const sites = Array.from({ length: 11 }, (_, index) => site([10, 20 + index]));
  const [width, two] = await getSize(sites.slice(0, 2));
  const [, three] = await getSize(sites.slice(0, 3));
  const [, eight] = await getSize(sites.slice(0, 8));
  const [, eleven] = await getSize(sites);

  expect(width).toBe(1200);
  expect(three).toBeGreaterThan(two);
  expect(eleven).toBe(eight);
});

it('draws new sites, sites that were at zero, and flat lines', async () => {
  await getSize([
    site([null, 24], { trend: 'new', usual: null, change: null }),
    site([0, 10], { trend: 'up', usual: 0, change: null }),
    site([12, 0], { trend: 'down', usual: 12, change: -100 }),
  ]);
});

it('draws the 8 busiest sites, busiest first', () => {
  const sites = [3, 9, 1, 7, 5, 8, 2, 6, 4].map(visitors => site([visitors]));

  expect(getGraphSites(sites).map(({ visitors }) => visitors)).toEqual([9, 8, 7, 6, 5, 4, 3, 2]);
});

it('has nothing to draw without sites', async () => {
  vi.mocked(loadReport).mockResolvedValue(report([]));

  expect((await get({ week: WEEK, signature: signWeek(WEEK) })).status).toBe(404);
});
