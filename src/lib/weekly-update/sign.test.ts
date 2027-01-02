import { beforeEach, expect, it, vi } from 'vitest';
import { isSame, isValidSignature, signWeek } from './sign';

beforeEach(() => {
  vi.stubEnv('APP_SECRET', 'test-secret');
});

it('accepts only the signature made for that week', () => {
  const signature = signWeek('2026-12-21');

  expect(isValidSignature('2026-12-21', signature)).toBe(true);
  expect(isValidSignature('2026-12-14', signature)).toBe(false);
  expect(isValidSignature('2026-12-21', `${signature}0`)).toBe(false);
  expect(isValidSignature('2026-12-21', '')).toBe(false);
  expect(isValidSignature('2026-12-21', null)).toBe(false);
});

it('depends on the app secret', () => {
  const signature = signWeek('2026-12-21');
  vi.stubEnv('APP_SECRET', 'another-secret');

  expect(isValidSignature('2026-12-21', signature)).toBe(false);
});

it('compares text of any length', () => {
  expect(isSame('abc', 'abc')).toBe(true);
  expect(isSame('abc', 'abcd')).toBe(false);
  expect(isSame('', 'é')).toBe(false);
});
