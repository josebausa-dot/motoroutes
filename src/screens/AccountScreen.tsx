import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useState } from 'react';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../components/Text';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Avatar } from '../components/Avatar';
import { HudButton } from '../components/hud/HudButton';
import { HudField } from '../components/hud/HudField';
import { HudHeader } from '../components/hud/HudHeader';
import { HudPanel } from '../components/hud/HudPanel';
import { useAccount } from '../hooks/useAccount';
import type { GroupRidesStackParamList } from '../navigation/types';
import { cleanDisplayName, DISPLAY_NAME_MAX } from '../services/account/accountService';
import { colors } from '../shared/theme';
import { useCompactLayout } from '../hooks/useCompactLayout';

type AccountScreenProps = NativeStackScreenProps<GroupRidesStackParamList, 'Account'>;

/**
 * The rider's account, for Quedadas (HUD, no exact Figma screen): the name
 * others see (and its initial), signing out, and deleting the account with
 * everything it has on the server.
 */
export default function AccountScreen({ navigation }: AccountScreenProps) {
  const account = useAccount();
  const compact = useCompactLayout();
  // Android (Google account): its own wording, and the form moves up for the keyboard (edge to edge).
  const android = Platform.OS === 'android';
  const savedName = account.profile?.displayName ?? '';
  const [name, setName] = useState(savedName);
  const [saved, setSaved] = useState(false);
  const valid = cleanDisplayName(name) !== null;
  const changed = cleanDisplayName(name) !== savedName;

  const save = async () => {
    setSaved(false);
    if (await account.rename(name)) setSaved(true);
  };

  const signOut = async () => {
    await account.signOut();
    navigation.goBack();
  };

  const confirmDelete = () => {
    Alert.alert(
      '¿Borrar tu cuenta?',
      android
        ? 'Se borrarán del servidor tu cuenta, tu nombre y tus quedadas, y MotoRoutes dejará de tener acceso a tu cuenta de Google. '
          + 'Tus rodadas, rutas y motos de este móvil no se tocan.'
        : 'Se borrarán del servidor tu cuenta, tu nombre y tus quedadas. Tus rodadas, rutas y motos de este iPhone no se tocan. '
          + 'Apple te pedirá confirmarlo una vez más.',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Borrar cuenta',
          style: 'destructive',
          onPress: () => {
            void account.deleteAccount().then((deleted) => {
              if (deleted) navigation.goBack();
            });
          },
        },
      ],
    );
  };

  const header = (
    <HudHeader title="Tu cuenta" code="04" section="RED / CUENTA" compact={compact} onBack={() => navigation.goBack()} backLabel="Cerrar" />
  );

  if (!account.profile) {
    return (
      <SafeAreaView style={[styles.screen, styles.content]}>
        {header}
        <Text style={styles.body}>No has iniciado sesión.</Text>
      </SafeAreaView>
    );
  }

  const canSave = valid && changed && !account.busy;
  return (
    <SafeAreaView style={styles.screen}>
      <KeyboardAvoidingView style={styles.screen} behavior={android ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {header}
        <HudPanel corners={['tr']} cut={10} style={styles.identity}>
          <Avatar name={cleanDisplayName(name) ?? savedName} size={64} />
          <Text style={[styles.body, styles.identityText]}>
            {`Es solo para las quedadas. Tus rodadas, rutas y motos siguen en este ${android ? 'móvil' : 'iPhone'}.`}
          </Text>
        </HudPanel>

        <HudField
          label="NOMBRE VISIBLE"
          accessibilityLabel="Nombre visible"
          accessibilityHint="Es el nombre que verán los demás en las quedadas"
          value={name}
          onChangeText={(text) => {
            setName(text);
            setSaved(false);
          }}
          maxLength={DISPLAY_NAME_MAX + 10}
          autoCapitalize="words"
          autoCorrect={false}
          returnKeyType="done"
          onSubmitEditing={() => void save()}
        />
        {!valid ? <Text style={styles.hint}>Escribe entre 1 y {DISPLAY_NAME_MAX} caracteres.</Text> : null}
        {saved ? <Text accessibilityLiveRegion="polite" style={[styles.hint, styles.saved]}>Nombre guardado.</Text> : null}
        <HudButton label="GUARDAR NOMBRE" disabled={!canSave} onPress={() => void save()} />

        {account.busy ? <ActivityIndicator color={colors.primary} /> : null}
        {account.error ? <Text accessibilityRole="alert" style={styles.error}>{account.error}</Text> : null}

        <View style={styles.separator} />
        <HudButton label="Cerrar sesión" variant="secondary" icon="logout" disabled={account.busy} onPress={() => void signOut()} />
        <HudButton
          label="Borrar cuenta"
          variant="secondary"
          destructive
          icon="trash-can-outline"
          accessibilityHint="Borra tu cuenta y tus datos del servidor"
          disabled={account.busy}
          onPress={confirmDelete}
        />
      </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { gap: 12, paddingHorizontal: 16, paddingTop: 8, paddingBottom: 32 },
  identity: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14 },
  identityText: { flex: 1 },
  body: { color: colors.textMuted, fontSize: 15, lineHeight: 21 },
  hint: { color: colors.textMuted, fontSize: 13 },
  saved: { color: colors.data },
  error: { color: colors.warningText, fontSize: 14, textAlign: 'center' },
  separator: { height: StyleSheet.hairlineWidth, backgroundColor: colors.metal, marginVertical: 8 },
});
