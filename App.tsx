import { NavigationContainer, DarkTheme } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useFonts } from 'expo-font';
import { StatusBar } from 'expo-status-bar';
import * as Sentry from '@sentry/react-native';
import type { ComponentProps } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import CrashFallback from './src/components/CrashFallback';
import { HudTabBar } from './src/components/hud/HudTabBar';
import { LocationProvider } from './src/components/LocationProvider';
import { NotificationPrimer } from './src/components/NotificationPrimer';
import {
  GarageNavigator,
  GroupRidesNavigator,
  PlannerNavigator,
  RidesNavigator,
  SalidaNavigator,
} from './src/navigation/stacks';
import type { RootTabParamList } from './src/navigation/types';
import { useNotificationSetup } from './src/hooks/useNotificationSetup';
import { useWelcomeGate } from './src/hooks/useWelcomeGate';
import WelcomeScreen, { ALL_WELCOME_STEPS } from './src/screens/WelcomeScreen';
import { appFonts } from './src/shared/fonts';
import { colors } from './src/shared/theme';

const Tab = createBottomTabNavigator<RootTabParamList>();

/** Line icons of the five modules (Figma "Navegación de cinco módulos"). */
const tabIcons = {
  Salida: 'speedometer',
  Planificar: 'vector-polyline',
  Rodadas: 'chart-line-variant',
  Quedadas: 'account-multiple-outline',
  Garaje: 'garage-variant',
} as const satisfies Record<keyof RootTabParamList, ComponentProps<typeof MaterialCommunityIcons>['name']>;

const navigationTheme = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    primary: colors.primary,
    background: colors.background,
    card: colors.background,
    text: colors.text,
    border: colors.border,
    notification: colors.primary,
  },
};

const SAFETY_ONLY = ['safety'] as const;

/** Local notices, once the welcome is done: their setup and the explanation before the iOS prompt. */
function NotificationSetup() {
  useNotificationSetup();
  return <NotificationPrimer />;
}

export default function App() {
  const welcome = useWelcomeGate();
  // Barlow Condensed and IBM Plex Mono: wait for them (a moment); if they fail, the system font.
  const [fontsLoaded, fontError] = useFonts(appFonts);

  return (
    <SafeAreaProvider>
      <StatusBar style="light" />
      {/* P2.6: a crash shows CrashFallback and is reported to Sentry (release builds only). */}
      <Sentry.ErrorBoundary fallback={({ resetError }) => <CrashFallback resetError={resetError} />}>
        {welcome.phase === 'loading' || (!fontsLoaded && !fontError) ? (
          <View style={styles.loading} />
        ) : welcome.phase === 'firstRun' ? (
          // First time: the welcome instead of the tabs, so no location prompt appears before screen 2.
          <WelcomeScreen steps={ALL_WELCOME_STEPS} onFinish={welcome.finish} />
        ) : (
          <>
            <LocationProvider>
              <AppNavigator />
            </LocationProvider>
            <NotificationSetup />
            {welcome.phase === 'safetyUpdate' || welcome.phase === 'replay' ? (
              // Over the tabs, without unmounting them: only the safety screen after an update, all of it in a replay.
              <View style={StyleSheet.absoluteFill}>
                <WelcomeScreen
                  steps={welcome.phase === 'replay' ? ALL_WELCOME_STEPS : SAFETY_ONLY}
                  onFinish={welcome.finish}
                />
              </View>
            ) : null}
          </>
        )}
      </Sentry.ErrorBoundary>
    </SafeAreaProvider>
  );
}

function AppNavigator() {
  return (
      <NavigationContainer theme={navigationTheme}>
        <Tab.Navigator
          initialRouteName="Salida"
          tabBar={(props) => <HudTabBar {...props} />}
          screenOptions={({ route }) => ({
            // Every tab draws its own top (HudHeader or its map).
            headerShown: false,
            tabBarIcon: ({ color, size }) => (
              <MaterialCommunityIcons name={tabIcons[route.name]} size={size} color={color} />
            ),
          })}
        >
          <Tab.Screen
            name="Salida"
            component={SalidaNavigator}
            options={{
              title: 'SALIDA',
              tabBarAccessibilityLabel: 'Grabador de rutas',
            }}
          />
          <Tab.Screen
            name="Planificar"
            component={PlannerNavigator}
            options={{
              title: 'PLANIFICAR',
              tabBarAccessibilityLabel: 'Planificar rutas',
            }}
          />
          <Tab.Screen
            name="Rodadas"
            component={RidesNavigator}
            options={{
              title: 'RODADAS',
              tabBarAccessibilityLabel: 'Historial de rutas',
            }}
          />
          <Tab.Screen
            name="Quedadas"
            component={GroupRidesNavigator}
            options={{
              title: 'QUEDADAS',
              tabBarAccessibilityLabel: 'Quedadas: salidas en grupo',
            }}
          />
          <Tab.Screen
            name="Garaje"
            component={GarageNavigator}
            options={{
              title: 'GARAJE',
              tabBarAccessibilityLabel: 'Garaje de motocicletas',
            }}
          />
        </Tab.Navigator>
      </NavigationContainer>
  );
}

const styles = StyleSheet.create({
  loading: { flex: 1, backgroundColor: colors.background },
});
