/**
 * GreenRoute Daily — Demo Mode Seed Data
 * Loads 3 realistic Indian (Bengaluru) commutes so judges can test every
 * feature immediately without GPS tracking or manual entry:
 *   1. School bus (diesel): 14 km, 9 stops, 32 students
 *   2. Daily office commute by petrol bike: 11 km (with real vs claimed refill log!)
 *   3. EV scooter commute: 8 km (with charging log)
 */
(function () {
  window.GR = window.GR || {};
  const S = window.GR.storage;
  const U = window.GR.utils;

  function daysAgoISO(days) {
    const d = new Date();
    d.setDate(d.getDate() - days);
    const pad = (x) => String(x).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  }

  function buildDemoCommutes() {
    const now = new Date().toISOString();

    // 1. School bus (diesel): 14 km, 9 stops across South/East Bengaluru
    const schoolStops = [
      { name: 'HSR Layout Sector 2 Depot', lat: 12.9082, lng: 77.6476 },
      { name: 'Agara Lake Gate',           lat: 12.9219, lng: 77.6416 },
      { name: 'Iblur Junction',            lat: 12.9211, lng: 77.6656 },
      { name: 'Bellandur Central',         lat: 12.9268, lng: 77.6762 },
      { name: 'EcoSpace Main Gate',        lat: 12.9277, lng: 77.6805 },
      { name: 'Kaikondrahalli Stop',       lat: 12.9117, lng: 77.6788 },
      { name: 'Kasavanahalli Cross',       lat: 12.9044, lng: 77.6756 },
      { name: 'Sarjapur Fire Station',     lat: 12.9022, lng: 77.6845 },
      { name: 'Green Valley Public School',lat: 12.9020, lng: 77.6945 },
    ];

    // 2. Daily office commute by petrol bike: 11 km (Indiranagar -> Manyata Tech Park)
    const bikeStops = [
      { name: 'Indiranagar 100ft Road',    lat: 12.9719, lng: 77.6412 },
      { name: 'Banaswadi Ring Road',       lat: 13.0098, lng: 77.6387 },
      { name: 'Manyata Tech Park Gate 2',  lat: 13.0457, lng: 77.6203 },
    ];

    // 3. EV scooter commute: 8 km (Koramangala 4th Block -> MG Road Metro Hub)
    const evStops = [
      { name: 'Koramangala 4th Block',     lat: 12.9352, lng: 77.6245 },
      { name: 'Domlur Inner Ring',         lat: 12.9570, lng: 77.6345 },
      { name: 'MG Road Metro Tech Hub',    lat: 12.9756, lng: 77.6105 },
    ];

    return [
      {
        id: 'demo_school_bus',
        isDemo: true,
        name: 'School Bus — Route 4A (Morning)',
        mode: 'school_bus',
        fuelType: 'diesel',
        distanceKm: 14.0,
        durationMin: 44,
        daysPerWeek: 5,
        tripsPerDay: 2,
        departureTime: '07:15',
        mileage: 4.2,
        schoolBusBilling: 'fee',
        monthlyFeePerStudent: 2200,
        studentsOnBus: 32,
        studentsPerCar: 1.5,
        stops: schoolStops,
        polyline: schoolStops.map((s) => [s.lat, s.lng]),
        routeSource: 'demo',
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'demo_petrol_bike',
        isDemo: true,
        name: 'Daily Office Commute (Petrol Bike)',
        mode: 'petrol_bike',
        fuelType: 'petrol',
        distanceKm: 11.0,
        durationMin: 28,
        daysPerWeek: 5,
        tripsPerDay: 2,
        departureTime: '08:45',
        mileage: 52, // Claimed mileage — refill logs below reveal ~41.1 km/L (flagged -21%!)
        stops: bikeStops,
        polyline: bikeStops.map((s) => [s.lat, s.lng]),
        routeSource: 'demo',
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'demo_ev_scooter',
        isDemo: true,
        name: 'EV Scooter Commute',
        mode: 'ev_scooter',
        fuelType: 'electricity',
        distanceKm: 8.0,
        durationMin: 22,
        daysPerWeek: 6,
        tripsPerDay: 2,
        departureTime: '09:15',
        mileage: 36, // Claimed 36 km/kWh (~2.8 kWh per 100 km)
        stops: evStops,
        polyline: evStops.map((s) => [s.lat, s.lng]),
        routeSource: 'demo',
        createdAt: now,
        updatedAt: now,
      },
    ];
  }

  function buildDemoRefills() {
    // Petrol bike fills over ~62 days — includes a partial fill between full tanks!
    // Odo progression: 14200 -> 14462 (+262 km / 6.3 L = 41.6 km/L)
    //                  14462 -> 14755 (+293 km / (3.0 + 4.2 = 7.2 L) = 40.7 km/L)
    //                  14755 -> 15022 (+267 km / 6.5 L = 41.1 km/L)
    // Weighted real mileage = 822 / 20.0 = 41.1 km/L vs claimed 52 km/L (-21% flagged!)
    const bikeLogs = [
      { id: 'demo_ref_b1', commuteId: 'demo_petrol_bike', date: daysAgoISO(62), quantity: 6.2, amountPaid: 638, odometer: 14200, fullTank: true,  notes: 'Full tank (baseline)' },
      { id: 'demo_ref_b2', commuteId: 'demo_petrol_bike', date: daysAgoISO(49), quantity: 6.3, amountPaid: 648, odometer: 14462, fullTank: true,  notes: 'Shell Indiranagar' },
      { id: 'demo_ref_b3', commuteId: 'demo_petrol_bike', date: daysAgoISO(41), quantity: 3.0, amountPaid: 309, odometer: 14585, fullTank: false, notes: 'Quick top-up (partial)' },
      { id: 'demo_ref_b4', commuteId: 'demo_petrol_bike', date: daysAgoISO(31), quantity: 4.2, amountPaid: 432, odometer: 14755, fullTank: true,  notes: 'Full tank — city traffic' },
      { id: 'demo_ref_b5', commuteId: 'demo_petrol_bike', date: daysAgoISO(17), quantity: 6.5, amountPaid: 669, odometer: 15022, fullTank: true,  notes: 'IOCL Ring Road' },
      { id: 'demo_ref_b6', commuteId: 'demo_petrol_bike', date: daysAgoISO(4),  quantity: 6.0, amountPaid: 617, odometer: 15268, fullTank: true,  notes: 'Full tank' },
    ];

    // EV scooter home charging logs — healthy ~37.5 km/kWh vs claimed 36 km/kWh
    const evLogs = [
      { id: 'demo_ref_e1', commuteId: 'demo_ev_scooter', date: daysAgoISO(42), quantity: 3.2, amountPaid: 22, odometer: 3100, fullTank: true, notes: '100% home charge' },
      { id: 'demo_ref_e2', commuteId: 'demo_ev_scooter', date: daysAgoISO(35), quantity: 3.5, amountPaid: 24, odometer: 3232, fullTank: true, notes: '100% overnight' },
      { id: 'demo_ref_e3', commuteId: 'demo_ev_scooter', date: daysAgoISO(26), quantity: 3.8, amountPaid: 26, odometer: 3376, fullTank: true, notes: '100% home charge' },
      { id: 'demo_ref_e4', commuteId: 'demo_ev_scooter', date: daysAgoISO(17), quantity: 3.6, amountPaid: 24, odometer: 3511, fullTank: true, notes: '100% overnight' },
      { id: 'demo_ref_e5', commuteId: 'demo_ev_scooter', date: daysAgoISO(8),  quantity: 3.7, amountPaid: 25, odometer: 3648, fullTank: true, notes: '100% home charge' },
    ];

    // School bus diesel log (demonstrates fleet refill tracking too)
    const busLogs = [
      { id: 'demo_ref_s1', commuteId: 'demo_school_bus', date: daysAgoISO(32), quantity: 65, amountPaid: 5781, odometer: 48200, fullTank: true, notes: 'Depot diesel fill' },
      { id: 'demo_ref_s2', commuteId: 'demo_school_bus', date: daysAgoISO(21), quantity: 68, amountPaid: 6048, odometer: 48479, fullTank: true, notes: 'Depot diesel fill' },
      { id: 'demo_ref_s3', commuteId: 'demo_school_bus', date: daysAgoISO(10), quantity: 64, amountPaid: 5692, odometer: 48741, fullTank: true, notes: 'Depot diesel fill' },
    ];

    return [...bikeLogs, ...evLogs, ...busLogs];
  }

  function loadDemoData(options) {
    const state = S.getState();
    const replace = options && options.replace;
    const demos = buildDemoCommutes();
    const demoRefills = buildDemoRefills();

    if (replace) {
      state.commutes = demos;
      state.refills = demoRefills;
    } else {
      // Merge without duplicating existing demo IDs
      const existingIds = new Set(state.commutes.map((c) => c.id));
      demos.forEach((d) => {
        if (!existingIds.has(d.id)) state.commutes.push(d);
      });
      const existingRefIds = new Set(state.refills.map((r) => r.id));
      demoRefills.forEach((r) => {
        if (!existingRefIds.has(r.id)) state.refills.push(r);
      });
    }

    // Seed a realistic 6-day green trip streak (up to yesterday) if user has none
    if (!state.greenTripDates.length) {
      const seedDates = [];
      for (let i = 1; i <= 6; i++) seedDates.push(daysAgoISO(i));
      // Include a couple of days the week before for nice calendar visual
      seedDates.push(daysAgoISO(9), daysAgoISO(10), daysAgoISO(12));
      state.greenTripDates = seedDates.sort();
    }

    state.activeCommuteId = 'demo_petrol_bike';
    S.saveState(state);
    U.toast('Loaded 3 sample commutes with refill logs!', 'success');
    return demos;
  }

  function loadSingleDemo(demoId) {
    const demos = buildDemoCommutes();
    const demoRefills = buildDemoRefills();
    const match = demos.find((d) => d.id === demoId);
    if (!match) return null;
    S.upsertCommute(match);
    const state = S.getState();
    const existingRefIds = new Set(state.refills.map((r) => r.id));
    demoRefills.filter((r) => r.commuteId === demoId).forEach((r) => {
      if (!existingRefIds.has(r.id)) state.refills.push(r);
    });
    S.saveState(state);
    U.toast(`Loaded demo: ${match.name}`, 'success');
    return match;
  }

  window.GR.demo = {
    buildDemoCommutes,
    buildDemoRefills,
    loadDemoData,
    loadSingleDemo,
  };
})();
