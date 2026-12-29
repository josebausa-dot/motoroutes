import DateTimePicker from '@react-native-community/datetimepicker';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useEffect, useState } from 'react';
import { StyleSheet } from 'react-native';
import { Text } from '../components/Text';
import { HudFieldBox } from '../components/hud/HudField';
import type { GarageStackParamList } from '../navigation/types';
import { getAllMaintenance, savePaperExpiry } from '../services/maintenanceStorage';
import { askForNotifications } from '../services/notifications/notificationPrimer';
import { colors } from '../shared/theme';
import { PAPER_NAMES } from '../utils/maintenance';
import { FormSheet, FormTextButton, formTextStyles } from './components/maintenance/FormParts';

type PaperFormScreenProps = NativeStackScreenProps<GarageStackParamList, 'PaperForm'>;

/** When the ITV or the insurance expires; it can also be cleared. */
export default function PaperFormScreen({ navigation, route }: PaperFormScreenProps) {
  const { motorcycleId, kind } = route.params;
  const [date, setDate] = useState(() => new Date());
  const [hasDate, setHasDate] = useState(false);
  const [saving, setSaving] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    getAllMaintenance()
      .then(({ papers }) => {
        const saved = papers.find((item) => item.motorcycleId === motorcycleId);
        const expires = kind === 'itv' ? saved?.itvExpires : saved?.insuranceExpires;
        if (active && expires) {
          setDate(new Date(expires));
          setHasDate(true);
        }
      })
      .catch(() => {
        if (active) setError('No se pudo cargar la fecha.');
      })
      .finally(() => {
        if (active) setSaving(false);
      });
    return () => {
      active = false;
    };
  }, [motorcycleId, kind]);

  const store = async (expires: string | null) => {
    setSaving(true);
    setError(null);
    try {
      await savePaperExpiry(motorcycleId, kind, expires);
      navigation.goBack();
      // A date to remember: the moment to offer the notices (only asks the first time).
      if (expires) void askForNotifications('dates');
    } catch {
      setError('No se pudo guardar la fecha.');
      setSaving(false);
    }
  };

  // Noon, so a change of time zone never moves the day.
  const atNoon = (value: Date) => new Date(value.getFullYear(), value.getMonth(), value.getDate(), 12).toISOString();
  const name = PAPER_NAMES[kind];

  return (
    <FormSheet
      title={name}
      section="GARAJE / PAPELES"
      onClose={() => navigation.goBack()}
      onSave={() => void store(atNoon(date))}
      saving={saving}
      error={error}
      footer={hasDate ? <FormTextButton label="Quitar fecha" danger disabled={saving} onPress={() => void store(null)} /> : null}
    >
      <HudFieldBox label="CADUCA EL" style={styles.field}>
        <DateTimePicker
          testID="picker-expiry"
          accessibilityLabel={`Fecha de caducidad de ${kind === 'itv' ? 'la ITV' : 'el seguro'}`}
          value={date}
          mode="date"
          display="inline"
          locale="es-ES"
          themeVariant="dark"
          accentColor={colors.primary}
          onChange={(_event, picked) => {
            if (picked) setDate(picked);
          }}
        />
      </HudFieldBox>
      <Text style={formTextStyles.hint}>Te avisaremos aquí y en el Garaje 30 días antes.</Text>
    </FormSheet>
  );
}

const styles = StyleSheet.create({
  field: { paddingBottom: 10 },
});
