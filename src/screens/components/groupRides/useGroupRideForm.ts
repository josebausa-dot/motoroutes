import { useEffect, useState } from 'react';
import { getGroupRidesSnapshot, refreshGroupRides, useGroupRides } from '../../../hooks/useGroupRides';
import type { PickedMeetingPoint } from '../../../navigation/types';
import { createGroupRide, GroupRideError, updateGroupRide } from '../../../services/groupRides/groupRideService';
import { shareableRoute } from '../../../services/groupRides/groupRideRoute';
import { getPlannedRoutes } from '../../../services/routeStorage';
import type { GroupRide, GroupRideRoute, MeetingPoint } from '../../../types/groupRide';

export const GROUP_RIDE_NAME_MAX = 60;

interface FormParams {
  rideId?: string;
  pickedMeeting?: PickedMeetingPoint;
  pickedRouteId?: string | null;
}

/** A new group ride starts tomorrow at 09:30. */
function tomorrowMorning(): Date {
  const date = new Date();
  date.setDate(date.getDate() + 1);
  date.setHours(9, 30, 0, 0);
  return date;
}

/**
 * The form of "Nueva quedada" (and of editing one): its fields, what the
 * pickers send back in the params (meeting point, saved route) and saving.
 */
export function useGroupRideForm(params: FormParams | undefined) {
  const { rides } = useGroupRides();
  const editing: GroupRide | undefined = params?.rideId ? rides.find((ride) => ride.id === params.rideId) : undefined;
  const [name, setName] = useState(editing?.name ?? '');
  const [startsAt, setStartsAt] = useState(() => (editing ? new Date(editing.startsAt) : tomorrowMorning()));
  const [pickedRoute, setPickedRoute] = useState<{ id: string; name: string; route: GroupRideRoute } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // "Now" for the checks while drawing; saving checks the real time again.
  const [openedAt] = useState(() => Date.now());

  // The meeting point picked on the map, or the ride's own.
  const meeting: MeetingPoint | null = params?.pickedMeeting
    ? { name: params.pickedMeeting.name, coordinate: { latitude: params.pickedMeeting.latitude, longitude: params.pickedMeeting.longitude } }
    : editing?.meeting ?? null;

  // A saved route chosen in the picker: load it from the phone and keep only what is shared.
  const pickedRouteId = params?.pickedRouteId;
  useEffect(() => {
    if (typeof pickedRouteId !== 'string') return;
    let active = true;
    getPlannedRoutes()
      .then((routes) => {
        const saved = routes.find((item) => item.id === pickedRouteId);
        if (active && saved) setPickedRoute({ id: saved.id, name: saved.name, route: shareableRoute(saved) });
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [pickedRouteId]);

  // null: the rider chose "Sin ruta"; undefined: untouched (the ride's route when editing).
  const route: { name: string; route: GroupRideRoute } | null = pickedRouteId === null
    ? null
    : typeof pickedRouteId === 'string'
      ? (pickedRoute?.id === pickedRouteId ? pickedRoute : null)
      : editing?.route ? { name: 'Ruta de la quedada', route: editing.route } : null;

  const trimmed = name.trim();
  const nameValid = trimmed.length >= 1 && trimmed.length <= GROUP_RIDE_NAME_MAX;
  const dateChanged = !editing || startsAt.getTime() !== Date.parse(editing.startsAt);
  const dateValid = !dateChanged || startsAt.getTime() > openedAt;
  const canSave = nameValid && meeting !== null && dateValid && !busy;

  /** Saves; returns the ride's id (new or edited), or null if it failed (the error is in `error`). */
  const save = async (): Promise<{ id: string; ride: GroupRide | undefined } | null> => {
    if (!meeting || !nameValid) return null;
    if (dateChanged && startsAt.getTime() <= Date.now()) {
      setError('Esa hora ya ha pasado. Elige una fecha y hora futuras.');
      return null;
    }
    setBusy(true);
    setError(null);
    try {
      const input = { name: trimmed, startsAt, meeting, route: route?.route ?? null };
      let id: string;
      if (editing) {
        await updateGroupRide(editing.id, input);
        id = editing.id;
      } else {
        id = await createGroupRide(input);
      }
      await refreshGroupRides();
      return { id, ride: getGroupRidesSnapshot().rides.find((ride) => ride.id === id) };
    } catch (caught) {
      setError(caught instanceof GroupRideError ? caught.message : 'No se pudo guardar la quedada. Vuelve a intentarlo.');
      return null;
    } finally {
      setBusy(false);
    }
  };

  return {
    editing: editing ?? null,
    isEdit: Boolean(params?.rideId),
    name,
    setName,
    nameValid,
    startsAt,
    setStartsAt,
    meeting,
    route,
    loadingRoute: typeof pickedRouteId === 'string' && route === null,
    dateValid,
    canSave,
    busy,
    error,
    save,
  };
}
