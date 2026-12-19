/**
 * GreenRoute Daily — localStorage Persistence Layer
 * Stores commutes, refill/charging logs, editable fuel prices & emission
 * factors, priority slider weights, theme, and sustainable trip streak log.
 * Resilient to corrupted storage or private-browsing quota errors.
 */
(function () {
  window.GR = window.GR || {};
  const C = window.GR.CONFIG;
  const U = window.GR.utils;

  function buildDefaultState() {
    const cityKey = C.defaultCity;
    const preset = C.cityPresets[cityKey] || C.cityPresets.bengaluru;
    return {
      schemaVersion: C.schemaVersion,
      theme: 'light',
      activeCommuteId: null,
      weights: { ...C.defaultWeights },
      settings: {
        city: cityKey,
        fuelPrices: {
          petrol: preset.petrol,
          diesel: preset.diesel,
          cng: preset.cng,
          electricity: preset.electricity,
        },
        pricesLastUpdated: new Date().toISOString(),
        emissionFactors: { ...C.defaultEmissionFactors },
        factorsLastUpdated: new Date().toISOString(),
      },
      commutes: [],
      refills: [],
      // Array of ISO date strings 'YYYY-MM-DD' when user took a sustainable trip
      greenTripDates: [],
      // Last detected or selected user location { lat, lng, label, accuracy, updatedAt }
      lastLocation: null,
    };
  }

  let memoryState = null;

  function readState() {
    if (memoryState) return memoryState;
    try {
      const raw = localStorage.getItem(C.storageKey);
      if (!raw) {
        memoryState = buildDefaultState();
        return memoryState;
      }
      const parsed = JSON.parse(raw);
      const base = buildDefaultState();
      memoryState = {
        ...base,
        ...parsed,
        weights: { ...base.weights, ...(parsed.weights || {}) },
        settings: {
          ...base.settings,
          ...(parsed.settings || {}),
          fuelPrices: {
            ...base.settings.fuelPrices,
            ...((parsed.settings && parsed.settings.fuelPrices) || {}),
          },
          emissionFactors: {
            ...base.settings.emissionFactors,
            ...((parsed.settings && parsed.settings.emissionFactors) || {}),
          },
        },
        commutes: Array.isArray(parsed.commutes) ? parsed.commutes : [],
        refills: Array.isArray(parsed.refills) ? parsed.refills : [],
        greenTripDates: Array.isArray(parsed.greenTripDates) ? parsed.greenTripDates : [],
      };
      return memoryState;
    } catch (err) {
      console.warn('[GreenRoute] Could not read localStorage; using fresh state.', err);
      memoryState = buildDefaultState();
      return memoryState;
    }
  }

  function writeState(next) {
    memoryState = next;
    try {
      localStorage.setItem(C.storageKey, JSON.stringify(next));
      return true;
    } catch (err) {
      console.warn('[GreenRoute] Could not persist to localStorage.', err);
      U.toast('Storage full or blocked — changes kept for this session only.', 'warn');
      return false;
    }
  }

  const S = {
    getState: readState,

    saveState(next) {
      return writeState(next);
    },

    getTheme() {
      return readState().theme || 'light';
    },

    setTheme(theme) {
      const s = readState();
      s.theme = theme === 'dark' ? 'dark' : 'light';
      writeState(s);
    },

    getSettings() {
      return readState().settings;
    },

    updateFuelPrices(city, fuelPrices) {
      const s = readState();
      s.settings.city = city;
      s.settings.fuelPrices = {
        petrol: Math.max(0, Number(fuelPrices.petrol) || 0),
        diesel: Math.max(0, Number(fuelPrices.diesel) || 0),
        cng: Math.max(0, Number(fuelPrices.cng) || 0),
        electricity: Math.max(0, Number(fuelPrices.electricity) || 0),
      };
      s.settings.pricesLastUpdated = new Date().toISOString();
      writeState(s);
      return s.settings;
    },

    updateEmissionFactors(factors) {
      const s = readState();
      const next = { ...C.defaultEmissionFactors };
      Object.keys(next).forEach((k) => {
        if (factors[k] !== undefined && factors[k] !== '' && !isNaN(Number(factors[k]))) {
          next[k] = Math.max(0, Number(factors[k]));
        }
      });
      s.settings.emissionFactors = next;
      s.settings.factorsLastUpdated = new Date().toISOString();
      writeState(s);
      return s.settings;
    },

    resetEmissionFactors() {
      const s = readState();
      s.settings.emissionFactors = { ...C.defaultEmissionFactors };
      s.settings.factorsLastUpdated = new Date().toISOString();
      writeState(s);
      return s.settings;
    },

    getWeights() {
      return { ...readState().weights };
    },

    setWeights(weights) {
      const s = readState();
      s.weights = {
        time: U.clamp(Number(weights.time) || 0, 0, 100),
        cost: U.clamp(Number(weights.cost) || 0, 0, 100),
        planet: U.clamp(Number(weights.planet) || 0, 0, 100),
      };
      writeState(s);
    },

    // ── Commutes ─────────────────────────────────────────────────────────────
    getCommutes() {
      return readState().commutes;
    },

    getCommute(id) {
      return readState().commutes.find((c) => c.id === id) || null;
    },

    getActiveCommuteId() {
      const s = readState();
      if (s.activeCommuteId && s.commutes.some((c) => c.id === s.activeCommuteId)) {
        return s.activeCommuteId;
      }
      return s.commutes.length ? s.commutes[0].id : null;
    },

    setActiveCommuteId(id) {
      const s = readState();
      s.activeCommuteId = id;
      writeState(s);
    },

    upsertCommute(commute) {
      const s = readState();
      const idx = s.commutes.findIndex((c) => c.id === commute.id);
      const record = {
        ...commute,
        id: commute.id || U.uid('com'),
        updatedAt: new Date().toISOString(),
        createdAt: commute.createdAt || new Date().toISOString(),
      };
      if (idx >= 0) s.commutes[idx] = record;
      else s.commutes.unshift(record);
      s.activeCommuteId = record.id;
      writeState(s);
      return record;
    },

    deleteCommute(id) {
      const s = readState();
      s.commutes = s.commutes.filter((c) => c.id !== id);
      s.refills = s.refills.filter((r) => r.commuteId !== id);
      if (s.activeCommuteId === id) {
        s.activeCommuteId = s.commutes.length ? s.commutes[0].id : null;
      }
      writeState(s);
    },

    // ── Refills / Charging Logs ──────────────────────────────────────────────
    getRefills(commuteId) {
      const list = readState().refills;
      const filtered = commuteId ? list.filter((r) => r.commuteId === commuteId) : list;
      return filtered.slice().sort((a, b) => new Date(b.date) - new Date(a.date));
    },

    upsertRefill(entry) {
      const s = readState();
      const record = {
        id: entry.id || U.uid('ref'),
        commuteId: entry.commuteId,
        date: entry.date,
        quantity: Number(entry.quantity) || 0,
        amountPaid: Number(entry.amountPaid) || 0,
        odometer: entry.odometer !== '' && entry.odometer != null ? Number(entry.odometer) : null,
        fullTank: entry.fullTank !== false,
        notes: (entry.notes || '').trim(),
      };
      const idx = s.refills.findIndex((r) => r.id === record.id);
      if (idx >= 0) s.refills[idx] = record;
      else s.refills.push(record);
      writeState(s);
      return record;
    },

    deleteRefill(id) {
      const s = readState();
      s.refills = s.refills.filter((r) => r.id !== id);
      writeState(s);
    },

    // ── Sustainable Trip Streak ──────────────────────────────────────────────
    getGreenTripDates() {
      return Array.from(new Set(readState().greenTripDates)).sort();
    },

    toggleGreenTripToday() {
      const s = readState();
      const today = U.todayISO();
      const set = new Set(s.greenTripDates);
      let added = false;
      if (set.has(today)) {
        set.delete(today);
      } else {
        set.add(today);
        added = true;
      }
      s.greenTripDates = Array.from(set).sort();
      writeState(s);
      return { added, streak: S.getStreak() };
    },

    hasGreenTripToday() {
      return readState().greenTripDates.includes(U.todayISO());
    },

    getStreak() {
      const dates = new Set(readState().greenTripDates);
      if (!dates.size) return 0;
      let streak = 0;
      const cursor = new Date();
      cursor.setHours(12, 0, 0, 0);
      const pad = (x) => String(x).padStart(2, '0');
      const toISO = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

      // If today isn't logged yet, allow counting consecutive days up to yesterday
      if (!dates.has(toISO(cursor))) {
        cursor.setDate(cursor.getDate() - 1);
      }
      while (dates.has(toISO(cursor))) {
        streak++;
        cursor.setDate(cursor.getDate() - 1);
      }
      return streak;
    },

    // ── Export / Import / Reset ──────────────────────────────────────────────
    exportJSON() {
      return JSON.stringify(readState(), null, 2);
    },

    importJSON(raw) {
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.commutes)) {
        throw new Error('Invalid GreenRoute backup file.');
      }
      memoryState = null;
      writeState({
        ...buildDefaultState(),
        ...parsed,
      });
      return readState();
    },

    clearAll() {
      memoryState = buildDefaultState();
      writeState(memoryState);
      return memoryState;
    },

    getLastLocation() {
      const loc = readState().lastLocation;
      if (loc && typeof loc.lat === 'number' && typeof loc.lng === 'number') return loc;
      return null;
    },

    setLastLocation(loc) {
      if (!loc || isNaN(Number(loc.lat)) || isNaN(Number(loc.lng))) return null;
      const s = readState();
      s.lastLocation = {
        lat: Number(loc.lat),
        lng: Number(loc.lng),
        label: loc.label || 'Your location',
        accuracy: loc.accuracy != null ? Number(loc.accuracy) : null,
        source: loc.source || 'gps',
        updatedAt: new Date().toISOString(),
      };
      writeState(s);
      return s.lastLocation;
    },
  };

  window.GR.storage = S;
})();
