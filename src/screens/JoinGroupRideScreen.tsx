import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useState } from 'react';
import { Platform, StyleSheet, TextInput } from 'react-native';
import { inputMaxFontScale, Text } from '../components/Text';
import { SafeAreaView } from 'react-native-safe-area-context';
import { HudButton } from '../components/hud/HudButton';
import { HudFieldBox } from '../components/hud/HudField';
import { HudHeader } from '../components/hud/HudHeader';
import { refreshGroupRides } from '../hooks/useGroupRides';
import type { GroupRidesStackParamList } from '../navigation/types';
import { GroupRideError, joinGroupRide } from '../services/groupRides/groupRideService';
import { parseInviteCode, typingInviteCode } from '../services/groupRides/inviteCode';
import { colors, fonts } from '../shared/theme';
import { useCompactLayout } from '../hooks/useCompactLayout';

type JoinGroupRideScreenProps = NativeStackScreenProps<GroupRidesStackParamList, 'JoinGroupRide'>;

/**
 * Figma "Unirse con código": the six characters someone sent; joining opens the
 * ride to answer VOY or NO VOY.
 */
export default function JoinGroupRideScreen({ navigation }: JoinGroupRideScreenProps) {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const valid = parseInviteCode(code) !== null;
  const compact = useCompactLayout();
  // Android: rewriting the text on every key (capitals, the dash) breaks what the
  // keyboard is composing and the letters vanish. There it stays as typed, with a
  // keyboard without suggestions; parseInviteCode cleans it up when joining.
  const android = Platform.OS === 'android';

  const join = async () => {
    setBusy(true);
    setError(null);
    try {
      const rideId = await joinGroupRide(code);
      await refreshGroupRides();
      navigation.goBack();
      navigation.navigate('GroupRideDetail', { rideId });
    } catch (caught) {
      setError(caught instanceof GroupRideError ? caught.message : 'No se pudo unir. Vuelve a intentarlo.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={[styles.screen, styles.content]}>
      <HudHeader
        title="Unirse"
        code="04"
        section="RED / CÓDIGO DE INVITACIÓN"
        compact={compact}
        onBack={() => navigation.goBack()}
        backLabel="Cerrar"
      />
      <Text accessibilityRole="header" style={styles.headline}>Tu grupo te espera.</Text>
      <Text style={styles.body}>Escribe el código que te han pasado, por ejemplo K7M-42Q, para ver la quedada y decir si vas.</Text>
      <HudFieldBox label="CÓDIGO DE INVITACIÓN">
        <TextInput
          maxFontSizeMultiplier={inputMaxFontScale()}
          accessibilityLabel="Código de la quedada"
          value={code}
          onChangeText={(text) => {
            setCode(android ? text : typingInviteCode(text));
            setError(null);
          }}
          placeholder="K7M-42Q"
          placeholderTextColor={colors.textSubtle}
          selectionColor={colors.primary}
          autoCapitalize="characters"
          autoCorrect={false}
          autoComplete="off"
          keyboardType={android ? 'visible-password' : 'default'}
          autoFocus
          maxLength={7}
          returnKeyType="go"
          onSubmitEditing={() => {
            if (valid && !busy) void join();
          }}
          style={styles.input}
        />
      </HudFieldBox>
      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
      <HudButton label="UNIRME" disabled={!valid} busy={busy} onPress={() => void join()} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { gap: 16, paddingHorizontal: 16, paddingTop: 8 },
  // Italic letters lean right: a little room so the last one is not clipped.
  headline: { marginTop: 8, paddingRight: 6, color: colors.title, fontFamily: fonts.figures, fontSize: 34 },
  body: { color: colors.textMuted, fontSize: 16, lineHeight: 22 },
  input: { minHeight: 52, color: colors.text, fontSize: 28, fontWeight: '700', letterSpacing: 4 },
  error: { color: colors.warningText, fontSize: 14, textAlign: 'center' },
});
