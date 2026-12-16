import { Stack, useRouter } from 'expo-router';
import { Compass } from 'lucide-react-native';
import { Pressable, View } from 'react-native';
import { Screen, ScreenHeader, ScreenScroll } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';

export default function NotFoundScreen() {
  const router = useRouter();
  return (
    <Screen>
      <Stack.Screen options={{ headerShown: false }} />
      <ScreenHeader title="RideLedger" />
      <ScreenScroll contentContainerStyle={{ flexGrow: 1, justifyContent: 'center' }}>
        <View className="items-center gap-3 rounded-2xl border border-neutral-200 bg-white p-4 dark:border-neutral-800 dark:bg-neutral-900">
          <Compass size={24} color="#ad4700" />
          <Text accessibilityRole="header" className="text-center text-xl font-bold text-neutral-900 dark:text-white">Screen unavailable</Text>
          <Text className="text-center text-sm text-neutral-600 dark:text-neutral-300">Return to your dashboard to continue.</Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => router.replace('/(app)')}
            className="min-h-12 items-center justify-center self-stretch rounded-xl bg-primary-600 px-4 active:bg-primary-700"
          >
            <Text className="text-center font-semibold text-white">Go to dashboard</Text>
          </Pressable>
        </View>
      </ScreenScroll>
    </Screen>
  );
}
