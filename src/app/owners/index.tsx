import { useRouter } from 'expo-router';
import {
  Archive,
  ArrowLeft,
  ChevronRight,
  Plus,
  User,
} from 'lucide-react-native';
import * as React from 'react';
import { useState } from 'react';
import {
  TouchableOpacity,
  View,
} from 'react-native';
import { IconAction, Screen, ScreenHeader, ScreenScroll } from '@/components/ui/screen';

import { Text } from '@/components/ui/text';
import { formatPaise } from '@/lib/currency';
import { useCompactContent } from '@/lib/hooks/use-compact-content';
import { useOwners } from '@/lib/hooks/use-rideledger';

export default function OwnersListScreen() {
  const router = useRouter();
  const compact = useCompactContent();
  const [showArchived, setShowArchived] = useState(false);
  const { owners } = useOwners(showArchived);

  return (
    <Screen>

      <ScreenHeader
        title="Carpool drivers"
        leading={<IconAction label="Go back" icon={<ArrowLeft size={20} color="#737373" />} onPress={() => router.canGoBack() ? router.back() : router.replace('/(app)')} />}
        trailing={<IconAction label="Add driver" icon={<Plus size={20} color="#ad4700" />} onPress={() => router.push('/owners/edit')} />}
      />

      <ScreenScroll>
        {/* Filter Toggle for Archived */}
        <View className="mb-3 flex-row flex-wrap items-center justify-between gap-2">
          <Text className="text-xs font-semibold tracking-wider text-neutral-500 uppercase">
            {owners.length}
            {' '}
            {showArchived ? 'Total' : 'Active'}
            {' '}
            drivers
          </Text>
          <TouchableOpacity
            onPress={() => setShowArchived(prev => !prev)}
            accessibilityRole="button"
            accessibilityState={{ selected: showArchived }}
            className="min-h-12 flex-row items-center"
          >
            <Archive size={14} color="#71717a" />
            <Text className="ml-1 text-xs font-semibold text-neutral-600 dark:text-neutral-400">
              {showArchived ? 'Hide Archived' : 'Show Archived'}
            </Text>
          </TouchableOpacity>
        </View>

        {/* Owners List Cards */}
        <View className="gap-3">
          {owners.length === 0 ? (
            <View className="items-center justify-center rounded-3xl border border-dashed border-neutral-300 bg-white p-8 text-center dark:border-neutral-800 dark:bg-neutral-900">
              <View className="size-16 items-center justify-center rounded-full bg-primary-50 dark:bg-primary-950/60">
                <User size={28} color="#FF6C00" />
              </View>
              <Text className="mt-4 text-base font-bold text-neutral-900 dark:text-white">
                {showArchived ? 'No drivers found' : 'No drivers yet'}
              </Text>
              <Text className="mt-1.5 max-w-[260px] text-center text-xs text-neutral-400">
                Add the people you carpool with along with their contact details and standard fares.
              </Text>
              <TouchableOpacity
                onPress={() => router.push('/owners/edit')}
                className="mt-5 flex-row items-center rounded-2xl bg-primary-600 px-5 py-3 shadow-sm active:bg-primary-700"
              >
                <Plus size={18} color="#ffffff" />
                <Text className="ml-2 text-sm font-bold text-white">Add driver</Text>
              </TouchableOpacity>
            </View>
          ) : (
            owners.map(owner => (
              <TouchableOpacity
                key={owner.id}
                onPress={() => router.push(`/owners/${owner.id}`)}
                accessibilityRole="button"
                className={`gap-3 rounded-2xl border border-neutral-200 bg-white p-4 active:bg-neutral-50 dark:border-neutral-800 dark:bg-neutral-900 dark:active:bg-neutral-800 ${compact ? 'flex-col' : 'flex-row items-center'}`}
              >
                <View className="mr-2 flex-1">
                  <View className="flex-row flex-wrap items-center gap-2">
                    <Text className="flex-1 text-base font-bold text-neutral-900 dark:text-white">{owner.name}</Text>
                    {owner.is_active === 0 && (
                      <Text className="shrink-0 rounded-md bg-neutral-100 px-2 py-1 text-xs text-neutral-700 dark:bg-neutral-800 dark:text-neutral-300">Archived</Text>
                    )}
                  </View>
                  <Text className="mt-1 text-sm text-neutral-600 dark:text-neutral-300">
                    Default fares ·
                    {' '}
                    {formatPaise(owner.default_morning_fare_paise)}
                    {' '}
                    /
                    {' '}
                    {formatPaise(owner.default_evening_fare_paise)}
                  </Text>
                </View>
                <View className={compact ? 'flex-row flex-wrap items-center gap-x-2 gap-y-1' : 'shrink-0 items-end'}>
                  <Text className={`text-base font-bold tabular-nums ${owner.outstanding_balance_paise > 0 ? 'text-amber-700 dark:text-amber-400' : 'text-emerald-700 dark:text-emerald-400'}`}>
                    {formatPaise(owner.outstanding_balance_paise)}
                  </Text>
                  <Text className="text-sm text-neutral-600 dark:text-neutral-400">
                    {owner.unpaid_trips_count}
                    {' '}
                    unpaid
                  </Text>
                </View>
                {!compact && <ChevronRight size={18} color="#737373" />}
              </TouchableOpacity>
            )))}
        </View>

      </ScreenScroll>
    </Screen>
  );
}
