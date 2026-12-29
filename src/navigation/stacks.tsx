import { createNativeStackNavigator, type NativeStackNavigationOptions } from '@react-navigation/native-stack';
import AccountScreen from '../screens/AccountScreen';
import GarageScreen from '../screens/GarageScreen';
import GroupRideDetailScreen from '../screens/GroupRideDetailScreen';
import GroupRideFormScreen from '../screens/GroupRideFormScreen';
import GroupRideRoutePickerScreen from '../screens/GroupRideRoutePickerScreen';
import GroupRidesScreen from '../screens/GroupRidesScreen';
import JoinGroupRideScreen from '../screens/JoinGroupRideScreen';
import MeetingPointPickerScreen from '../screens/MeetingPointPickerScreen';
import FuelLogFormScreen from '../screens/FuelLogFormScreen';
import MaintenanceTaskFormScreen from '../screens/MaintenanceTaskFormScreen';
import MotorcycleDetailScreen from '../screens/MotorcycleDetailScreen';
import MotorcycleFormScreen from '../screens/MotorcycleFormScreen';
import PaperFormScreen from '../screens/PaperFormScreen';
import PlaceChoicesScreen from '../screens/PlaceChoicesScreen';
import PlannerScreen from '../screens/PlannerScreen';
import RideDetailScreen from '../screens/RideDetailScreen';
import RideLeanMapScreen from '../screens/RideLeanMapScreen';
import YearSummaryScreen from '../screens/YearSummaryScreen';
import RidesScreen from '../screens/RidesScreen';
import SavedPlansScreen from '../screens/SavedPlansScreen';
import SaveRideScreen from '../screens/SaveRideScreen';
import TrackerScreen from '../screens/TrackerScreen';
import type {
  GarageStackParamList,
  GroupRidesStackParamList,
  PlannerStackParamList,
  RidesStackParamList,
  SalidaStackParamList,
} from './types';

/** No navigation headers: each screen draws its own top (Figma). */
const rootOptions: NativeStackNavigationOptions = { headerShown: false };
/** Secondary screens open over the tab as an iOS sheet, each with its own close button. */
const modalOptions: NativeStackNavigationOptions = { headerShown: false, presentation: 'modal' };

const SalidaStack = createNativeStackNavigator<SalidaStackParamList>();
const PlannerStack = createNativeStackNavigator<PlannerStackParamList>();
const RidesStack = createNativeStackNavigator<RidesStackParamList>();
const GroupRidesStack = createNativeStackNavigator<GroupRidesStackParamList>();
const GarageStack = createNativeStackNavigator<GarageStackParamList>();

export function SalidaNavigator() {
  return (
    <SalidaStack.Navigator screenOptions={rootOptions}>
      <SalidaStack.Screen name="TrackerHome" component={TrackerScreen} />
      <SalidaStack.Screen name="SaveRide" component={SaveRideScreen} options={modalOptions} />
    </SalidaStack.Navigator>
  );
}

export function PlannerNavigator() {
  return (
    <PlannerStack.Navigator screenOptions={rootOptions}>
      <PlannerStack.Screen name="PlannerHome" component={PlannerScreen} />
      <PlannerStack.Screen name="SavedPlans" component={SavedPlansScreen} options={modalOptions} />
      <PlannerStack.Screen name="PlaceChoices" component={PlaceChoicesScreen} options={modalOptions} />
    </PlannerStack.Navigator>
  );
}

export function RidesNavigator() {
  return (
    <RidesStack.Navigator screenOptions={rootOptions}>
      <RidesStack.Screen name="RidesList" component={RidesScreen} />
      {/* Figma "Detalle de rodada": a full screen pushed over Rodadas, with the tab bar and a back button. */}
      <RidesStack.Screen name="RideDetail" component={RideDetailScreen} />
      <RidesStack.Screen name="RideLeanMap" component={RideLeanMapScreen} />
      <RidesStack.Screen name="YearSummary" component={YearSummaryScreen} />
    </RidesStack.Navigator>
  );
}

export function GroupRidesNavigator() {
  return (
    <GroupRidesStack.Navigator screenOptions={rootOptions}>
      <GroupRidesStack.Screen name="GroupRidesHome" component={GroupRidesScreen} />
      {/* Figma "Detalle de quedada": full screen over Quedadas, like RideDetail. */}
      <GroupRidesStack.Screen name="GroupRideDetail" component={GroupRideDetailScreen} />
      <GroupRidesStack.Screen name="Account" component={AccountScreen} options={modalOptions} />
      <GroupRidesStack.Screen name="GroupRideForm" component={GroupRideFormScreen} options={modalOptions} />
      <GroupRidesStack.Screen name="MeetingPointPicker" component={MeetingPointPickerScreen} options={modalOptions} />
      <GroupRidesStack.Screen name="GroupRideRoutePicker" component={GroupRideRoutePickerScreen} options={modalOptions} />
      <GroupRidesStack.Screen name="JoinGroupRide" component={JoinGroupRideScreen} options={modalOptions} />
    </GroupRidesStack.Navigator>
  );
}

export function GarageNavigator() {
  return (
    <GarageStack.Navigator screenOptions={rootOptions}>
      <GarageStack.Screen name="GarageList" component={GarageScreen} />
      {/* Figma "Mantenimiento" / "Repostajes": full screen over Garaje, like RideDetail. */}
      <GarageStack.Screen name="MotorcycleDetail" component={MotorcycleDetailScreen} />
      <GarageStack.Screen name="MotorcycleForm" component={MotorcycleFormScreen} options={modalOptions} />
      <GarageStack.Screen name="MaintenanceTaskForm" component={MaintenanceTaskFormScreen} options={modalOptions} />
      <GarageStack.Screen name="PaperForm" component={PaperFormScreen} options={modalOptions} />
      <GarageStack.Screen name="FuelLogForm" component={FuelLogFormScreen} options={modalOptions} />
    </GarageStack.Navigator>
  );
}
