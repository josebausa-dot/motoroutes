/**
 * Invite codes: six characters that are easy to dictate, without the ones that
 * get mixed up (0/O, 1/I/L, 5/S, 8/B, Z). The server makes them
 * (supabase/migrations/20261208120000_group_rides.sql); the app shows "K7M-42Q".
 */
export const INVITE_ALPHABET = 'ACDEFGHJKMNPQRTUVWXY234679';
export const INVITE_CODE_LENGTH = 6;

const CODE_PATTERN = new RegExp(`^[${INVITE_ALPHABET}]{${INVITE_CODE_LENGTH}}$`);

export function isInviteCode(value: unknown): value is string {
  return typeof value === 'string' && CODE_PATTERN.test(value);
}

/** "K7M42Q" → "K7M-42Q". */
export function formatInviteCode(code: string): string {
  return code.length === INVITE_CODE_LENGTH ? `${code.slice(0, 3)}-${code.slice(3)}` : code;
}

/** What the rider typed ("k7m 42q", "K7M-42Q"…) as a code, or null if it cannot be one. */
export function parseInviteCode(text: string): string | null {
  const clean = text.toUpperCase().replace(/[^A-Z0-9]/g, '');
  return isInviteCode(clean) ? clean : null;
}

/** While typing: capitals, only valid characters, the dash after the third. */
export function typingInviteCode(text: string): string {
  const clean = text.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, INVITE_CODE_LENGTH);
  return clean.length > 3 ? `${clean.slice(0, 3)}-${clean.slice(3)}` : clean;
}
