import { useLocalSearchParams, useRouter } from 'expo-router';
import { Check, Moon, Phone, Sun, User, X } from 'lucide-react-native';
import * as React from 'react';
import { useState } from 'react';
import {
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { showMessage } from 'react-native-flash-message';

import { IconAction, Screen, ScreenFooter, ScreenHeader, ScreenScroll } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { OwnersRepo } from '@/db';
import { paiseToRupees, parseRupeesToPaise } from '@/lib/currency';
import { useOwner, useSettings } from '@/lib/hooks/use-rideledger';
import { useRideLedgerStore } from '@/lib/rideledger-store';

export default function EditOwnerScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { owner } = useOwner(id ?? '');
  return <OwnerForm key={id ?? 'new'} owner={owner} missing={Boolean(id && !owner)} />;
}

function OwnerForm({ owner, missing }: { owner: ReturnType<typeof useOwner>['owner']; missing: boolean }) {
  const router = useRouter();
  const isEditing = owner !== null;
  const { settings, update: updateSettings } = useSettings();
  const triggerRefresh = useRideLedgerStore(s => s.triggerRefresh);
  const [name, setName] = useState(owner?.name ?? '');
  const [phone, setPhone] = useState(owner?.phone ?? '');
  const [morningFareStr, setMorningFareStr] = useState(() => String(paiseToRupees(owner?.default_morning_fare_paise ?? 6000)));
  const [eveningFareStr, setEveningFareStr] = useState(() => String(paiseToRupees(owner?.default_evening_fare_paise ?? 6000)));
  const [notes, setNotes] = useState(owner?.notes ?? '');
  const [isDefault, setIsDefault] = useState(Boolean(owner && settings.default_owner_id === owner.id));
  const [isSubmitting, setIsSubmitting] = useState(false);

  const close = () => {
    if (router.canGoBack())
      router.back();
    else
      router.replace('/owners');
  };

  if (missing) {
    return (
      <Screen>
        <ScreenHeader title="Driver unavailable" />
        <ScreenScroll contentContainerStyle={{ flexGrow: 1, alignItems: 'center', justifyContent: 'center' }}>
          <Text className="text-center text-sm text-neutral-700 dark:text-neutral-300">Open the driver list to choose an account.</Text>
          <TouchableOpacity onPress={close} accessibilityRole="button" className="mt-4 min-h-12 justify-center rounded-xl bg-primary-600 px-4">
            <Text className="text-center font-semibold text-white">View drivers</Text>
          </TouchableOpacity>
        </ScreenScroll>
      </Screen>
    );
  }

  const handleSave = () => {
    const trimmedName = name.trim();
    if (!trimmedName) {
      showMessage({
        message: 'Name Required',
        description: 'Please enter the carpool owner’s name.',
        type: 'warning',
      });
      return;
    }

    // Edge Case EC-C2: Prevent duplicate owner names
    const allOwners = OwnersRepo.getAllOwners(true);
    const hasDuplicate = allOwners.some(
      o => o.name.toLowerCase() === trimmedName.toLowerCase() && o.id !== owner?.id,
    );
    if (hasDuplicate) {
      showMessage({
        message: 'Duplicate Driver Name',
        description: `A driver named "${trimmedName}" already exists. Please choose a distinct name.`,
        type: 'warning',
      });
      return;
    }

    setIsSubmitting(true);
    try {
      const morningFarePaise = parseRupeesToPaise(morningFareStr);
      const eveningFarePaise = parseRupeesToPaise(eveningFareStr);

      if (morningFarePaise === null || eveningFarePaise === null) {
        showMessage({
          message: 'Invalid Fare',
          description: 'Enter a valid fare with up to two decimal places.',
          type: 'warning',
        });
        setIsSubmitting(false);
        return;
      }

      let savedOwnerId = owner?.id;

      if (owner) {
        OwnersRepo.updateOwner(owner.id, {
          name: trimmedName,
          phone: phone.trim() || null,
          default_morning_fare_paise: morningFarePaise,
          default_evening_fare_paise: eveningFarePaise,
          notes: notes.trim() || null,
        });
      }
      else {
        const created = OwnersRepo.createOwner({
          name: trimmedName,
          phone: phone.trim() || null,
          default_morning_fare_paise: morningFarePaise,
          default_evening_fare_paise: eveningFarePaise,
          notes: notes.trim() || null,
        });
        savedOwnerId = created.id;
      }

      if (isDefault && savedOwnerId) {
        updateSettings({ default_owner_id: savedOwnerId });
      }
      else if (!isDefault && settings.default_owner_id === savedOwnerId) {
        updateSettings({ default_owner_id: null });
      }

      triggerRefresh();
      showMessage({
        message: isEditing ? 'Owner Updated' : 'Owner Added',
        description: `${name} has been saved successfully.`,
        type: 'success',
      });
      close();
    }
    catch (error) {
      showMessage({
        message: 'Failed to save owner',
        description: error instanceof Error ? error.message : 'Error occurred',
        type: 'danger',
      });
    }
    finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Screen form pinnedFooter>

      <ScreenHeader
        title={isEditing ? 'Edit driver' : 'Add driver'}
        trailing={<IconAction label="Close driver form" icon={<X size={20} color="#737373" />} onPress={close} />}
      />

      <ScreenScroll>
        {/* Name Input */}
        <View className="mb-4">
          <Text className="mb-1.5 text-xs font-semibold tracking-wider text-neutral-500 uppercase">
            Driver name
          </Text>
          <View className="flex-row items-center rounded-2xl border border-neutral-200 bg-white px-4 py-3 dark:border-neutral-800 dark:bg-neutral-900">
            <User size={18} color="#71717a" />
            <TextInput
              value={name}
              onChangeText={setName}
              accessibilityLabel="Driver name"
              placeholder="e.g. Raj or Amit"
              placeholderTextColor="#a1a1aa"
              className="ml-3 flex-1 text-base font-medium text-neutral-900 dark:text-white"
            />
          </View>
        </View>

        {/* Phone Input */}
        <View className="mb-4">
          <Text className="mb-1.5 text-xs font-semibold tracking-wider text-neutral-500 uppercase">
            Phone Number (Optional)
          </Text>
          <View className="flex-row items-center rounded-2xl border border-neutral-200 bg-white px-4 py-3 dark:border-neutral-800 dark:bg-neutral-900">
            <Phone size={18} color="#71717a" />
            <TextInput
              value={phone}
              onChangeText={setPhone}
              accessibilityLabel="Driver phone number"
              keyboardType="phone-pad"
              placeholder="Optional"
              placeholderTextColor="#a1a1aa"
              className="ml-3 flex-1 text-base text-neutral-900 dark:text-white"
            />
          </View>
        </View>

        {/* Default Fares */}
        <View className="mb-4 gap-4 rounded-2xl border border-neutral-200 bg-white p-4 dark:border-neutral-800 dark:bg-neutral-900">
          <Text className="text-xs font-semibold tracking-wider text-neutral-500 uppercase">
            Standard Default Fares
          </Text>

          <View className="flex-row flex-wrap items-center justify-between gap-2">
            <View className="flex-row items-center">
              <Sun size={18} color="#d97706" />
              <Text className="ml-2.5 text-sm font-medium text-neutral-800 dark:text-neutral-200">
                Morning Fare (₹)
              </Text>
            </View>
            <TextInput
              value={morningFareStr}
              onChangeText={setMorningFareStr}
              accessibilityLabel="Default morning fare in rupees"
              keyboardType="decimal-pad"
              className="w-24 rounded-xl border border-neutral-200 bg-neutral-50 px-3 py-2 text-right font-bold text-neutral-900 dark:border-neutral-700 dark:bg-neutral-800 dark:text-white"
            />
          </View>

          <View className="flex-row flex-wrap items-center justify-between gap-2 border-t border-neutral-100 pt-3 dark:border-neutral-800">
            <View className="flex-row items-center">
              <Moon size={18} color="#6366F1" />
              <Text className="ml-2.5 text-sm font-medium text-neutral-800 dark:text-neutral-200">
                Evening Fare (₹)
              </Text>
            </View>
            <TextInput
              value={eveningFareStr}
              onChangeText={setEveningFareStr}
              accessibilityLabel="Default evening fare in rupees"
              keyboardType="decimal-pad"
              className="w-24 rounded-xl border border-neutral-200 bg-neutral-50 px-3 py-2 text-right font-bold text-neutral-900 dark:border-neutral-700 dark:bg-neutral-800 dark:text-white"
            />
          </View>
        </View>

        {/* Set as Default Owner Toggle */}
        <TouchableOpacity
          onPress={() => setIsDefault(prev => !prev)}
          className={`mb-4 flex-row items-center justify-between rounded-2xl border p-4 ${
            isDefault
              ? 'border-primary-600 bg-primary-50 dark:border-primary-500 dark:bg-primary-950/60'
              : 'border-neutral-200 bg-white dark:border-neutral-800 dark:bg-neutral-900'
          }`}
        >
          <View className="mr-3 flex-1">
            <Text
              className={`text-sm font-bold ${
                isDefault
                  ? 'text-primary-950 dark:text-primary-100'
                  : 'text-neutral-900 dark:text-white'
              }`}
            >
              Primary / Default Carpool Driver
            </Text>
            <Text
              className={`mt-0.5 text-xs ${
                isDefault
                  ? 'font-medium text-primary-800 dark:text-primary-200/90'
                  : 'text-neutral-500 dark:text-neutral-400'
              }`}
            >
              Auto-selected when opening quick commute logger
            </Text>
          </View>
          <View
            className={`size-6 shrink-0 items-center justify-center rounded-md border ${
              isDefault
                ? 'border-primary-600 bg-primary-600 dark:border-primary-500 dark:bg-primary-500'
                : 'border-neutral-300 bg-transparent dark:border-neutral-700'
            }`}
          >
            {isDefault && <Check size={14} color="#ffffff" />}
          </View>
        </TouchableOpacity>

        {/* Notes */}
        <View className="mb-6">
          <Text className="mb-1.5 text-xs font-semibold tracking-wider text-neutral-500 uppercase">
            Notes / Route Details
          </Text>
          <TextInput
            value={notes}
            onChangeText={setNotes}
            accessibilityLabel="Driver notes"
            multiline
            numberOfLines={3}
            placeholder="e.g. Meets at Sector 18 metro, Hyundai Creta"
            placeholderTextColor="#a1a1aa"
            className="rounded-2xl border border-neutral-200 bg-white p-3.5 text-sm text-neutral-900 dark:border-neutral-800 dark:bg-neutral-900 dark:text-white"
          />
        </View>
      </ScreenScroll>

      {/* Save Button */}
      <ScreenFooter>
        <TouchableOpacity
          onPress={handleSave}
          disabled={isSubmitting}
          accessibilityRole="button"
          accessibilityState={{ disabled: isSubmitting }}
          className="flex-row items-center justify-center rounded-2xl bg-primary-600 py-4 shadow-md active:bg-primary-700"
        >
          <Check size={20} color="#ffffff" />
          <Text className="ml-2 shrink text-center text-base font-bold text-white">
            {isSubmitting ? 'Saving…' : 'Save driver'}
          </Text>
        </TouchableOpacity>
      </ScreenFooter>
    </Screen>
  );
}
