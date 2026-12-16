import { BottomSheetModalProvider } from '@gorhom/bottom-sheet';
import { ThemeProvider } from '@react-navigation/native';
import * as Notifications from 'expo-notifications';
import { Stack, useRouter } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import * as React from 'react';
import { useEffect } from 'react';
import { AppState, Platform, StyleSheet } from 'react-native';
import FlashMessage from 'react-native-flash-message';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { KeyboardProvider } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useThemeConfig } from '@/components/ui/use-theme-config';
import { CommutesRepo, initDatabase, SettingsRepo } from '@/db';
import { APIProvider } from '@/lib/api';
import { getTodayDateString } from '@/lib/currency';
import { loadSelectedTheme } from '@/lib/hooks/use-selected-theme';
import { ACTION_LOG_COMMUTE, setupNotificationChannelsAndCategories, syncCommuteReminders } from '@/lib/notifications';
import { OverlayManager } from '@/lib/overlay';
import { useRideLedgerStore } from '@/lib/rideledger-store';
// Import global CSS file
import '../global.css';

export { ErrorBoundary } from 'expo-router';

export const unstable_settings = {
  initialRouteName: '(app)',
};

// Initialize SQLite Database and theme
try {
  initDatabase();
}
catch (error) {
  console.error('Failed to initialize RideLedger SQLite DB:', error);
}

loadSelectedTheme();
SplashScreen.preventAutoHideAsync();
SplashScreen.setOptions({
  duration: 500,
  fade: true,
});

export default function RootLayout() {
  const router = useRouter();

  useEffect(() => {
    let active = true;
    let handledResponse: string | undefined;
    let activeDate = getTodayDateString();
    const refreshDate = () => {
      const today = getTodayDateString();
      if (today !== activeDate) {
        activeDate = today;
        useRideLedgerStore.getState().triggerRefresh();
      }
    };
    const timer = setInterval(refreshDate, 60_000);
    const appState = AppState.addEventListener('change', (state) => {
      if (state === 'active')
        refreshDate();
    });

    const reportNotificationError = (error: unknown) => console.warn('RideLedger notification setup failed:', error);
    const openQuickLog = (response: Notifications.NotificationResponse | null) => {
      const request = response?.notification.request;
      if (!active || !request || handledResponse === request.identifier || request.content.data?.route !== '/quick-log')
        return;
      if (response.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER && response.actionIdentifier !== ACTION_LOG_COMMUTE)
        return;
      handledResponse = request.identifier;
      router.navigate('/quick-log');
      void Notifications.clearLastNotificationResponseAsync().catch(reportNotificationError);
    };

    const subscription = Platform.OS === 'web' ? undefined : Notifications.addNotificationResponseReceivedListener(openQuickLog);
    if (Platform.OS !== 'web') {
      void Notifications.getLastNotificationResponseAsync().then(openQuickLog).catch(reportNotificationError);
      void setupNotificationChannelsAndCategories().then(async () => {
        const today = getTodayDateString();
        await OverlayManager.markTodayLogged(today, CommutesRepo.getCommuteByDate(today) !== null);
        await syncCommuteReminders(SettingsRepo.getSettings());
      }).catch(reportNotificationError);
    }

    return () => {
      active = false;
      clearInterval(timer);
      appState.remove();
      subscription?.remove();
    };
  }, [router]);

  return (
    <Providers>
      <Stack>
        <Stack.Screen name="(app)" options={{ headerShown: false }} />
        <Stack.Protected guard={__DEV__}>
          <Stack.Screen name="login" />
          <Stack.Screen name="onboarding" />
          <Stack.Screen name="feed/[id]" />
          <Stack.Screen name="feed/add-post" />
        </Stack.Protected>
        <Stack.Screen
          name="quick-log"
          dangerouslySingular
          options={{ presentation: 'modal', headerShown: false }}
        />
        <Stack.Screen
          name="bulk-log"
          options={{ presentation: 'modal', headerShown: false }}
        />
        <Stack.Screen name="owners/index" options={{ headerShown: false }} />
        <Stack.Screen name="owners/[id]" options={{ headerShown: false }} />
        <Stack.Screen
          name="owners/edit"
          options={{ presentation: 'modal', headerShown: false }}
        />
        <Stack.Screen
          name="payments/record"
          options={{ presentation: 'modal', headerShown: false }}
        />
      </Stack>
    </Providers>
  );
}

function SafeFlashMessage() {
  const insets = useSafeAreaInsets();
  return (
    <FlashMessage
      position="top"
      statusBarHeight={insets.top}
      floating
    />
  );
}

function Providers({ children }: { children: React.ReactNode }) {
  const theme = useThemeConfig();
  return (
    <GestureHandlerRootView
      style={styles.container}
      className={theme.dark ? `dark` : undefined}
    >
      <KeyboardProvider>
        <ThemeProvider value={theme}>
          <APIProvider>
            <BottomSheetModalProvider>
              {children}
              <SafeFlashMessage />
            </BottomSheetModalProvider>
          </APIProvider>
        </ThemeProvider>
      </KeyboardProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
});
