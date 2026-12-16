import type { PropsWithChildren, ReactNode } from 'react';
import type { ScrollViewProps } from 'react-native';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useCompactContent } from '@/lib/hooks/use-compact-content';
import { FocusAwareStatusBar } from './focus-aware-status-bar';
import { Text } from './text';

type ScreenProps = PropsWithChildren<{
  form?: boolean;
  underTabs?: boolean;
  pinnedFooter?: boolean;
}>;

export function Screen({ children, form = false, underTabs = false, pinnedFooter = false }: ScreenProps) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const bottomTabs = underTabs && width < 600;
  const Container = form ? KeyboardAvoidingView : View;

  return (
    <Container
      behavior={form && Platform.OS === 'ios' ? 'padding' : undefined}
      className="flex-1 bg-neutral-50 dark:bg-neutral-950"
      style={{
        paddingTop: insets.top,
        paddingLeft: insets.left,
        paddingRight: insets.right,
        paddingBottom: bottomTabs || pinnedFooter ? 0 : insets.bottom,
      }}
    >
      <FocusAwareStatusBar />
      <View className="w-full max-w-[720px] flex-1 self-center">
        {children}
      </View>
    </Container>
  );
}

export function ScreenHeader({ title, subtitle, leading, trailing, children }: PropsWithChildren<{
  title: string;
  subtitle?: string;
  leading?: ReactNode;
  trailing?: ReactNode;
}>) {
  const compact = useCompactContent();
  const separateActions = Boolean(compact && leading && trailing);
  return (
    <View className="border-b border-neutral-200 bg-white px-4 py-3 dark:border-neutral-800 dark:bg-neutral-900">
      {separateActions && (
        <View className="mb-2 flex-row items-center justify-between">
          {leading}
          {trailing}
        </View>
      )}
      <View className="min-h-12 flex-row items-center">
        {!separateActions && leading && <View className="mr-3 shrink-0">{leading}</View>}
        <View className={!separateActions && trailing ? 'mr-2 flex-1' : 'flex-1'}>
          <Text accessibilityRole="header" className="text-xl font-bold tracking-tight text-neutral-900 dark:text-neutral-100">{title}</Text>
          {subtitle && <Text className="mt-0.5 text-sm text-neutral-600 dark:text-neutral-400">{subtitle}</Text>}
        </View>
        {!separateActions && trailing && <View className="shrink-0">{trailing}</View>}
      </View>
      {children}
    </View>
  );
}

export function ScreenScroll({ children, contentContainerStyle, ...props }: ScrollViewProps) {
  const { height } = useWindowDimensions();
  return (
    <ScrollView
      className="flex-1"
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={[{ paddingHorizontal: 16, paddingTop: 16, paddingBottom: height < 480 ? 16 : 24 }, contentContainerStyle]}
      {...props}
    >
      {children}
    </ScrollView>
  );
}

export function ScreenFooter({ children }: PropsWithChildren) {
  const insets = useSafeAreaInsets();
  return (
    <View
      className="border-t border-neutral-200 bg-white px-4 pt-3 dark:border-neutral-800 dark:bg-neutral-900"
      style={{ paddingBottom: Math.max(20, insets.bottom + 12) }}
    >
      {children}
    </View>
  );
}

export function IconAction({ label, icon, onPress, disabled = false }: {
  label: string;
  icon: ReactNode;
  onPress: () => void;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      className="size-12 items-center justify-center rounded-xl bg-neutral-100 active:bg-neutral-200 disabled:opacity-50 dark:bg-neutral-800 dark:active:bg-neutral-700"
    >
      {icon}
    </Pressable>
  );
}
