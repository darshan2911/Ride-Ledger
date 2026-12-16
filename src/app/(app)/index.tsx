import { useRouter } from 'expo-router';
import {
  AlertCircle,
  Car,
  ChevronRight,
  CreditCard,
  Plus,
  TrendingUp,
  Users,
} from 'lucide-react-native';
import * as React from 'react';
import {
  Image,
  RefreshControl,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';

import { CommuteBadge } from '@/components/ui/commute-badge';
import { Screen, ScreenHeader, ScreenScroll } from '@/components/ui/screen';
import { StatCard } from '@/components/ui/stat-card';
import { Text } from '@/components/ui/text';
import { formatDateWithDay, formatPaise, getTodayDateString, getYesterdayDateString } from '@/lib/currency';
import { useDashboard, useSettings } from '@/lib/hooks/use-rideledger';

export default function HomeDashboardScreen() {
  const router = useRouter();
  const { width, fontScale } = useWindowDimensions();
  const compactHeader = width / fontScale < 275;
  const { stats, refresh } = useDashboard();
  const { settings } = useSettings();
  const [refreshing, setRefreshing] = React.useState(false);

  const onRefresh = React.useCallback(() => {
    setRefreshing(true);
    refresh();
    setTimeout(() => setRefreshing(false), 300);
  }, [refresh]);

  const todayStr = getTodayDateString();
  const yesterdayStr = getYesterdayDateString();

  const todayDate = new Date();
  const todayIsoDay = todayDate.getDay() === 0 ? 7 : todayDate.getDay();
  const isTodayWorkingDay = settings.working_days.includes(todayIsoDay);

  return (
    <Screen underTabs>

      <ScreenHeader
        title="RideLedger"
        leading={!compactHeader && (
          <Image source={require('../../../assets/logo.png')} className="size-10 rounded-xl" resizeMode="cover" />
        )}
        trailing={(
          <TouchableOpacity
            onPress={() => router.push('/owners')}
            accessibilityRole="button"
            accessibilityLabel="Drivers"
            className="min-h-12 shrink-0 flex-row items-center justify-center rounded-xl bg-neutral-100 px-3 dark:bg-neutral-800"
          >
            <Users size={18} color="#ad4700" />
            {!compactHeader && <Text className="ml-2 shrink text-sm font-semibold text-neutral-800 dark:text-neutral-200">Drivers</Text>}
          </TouchableOpacity>
        )}
      />

      <ScreenScroll
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
      >
        <View className="mb-4 rounded-3xl border border-neutral-200 bg-white p-5 shadow-sm dark:border-neutral-800 dark:bg-neutral-900">
          <View className={`gap-2 ${compactHeader ? 'items-start' : 'flex-row items-center justify-between'}`}>
            <View className={`mr-2 flex-row items-center gap-2 ${compactHeader ? '' : 'flex-1'}`}>
              <View className="shrink-0 rounded-lg bg-primary-50 p-1.5 dark:bg-primary-950/60">
                <Car size={16} color="#FF6C00" />
              </View>
              <Text className="shrink text-sm font-semibold text-neutral-700 dark:text-neutral-300">
                Today’s commute
              </Text>
            </View>
            <CommuteBadge
              type={stats.today_status === 'not_logged' && !isTodayWorkingDay ? 'week_off' : stats.today_status}
              size="sm"
            />
          </View>
          <Text className="mt-2 text-lg font-bold text-neutral-900 dark:text-white">
            {formatDateWithDay(todayStr)}
          </Text>

          {stats.today_status === 'not_logged'
            ? (
                <View className="mt-4 border-t border-neutral-100 pt-3 dark:border-neutral-800">
                  <Text className="text-xs text-neutral-500">
                    {isTodayWorkingDay
                      ? 'Record your rides, own vehicle, or a day off.'
                      : 'Today is outside your usual commute schedule.'}
                  </Text>
                  <TouchableOpacity
                    onPress={() => router.push('/quick-log')}
                    className={`mt-3 flex-row items-center justify-center rounded-2xl py-3 active:opacity-90 ${
                      isTodayWorkingDay
                        ? 'bg-primary-600 active:bg-primary-700'
                        : 'border border-neutral-200 bg-neutral-100 dark:border-neutral-700 dark:bg-neutral-800'
                    }`}
                  >
                    <Plus size={18} color={isTodayWorkingDay ? '#ffffff' : '#FF6C00'} />
                    <Text
                      className={`ml-2 text-sm font-bold ${
                        isTodayWorkingDay ? 'text-white' : 'text-neutral-800 dark:text-neutral-200'
                      }`}
                    >
                      {isTodayWorkingDay ? 'Log Today’s commute' : 'Log a commute'}
                    </Text>
                  </TouchableOpacity>
                </View>
              )
            : (
                <View className={`mt-4 gap-2 border-t border-neutral-100 pt-3 dark:border-neutral-800 ${compactHeader ? 'items-start' : 'flex-row items-center justify-between'}`}>
                  <View>
                    <Text className="text-xs text-neutral-400">Expense Today</Text>
                    <Text className="text-lg font-extrabold text-neutral-900 dark:text-white">
                      {formatPaise(stats.today_expense_paise)}
                    </Text>
                  </View>

                  <TouchableOpacity
                    onPress={() => router.push(`/quick-log?date=${todayStr}`)}
                    accessibilityRole="button"
                    className="min-h-12 justify-center rounded-xl bg-neutral-100 px-3 py-2 dark:bg-neutral-800"
                  >
                    <Text className="text-xs font-bold text-primary-600 dark:text-primary-400">
                      Edit Entry
                    </Text>
                  </TouchableOpacity>
                </View>
              )}
        </View>

        {(stats.owners.length > 0 || stats.total_outstanding_paise > 0) && (
          <TouchableOpacity
            onPress={() => router.push('/payments/record')}
            accessibilityRole="button"
            className="mb-5 min-h-11 flex-row items-center justify-center rounded-xl border border-neutral-200 bg-white px-4 dark:border-neutral-700 dark:bg-neutral-900"
          >
            <CreditCard size={18} color="#059669" />
            <Text className="ml-2 shrink text-sm font-semibold text-neutral-800 dark:text-neutral-100">Record payment</Text>
          </TouchableOpacity>
        )}

        {/* Financial Overview Stat Grid */}
        <View className={`mb-4 gap-3 ${compactHeader ? 'flex-col' : 'flex-row'}`}>
          <View className="flex-1">
            <StatCard
              title="Due"
              value={formatPaise(stats.total_outstanding_paise)}
              subtitle="All drivers"
              variant={stats.total_outstanding_paise > 0 ? 'warning' : 'success'}
              icon={<CreditCard size={18} color={stats.total_outstanding_paise > 0 ? '#f59e0b' : '#10b981'} />}
            />
          </View>

          <View className="flex-1">
            <StatCard
              title="This month"
              value={formatPaise(stats.month_expense_paise)}
              subtitle={`${stats.month_carpool_days} carpool days`}
              variant="primary"
              icon={<TrendingUp size={18} color="#FF6C00" />}
            />
          </View>
        </View>

        {/* Missed Logging Alert Banner */}
        {stats.unlogged_past_days_count > 0 && (
          <View className="mb-4 rounded-2xl border border-amber-200 bg-amber-50 p-4 dark:border-amber-800/60 dark:bg-amber-950/30">
            <View className="flex-row items-start">
              <AlertCircle size={20} color="#d97706" className="mt-0.5" />
              <View className="mr-2 ml-3 flex-1">
                <Text className="text-sm font-bold text-amber-900 dark:text-amber-200">
                  {stats.unlogged_past_days_count}
                  {' '}
                  Missed Commute
                  {stats.unlogged_past_days_count > 1 ? 's' : ''}
                  {' '}
                  Detected
                </Text>
                <Text className="mt-0.5 text-xs text-amber-800/80 dark:text-amber-300/80">
                  You haven’t recorded your commute for recent working days.
                </Text>

                <View className="mt-3 flex-row flex-wrap gap-2.5">
                  <TouchableOpacity
                    onPress={() => router.push('/bulk-log')}
                    className="rounded-lg bg-amber-600 px-3 py-1.5 active:bg-amber-700"
                  >
                    <Text className="text-xs font-bold text-white">Review missed days</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    onPress={() => router.push('/(app)/calendar')}
                    className="rounded-lg border border-amber-300 bg-white px-3 py-1.5 dark:bg-neutral-900"
                  >
                    <Text className="text-xs font-bold text-amber-800 dark:text-amber-200">
                      Pick a date
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          </View>
        )}

        {/* Outstanding Carpool Owners Section */}
        <View className="mb-6">
          <View className="mb-3 flex-row items-center justify-between">
            <Text className="text-xs font-semibold tracking-wider text-neutral-500 uppercase">
              Driver balances
            </Text>
            {stats.owners.length > 0 && (
              <TouchableOpacity onPress={() => router.push('/owners')}>
                <Text className="text-xs font-bold text-primary-600">View All</Text>
              </TouchableOpacity>
            )}
          </View>

          <View className="gap-3">
            {stats.owners.length === 0 ? (
              <View className="items-center rounded-3xl border border-dashed border-neutral-300 bg-white p-6 dark:border-neutral-800 dark:bg-neutral-900">
                <View className="size-12 items-center justify-center rounded-2xl bg-primary-50 dark:bg-primary-950/60">
                  <Users size={24} color="#FF6C00" />
                </View>
                <Text className="mt-3 text-sm font-bold text-neutral-900 dark:text-white">
                  Add your first driver
                </Text>
                <Text className="mt-1 max-w-[260px] text-center text-xs text-neutral-400">
                  Add your carpool drivers to calculate fares, split trips, and track balances.
                </Text>
                <TouchableOpacity
                  onPress={() => router.push('/owners/edit')}
                  accessibilityRole="button"
                  className="mt-4 min-h-12 flex-row items-center rounded-xl bg-primary-600 px-4 py-2.5 shadow-sm active:bg-primary-700"
                >
                  <Plus size={16} color="#ffffff" />
                  <Text className="ml-1.5 text-xs font-bold text-white">Add a driver</Text>
                </TouchableOpacity>
              </View>
            ) : (
              stats.owners.map(owner => (
                <TouchableOpacity
                  key={owner.id}
                  onPress={() => router.push(`/owners/${owner.id}`)}
                  accessibilityRole="button"
                  className={`gap-2 ${compactHeader ? 'flex-col' : 'flex-row items-center justify-between'} rounded-2xl border border-neutral-200 bg-white p-4 shadow-sm dark:border-neutral-800 dark:bg-neutral-900`}
                >
                  <View className="mr-2 flex-1 flex-row items-center">
                    <View className="size-10 items-center justify-center rounded-xl bg-primary-100 dark:bg-primary-950/60">
                      <Text className="text-base font-bold text-primary-700 dark:text-primary-100">
                        {owner.name.charAt(0)}
                      </Text>
                    </View>
                    <View className="mr-2 ml-3 flex-1">
                      <Text className="text-sm font-bold text-neutral-900 dark:text-white">
                        {owner.name}
                      </Text>
                      <Text className="text-[11px] text-neutral-400">
                        {owner.unpaid_trips_count > 0
                          ? `${owner.unpaid_trips_count} unpaid trip${owner.unpaid_trips_count > 1 ? 's' : ''}`
                          : 'No pending trips'}
                      </Text>
                    </View>
                  </View>

                  <View className={compactHeader ? 'items-start' : 'max-w-[42%] items-end'}>
                    <Text
                      className={`text-base font-black ${
                        owner.outstanding_balance_paise > 0
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-emerald-600 dark:text-emerald-400'
                      }`}
                    >
                      {formatPaise(owner.outstanding_balance_paise)}
                    </Text>
                    <Text className={`text-xs text-neutral-600 dark:text-neutral-400 ${compactHeader ? '' : 'text-right'}`}>
                      {owner.last_payment_date ? `Paid ${formatDateWithDay(owner.last_payment_date)}` : 'No payments yet'}
                    </Text>
                  </View>

                  {!compactHeader && <ChevronRight size={16} color="#a1a1aa" className="shrink-0" />}
                </TouchableOpacity>
              ))
            )}
          </View>
        </View>

        {/* Recent Commute Activity */}
        <View className="mb-6">
          <View className="mb-3 flex-row items-center justify-between">
            <Text className="text-xs font-semibold tracking-wider text-neutral-500 uppercase">
              Recent Commutes
            </Text>
            <TouchableOpacity onPress={() => router.push('/(app)/history')}>
              <Text className="text-xs font-bold text-primary-600">Full History</Text>
            </TouchableOpacity>
          </View>

          <View className="gap-2.5">
            {stats.recent_commutes.length === 0
              ? (
                  <View className="items-center rounded-2xl border border-dashed border-neutral-200 py-6 dark:border-neutral-800">
                    <Text className="text-xs text-neutral-400">No commute entries recorded yet.</Text>
                  </View>
                )
              : (
                  stats.recent_commutes.map((commute) => {
                    return (
                      <TouchableOpacity
                        key={commute.id}
                        onPress={() => router.push(`/quick-log?date=${commute.date}`)}
                        accessibilityRole="button"
                        className="gap-2 rounded-2xl border border-neutral-200 bg-white p-4 active:bg-neutral-50 dark:border-neutral-800 dark:bg-neutral-900 dark:active:bg-neutral-800"
                      >
                        <View className={`gap-2 ${compactHeader ? 'flex-col' : 'flex-row items-start justify-between'}`}>
                          <Text className="mr-2 shrink text-sm font-bold text-neutral-900 dark:text-white">
                            {formatDateWithDay(commute.date)}
                          </Text>
                          <Text className="shrink-0 text-sm font-bold text-neutral-900 tabular-nums dark:text-white">
                            {formatPaise(commute.total_fare_paise)}
                          </Text>
                        </View>
                        <View className="flex-row flex-wrap items-center gap-2">
                          {commute.date === todayStr && <Text className="text-xs font-semibold text-primary-700 dark:text-primary-300">Today</Text>}
                          {commute.date === yesterdayStr && <Text className="text-xs font-semibold text-neutral-600 dark:text-neutral-400">Yesterday</Text>}
                          <CommuteBadge type={commute.commute_type} size="sm" />
                          {commute.commute_type === 'carpool' && <CommuteBadge type={commute.payment_status} size="sm" />}
                        </View>
                        {commute.trips.map(trip => (
                          <View key={trip.id} className="flex-row flex-wrap items-start justify-between gap-x-2 gap-y-0.5">
                            <Text className="mr-2 shrink text-xs text-neutral-600 dark:text-neutral-300">
                              {trip.trip_type === 'morning' ? 'Morning' : 'Evening'}
                              {' '}
                              ·
                              {trip.owner_name ?? 'Unassigned'}
                            </Text>
                            <Text className="shrink-0 text-xs text-neutral-700 tabular-nums dark:text-neutral-300">
                              {formatPaise(trip.fare_paise)}
                            </Text>
                          </View>
                        ))}
                      </TouchableOpacity>
                    );
                  })
                )}
          </View>
        </View>

      </ScreenScroll>
    </Screen>
  );
}
