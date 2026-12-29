import { useState } from 'react';
import { HudConfirmDialog } from '../../../components/hud/HudConfirmDialog';
import { isRideCreator } from '../../../services/groupRides/groupRideMembers';
import type { GroupRide } from '../../../types/groupRide';

/** A question for HudConfirmDialog: the texts and what to do on yes. */
export interface HudConfirmation {
  title: string;
  message: string;
  confirmLabel: string;
  /** The "no" button; CANCELAR by default (use another word when the action is a cancellation). */
  cancelLabel?: string;
  /** Red confirm button: deleting, leaving, cancelling. On by default. */
  destructive?: boolean;
  onConfirm: () => void;
}

/**
 * Group ride confirmations in the HUD style (no system alert): `ask` shows one,
 * and `dialog` goes once in the screen.
 */
export function useHudConfirm() {
  const [pending, setPending] = useState<HudConfirmation | null>(null);
  const dialog = (
    <HudConfirmDialog
      visible={pending !== null}
      title={pending?.title ?? ''}
      message={pending?.message ?? ''}
      confirmLabel={pending?.confirmLabel ?? ''}
      cancelLabel={pending?.cancelLabel}
      destructive={pending?.destructive ?? true}
      onCancel={() => setPending(null)}
      onConfirm={() => {
        const confirmed = pending;
        setPending(null);
        confirmed?.onConfirm();
      }}
    />
  );
  return { ask: setPending, dialog };
}

/**
 * Taking a past or cancelled ride away: the creator deletes it for everyone;
 * anyone else only takes it off their own list.
 */
export function removalConfirmation(ride: GroupRide, userId: string | null, onConfirm: () => void): HudConfirmation {
  return isRideCreator(ride, userId)
    ? {
      title: '¿Borrar la quedada?',
      message: `«${ride.name}» se borrará para todos los del grupo. No se puede deshacer.`,
      confirmLabel: 'BORRAR',
      onConfirm,
    }
    : {
      title: '¿Quitarla de tu lista?',
      message: `Dejarás de ver «${ride.name}». Los demás la seguirán viendo.`,
      confirmLabel: 'QUITAR',
      onConfirm,
    };
}
