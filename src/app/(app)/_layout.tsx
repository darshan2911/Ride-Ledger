import { Tabs } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import {
  BarChart3,
  Calendar,
  Clock,
  Home,
  Settings,
} from 'lucide-react-native';
import * as React from 'react';
import { useCallback, useEffect } from 'react';
import { Text, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useUniwind } from 'uniwind';

export default function TabLayout() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const useRail = width >= 600;
  const { theme: colorScheme } = useUniwind();
  const isDark = colorScheme === 'dark';

  const hideSplash = useCallback(async () => {
    try {
      await SplashScreen.hideAsync();
    }
    catch {}
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      hideSplash();
    }, 500);
    return () => clearTimeout(timer);
  }, [hideSplash]);

  const bottomInset = Math.max(8, insets.bottom);
  const tabHeight = 58 + bottomInset;

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: isDark ? '#FFA766' : '#AD4700',
        tabBarInactiveTintColor: isDark ? '#a1a1aa' : '#52525b',
        tabBarPosition: useRail ? 'left' : 'bottom',
        tabBarVariant: useRail ? 'material' : 'uikit',
        tabBarLabelPosition: 'below-icon',
        tabBarStyle: {
          backgroundColor: isDark ? '#18181b' : '#ffffff',
          borderTopColor: isDark ? '#27272a' : '#f4f4f5',
          ...(useRail
            ? { width: 100 + insets.left, paddingTop: Math.max(12, insets.top), paddingLeft: insets.left, paddingBottom: bottomInset }
            : { height: tabHeight, paddingBottom: bottomInset, paddingTop: 8 }),
        },
        tabBarItemStyle: useRail ? { flex: 0, minHeight: 64 } : { minHeight: 48 },
        tabBarLabel: ({ color, children }) => (
          <Text
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.82}
            maxFontSizeMultiplier={1.1}
            style={{ color, fontSize: 11, fontWeight: '600' }}
          >
            {children}
          </Text>
        ),
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Home',
          tabBarIcon: ({ color, size }) => <Home size={size || 20} color={color} />,
        }}
      />

      <Tabs.Screen
        name="history"
        options={{
          title: 'History',
          tabBarIcon: ({ color, size }) => <Clock size={size || 20} color={color} />,
        }}
      />

      <Tabs.Screen
        name="calendar"
        options={{
          title: 'Calendar',
          tabBarIcon: ({ color, size }) => <Calendar size={size || 20} color={color} />,
        }}
      />

      <Tabs.Screen
        name="analytics"
        options={{
          title: 'Analytics',
          tabBarIcon: ({ color, size }) => <BarChart3 size={size || 20} color={color} />,
        }}
      />

      <Tabs.Screen
        name="settings"
        options={{
          title: 'Settings',
          tabBarIcon: ({ color, size }) => <Settings size={size || 20} color={color} />,
        }}
      />

      <Tabs.Protected guard={__DEV__}>
        <Tabs.Screen name="style" options={{ href: null }} />
      </Tabs.Protected>
    </Tabs>
  );
}
