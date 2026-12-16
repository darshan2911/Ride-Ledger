import type { CommuteType, TripType } from '@/db';
import { useNavigation, usePreventRemove } from '@react-navigation/native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  Bike,
  Car,
  Check,
  Home,
  Moon,
  Sun,
  X,
} from 'lucide-react-native';
import * as React from 'react';
import { useRef, useState } from 'react';
import {
  Alert,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { showMessage } from 'react-native-flash-message';
import { ChoiceChip } from '@/components/ui/choice-chip';

import { IconAction, Screen, ScreenFooter, ScreenHeader, ScreenScroll } from '@/components/ui/screen';
import { SelectableCard } from '@/components/ui/selectable-card';
import { Text } from '@/components/ui/text';
import { CommutesRepo } from '@/db';
import { formatDateWithDay, formatPaise, getTodayDateString, getYesterdayDateString, isLedgerDate, parseRupeesToPaise } from '@/lib/currency';
import { useOwners, useSettings } from '@/lib/hooks/use-rideledger';
import { useRideLedgerStore } from '@/lib/rideledger-store';

export default function QuickLogScreen() {
  const { date: requestedDate } = useLocalSearchParams<{ date?: string }>();
  const initialDate = requestedDate && isLedgerDate(requestedDate) ? requestedDate : getTodayDateString();
  return <QuickLogDatePicker key={initialDate} initialDate={initialDate} />;
}

function QuickLogDatePicker({ initialDate }: { initialDate: string }) {
  const [date, setDate] = useState(initialDate);
  return <QuickLogForm key={date} date={date} setDate={setDate} />;
}

function QuickLogForm({ date, setDate }: { date: string; setDate: (date: string) => void }) {
  const router = useRouter();
  const navigation = useNavigation();
  const { owners } = useOwners(true);
  const { settings } = useSettings();
  const triggerRefresh = useRideLedgerStore(s => s.triggerRefresh);

  const [existing] = useState(() => CommutesRepo.getCommuteByDate(date));
  const isExistingRecord = existing !== null;
  const morning = existing?.trips.find(trip => trip.trip_type === 'morning');
  const evening = existing?.trips.find(trip => trip.trip_type === 'evening');
  const activeOwners = owners.filter(owner => owner.is_active === 1);
  const defaultOwner = activeOwners.find(owner => owner.id === settings.default_owner_id) ?? activeOwners[0];
  const originalType = existing?.commute_type ?? 'carpool';
  const originalSelection = morning && !evening ? 'morning' : evening && !morning ? 'evening' : 'both';
  const [commuteType, setCommuteType] = useState<CommuteType>(originalType);
  const [tripSelection, setTripSelection] = useState<'both' | TripType>(originalSelection);
  const saved = useRef(false);
  const [selectedMorningOwner, setMorningOwnerId] = useState(morning?.owner_id);
  const [selectedEveningOwner, setEveningOwnerId] = useState(evening?.owner_id);
  const morningOwnerId = selectedMorningOwner === undefined ? defaultOwner?.id : selectedMorningOwner;
  const eveningOwnerId = selectedEveningOwner === undefined ? defaultOwner?.id : selectedEveningOwner;
  const [morningFare, setMorningFareStr] = useState(morning ? String(morning.fare_paise / 100) : undefined);
  const [eveningFare, setEveningFareStr] = useState(evening ? String(evening.fare_paise / 100) : undefined);
  const morningFareStr = morningFare ?? String((owners.find(owner => owner.id === morningOwnerId)?.default_morning_fare_paise ?? 0) / 100);
  const eveningFareStr = eveningFare ?? String((owners.find(owner => owner.id === eveningOwnerId)?.default_evening_fare_paise ?? 0) / 100);

  const [notes, setNotes] = useState(existing?.notes ?? '');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const morningSelected = commuteType === 'carpool' && tripSelection !== 'evening';
  const eveningSelected = commuteType === 'carpool' && tripSelection !== 'morning';
  const morningFarePaise = parseRupeesToPaise(morningFareStr);
  const eveningFarePaise = parseRupeesToPaise(eveningFareStr);
  const calculatedTotalPaise = (morningSelected ? morningFarePaise ?? 0 : 0) + (eveningSelected ? eveningFarePaise ?? 0 : 0);

  const needsDriver = (morningSelected && !morningOwnerId && morning?.owner_id !== null)
    || (eveningSelected && !eveningOwnerId && evening?.owner_id !== null);
  const invalidFare = (morningSelected && morningFarePaise === null) || (eveningSelected && eveningFarePaise === null);
  const isDirty = commuteType !== originalType || notes.trim() !== (existing?.notes ?? '')
    || (commuteType === 'carpool' && (
      tripSelection !== originalSelection
      || (morningSelected && (selectedMorningOwner !== morning?.owner_id
        || morningFare !== (morning ? String(morning.fare_paise / 100) : undefined)))
      || (eveningSelected && (selectedEveningOwner !== evening?.owner_id
        || eveningFare !== (evening ? String(evening.fare_paise / 100) : undefined)))
    ));

  const confirmDiscard = (continueAction: () => void) => {
    Alert.alert('Discard unsaved commute?', 'Your changes for this date will be lost.', [
      { text: 'Keep editing', style: 'cancel' },
      { text: 'Discard changes', style: 'destructive', onPress: continueAction },
    ]);
  };

  usePreventRemove(isDirty, ({ data }) => {
    const leave = () => navigation.dispatch(data.action);
    if (saved.current)
      leave();
    else
      confirmDiscard(leave);
  });

  const selectDate = (nextDate: string) => {
    if (nextDate === date)
      return;
    if (isDirty)
      confirmDiscard(() => setDate(nextDate));
    else
      setDate(nextDate);
  };

  const handleSave = () => {
    if (saved.current)
      return;

    if (date > getTodayDateString()) {
      Alert.alert(
        'Invalid Date',
        'Future dates cannot be recorded. Please select today or a past date.',
      );
      return;
    }

    const tripsToRecord: { trip_type: TripType; owner_id: string | null; fare_paise: number }[] = [];
    if (morningSelected) {
      if (morningFarePaise === null || (!morningOwnerId && morning?.owner_id !== null)) {
        Alert.alert('Check morning trip', 'Choose a driver and enter a valid fare with up to two decimal places.');
        return;
      }
      tripsToRecord.push({ trip_type: 'morning', owner_id: morningOwnerId ?? null, fare_paise: morningFarePaise });
    }
    if (eveningSelected) {
      if (eveningFarePaise === null || (!eveningOwnerId && evening?.owner_id !== null)) {
        Alert.alert('Check evening trip', 'Choose a driver and enter a valid fare with up to two decimal places.');
        return;
      }
      tripsToRecord.push({ trip_type: 'evening', owner_id: eveningOwnerId ?? null, fare_paise: eveningFarePaise });
    }

    setIsSubmitting(true);
    try {
      CommutesRepo.logCommute({
        date,
        commute_type: commuteType,
        trips: tripsToRecord,
        notes: notes.trim() || undefined,
      });

      saved.current = true;
      triggerRefresh();
      showMessage({
        message: isExistingRecord ? 'Commute updated' : 'Commute logged',
        description:
          commuteType === 'carpool'
            ? `Recorded ${formatPaise(calculatedTotalPaise)} for ${formatDateWithDay(date)}`
            : `Recorded for ${formatDateWithDay(date)}`,
        type: 'success',
        icon: 'success',
      });

      handleClose();
    }
    catch (error) {
      showMessage({
        message: 'Failed to save commute',
        description: error instanceof Error ? error.message : 'Something went wrong',
        type: 'danger',
      });
    }
    finally {
      setIsSubmitting(false);
    }
  };

  const handleClose = () => {
    if (router.canGoBack()) {
      router.back();
    }
    else {
      router.replace('/(app)');
    }
  };

  return (
    <Screen form pinnedFooter>

      <ScreenHeader
        title={isExistingRecord ? 'Edit Commute' : 'Log Commute'}
        subtitle={formatDateWithDay(date)}
        trailing={<IconAction label="Close Quick Log" icon={<X size={20} color="#737373" />} onPress={handleClose} />}
      />

      <ScreenScroll>
        <View className="mb-5 flex-row flex-wrap gap-2">
          {[
            { label: 'Today', value: getTodayDateString() },
            { label: 'Yesterday', value: getYesterdayDateString() },
          ].map(({ label, value }) => (
            <ChoiceChip key={value} label={label} selected={date === value} onPress={() => selectDate(value)} />
          ))}
        </View>

        {existing && existing.total_allocated_paise > 0 && (
          <Text className="mb-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-200">
            This commute has payments. You can change its notes or adjust fares without going below the amount paid.
          </Text>
        )}

        <Text className="mb-2 text-sm font-semibold text-neutral-700 dark:text-neutral-200">How did you commute?</Text>
        <View className="mb-5 gap-2">
          <SelectableCard title="Carpool" icon={<Car size={18} color="#ad4700" />} selected={commuteType === 'carpool'} onPress={() => setCommuteType('carpool')} className="min-h-12 px-3 py-2" />
          <SelectableCard title="Own Bike" icon={<Bike size={18} color="#2563eb" />} selected={commuteType === 'own_vehicle'} onPress={() => setCommuteType('own_vehicle')} className="min-h-12 px-3 py-2" />
          <SelectableCard title="Leave / Off" icon={<Home size={18} color="#737373" />} selected={commuteType === 'leave'} onPress={() => setCommuteType('leave')} className="min-h-12 px-3 py-2" />
          {commuteType === 'other' && (
            <Text className="text-sm font-semibold text-neutral-700 dark:text-neutral-200">Current commute type: Other</Text>
          )}
        </View>

        {commuteType === 'carpool' && (
          <View className="gap-3">
            <Text className="text-sm font-semibold text-neutral-700 dark:text-neutral-200">Which trips did you take?</Text>
            <View className="flex-row flex-wrap gap-2">
              <ChoiceChip label="Both" selected={tripSelection === 'both'} onPress={() => setTripSelection('both')} />
              <ChoiceChip label="Morning" selected={tripSelection === 'morning'} onPress={() => setTripSelection('morning')} />
              <ChoiceChip label="Evening" selected={tripSelection === 'evening'} onPress={() => setTripSelection('evening')} />
            </View>

            {needsDriver && (
              <View className="rounded-2xl border border-primary-200 bg-primary-50 p-3 dark:border-primary-800 dark:bg-primary-950">
                <Text className="text-sm text-primary-950 dark:text-primary-100">
                  Add a driver to record the fare and track what you owe.
                </Text>
                <TouchableOpacity
                  onPress={() => router.push('/owners/edit')}
                  accessibilityRole="button"
                  className="mt-2 min-h-12 justify-center self-start rounded-xl bg-primary-600 px-4"
                >
                  <Text className="text-sm font-semibold text-white">Add driver</Text>
                </TouchableOpacity>
              </View>
            )}
            {morningSelected && (morningOwnerId || morning?.owner_id === null) && (
              <TripFields
                direction="morning"
                drivers={owners.filter(owner => owner.is_active === 1 || owner.id === morningOwnerId)}
                driverId={morningOwnerId}
                onSelectDriver={(id) => {
                  if (id !== morningOwnerId) {
                    setMorningOwnerId(id);
                    setMorningFareStr(undefined);
                  }
                }}
                fare={morningFareStr}
                onChangeFare={setMorningFareStr}
              />
            )}
            {eveningSelected && (eveningOwnerId || evening?.owner_id === null) && (
              <TripFields
                direction="evening"
                drivers={owners.filter(owner => owner.is_active === 1 || owner.id === eveningOwnerId)}
                driverId={eveningOwnerId}
                onSelectDriver={(id) => {
                  if (id !== eveningOwnerId) {
                    setEveningOwnerId(id);
                    setEveningFareStr(undefined);
                  }
                }}
                fare={eveningFareStr}
                onChangeFare={setEveningFareStr}
              />
            )}
          </View>
        )}

        {/* Optional Notes */}
        <View className="mt-4">
          <Text className="mb-1.5 text-xs font-medium text-neutral-500">
            Notes (Optional)
          </Text>
          <TextInput
            value={notes}
            onChangeText={setNotes}
            accessibilityLabel="Commute notes"
            multiline
            placeholder="e.g. Late shift, split toll, rainy day"
            placeholderTextColor="#a1a1aa"
            className="rounded-2xl border border-neutral-200 bg-white p-3.5 text-sm text-neutral-900 dark:border-neutral-800 dark:bg-neutral-900 dark:text-white"
          />
        </View>

      </ScreenScroll>

      {/* Floating Save Button */}
      <ScreenFooter>
        {commuteType === 'carpool' && !needsDriver && (
          <View accessibilityLiveRegion="polite" className="mb-3 flex-row flex-wrap items-center justify-between gap-2">
            <Text className="mr-2 flex-1 text-sm text-neutral-700 dark:text-neutral-300">{invalidFare ? 'Enter a valid fare' : 'Total fare'}</Text>
            {!invalidFare && <Text className="shrink-0 text-lg font-bold text-neutral-900 tabular-nums dark:text-white">{formatPaise(calculatedTotalPaise)}</Text>}
          </View>
        )}
        <TouchableOpacity
          onPress={handleSave}
          disabled={isSubmitting || needsDriver || invalidFare}
          accessibilityRole="button"
          accessibilityState={{ disabled: isSubmitting || needsDriver || invalidFare }}
          className="min-h-12 flex-row items-center justify-center rounded-2xl bg-primary-600 px-4 py-3 active:bg-primary-700 disabled:opacity-60"
        >
          <Check size={20} color="#ffffff" />
          <Text className="ml-2 shrink text-center text-base font-bold text-white">
            {isSubmitting ? 'Saving...' : isExistingRecord ? 'Update Commute' : 'Save Commute'}
          </Text>
        </TouchableOpacity>
      </ScreenFooter>
    </Screen>
  );
}

function TripFields({ direction, drivers, driverId, onSelectDriver, fare, onChangeFare }: {
  direction: TripType;
  drivers: ReturnType<typeof useOwners>['owners'];
  driverId?: string | null;
  onSelectDriver: (id: string) => void;
  fare: string;
  onChangeFare: (fare: string) => void;
}) {
  const title = direction === 'morning' ? 'Morning' : 'Evening';
  return (
    <View className="gap-3 rounded-2xl border border-neutral-200 bg-white p-4 dark:border-neutral-800 dark:bg-neutral-900">
      <View className="flex-row items-center gap-2">
        {direction === 'morning' ? <Sun size={18} color="#b45309" /> : <Moon size={18} color="#6366f1" />}
        <Text className="mr-2 flex-1 font-bold text-neutral-900 dark:text-white">
          {title}
          {' '}
          trip
        </Text>
      </View>
      <View className="flex-row flex-wrap gap-2">
        {driverId === null && <Text className="py-2 text-sm text-neutral-600 dark:text-neutral-300">Unassigned driver</Text>}
        {drivers.map(driver => (
          <ChoiceChip
            key={driver.id}
            label={driver.is_active ? driver.name : `${driver.name} (archived)`}
            selected={driver.id === driverId}
            onPress={() => onSelectDriver(driver.id)}
          />
        ))}
      </View>
      <View className="flex-row flex-wrap items-center gap-2">
        <Text className="mr-2 flex-1 text-sm text-neutral-700 dark:text-neutral-300">Fare (₹)</Text>
        <TextInput
          value={fare}
          onChangeText={onChangeFare}
          keyboardType="decimal-pad"
          accessibilityLabel={`${title} fare in rupees`}
          className="min-h-12 min-w-24 rounded-xl border border-neutral-200 bg-neutral-50 px-3 text-right font-semibold text-neutral-900 dark:border-neutral-700 dark:bg-neutral-800 dark:text-white"
        />
      </View>
    </View>
  );
}
