import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Switch, View } from 'react-native';
import { Text } from '../../../components/Text';
import { SafeAreaView } from 'react-native-safe-area-context';
import { HudButton } from '../../../components/hud/HudButton';
import { HudModalCard } from '../../../components/hud/HudModalCard';
import { HudPanel } from '../../../components/hud/HudPanel';
import { NotificationSettingsPanel } from '../../../components/NotificationSettingsPanel';
import { PrivacyPolicyLink } from '../../../components/PrivacyPolicyLink';
import type { Motorcycle } from '../../../types/motorcycle';
import { GroupAlertSettingsPanel } from './GroupAlertSettingsPanel';
import { trackerStyles } from './trackerStyles';
import { colors, fonts } from '../../../shared/theme';

interface RideControlsModalProps {
  visible: boolean;
  onClose: () => void;
  /** "GRABANDO RUTA", the route shown, "GPS ACTIVO"… */
  statusTitle: string;
  errors: string[];
  isSearchingGps: boolean;
  canRetryLocation: boolean;
  onRetryLocation: () => void;
  canRetryHazards: boolean;
  onRetryHazards: () => void;
  /** Motorcycle choice is only offered before starting a ride. */
  showMotorcycles: boolean;
  motorcycles: Motorcycle[];
  selectedMotorcycleId: string | null;
  onSelectMotorcycle: (id: string) => void;
  onAddMotorcycle: () => void;
  canCloseShownRoute: boolean;
  onCloseShownRoute: () => void;
  averageSpeedKmh: number | null;
  /** "Medir inclinación": the lean is measured while recording (on by default). */
  leanEnabled: boolean;
  onChangeLeanEnabled: (enabled: boolean) => void;
  /** Development builds only: opens the first-time welcome again to test it. */
  onReplayWelcome: () => void;
}

/**
 * Secondary ride options (P1.6 moved the key actions out to the map and the panel).
 * Saving the last ride is not here: the map button opens the SaveRide screen directly,
 * so no dialog has to wait for another to close (P2.1).
 */
