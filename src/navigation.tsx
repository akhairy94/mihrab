import { NavigationContainer } from "@react-navigation/native";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import type { NavigatorScreenParams } from "@react-navigation/native";
import { useEffect } from "react";
import { Platform } from "react-native";
import * as Notifications from "expo-notifications";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { navigationRef } from "./navigationRef";
import { AdhkarScreen } from "./screens/AdhkarScreen";
import { HomeScreen } from "./screens/HomeScreen";
import { MushafPageScreen, SurahListScreen } from "./screens/MushafScreens";
import { QiblaScreen } from "./screens/QiblaScreen";
import { SettingsScreen } from "./screens/SettingsScreen";
import { AdhkarIcon, MushafIcon, PrayerIcon, QiblaIcon, SettingsIcon } from "./tabIcons";
import { useTheme } from "./context";
import type { SessionId } from "./types";
import type { BottomTabNavigationOptions } from "@react-navigation/bottom-tabs";

export type RootTabParamList = {
  Home: undefined;
  Mushaf: undefined;
  Qibla: undefined;
  Adhkar: { session?: SessionId } | undefined;
  Settings: undefined;
};

export type RootStackParamList = {
  Tabs: NavigatorScreenParams<RootTabParamList> | undefined;
  Reader: { page: number };
};

const Tab = createBottomTabNavigator<RootTabParamList>();
const Stack = createNativeStackNavigator<RootStackParamList>();

function isSession(value: unknown): value is SessionId {
  return value === "morning" || value === "evening" || value === "after" || value === "sleep";
}

export function RootNav() {
  useEffect(() => {
    if (Platform.OS === "web") return;
    const subscription = Notifications.addNotificationResponseReceivedListener((response) => {
      if (!navigationRef.isReady()) return;
      const data = response.notification.request.content.data;
      const session = data?.session;
      if (isSession(session)) {
        navigationRef.navigate("Tabs", { screen: "Adhkar", params: { session } });
        return;
      }
      const kind = data?.kind;
      if (kind === "dhikr-reminder") {
        navigationRef.navigate("Tabs", { screen: "Adhkar" });
      } else if (kind === "prepare" || kind === "adhan") {
        navigationRef.navigate("Tabs", { screen: "Home" });
      }
    });
    return () => subscription.remove();
  }, []);

  return (
    <NavigationContainer ref={navigationRef}>
      <Stack.Navigator screenOptions={{ headerShown: false }}>
        <Stack.Screen name="Tabs" component={Tabs} options={{ orientation: "portrait_up" }} />
        <Stack.Screen
          name="Reader"
          component={MushafPageScreen}
          options={{ gestureEnabled: false, orientation: "all" }}
        />
      </Stack.Navigator>
    </NavigationContainer>
  );
}

const tabIcons = {
  Home: PrayerIcon,
  Mushaf: MushafIcon,
  Qibla: QiblaIcon,
  Adhkar: AdhkarIcon,
  Settings: SettingsIcon,
} as const;

function tabOptions(
  title: string,
  route: keyof typeof tabIcons,
): BottomTabNavigationOptions {
  const Icon = tabIcons[route];
  return {
    title,
    tabBarIcon: ({ color }) => <Icon color={color} size={22} />,
    tabBarIconStyle: { marginTop: 2 },
    tabBarAccessibilityLabel: title,
  };
}

function Tabs() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const bottomPad = Math.max(insets.bottom, 10) + 6;
  const tabHeight = 56 + bottomPad;

  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.green,
        tabBarInactiveTintColor: colors.muted,
        tabBarStyle: {
          backgroundColor: colors.card,
          borderTopColor: colors.line,
          height: tabHeight,
          paddingTop: 6,
          paddingBottom: bottomPad,
        },
        tabBarItemStyle: { paddingTop: 0, paddingBottom: 0 },
        tabBarLabelStyle: { fontSize: 11, fontWeight: "600", marginTop: 2, marginBottom: 0 },
        tabBarHideOnKeyboard: true,
      }}
    >
      <Tab.Screen name="Home" component={HomeScreen} options={tabOptions("الصلاة", "Home")} />
      <Tab.Screen name="Mushaf" component={SurahListScreen} options={tabOptions("المصحف", "Mushaf")} />
      <Tab.Screen name="Qibla" component={QiblaScreen} options={tabOptions("القبلة", "Qibla")} />
      <Tab.Screen name="Adhkar" component={AdhkarScreen} options={tabOptions("الأذكار", "Adhkar")} />
      <Tab.Screen name="Settings" component={SettingsScreen} options={tabOptions("الإعدادات", "Settings")} />
    </Tab.Navigator>
  );
}
