import { ActivityIndicator, FlatList, Pressable, StyleSheet, View } from 'react-native';
import { Text } from '../../../components/Text';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { PlannedRoute } from '../../../types/route';
import { formatMinutes } from '../../../shared/lib/format';
import { plannerStyles } from './plannerStyles';
import { colors, fonts } from '../../../shared/theme';
import { HudButton, HudModalCard, HudPanel } from '../../../components/hud';

interface SavedPlansViewProps {
  routes: PlannedRoute[];
  selectedId: string | null;
  confirmDeleteId: string | null;
  error: string | null;
  busy: boolean;
  hasSelection: boolean;
  onSelect: (id: string) => void;
  onAskDelete: (id: string | null) => void;
  onDelete: (id: string) => void;
  onRetry: () => void;
  onLoad: () => void;
  onClose: () => void;
}

/** "Mis Rutas Planificadas" (SavedPlans screen): pick a saved plan to load in Salida, or delete it. */
export function SavedPlansView(props: SavedPlansViewProps) {
  const { routes, selectedId, confirmDeleteId, error, busy } = props;
  return (
    <SafeAreaView style={plannerStyles.modalBackdrop}>
        <HudModalCard title="Mis Rutas Planificadas" code="02" label="PLANIFICAR / GUARDADAS" style={styles.listModal}>
          {routes.length > 0 ? (
            <Text style={plannerStyles.modalDescription}>Selecciona una ruta para cargarla en Salida.</Text>
          ) : null}
          {error ? (
            <View style={plannerStyles.errorRow}>
              <Text accessibilityRole="alert" style={plannerStyles.errorText}>{error}</Text>
              <Pressable accessibilityRole="button" disabled={busy} onPress={props.onRetry} style={plannerStyles.retry}>
                <Text style={plannerStyles.retryText}>Reintentar</Text>
              </Pressable>
            </View>
          ) : null}
          {busy && routes.length === 0 ? (
            <ActivityIndicator color={colors.primary} />
          ) : (
            <FlatList
              style={styles.routeList}
              keyboardShouldPersistTaps="handled"
              data={routes}
              keyExtractor={(savedRoute) => savedRoute.id}
              extraData={{ selectedId, confirmDeleteId, busy }}
              ListEmptyComponent={error ? undefined : (
                <Text style={plannerStyles.modalDescription}>Aún no tienes rutas planificadas guardadas.</Text>
              )}
              renderItem={({ item: savedRoute }) => (
                <HudPanel
                  corners={['tr']}
                  cut={10}
                  fill={colors.surface}
                  borderColor={selectedId === savedRoute.id ? colors.primary : colors.metal}
                  style={styles.routeCard}
                >
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Seleccionar ${savedRoute.name}`}
                    accessibilityState={{ selected: selectedId === savedRoute.id }}
                    disabled={busy}
                    onPress={() => props.onSelect(savedRoute.id)}
                    style={styles.routeSelection}
                  >
                    <Text style={styles.routeName}>
                      {selectedId === savedRoute.id ? '✓ ' : ''}{savedRoute.name}
                    </Text>
                    <Text style={styles.routeMeta}>
                      {savedRoute.distanceKm.toFixed(1)} km · {formatMinutes(savedRoute.estimatedMinutes)}
                    </Text>
                  </Pressable>
                  {confirmDeleteId === savedRoute.id ? (
                    <View style={plannerStyles.actions}>
                      <HudButton variant="secondary" label="Cancelar" disabled={busy} onPress={() => props.onAskDelete(null)} height={48} style={plannerStyles.actionButton} />
                      <HudButton variant="secondary" destructive label="Confirmar eliminación" disabled={busy} onPress={() => props.onDelete(savedRoute.id)} height={48} style={plannerStyles.actionButton} />
                    </View>
                  ) : (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Eliminar ${savedRoute.name}`}
                      disabled={busy}
                      onPress={() => props.onAskDelete(savedRoute.id)}
                      style={styles.deleteButton}
                    >
                      <Text style={styles.deleteText}>Eliminar</Text>
                    </Pressable>
                  )}
                </HudPanel>
              )}
            />
          )}
          <View style={plannerStyles.actions}>
            <HudButton variant="secondary" label="Cerrar" disabled={busy} onPress={props.onClose} height={52} style={plannerStyles.actionButton} />
            <HudButton
              label="Cargar en Salida"
              disabled={busy || !props.hasSelection}
              onPress={props.onLoad}
              height={52}
              style={plannerStyles.actionButton}
            />
          </View>
        </HudModalCard>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  listModal: { maxHeight: '85%' },
  routeList: { flexGrow: 0, flexShrink: 1 },
  routeCard: { padding: 12, marginBottom: 8, gap: 4 },
  routeSelection: { minHeight: 48, justifyContent: 'center', gap: 2 },
  routeName: { color: colors.title, fontWeight: '800', fontSize: 15 },
  routeMeta: { color: colors.data, fontFamily: fonts.mono, fontSize: 12 },
  deleteButton: { minHeight: 44, alignSelf: 'flex-start', justifyContent: 'center' },
  deleteText: { color: colors.dangerText, fontFamily: fonts.mono, fontSize: 12, letterSpacing: 0.8, textTransform: 'uppercase' },
});
