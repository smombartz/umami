import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { secret } from '@/lib/crypto';

const digest = (text: string) => createHash('sha256').update(text).digest();

/** Compares two texts without showing, through timing, how much of them matches. */
export function isSame(a: string, b: string) {
  return timingSafeEqual(digest(a), digest(b));
}

/** Slack can't sign in, so the image's address carries proof that Umami made it. */
export function signWeek(week: string) {
  return createHmac('sha256', secret()).update(`weekly-update:${week}`).digest('hex');
}

export function isValidSignature(week: string, signature: string | null) {
  return !!signature && isSame(signature, signWeek(week));
}
