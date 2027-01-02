import { expect, it, vi } from 'vitest';
import { formatTrends } from './getWebsiteTrends';

vi.mock('@/lib/prisma', () => ({ default: {} }));

const DATES = ['2027-01-01', '2027-01-02', '2027-01-03'];

it('puts visitors on their date and fills the gaps with zeros', () => {
  const result = formatTrends(
    [
      { websiteId: 'a', isCurrent: true, isTotal: true, date: null, visitors: 7 },
      { websiteId: 'a', isCurrent: false, isTotal: true, date: null, visitors: 4 },
      { websiteId: 'a', isCurrent: true, isTotal: false, date: '2027-01-01', visitors: 5 },
      { websiteId: 'a', isCurrent: true, isTotal: false, date: '2027-01-03', visitors: 2 },
    ],
    ['a', 'empty'],
    DATES,
  );

  expect(result).toEqual({
    a: { visitors: 7, previous: 4, values: [5, 0, 2] },
    empty: { visitors: 0, previous: 0, values: [0, 0, 0] },
  });
});

it('ignores previous-period dates and unknown websites', () => {
  const result = formatTrends(
    [
      { websiteId: 'a', isCurrent: false, isTotal: false, date: null, visitors: 9 },
      { websiteId: 'other', isCurrent: true, isTotal: true, date: null, visitors: 9 },
    ],
    ['a'],
    DATES,
  );

  expect(result).toEqual({ a: { visitors: 0, previous: 0, values: [0, 0, 0] } });
});
