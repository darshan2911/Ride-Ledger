<p align="center">
  <img src="./assets/icon.png" width="128" height="128" alt="RideLedger Logo" style="border-radius: 28px;" />
</p>

<h1 align="center">RideLedger</h1>

<p align="center">
  <strong>Intelligent Personal Carpool & Commute Expense Tracker</strong><br />
  <em>Eliminate manual notes tracking, automatically balance carpool accounts, and settle rides effortlessly.</em>
</p>

<p align="center">
  <a href="#core-features">Features</a> •
  <a href="#architecture--tech-stack">Tech Stack</a> •
  <a href="#getting-started">Getting Started</a> •
  <a href="#overlay--reminder-setup">Overlay Setup</a> •
  <a href="#project-structure">Project Structure</a> •
  <a href="#data-integrity--financial-engine">Financial Engine</a>
</p>

---

## 🎯 The Problem RideLedger Solves

If you carpool to work and pay drivers on a weekly or bi-weekly cycle, tracking rides in notes apps is frustrating and error-prone:
- Your commute changes daily (both ways, morning only, evening only, taking your own bike, or work-from-home/leave).
- Different drivers drive on different days or different shifts (e.g., Raj in the morning for ₹60, Amit in the evening for ₹70).
- When settlement day comes every 7–15 days, you have to manually calculate past dates and owe balances.

RideLedger tracks each driver’s balance, supports partial payments, and reminds you to log commutes according to your work schedule.

---

## ✨ Core Features

### 1. 🚀 Native Android Display Over Other Apps (Overlay Pop-up)
- **Automatic Pop-up**: Pops up the Quick Log interface directly over any screen or background app when your daily reminder fires.
- **Android reminders**: Exact alarms are used when Android grants the permission. Otherwise, reminders can arrive later than the selected time.
- **Reboot Persistence**: Automatically re-arms exact daily alarms across device reboots via `RECEIVE_BOOT_COMPLETED`.
- **Notification fallback**: The commute notification opens Quick Log when tapped. The optional overlay requires permission to display over other apps.
- **In-App Testing**: Test your pop-up with a 5-second countdown button in Settings.

### 2. ⚡ 5-Second Daily Commute Logging
- **Multi-Option Logging**:
  - **Carpool**: Select morning, evening, or both trips with individual drivers and fares.
  - **Own Bike / Vehicle**: Recorded with ₹0 carpool charge.
  - **Leave / Off**: Recorded with ₹0 carpool charge.
- **Split Drivers per Day**: Assign Raj for Morning (₹60) and Amit for Evening (₹70)—RideLedger calculates separate balances automatically.
- **Editable Previous Records**: Edit past entries or log back-dated commutes without breaking audit trails.
- **Missed Commute Detector & Bulk Logger**: Identifies unlogged working days and lets you record up to 14 days in a single tap.

### 3. 🗓️ Smart Commute & Working Days Schedule
- **Customizable Working Schedule**: Choose between **Mon – Fri (5d)**, **Mon – Sat (6d)**, **All 7 Days**, or tap individual day pills (**Mon**, **Tue**, **Wed**, **Thu**, **Fri**, **Sat**, **Sun**) to match your unique work week.
- **Smart Week-Off Handling**: Background reminders and overlay pop-ups are automatically suppressed on scheduled week-offs.
- **No False Missed Days**: The Missed Commute detector completely ignores week-offs and rest days.
- **Rest Day UI**: Rest days are celebrated with an emerald `Week Off` badge on both Home and Calendar screens, while still allowing an optional `+ Log Commute Anyway` action.
- **Human-Friendly Date Display**: Every date across the entire app displays with its weekday name (e.g. `Wed, Nov 11, 2026`).

### 4. 👥 Carpool Driver & Ledger Management
- Dedicated profiles for each driver (**Raj**, **Amit**, **Suresh**, etc.) with default morning and evening fares.
- Real-time balance calculations: Total lifetime charges, total amount settled, pending unpaid trips, and last payment date.
- Safe archiving: Inactive drivers can be archived without deleting historical financial records.

### 5. 💳 Settlement & FIFO Payment Engine
- Settle outstanding balances with 1 tap using **UPI**, **Cash**, **Bank Transfer**, or **Other**.
- Full or partial payment support: Allocates to the oldest selected unpaid trips first. You can apply unused advance credit from the driver’s ledger.
- Pre-filled settlement amounts and direct links into payment logging.

### 6. 📅 Interactive Calendar & History
- Visual color-coded monthly calendar:
  - 🟣 **Purple**: Carpool Commute
  - 🔵 **Blue**: Own Bike / Vehicle
  - ⚪ **Grey**: Leave / Day Off
- Complete searchable transaction history with filters by date, commute type, and driver.

### 7. 📊 Analytics & Visual Breakdown
- Monthly spend trends, average daily commute cost, and carpool vs bike distribution.
- Driver-wise expense distribution.
- Complete monthly expense totals and carpool frequency counters.

### 8. 💾 Offline JSON & CSV Backup
- **JSON Backup**: Export and restore your complete SQLite database (commutes, trips, drivers, payments, settings).
- **CSV Export**: Export clean commute history for Excel, Google Sheets, or Apple Numbers.
- **Clean Slate Reset**: 1-click option to clear test records while preserving your driver profiles.

---

## 🛠️ Architecture & Tech Stack

