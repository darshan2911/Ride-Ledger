import type { AppSettings } from '@/db/types';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { OverlayManager } from './overlay';

// Configure foreground notification behavior
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
    shouldShowBanner: true,
    shouldShowList: true,
    priority: Notifications.AndroidNotificationPriority.HIGH,
  }),
});

export const REMINDER_CATEGORY_ID = 'COMMUTE_CHECK_IN';
export const ACTION_LOG_COMMUTE = 'LOG_COMMUTE';

export async function setupNotificationChannelsAndCategories(): Promise<void> {
  if (Platform.OS === 'web')
    return;

  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('commute-reminders', {
      name: 'Daily Commute Reminders',
      description: 'Notifications asking to log your daily commute and carpool expenses',
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: '#FF6C00',
      sound: 'default',
      enableVibrate: true,
      showBadge: true,
    });
  }

  // 2. Actionable Notification Category
  await Notifications.setNotificationCategoryAsync(REMINDER_CATEGORY_ID, [
    {
      identifier: ACTION_LOG_COMMUTE,
      buttonTitle: 'Log Commute 🚗',
      options: {
        opensAppToForeground: true,
      },
    },
  ]);
}

export async function requestNotificationPermissions(): Promise<boolean> {
  if (Platform.OS === 'web')
    return false;
  await setupNotificationChannelsAndCategories();
  const { status: existingStatus } = await Notifications.getPermissionsAsync();
  let finalStatus = existingStatus;

  if (existingStatus !== 'granted') {
    const { status } = await Notifications.requestPermissionsAsync();
    finalStatus = status;
  }

  return finalStatus === 'granted';
}

export async function syncCommuteReminders(settings: AppSettings): Promise<void> {
  if (Platform.OS === 'web')
    return;
  const { reminder_enabled, reminder_hour, reminder_minute, working_days } = settings;

  if (Platform.OS === 'android') {
    await OverlayManager.setWorkingDays(working_days);
    const updated = reminder_enabled
      ? await OverlayManager.scheduleDailyAlarm(reminder_hour, reminder_minute)
      : await OverlayManager.cancelDailyAlarm();
    if (!updated)
      throw new Error('Android could not update the reminder schedule.');
    await Notifications.cancelAllScheduledNotificationsAsync();
    return;
  }

  const existing = await Notifications.getAllScheduledNotificationsAsync();
  const previous = existing.filter(item => item.identifier.startsWith('rideledger-weekly-'));
  if (reminder_enabled) {
    await Promise.all(working_days.map(day => Notifications.scheduleNotificationAsync({
      identifier: `rideledger-weekly-${day}`,
      content: {
        title: 'Log your commute',
        body: 'Open RideLedger to record today’s commute.',
        data: { route: '/quick-log' },
        categoryIdentifier: REMINDER_CATEGORY_ID,
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.WEEKLY,
        weekday: day % 7 + 1,
        hour: reminder_hour,
        minute: reminder_minute,
      },
    })));
  }

  const keep = reminder_enabled ? new Set(working_days.map(day => `rideledger-weekly-${day}`)) : new Set();
  await Promise.all(previous.filter(item => !keep.has(item.identifier))
    .map(item => Notifications.cancelScheduledNotificationAsync(item.identifier)));
}

export async function triggerImmediateTestNotification(): Promise<string> {
  await setupNotificationChannelsAndCategories();
  const id = await Notifications.scheduleNotificationAsync({
    content: {
      title: 'How was your commute today? 🚗',
      body: 'Tap to log your carpool or commute in 5 seconds and keep expenses accurate.',
      data: { action: 'quick-log', route: '/quick-log' },
      categoryIdentifier: REMINDER_CATEGORY_ID,
      sound: true,
      priority: Notifications.AndroidNotificationPriority.HIGH,
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
      channelId: 'commute-reminders',
      seconds: 1,
    },
  });
  return id;
}
