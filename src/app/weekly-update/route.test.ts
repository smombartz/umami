import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { loadReport } from '@/lib/weekly-update/data';
import { GET } from './route';

vi.mock('@/lib/weekly-update/data', () => ({ loadReport: vi.fn() }));

const WEBHOOK = 'https://slack.example.com/hook/very-secret';
const site = {
  id: 'id',
  name: 'example.com',
  visitors: 20,
  usual: 20,
  change: 0,
  trend: 'steady' as const,
  values: [20],
};
const report = {
  dates: ['2026-12-21'],
  visitors: 20,
  usual: 20,
  change: 0,
  sites: [site],
  small: [],
  silent: [],
};

const fetchMock = vi.fn();
let isImageUp: boolean;
let slack: () => Response;

const get = (authorization?: string) =>
  GET(
    new Request('http://localhost/weekly-update', {
      headers: authorization ? { authorization } : {},
    }),
  );
const getPosts = () =>
  fetchMock.mock.calls
    .filter(([url]) => url === WEBHOOK)
    .map(([, options]) => ({ ...options, body: JSON.parse(options.body) }));
const getTypes = () => getPosts()[0].body.blocks.map(({ type }) => type);

beforeEach(() => {
  vi.useFakeTimers({ now: new Date('2026-12-28T08:00:00Z'), toFake: ['Date'] });
  vi.stubEnv('APP_SECRET', 'test-secret');
  vi.stubEnv('CRON_SECRET', 'cron-secret');
  vi.stubEnv('SLACK_WEBHOOK_URL', WEBHOOK);
  vi.stubGlobal('fetch', fetchMock);
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.mocked(loadReport).mockReset().mockResolvedValue(report);
  isImageUp = true;
  slack = () => new Response('ok');
  fetchMock.mockReset().mockImplementation(async url => {
    if (url === WEBHOOK) {
      return slack();
    }

    return new Response('', { status: isImageUp ? 200 : 500 });
  });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it.each([undefined, 'Bearer wrong', 'cron-secret'])('refuses %s', async authorization => {
  expect((await get(authorization)).status).toBe(401);
  expect(loadReport).not.toHaveBeenCalled();
  expect(fetchMock).not.toHaveBeenCalled();
});

it.each(['Bearer ', 'Bearer undefined'])('refuses "%s" when no secret is set', async value => {
  vi.stubEnv('CRON_SECRET', undefined);

  expect((await get(value)).status).toBe(401);
  expect(fetchMock).not.toHaveBeenCalled();
});

it('posts last week once, with its image', async () => {
  const response = await get('Bearer cron-secret');

  expect(response.status).toBe(200);
  expect(loadReport).toHaveBeenCalledWith('2026-12-21');
  expect(getPosts()).toHaveLength(1);
  expect(getPosts()[0].method).toBe('POST');
  expect(getTypes()).toContain('image');

  const { image_url } = getPosts()[0].body.blocks.find(({ type }) => type === 'image');
  const { pathname, searchParams } = new URL(image_url);

  expect(pathname).toBe('/weekly-update/image');
  expect(searchParams.get('week')).toBe('2026-12-21');
  expect(searchParams.get('signature')).toMatch(/^[0-9a-f]{64}$/);
});

it('posts without the image when it cannot be drawn', async () => {
  isImageUp = false;

  expect((await get('Bearer cron-secret')).status).toBe(200);
  expect(getTypes()).not.toContain('image');
});

it('posts without the image when it cannot be reached', async () => {
  fetchMock.mockImplementation(async url => {
    if (url === WEBHOOK) {
      return slack();
    }

    throw new TypeError('fetch failed');
  });

  expect((await get('Bearer cron-secret')).status).toBe(200);
  expect(getTypes()).not.toContain('image');
});

it('posts again without the image when Slack refuses it', async () => {
  const answers = [new Response('invalid_blocks', { status: 400 }), new Response('ok')];
  slack = () => answers.shift();

  const response = await get('Bearer cron-secret');

  expect(response.status).toBe(200);
  expect(await response.json()).toMatchObject({ hasImage: false });
  expect(getPosts()).toHaveLength(2);
  expect(getPosts()[1].body.blocks.map(({ type }) => type)).not.toContain('image');
});

it.each([
  ['fails', () => new Response('', { status: 500 })],
  [
    'does not answer',
    () => {
      throw new Error('timeout');
    },
  ],
])('does not risk posting twice when Slack %s', async (_, respond) => {
  slack = respond;

  expect((await get('Bearer cron-secret')).status).toBe(500);
  expect(getPosts()).toHaveLength(1);
});

it('asks for no image when no site has a graph', async () => {
  vi.mocked(loadReport).mockResolvedValue({ ...report, sites: [] });

  expect((await get('Bearer cron-secret')).status).toBe(200);
  expect(fetchMock).toHaveBeenCalledTimes(1);
  expect(getTypes()).not.toContain('image');
});

it.each([
  ['refuses the message', () => new Response('invalid_blocks', { status: 400 })],
  [
    'cannot be reached',
    () => {
      throw new TypeError(`Failed to parse URL from ${WEBHOOK}`);
    },
  ],
])('fails without leaking the webhook when Slack %s', async (_, respond) => {
  slack = respond;

  const response = await get('Bearer cron-secret');

  expect(response.status).toBe(500);
  expect(await response.text()).not.toContain('very-secret');
  expect(console.error).toHaveBeenCalled();
  expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain('very-secret');
});

it('fails when no webhook is set', async () => {
  vi.stubEnv('SLACK_WEBHOOK_URL', undefined);

  expect((await get('Bearer cron-secret')).status).toBe(500);
  expect(fetchMock).not.toHaveBeenCalled();
});
