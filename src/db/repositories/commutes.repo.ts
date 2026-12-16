import type {
  CommuteDay,
  CommuteDayWithTrips,
  CommuteTripDetail,
  CommuteType,
  PaymentStatus,
  TripType,
} from '../types';
import { getTodayDateString, isLedgerDate } from '@/lib/currency';
import { OverlayManager } from '@/lib/overlay';
import { getDatabase, recordAuditLog } from '../database';

export type LogCommuteInput = {
  date: string; // YYYY-MM-DD
  commute_type: CommuteType;
  notes?: string | null;
  trips?: {
    trip_type: TripType;
    owner_id?: string | null;
    fare_paise: number;
  }[];
};

function saveCommute(db: ReturnType<typeof getDatabase>, input: LogCommuteInput, existing: CommuteDayWithTrips | null) {
  if (!isLedgerDate(input.date) || input.date > getTodayDateString())
    throw new Error('Choose today or a valid past date.');

  const trips = input.commute_type === 'carpool' ? input.trips ?? [] : [];
  if (input.commute_type === 'carpool' && (trips.length === 0 || new Set(trips.map(trip => trip.trip_type)).size !== trips.length))
    throw new Error('Choose at least one trip and record each direction once.');
  if (trips.some(trip => !Number.isSafeInteger(trip.fare_paise) || trip.fare_paise < 0))
    throw new Error('Enter a valid fare for each trip.');

  const now = new Date().toISOString();
  const dayId = existing?.id ?? `day-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const notes = input.notes?.trim() || null;

  if (existing) {
    for (const previous of existing.trips) {
      const replacement = trips.find(trip => trip.trip_type === previous.trip_type);
      if (previous.allocated_paise > 0 && (
        !replacement || (replacement.owner_id ?? null) !== (previous.owner_id ?? null)
        || replacement.fare_paise < previous.allocated_paise
      )) {
        throw new Error('This trip has a recorded payment. Correct the payment in the driver ledger before removing the trip, changing its driver, or reducing its fare below the paid amount.');
      }
      if (!replacement)
        db.runSync('DELETE FROM commute_trips WHERE id = ?', [previous.id]);
    }
    db.runSync('UPDATE commute_days SET commute_type = ?, notes = ?, updated_at = ? WHERE id = ?', [input.commute_type, notes, now, dayId]);
  }
  else {
    db.runSync(
      `INSERT INTO commute_days (id, date, commute_type, notes, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [dayId, input.date, input.commute_type, notes, now, now],
    );
  }

  for (const trip of trips) {
    const previous = existing?.trips.find(item => item.trip_type === trip.trip_type);
    if (previous) {
      db.runSync('UPDATE commute_trips SET owner_id = ?, fare_paise = ?, updated_at = ? WHERE id = ?', [trip.owner_id ?? null, trip.fare_paise, now, previous.id]);
    }
    else {
      const tripId = `trip-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      db.runSync(
        `INSERT INTO commute_trips (id, commute_day_id, owner_id, trip_type, fare_paise, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [tripId, dayId, trip.owner_id ?? null, trip.trip_type, trip.fare_paise, now, now],
      );
    }
  }

  recordAuditLog('commute_days', dayId, existing ? 'update' : 'create', existing, { ...input, notes, id: dayId });
}

function summarizeDay(day: CommuteDay, trips: CommuteTripDetail[]): CommuteDayWithTrips {
  const total_fare_paise = trips.reduce((sum, trip) => sum + trip.fare_paise, 0);
  const total_allocated_paise = trips.reduce((sum, trip) => sum + trip.allocated_paise, 0);
  let payment_status: PaymentStatus = 'unpaid';
  if (day.commute_type !== 'carpool' || total_allocated_paise >= total_fare_paise)
    payment_status = 'paid';
  else if (total_allocated_paise > 0)
    payment_status = 'partially_paid';

  return { ...day, trips, total_fare_paise, total_allocated_paise, payment_status };
}

const tripDetailsSql = `
  SELECT
    t.*,
    o.name as owner_name,
    COALESCE(SUM(pa.allocated_amount_paise), 0) as allocated_paise,
    (t.fare_paise - COALESCE(SUM(pa.allocated_amount_paise), 0)) as remaining_paise,
    CASE
      WHEN t.fare_paise = 0 THEN 'paid'
      WHEN COALESCE(SUM(pa.allocated_amount_paise), 0) = 0 THEN 'unpaid'
      WHEN COALESCE(SUM(pa.allocated_amount_paise), 0) < t.fare_paise THEN 'partially_paid'
      ELSE 'paid'
    END as payment_status
  FROM commute_trips t
  LEFT JOIN carpool_owners o ON o.id = t.owner_id
  LEFT JOIN payment_allocations pa ON pa.commute_trip_id = t.id
`;

