import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Alert } from 'react-native';
import RecordPaymentScreen from '@/app/payments/record';
import QuickLogScreen from '@/app/quick-log';
import { CommutesRepo } from '@/db';
import { formatDateWithDay, getTodayDateString, getYesterdayDateString } from '@/lib/currency';

const mockDriver = {
  id: 'driver-id',
  name: 'Test driver',
  is_active: 1,
  default_morning_fare_paise: 4750,
  default_evening_fare_paise: 6250,
  outstanding_balance_paise: 8500,
};

jest.mock('lucide-react-native', () => Object.fromEntries(
  ['Bike', 'Calendar', 'Car', 'Check', 'CheckSquare', 'CreditCard', 'Home', 'Moon', 'Square', 'Sun', 'User', 'X']
    .map(name => [name, () => null]),
));

jest.mock('expo-router', () => ({
  useLocalSearchParams: () => ({}),
  useRouter: () => ({ canGoBack: () => true, back: jest.fn(), push: jest.fn(), replace: jest.fn() }),
}));

jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ dispatch: jest.fn() }),
  usePreventRemove: jest.fn(),
}));

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));

jest.mock('@/components/ui/focus-aware-status-bar', () => ({ FocusAwareStatusBar: () => null }));
jest.mock('react-native-flash-message', () => ({ showMessage: jest.fn() }));

jest.mock('@/lib/hooks/use-rideledger', () => ({
  useOwners: () => ({ owners: [mockDriver] }),
  useSettings: () => ({ settings: { default_owner_id: mockDriver.id } }),
  useOwner: () => ({ owner: mockDriver }),
  useOwnerTrips: () => [
    { id: 'one', date: '2024-01-01', trip_type: 'morning', remaining_paise: 4750 },
    { id: 'two', date: '2024-01-01', trip_type: 'evening', remaining_paise: 6250 },
  ],
}));

jest.mock('@/db', () => ({
  CommutesRepo: { getCommuteByDate: jest.fn(() => null), logCommute: jest.fn() },
  PaymentsRepo: { recordPayment: jest.fn() },
}));

afterEach(() => jest.restoreAllMocks());

test('Quick Log keeps the draft until the user confirms switching dates', () => {
  const confirm = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  render(<QuickLogScreen />);
  expect(screen.getByText('₹110')).toBeOnTheScreen();

  fireEvent.changeText(screen.getByLabelText('Morning fare in rupees'), '53.25');
  expect(screen.getByText('₹115.75')).toBeOnTheScreen();
  fireEvent.press(screen.getByRole('button', { name: 'Yesterday' }));

  expect(screen.getByText(formatDateWithDay(getTodayDateString()))).toBeOnTheScreen();
  expect(screen.getByDisplayValue('53.25')).toBeOnTheScreen();
  const discard = confirm.mock.calls[0][2]?.find(button => button.text === 'Discard changes');
  act(() => discard?.onPress?.());
  expect(screen.getByText(formatDateWithDay(getYesterdayDateString()))).toBeOnTheScreen();
  expect(CommutesRepo.logCommute).not.toHaveBeenCalled();
});

test('payments account for existing credit and preserve a manually entered amount when selection changes', () => {
  render(<RecordPaymentScreen />);
  const amount = screen.getByLabelText('Payment amount in rupees');
  expect(amount).toHaveDisplayValue('85');
  fireEvent.changeText(amount, '50.25');
  fireEvent.press(screen.getByRole('button', { name: 'Clear selection' }));
  expect(screen.getByLabelText('Payment amount in rupees')).toHaveDisplayValue('50.25');
  expect(screen.getByText('₹50.25 kept as advance credit')).toBeOnTheScreen();
  fireEvent.press(screen.getByRole('button', { name: 'Use suggested amount' }));
  expect(screen.getByRole('button', { name: 'Record payment' })).toBeDisabled();
});
