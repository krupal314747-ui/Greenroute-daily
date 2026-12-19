/**
 * GreenRoute Daily — Alternative Route & Mode Suggestion Engine
 * Generates:
 *   (a) Other practical modes for the same route distance
 *   (b) OSRM alternative routes (alternatives=true) for the current mode
 * Ranks every option with a live weighted score driven by the 3 sliders:
 *   "I care about: Time / Cost / Planet"
 * Assigns badges: "Cheapest", "Greenest", "Best balance".
 * Honestly flags when the user's current commute is already the best choice.
 */
(function () {
  window.GR = window.GR || {};
  const C = window.GR.CONFIG;
  const U = window.GR.utils;
  const E = window.GR.emissions;

  function chooseCandidateModes(commute) {
    const d = Number(commute.distanceKm) || 0;
    const current = commute.mode;
    const list = [];

    if (current === 'school_bus') {
      // School-specific realistic alternatives on the same student pickup route
      list.push('school_bus_cng', 'school_bus_ev', 'carpool_parents', 'city_bus');
      return list;
    }

    if (d <= C.modeMaxRecommendedKm.walk) list.push('walk');
    if (d <= C.modeMaxRecommendedKm.cycle) list.push('cycle');
    if (d <= C.modeMaxRecommendedKm.ebike) list.push('ebike');
    if (d <= C.modeMaxRecommendedKm.ev_scooter) list.push('ev_scooter');
    list.push('metro', 'city_bus', 'shared_cab');

    if (d > 5) {
      list.push('cng_car', 'ev_car');
    }
    if (current === 'petrol_car' || current === 'diesel_car') {
      list.push('petrol_bike');
    }

    return Array.from(new Set(list)).filter((m) => m !== current);
  }

  function buildAlternativeOptions(commute, currentMetrics, osrmRoutes) {
    const options = [];
    const baseOpts = {
      distanceKm: commute.distanceKm,
      tripsPerDay: commute.tripsPerDay,
      daysPerWeek: commute.daysPerWeek,
    };

    // 0. Include the user's CURRENT commute so scoring & honesty check are 100% fair
    options.push({
      id: 'current',
      type: 'current',
      title: `Current: ${currentMetrics.modeLabel}`,
      subtitle: currentMetrics.costNote || 'Your current daily setup',
      mode: commute.mode,
      icon: currentMetrics.icon,
      isCurrent: true,
      metrics: currentMetrics,
      routePolyline: commute.polyline || null,
      tip: 'Your current saved commute',
    });

    // (a) Mode alternatives for the same route
    const candidateModes = chooseCandidateModes(commute);
    candidateModes.forEach((cand) => {
      if (cand === 'school_bus_cng') {
        const m = E.calculateForMode({
          ...baseOpts,
          mode: 'school_bus',
          fuelType: 'cng',
          mileage: 4.0,
          schoolBusBilling: 'fuel',
          studentsOnBus: commute.studentsOnBus || C.schoolBusDefaults.studentsPerBus,
        });
        options.push({
          id: 'alt_school_cng',
          type: 'mode',
          title: 'CNG School Bus',
          subtitle: 'Upgrade fleet fuel from diesel to CNG (per student)',
          mode: 'school_bus',
          fuelType: 'cng',
          icon: 'bus-school',
          metrics: m,
          tip: 'Lower tailpipe particulate pollution and ~20% cheaper fuel per km.',
        });
      } else if (cand === 'school_bus_ev') {
        const m = E.calculateForMode({
          ...baseOpts,
          mode: 'school_bus',
          fuelType: 'electricity',
          mileage: 0.9, // ~1.1 kWh/km for electric school bus
          schoolBusBilling: 'fuel',
          studentsOnBus: commute.studentsOnBus || C.schoolBusDefaults.studentsPerBus,
        });
        options.push({
          id: 'alt_school_ev',
          type: 'mode',
          title: 'Electric School Bus',
          subtitle: 'Zero tailpipe emissions bus (per student)',
          mode: 'school_bus',
          fuelType: 'electricity',
          icon: 'bus-school',
          metrics: m,
          tip: 'Best long-term student air quality; huge fuel savings per km.',
        });
      } else if (cand === 'carpool_parents') {
        const m = E.calculateForMode({
          ...baseOpts,
          mode: 'shared_cab',
          farePerTrip: Math.round(commute.distanceKm * 5.5),
        });
        options.push({
          id: 'alt_parent_carpool',
          type: 'mode',
          title: 'Parent Carpool (3 students/car)',
          subtitle: 'Shared drop-off for nearby families',
          mode: 'shared_cab',
          icon: 'users-car',
          metrics: m,
          tip: 'Better than solo cars, though still higher CO₂ than a full school bus.',
        });
      } else {
        const m = E.calculateForMode({
          ...baseOpts,
          mode: cand,
          autoPass: true,
        });
        const tips = {
          walk: `Burns ~${Math.round(commute.distanceKm * C.equivalencies.caloriesWalkPerKm * commute.tripsPerDay)} kcal/day with zero cost.`,
          cycle: `Burns ~${Math.round(commute.distanceKm * C.equivalencies.caloriesCyclePerKm * commute.tripsPerDay)} kcal/day and skips traffic.`,
          ebike: 'Pedal-assist keeps you fresh while costing under ₹0.15/km.',
          ev_scooter: 'Low running cost (~₹0.20/km) and zero tailpipe emissions.',
          metro: 'Predictable travel time insulated from peak-hour traffic.',
          city_bus: 'Monthly pass makes this one of the lowest-cost urban options.',
          shared_cab: 'Splits fuel & emissions across 2–3 riders without buying a vehicle.',
          cng_car: 'Cuts running cost significantly vs petrol while keeping car comfort.',
          ev_car: 'Ultra-low per-km charging cost and much lower lifecycle CO₂.',
          petrol_bike: 'Cuts solo car fuel use by ~65–70% and weaves through congestion.',
        };
        options.push({
          id: `alt_mode_${cand}`,
          type: 'mode',
          title: m.modeLabel,
          subtitle: m.costNote,
          mode: cand,
          icon: m.icon,
          metrics: m,
          tip: tips[cand] || 'Alternative mode on the same commute corridor.',
        });
      }
    });

    // (b) OSRM alternative routes (alternatives=true) on the user's current mode
    (osrmRoutes || []).forEach((rt, idx) => {
      if (idx === 0) return; // primary route already represented by current
      const distDiff = Math.abs(rt.distanceKm - commute.distanceKm);
      const timeDiff = Math.abs(rt.durationMin - (commute.durationMin || 0));
      if (distDiff < 0.15 && timeDiff < 2) return; // skip duplicate route
      const m = E.calculateForMode({
        ...baseOpts,
        mode: commute.mode,
        distanceKm: rt.distanceKm,
        durationMin: rt.durationMin,
        fuelType: commute.fuelType,
        mileage: commute.mileage,
        overrideMileage: currentMetrics.dataSource === 'actual' ? currentMetrics.mileageUsed : null,
        fareType: commute.fareType,
        farePerTrip: commute.farePerTrip,
        monthlyPass: commute.monthlyPass,
        schoolBusBilling: commute.schoolBusBilling,
        monthlyFeePerStudent: commute.monthlyFeePerStudent,
        studentsOnBus: commute.studentsOnBus,
      });
      options.push({
        id: `alt_route_${idx}`,
        type: 'route',
        title: `Alt Route ${idx} (${m.modeShortLabel})`,
        subtitle: `${rt.distanceKm.toFixed(1)} km via alternate road (${rt.distanceKm < commute.distanceKm ? `${(commute.distanceKm - rt.distanceKm).toFixed(1)} km shorter` : `+${(rt.distanceKm - commute.distanceKm).toFixed(1)} km`})`,
        mode: commute.mode,
        icon: 'route',
        metrics: m,
        routePolyline: rt.polyline,
        tip: 'Same vehicle/mode via an alternate OSRM road route — click to preview on map.',
      });
    });

    return options;
  }

  /**
   * Computes normalized 0–100 weighted scores and assigns badges:
   *   - "Cheapest" (lowest cost/month)
   *   - "Greenest" (lowest CO2/month)
   *   - "Best balance" (highest weighted score given current sliders)
   */
  function rankAlternatives(options, weights, currentMetrics) {
    const wTime = Math.max(0, Number(weights.time) || 0);
    const wCost = Math.max(0, Number(weights.cost) || 0);
    const wPlanet = Math.max(0, Number(weights.planet) || 0);
    const wSum = wTime + wCost + wPlanet || 1;
    const nt = wTime / wSum;
    const nc = wCost / wSum;
    const np = wPlanet / wSum;

    const times = options.map((o) => o.metrics.durationMin);
    const costs = options.map((o) => o.metrics.costPerMonth);
    const co2s = options.map((o) => o.metrics.co2KgPerMonth);

    const minT = Math.min(...times), maxT = Math.max(...times);
    const minC = Math.min(...costs), maxC = Math.max(...costs);
    const minE = Math.min(...co2s),  maxE = Math.max(...co2s);

    const norm = (val, min, max) => (max - min < 0.001 ? 100 : ((max - val) / (max - min)) * 100);

    const scored = options.map((o) => {
      const sTime = norm(o.metrics.durationMin, minT, maxT);
      const sCost = norm(o.metrics.costPerMonth, minC, maxC);
      const sPlanet = norm(o.metrics.co2KgPerMonth, minE, maxE);
      const score = Math.round(nt * sTime + nc * sCost + np * sPlanet);

      const savesMoneyMonth = currentMetrics.costPerMonth - o.metrics.costPerMonth;
      const savesCo2Month = currentMetrics.co2KgPerMonth - o.metrics.co2KgPerMonth;
      const timeDiffMin = Math.round(o.metrics.durationMin - currentMetrics.durationMin);

      return {
        ...o,
        scores: { time: Math.round(sTime), cost: Math.round(sCost), planet: Math.round(sPlanet) },
        weightedScore: score,
        savesMoneyMonth,
        savesMoneyYear: savesMoneyMonth * C.monthsPerYear,
        savesCo2Month,
        savesCo2Year: savesCo2Month * C.monthsPerYear,
        timeDiffMin,
        badges: [],
      };
    });

    // Sort highest score first; tie-break by lower CO2 then lower cost
    scored.sort((a, b) => {
      if (b.weightedScore !== a.weightedScore) return b.weightedScore - a.weightedScore;
      if (a.metrics.co2KgPerMonth !== b.metrics.co2KgPerMonth) return a.metrics.co2KgPerMonth - b.metrics.co2KgPerMonth;
      return a.metrics.costPerMonth - b.metrics.costPerMonth;
    });

    // Assign badges (Cheapest, Greenest, Best balance)
    const cheapest = scored.reduce((best, cur) => (cur.metrics.costPerMonth < best.metrics.costPerMonth ? cur : best), scored[0]);
    const greenest = scored.reduce((best, cur) => {
      if (cur.metrics.co2KgPerMonth < best.metrics.co2KgPerMonth - 0.01) return cur;
      if (Math.abs(cur.metrics.co2KgPerMonth - best.metrics.co2KgPerMonth) <= 0.01 && cur.metrics.costPerMonth < best.metrics.costPerMonth) return cur;
      return best;
    }, scored[0]);
    const bestBalance = scored[0];

    if (cheapest) cheapest.badges.push('Cheapest');
    if (greenest) greenest.badges.push('Greenest');
    if (bestBalance) bestBalance.badges.push('Best balance');

    const currentRankIdx = scored.findIndex((o) => o.isCurrent);
    const currentIsBest = currentRankIdx === 0;
    const nonCurrent = scored.filter((o) => !o.isCurrent);

    // Top 3 recommendations = top non-current alternatives that are better on cost OR planet OR score
    const top3 = nonCurrent.slice(0, 3);

    // Maximum realistic potential savings (pick best balance if it saves, else highest combined win)
    const maxMoneyAlt = nonCurrent.reduce((b, c) => (c.savesMoneyMonth > b.savesMoneyMonth ? c : b), nonCurrent[0] || null);
    const maxCo2Alt = nonCurrent.reduce((b, c) => (c.savesCo2Month > b.savesCo2Month ? c : b), nonCurrent[0] || null);

    // Hero recommendation = top-ranked non-current that beats current, or null if current truly wins
    const heroPick = currentIsBest ? null : bestBalance;

    return {
      ranked: scored,
      top3,
      currentIsBest,
      currentRank: currentRankIdx + 1,
      cheapest,
      greenest,
      bestBalance,
      heroPick,
      maxMoneyAlt,
      maxCo2Alt,
      normalizedWeights: {
        time: Math.round(nt * 100),
        cost: Math.round(nc * 100),
        planet: Math.round(np * 100),
      },
    };
  }

  window.GR.alternatives = {
    buildAlternativeOptions,
    rankAlternatives,
  };
})();
