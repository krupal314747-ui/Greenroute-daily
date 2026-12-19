/**
 * GreenRoute Daily — Emissions, Cost & Refill Analytics Engine
 * Reads all editable assumptions live from GR.storage + GR.CONFIG.
 */
(function () {
  window.GR = window.GR || {};
  const C = window.GR.CONFIG;
  const U = window.GR.utils;
  const S = window.GR.storage;

  function getFuelTypeForCommute(commute) {
    const mode = C.modes[commute.mode] || C.modes.petrol_car;
    if (commute.mode === 'school_bus') {
      return commute.fuelType || 'diesel';
    }
    return commute.fuelType || mode.fuelType || null;
  }

  function supportsRefills(commute) {
    if (!commute) return false;
    const mode = C.modes[commute.mode];
    if (!mode) return false;
    return mode.category === 'private_fuel' || mode.category === 'private_ev' || commute.mode === 'school_bus';
  }

  /**
   * Computes real-world refill/charging statistics for a commute.
   * Implements true full-tank-to-full-tank mileage logic:
   *   Distance = odometer(full_B) - odometer(full_A)
   *   Fuel used = sum of quantities after full_A up to and including full_B
   *   (accurately includes any partial fills in between).
   */
  function analyzeRefills(commute, rawLogs) {
    const logs = (rawLogs || S.getRefills(commute.id)).slice()
      .filter((r) => Number(r.quantity) > 0 && Number(r.amountPaid) >= 0)
      .sort((a, b) => {
        const dt = new Date(a.date) - new Date(b.date);
        if (dt !== 0) return dt;
        return (Number(a.odometer) || 0) - (Number(b.odometer) || 0);
      });

    const fuelType = getFuelTypeForCommute(commute);
    const fuelMeta = fuelType ? C.fuelMeta[fuelType] : null;
    const unit = fuelMeta ? fuelMeta.unit : 'unit';
    const mileageUnit = fuelMeta ? fuelMeta.mileageUnit : 'km/unit';
    const claimedMileage = Number(commute.mileage) || (C.modes[commute.mode] && C.modes[commute.mode].defaultMileage) || 0;

    if (!logs.length) {
      return {
        hasLogs: false,
        count: 0,
        unit,
        mileageUnit,
        claimedMileage,
        realMileage: null,
        hasFullTankPair: false,
        segments: [],
        avgDaysBetweenRefills: null,
        totalSpent: 0,
        totalQty: 0,
        actualMonthlySpend: null,
        actualCostPerKm: null,
        avgUnitPrice: null,
        variancePct: null,
        varianceStatus: 'none', // 'none' | 'normal' | 'warning' | 'severe' | 'better'
        monthlySeries: [],
        chronological: [],
      };
    }

    const totalSpent = logs.reduce((sum, r) => sum + (Number(r.amountPaid) || 0), 0);
    const totalQty = logs.reduce((sum, r) => sum + (Number(r.quantity) || 0), 0);
    const avgUnitPrice = totalQty > 0 ? totalSpent / totalQty : null;

    // 1. Refill frequency (avg days between refills)
    let avgDaysBetweenRefills = null;
    let spanDays = 0;
    if (logs.length >= 2) {
      spanDays = U.daysBetween(logs[0].date, logs[logs.length - 1].date);
      avgDaysBetweenRefills = spanDays > 0 ? spanDays / (logs.length - 1) : 1;
    }

    // 2. Full-tank-to-full-tank mileage calculation
    const odoLogs = logs.filter((r) => r.odometer != null && !isNaN(Number(r.odometer)) && Number(r.odometer) > 0);
    const segments = [];
    let anchorIdx = -1;
    let totalSegDist = 0;
    let totalSegQty = 0;
    let totalSegSpend = 0;

    for (let i = 0; i < odoLogs.length; i++) {
      const entry = odoLogs[i];
      if (entry.fullTank !== false) {
        if (anchorIdx >= 0) {
          const prev = odoLogs[anchorIdx];
          const dist = Number(entry.odometer) - Number(prev.odometer);
          let segQty = 0;
          let segSpend = 0;
          for (let j = anchorIdx + 1; j <= i; j++) {
            segQty += Number(odoLogs[j].quantity) || 0;
            segSpend += Number(odoLogs[j].amountPaid) || 0;
          }
          if (dist > 0 && segQty > 0) {
            totalSegDist += dist;
            totalSegQty += segQty;
            totalSegSpend += segSpend;
            segments.push({
              fromDate: prev.date,
              toDate: entry.date,
              fromOdo: Number(prev.odometer),
              toOdo: Number(entry.odometer),
              distanceKm: dist,
              quantity: segQty,
              amountPaid: segSpend,
              mileage: dist / segQty,
              partialCount: i - anchorIdx - 1,
            });
          }
        }
        anchorIdx = i;
      }
    }

    const hasFullTankPair = segments.length > 0 && totalSegQty > 0;
    const realMileage = hasFullTankPair ? totalSegDist / totalSegQty : null;

    // 3. Actual monthly spend
    let actualMonthlySpend = null;
    if (logs.length >= 2 && avgDaysBetweenRefills > 0) {
      const avgSpendPerFill = totalSpent / logs.length;
      actualMonthlySpend = avgSpendPerFill * (30.4375 / Math.max(1, avgDaysBetweenRefills));
    } else if (logs.length === 1) {
      // Single fill: show that fill's spend (clearly annotated in UI as 1 entry)
      actualMonthlySpend = totalSpent;
    }

    // 4. Actual cost per km
    const distPerTrip = Number(commute.distanceKm) || 0;
    const tripsPerDay = Number(commute.tripsPerDay) || C.defaultTripsPerDay;
    const daysPerWeek = Number(commute.daysPerWeek) || C.defaultDaysPerWeek;
    const estMonthlyKm = distPerTrip * tripsPerDay * daysPerWeek * C.weeksPerMonth;

    let actualCostPerKm = null;
    if (hasFullTankPair && totalSegDist > 0) {
      actualCostPerKm = totalSegSpend / totalSegDist;
    } else if (actualMonthlySpend != null && estMonthlyKm > 0) {
      actualCostPerKm = actualMonthlySpend / estMonthlyKm;
    }

    // 5. Variance vs claimed mileage
    let variancePct = null;
    let varianceStatus = 'none';
    if (realMileage != null && claimedMileage > 0) {
      variancePct = ((realMileage - claimedMileage) / claimedMileage) * 100;
      if (variancePct <= -C.refill.mileageSevereDropPct) varianceStatus = 'severe';
      else if (variancePct <= -C.refill.mileageWarningDropPct) varianceStatus = 'warning';
      else if (variancePct >= C.refill.mileageBetterNoticePct) varianceStatus = 'better';
      else varianceStatus = 'normal';
    }

    // 6. Monthly spend chart series
    const monthBuckets = {};
    logs.forEach((r) => {
      const key = String(r.date || '').slice(0, 7); // YYYY-MM
      if (!key) return;
      if (!monthBuckets[key]) monthBuckets[key] = { key, spend: 0, qty: 0, count: 0 };
      monthBuckets[key].spend += Number(r.amountPaid) || 0;
      monthBuckets[key].qty += Number(r.quantity) || 0;
      monthBuckets[key].count += 1;
    });
    const monthlySeries = Object.values(monthBuckets)
      .sort((a, b) => a.key.localeCompare(b.key))
      .map((b) => {
        const [yr, mo] = b.key.split('-');
        const label = new Date(Number(yr), Number(mo) - 1, 1).toLocaleDateString('en-IN', { month: 'short', year: '2-digit' });
        return { ...b, label };
      });

    return {
      hasLogs: true,
      count: logs.length,
      unit,
      mileageUnit,
      claimedMileage,
      realMileage,
      hasFullTankPair,
      segments,
      avgDaysBetweenRefills,
      totalSpent,
      totalQty,
      actualMonthlySpend,
      actualCostPerKm,
      avgUnitPrice,
      variancePct,
      varianceStatus,
      monthlySeries,
      chronological: logs,
      spanDays,
    };
  }

  /**
   * Computes cost (₹) and CO2 (kg) for ANY mode on a given one-way distance & duration.
   * Used both for the user's current commute and for generating alternatives.
   */
  function calculateForMode(opts) {
    const settings = S.getSettings();
    const prices = settings.fuelPrices;
    const ef = settings.emissionFactors;
    const modeId = opts.mode;
    const mode = C.modes[modeId] || C.modes.petrol_car;

    const distanceKm = Math.max(0.1, Number(opts.distanceKm) || 0.1);
    const tripsPerDay = Number(opts.tripsPerDay) || C.defaultTripsPerDay;
    const daysPerWeek = Number(opts.daysPerWeek) || C.defaultDaysPerWeek;
    const tripsPerMonth = daysPerWeek * C.weeksPerMonth * tripsPerDay;
    const tripsPerYear = tripsPerMonth * C.monthsPerYear;
    const durationMin = opts.durationMin != null && opts.durationMin > 0
      ? Number(opts.durationMin)
      : (distanceKm / mode.avgSpeedKmh) * 60 + (mode.waitMinutes || 0);

    let costPerTrip = 0;
    let co2KgPerTrip = 0;
    let fuelUnitsPerTrip = 0;
    let fuelType = opts.fuelType || mode.fuelType || null;
    let mileageUsed = null;
    let dataSource = 'estimated';
    let costNote = '';
    let perStudent = null;

    if (mode.category === 'active') {
      costPerTrip = 0;
      co2KgPerTrip = 0;
      costNote = 'Zero fuel cost & zero emissions';
    } else if (mode.category === 'private_fuel' || mode.category === 'private_ev') {
      const pricePerUnit = Number(prices[fuelType]) || 0;
      const efPerUnit = Number(ef[fuelType]) || 0;
      const claimed = Number(opts.mileage) || mode.defaultMileage || 1;
      const effectiveMileage = opts.overrideMileage && opts.overrideMileage > 0 ? opts.overrideMileage : claimed;
      mileageUsed = effectiveMileage;
      dataSource = opts.overrideMileage ? 'actual' : 'estimated';

      fuelUnitsPerTrip = distanceKm / Math.max(0.5, effectiveMileage);
      costPerTrip = fuelUnitsPerTrip * pricePerUnit;
      co2KgPerTrip = fuelUnitsPerTrip * efPerUnit;

      // If refill logs provided an actual average unit price, prefer it when flagged actual
      if (opts.overrideUnitPrice && opts.overrideUnitPrice > 0) {
        costPerTrip = fuelUnitsPerTrip * opts.overrideUnitPrice;
      }
      costNote = `${effectiveMileage.toFixed(1)} ${mode.mileageUnit} @ ₹${(opts.overrideUnitPrice || pricePerUnit).toFixed(2)}/${mode.unit}`;
    } else if (modeId === 'school_bus') {
      const students = Math.max(1, Number(opts.studentsOnBus) || C.schoolBusDefaults.studentsPerBus);
      const busFuel = opts.fuelType || 'diesel';
      fuelType = busFuel;
      const busMileage = Number(opts.overrideMileage || opts.mileage) || C.schoolBusDefaults.defaultBusMileageKmPerL;
      mileageUsed = busMileage;
      dataSource = opts.overrideMileage ? 'actual' : 'estimated';

      const busPrice = Number(opts.overrideUnitPrice || prices[busFuel]) || 0;
      const busEf = Number(ef[busFuel]) || 0;
      const busFuelPerTrip = distanceKm / Math.max(0.5, busMileage);
      const busCostPerTrip = busFuelPerTrip * busPrice;
      const busCo2PerTrip = busFuelPerTrip * busEf;

      // Billing model: 'fee' (monthly fee per student) or 'fuel' (bus operating fuel split across students)
      const billing = opts.schoolBusBilling || 'fee';
      const monthlyFee = Number(opts.monthlyFeePerStudent) || C.schoolBusDefaults.defaultMonthlyFeePerStudent;

      if (billing === 'fee') {
        costPerTrip = monthlyFee / Math.max(1, tripsPerMonth);
        costNote = `₹${Math.round(monthlyFee)}/mo student fee (${students} students/bus)`;
      } else {
        costPerTrip = busCostPerTrip / students;
        costNote = `Bus fuel split across ${students} students (${busMileage.toFixed(1)} km/${C.fuelMeta[busFuel].unit})`;
      }

      // Per-student CO2 from actual bus fuel burn ÷ students!
      fuelUnitsPerTrip = busFuelPerTrip / students;
      co2KgPerTrip = busCo2PerTrip / students;

      // Separate-cars comparison for School Bus "Per Student" view
      const studentsPerCar = Math.max(1, Number(opts.studentsPerCar) || C.schoolBusDefaults.studentsPerCar);
      const carCount = Math.ceil(students / studentsPerCar);
      const carMileage = C.schoolBusDefaults.comparisonCarMileageKmPerL;
      const carFuel = C.schoolBusDefaults.comparisonCarFuel;
      const carPrice = Number(prices[carFuel]) || 0;
      const carEf = Number(ef[carFuel]) || 0;
      const oneCarFuelPerTrip = distanceKm / carMileage;
      const oneCarCostPerTrip = oneCarFuelPerTrip * carPrice;
      const oneCarCo2PerTrip = oneCarFuelPerTrip * carEf;
      const carCostPerStudentTrip = oneCarCostPerTrip / studentsPerCar;
      const carCo2PerStudentTrip = oneCarCo2PerTrip / studentsPerCar;

      const co2SavedPerStudentMonth = (carCo2PerStudentTrip - co2KgPerTrip) * tripsPerMonth;
      const costSavedPerStudentMonth = (carCostPerStudentTrip - costPerTrip) * tripsPerMonth;
      const totalBusFleetCo2SavedYear = (carCo2PerStudentTrip - co2KgPerTrip) * students * tripsPerYear;

      perStudent = {
        students,
        studentsPerCar,
        carsReplaced: Math.max(0, carCount - 1),
        carCount,
        busTotalCostTrip: busCostPerTrip,
        busTotalCo2Trip: busCo2PerTrip,
        busTotalFuelYear: busFuelPerTrip * tripsPerYear,
        busCostPerStudentMonth: costPerTrip * tripsPerMonth,
        busCo2PerStudentMonth: co2KgPerTrip * tripsPerMonth,
        busCo2PerStudentYear: co2KgPerTrip * tripsPerYear,
        carCostPerStudentMonth: carCostPerStudentTrip * tripsPerMonth,
        carCo2PerStudentMonth: carCo2PerStudentTrip * tripsPerMonth,
        carCo2PerStudentYear: carCo2PerStudentTrip * tripsPerYear,
        carTotalFleetCo2Year: oneCarCo2PerTrip * carCount * tripsPerYear,
        busTotalFleetCo2Year: busCo2PerTrip * tripsPerYear,
        co2SavedPerStudentMonth,
        costSavedPerStudentMonth,
        totalBusFleetCo2SavedYear,
        carMileage,
        carFuel,
      };
    } else {
      // Public / shared transit: city_bus, metro, auto_rickshaw, shared_cab
      const gPerPkm = Number(ef[modeId] != null ? ef[modeId] : C.defaultEmissionFactors[modeId]) || 0;
      co2KgPerTrip = (distanceKm * gPerPkm) / 1000;

      if (opts.fareType === 'pass' && Number(opts.monthlyPass) > 0) {
        costPerTrip = Number(opts.monthlyPass) / Math.max(1, tripsPerMonth);
        costNote = `Monthly pass ₹${Math.round(Number(opts.monthlyPass))}/mo`;
      } else if (Number(opts.farePerTrip) > 0) {
        costPerTrip = Number(opts.farePerTrip);
        costNote = `₹${costPerTrip.toFixed(0)} fare/trip`;
      } else {
        // Estimate fare from distance when generating alternatives
        const estFare = (mode.baseFareEstimate || 15) + distanceKm * (mode.farePerKmEstimate || 3);
        // If user takes many trips/mo and a pass exists & is cheaper, suggest pass
        if (mode.defaultMonthlyPass && tripsPerMonth * estFare > mode.defaultMonthlyPass && opts.autoPass !== false) {
          costPerTrip = mode.defaultMonthlyPass / Math.max(1, tripsPerMonth);
          costNote = `Est. monthly pass ₹${mode.defaultMonthlyPass}/mo`;
        } else {
          costPerTrip = Math.round(estFare);
          costNote = `Est. ₹${Math.round(estFare)}/trip`;
        }
      }
    }

    const costPerDay = costPerTrip * tripsPerDay;
    const costPerMonth = costPerTrip * tripsPerMonth;
    const costPerYear = costPerTrip * tripsPerYear;
    const co2KgPerDay = co2KgPerTrip * tripsPerDay;
    const co2KgPerMonth = co2KgPerTrip * tripsPerMonth;
    const co2KgPerYear = co2KgPerTrip * tripsPerYear;
    const gPerPkm = (co2KgPerTrip * 1000) / distanceKm;
    const ecoScore = computeEcoScore(gPerPkm);

    return {
      mode: modeId,
      modeLabel: mode.label,
      modeShortLabel: mode.shortLabel,
      icon: mode.icon,
      category: mode.category,
      fuelType,
      distanceKm,
      durationMin,
      tripsPerDay,
      daysPerWeek,
      tripsPerMonth,
      tripsPerYear,
      monthlyKm: distanceKm * tripsPerMonth,
      costPerTrip,
      costPerDay,
      costPerMonth,
      costPerYear,
      co2KgPerTrip,
      co2KgPerDay,
      co2KgPerMonth,
      co2KgPerYear,
      gPerPkm,
      fuelUnitsPerTrip,
      fuelLitresPerYear: fuelUnitsPerTrip * tripsPerYear,
      mileageUsed,
      dataSource,
      costNote,
      ecoScore,
      perStudent,
    };
  }

  function computeEcoScore(gPerPkm) {
    const worst = C.ecoScore.worstCaseGPerPkm;
    const raw = 100 * (1 - Math.max(0, Number(gPerPkm) || 0) / worst);
    return Math.round(U.clamp(raw, 5, 100));
  }

  function ecoBand(score) {
    if (score >= C.ecoScore.greenThreshold) return { key: 'green', label: 'Eco-Friendly', badgeClass: 'badge-green' };
    if (score >= C.ecoScore.amberThreshold) return { key: 'amber', label: 'Moderate', badgeClass: 'badge-amber' };
    return { key: 'red', label: 'High Impact', badgeClass: 'badge-red' };
  }

  /** Calculates full current metrics for a saved commute, incorporating refill logs if present. */
  function evaluateCommute(commute) {
    const refills = analyzeRefills(commute);
    const metrics = calculateForMode({
      mode: commute.mode,
      distanceKm: commute.distanceKm,
      durationMin: commute.durationMin,
      tripsPerDay: commute.tripsPerDay,
      daysPerWeek: commute.daysPerWeek,
      fuelType: commute.fuelType,
      mileage: commute.mileage,
      overrideMileage: refills.hasFullTankPair ? refills.realMileage : null,
      overrideUnitPrice: refills.hasLogs ? refills.avgUnitPrice : null,
      fareType: commute.fareType,
      farePerTrip: commute.farePerTrip,
      monthlyPass: commute.monthlyPass,
      schoolBusBilling: commute.schoolBusBilling,
      monthlyFeePerStudent: commute.monthlyFeePerStudent,
      studentsOnBus: commute.studentsOnBus,
      studentsPerCar: commute.studentsPerCar,
      autoPass: false,
    });
    return { metrics, refills };
  }

  /** Translates annual CO2 saved (kg) into intuitive plain-words impact metrics. */
  function computeEquivalencies(co2SavedKgYear, fuelSavedUnitsYear, fuelUnit) {
    const eq = C.equivalencies;
    const co2 = Math.max(0, Number(co2SavedKgYear) || 0);
    const treesPerYear = co2 / eq.kgCo2PerTreePerYear;
    const petrolLitresAvoided = fuelSavedUnitsYear != null && fuelSavedUnitsYear > 0 && fuelUnit === 'L'
      ? fuelSavedUnitsYear
      : co2 / eq.kgCo2PerLitrePetrolRef;
    const carKmAvoided = (co2 * 1000) / eq.petrolCarBaselineGPerKm;
    const phoneCharges = co2 / eq.smartphoneChargeKgCo2;
    return {
      treesPerYear,
      petrolLitresAvoided,
      carKmAvoided,
      phoneCharges,
    };
  }

  window.GR.emissions = {
    getFuelTypeForCommute,
    supportsRefills,
    analyzeRefills,
    calculateForMode,
    evaluateCommute,
    computeEcoScore,
    ecoBand,
    computeEquivalencies,
  };
})();
