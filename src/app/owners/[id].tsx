import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  Archive,
  ArrowLeft,
  CheckCircle2,
  CreditCard,
  Edit2,
  Moon,
  Phone,
  Sun,
} from 'lucide-react-native';
import * as React from 'react';
import { useState } from 'react';
import {
  Alert,
  TouchableOpacity,
  View,
} from 'react-native';
import { showMessage } from 'react-native-flash-message';
import { ChoiceChip } from '@/components/ui/choice-chip';
import { CommuteBadge } from '@/components/ui/commute-badge';

import { IconAction, Screen, ScreenHeader, ScreenScroll } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { OwnersRepo, PaymentsRepo } from '@/db';
import { formatDateWithDay, formatPaise } from '@/lib/currency';
import { useCompactContent } from '@/lib/hooks/use-compact-content';
import { useOwner, useOwnerPayments, useOwnerTrips } from '@/lib/hooks/use-rideledger';
import { useRideLedgerStore } from '@/lib/rideledger-store';

export default function OwnerDetailsScreen() {
  const router = useRouter();
  const compact = useCompactContent();
  const params = useLocalSearchParams<{ id: string }>();
  const { owner } = useOwner(params.id);
  const triggerRefresh = useRideLedgerStore(s => s.triggerRefresh);

  const [activeTab, setActiveTab] = useState<'unpaid' | 'all' | 'payments'>('unpaid');

  const unpaidTrips = useOwnerTrips(params.id, 'unpaid');
  const partiallyPaidTrips = useOwnerTrips(params.id, 'partially_paid');
  const allTrips = useOwnerTrips(params.id, 'all');
  const payments = useOwnerPayments(params.id);

  if (!owner) {
    return (
      <Screen>
        <ScreenHeader title="Driver unavailable" />
        <ScreenScroll contentContainerStyle={{ flexGrow: 1, alignItems: 'center', justifyContent: 'center' }}>
          <Text className="text-center text-sm text-neutral-700 dark:text-neutral-300">Open the driver list to choose an account.</Text>
          <TouchableOpacity onPress={() => router.replace('/owners')} accessibilityRole="button" className="mt-4 min-h-12 justify-center rounded-xl bg-primary-600 px-4">
            <Text className="text-center font-semibold text-white">View drivers</Text>
          </TouchableOpacity>
        </ScreenScroll>
      </Screen>
    );
  }

  const availableCredit = payments.reduce((sum, payment) => sum + payment.amount_paise - payment.allocated_paise, 0);

  const removePayment = (id: string, amount: number) => {
    Alert.alert(
      'Remove payment record?',
      `The ${formatPaise(amount)} entry will be removed and its trip balances will reopen. This only changes RideLedger.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Remove payment', style: 'destructive', onPress: () => {
          try {
            PaymentsRepo.deletePayment(id);
            triggerRefresh();
            showMessage({ message: 'Payment record removed', type: 'success' });
          }
          catch {
            Alert.alert('Could not remove payment', 'Please try again.');
          }
        } },
      ],
    );
  };

  const applyCredit = () => {
    try {
      const amount = PaymentsRepo.applyAvailableCredit(owner.id);
      triggerRefresh();
      showMessage({ message: `${formatPaise(amount)} in credit applied to oldest unpaid trips`, type: 'success' });
    }
    catch {
      Alert.alert('Could not apply credit', 'Please try again.');
    }
  };

  const handleToggleArchive = () => {
    Alert.alert(
      owner.is_active === 1 ? 'Archive Owner?' : 'Unarchive Owner?',
      owner.is_active === 1
        ? `Are you sure you want to archive ${owner.name}? Historical records and payments will remain safely intact.`
        : `Make ${owner.name} active again?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: owner.is_active === 1 ? 'Archive' : 'Unarchive',
          style: owner.is_active === 1 ? 'destructive' : 'default',
          onPress: () => {
            if (owner.is_active === 1) {
              OwnersRepo.archiveOwner(owner.id);
            }
            else {
              OwnersRepo.unarchiveOwner(owner.id);
            }
            triggerRefresh();
            showMessage({
              message: owner.is_active === 1 ? 'Owner Archived' : 'Owner Restored',
              type: 'info',
            });
          },
        },
      ],
    );
  };

  return (
    <Screen>

      <ScreenHeader
        title={owner.name}
        subtitle={owner.is_active ? 'Driver ledger' : 'Archived driver'}
        leading={<IconAction label="Go back" icon={<ArrowLeft size={20} color="#737373" />} onPress={() => router.canGoBack() ? router.back() : router.replace('/owners')} />}
        trailing={<IconAction label="Edit driver" icon={<Edit2 size={18} color="#737373" />} onPress={() => router.push(`/owners/edit?id=${owner.id}`)} />}
      />

      <ScreenScroll>
        <TouchableOpacity
          onPress={handleToggleArchive}
          accessibilityRole="button"
          className="mb-3 min-h-12 flex-row items-center gap-2 self-start rounded-xl bg-neutral-100 px-3 dark:bg-neutral-800"
        >
          <Archive size={18} color="#737373" />
          <Text className="shrink text-sm font-semibold text-neutral-700 dark:text-neutral-200">
            {owner.is_active ? 'Archive driver' : 'Restore driver'}
          </Text>
        </TouchableOpacity>
        {/* Outstanding Balance Banner */}
        <View className="rounded-2xl border border-neutral-200 bg-white p-4 shadow-sm dark:border-neutral-800 dark:bg-neutral-900">
          <View className={`gap-2 ${compact ? 'items-start' : 'flex-row items-center justify-between'}`}>
            <Text className="mr-2 shrink text-sm font-semibold text-neutral-700 dark:text-neutral-300">
              {owner.outstanding_balance_paise < 0 ? 'Credit balance' : 'Balance due'}
            </Text>
            {owner.unpaid_trips_count > 0
              ? (
                  <View className="rounded-full bg-amber-50 px-2.5 py-0.5 dark:bg-amber-950/40">
                    <Text className="text-xs font-bold text-amber-600 dark:text-amber-400">
                      {owner.unpaid_trips_count}
                      {' '}
                      unpaid trip
                      {owner.unpaid_trips_count > 1 ? 's' : ''}
                    </Text>
                  </View>
                )
              : (
                  <View className="rounded-full bg-emerald-50 px-2.5 py-0.5 dark:bg-emerald-950/40">
                    <Text className="text-xs font-bold text-emerald-600 dark:text-emerald-400">
                      All Settled
                    </Text>
                  </View>
                )}
          </View>

          <Text
            className={`mt-2 text-4xl font-black tracking-tight ${
              owner.outstanding_balance_paise > 0
                ? 'text-amber-600 dark:text-amber-400'
                : 'text-neutral-900 dark:text-white'
            }`}
          >
            {formatPaise(Math.abs(owner.outstanding_balance_paise))}
          </Text>

          <View className={`mt-4 gap-3 border-t border-neutral-100 pt-3 dark:border-neutral-800 ${compact ? 'flex-col' : 'flex-row'}`}>
            {[
              { label: 'Lifetime charges', value: formatPaise(owner.total_charges_paise) },
              { label: 'Total paid', value: formatPaise(owner.total_paid_paise) },
              { label: 'Last payment', value: owner.last_payment_date ? formatDateWithDay(owner.last_payment_date) : 'Never' },
            ].map(({ label, value }) => (
              <View key={label} className="flex-1 gap-1">
                <Text className="text-sm text-neutral-600 dark:text-neutral-400">{label}</Text>
                <Text className="text-sm font-semibold text-neutral-900 tabular-nums dark:text-neutral-100">{value}</Text>
              </View>
            ))}
          </View>

          {availableCredit > 0 && (
            <View className="mt-4 flex-row flex-wrap items-center justify-between gap-2 rounded-xl bg-neutral-100 px-3 py-2 dark:bg-neutral-800">
              <Text className="mr-2 flex-1 text-sm text-neutral-700 dark:text-neutral-200">
                {formatPaise(availableCredit)}
                {' '}
                available credit
              </Text>
              {owner.unpaid_trips_count > 0 && (
                <TouchableOpacity onPress={applyCredit} accessibilityRole="button" className="min-h-11 shrink-0 justify-center">
                  <Text className="text-sm font-semibold text-primary-600 dark:text-primary-300">Apply to trips</Text>
                </TouchableOpacity>
              )}
            </View>
          )}

          {/* Record Payment CTA Button */}
          {owner.outstanding_balance_paise > 0 && (
            <TouchableOpacity
              onPress={() => router.push(`/payments/record?ownerId=${owner.id}`)}
              accessibilityRole="button"
              className="mt-4 min-h-12 flex-row items-center justify-center rounded-xl bg-emerald-700 px-3 py-2 active:bg-emerald-800"
            >
              <CreditCard size={18} color="#ffffff" />
              <Text className="ml-2 shrink text-center text-sm font-bold text-white">
                Record Payment (
                {formatPaise(owner.outstanding_balance_paise)}
                )
              </Text>
            </TouchableOpacity>
          )}
        </View>

        {/* Info & Notes */}
        {(owner.phone || owner.notes) && (
          <View className="mt-4 rounded-2xl border border-neutral-200 bg-white p-4 dark:border-neutral-800 dark:bg-neutral-900">
            {owner.phone && (
              <View className="mb-1 flex-row items-center">
                <Phone size={14} color="#71717a" />
                <Text className="ml-2 text-xs font-medium text-neutral-700 dark:text-neutral-300">
                  {owner.phone}
                </Text>
              </View>
            )}
            {owner.notes && (
              <Text className="mt-1 text-xs text-neutral-500">{owner.notes}</Text>
            )}
          </View>
        )}

        <View className="mt-5 mb-3 flex-row flex-wrap gap-2" accessibilityRole="tablist">
          {([
            { id: 'unpaid', label: `Unpaid (${unpaidTrips.length + partiallyPaidTrips.length})` },
            { id: 'all', label: `All trips (${allTrips.length})` },
            { id: 'payments', label: `Payments (${payments.length})` },
          ] as const).map(({ id, label }) => (
            <ChoiceChip key={id} role="tab" label={label} selected={activeTab === id} onPress={() => setActiveTab(id)} />
          ))}
        </View>

        {/* Tab 1: Unpaid Trips */}
        {activeTab === 'unpaid' && (
          <View className="gap-2.5">
            {[...unpaidTrips, ...partiallyPaidTrips].length === 0
              ? (
                  <View className="items-center rounded-2xl border border-dashed border-neutral-200 p-6 py-8 dark:border-neutral-800">
                    <CheckCircle2 size={36} color="#10b981" />
                    <Text className="mt-2 font-bold text-neutral-800 dark:text-neutral-200">
                      Zero Outstanding Trips!
                    </Text>
                    <Text className="mt-1 text-xs text-neutral-500">
                      All commute trips with
                      {' '}
                      {owner.name}
                      {' '}
                      have been fully settled.
                    </Text>
                  </View>
                )
              : (
                  [...unpaidTrips, ...partiallyPaidTrips].map(t => (
                    <View
                      key={t.id}
                      className={`gap-2 rounded-2xl border border-neutral-200 bg-white p-3.5 dark:border-neutral-800 dark:bg-neutral-900 ${compact ? 'items-start' : 'flex-row items-center justify-between'}`}
                    >
                      <View className="mr-2 flex-1 flex-row items-center">
                        <View
                          className={`rounded-xl p-2 ${
                            t.trip_type === 'morning' ? 'bg-amber-50 dark:bg-amber-950/40' : 'bg-indigo-50 dark:bg-indigo-950/40'
                          }`}
                        >
                          {t.trip_type === 'morning'
                            ? (
                                <Sun size={16} color="#d97706" />
                              )
                            : (
                                <Moon size={16} color="#6366F1" />
                              )}
                        </View>
                        <View className="mr-2 ml-3 flex-1">
                          <Text className="text-xs font-bold text-neutral-900 dark:text-white">
                            {formatDateWithDay(t.date)}
                          </Text>
                          <Text className="text-[11px] text-neutral-500 capitalize">
                            {t.trip_type}
                            {' '}
                            Trip
                          </Text>
                        </View>
                      </View>

                      <View className="items-end">
                        <Text className="text-sm font-bold text-amber-600 dark:text-amber-400">
                          {formatPaise(t.remaining_paise)}
                        </Text>
                        <CommuteBadge type={t.payment_status} size="sm" />
                      </View>
                    </View>
                  ))
                )}
          </View>
        )}

        {/* Tab 2: All Trips */}
        {activeTab === 'all' && (
          <View className="gap-2.5">
            {allTrips.map(t => (
              <View
                key={t.id}
                className={`gap-2 rounded-2xl border border-neutral-200 bg-white p-3.5 dark:border-neutral-800 dark:bg-neutral-900 ${compact ? 'items-start' : 'flex-row items-center justify-between'}`}
              >
                <View className="mr-2 flex-1 flex-row items-center">
                  <View
                    className={`rounded-xl p-2 ${
                      t.trip_type === 'morning' ? 'bg-amber-50 dark:bg-amber-950/40' : 'bg-indigo-50 dark:bg-indigo-950/40'
                    }`}
                  >
                    {t.trip_type === 'morning'
                      ? (
                          <Sun size={16} color="#d97706" />
                        )
                      : (
                          <Moon size={16} color="#6366F1" />
                        )}
                  </View>
                  <View className="mr-2 ml-3 flex-1">
                    <Text className="text-xs font-bold text-neutral-900 dark:text-white">
                      {formatDateWithDay(t.date)}
                    </Text>
                    <Text className="text-[11px] text-neutral-500 capitalize">
                      {t.trip_type}
                      {' '}
                      Trip •
                      {formatPaise(t.fare_paise)}
                    </Text>
                  </View>
                </View>

                <CommuteBadge type={t.payment_status} size="sm" />
              </View>
            ))}
          </View>
        )}

        {/* Tab 3: Payments */}
        {activeTab === 'payments' && (
          <View className="gap-2.5">
            {payments.length === 0
              ? (
                  <View className="items-center py-8">
                    <Text className="text-sm text-neutral-500">No payment records yet.</Text>
                  </View>
                )
              : (
                  payments.map(p => (
                    <View
                      key={p.id}
                      className="rounded-2xl border border-neutral-200 bg-white p-4 dark:border-neutral-800 dark:bg-neutral-900"
                    >
                      <View className="flex-row flex-wrap items-center justify-between gap-2">
                        <View className="flex-row items-center">
                          <CreditCard size={16} color="#16a34a" />
                          <Text className="ml-2 text-sm font-bold text-neutral-900 dark:text-white">
                            {formatPaise(p.amount_paise)}
                          </Text>
                        </View>
                        <Text className="text-xs text-neutral-500">
                          {formatDateWithDay(p.payment_date)}
                        </Text>
                      </View>

                      <View className="mt-2 flex-row flex-wrap items-center justify-between gap-2 border-t border-neutral-100 pt-2 dark:border-neutral-800">
                        <Text className="text-[11px] text-neutral-500 uppercase">
                          Method:
                          {' '}
                          {p.payment_method.replace('_', ' ')}
                        </Text>
                        <Text className="text-[11px] text-purple-600">
                          {p.allocations_count}
                          {' '}
                          trip(s) credited
                        </Text>
                      </View>
                      <TouchableOpacity
                        onPress={() => removePayment(p.id, p.amount_paise)}
                        accessibilityRole="button"
                        className="mt-1 min-h-11 justify-center self-start"
                      >
                        <Text className="text-xs font-semibold text-red-700 dark:text-red-300">Remove payment record</Text>
                      </TouchableOpacity>
                    </View>
                  ))
                )}
          </View>
        )}

      </ScreenScroll>
    </Screen>
  );
}
