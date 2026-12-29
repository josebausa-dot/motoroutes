import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { HudFieldBox } from '../../../components/hud/HudField';
import { Text } from '../../../components/Text';
import { colors, fontWeights } from '../../../shared/theme';

interface DateTimeFieldsProps {
  value: Date;
  onChange: (date: Date) => void;
}

/** One day and one time in the phone's time zone; the other part of the date is kept. */
function merge(current: Date, picked: Date, part: 'date' | 'time'): Date {
  const next = new Date(current);
  if (part === 'date') next.setFullYear(picked.getFullYear(), picked.getMonth(), picked.getDate());
  else next.setHours(picked.getHours(), picked.getMinutes(), 0, 0);
  return next;
}

/** FECHA and HORA (Figma "Nueva quedada"), each with the compact iOS picker that opens the calendar or the clock. */
export function DateTimeFields({ value, onChange }: DateTimeFieldsProps) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const lastDay = new Date(today);
  lastDay.setFullYear(today.getFullYear() + 1);

  if (Platform.OS === 'android') {
    return <AndroidDateTimeFields value={value} onChange={onChange} today={today} lastDay={lastDay} />;
  }

  return (
    <View style={styles.row}>
      {(['date', 'time'] as const).map((part) => (
        <HudFieldBox key={part} label={part === 'date' ? 'FECHA' : 'HORA'} style={styles.field}>
          <DateTimePicker
            testID={`picker-${part}`}
            accessibilityLabel={part === 'date' ? 'Fecha de la quedada' : 'Hora de salida'}
            value={value}
            mode={part}
            display="compact"
            locale="es-ES"
            themeVariant="dark"
            accentColor={colors.primary}
            minimumDate={part === 'date' ? today : undefined}
            maximumDate={part === 'date' ? lastDay : undefined}
            onValueChange={(_event, picked) => onChange(merge(value, picked, part))}
            style={styles.picker}
          />
        </HudFieldBox>
      ))}
    </View>
  );
}

/** "lun, 22 dic" and "09:30", as the Android fields show them. */
export function androidFieldText(value: Date, part: 'date' | 'time'): string {
  return part === 'date'
    ? value.toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'short' })
    : value.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit', hour12: false });
}

/**
 * Android has no compact picker: each field shows the value and, when tapped,
 * opens Android's own calendar or clock (a dialog, 24-hour).
 */
function AndroidDateTimeFields({ value, onChange, today, lastDay }: DateTimeFieldsProps & { today: Date; lastDay: Date }) {
  const open = (part: 'date' | 'time') => {
    DateTimePickerAndroid.open({
      value,
      mode: part,
      is24Hour: true,
      minimumDate: part === 'date' ? today : undefined,
      maximumDate: part === 'date' ? lastDay : undefined,
      onValueChange: (_event, picked) => onChange(merge(value, picked, part)),
    });
  };
  return (
    <View style={styles.row}>
      {(['date', 'time'] as const).map((part) => (
        <HudFieldBox key={part} label={part === 'date' ? 'FECHA' : 'HORA'} style={styles.field}>
          <Pressable
            testID={`picker-${part}`}
            accessibilityRole="button"
            accessibilityLabel={`${part === 'date' ? 'Fecha de la quedada' : 'Hora de salida'}: ${androidFieldText(value, part)}`}
            accessibilityHint={part === 'date' ? 'Abre el calendario' : 'Abre el reloj'}
            onPress={() => open(part)}
            style={({ pressed }) => [styles.androidValue, pressed && styles.pressed]}
          >
            <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={styles.androidText}>
              {androidFieldText(value, part)}
            </Text>
          </Pressable>
        </HudFieldBox>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 12 },
  field: { flex: 1, minWidth: 0, paddingBottom: 8 },
  picker: { alignSelf: 'flex-start', marginLeft: -8 },
  androidValue: { minHeight: 44, justifyContent: 'center' },
  androidText: { color: colors.text, fontSize: 17, fontWeight: fontWeights.semibold },
  pressed: { opacity: 0.6 },
});
