const assert = require('node:assert/strict');
const { DatabaseSync } = require('node:sqlite');
const Module = require('node:module');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
// Exercise the production repositories against SQLite without loading the native Expo runtime.
const sqlite = new DatabaseSync(':memory:');
const adapter = {
  execSync: sql => sqlite.exec(sql),
  getAllSync: (sql, params = []) => sqlite.prepare(sql).all(...params),
  getFirstSync: (sql, params = []) => sqlite.prepare(sql).get(...params) ?? null,
  runSync: (sql, params = []) => sqlite.prepare(sql).run(...params),
  withTransactionSync(callback) {
    sqlite.exec('BEGIN');
    try {
      callback();
      sqlite.exec('COMMIT');
    } catch (error) {
      sqlite.exec('ROLLBACK');
      throw error;
    }
  },
};
if (process.argv.includes('--legacy')) {
  const { SCHEMA_STATEMENTS } = require(path.join(root, 'src/db/schema.ts'));
  sqlite.exec(SCHEMA_STATEMENTS.find(sql => sql.includes('CREATE TABLE IF NOT EXISTS carpool_owners')));
  const legacy = SCHEMA_STATEMENTS.find(sql => sql.includes('CREATE TABLE IF NOT EXISTS app_settings'));
  sqlite.exec(legacy.replace(/,\s*tracking_start_date TEXT/, ''));
}
const load = Module._load;
Module._load = function(request, ...args) {
  if (request === 'expo-sqlite') return { openDatabaseSync: () => adapter };
  if (request === 'react-native') return { NativeModules: {}, Platform: { OS: 'node' } };
  return load.call(this, request, ...args);
};
const { CommutesRepo, OwnersRepo, PaymentsRepo, BackupRepo, SettingsRepo, AnalyticsRepo, resetToFactoryCleanSlate } = require(path.join(root, 'src/db/index.ts'));
const { getTodayDateString } = require(path.join(root, 'src/lib/currency.ts'));
const owner = OwnersRepo.createOwner({ name: 'SQLite test driver', default_morning_fare_paise: 4000, default_evening_fare_paise: 3901 });
assert.ok(SettingsRepo.getSettings().tracking_start_date);
assert.equal(CommutesRepo.getCommuteHistory().length, 0);
const firstCommute = {
  date: '2024-01-01',
  commute_type: 'carpool',
  trips: [
    { trip_type: 'morning', owner_id: owner.id, fare_paise: 4000 },
    { trip_type: 'evening', owner_id: owner.id, fare_paise: 3901 },
  ],
};
const commute = CommutesRepo.logCommute(firstCommute);
const payment = PaymentsRepo.recordPayment({ owner_id: owner.id, amount_paise: 4001, payment_method: 'cash', payment_date: getTodayDateString() });
const paidTrip = PaymentsRepo.getPaymentById(payment.id).allocated_trips;
assert.deepEqual(paidTrip.map(t => t.allocated_amount_paise), [4000, 1]);
const edit = CommutesRepo.logCommute({ ...firstCommute, notes: '=commute, "morning"' });
assert.deepEqual(edit.trips.map(t => t.id), commute.trips.map(t => t.id));
assert.equal(edit.total_allocated_paise, 4001);
assert.ok(BackupRepo.exportCommuteHistoryToCsv().includes(`"'=commute, ""morning"""`));
assert.throws(() => CommutesRepo.logCommute({ ...firstCommute, commute_type: 'leave' }), /recorded payment/);
assert.throws(() => CommutesRepo.deleteCommute(commute.id), /recorded payment/);
assert.throws(() => CommutesRepo.bulkLogPastDates(['2024-01-02', getTodayDateString()], 'leave'), /past date/);
assert.equal(CommutesRepo.getCommuteByDate('2024-01-02'), null);
assert.equal(CommutesRepo.bulkLogPastDates(['2024-01-01', '2024-01-02', '2024-01-02'], 'leave'), 1);
assert.equal(CommutesRepo.getCommuteHistory({ paymentStatus: 'pending' }).length, 1);
assert.equal(CommutesRepo.getCommuteHistory({ search: '2024-01', limit: 1 })[0].date, '2024-01-02');
assert.throws(() => PaymentsRepo.recordPayment({ owner_id: owner.id, amount_paise: 1, payment_method: 'cash', payment_date: '2026-02-31' }), /valid payment date/);
const advance = PaymentsRepo.recordPayment({
  owner_id: owner.id,
  amount_paise: 1000,
  payment_method: 'cash',
  payment_date: getTodayDateString(),
  trip_ids: [],
});
assert.equal(advance.allocated_paise, 0);
assert.equal(PaymentsRepo.applyAvailableCredit(owner.id), 1000);
assert.equal(PaymentsRepo.applyAvailableCredit(owner.id), 0);
OwnersRepo.archiveOwner(owner.id);
assert.equal(AnalyticsRepo.getDashboardStats().total_outstanding_paise, 2900);
SettingsRepo.updateSettings({ default_owner_id: owner.id, tracking_start_date: '2024-03-01' });
const backup = JSON.parse(JSON.stringify(BackupRepo.exportDatabaseToJson()));
assert.equal(BackupRepo.importDatabaseFromJson({ carpool_owners: [] }).success, false);
const corrupted = structuredClone(backup);
corrupted.payment_allocations[0].allocated_amount_paise = 99999;
assert.equal(BackupRepo.importDatabaseFromJson(corrupted).success, false);
assert.equal(CommutesRepo.getCommuteByDate(firstCommute.date).total_allocated_paise, 5001);
assert.equal(BackupRepo.importDatabaseFromJson(backup).success, true);
assert.equal(SettingsRepo.getSettings().tracking_start_date, '2024-03-01');
assert.equal(SettingsRepo.getSettings().default_owner_id, owner.id);
assert.equal(sqlite.prepare('PRAGMA foreign_keys').get().foreign_keys, 1);
assert.equal(sqlite.prepare('PRAGMA foreign_key_check').all().length, 0);
assert.ok(BackupRepo.exportDatabaseToJson().audit_logs.length > backup.audit_logs.length);
const legacyBackup = structuredClone(backup);
delete legacyBackup.app_settings[0].tracking_start_date;
delete legacyBackup.audit_logs;
assert.equal(BackupRepo.importDatabaseFromJson(legacyBackup).success, true);
assert.ok(SettingsRepo.getSettings().tracking_start_date);
PaymentsRepo.deletePayment(payment.id);
assert.equal(CommutesRepo.getCommuteByDate(firstCommute.date).total_allocated_paise, 1000);
resetToFactoryCleanSlate();
assert.equal(AnalyticsRepo.getDashboardStats().total_outstanding_paise, 0);
assert.equal(SettingsRepo.getSettings().reminder_enabled, false);
console.log(process.argv.includes('--legacy') ? 'Legacy empty settings migration and ledger checks passed' : 'Fresh SQLite ledger and backup checks passed');
