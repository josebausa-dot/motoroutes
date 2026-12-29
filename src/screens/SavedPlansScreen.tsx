import { useEffect } from 'react';
import type { CompositeScreenProps } from '@react-navigation/native';
import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { setActivePlannedRoute } from '../hooks/useActivePlannedRoute';
import type { PlannerStackParamList, RootTabParamList } from '../navigation/types';
import { SavedPlansView } from './components/planner/SavedPlansView';
import { usePlanList } from './components/planner/useSavedPlans';

type SavedPlansScreenProps = CompositeScreenProps<
  NativeStackScreenProps<PlannerStackParamList, 'SavedPlans'>,
  BottomTabScreenProps<RootTabParamList>
>;

/**
 * "Mis Rutas Planificadas" as a screen of the Planificar stack. Loading a plan
 * makes it the route Salida follows and switches to that tab: no dialog has to
 * wait for another to close any more (P2.1).
 */
export default function SavedPlansScreen({ navigation }: SavedPlansScreenProps) {
  const plans = usePlanList();
  const { load } = plans;

  useEffect(() => {
    void load();
    // Loads once when the screen opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const loadSelected = () => {
    if (!plans.selected || plans.busy) return;
    setActivePlannedRoute(plans.selected);
    navigation.goBack();
    navigation.navigate('Salida', { screen: 'TrackerHome' });
  };

  return (
    <SavedPlansView
      routes={plans.routes}
      selectedId={plans.selectedId}
      confirmDeleteId={plans.confirmDeleteId}
      error={plans.error}
      busy={plans.busy}
      hasSelection={plans.selected !== null}
      onSelect={plans.select}
      onAskDelete={plans.askDelete}
      onDelete={(id) => void plans.remove(id)}
      onRetry={() => void plans.load()}
      onLoad={loadSelected}
      onClose={() => navigation.goBack()}
    />
  );
}
