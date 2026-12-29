import type { GroupRide, GroupRideInput } from '../../types/groupRide';
import { getSupabase } from '../supabase/supabaseClient';
import { parseGroupRideRow } from './groupRideGuards';
import { setGroupRideReminder } from '../notifications/groupRideReminderStorage';
import { endGroupLiveSession, readGroupLiveSession } from './live/groupLiveSession';
import { parseInviteCode } from './inviteCode';
import { sendRegroupPing } from './live/positionSender';
import type { Coordinate } from '../../types/route';

/**
 * Group rides on the server (Supabase). Reading goes through the tables, which
 * Row Level Security limits to the rides the rider is a member of; every change
 * goes through a database function that checks who calls, the limits and the
 * permissions (supabase/migrations/20261208120000_group_rides.sql).
 */

export class GroupRideError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = 'GroupRideError';
  }
}

const NETWORK = 'No se pudo conectar. Comprueba tu conexión y vuelve a intentarlo.';

/** The errors the database functions raise, in Spanish. */
const SERVER_MESSAGES: Record<string, string> = {
  not_signed_in: 'Inicia sesión para usar las quedadas.',
  profile_missing: 'Falta tu perfil. Cierra sesión y vuelve a entrar.',
  invalid_name: 'El nombre debe tener entre 1 y 60 caracteres.',
  invalid_date: 'Elige una fecha y hora que no hayan pasado (como mucho, dentro de un año).',
  invalid_meeting: 'Elige el punto de encuentro en el mapa.',
  invalid_route: 'Esa ruta no se puede compartir. Elige otra o quítala.',
  too_many_created: 'Ya tienes 5 quedadas próximas creadas. Cancela alguna o espera a que pasen.',
  too_many_joined: 'Ya estás en 20 quedadas próximas, el máximo. Sal de alguna para unirte a otra.',
  ride_full: 'Esta quedada ya está completa: 30 motos como mucho.',
  too_many_attempts: 'Demasiados códigos incorrectos. Espera un rato y vuelve a intentarlo.',
  removed: 'Quien creó esta quedada te quitó de ella.',
  not_found: 'Esta quedada ya no existe o ya no estás en ella.',
  not_creator: 'Solo quien creó la quedada puede hacer eso.',
  cancelled: 'La quedada está cancelada.',
  creator_cannot_leave: 'Has creado esta quedada: en vez de salirte, cancélala.',
  not_past: 'Solo se puede borrar una quedada cancelada o que ya ha pasado. Cancélala primero.',
  invalid_response: 'Respuesta no válida.',
  invalid_regroup: 'Ese punto no es válido. Elige otro en la ruta.',
  ride_over: 'La quedada ya ha terminado.',
  server_busy: 'El servidor está ocupado. Vuelve a intentarlo.',
};

function client() {
  const supabase = getSupabase();
  if (!supabase) throw new GroupRideError('Las quedadas no están disponibles en esta versión.');
  return supabase;
}

function failure(error: unknown): GroupRideError {
  const code = typeof error === 'object' && error !== null && 'message' in error ? String(error.message) : '';
  // In development, what the server answered (error code and message, no user data), to see it in the terminal.
  if (__DEV__) console.warn('[quedadas] el servidor respondió con un error:', describeError(error));
  return new GroupRideError(SERVER_MESSAGES[code] ?? NETWORK, { cause: error });
}

function describeError(error: unknown): string {
  if (typeof error !== 'object' || error === null) return String(error);
  const fields = error as Record<string, unknown>;
  return ['code', 'message', 'details', 'hint']
    .filter((key) => typeof fields[key] === 'string' && fields[key] !== '')
    .map((key) => `${key}: ${String(fields[key])}`)
    .join(' · ') || String(error);
}

const BASE_COLUMNS = [
  'id, creator_id, name, starts_at, meeting_name, meeting_latitude, meeting_longitude',
  'route_line, route_km, route_style, invite_code, cancelled_at',
  'group_ride_members(user_id, response, joined_at, profiles(display_name))',
];
const SELECT = [...BASE_COLUMNS, 'regroup_latitude, regroup_longitude'].join(', ');
/** Before 20261223120000_group_ride_regroup.sql the regroup columns do not exist. */
const SELECT_WITHOUT_REGROUP = BASE_COLUMNS.join(', ');

/** Postgres "undefined_column": the server is missing a migration. */
const isMissingColumn = (error: unknown) =>
  typeof error === 'object' && error !== null && 'code' in error && error.code === '42703';

