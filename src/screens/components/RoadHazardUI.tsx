import type { ComponentProps } from 'react';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Marker } from 'react-native-maps';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../../components/Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { HudModalCard } from '../../components/hud/HudModalCard';
import { HudPanel } from '../../components/hud/HudPanel';
import type { RoadHazard, RoadHazardType } from '../../types/roadHazard';
import { EXAMPLE_HAZARD_PREFIX, hazardTitles } from '../../utils/roadHazards';
import { colors, fonts } from '../../shared/theme';

const hazardIcons: Record<RoadHazardType, ComponentProps<typeof MaterialCommunityIcons>['name']> = {
  radar: 'cctv',
  gravel: 'alert-rhombus',
  roadwork: 'traffic-cone',
  police: 'shield-alert',
};

const hazardTypes: RoadHazardType[] = ['radar', 'gravel', 'roadwork', 'police'];

export function HazardMarkers({ hazards }: { hazards: RoadHazard[] }) {
  return hazards.map((hazard) => {
    const example = hazard.id.startsWith(EXAMPLE_HAZARD_PREFIX);
    const color = hazard.type === 'radar' ? colors.danger : colors.hazard;
    return (
      <Marker
        key={hazard.id}
        coordinate={{ latitude: hazard.latitude, longitude: hazard.longitude }}
        title={hazard.title}
        description={example ? 'Aviso de prueba, no es un peligro real.' : undefined}
        anchor={{ x: 0.5, y: 0.5 }}
        // Drawn once: the marker does not change while it is on the map.
        tracksViewChanges={false}
      >
        <View style={styles.markerContainer}>
          <View style={[styles.marker, { borderColor: color }]}>
            <MaterialCommunityIcons name={hazardIcons[hazard.type]} size={23} color={color} />
          </View>
          {example ? <Text style={styles.exampleBadge}>EJEMPLO</Text> : null}
        </View>
      </Marker>
    );
  });
}

interface HazardBannerProps {
  hazard: RoadHazard;
  distance: number;
  busy: boolean;
  onConfirm: () => void;
  onRemove: () => void;
}

export function HazardBanner({ hazard, distance, busy, onConfirm, onRemove }: HazardBannerProps) {
  return (
    <HudPanel corners={['tr', 'bl']} cut={12} fill={colors.background} borderColor={colors.hazard} style={styles.banner}>
      <View accessibilityLiveRegion="polite" style={styles.bannerHeading}>
        <MaterialCommunityIcons
          name={hazardIcons[hazard.type]}
          size={28}
          color={hazard.type === 'radar' ? colors.danger : colors.hazard}
        />
        <Text style={styles.bannerTitle}>{hazard.title} · {Math.round(distance)} m</Text>
      </View>
      {hazard.id.startsWith(EXAMPLE_HAZARD_PREFIX) ? (
        <Text style={styles.exampleNotice}>Aviso de prueba: no es un peligro real.</Text>
      ) : null}
      <View style={styles.bannerActions}>
        <Pressable accessibilityRole="button" disabled={busy} onPress={onConfirm} style={({ pressed }) => [styles.bannerButton, pressed && styles.pressed]}>
          <HudPanel corners={['br']} cut={10} fill={colors.primary} borderColor={colors.primary} style={styles.bannerButtonShape}>
            <Text style={styles.confirmText}>Confirmar</Text>
          </HudPanel>
        </Pressable>
        <Pressable accessibilityRole="button" disabled={busy} onPress={onRemove} style={({ pressed }) => [styles.bannerButton, pressed && styles.pressed]}>
          <HudPanel corners={['br']} cut={10} fill={colors.background} borderColor={colors.textBright} style={styles.bannerButtonShape}>
            <Text style={styles.removeText}>Ya no está</Text>
          </HudPanel>
        </Pressable>
      </View>
    </HudPanel>
  );
}

interface ReportHazardModalProps {
  visible: boolean;
  busy: boolean;
  canReport: boolean;
  hasLocation: boolean;
  error: string | null;
  onClose: () => void;
  onReport: (type: RoadHazardType) => void;
}

export function ReportHazardModal({ visible, busy, canReport, hasLocation, error, onClose, onReport }: ReportHazardModalProps) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={[styles.backdrop, { paddingBottom: Math.max(insets.bottom, 16) }]}>
        <HudModalCard title="Reportar peligro" code="01" label="CARRETERA / AVISO" onClose={onClose} style={styles.sheet}>
          <Text style={styles.sheetDescription}>Se guardará tu posición GPS actual en este dispositivo.</Text>
          {!hasLocation ? <Text accessibilityRole="alert" style={styles.error}>Esperando una posición GPS actual.</Text> : null}
          {hasLocation && !canReport && !error ? <Text style={styles.sheetDescription}>Cargando avisos...</Text> : null}
          {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
          <ScrollView contentContainerStyle={styles.options} keyboardShouldPersistTaps="handled">
            {hazardTypes.map((type) => (
              <Pressable
                key={type}
                accessibilityRole="button"
                accessibilityState={{ disabled: busy || !canReport }}
                disabled={busy || !canReport}
                onPress={() => onReport(type)}
                style={({ pressed }) => [(busy || !canReport) && styles.disabled, pressed && styles.pressed]}
              >
                <HudPanel corners={['tr']} cut={10} fill={colors.surface} style={styles.option}>
                  <MaterialCommunityIcons name={hazardIcons[type]} size={28} color={type === 'radar' ? colors.danger : colors.hazard} />
                  <Text style={styles.optionText}>{hazardTitles[type]}</Text>
                </HudPanel>
              </Pressable>
            ))}
          </ScrollView>
        </HudModalCard>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  markerContainer: { alignItems: 'center' },
  marker: {
    width: 42, height: 42, borderTopRightRadius: 12, borderWidth: 2,
    backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center',
  },
  exampleBadge: {
    color: colors.textBright, backgroundColor: colors.background, fontFamily: fonts.mono, fontSize: 9,
    paddingHorizontal: 3,
  },
  banner: { padding: 12, gap: 8 },
  bannerHeading: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  // The hazard notice of Salida stays pure white: it has to read in full sun.
  bannerTitle: { flex: 1, color: colors.textBright, fontSize: 19, fontWeight: '900' },
  exampleNotice: { color: colors.textBright, fontSize: 13, fontWeight: '700' },
  bannerActions: { flexDirection: 'row', gap: 10 },
  bannerButton: { flex: 1 },
  bannerButtonShape: { minHeight: 56, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  confirmText: { color: colors.onPrimary, fontSize: 17, fontWeight: '900' },
  removeText: { color: colors.textBright, fontSize: 17, fontWeight: '900' },
  pressed: { opacity: 0.75 },
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: colors.backdrop, paddingHorizontal: 12 },
  sheet: { maxHeight: '90%' },
  sheetDescription: { color: colors.textMuted, fontSize: 15 },
  options: { gap: 10, paddingBottom: 4 },
  option: { minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: 16, paddingHorizontal: 18 },
  optionText: { color: colors.text, fontSize: 19, fontWeight: '700' },
  disabled: { opacity: 0.5 },
  error: { color: colors.dangerText, fontSize: 15 },
});
