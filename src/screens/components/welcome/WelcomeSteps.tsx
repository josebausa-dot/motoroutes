import { useState } from 'react';
import { Platform, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../../../components/Text';
import { PrivacyPolicyLink } from '../../../components/PrivacyPolicyLink';
import { requestWelcomeLocationPermissions } from '../../../services/backgroundLocation';
import { acceptSafetyNotice } from '../../../services/safetyNoticeStorage';
import { useCompactLayout } from '../../../hooks/useCompactLayout';
import { WelcomeHelmetPanel } from './WelcomeArt';
import { WelcomeLayout, WelcomePrimaryButton, WelcomeRow, WelcomeTextButton, welcomeText } from './WelcomeLayout';

export interface WelcomeStepProps {
  progress: { step: number; total: number } | null;
  onNext: () => void;
}

/** Decorative pieces: the text next to them already says it all, so VoiceOver skips them. */
export const decorative = {
  accessibilityElementsHidden: true,
  importantForAccessibility: 'no-hide-descendants',
} as const;

const features = ['Graba con el móvil en el soporte', 'Planifica rutas con curvas', 'Tus rodadas y tus motos'];

/** Screen 1 (Figma "Bienvenida"): MOTOROUTES, the helmet panel, the promise and EMPEZAR. */
export function WelcomeIntroStep({ progress, onNext }: WelcomeStepProps) {
  const compact = useCompactLayout();
  return (
    <WelcomeLayout
      title="MOTOROUTES"
      section="BIENVENIDA"
      progress={progress}
      footer={<WelcomePrimaryButton label="EMPEZAR" trailingIcon="arrow-top-right" onPress={onNext} />}
    >
      <View style={welcomeStepStyles.intro}>
        <WelcomeHelmetPanel helmetSize={compact ? 64 : 110} />
        <Text accessibilityRole="header" style={welcomeText.title}>Cada curva, registrada.</Text>
        <Text style={welcomeText.body}>
          Graba tus salidas, planifica rutas con curvas y lleva el control de tus motos.
        </Text>
        <View style={welcomeStepStyles.lines}>
          {features.map((text, index) => <WelcomeRow key={text} index={index} title={text} />)}
        </View>
      </View>
    </WelcomeLayout>
  );
}

const guarantees = (android: boolean) => [
  'Solo mientras grabas una salida',
  `Tus rutas se quedan en tu ${android ? 'móvil' : 'iPhone'}`,
  'Puedes cambiarlo en Ajustes',
];

/**
 * Screen 2 (Figma "Permiso de ubicación"): asks "While Using" and then "Always".
 * Denying or "Ahora no" carries on: Iniciar explains what is missing later.
 */
export function WelcomeLocationStep({ progress, onNext }: WelcomeStepProps) {
  const android = Platform.OS === 'android';
  const [isAsking, setIsAsking] = useState(false);
  const allow = async () => {
    setIsAsking(true);
    await requestWelcomeLocationPermissions();
    onNext();
  };
  return (
    <WelcomeLayout
      title="Ubicación"
      section="PERMISOS"
      progress={progress}
      footer={(
        <>
          <WelcomePrimaryButton label="PERMITIR UBICACIÓN" busy={isAsking} onPress={() => void allow()} />
          <WelcomeTextButton label="Ahora no" busy={isAsking} onPress={onNext} />
        </>
      )}
    >
      <ScrollView contentContainerStyle={welcomeStepStyles.block} showsVerticalScrollIndicator={false}>
        <Text accessibilityRole="header" style={welcomeText.title}>Graba aunque bloquees el móvil</Text>
        {android ? (
          <Text style={welcomeText.body}>
            Mientras grabas, MotoRoutes muestra una notificación fija y sigue usando tu ubicación con la pantalla
            apagada. En el siguiente aviso, elige «Mientras se usa la app».
          </Text>
        ) : (
          <Text style={welcomeText.body}>
            Para seguir grabando tu salida con la pantalla apagada, MotoRoutes necesita tu ubicación también en
            segundo plano. En el siguiente aviso, elige «Permitir siempre».
          </Text>
        )}
        <View style={welcomeStepStyles.rows}>
          {guarantees(android).map((text, index) => <WelcomeRow key={text} index={index} title={text} boxed />)}
        </View>
      </ScrollView>
    </WelcomeLayout>
  );
}

const rules: { title: string; detail: string }[] = [
  { title: 'No toques el móvil en marcha', detail: 'Para antes de mirar o pulsar nada.' },
  { title: 'Llévalo en un soporte firme', detail: 'Bien sujeto y a la vista, sin taparte.' },
  { title: 'Las normas mandan', detail: 'Señales y normas de tráfico, por encima de la app.' },
  { title: 'La app puede fallar', detail: 'Rutas, avisos y GPS no son infalibles.' },
];

/**
 * Screen 3 (Figma "Seguridad"): replaces the old SafetyNotice and records the
 * acceptance with SAFETY_NOTICE_VERSION, as before.
 */
export function WelcomeSafetyStep({ progress, onNext }: WelcomeStepProps) {
  const accept = () => {
    // If saving fails, the notice simply shows again on the next launch.
    acceptSafetyNotice().catch(() => undefined);
    onNext();
  };
  return (
    <WelcomeLayout
      title="Seguridad"
      section="EN CARRETERA"
      progress={progress}
      footer={(
        <WelcomePrimaryButton
          label="ENTENDIDO"
          accessibilityLabel="Entendido, aceptar el aviso de seguridad"
          onPress={accept}
        />
      )}
    >
      <ScrollView contentContainerStyle={welcomeStepStyles.block} showsVerticalScrollIndicator={false}>
        <Text accessibilityRole="header" style={welcomeText.title}>Tu seguridad, primero</Text>
        <Text style={welcomeText.body}>MotoRoutes te acompaña, pero tú mandas en la carretera.</Text>
        <View style={welcomeStepStyles.rows}>
          {rules.map((rule, index) => <WelcomeRow key={rule.title} index={index} title={rule.title} detail={rule.detail} boxed />)}
        </View>
        <PrivacyPolicyLink />
      </ScrollView>
    </WelcomeLayout>
  );
}

export const welcomeStepStyles = StyleSheet.create({
  intro: { flex: 1, gap: 12 },
  lines: { marginTop: 4 },
  block: { gap: 12, paddingBottom: 8 },
  rows: { gap: 10, marginTop: 6 },
});
