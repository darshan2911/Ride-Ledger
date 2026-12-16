import type { CommuteType, PaymentStatus } from '@/db';
import { useRouter } from 'expo-router';
import {
  Calendar,
  Edit2,
  Moon,
  Search,
  Sun,
  Trash2,
  X,
} from 'lucide-react-native';
import * as React from 'react';
import { useState } from 'react';
import {
  Alert,
  FlatList,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { showMessage } from 'react-native-flash-message';
import { ChoiceChip } from '@/components/ui/choice-chip';
import { CommuteBadge } from '@/components/ui/commute-badge';

import { IconAction, Screen, ScreenHeader } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { CommutesRepo } from '@/db';
import { formatDateWithDay, formatPaise, getTodayDateString, getYesterdayDateString } from '@/lib/currency';
import { useCompactContent } from '@/lib/hooks/use-compact-content';
import { useCommuteHistory } from '@/lib/hooks/use-rideledger';
import { useRideLedgerStore } from '@/lib/rideledger-store';

export default function HistoryScreen() {
  const router = useRouter();
  const compact = useCompactContent();
  const triggerRefresh = useRideLedgerStore(s => s.triggerRefresh);

  const todayStr = getTodayDateString();
  const yesterdayStr = getYesterdayDateString();

  const [search, setSearch] = useState('');
  const [commuteType, setCommuteType] = useState<CommuteType | 'all'>('all');
  const [paymentStatus, setPaymentStatus] = useState<PaymentStatus | 'all' | 'pending'>('all');

  const { commutes } = useCommuteHistory({
    search: search.trim() || undefined,
    commuteType,
    paymentStatus,
  });

  const handleDelete = (id: string, date: string) => {
    Alert.alert(
      'Delete Commute?',
      `Remove the commute for ${formatDateWithDay(date)}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            try {
              CommutesRepo.deleteCommute(id);
              triggerRefresh();
              showMessage({ message: 'Commute deleted', type: 'info' });
            }
            catch (error) {
              Alert.alert('Could not delete commute', error instanceof Error ? error.message : 'Please try again.');
            }
          },
        },
      ],
    );
  };

  return (
    <Screen underTabs>

      <ScreenHeader title="Commute History">
        {/* Search Bar */}
        <View className="mt-2 min-h-12 flex-row items-center rounded-xl border border-neutral-200 bg-neutral-50 pl-3 dark:border-neutral-700 dark:bg-neutral-800">
          <Search size={16} color="#71717a" />
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Search commutes"
            accessibilityLabel="Search commutes"
            accessibilityHint="Search by driver, date, or note"
            placeholderTextColor="#a1a1aa"
            className="mr-2 ml-2.5 min-h-12 flex-1 py-2 text-sm text-neutral-900 dark:text-white"
          />
          {search
            ? (
                <IconAction label="Clear search" icon={<X size={18} color="#737373" />} onPress={() => setSearch('')} />
              )
            : null}
        </View>

      </ScreenHeader>

      <FlatList
        data={commutes}
        keyExtractor={item => item.id}
        className="flex-1"
        contentContainerStyle={{ padding: 16, paddingBottom: 24, gap: 12 }}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={(
          <View className="gap-3">
            <View className="flex-row flex-wrap gap-2">
              {([
                { type: 'all', label: 'All' },
                { type: 'carpool', label: 'Carpool' },
                { type: 'own_vehicle', label: 'Own Bike' },
                { type: 'leave', label: 'Leave' },
              ] as const).map(({ type, label }) => (
                <ChoiceChip
                  key={type}
                  label={label}
                  selected={commuteType === type}
                  onPress={() => {
                    setCommuteType(type);
                    if (type !== 'carpool')
                      setPaymentStatus('all');
                  }}
                />
              ))}
              {commuteType === 'carpool' && (
                <ChoiceChip label="Pending only" selected={paymentStatus === 'pending'} onPress={() => setPaymentStatus(paymentStatus === 'pending' ? 'all' : 'pending')} />
              )}
            </View>
            <Text className="text-sm font-medium text-neutral-600 dark:text-neutral-400" accessibilityLiveRegion="polite">
              {commutes.length}
              {' '}
              {commutes.length === 1 ? 'record' : 'records'}
            </Text>
          </View>
        )}
        ListEmptyComponent={(
          <View className="items-center rounded-2xl border border-dashed border-neutral-200 py-12 dark:border-neutral-800">
            <Calendar size={36} color="#a1a1aa" />
            <Text className="mt-2 font-bold text-neutral-700 dark:text-neutral-300">
              {search || commuteType !== 'all' || paymentStatus !== 'all' ? 'No matching commutes' : 'No commutes yet'}
            </Text>
            <Text className="mt-1 text-xs text-neutral-400">
              {search || commuteType !== 'all' || paymentStatus !== 'all' ? 'Try another search or clear the filters.' : 'Your recorded commutes will appear here.'}
            </Text>
          </View>
        )}
        renderItem={({ item }) => {
          const morning = item.trips.find(t => t.trip_type === 'morning');
          const evening = item.trips.find(t => t.trip_type === 'evening');

          return (
            <View
              key={item.id}
              className="rounded-2xl border border-neutral-200 bg-white p-4 shadow-sm dark:border-neutral-800 dark:bg-neutral-900"
            >
              {/* Top line: Date, Badges & Actions */}
              <View className={`gap-2 ${compact ? 'items-start' : 'flex-row items-center justify-between'}`}>
                <View className={`mr-2 flex-row flex-wrap items-center gap-1.5 ${compact ? '' : 'flex-1'}`}>
                  <Text className="text-sm font-bold text-neutral-900 dark:text-white">
                    {formatDateWithDay(item.date)}
                  </Text>
                  {item.date === todayStr && (
                    <View className="rounded-sm bg-primary-100 px-1.5 py-0.5 dark:bg-primary-950/80">
                      <Text className="text-[10px] font-bold text-primary-700 dark:text-primary-300">Today</Text>
                    </View>
                  )}
                  {item.date === yesterdayStr && (
                    <View className="rounded-sm bg-neutral-100 px-1.5 py-0.5 dark:bg-neutral-800">
                      <Text className="text-[10px] font-bold text-neutral-600 dark:text-neutral-400">Yesterday</Text>
                    </View>
                  )}
                  <CommuteBadge type={item.commute_type} size="sm" />
                  {item.commute_type === 'carpool' && <CommuteBadge type={item.payment_status} size="sm" />}
                </View>

                <View className="shrink-0 flex-row items-center gap-1.5">
                  <TouchableOpacity
                    onPress={() => router.push(`/quick-log?date=${item.date}`)}
                    accessibilityLabel="Edit commute"
                    accessibilityRole="button"
                    className="size-12 shrink-0 items-center justify-center rounded-full bg-neutral-100 dark:bg-neutral-800"
                  >
                    <Edit2 size={13} color="#71717a" />
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => handleDelete(item.id, item.date)}
                    accessibilityLabel="Delete commute"
                    accessibilityRole="button"
                    className="size-12 shrink-0 items-center justify-center rounded-full bg-neutral-100 dark:bg-neutral-800"
                  >
                    <Trash2 size={13} color="#ef4444" />
                  </TouchableOpacity>
                </View>
              </View>

              {/* Trip Details if Carpool */}
              {item.commute_type === 'carpool' && (
                <View className="mt-3 gap-2 rounded-xl bg-neutral-50 p-2.5 dark:bg-neutral-800/40">
                  {morning && (
                    <View className={`gap-1 ${compact ? 'items-start' : 'flex-row items-center justify-between'}`}>
                      <View className={`mr-2 flex-row items-center ${compact ? '' : 'flex-1'}`}>
                        <Sun size={14} color="#d97706" />
                        <Text className="ml-2 shrink text-xs font-medium text-neutral-700 dark:text-neutral-300">
                          Morning:
                          {' '}
                          {morning.owner_name}
                        </Text>
                      </View>
                      <View className="flex-row flex-wrap items-center gap-1">
                        <Text className="mr-1.5 text-xs font-bold text-neutral-900 dark:text-white">
                          {formatPaise(morning.fare_paise)}
                        </Text>
                        <CommuteBadge type={morning.payment_status} size="sm" />
                      </View>
                    </View>
                  )}

                  {evening && (
                    <View className={`gap-1 ${compact ? 'items-start' : 'flex-row items-center justify-between'}`}>
                      <View className={`mr-2 flex-row items-center ${compact ? '' : 'flex-1'}`}>
                        <Moon size={14} color="#6366F1" />
                        <Text className="ml-2 shrink text-xs font-medium text-neutral-700 dark:text-neutral-300">
                          Evening:
                          {' '}
                          {evening.owner_name}
                        </Text>
                      </View>
                      <View className="flex-row flex-wrap items-center gap-1">
                        <Text className="mr-1.5 text-xs font-bold text-neutral-900 dark:text-white">
                          {formatPaise(evening.fare_paise)}
                        </Text>
                        <CommuteBadge type={evening.payment_status} size="sm" />
                      </View>
                    </View>
                  )}
                </View>
              )}

              {/* Notes & Bottom summary */}
              <View className="mt-2.5 flex-row items-center justify-between">
                <Text className="mr-2 flex-1 text-xs text-neutral-400 italic" numberOfLines={1}>
                  {item.notes || 'No notes'}
                </Text>

                <View className="items-end">
                  <Text className="text-base font-black text-neutral-900 dark:text-white">
                    {formatPaise(item.total_fare_paise)}
                  </Text>
                </View>
              </View>
            </View>
          );
        }}
      />
    </Screen>
  );
}
