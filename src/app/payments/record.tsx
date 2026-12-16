import type { PaymentMethod } from '@/db';
import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  Calendar as CalendarIcon,
  CheckSquare,
  CreditCard,
  Square,
  User,
  X,
} from 'lucide-react-native';
import * as React from 'react';
import { useRef, useState } from 'react';
import {
  Alert,
  ScrollView,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { showMessage } from 'react-native-flash-message';

import { IconAction, Screen, ScreenFooter, ScreenHeader, ScreenScroll } from '@/components/ui/screen';
import { selectableCardStyles } from '@/components/ui/selectable-card';
import { Text } from '@/components/ui/text';
import { PaymentsRepo } from '@/db';
import { formatDateWithDay, formatPaise, getTodayDateString, isLedgerDate, paiseToRupees, parseRupeesToPaise } from '@/lib/currency';
import { useOwner, useOwners, useOwnerTrips, useSettings } from '@/lib/hooks/use-rideledger';
import { useRideLedgerStore } from '@/lib/rideledger-store';

export default function RecordPaymentScreen() {
  const { ownerId } = useLocalSearchParams<{ ownerId?: string }>();
  const { owners } = useOwners(true);
  const { settings } = useSettings();
  const [chosenOwnerId, setSelectedOwnerId] = useState<string>();
  const eligibleOwners = owners.filter(owner => owner.is_active === 1 || owner.outstanding_balance_paise > 0 || owner.id === ownerId);
  const selectedOwner = eligibleOwners.find(owner => owner.id === (chosenOwnerId ?? ownerId))
    ?? eligibleOwners.find(owner => owner.id === settings.default_owner_id && owner.outstanding_balance_paise > 0)
    ?? eligibleOwners.find(owner => owner.outstanding_balance_paise > 0)
    ?? eligibleOwners.find(owner => owner.id === settings.default_owner_id)
    ?? eligibleOwners[0];

  return <PaymentForm key={selectedOwner?.id ?? ''} ownerId={selectedOwner?.id ?? ''} owners={eligibleOwners} selectOwner={setSelectedOwnerId} />;
}

function PaymentForm({ ownerId: selectedOwnerId, owners, selectOwner }: {
  ownerId: string;
  owners: ReturnType<typeof useOwners>['owners'];
  selectOwner: (id: string) => void;
}) {
  const router = useRouter();
  const triggerRefresh = useRideLedgerStore(s => s.triggerRefresh);
  const { owner } = useOwner(selectedOwnerId);
  const trips = useOwnerTrips(selectedOwnerId);
  const candidateTrips = trips.filter(trip => trip.remaining_paise > 0).sort((a, b) => (
    a.date.localeCompare(b.date) || b.trip_type.localeCompare(a.trip_type)
  ));
  const [selection, setSelection] = useState<string[]>();
  const selectedTripIds = candidateTrips.filter(trip => !selection || selection.includes(trip.id)).map(trip => trip.id);
  const selectedTotalPaise = candidateTrips
    .filter(trip => selectedTripIds.includes(trip.id))
    .reduce((sum, trip) => sum + trip.remaining_paise, 0);

  const balancePaise = owner?.outstanding_balance_paise ?? 0;
  const unpaidPaise = candidateTrips.reduce((total, trip) => total + trip.remaining_paise, 0);
  const availableCreditPaise = Math.max(0, unpaidPaise - balancePaise);
  const suggestedAmount = Math.min(selectedTotalPaise, Math.max(0, balancePaise));
  const [paymentDate, setPaymentDate] = useState(getTodayDateString);
  const [customAmount, setAmountStr] = useState<string>();
  const amountStr = customAmount ?? (suggestedAmount > 0 ? String(paiseToRupees(suggestedAmount)) : '');
  const amountPaise = parseRupeesToPaise(amountStr);
  const allocatedPaise = Math.min(amountPaise ?? 0, selectedTotalPaise);
  const advancePaise = Math.max(0, (amountPaise ?? 0) - selectedTotalPaise);
  const excessBalancePaise = Math.max(0, (amountPaise ?? 0) - Math.max(balancePaise, 0));
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('upi');
  const [notes, setNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const paymentSaved = useRef(false);
  const canRecord = Boolean(owner && isLedgerDate(paymentDate) && paymentDate <= getTodayDateString()
    && amountPaise !== null && amountPaise > 0 && !isSubmitting);

  const close = () => {
    if (router.canGoBack())
      router.back();
    else
      router.replace('/(app)');
  };

  const updateSelection = (ids: string[] | undefined) => {
    setSelection(ids);
  };

  const toggleTripSelection = (tripId: string) => {
    updateSelection(selectedTripIds.includes(tripId)
      ? selectedTripIds.filter(id => id !== tripId)
      : [...selectedTripIds, tripId]);
  };

  const handleConfirmPayment = () => {
    if (!isLedgerDate(paymentDate) || paymentDate > getTodayDateString()) {
      Alert.alert('Check payment date', 'Enter a valid date in YYYY-MM-DD format, today or earlier.');
      return;
    }
    if (amountPaise === null || amountPaise <= 0) {
      Alert.alert('Check payment amount', 'Enter an amount above ₹0 with up to two decimal places.');
      return;
    }
    if (advancePaise > 0 || excessBalancePaise > 0) {
      const description = advancePaise > 0
        ? `${formatPaise(advancePaise)} will be kept as credit for ${owner?.name}.`
        : `This payment exceeds the current balance by ${formatPaise(excessBalancePaise)} after existing credit.`;
      Alert.alert('Confirm payment above balance or selected fares', description, [
        { text: 'Edit amount', style: 'cancel' },
        { text: 'Record payment', onPress: () => savePayment(amountPaise) },
      ]);
      return;
    }
    savePayment(amountPaise);
  };

  function savePayment(amount: number) {
    if (paymentSaved.current)
      return;
    paymentSaved.current = true;
    setIsSubmitting(true);
    try {
      PaymentsRepo.recordPayment({
        owner_id: selectedOwnerId,
        amount_paise: amount,
        payment_date: paymentDate,
        payment_method: paymentMethod,
        trip_ids: selectedTripIds,
        notes: notes.trim() || undefined,
      });

      triggerRefresh();
      showMessage({
        message: 'Payment recorded',
        description: `Recorded ${formatPaise(amount)} for ${owner?.name}`,
        type: 'success',
      });
      close();
    }
    catch (error) {
      paymentSaved.current = false;
      showMessage({
        message: 'Payment Failed',
        description: error instanceof Error ? error.message : 'Error recording payment',
        type: 'danger',
      });
    }
    finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Screen form pinnedFooter={owners.length > 0}>

      <ScreenHeader
        title="Record Payment"
        trailing={<IconAction label="Close payment form" icon={<X size={20} color="#737373" />} onPress={close} />}
      />

      {owners.length === 0 ? (
        <ScreenScroll contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', alignItems: 'center' }}>
          <View className="size-16 items-center justify-center rounded-full bg-primary-50 dark:bg-primary-950/60">
            <User size={30} color="#FF6C00" />
          </View>
          <Text className="mt-4 text-lg font-bold text-neutral-900 dark:text-white">
            No drivers yet
          </Text>
          <Text className="mt-1.5 max-w-[280px] text-center text-xs text-neutral-500">
            You haven’t added any carpool drivers yet. Add your driver first to record carpool trips and settlements.
          </Text>
          <TouchableOpacity
            onPress={() => router.replace('/owners/edit')}
            className="mt-6 flex-row items-center rounded-2xl bg-primary-600 px-6 py-3.5 shadow-sm active:bg-primary-700"
          >
            <Text className="text-sm font-bold text-white">+ Add Driver</Text>
          </TouchableOpacity>
        </ScreenScroll>
      ) : (
        <>
          <ScreenScroll>
            {/* Driver Selector */}
            <Text className="mb-2 text-xs font-semibold tracking-wider text-neutral-500 uppercase">
              Driver
            </Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} className="mb-5 flex-row">
              {owners.map((o) => {
                const isSelected = selectedOwnerId === o.id;
                return (
                  <TouchableOpacity
                    key={o.id}
                    onPress={() => {
                      if (isSelected)
                        return;
                      if (notes.trim() || customAmount !== undefined || selection !== undefined
                        || paymentMethod !== 'upi' || paymentDate !== getTodayDateString()) {
                        Alert.alert('Switch driver?', 'This will clear your current payment draft.', [
                          { text: 'Keep editing', style: 'cancel' },
                          { text: 'Switch driver', onPress: () => selectOwner(o.id) },
                        ]);
                      }
                      else {
                        selectOwner(o.id);
                      }
                    }}
                    accessibilityRole="button"
                    accessibilityState={{ selected: isSelected }}
                    className={`mr-2 min-h-12 max-w-64 flex-row items-center rounded-2xl border px-4 py-3 ${selectableCardStyles.container(
                      isSelected,
                    )}`}
                  >
                    <User size={16} color={isSelected ? '#FF6C00' : '#71717a'} />
                    <View className="mr-2 ml-2.5 shrink">
                      <Text
                        className={`text-sm font-bold ${selectableCardStyles.title(isSelected)}`}
                      >
                        {o.name}
                        {o.is_active ? '' : ' (archived)'}
                      </Text>
                      <Text
                        className={`text-xs ${selectableCardStyles.subtitle(isSelected)}`}
                      >
                        Balance:
                        {' '}
                        {formatPaise(o.outstanding_balance_paise)}
                      </Text>
                    </View>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            {/* Amount Input Card */}
            <View className="mb-5 rounded-2xl border border-neutral-200 bg-white p-5 shadow-sm dark:border-neutral-800 dark:bg-neutral-900">
              <Text className="text-xs font-medium text-neutral-500">Amount Paid (₹)</Text>
              <View className="mt-2 flex-row items-center border-b border-neutral-200 pb-2 dark:border-neutral-700">
                <Text className="mr-2 text-3xl font-extrabold text-neutral-900 dark:text-white">
                  ₹
                </Text>
                <TextInput
                  value={amountStr}
                  onChangeText={setAmountStr}
                  keyboardType="decimal-pad"
                  accessibilityLabel="Payment amount in rupees"
                  placeholder="0"
                  placeholderTextColor="#a1a1aa"
                  className="flex-1 text-3xl font-extrabold text-neutral-900 dark:text-white"
                />
              </View>
              {customAmount !== undefined && (amountPaise === null || amountPaise === 0) && (
                <Text className="mt-2 text-sm text-red-700 dark:text-red-300">Enter an amount above ₹0 with up to two decimal places.</Text>
              )}
              <View className="mt-3 gap-1">
                <Text className="text-xs text-neutral-600 dark:text-neutral-300">
                  {balancePaise < 0 ? 'Driver credit' : 'Balance due'}
                  {' · '}
                  {formatPaise(Math.abs(balancePaise))}
                </Text>
                {availableCreditPaise > 0 && (
                  <TouchableOpacity
                    accessibilityRole="button"
                    onPress={() => router.push(`/owners/${selectedOwnerId}`)}
                    className="min-h-12 justify-center self-start"
                  >
                    <Text className="text-sm font-semibold text-primary-600 dark:text-primary-300">
                      View
                      {' '}
                      {formatPaise(availableCreditPaise)}
                      {' '}
                      available credit
                    </Text>
                  </TouchableOpacity>
                )}
                {customAmount !== undefined && (
                  <TouchableOpacity
                    onPress={() => setAmountStr(undefined)}
                    accessibilityRole="button"
                    className="min-h-12 justify-center self-start"
                  >
                    <Text className="text-sm font-semibold text-primary-600 dark:text-primary-300">Use suggested amount</Text>
                  </TouchableOpacity>
                )}
              </View>
            </View>

            {/* Payment Method & Date */}
            <View className="mb-5 gap-4 rounded-2xl border border-neutral-200 bg-white p-4 dark:border-neutral-800 dark:bg-neutral-900">
              <View>
                <Text className="mb-2 text-xs font-medium text-neutral-500">Payment Method</Text>
                <View className="flex-row flex-wrap gap-2">
                  {(['upi', 'cash', 'bank_transfer', 'other'] as const).map(method => (
                    <TouchableOpacity
                      key={method}
                      onPress={() => setPaymentMethod(method)}
                      accessibilityRole="button"
                      accessibilityState={{ selected: paymentMethod === method }}
                      className={`min-h-11 min-w-[45%] flex-1 items-center justify-center rounded-xl border p-2 ${selectableCardStyles.container(
                        paymentMethod === method,
                      )}`}
                    >
                      <Text
                        className={`text-center text-xs font-bold uppercase ${selectableCardStyles.title(
                          paymentMethod === method,
                        )}`}
                      >
                        {method.replace('_', ' ')}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>

              <View className="mt-2 gap-2">
                <View className="flex-row items-center">
                  <CalendarIcon size={16} color="#FF6C00" />
                  <Text className="ml-2 text-xs font-medium text-neutral-600 dark:text-neutral-400">
                    Payment Date
                  </Text>
                </View>
                <TextInput
                  value={paymentDate}
                  onChangeText={setPaymentDate}
                  accessibilityLabel="Payment date in year-month-day format"
                  placeholder="YYYY-MM-DD"
                  maxLength={10}
                  className="rounded-lg border border-neutral-200 px-3 py-2 text-sm text-neutral-900 dark:border-neutral-700 dark:text-white"
                />
                {(!isLedgerDate(paymentDate) || paymentDate > getTodayDateString()) && (
                  <Text className="text-sm text-red-700 dark:text-red-300">Enter today or an earlier date in YYYY-MM-DD format.</Text>
                )}
              </View>
            </View>

            <View className="mb-5 gap-2 rounded-2xl border border-neutral-200 bg-white p-4 dark:border-neutral-800 dark:bg-neutral-900">
              <Text className="text-sm font-bold text-neutral-900 dark:text-white">Payment breakdown</Text>
              <Text className="text-sm text-neutral-600 dark:text-neutral-300">
                {formatPaise(allocatedPaise)}
                {' '}
                to selected trips, oldest first
              </Text>
              {advancePaise > 0 && (
                <Text className="text-sm font-semibold text-primary-800 dark:text-primary-200">
                  {formatPaise(advancePaise)}
                  {' '}
                  kept as advance credit
                </Text>
              )}
            </View>

            {/* Outstanding Trips Allocation List */}
            <View className="mb-5 rounded-2xl border border-neutral-200 bg-white p-4 dark:border-neutral-800 dark:bg-neutral-900">
              <Text className="text-sm font-bold text-neutral-900 dark:text-white">
                {selectedTripIds.length}
                {' of '}
                {candidateTrips.length}
                {' unpaid trips selected'}
              </Text>
              {candidateTrips.length > 0 && (
                <View className="mb-1 flex-row flex-wrap items-center gap-4">
                  <TouchableOpacity onPress={() => updateSelection(undefined)} accessibilityRole="button" className="min-h-11 shrink-0 justify-center">
                    <Text className="text-xs font-semibold text-primary-600 dark:text-primary-300">Select all</Text>
                  </TouchableOpacity>
                  <TouchableOpacity onPress={() => updateSelection([])} accessibilityRole="button" className="min-h-11 shrink-0 justify-center">
                    <Text className="text-xs font-semibold text-neutral-600 dark:text-neutral-300">Clear selection</Text>
                  </TouchableOpacity>
                </View>
              )}

              {candidateTrips.length === 0
                ? (
                    <View className="items-center py-4">
                      <Text className="text-sm text-neutral-500">
                        No unpaid trips found for
                        {' '}
                        {owner?.name}
                        .
                      </Text>
                    </View>
                  )
                : (
                    <View className="gap-2">
                      {candidateTrips.map((t) => {
                        const isSelected = selectedTripIds.includes(t.id);
                        return (
                          <TouchableOpacity
                            key={t.id}
                            onPress={() => toggleTripSelection(t.id)}
                            accessibilityRole="checkbox"
                            accessibilityState={{ checked: isSelected }}
                            className={`flex-row items-center justify-between rounded-xl border p-3 ${selectableCardStyles.container(
                              isSelected,
                            )}`}
                          >
                            <View className="flex-row items-center">
                              {isSelected
                                ? (
                                    <CheckSquare size={18} color="#FF6C00" />
                                  )
                                : (
                                    <Square size={18} color="#a1a1aa" />
                                  )}
                              <View className="ml-3">
                                <Text
                                  className={`text-xs font-bold ${selectableCardStyles.title(
                                    isSelected,
                                  )}`}
                                >
                                  {formatDateWithDay(t.date)}
                                </Text>
                                <Text
                                  className={`text-[11px] capitalize ${selectableCardStyles.subtitle(
                                    isSelected,
                                  )}`}
                                >
                                  {t.trip_type}
                                  {' '}
                                  Trip
                                </Text>
                              </View>
                            </View>

                            <View className="items-end">
                              <Text
                                className={`text-sm font-bold ${selectableCardStyles.amount(
                                  isSelected,
                                )} text-neutral-900 dark:text-white`}
                              >
                                {formatPaise(t.remaining_paise)}
                              </Text>
                              {t.allocated_paise > 0 && (
                                <Text
                                  className={`text-[10px] font-medium ${
                                    isSelected
                                      ? 'text-primary-800 dark:text-primary-200'
                                      : 'text-purple-600 dark:text-purple-400'
                                  }`}
                                >
                                  Paid:
                                  {' '}
                                  {formatPaise(t.allocated_paise)}
                                </Text>
                              )}
                            </View>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  )}
            </View>

            {/* Notes */}
            <View className="mb-6">
              <Text className="mb-1 text-xs font-medium text-neutral-500">Payment Notes (Optional)</Text>
              <TextInput
                value={notes}
                onChangeText={setNotes}
                accessibilityLabel="Payment notes"
                multiline
                placeholder="e.g. Paid via Google Pay / UPI Ref ID"
                placeholderTextColor="#a1a1aa"
                className="rounded-2xl border border-neutral-200 bg-white p-3.5 text-sm dark:border-neutral-800 dark:bg-neutral-900 dark:text-white"
              />
            </View>

          </ScreenScroll>

          {/* Submit Button */}
          <ScreenFooter>
            <TouchableOpacity
              onPress={handleConfirmPayment}
              disabled={!canRecord}
              accessibilityRole="button"
              accessibilityState={{ disabled: !canRecord }}
              className="flex-row items-center justify-center gap-2 rounded-2xl bg-emerald-700 p-4 shadow-md active:bg-emerald-800 disabled:opacity-60"
            >
              <CreditCard size={20} color="#ffffff" />
              <Text className="shrink text-center text-base font-bold text-white">
                {isSubmitting ? 'Recording…' : amountPaise ? `Record ${formatPaise(amountPaise)}` : 'Record payment'}
              </Text>
            </TouchableOpacity>
          </ScreenFooter>
        </>
      )}
    </Screen>
  );
}