export function RideControlsModal(props: RideControlsModalProps) {
  // "Avisos" opens in the same card: two modals on top of each other misbehave on iOS.
  const [showNotifications, setShowNotifications] = useState(false);
  // Closed, it opens again on the controls (adjusted while rendering, as React recommends).
  const [wasVisible, setWasVisible] = useState(props.visible);
  if (wasVisible !== props.visible) {
    setWasVisible(props.visible);
    if (!props.visible) setShowNotifications(false);
  }

  return (
    <Modal
      visible={props.visible}
      transparent
      animationType="fade"
      onRequestClose={props.onClose}
    >
      <View style={trackerStyles.modalBackdrop}>
        <SafeAreaView style={trackerStyles.modalSafeArea}>
          {showNotifications ? (
            <HudModalCard title="Avisos" code="01" label="COCKPIT / AVISOS" onClose={props.onClose} style={styles.card}>
              <ScrollView contentContainerStyle={styles.content}>
                <NotificationSettingsPanel />
                <HudButton label="VOLVER A CONTROLES" variant="secondary" icon="arrow-left" height={48} onPress={() => setShowNotifications(false)} />
              </ScrollView>
            </HudModalCard>
          ) : (
          <HudModalCard title="Controles de salida" code="01" label="COCKPIT / CONTROLES" onClose={props.onClose} style={styles.card}>
            <ScrollView contentContainerStyle={styles.content}>
              <Text style={styles.status}>{props.statusTitle}</Text>
              {props.errors.map((message, index) => (
                <Text key={index} accessibilityRole="alert" style={trackerStyles.errorBanner}>{message}</Text>
              ))}
              {props.isSearchingGps ? <Text style={styles.optionText}>Buscando tu posición GPS...</Text> : null}
              {props.canRetryLocation ? (
                <HudButton label="Reintentar GPS" variant="secondary" icon="crosshairs-gps" height={48} onPress={props.onRetryLocation} />
              ) : null}
              {props.canRetryHazards ? (
                <HudButton label="Reintentar avisos" variant="secondary" icon="refresh" height={48} onPress={props.onRetryHazards} />
              ) : null}
              {props.showMotorcycles ? (
                props.motorcycles.length === 0 ? (
                  <HudButton label="Añadir moto en Garaje" variant="secondary" icon="plus" height={48} onPress={props.onAddMotorcycle} />
                ) : (
                  <>
                    <Text style={styles.label}>MOTO PARA ESTA SALIDA</Text>
                    <ScrollView horizontal contentContainerStyle={styles.motorcycleOptions} showsHorizontalScrollIndicator={false}>
                      {props.motorcycles.map((motorcycle) => {
                        const isSelected = motorcycle.id === props.selectedMotorcycleId;
                        return (
                          <Pressable
                            key={motorcycle.id}
                            accessibilityRole="button"
                            accessibilityState={{ selected: isSelected }}
                            onPress={() => props.onSelectMotorcycle(motorcycle.id)}
                            style={({ pressed }) => pressed && trackerStyles.pressedButton}
                          >
                            <HudPanel
                              corners={['tr']}
                              cut={10}
                              fill={isSelected ? colors.primarySurface : colors.surface}
                              borderColor={isSelected ? colors.primary : colors.border}
                              style={styles.motorcycleOption}
                            >
                              <MaterialCommunityIcons name="motorbike" size={21} color={isSelected ? colors.primary : colors.textMuted} />
                              <View style={styles.motorcycleOptionText}>
                                <Text numberOfLines={1} style={styles.motorcycleOptionName}>{motorcycle.brand} {motorcycle.model}</Text>
                                <Text style={styles.motorcycleOptionYear}>{motorcycle.year}</Text>
                              </View>
                            </HudPanel>
                          </Pressable>
                        );
                      })}
                    </ScrollView>
                  </>
                )
              ) : null}
              {props.canCloseShownRoute ? (
                <HudButton label="Cerrar ruta mostrada" variant="secondary" icon="map-marker-remove-outline" height={48} onPress={props.onCloseShownRoute} />
              ) : null}
              <HudPanel corners={['tr']} cut={10} fill={colors.surface} style={styles.toggle}>
                <View style={styles.toggleText}>
                  <Text style={styles.toggleTitle}>Medir inclinación</Text>
                  <Text style={styles.toggleDetail}>Solo mientras grabas. Estimación del móvil en el soporte; no es un dato de seguridad.</Text>
                </View>
                <Switch
                  accessibilityLabel="Medir inclinación"
                  value={props.leanEnabled}
                  onValueChange={props.onChangeLeanEnabled}
                  trackColor={{ false: colors.metal, true: colors.data }}
                  thumbColor={colors.text}
                  ios_backgroundColor={colors.metal}
                />
              </HudPanel>
              <GroupAlertSettingsPanel />
              <HudButton label="Avisos" variant="secondary" icon="bell-outline" trailingIcon="chevron-right" height={48} onPress={() => setShowNotifications(true)} />
              <View accessible style={styles.average}>
                <Text style={styles.label}>VELOCIDAD MEDIA</Text>
                <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={styles.averageValue}>
                  {props.averageSpeedKmh === null ? '--' : props.averageSpeedKmh.toFixed(1)} km/h
                </Text>
              </View>
              <PrivacyPolicyLink />
              {__DEV__ ? (
                // Development builds only, to test the first-time welcome without reinstalling.
                <HudButton label="Ver bienvenida otra vez" variant="secondary" height={48} onPress={props.onReplayWelcome} />
              ) : null}
            </ScrollView>
          </HudModalCard>
          )}
        </SafeAreaView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  card: { maxHeight: '100%' },
  content: { gap: 12, paddingBottom: 4 },
  status: { color: colors.data, fontFamily: fonts.mono, fontSize: 12, letterSpacing: 0.8, textTransform: 'uppercase' },
  optionText: { color: colors.text, fontSize: 16, fontWeight: '600' },
  label: { color: colors.textMuted, fontFamily: fonts.mono, fontSize: 11, letterSpacing: 0.8 },
  motorcycleOptions: { gap: 9 },
  motorcycleOption: { width: 190, minHeight: 62, flexDirection: 'row', alignItems: 'center', gap: 9, paddingHorizontal: 12 },
  motorcycleOptionText: { flex: 1 },
  motorcycleOptionName: { color: colors.title, fontSize: 16, fontWeight: '700' },
  motorcycleOptionYear: { marginTop: 3, color: colors.textMuted, fontFamily: fonts.mono, fontSize: 11 },
  toggle: { minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 10 },
  toggleText: { flex: 1, gap: 2 },
  toggleTitle: { color: colors.title, fontSize: 16, fontWeight: '700' },
  toggleDetail: { color: colors.textMuted, fontSize: 12, lineHeight: 16 },
  average: { gap: 2 },
  averageValue: { paddingRight: 4, color: colors.data, fontFamily: fonts.figures, fontSize: 28 },
});