- **Framework**: [React Native 0.81](https://reactnative.dev/) with [Expo SDK 54](https://expo.dev/)
- **Routing**: [Expo Router v6](https://docs.expo.dev/router/introduction/) (file-based navigation with typed routes)
- **Database**: Local-First Embedded SQLite via [`expo-sqlite`](https://docs.expo.dev/versions/latest/sdk/sqlite/)
- **Native Android Module**: Custom Kotlin Module (`RideLedgerOverlayModule.kt`) and Broadcast Receiver (`CommuteReminderReceiver.kt`)
- **Styling**: [Uniwind](https://www.nativewind.dev/) (Tailwind CSS v4) with native Flexbox `gap-*` spacing
- **Financial Precision**: All currency stored and computed in integer paise (`₹1 = 100 paise`), eliminating IEEE 754 floating-point rounding errors
- **UI Components**: Lucide Icons, bottom-sheet modals, flash messages, and edge-to-edge safe area handling

---

## 📱 Getting Started

### Prerequisites

- Node.js 22.13 or later
- [pnpm](https://pnpm.io/) (`corepack enable && corepack prepare pnpm@latest --activate`)
- Android Studio with Android SDK 36 (Android 16) and command-line tools
- Android device or emulator with developer options and USB debugging enabled

### Installation

1. **Clone the repository**:
   ```bash
   git clone https://github.com/darshan2911/Ride-Ledger.git
   cd Ride-Ledger
   ```

2. **Install dependencies**:
   ```bash
   pnpm install
   ```

3. **Start the Metro development server**:
   ```bash
   pnpm start
   ```

4. **Run on Android**:
   ```bash
   # Make sure your device/emulator is connected
   adb devices

   # Build and install debug APK
   pnpm expo run:android
   ```

### Standalone Release APK (Direct Install)

Build from the repository root. The checked-in Android project contains the native reminder bridge and receiver.

```bash
bash scripts/genrate-apk-and-install
adb install -r RideLedger-release.apk
```

The script builds `:app:assembleRelease` and copies the result from
`android/app/build/outputs/apk/release/app-release.apk` to the repository root.
It uses the existing local signing key so the APK can upgrade previous sideloaded
RideLedger installs with the same package and signature.

For distribution with your own signing identity, set `RIDELEDGER_KEYSTORE`,
`RIDELEDGER_KEYSTORE_PASSWORD`, `RIDELEDGER_KEY_ALIAS`, and
`RIDELEDGER_KEY_PASSWORD` in the build environment. An installed APK can only be
updated in place by an APK signed with the same key.

The optional EAS workflows use `RIDELEDGER_EXPO_OWNER` and
`RIDELEDGER_EAS_PROJECT_ID` from repository variables and `EXPO_TOKEN` from
repository secrets. The local APK build works offline when dependencies are cached.

---

## ⚙️ Overlay & Reminder Setup

To enable RideLedger to pop up over other apps when the reminder triggers:

1. Open **RideLedger** and navigate to the **Settings** tab.
2. In the **Display Over Other Apps** card, tap **Grant "Display Over Other Apps" Permission**.
3. Toggle the permission switch to **Allowed** in Android settings.
4. Return to RideLedger and grant **Allow exact alarms** if prompted.
5. Tap **Test Overlay Pop-up (5s Delay)** and switch to the home screen or another app.

---

## 📂 Project Structure

```
RideLedger/
├── assets/                          # App icon, adaptive icon, splash screen, logo
├── android/                         # Native Android project
│   └── app/src/main/java/com/rideledger/development/
│       ├── MainActivity.kt          # Handles deep links & wake locks
│       ├── MainApplication.kt      # Registers custom native packages
│       ├── RideLedgerOverlayModule.kt  # Native bridge for overlay & alarms
│       ├── CommuteReminderReceiver.kt  # AlarmManager broadcast receiver
│       └── RideLedgerPackage.kt     # React Native package declaration
├── src/
│   ├── app/
│   │   ├── (app)/                   # Bottom tab navigator
│   │   │   ├── index.tsx            # Home Dashboard
│   │   │   ├── history.tsx          # Commute History & Filters
│   │   │   ├── calendar.tsx         # Interactive Monthly Commute Calendar
│   │   │   ├── analytics.tsx        # Spend Analytics & Driver Breakdown
│   │   │   └── settings.tsx         # Reminders, Overlay, Backup & Theme
│   │   ├── quick-log.tsx            # Standalone / Overlay Quick Log modal
│   │   ├── bulk-log.tsx             # Multi-day missed commute logger
│   │   ├── owners/                  # Driver management & individual ledgers
│   │   └── payments/                # Payment recording & FIFO allocations
│   ├── db/
│   │   ├── database.ts              # SQLite connection & schema initialization
│   │   ├── schema.ts                # Table definitions & indexes
│   │   ├── types.ts                 # Type definitions
│   │   └── repositories/            # Modular repos (commutes, owners, payments, etc.)
│   ├── lib/
│   │   ├── currency.ts              # Integer paise math & formatting
│   │   ├── notifications.ts         # Expo notifications scheduling
│   │   ├── overlay.ts               # Type-safe wrapper for native overlay module
│   │   └── hooks/                   # React query / hooks for store & state
└── __tests__/                       # Jest unit & financial integrity tests
```

---

## 💰 Data Integrity & Financial Engine

- **Integer Paise Representation**: All fares, totals, and balances are stored as integer paise in the SQLite database (e.g., ₹60 is stored as `6000`).
- **FIFO Settlement**: Payments are allocated to the oldest unpaid trips first. A trip's status progresses deterministically from `unpaid` → `partially_paid` → `paid`.
- **Audit Trails**: Changes to driver fares, payments, and trip edits record audit logs for reconciliation.

---

## 🧪 Testing & Verification

Run tests, type checks, and linting with:

```bash
# Run Jest financial & component tests
pnpm test
pnpm test:ledger

# Run TypeScript type check
pnpm type-check

# Run ESLint
pnpm lint
```

---

## 📄 License

This application is built for personal commute and expense tracking. Released under the [MIT License](LICENSE).
