import { isPast, isUpcoming, PAST_AFTER_MS, UPCOMING_GRACE_MS } from '../src/services/groupRides/groupRideText';

// PASADAS in the list: 4 hours after the start, or cancelled. Joining, answering
// and the group ride keep the server's 12-hour window (isUpcoming).
const now = new Date('2026-12-19T12:00:00Z');
const ride = (startsAt, cancelledAt = null) => ({ id: 'r', name: 'R', startsAt, cancelledAt });
const ago = (ms) => new Date(now.getTime() - ms).toISOString();

test('a ride is past 4 hours after its start, not before', () => {
  expect(PAST_AFTER_MS).toBe(4 * 60 * 60 * 1000);
  expect(isPast(ride(ago(PAST_AFTER_MS - 60_000)), now)).toBe(false);
  expect(isPast(ride(ago(PAST_AFTER_MS)), now)).toBe(true);
  expect(isPast(ride(new Date(now.getTime() + 3_600_000).toISOString()), now)).toBe(false);
});

test('a cancelled ride is past at once, whatever its date', () => {
  expect(isPast(ride(new Date(now.getTime() + 86_400_000).toISOString(), ago(0)), now)).toBe(true);
});

test('between 4 and 12 hours it is in PASADAS but still within the server window', () => {
  const sixHoursAgo = ride(ago(6 * 60 * 60 * 1000));
  expect(isPast(sixHoursAgo, now)).toBe(true);
  expect(isUpcoming(sixHoursAgo, now)).toBe(true);
  expect(UPCOMING_GRACE_MS).toBe(12 * 60 * 60 * 1000);
});
