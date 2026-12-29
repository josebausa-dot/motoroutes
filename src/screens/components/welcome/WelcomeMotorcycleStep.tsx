import { useState } from 'react';
import { KeyboardAvoidingView, ScrollView, StyleSheet } from 'react-native';
import { Text } from '../../../components/Text';
import { HudField, HudFieldRow } from '../../../components/hud/HudField';
import { saveMotorcycle, setActiveMotorcycleId } from '../../../services/motorcycleStorage';
import { colors } from '../../../shared/theme';
import { motorcycleFromForm, newMotorcycleId, type MotorcycleForm } from '../garage/useMotorcycleForm';
import { WelcomeLayout, WelcomePrimaryButton, WelcomeTextButton, welcomeText } from './WelcomeLayout';
import type { WelcomeStepProps } from './WelcomeSteps';

type FieldName = 'brand' | 'model' | 'year' | 'odometerKm';

/**
 * Screen 4 (Figma "Primera moto"): saves the motorcycle in the garage as the
 * one in use, checked like the Garaje form. "Lo haré más tarde" saves nothing.
 */
export function WelcomeMotorcycleStep({ progress, onNext }: WelcomeStepProps) {
  const [form, setForm] = useState<MotorcycleForm>({ brand: '', model: '', year: '', plate: '', odometerKm: '' });
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const change = (name: FieldName) => (value: string) => {
    setForm((current) => ({ ...current, [name]: name === 'odometerKm' ? value.replace(',', '.') : value }));
  };
  const fieldProps = (name: FieldName) => ({ value: form[name], onChangeText: change(name) });

  const save = async () => {
    const motorcycle = motorcycleFromForm(form, newMotorcycleId());
    if (typeof motorcycle === 'string') {
      setError(motorcycle);
      return;
    }
    setIsSaving(true);
    setError(null);
    try {
      await saveMotorcycle(motorcycle);
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'No se pudo guardar la moto.');
      setIsSaving(false);
      return;
    }
    // Saved: if only marking it in use fails, Salida still picks it when it is the only one.
    await setActiveMotorcycleId(motorcycle.id).catch(() => undefined);
    onNext();
  };

  return (
    <KeyboardAvoidingView style={styles.flex} behavior="padding">
      <WelcomeLayout
        title="Primera moto"
        section="BIENVENIDA"
        progress={progress}
        footer={(
          <>
            <WelcomePrimaryButton label="GUARDAR Y EMPEZAR" busy={isSaving} onPress={() => void save()} />
            <WelcomeTextButton label="Lo haré más tarde" busy={isSaving} onPress={onNext} />
          </>
        )}
      >
        <ScrollView contentContainerStyle={styles.form} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <Text accessibilityRole="header" style={welcomeText.title}>¿Con qué moto sales?</Text>
          <Text style={[welcomeText.body, styles.intro]}>La usaremos para sumar los km de cada salida a su odómetro.</Text>
          <HudField {...fieldProps('brand')} label="MARCA" accessibilityLabel="Marca" placeholder="Ej. Yamaha" autoCapitalize="words" maxLength={40} />
          <HudField {...fieldProps('model')} label="MODELO" accessibilityLabel="Modelo" placeholder="Ej. MT-07" autoCapitalize="characters" maxLength={40} />
          <HudFieldRow>
            <HudField {...fieldProps('year')} label="AÑO" accessibilityLabel="Año" placeholder="2021" keyboardType="number-pad" maxLength={4} />
            <HudField {...fieldProps('odometerKm')} label="KILÓMETROS" accessibilityLabel="Kilómetros" placeholder="0" keyboardType="decimal-pad" maxLength={9} />
          </HudFieldRow>
          {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
        </ScrollView>
      </WelcomeLayout>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.background },
  form: { gap: 12, paddingBottom: 8 },
  intro: { marginBottom: 4 },
  error: { color: colors.dangerText, fontSize: 14, lineHeight: 20 },
});
