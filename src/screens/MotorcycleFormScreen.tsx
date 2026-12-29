import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { GarageStackParamList } from '../navigation/types';
import { MotorcycleFormView } from './components/garage/MotorcycleFormView';
import { useMotorcycleForm } from './components/garage/useMotorcycleForm';

type MotorcycleFormScreenProps = NativeStackScreenProps<GarageStackParamList, 'MotorcycleForm'>;

/**
 * Add a motorcycle, or edit the one whose ID comes in the params: there it can
 * also become the motorcycle in use or be deleted. The list reloads on focus.
 */
export default function MotorcycleFormScreen({ navigation, route }: MotorcycleFormScreenProps) {
  const motorcycleId = route.params?.motorcycleId;
  const motorcycleForm = useMotorcycleForm(
    motorcycleId,
    () => navigation.goBack(),
    // Deleted from its detail: straight back to the list.
    () => navigation.popTo('GarageList'),
  );

  return (
    <MotorcycleFormView
      isEditing={motorcycleId !== undefined}
      isLoading={motorcycleForm.isLoading}
      form={motorcycleForm.form}
      onChange={motorcycleForm.updateForm}
      error={motorcycleForm.error}
      isSaving={motorcycleForm.isSaving}
      onSave={() => void motorcycleForm.save()}
      onClose={() => navigation.goBack()}
      inUse={motorcycleForm.inUse}
      onMarkInUse={motorcycleForm.markInUse}
      onDelete={motorcycleForm.confirmDelete}
    />
  );
}
