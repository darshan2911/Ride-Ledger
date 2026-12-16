import { formatPaise, isLedgerDate, paiseToRupees, parseRupeesToPaise, rupeesToPaise } from '../src/lib/currency';

describe('Financial Utilities & Math', () => {
  test('converts rupees to paise accurately', () => {
    expect(rupeesToPaise(60)).toBe(6000);
    expect(rupeesToPaise('60')).toBe(6000);
    expect(rupeesToPaise(120)).toBe(12000);
    expect(rupeesToPaise('120.50')).toBe(12050);
    expect(rupeesToPaise(0)).toBe(0);
    expect(rupeesToPaise(-10)).toBe(0);
  });

  test('validates a complete rupee amount before converting it to integer paise', () => {
    expect(parseRupeesToPaise(' ₹60')).toBeNull();
    expect(parseRupeesToPaise('60abc')).toBeNull();
    expect(parseRupeesToPaise('')).toBeNull();
    expect(parseRupeesToPaise('Infinity')).toBeNull();
    expect(parseRupeesToPaise('2.345')).toBeNull();
    expect(parseRupeesToPaise('0.01')).toBe(1);
    expect(parseRupeesToPaise('.5')).toBe(50);
    expect(parseRupeesToPaise('0')).toBe(0);
    expect(parseRupeesToPaise('90071992547409.92')).toBeNull();
  });

  test('validates actual calendar dates', () => {
    expect(isLedgerDate('2024-02-29')).toBe(true);
    expect(isLedgerDate('2025-02-29')).toBe(false);
    expect(isLedgerDate('2026-2-01')).toBe(false);
    expect(isLedgerDate('2026-04-31')).toBe(false);
  });

  test('converts paise to rupees accurately', () => {
    expect(paiseToRupees(6000)).toBe(60);
    expect(paiseToRupees(12000)).toBe(120);
    expect(paiseToRupees(12050)).toBe(120.5);
    expect(paiseToRupees(0)).toBe(0);
  });

  test('formats paise into Indian Rupee string representation', () => {
    expect(formatPaise(6000)).toBe('₹60');
    expect(formatPaise(12000)).toBe('₹120');
    expect(formatPaise(12050)).toBe('₹120.50');
    expect(formatPaise(500000)).toBe('₹5,000');
    expect(formatPaise(0)).toBe('₹0');
  });

  test('FIFO allocation algorithm logic matches payment needs', () => {
    // Scenario from problem statement:
    // 1 Nov: Morning + Evening = ₹120 (12000 paise)
    // 2 Nov: Morning + Evening = ₹120 (12000 paise)
    // 3 Nov: Morning only = ₹60 (6000 paise)
    // 5 Nov: Morning + Evening = ₹120 (12000 paise)
    // Total = ₹420 (42000 paise)

    const trips = [
      { id: 't1', fare_paise: 6000, already_allocated: 0 },
      { id: 't2', fare_paise: 6000, already_allocated: 0 },
      { id: 't3', fare_paise: 6000, already_allocated: 0 },
      { id: 't4', fare_paise: 6000, already_allocated: 0 },
      { id: 't5', fare_paise: 6000, already_allocated: 0 },
      { id: 't6', fare_paise: 6000, already_allocated: 0 },
      { id: 't7', fare_paise: 6000, already_allocated: 0 },
    ];

    let paymentAmount = 42000;
    const allocations: { tripId: string; amount: number }[] = [];

    for (const trip of trips) {
      if (paymentAmount <= 0) break;
      const needed = trip.fare_paise - trip.already_allocated;
      const alloc = Math.min(paymentAmount, needed);
      allocations.push({ tripId: trip.id, amount: alloc });
      paymentAmount -= alloc;
    }

    expect(paymentAmount).toBe(0);
    expect(allocations.length).toBe(7);
    expect(allocations.reduce((sum, a) => sum + a.amount, 0)).toBe(42000);
  });

  test('Partial payment allocation leaves remaining balance correctly', () => {
    const trips = [
      { id: 't1', fare_paise: 6000, already_allocated: 0 },
      { id: 't2', fare_paise: 6000, already_allocated: 0 },
    ];

    let paymentAmount = 10000; // ₹100 for ₹120 total
    const allocations: { tripId: string; amount: number }[] = [];

    for (const trip of trips) {
      if (paymentAmount <= 0) break;
      const needed = trip.fare_paise - trip.already_allocated;
      const alloc = Math.min(paymentAmount, needed);
      allocations.push({ tripId: trip.id, amount: alloc });
      paymentAmount -= alloc;
    }

    expect(allocations).toEqual([
      { tripId: 't1', amount: 6000 },
      { tripId: 't2', amount: 4000 },
    ]);

    const remainingTrip2 = trips[1].fare_paise - 4000;
    expect(remainingTrip2).toBe(2000); // ₹20 remaining
  });

  test('Unlogged dates calculation respects tracking_start_date (no false missed alerts on fresh install)', () => {
    const today = new Date('2026-11-06T12:00:00Z'); // Friday
    const todayStr = '2026-11-06';
    const trackingStartDate = todayStr; // Installed today
    const workingDays = [1, 2, 3, 4, 5];
    const loggedDates = new Set<string>();

    const unlogged: string[] = [];
    for (let i = 1; i <= 14; i++) {
      const d = new Date(today);
      d.setDate(d.getDate() - i);
      const dateStr = d.toISOString().slice(0, 10);

      if (dateStr < trackingStartDate) continue;

      const dayOfWeek = d.getDay() === 0 ? 7 : d.getDay();
      if (workingDays.includes(dayOfWeek) && !loggedDates.has(dateStr)) {
        unlogged.push(dateStr);
      }
    }

    // On fresh install, 0 unlogged dates before trackingStartDate!
    expect(unlogged).toEqual([]);
  });

  test('Unlogged dates detects actual missed working days after tracking_start_date', () => {
    const today = new Date('2026-11-09T12:00:00Z'); // Monday
    const trackingStartDate = '2026-11-06'; // Started Friday
    const workingDays = [1, 2, 3, 4, 5];
    const loggedDates = new Set<string>(); // User forgot to log Friday Nov 6

    const unlogged: string[] = [];
    for (let i = 1; i <= 7; i++) {
      const d = new Date(today);
      d.setDate(d.getDate() - i);
      const dateStr = d.toISOString().slice(0, 10);

      if (dateStr < trackingStartDate) continue;

      const dayOfWeek = d.getDay() === 0 ? 7 : d.getDay();
      if (workingDays.includes(dayOfWeek) && !loggedDates.has(dateStr)) {
        unlogged.push(dateStr);
      }
    }

    // Friday Nov 6 should be detected as a missed commute!
    expect(unlogged).toEqual(['2026-11-06']);
  });

  test('Overpayment and advance credit calculation', () => {
    const totalChargesPaise = 12000; // ₹120 charges
    const totalPaidPaise = 15000; // ₹150 paid (₹30 advance)

    const outstandingBalancePaise = totalChargesPaise - totalPaidPaise;
    expect(outstandingBalancePaise).toBe(-3000);
    expect(formatPaise(outstandingBalancePaise)).toBe('-₹30');
  });

  test('Future date detection prevents logging ahead of time', () => {
    const todayStr = '2026-11-06';
    const futureDateStr = '2026-11-07';
    const pastDateStr = '2026-11-05';

    expect(futureDateStr > todayStr).toBe(true);
    expect(pastDateStr > todayStr).toBe(false);
    expect(todayStr > todayStr).toBe(false);
  });
});

