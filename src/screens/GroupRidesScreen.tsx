import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import * as AppleAuthentication from 'expo-apple-authentication';
import { useCallback, useEffect } from 'react';
import { AccessibilityInfo, ActivityIndicator, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../components/Text';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Avatar } from '../components/Avatar';
import { HudButton } from '../components/hud/HudButton';
import { HudHeader } from '../components/hud/HudHeader';
import { HudPanel } from '../components/hud/HudPanel';
import { useAccount } from '../hooks/useAccount';
import { refreshGroupRides, useGroupRides } from '../hooks/useGroupRides';
import type { GroupRidesStackParamList } from '../navigation/types';
import { colors, fonts, MIN_TOUCH_SIZE } from '../shared/theme';
import { GroupRidesList } from './components/groupRides/GroupRidesList';
import { useCompactLayout } from '../hooks/useCompactLayout';

type GroupRidesScreenProps = NativeStackScreenProps<GroupRidesStackParamList, 'GroupRidesHome'>;

const NOTICES = { cancelled: 'Quedada cancelada' } as const;
/** How long a notice stays on screen. */
export const NOTICE_MS = 3000;

/**
 * Quedadas (Figma "Quedadas"): group rides need an account; the rest of the
 * app does not. Signed in: the rider's group rides, reloaded each time the
 * tab shows and when pulled down (no live connection, to save battery).
 */
export default function GroupRidesScreen({ navigation, route }: GroupRidesScreenProps) {
  const account = useAccount();
  const list = useGroupRides();
  // iPhone signs in with Apple; Android with Google.
  const android = Platform.OS === 'android';
  const signedIn = account.status === 'signedIn';
  const compact = useCompactLayout();
  const notice = route?.params?.notice ? NOTICES[route.params.notice] : null;

  // A short notice from the detail ("Quedada cancelada"): read aloud, then gone.
  useEffect(() => {
    if (!notice) return;
    AccessibilityInfo.announceForAccessibility(notice);
    const timer = setTimeout(() => navigation.setParams({ notice: undefined }), NOTICE_MS);
    return () => clearTimeout(timer);
  }, [notice, navigation]);

  useFocusEffect(
    useCallback(() => {
      if (signedIn) void refreshGroupRides();
    }, [signedIn]),
  );

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={styles.screen}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={signedIn ? (
          <RefreshControl refreshing={list.loading} onRefresh={() => void refreshGroupRides()} tintColor={colors.primary} />
        ) : undefined}
      >
        <HudHeader
          title="Quedadas"
          code="04"
          section="RED / SALIDAS EN GRUPO"
          compact={compact}
          accessory={signedIn && account.profile ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Tu cuenta: ${account.profile.displayName}`}
              accessibilityHint="Cambia tu nombre, cierra sesión o borra la cuenta"
              onPress={() => navigation.navigate('Account')}
              style={({ pressed }) => [styles.avatarButton, pressed && styles.pressed]}
            >
              <Avatar name={account.profile.displayName} />
            </Pressable>
          ) : undefined}
        />

        {account.status === 'loading' ? <ActivityIndicator color={colors.primary} size="large" style={styles.loading} /> : null}

        {account.status === 'unavailable' ? (
          <Card icon="account-group" title="Quedadas no disponibles">
            {`Las quedadas necesitan iniciar sesión con ${android ? 'Google' : 'Apple'}, que no está disponible en este dispositivo o en esta versión. El resto de MotoRoutes funciona igual.`}
          </Card>
        ) : null}

        {account.status === 'signedOut' ? (
          <>
            <Card icon="account-group" title="Sal en grupo">
              Crea quedadas, invita por WhatsApp y apúntate a las de tus amigos. Para eso necesitas una cuenta; el
              resto de MotoRoutes funciona sin ella y tus rodadas, rutas y motos no se suben.
            </Card>
            {android ? (
              <HudButton label="CONTINUAR CON GOOGLE" icon="google" busy={account.busy} onPress={() => void account.signIn()} />
            ) : (
              <AppleAuthentication.AppleAuthenticationButton
                buttonType={AppleAuthentication.AppleAuthenticationButtonType.SIGN_IN}
                buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.WHITE}
                cornerRadius={4}
                onPress={() => void account.signIn()}
                style={[styles.appleButton, account.busy && styles.disabled]}
              />
            )}
            {account.busy && !android ? <ActivityIndicator accessibilityLabel="Iniciando sesión" color={colors.primary} /> : null}
            <Text style={styles.note}>
              {`Solo guardamos tu nombre visible y un identificador de ${android ? 'Google' : 'Apple'}. Puedes borrar la cuenta cuando quieras.`}
            </Text>
          </>
        ) : null}

        {signedIn ? (
          <GroupRidesList
            list={list}
            onCreate={() => navigation.navigate('GroupRideForm')}
            onJoin={() => navigation.navigate('JoinGroupRide')}
            onOpen={(rideId) => navigation.navigate('GroupRideDetail', { rideId })}
          />
        ) : null}

        {account.error ? <Text accessibilityRole="alert" style={styles.error}>{account.error}</Text> : null}
      </ScrollView>
      {notice ? (
        <View pointerEvents="none" style={styles.notice}>
          <HudPanel corners={['tr']} cut={8} fill={colors.panelOverlay} style={styles.noticePanel}>
            <MaterialCommunityIcons name="check-circle" size={18} color={colors.success} />
            <Text style={styles.noticeText}>{notice}</Text>
          </HudPanel>
        </View>
      ) : null}
    </SafeAreaView>
  );
}

function Card({ icon, title, children }: { icon: 'account-group'; title: string; children: string | string[] }) {
  return (
    <HudPanel style={styles.card}>
      <MaterialCommunityIcons name={icon} size={30} color={colors.primary} />
      <Text style={styles.cardTitle}>{title}</Text>
      <Text style={styles.cardBody}>{children}</Text>
    </HudPanel>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  notice: { position: 'absolute', bottom: 20, alignSelf: 'center' },
  noticePanel: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 18, paddingVertical: 12 },
  noticeText: { color: colors.text, fontSize: 15, fontWeight: '600' },
  content: { gap: 16, paddingHorizontal: 16, paddingTop: 8, paddingBottom: 24 },
  avatarButton: { minWidth: MIN_TOUCH_SIZE, minHeight: MIN_TOUCH_SIZE, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.75 },
  loading: { marginTop: 40 },
  card: { gap: 10, padding: 20 },
  // Italic letters lean right: a little room so the last one is not clipped.
  cardTitle: { paddingRight: 4, color: colors.title, fontFamily: fonts.display, fontSize: 30 },
  cardBody: { color: colors.textMuted, fontSize: 15, lineHeight: 21 },
  appleButton: { width: '100%', height: 52 },
  disabled: { opacity: 0.5 },
  note: { color: colors.textMuted, fontSize: 12, lineHeight: 17, textAlign: 'center' },
  error: { color: colors.warningText, fontSize: 14, textAlign: 'center' },
});
