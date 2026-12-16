import type { Payment, PaymentDetail, PaymentMethod } from '../types';
import { getTodayDateString, isLedgerDate } from '@/lib/currency';
import { getDatabase, recordAuditLog } from '../database';

export type RecordPaymentInput = {
  owner_id: string;
  amount_paise: number;
  payment_date: string; // YYYY-MM-DD
  payment_method: PaymentMethod;
  notes?: string | null;
  // Omit trip_ids to allocate to all unpaid trips. An empty list records an advance.
  trip_ids?: string[];
};

type UnpaidTrip = { id: string; fare_paise: number; already_allocated: number };

function getUnpaidTrips(db: ReturnType<typeof getDatabase>, ownerId: string): UnpaidTrip[] {
  return db.getAllSync<UnpaidTrip>(`
        SELECT
          t.id,
          t.fare_paise,
          COALESCE(SUM(pa.allocated_amount_paise), 0) as already_allocated
        FROM commute_trips t
        INNER JOIN commute_days d ON d.id = t.commute_day_id
        LEFT JOIN payment_allocations pa ON pa.commute_trip_id = t.id
        WHERE t.owner_id = ?
        GROUP BY t.id
        HAVING (t.fare_paise - COALESCE(SUM(pa.allocated_amount_paise), 0)) > 0
        ORDER BY d.date ASC, CASE WHEN t.trip_type = 'morning' THEN 0 ELSE 1 END, t.id ASC
      `, [ownerId]);
}

function allocateToTrips(
  db: ReturnType<typeof getDatabase>,
  paymentId: string,
  amount: number,
  trips: UnpaidTrip[],
  now: string,
): number {
  let remaining = amount;
  for (const trip of trips) {
    if (remaining === 0)
      break;
    const allocated = Math.min(remaining, trip.fare_paise - trip.already_allocated);
    if (allocated <= 0)
      continue;
    const id = `alloc-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    db.runSync(
      `INSERT INTO payment_allocations (id, payment_id, commute_trip_id, allocated_amount_paise, created_at)
       VALUES (?, ?, ?, ?, ?)`,
      [id, paymentId, trip.id, allocated, now],
    );
    remaining -= allocated;
    trip.already_allocated += allocated;
  }
  return amount - remaining;
}

export const PaymentsRepo = {
  recordPayment(input: RecordPaymentInput): PaymentDetail {
    if (!Number.isSafeInteger(input.amount_paise) || input.amount_paise <= 0)
      throw new Error('Enter a positive payment amount.');
    if (!isLedgerDate(input.payment_date) || input.payment_date > getTodayDateString())
      throw new Error('Enter a valid payment date that is today or earlier.');

    const db = getDatabase();
    const now = new Date().toISOString();
    const paymentId = `pay-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    let result: PaymentDetail;

    db.withTransactionSync(() => {
      // 1. Insert Payment
      db.runSync(
        `INSERT INTO payments (id, owner_id, amount_paise, payment_date, payment_method, notes, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          paymentId,
          input.owner_id,
          input.amount_paise,
          input.payment_date,
          input.payment_method,
          input.notes?.trim() || null,
          now,
          now,
        ],
      );

      let candidateTrips = getUnpaidTrips(db, input.owner_id);
      if (input.trip_ids) {
        const ids = new Set(input.trip_ids);
        candidateTrips = candidateTrips.filter(trip => ids.has(trip.id));
        if (candidateTrips.length !== ids.size)
          throw new Error('The selected trips changed. Reopen payment recording and review the balance.');
      }
      allocateToTrips(db, paymentId, input.amount_paise, candidateTrips, now);

      result = this.getPaymentById(paymentId)!;
      recordAuditLog('payments', paymentId, 'create', null, result);
    });

    return result!;
  },

  applyAvailableCredit(ownerId: string): number {
    const db = getDatabase();
    let applied = 0;
    db.withTransactionSync(() => {
      const trips = getUnpaidTrips(db, ownerId);
      const credits = db.getAllSync<{ id: string; credit: number }>(`
        SELECT p.id, p.amount_paise - COALESCE(SUM(a.allocated_amount_paise), 0) AS credit
        FROM payments p
        LEFT JOIN payment_allocations a ON a.payment_id = p.id
        WHERE p.owner_id = ?
        GROUP BY p.id
        HAVING credit > 0
        ORDER BY p.payment_date ASC, p.created_at ASC, p.id ASC
      `, [ownerId]);
      const now = new Date().toISOString();
      for (const payment of credits) {
        const allocated = allocateToTrips(db, payment.id, payment.credit, trips, now);
        if (allocated === 0)
          break;
        applied += allocated;
        recordAuditLog('payments', payment.id, 'settle', null, { allocated_paise: allocated });
      }
    });
    return applied;
  },

  deletePayment(id: string) {
    const db = getDatabase();
    db.withTransactionSync(() => {
      const existing = db.getFirstSync<Payment>('SELECT * FROM payments WHERE id = ?', [id]);
      if (existing) {
        db.runSync('DELETE FROM payments WHERE id = ?', [id]);
        recordAuditLog('payments', id, 'delete', existing, null);
      }
    });
  },

  getPaymentById(id: string): (PaymentDetail & {
    allocated_trips: {
      commute_trip_id: string;
      trip_type: string;
      date: string;
      fare_paise: number;
      allocated_amount_paise: number;
    }[];
  }) | null {
    const db = getDatabase();
    const sql = `
      SELECT
        p.*,
        o.name as owner_name,
        COALESCE(SUM(pa.allocated_amount_paise), 0) as allocated_paise,
        COUNT(pa.id) as allocations_count
      FROM payments p
      INNER JOIN carpool_owners o ON o.id = p.owner_id
      LEFT JOIN payment_allocations pa ON pa.payment_id = p.id
      WHERE p.id = ?
      GROUP BY p.id
    `;

    const payment = db.getFirstSync<PaymentDetail>(sql, [id]);
    if (!payment)
      return null;

    const tripsSql = `
      SELECT
        pa.commute_trip_id,
        t.trip_type,
        d.date,
        t.fare_paise,
        pa.allocated_amount_paise
      FROM payment_allocations pa
      INNER JOIN commute_trips t ON t.id = pa.commute_trip_id
      INNER JOIN commute_days d ON d.id = t.commute_day_id
      WHERE pa.payment_id = ?
      ORDER BY d.date ASC, CASE WHEN t.trip_type = 'morning' THEN 0 ELSE 1 END, t.id ASC
    `;
    const allocated_trips = db.getAllSync<{
      commute_trip_id: string;
      trip_type: string;
      date: string;
      fare_paise: number;
      allocated_amount_paise: number;
    }>(tripsSql, [id]);

    return {
      ...payment,
      allocated_trips,
    };
  },

  getAllPayments(ownerId?: string): PaymentDetail[] {
    const db = getDatabase();
    const where = ownerId ? 'WHERE p.owner_id = ?' : '';
    const params = ownerId ? [ownerId] : [];

    const sql = `
      SELECT
        p.*,
        o.name as owner_name,
        COALESCE(SUM(pa.allocated_amount_paise), 0) as allocated_paise,
        COUNT(pa.id) as allocations_count
      FROM payments p
      INNER JOIN carpool_owners o ON o.id = p.owner_id
      LEFT JOIN payment_allocations pa ON pa.payment_id = p.id
      ${where}
      GROUP BY p.id
      ORDER BY p.payment_date DESC, p.created_at DESC
    `;
    return db.getAllSync<PaymentDetail>(sql, params);
  },
};
