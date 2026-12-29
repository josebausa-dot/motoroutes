import { getSupabase } from '../../supabase/supabaseClient';
import {
  groupRideTopic,
  isLeaveMessage,
  isPositionMessage,
  LEAVE_EVENT,
  POSITION_EVENT,
  REGROUP_EVENT,
  type PositionMessage,
} from './groupLiveMessages';

export type ChannelStatus = 'connecting' | 'connected' | 'denied' | 'offline';

interface Handlers {
  onPosition: (message: PositionMessage) => void;
  onLeave: (userId: string) => void;
  /** The regroup point changed: read the ride again. */
  onRegroup?: () => void;
  onStatus: (status: ChannelStatus) => void;
}

/**
 * Listens to the group's positions on the ride's private channel (websocket,
 * only while the app is open: with the screen locked iOS may put it to sleep and
 * it reconnects on return). Returns the function that leaves the channel.
 */
export function listenToGroupRide(rideId: string, handlers: Handlers): () => void {
  const supabase = getSupabase();
  if (!supabase) {
    handlers.onStatus('offline');
    return () => undefined;
  }
  let closed = false;
  const channel = supabase.channel(groupRideTopic(rideId), { config: { private: true, broadcast: { self: false } } });
  channel
    .on('broadcast', { event: POSITION_EVENT }, ({ payload }: { payload: unknown }) => {
      if (isPositionMessage(payload)) handlers.onPosition(payload);
    })
    .on('broadcast', { event: LEAVE_EVENT }, ({ payload }: { payload: unknown }) => {
      if (isLeaveMessage(payload)) handlers.onLeave(payload.u);
    })
    .on('broadcast', { event: REGROUP_EVENT }, () => handlers.onRegroup?.());

  handlers.onStatus('connecting');
  // The private channel needs the rider's token (Realtime checks RLS when joining).
  void supabase.realtime.setAuth().then(() => {
    if (closed) return;
    channel.subscribe((status, error) => {
      if (closed) return;
      if (status === 'SUBSCRIBED') handlers.onStatus('connected');
      else if (status === 'CHANNEL_ERROR' && error?.message?.includes('permissions')) handlers.onStatus('denied');
      else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') handlers.onStatus('offline');
    });
  }, () => handlers.onStatus('offline'));

  return () => {
    closed = true;
    void supabase.removeChannel(channel);
  };
}
