import type { CommuteType } from '@/db';
import { useRouter } from 'expo-router';
import {
  Bike,
  Calendar as CalendarIcon,
  Car,
  Check,
  CheckSquare,
  Home,
  Square,
  X,
} from 'lucide-react-native';
import * as React from 'react';
import { useState } from 'react';
import {
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { showMessage } from 'react-native-flash-message';
import { ChoiceChip } from '@/components/ui/choice-chip';

import { IconAction, Screen, ScreenFooter, ScreenHeader, ScreenScroll } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { CommutesRepo } from '@/db';
import { formatDateWithDay, parseRupeesToPaise } from '@/lib/currency';
import { useOwners, useSettings, useUnloggedDates } from '@/lib/hooks/use-rideledger';
import { useRideLedgerStore } from '@/lib/rideledger-store';

export default function BulkLogScreen() {
  const router = useRouter();
  const unloggedDates = useUnloggedDates();
  const { owners } = useOwners(false);
  const { settings } = useSettings();
  const triggerRefresh = useRideLedgerStore(s => s.triggerRefresh);

  const [selectedDates, setSelectedDates] = useState<string[]>(unloggedDates);
  const [commuteType, setCommuteType] = useState<CommuteType>('carpool');

  const [selectedOwnerId, setOwnerId] = useState<string>();
  const owner = owners.find(item => item.id === (selectedOwnerId ?? settings.default_owner_id)) ?? owners[0];
  const ownerId = owner?.id;
  const [customFare, setFarePerDayStr] = useState<string>();
  const defaultMorningFare = owner?.default_morning_fare_paise ?? 0;
  const defaultEveningFare = owner?.default_evening_fare_paise ?? 0;
  const farePerDayStr = customFare ?? String((defaultMorningFare + defaultEveningFare) / 100);
  const [notes, setNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const toggleDate = (date: string) => {
    setSelectedDates(prev =>
      prev.includes(date) ? prev.filter(d => d !== date) : [...prev, date],
    );
  };

  const selectAll = () => setSelectedDates(unloggedDates);
  const clearAll = () => setSelectedDates([]);

  const handleBulkSave = () => {
    if (selectedDates.length === 0) {
      showMessage({
        message: 'No dates selected',
        description: 'Please select at least one date to log.',
        type: 'warning',
      });
      return;
    }

    if (commuteType === 'carpool' && owners.length === 0) {
      showMessage({
        message: 'No Carpool Driver Available',
        description: 'Please add a carpool driver first or select Own Bike or Leave.',
        type: 'warning',
      });
      return;
    }

    setIsSubmitting(true);
    try {
      const farePaise = parseRupeesToPaise(farePerDayStr);
      if (commuteType === 'carpool' && farePaise === null)
        throw new Error('Enter a valid daily fare with up to two decimal places.');
      const morningFare = customFare === undefined ? defaultMorningFare : Math.floor((farePaise ?? 0) / 2);
      const eveningFare = (farePaise ?? 0) - morningFare;

      const trips
        = commuteType === 'carpool'
          ? [
              { trip_type: 'morning' as const, owner_id: ownerId, fare_paise: morningFare },
              { trip_type: 'evening' as const, owner_id: ownerId, fare_paise: eveningFare },
            ]
          : undefined;

      const savedCount = CommutesRepo.bulkLogPastDates(selectedDates, commuteType, trips, notes || undefined);
      triggerRefresh();

      showMessage({
        message: savedCount === 0 ? 'These dates already have commute records.' : `Logged ${savedCount} commute ${savedCount === 1 ? 'day' : 'days'}.`,
        type: 'success',
      });
      router.back();
    }
    catch (error) {
      showMessage({
        message: 'Failed to bulk log commutes',
        description: error instanceof Error ? error.message : 'Something went wrong',
        type: 'danger',
      });
    }
    finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Screen form pinnedFooter={unloggedDates.length > 0}>

      <ScreenHeader
        title="Bulk Past Logging"
        trailing={<IconAction label="Close bulk logging" icon={<X size={20} color="#737373" />} onPress={() => router.canGoBack() ? router.back() : router.replace('/(app)')} />}
      />

      <ScreenScroll>
        {/* Unlogged Dates Selection */}
        <View className="mb-6 rounded-2xl border border-neutral-200 bg-white p-4 dark:border-neutral-800 dark:bg-neutral-900">
          {unloggedDates.length > 0 && (
            <View className="mb-3 gap-2">
              <Text className="font-bold text-neutral-800 dark:text-neutral-200">
                {selectedDates.length}
                {' '}
                of
                {unloggedDates.length}
                {' '}
                missed dates selected
              </Text>
              <View className="flex-row flex-wrap gap-2">
                <ChoiceChip label="Select all" onPress={selectAll} selected={false} />
                <ChoiceChip label="Clear selection" onPress={clearAll} selected={false} />
              </View>
            </View>
          )}

          {unloggedDates.length === 0
            ? (
                <View className="items-center py-4">
                  <Text className="text-center text-lg font-bold text-neutral-900 dark:text-neutral-100">No missed workdays</Text>
                  <Text className="mt-2 text-center text-sm text-neutral-600 dark:text-neutral-400">
                    Open the calendar to add or edit a commute for a specific day.
                  </Text>
                  <TouchableOpacity
                    accessibilityRole="button"
                    onPress={() => router.replace('/(app)/calendar')}
                    className="mt-4 min-h-12 justify-center rounded-xl bg-primary-600 px-4"
                  >
                    <Text className="text-center font-semibold text-white">Open calendar</Text>
                  </TouchableOpacity>
                </View>
              )
            : (
                <View className="gap-2">
                  {unloggedDates.map((d) => {
                    const isSelected = selectedDates.includes(d);
                    return (
                      <TouchableOpacity
                        key={d}
                        onPress={() => toggleDate(d)}
                        accessibilityRole="checkbox"
                        accessibilityState={{ checked: isSelected }}
                        className={`flex-row items-center justify-between rounded-xl border p-3 ${
                          isSelected
                            ? 'border-primary-600 bg-primary-50 dark:border-primary-500 dark:bg-primary-950/60'
                            : 'border-neutral-200 bg-white dark:border-neutral-800 dark:bg-neutral-900'
                        }`}
                      >
                        <View className="mr-2 flex-1 flex-row items-center">
                          <CalendarIcon size={16} color={isSelected ? '#FF6C00' : '#71717a'} />
                          <Text
                            className={`ml-2 flex-1 text-sm font-semibold ${
                              isSelected
                                ? 'text-primary-950 dark:text-primary-100'
                                : 'text-neutral-800 dark:text-neutral-200'
                            }`}
                          >
                            {formatDateWithDay(d)}
                          </Text>
                        </View>
                        {isSelected
                          ? (
                              <CheckSquare size={18} color="#FF6C00" />
                            )
                          : (
                              <Square size={18} color="#a1a1aa" />
                            )}
                      </TouchableOpacity>
                    );
                  })}
                </View>
              )}
        </View>

        {unloggedDates.length > 0 && (
          <>
            {/* Commute Type */}
            <Text className="mb-2 text-xs font-semibold tracking-wider text-neutral-500 uppercase">
              Commute Details for Selected Dates
            </Text>

            <View className="mb-5 flex-row flex-wrap gap-2.5">
              <TouchableOpacity
                onPress={() => setCommuteType('carpool')}
                accessibilityRole="button"
                accessibilityState={{ selected: commuteType === 'carpool' }}
                className={`min-h-12 min-w-24 flex-1 items-center justify-center rounded-2xl border p-3 ${
                  commuteType === 'carpool'
                    ? 'border-primary-600 bg-primary-50 dark:border-primary-500 dark:bg-primary-950/60'
                    : 'border-neutral-200 bg-white dark:border-neutral-800 dark:bg-neutral-900'
                }`}
              >
                <Car size={20} color={commuteType === 'carpool' ? '#FF6C00' : '#71717a'} />
                <Text
                  className={`mt-1.5 text-xs font-bold ${
                    commuteType === 'carpool'
                      ? 'text-primary-950 dark:text-primary-100'
                      : 'text-neutral-600 dark:text-neutral-300'
                  }`}
                >
                  Carpool
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => setCommuteType('own_vehicle')}
                accessibilityRole="button"
                accessibilityState={{ selected: commuteType === 'own_vehicle' }}
                className={`min-h-12 min-w-24 flex-1 items-center justify-center rounded-2xl border p-3 ${
                  commuteType === 'own_vehicle'
                    ? 'border-blue-600 bg-blue-50 dark:border-blue-500 dark:bg-blue-950/60'
                    : 'border-neutral-200 bg-white dark:border-neutral-800 dark:bg-neutral-900'
                }`}
              >
                <Bike size={20} color={commuteType === 'own_vehicle' ? '#2563eb' : '#71717a'} />
                <Text
                  className={`mt-1.5 text-xs font-bold ${
                    commuteType === 'own_vehicle'
                      ? 'text-blue-950 dark:text-blue-100'
                      : 'text-neutral-600 dark:text-neutral-300'
                  }`}
                >
                  Own Bike
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => setCommuteType('leave')}
                accessibilityRole="button"
                accessibilityState={{ selected: commuteType === 'leave' }}
                className={`min-h-12 min-w-24 flex-1 items-center justify-center rounded-2xl border p-3 ${
                  commuteType === 'leave'
                    ? 'border-neutral-600 bg-neutral-100 dark:border-neutral-600 dark:bg-neutral-800'
                    : 'border-neutral-200 bg-white dark:border-neutral-800 dark:bg-neutral-900'
                }`}
              >
                <Home size={20} color={commuteType === 'leave' ? '#18181b' : '#71717a'} />
                <Text
                  className={`mt-1.5 text-xs font-bold ${
                    commuteType === 'leave'
                      ? 'text-neutral-900 dark:text-white'
                      : 'text-neutral-600 dark:text-neutral-300'
                  }`}
                >
                  Leave
                </Text>
              </TouchableOpacity>
            </View>

            {commuteType === 'carpool' && (
              <View className="mb-5 gap-3 rounded-2xl border border-neutral-200 bg-white p-4 dark:border-neutral-800 dark:bg-neutral-900">
                <Text className="text-xs font-medium text-neutral-500">Carpool Owner</Text>
                {owners.length === 0 ? (
                  <View className="rounded-xl border border-dashed border-amber-300 bg-amber-50/70 p-3 dark:border-amber-800/60 dark:bg-amber-950/20">
                    <Text className="text-xs font-bold text-amber-900 dark:text-amber-200">
                      No carpool drivers added yet
                    </Text>
                    <Text className="mt-0.5 text-[11px] text-amber-800/80 dark:text-amber-300/80">
                      Add a carpool driver to track balances and expenses.
                    </Text>
                    <TouchableOpacity
                      onPress={() => router.push('/owners/edit')}
                      className="mt-2.5 self-start rounded-lg bg-amber-600 px-3 py-1.5 active:bg-amber-700"
                    >
                      <Text className="text-xs font-bold text-white">+ Add Driver</Text>
                    </TouchableOpacity>
                  </View>
                ) : (
                  <View className="flex-row flex-wrap gap-2">
                    {owners.map(owner => (
                      <TouchableOpacity
                        key={owner.id}
                        onPress={() => {
                          setOwnerId(owner.id);
                          setFarePerDayStr(undefined);
                        }}
                        className={`rounded-xl border px-3 py-2 ${
                          ownerId === owner.id
                            ? 'border-primary-600 bg-primary-50 dark:border-primary-500 dark:bg-primary-950/60'
                            : 'border-neutral-200 bg-neutral-50 dark:border-neutral-800 dark:bg-neutral-800'
                        }`}
                      >
                        <Text
                          className={`text-xs font-bold ${
                            ownerId === owner.id
                              ? 'text-primary-950 dark:text-primary-100'
                              : 'text-neutral-700 dark:text-neutral-300'
                          }`}
                        >
                          {owner.name}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                )}

                <View className="flex-row items-center justify-between pt-2">
                  <Text className="text-xs font-medium text-neutral-500">Daily Round Fare (₹)</Text>
                  <TextInput
                    value={farePerDayStr}
                    onChangeText={setFarePerDayStr}
                    accessibilityLabel="Daily fare in rupees"
                    keyboardType="decimal-pad"
                    className="w-24 rounded-xl border border-neutral-200 bg-neutral-50 p-2 text-right font-bold dark:border-neutral-700 dark:bg-neutral-800 dark:text-white"
                  />
                </View>
              </View>
            )}

            <View className="mb-4">
              <Text className="mb-1 text-xs font-medium text-neutral-500">Notes (Optional)</Text>
              <TextInput
                value={notes}
                onChangeText={setNotes}
                accessibilityLabel="Bulk commute notes"
                placeholder="e.g. Regular weekly carpool"
                placeholderTextColor="#a1a1aa"
                className="rounded-2xl border border-neutral-200 bg-white p-3.5 text-sm dark:border-neutral-800 dark:bg-neutral-900 dark:text-white"
              />
            </View>
          </>
        )}
      </ScreenScroll>

      {/* Action Button */}
      {unloggedDates.length > 0 && (
        <ScreenFooter>
          <TouchableOpacity
            onPress={handleBulkSave}
            disabled={isSubmitting || selectedDates.length === 0}
            accessibilityRole="button"
            accessibilityState={{ disabled: isSubmitting || selectedDates.length === 0 }}
            className="flex-row items-center justify-center rounded-2xl bg-primary-600 py-4 shadow-md active:bg-primary-700 disabled:opacity-50"
          >
            <Check size={20} color="#ffffff" />
            <Text className="ml-2 text-base font-bold text-white">
              {isSubmitting
                ? 'Saving...'
                : `Save for ${selectedDates.length} Selected Day(s)`}
            </Text>
          </TouchableOpacity>
        </ScreenFooter>
      )}
    </Screen>
  );
}
