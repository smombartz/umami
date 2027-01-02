import { expect, it, vi } from 'vitest';
import { getWebsiteTrends } from '@/queries/sql/getWebsiteTrends';
import { loadReport } from './data';

const { findMany } = vi.hoisted(() => ({ findMany: vi.fn() }));

vi.mock('@/queries/sql/getWebsiteTrends', () => ({ getWebsiteTrends: vi.fn() }));
vi.mock('@/lib/prisma', () => ({ default: { client: { website: { findMany } } } }));

it('reads 12 weeks in Malta time for every website that is not deleted', async () => {
  findMany.mockResolvedValue([{ id: 'a', name: 'a.com', createdAt: new Date('2026-01-01') }]);
  vi.mocked(getWebsiteTrends).mockResolvedValue({
    a: { visitors: 0, previous: 0, values: Array(12).fill(30) },
  });

  const { sites } = await loadReport('2026-12-21');
  const [ids, window, timezone] = vi.mocked(getWebsiteTrends).mock.calls[0];

  expect(findMany.mock.calls[0][0].where).toEqual({ deletedAt: null });
  expect(ids).toEqual(['a']);
  expect(window.dates).toHaveLength(12);
  expect(window.dates.at(-1)).toBe('2026-12-21');
  expect(timezone).toBe('Europe/Malta');
  expect(sites).toMatchObject([{ name: 'a.com', visitors: 30 }]);
});
