import { describe, expect, it, vi } from 'vitest';
import { formatOverview } from '@/queries/sql/getWebsiteOverview';
import { buildOverview } from './overview';

vi.mock('@/lib/prisma', () => ({ default: {} }));

const NOW = Date.parse('2026-12-25T12:00:00Z');
const site = (id: string, createdAt = '2026-01-01T00:00:00Z') => ({
  id,
  name: id,
  domain: `${id}.com`,
  createdAt,
});
const stats = (visitors: number, previous: number) => ({ visitors, previous, values: [] });

describe('buildOverview', () => {
  it('sorts busiest first and totals every site', () => {
    const { sites, visitors, change } = buildOverview(
      [site('a'), site('b')],
      { a: stats(10, 20), b: stats(50, 20) },
      7,
      NOW,
    );

    expect(sites.map(s => [s.id, s.change])).toEqual([
      ['b', 150],
      ['a', -50],
    ]);
    expect(visitors).toBe(60);
    expect(change).toBe(50);
  });

  it('does not compare a site that was added during the previous period', () => {
    const { sites, visitors, change } = buildOverview(
      [site('old'), site('new', '2026-12-15T00:00:00Z')],
      { old: stats(10, 10), new: stats(100, 5) },
      7,
      NOW,
    );

    expect(sites[0]).toMatchObject({ id: 'new', change: null });
    expect(visitors).toBe(110);
    expect(change).toBe(0);
  });

  it('keeps sites without traffic', () => {
    const { sites, change } = buildOverview([site('quiet')], {}, 7, NOW);

    expect(sites[0]).toMatchObject({ visitors: 0, change: null });
    expect(change).toBeNull();
  });
});

describe('formatOverview', () => {
  it('separates totals, the previous period and the trend', () => {
    const row = { websiteId: 'a', isCurrent: true, isTotal: false, bucket: 0, visitors: 2 };

    expect(
      formatOverview(
        [
          row,
          { ...row, bucket: 2, visitors: 3 },
          { ...row, isTotal: true, bucket: null, visitors: 4 },
          { ...row, isCurrent: false, isTotal: true, bucket: null, visitors: 9 },
          { ...row, isCurrent: false, bucket: null, visitors: 9 },
        ],
        ['a', 'b'],
        3,
      ),
    ).toEqual({
      a: { visitors: 4, previous: 9, values: [2, 0, 3] },
      b: { visitors: 0, previous: 0, values: [0, 0, 0] },
    });
  });
});
