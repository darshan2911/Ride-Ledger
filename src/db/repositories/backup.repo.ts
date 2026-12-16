import { z } from 'zod';
import { getTodayDateString, isLedgerDate } from '@/lib/currency';
import { getDatabase, recordAuditLog } from '../database';
import { CommutesRepo } from './commutes.repo';

const id = z.string().min(1);
const date = z.string().refine(isLedgerDate);
const paise = z.number().int().nonnegative();
const flag = z.union([z.literal(0), z.literal(1)]);
const hour = z.number().int().min(0).max(23);
const minute = z.number().int().min(0).max(59);
const timestamps = { created_at: z.string(), updated_at: z.string() };
const notes = z.string().nullable();

const backupSchema = z.object({
  version: z.literal(1),
  exported_at: z.string(),
  app_settings: z.tuple([z.object({
    id: z.literal('default'),
    reminder_enabled: flag,
    reminder_hour: hour,
    reminder_minute: minute,
    secondary_reminder_enabled: flag.default(0),
    secondary_reminder_hour: hour.default(22),
    secondary_reminder_minute: minute.default(0),
    default_owner_id: id.nullable(),
    theme: z.enum(['system', 'light', 'dark']),
    currency: z.string(),
    currency_symbol: z.string(),
    working_days: z.string().regex(/^[1-7](?:,[1-7])*$/).default('1,2,3,4,5'),
    tracking_start_date: date.nullish(),
  })]),
  carpool_owners: z.array(z.object({
    id,
    name: z.string().trim().min(1),
    phone: notes,
    default_morning_fare_paise: paise,
    default_evening_fare_paise: paise,
    notes,
    is_active: flag,
    ...timestamps,
  })),
  commute_days: z.array(z.object({
    id,
    date,
    commute_type: z.enum(['carpool', 'own_vehicle', 'leave', 'other']),
    notes,
    ...timestamps,
  })),
  commute_trips: z.array(z.object({
    id,
    commute_day_id: id,
    owner_id: id.nullable(),
    trip_type: z.enum(['morning', 'evening']),
    fare_paise: paise,
    ...timestamps,
  })),
  payments: z.array(z.object({
    id,
    owner_id: id,
    amount_paise: paise.positive(),
    payment_date: date,
    payment_method: z.enum(['upi', 'cash', 'bank_transfer', 'other']),
    notes,
    ...timestamps,
  })),
  payment_allocations: z.array(z.object({
    id,
    payment_id: id,
    commute_trip_id: id,
    allocated_amount_paise: paise.positive(),
    created_at: z.string(),
  })),
  audit_logs: z.array(z.object({
    id,
    entity_type: z.string(),
    entity_id: id,
    action: z.enum(['create', 'update', 'delete', 'settle']),
    previous_data: notes,
    updated_data: notes,
    created_at: z.string(),
  })).default([]),
});

type BackupData = z.output<typeof backupSchema>;

function csvText(value: string): string {
  const escaped = value.replace(/"/g, '""');
  const prefix = /^[\t\r\n]|^\s*[=+@-]/.test(value) ? '\'' : '';
  return `"${prefix}${escaped}"`;
}

export const BackupRepo = {
  exportDatabaseToJson(): BackupData {
    const db = getDatabase();
    return {
      version: 1,
      exported_at: new Date().toISOString(),
      app_settings: [db.getFirstSync<BackupData['app_settings'][0]>('SELECT * FROM app_settings WHERE id = \'default\'')!],
      carpool_owners: db.getAllSync('SELECT * FROM carpool_owners'),
      commute_days: db.getAllSync('SELECT * FROM commute_days'),
      commute_trips: db.getAllSync('SELECT * FROM commute_trips'),
      payments: db.getAllSync('SELECT * FROM payments'),
      payment_allocations: db.getAllSync('SELECT * FROM payment_allocations'),
      audit_logs: db.getAllSync('SELECT * FROM audit_logs'),
    };
  },

  exportCommuteHistoryToCsv(): string {
    const commutes = CommutesRepo.getCommuteHistory();
    const headers = [
      'Date',
      'Commute Type',
      'Morning Owner',
      'Morning Fare (₹)',
      'Evening Owner',
      'Evening Fare (₹)',
      'Total Fare (₹)',
      'Payment Status',
      'Notes',
    ];

    const rows = commutes.map((c) => {
      const morning = c.trips.find(t => t.trip_type === 'morning');
      const evening = c.trips.find(t => t.trip_type === 'evening');

      return [
        `"${c.date}"`,
        `"${c.commute_type}"`,
        csvText(morning?.owner_name ?? ''),
        (morning ? morning.fare_paise / 100 : 0).toFixed(2),
        csvText(evening?.owner_name ?? ''),
        (evening ? evening.fare_paise / 100 : 0).toFixed(2),
        (c.total_fare_paise / 100).toFixed(2),
        `"${c.payment_status}"`,
        csvText(c.notes ?? ''),
      ].join(',');
    });

    return [headers.join(','), ...rows].join('\n');
  },

  importDatabaseFromJson(jsonData: unknown): { success: boolean; message: string } {
    const parsed = backupSchema.safeParse(jsonData);
    if (!parsed.success)
      return { success: false, message: 'Choose a complete, supported RideLedger backup.' };

    const { version: _version, exported_at: _exportedAt, ...data } = parsed.data;
    data.app_settings[0].tracking_start_date ??= getTodayDateString();
    const tables = [
      'carpool_owners',
      'app_settings',
      'commute_days',
      'commute_trips',
      'payments',
      'payment_allocations',
      'audit_logs',
    ] as const;
    const db = getDatabase();
    try {
      db.withTransactionSync(() => {
        for (const table of [...tables].reverse())
          db.runSync(`DELETE FROM ${table}`);

        for (const table of tables) {
          for (const row of data[table]) {
            const columns = Object.keys(row);
            const placeholders = columns.map(() => '?').join(', ');
            db.runSync(
              `INSERT INTO ${table} (${columns.join(', ')}) VALUES (${placeholders})`,
              Object.values(row),
            );
          }
        }

        const invalid = db.getFirstSync(`
          SELECT 1 FROM payment_allocations a
            JOIN payments p ON p.id = a.payment_id
            JOIN commute_trips t ON t.id = a.commute_trip_id
            WHERE p.owner_id IS NOT t.owner_id
          UNION ALL
          SELECT 1 FROM payment_allocations a JOIN payments p ON p.id = a.payment_id
            GROUP BY p.id HAVING SUM(a.allocated_amount_paise) > p.amount_paise
          UNION ALL
          SELECT 1 FROM payment_allocations a JOIN commute_trips t ON t.id = a.commute_trip_id
            GROUP BY t.id HAVING SUM(a.allocated_amount_paise) > t.fare_paise
          UNION ALL
          SELECT 1 FROM commute_trips t JOIN commute_days d ON d.id = t.commute_day_id
            GROUP BY t.commute_day_id, t.trip_type HAVING COUNT(*) > 1 OR d.commute_type != 'carpool'
          LIMIT 1
        `);
        if (invalid)
          throw new Error('Backup contains inconsistent trips or payment allocations.');

        recordAuditLog('system', 'backup', 'update', null, { restored_at: new Date().toISOString() });
      });

      return { success: true, message: 'Data restored successfully.' };
    }
    catch {
      return { success: false, message: 'The backup contains records RideLedger could not restore. Your current data is intact.' };
    }
  },
};
