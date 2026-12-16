import type { AccessibilityRole } from 'react-native';
import { Pressable } from 'react-native';
import { selectableCardStyles } from './selectable-card';
import { Text } from './text';

export function ChoiceChip({ label, selected, onPress, disabled, className = '', role = 'button' }: {
  label: string;
  selected: boolean;
  onPress: () => void;
  disabled?: boolean;
  className?: string;
  role?: AccessibilityRole;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole={role}
      accessibilityState={{ selected, disabled }}
      className={`min-h-12 min-w-12 items-center justify-center rounded-xl border px-3 py-2 active:opacity-70 disabled:opacity-50 ${selectableCardStyles.container(selected)} ${className}`}
    >
      <Text className={`text-center text-sm font-semibold ${selectableCardStyles.title(selected)}`}>{label}</Text>
    </Pressable>
  );
}