const tripOrderSql = 'GROUP BY t.id ORDER BY CASE WHEN t.trip_type = \'morning\' THEN 1 ELSE 2 END';

export const CommutesRepo = {
  getCommuteByDate(date: string): CommuteDayWithTrips | null {
    const db = getDatabase();
    const day = db.getFirstSync<CommuteDay>('SELECT * FROM commute_days WHERE date = ?', [date]);
    if (!day)
      return null;

    const trips = db.getAllSync<CommuteTripDetail>(
      `${tripDetailsSql} WHERE t.commute_day_id = ? ${tripOrderSql}`,
      [day.id],
    );
    return summarizeDay(day, trips);
  },

  logCommute(input: LogCommuteInput): CommuteDayWithTrips {
    const db = getDatabase();
    let result: CommuteDayWithTrips | undefined;
    db.withTransactionSync(() => {
      saveCommute(db, input, this.getCommuteByDate(input.date));
      result = this.getCommuteByDate(input.date)!;
    });

    // Sync with native Android overlay/alarm suppression
    if (input.date === getTodayDateString()) {
      OverlayManager.markTodayLogged(input.date, true).catch(() => {});
      OverlayManager.dismissReminderNotification().catch(() => {});
    }

    return result!;
  },

  deleteCommute(id: string) {
    const db = getDatabase();
    let deletedDate: string | null = null;
    db.withTransactionSync(() => {
      const existing = db.getFirstSync<CommuteDay>('SELECT * FROM commute_days WHERE id = ?', [id]);
      if (existing) {
        if (this.getCommuteByDate(existing.date)!.total_allocated_paise > 0)
          throw new Error('This commute has a recorded payment. Correct the payment in the driver ledger before deleting the commute.');
        deletedDate = existing.date;
        db.runSync('DELETE FROM commute_days WHERE id = ?', [id]);
        recordAuditLog('commute_days', id, 'delete', existing, null);
      }
    });

    if (deletedDate && deletedDate === getTodayDateString()) {
      OverlayManager.markTodayLogged(deletedDate, false).catch(() => {});
    }
  },

  getCommuteHistory(filter?: {
    startDate?: string;
    endDate?: string;
    ownerId?: string;
    commuteType?: CommuteType | 'all';
    paymentStatus?: PaymentStatus | 'all' | 'pending';
    search?: string;
    limit?: number;
  }): CommuteDayWithTrips[] {
    const db = getDatabase();
    let sql = `
      SELECT DISTINCT d.*
      FROM commute_days d
      LEFT JOIN commute_trips t ON t.commute_day_id = d.id
      LEFT JOIN carpool_owners o ON o.id = t.owner_id
      WHERE 1=1
    `;
    const params: (string | number)[] = [];

    if (filter?.startDate) {
      sql += ' AND d.date >= ?';
      params.push(filter.startDate);
    }
    if (filter?.endDate) {
      sql += ' AND d.date <= ?';
      params.push(filter.endDate);
    }
    if (filter?.commuteType && filter.commuteType !== 'all') {
      sql += ' AND d.commute_type = ?';
      params.push(filter.commuteType);
    }
    if (filter?.ownerId) {
      sql += ' AND t.owner_id = ?';
      params.push(filter.ownerId);
    }
    if (filter?.search) {
      const search = `%${filter.search}%`;
      sql += ' AND (d.notes LIKE ? OR d.date LIKE ? OR o.name LIKE ?)';
      params.push(search, search, search);
    }

    sql += ' ORDER BY d.date DESC';

    if (filter?.limit !== undefined && (!filter.paymentStatus || filter.paymentStatus === 'all')) {
      sql += ' LIMIT ?';
      params.push(filter.limit);
    }

    const days = db.getAllSync<CommuteDay>(sql, params);
    if (days.length === 0)
      return [];
    const trips = db.getAllSync<CommuteTripDetail>(
      `${tripDetailsSql} WHERE t.commute_day_id IN (SELECT id FROM (${sql})) ${tripOrderSql}`,
      params,
    );
    const tripsByDay = new Map<string, CommuteTripDetail[]>();
    for (const trip of trips) {
      const group = tripsByDay.get(trip.commute_day_id) ?? [];
      group.push(trip);
      tripsByDay.set(trip.commute_day_id, group);
    }

    const results = days.map(day => summarizeDay(day, tripsByDay.get(day.id) ?? []));
    const filtered = results.filter(day => !filter?.paymentStatus || filter.paymentStatus === 'all'
      || (filter.paymentStatus === 'pending' ? day.payment_status !== 'paid' : filter.paymentStatus === day.payment_status));
    return filter?.limit === undefined ? filtered : filtered.slice(0, filter.limit);
  },

  getCalendarRange(
    startDate: string,
    endDate: string,
  ): Record<
    string,
    {
      commute_type: CommuteType;
      total_fare_paise: number;
      payment_status: PaymentStatus;
      trips_count: number;
      morning_owner_name?: string | null;
      evening_owner_name?: string | null;
    }
  > {
    const list = this.getCommuteHistory({ startDate, endDate });
    const map: Record<string, any> = {};

    for (const item of list) {
      const morningTrip = item.trips.find(t => t.trip_type === 'morning');
      const eveningTrip = item.trips.find(t => t.trip_type === 'evening');

      map[item.date] = {
        commute_type: item.commute_type,
        total_fare_paise: item.total_fare_paise,
        payment_status: item.payment_status,
        trips_count: item.trips.length,
        morning_owner_name: morningTrip?.owner_name,
        evening_owner_name: eveningTrip?.owner_name,
      };
    }
    return map;
  },

  getUnloggedDates(daysBack = 14): string[] {
    const db = getDatabase();
    const today = new Date();
    const todayStr = getTodayDateString();
    const unlogged: string[] = [];

    // Settings for working days & tracking start date
    const settings = db.getFirstSync<{ working_days: string; tracking_start_date?: string | null }>(
      `SELECT working_days, tracking_start_date FROM app_settings WHERE id = 'default'`,
    );
    const workingDays = (settings?.working_days || '1,2,3,4,5').split(',').map(Number);
    const trackingStartDate = settings?.tracking_start_date || todayStr;

    for (let i = 1; i <= daysBack; i++) {
      const d = new Date(today);
      d.setDate(d.getDate() - i);
      const yyyy = d.getFullYear();
      const mm = String(d.getMonth() + 1).padStart(2, '0');
      const dd = String(d.getDate()).padStart(2, '0');
      const dateStr = `${yyyy}-${mm}-${dd}`;

      // A day before the user started tracking is NOT a missed day!
      if (dateStr < trackingStartDate) {
        continue;
      }

      const dayOfWeek = d.getDay() === 0 ? 7 : d.getDay(); // 1=Mon, 7=Sun

      if (workingDays.includes(dayOfWeek)) {
        const exists = db.getFirstSync<{ id: string }>('SELECT id FROM commute_days WHERE date = ?', [dateStr]);
        if (!exists) {
          unlogged.push(dateStr);
        }
      }
    }

    return unlogged;
  },

  bulkLogPastDates(
    dates: string[],
    commuteType: CommuteType,
    trips?: { trip_type: TripType; owner_id?: string | null; fare_paise: number }[],
    notes?: string,
  ) {
    const db = getDatabase();
    let savedCount = 0;
    db.withTransactionSync(() => {
      for (const date of new Set(dates)) {
        if (date >= getTodayDateString())
          throw new Error('Bulk logging is for past dates.');
        if (this.getCommuteByDate(date))
          continue;
        saveCommute(db, { date, commute_type: commuteType, trips, notes }, null);
        savedCount++;
      }
    });
    return savedCount;
  },

  clearAllCommutesAndPayments() {
    const db = getDatabase();
    db.withTransactionSync(() => {
      db.runSync('DELETE FROM payment_allocations');
      db.runSync('DELETE FROM payments');
      db.runSync('DELETE FROM commute_trips');
      db.runSync('DELETE FROM commute_days');
      db.runSync(`DELETE FROM audit_logs WHERE entity_type IN ('commute_days', 'commute_trips', 'payments', 'payment_allocations')`);
      db.runSync('UPDATE app_settings SET tracking_start_date = ? WHERE id = \'default\'', [getTodayDateString()]);
    });
    void OverlayManager.markTodayLogged(getTodayDateString(), false);
  },
};
