import { beforeEach, expect, test, vi } from 'vitest';
import { parseRequest } from '@/lib/request';
import { getWebsiteTrends } from '@/queries/sql/getWebsiteTrends';
import { GET } from './route';

const { findMany } = vi.hoisted(() => ({ findMany: vi.fn() }));

vi.mock('@/lib/request', () => ({ parseRequest: vi.fn() }));
vi.mock('@/queries/sql/getWebsiteTrends', () => ({ getWebsiteTrends: vi.fn() }));
vi.mock('@/lib/prisma', () => ({
  default: { client: { website: { findMany }, teamUser: { findMany: vi.fn() } } },
}));

const OWN = '11111111-1111-4111-8111-111111111111';
const SHARED = '22222222-2222-4222-8222-222222222222';
const shareToken = { websiteId: SHARED, parameters: { events: true, overview: false } };

function get(auth: any) {
  vi.mocked(parseRequest).mockResolvedValue({
    auth,
    query: { ids: [OWN, SHARED], period: 'month', timezone: 'America/New_York' },
    error: undefined,
  } as any);

  return GET(new Request('http://localhost/api/websites/trends'));
}

beforeEach(() => {
  vi.mocked(getWebsiteTrends).mockReset().mockResolvedValue({});
  findMany.mockReset().mockResolvedValue([
    { id: OWN, userId: 'user-1', teamId: null },
    { id: SHARED, userId: 'user-2', teamId: null },
  ]);
});

test('refuses a share token without a signed-in user', async () => {
  const response = await get({ shareToken });

  expect(response.status).toBe(401);
  expect(getWebsiteTrends).not.toHaveBeenCalled();
});

test('ignores a share token sent alongside a session', async () => {
  const response = await get({ user: { id: 'user-1', isAdmin: false }, shareToken });

  expect(response.status).toBe(200);
  expect(getWebsiteTrends).toHaveBeenCalledWith([OWN], expect.anything(), 'America/New_York');
});

test('returns the dates the values belong to', async () => {
  const response = await get({ user: { id: 'user-1', isAdmin: false } });
  const body = await response.json();

  expect(body.unit).toBe('day');
  expect(body.dates).toHaveLength(30);
  expect(Number.isNaN(Date.parse(body.previousStart))).toBe(false);
  expect(body.data).toEqual({});
});
