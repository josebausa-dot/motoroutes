// Rows like the ones Supabase sends for group_rides (with members and their
// names), for the group ride tests.

/** A date `days` from today at 09:30, local time. */
function daysFromNow(days, hours = 9, minutes = 30) {
  const date = new Date();
  date.setDate(date.getDate() + days);
  date.setHours(hours, minutes, 0, 0);
  return date.toISOString();
}

function member(userId, name, response, joinedAt) {
  return { user_id: userId, response, joined_at: joinedAt, profiles: { display_name: name } };
}

/** "Ruta de los puertos", created by José (user-1) in three days; Carlos (user-2) goes. */
function groupRideRow(overrides = {}) {
  return {
    id: 'ride-1',
    creator_id: 'user-1',
    name: 'Ruta de los puertos',
    starts_at: daysFromNow(3),
    meeting_name: 'Gasolinera Repsol, Collado Villalba',
    meeting_latitude: 40.63,
    meeting_longitude: -4.01,
    route_line: [[40.63, -4.01], [40.7, -4.1], [40.8, -4.2]],
    route_km: '128.0',
    route_style: 'curvy',
    invite_code: 'K7M42Q',
    cancelled_at: null,
    group_ride_members: [
      member('user-2', 'Carlos', 'going', '2026-12-08T10:00:00Z'),
      member('user-1', 'José', 'going', '2026-12-08T09:00:00Z'),
    ],
    ...overrides,
  };
}

module.exports = { daysFromNow, member, groupRideRow };