/** Every group ride the rider is in (Row Level Security leaves out the rest), by date. */
export async function listGroupRides(): Promise<GroupRide[]> {
  const query = (columns: string) => client().from('group_rides').select(columns).order('starts_at', { ascending: true });
  let { data, error } = await query(SELECT);
  // A server without the regroup migration: the rides still load, without a regroup point.
  if (error && isMissingColumn(error)) ({ data, error } = await query(SELECT_WITHOUT_REGROUP));
  if (error) throw failure(error);
  const rows: unknown = data;
  if (!Array.isArray(rows)) throw new GroupRideError(NETWORK);
  return rows.map(parseGroupRideRow).filter((ride): ride is GroupRide => ride !== null);
}

/** The arguments of create_group_ride and update_group_ride; the line goes as [[lat, lon], …] with 5 decimals. */
function rideArgs(input: GroupRideInput) {
  const round = (value: number) => Math.round(value * 1e5) / 1e5;
  return {
    ride_name: input.name.trim(),
    starts: input.startsAt.toISOString(),
    meeting: input.meeting.name.trim(),
    latitude: round(input.meeting.coordinate.latitude),
    longitude: round(input.meeting.coordinate.longitude),
    line: input.route ? input.route.line.map((point) => [round(point.latitude), round(point.longitude)]) : null,
    km: input.route ? Math.round(input.route.distanceKm * 10) / 10 : null,
    style: input.route?.style ?? null,
  };
}

/** Creates the group ride (the creator goes in as VOY) and returns its id. */
export async function createGroupRide(input: GroupRideInput): Promise<string> {
  const { data, error } = await client().rpc('create_group_ride', rideArgs(input));
  if (error) throw failure(error);
  if (typeof data !== 'string') throw new GroupRideError(NETWORK);
  return data;
}

export async function updateGroupRide(rideId: string, input: GroupRideInput): Promise<void> {
  const { error } = await client().rpc('update_group_ride', { ride: rideId, ...rideArgs(input) });
  if (error) throw failure(error);
}

export async function cancelGroupRide(rideId: string): Promise<void> {
  const { error } = await client().rpc('cancel_group_ride', { ride: rideId });
  if (error) throw failure(error);
}

/** Joins with a code; returns the ride's id. Throws if the code is not valid. */
export async function joinGroupRide(text: string): Promise<string> {
  const code = parseInviteCode(text);
  if (!code) throw new GroupRideError('El código tiene 6 letras y números, como K7M-42Q.');
  const { data, error } = await client().rpc('join_group_ride', { code });
  if (error) throw failure(error);
  if (typeof data !== 'string') throw new GroupRideError('Ese código no corresponde a ninguna quedada próxima. Revísalo.');
  return data;
}

export async function respondToGroupRide(rideId: string, answer: 'going' | 'not_going'): Promise<void> {
  const { error } = await client().rpc('respond_group_ride', { ride: rideId, answer });
  if (error) throw failure(error);
}

export async function leaveGroupRide(rideId: string): Promise<void> {
  const { error } = await client().rpc('leave_group_ride', { ride: rideId });
  if (error) throw failure(error);
}

/** The creator deletes a past or cancelled ride, for everyone (delete_group_ride). */
export async function deleteGroupRide(rideId: string): Promise<void> {
  const { error } = await client().rpc('delete_group_ride', { ride: rideId });
  if (error) throw failure(error);
  await forgetGroupRideOnPhone(rideId);
}

/** A participant takes a past or cancelled ride off their list (they leave it). */
export async function dismissGroupRide(rideId: string): Promise<void> {
  await leaveGroupRide(rideId);
  await forgetGroupRideOnPhone(rideId);
}

/** What the phone keeps about a ride that is gone: its reminder and, if it were this one, the group ride session. */
async function forgetGroupRideOnPhone(rideId: string): Promise<void> {
  await setGroupRideReminder(rideId, false).catch(() => undefined);
  const session = await readGroupLiveSession();
  if (session?.rideId === rideId) await endGroupLiveSession();
}

/**
 * The creator marks, moves or (with null) takes away the regroup point. Then a
 * "regroup" ping with no data goes on the group ride's channel, so those riding
 * read the ride again (if it is not the day, the server refuses it: they read it
 * when they open the ride).
 */
export async function setGroupRideRegroup(rideId: string, point: Coordinate | null): Promise<void> {
  const round = (value: number) => Math.round(value * 1e5) / 1e5;
  const { error } = await client().rpc('set_group_ride_regroup', {
    ride: rideId,
    latitude: point ? round(point.latitude) : null,
    longitude: point ? round(point.longitude) : null,
  });
  if (error) throw failure(error);
  void sendRegroupPing(rideId);
}

export async function removeGroupRideMember(rideId: string, userId: string): Promise<void> {
  const { error } = await client().rpc('remove_group_ride_member', { ride: rideId, member: userId });
  if (error) throw failure(error);
}
