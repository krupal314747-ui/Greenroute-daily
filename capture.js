/**
 * GreenRoute Daily — Route Capture & Vehicle/Mode Profile (Features 1 & 2)
 * 3 Capture Ways:
 *   a) Live Tracking (navigator.geolocation.watchPosition + "Mark stop")
 *   b) Manual Builder (Nominatim autocomplete, click-on-map, drag-to-reorder, OSRM)
 *   c) Demo Mode (loads 3 pre-built sample commutes)
 */
(function () {
  window.GR = window.GR || {};
  const C = window.GR.CONFIG;
  const U = window.GR.utils;
  const S = window.GR.storage;
  const R = window.GR.routing;
  const I = window.GR.icon;

  // Ephemeral editor state preserved across sub-tab switches
  let editor = null;
  let captureMap = null;
  let routeLayer = null;
  let userMarker = null;
  let userLoc = null;
  let watchId = null;
  let timerInterval = null;
  let simInterval = null;
  let outsideClickHandler = null;

  function stopTrackingTimers() {
    if (watchId != null && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchId);
      watchId = null;
    }
    if (timerInterval != null) {
      clearInterval(timerInterval);
      timerInterval = null;
    }
    if (simInterval != null) {
      clearInterval(simInterval);
      simInterval = null;
    }
  }

  function makeFreshEditor(existing) {
    if (existing) {
      const m = C.modes[existing.mode] || C.modes.petrol_bike;
      return {
        id: existing.id,
        isEdit: true,
        tab: 'manual',
        name: existing.name || '',
        mode: existing.mode || 'petrol_bike',
        fuelType: existing.fuelType || m.fuelType || 'petrol',
        mileage: existing.mileage != null ? existing.mileage : (m.defaultMileage || ''),
        fareType: existing.fareType || 'trip',
        farePerTrip: existing.farePerTrip != null ? existing.farePerTrip : (m.defaultFarePerTrip || ''),
        monthlyPass: existing.monthlyPass != null ? existing.monthlyPass : (m.defaultMonthlyPass || ''),
        schoolBusBilling: existing.schoolBusBilling || 'fee',
        monthlyFeePerStudent: existing.monthlyFeePerStudent != null ? existing.monthlyFeePerStudent : C.schoolBusDefaults.defaultMonthlyFeePerStudent,
        studentsOnBus: existing.studentsOnBus != null ? existing.studentsOnBus : C.schoolBusDefaults.studentsPerBus,
        studentsPerCar: existing.studentsPerCar != null ? existing.studentsPerCar : C.schoolBusDefaults.studentsPerCar,
        daysPerWeek: existing.daysPerWeek || C.defaultDaysPerWeek,
        tripsPerDay: existing.tripsPerDay || C.defaultTripsPerDay,
        departureTime: existing.departureTime || '08:30',
        distanceKm: Number(existing.distanceKm) || 0,
        durationMin: Number(existing.durationMin) || 0,
        stops: (existing.stops || []).map((s) => ({ ...s })),
        polyline: (existing.polyline || []).map((p) => [p[0], p[1]]),
        routeSource: existing.routeSource || 'manual',
        fallbackWarning: null,
        mapClickMode: 'stop',
        tracking: { active: false, startedAt: null, elapsedSec: 0, points: [], accuracy: null, status: '' },
        createdAt: existing.createdAt,
        isDemo: existing.isDemo || false,
      };
    }
    return {
      id: null,
      isEdit: false,
      tab: 'manual',
      name: '',
      mode: 'petrol_bike',
      fuelType: 'petrol',
      mileage: C.modes.petrol_bike.defaultMileage,
      fareType: 'trip',
      farePerTrip: '',
      monthlyPass: '',
      schoolBusBilling: 'fee',
      monthlyFeePerStudent: C.schoolBusDefaults.defaultMonthlyFeePerStudent,
      studentsOnBus: C.schoolBusDefaults.studentsPerBus,
      studentsPerCar: C.schoolBusDefaults.studentsPerCar,
      daysPerWeek: C.defaultDaysPerWeek,
      tripsPerDay: C.defaultTripsPerDay,
      departureTime: '08:30',
      distanceKm: 0,
      durationMin: 0,
      stops: [],
      polyline: [],
      routeSource: 'manual',
      fallbackWarning: null,
      mapClickMode: 'start',
      tracking: { active: false, startedAt: null, elapsedSec: 0, points: [], accuracy: null, status: '' },
    };
  }

  function formatClock(sec) {
    const s = Math.max(0, Math.floor(sec));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const rem = s % 60;
    const pad = (x) => String(x).padStart(2, '0');
    return h > 0 ? `${h}:${pad(m)}:${pad(rem)}` : `${pad(m)}:${pad(rem)}`;
  }

  function cleanup() {
    stopTrackingTimers();
    if (captureMap && typeof captureMap.remove === 'function') {
      captureMap.remove();
    }
    if (outsideClickHandler) {
      document.removeEventListener('click', outsideClickHandler);
      outsideClickHandler = null;
    }
    captureMap = null;
    routeLayer = null;
    userMarker = null;
  }

  function renderModeProfileFields(ed) {
    const mode = C.modes[ed.mode] || C.modes.petrol_bike;
    if (mode.category === 'active') {
      return `<div class="alert alert-ok">
        ${I('sparkles', 18)}
        <div><strong>Zero fuel, zero CO₂!</strong> Active commutes cost ₹0 per trip and improve your Eco Score to 100.</div>
      </div>`;
    }

    if (mode.category === 'private_fuel' || mode.category === 'private_ev') {
      const fm = C.fuelMeta[mode.fuelType] || C.fuelMeta.petrol;
      return `<div class="grid grid-2">
        <div class="field">
          <label for="edMileage">Claimed mileage (${fm.mileageUnit})</label>
          <div class="input-group">
            <input id="edMileage" class="input" type="number" step="0.1" min="0.5" max="300" value="${U.escapeHtml(ed.mileage)}" placeholder="e.g. ${mode.defaultMileage}" />
            <span class="input-addon">${fm.mileageUnit}</span>
          </div>
          <span class="field-hint">We compare this with real-world mileage from your Refill Log.</span>
        </div>
        <div class="field">
          <label>Fuel / energy type</label>
          <div class="input" style="display:flex;align-items:center;gap:8px;background:var(--bg-subtle)">
            ${I(mode.fuelType === 'electricity' ? 'zap' : 'droplet', 17)}
            <strong>${fm.label}</strong>
            <span class="muted text-xs" style="margin-left:auto">₹${(S.getSettings().fuelPrices[mode.fuelType] || 0).toFixed(2)}/${fm.unit}</span>
          </div>
          <span class="field-hint"><a href="#settings">Update local price in Settings</a></span>
        </div>
      </div>`;
    }

    if (mode.id === 'school_bus') {
      const busFuel = ed.fuelType || 'diesel';
      const fm = C.fuelMeta[busFuel] || C.fuelMeta.diesel;
      return `<div class="stack-md">
        <div class="grid grid-2">
          <div class="field">
            <label for="edBusBilling">Cost model</label>
            <select id="edBusBilling" class="select">
              <option value="fee" ${ed.schoolBusBilling === 'fee' ? 'selected' : ''}>Monthly fee per student (₹/month)</option>
              <option value="fuel" ${ed.schoolBusBilling === 'fuel' ? 'selected' : ''}>Bus fuel split across students</option>
            </select>
          </div>
          <div class="field">
            <label for="edBusFuel">Bus fuel type</label>
            <select id="edBusFuel" class="select">
              <option value="diesel" ${busFuel === 'diesel' ? 'selected' : ''}>Diesel</option>
              <option value="cng" ${busFuel === 'cng' ? 'selected' : ''}>CNG</option>
              <option value="electricity" ${busFuel === 'electricity' ? 'selected' : ''}>Electric (EV Bus)</option>
            </select>
          </div>
        </div>
        <div class="grid grid-3">
          <div class="field">
            <label for="edMonthlyFee">Fee per student (₹/mo)</label>
            <div class="input-group">
              <input id="edMonthlyFee" class="input" type="number" min="0" step="50" value="${U.escapeHtml(ed.monthlyFeePerStudent)}" />
              <span class="input-addon">₹/mo</span>
            </div>
          </div>
          <div class="field">
            <label for="edBusStudents">Students on bus</label>
            <input id="edBusStudents" class="input" type="number" min="1" max="120" value="${U.escapeHtml(ed.studentsOnBus)}" />
          </div>
          <div class="field">
            <label for="edMileage">Bus mileage (${fm.mileageUnit})</label>
            <div class="input-group">
              <input id="edMileage" class="input" type="number" min="0.5" max="30" step="0.1" value="${U.escapeHtml(ed.mileage || C.schoolBusDefaults.defaultBusMileageKmPerL)}" />
              <span class="input-addon">${fm.mileageUnit}</span>
            </div>
            <span class="field-hint">Used for per-student CO₂ calculation.</span>
          </div>
        </div>
      </div>`;
    }

    // Public / shared transit: city_bus, metro, auto_rickshaw, shared_cab
    return `<div class="grid grid-2">
      <div class="field">
        <label for="edFareType">Pricing type</label>
        <select id="edFareType" class="select">
          <option value="trip" ${ed.fareType === 'trip' ? 'selected' : ''}>Single-trip fare (₹)</option>
          <option value="pass" ${ed.fareType === 'pass' ? 'selected' : ''}>Monthly pass (₹/month)</option>
        </select>
      </div>
      ${ed.fareType === 'pass'
        ? `<div class="field">
            <label for="edMonthlyPass">Monthly pass cost (₹/month)</label>
            <div class="input-group">
              <input id="edMonthlyPass" class="input" type="number" min="0" step="10" value="${U.escapeHtml(ed.monthlyPass || mode.defaultMonthlyPass || '')}" placeholder="e.g. ${mode.defaultMonthlyPass || 1200}" />
              <span class="input-addon">₹/mo</span>
            </div>
          </div>`
        : `<div class="field">
            <label for="edFareTrip">Fare per one-way trip (₹)</label>
            <div class="input-group">
              <input id="edFareTrip" class="input" type="number" min="0" step="1" value="${U.escapeHtml(ed.farePerTrip || mode.defaultFarePerTrip || '')}" placeholder="e.g. ${mode.defaultFarePerTrip || 30}" />
              <span class="input-addon">₹/trip</span>
            </div>
            <span class="field-hint">Leave blank to auto-estimate from distance.</span>
          </div>`}
    </div>`;
  }

  function renderStopsList(ed) {
    if (!ed.stops.length) {
      return `<div class="card-subtle muted text-sm" style="text-align:center">
        No stops added yet. Search a place above or click directly on the map to add Start, Stops, and Destination.
      </div>`;
    }
    return `<ul class="stops-list" id="stopsList" aria-label="Ordered list of stops (drag to reorder or use arrows)">
      ${ed.stops.map((s, idx) => {
        const isFirst = idx === 0;
        const isLast = idx === ed.stops.length - 1 && ed.stops.length > 1;
        const cls = isFirst ? 'start' : isLast ? 'end' : '';
        const lbl = isFirst ? 'S' : isLast ? 'E' : String(idx);
        const roleLabel = isFirst ? 'Start' : isLast ? 'Destination' : `Stop ${idx}`;
        return `<li class="stop-item" draggable="true" data-index="${idx}">
          <span class="muted" title="Drag to reorder" aria-hidden="true">${I('grip', 16)}</span>
          <span class="stop-num ${cls}">${lbl}</span>
          <div class="stop-info">
            <div class="stop-name">${U.escapeHtml(s.name || roleLabel)}</div>
            <div class="stop-coords">${roleLabel} • ${Number(s.lat).toFixed(4)}, ${Number(s.lng).toFixed(4)}</div>
          </div>
          <div class="row-nowrap" style="gap:4px">
            <button type="button" class="btn btn-ghost btn-icon-sm" data-move="up" data-index="${idx}" aria-label="Move stop up" ${idx === 0 ? 'disabled' : ''}>${I('arrowUp', 16)}</button>
            <button type="button" class="btn btn-ghost btn-icon-sm" data-move="down" data-index="${idx}" aria-label="Move stop down" ${idx === ed.stops.length - 1 ? 'disabled' : ''}>${I('arrowDown', 16)}</button>
            <button type="button" class="btn btn-ghost btn-icon-sm" data-remove-stop="${idx}" aria-label="Remove stop ${U.escapeHtml(s.name)}">${I('x', 16)}</button>
          </div>
        </li>`;
      }).join('')}
    </ul>`;
  }

  function render(container, params) {
    cleanup();
    const editId = params && params.editId;
    if (editId) {
      const existing = S.getCommute(editId);
      editor = makeFreshEditor(existing);
    } else if (!editor || editor.isEdit) {
      editor = makeFreshEditor(null);
      if (params && params.tab) editor.tab = params.tab;
    } else if (params && params.tab) {
      editor.tab = params.tab;
    }

    drawView(container);
  }

  function drawView(container) {
    const ed = editor;
    const mode = C.modes[ed.mode] || C.modes.petrol_bike;

    container.innerHTML = `<div class="view-enter stack-lg">
      <div class="page-header">
        <div>
          <h1 class="page-title">${ed.isEdit ? 'Edit Saved Commute' : 'Capture a Daily Route'}</h1>
          <p class="page-subtitle">Track live with GPS, build manually on the map, or load the 3 instant demo commutes.</p>
        </div>
        <button type="button" class="btn btn-soft" id="btnQuickDemoTop">
          ${I('sparkles', 18)} Try demo (3 routes)
        </button>
      </div>

      <!-- Capture Method Tabs -->
      <div class="tabs" role="tablist" aria-label="Route capture method">
        <button type="button" role="tab" class="tab-btn ${ed.tab === 'manual' ? 'active' : ''}" aria-selected="${ed.tab === 'manual'}" data-tab="manual">
          ${I('mapPin', 17)} <span>Manual builder</span>
        </button>
        <button type="button" role="tab" class="tab-btn ${ed.tab === 'live' ? 'active' : ''}" aria-selected="${ed.tab === 'live'}" data-tab="live">
          ${I('navigate', 17)} <span>Live tracking</span>
        </button>
        <button type="button" role="tab" class="tab-btn ${ed.tab === 'demo' ? 'active' : ''}" aria-selected="${ed.tab === 'demo'}" data-tab="demo">
          ${I('sparkles', 17)} <span>Try demo</span>
        </button>
      </div>

      ${ed.tab === 'demo' ? renderDemoTab() : `
        <!-- Map & Capture Controls -->
        <section class="card stack-md">
          ${ed.tab === 'live' ? renderLiveControls(ed) : renderManualControls(ed)}

          <div class="map-box-wrap">
            <div class="map-box" id="captureMap" aria-label="Interactive route map"></div>
            <div class="map-float-tools">
              <button type="button" class="map-float-btn" id="btnLocateMap" title="Center map on your current GPS location">
                ${I('navigate', 15)} <span>My location</span>
              </button>
              ${ed.tab === 'manual' ? `<button type="button" class="map-float-btn" id="btnOpenSearchModalFloat" title="Search any city, area, school, station or pincode">
                ${I('search', 15)} <span>Find place</span>
              </button>` : ''}
            </div>
          </div>

          <div id="routeStatusArea">
            ${ed.fallbackWarning ? `<div class="alert alert-warn">${I('wifiOff', 18)}<div>${U.escapeHtml(ed.fallbackWarning)}</div></div>` : ''}
          </div>

          <div class="grid grid-3">
            <div class="kpi-card">
              <span class="kpi-label">One-way distance</span>
              <span class="kpi-value font-mono" id="edDistDisplay">${ed.distanceKm > 0 ? U.formatDistance(ed.distanceKm) : '—'}</span>
              <span class="kpi-note">${ed.routeSource === 'fallback' ? 'Straight-line × 1.3' : ed.routeSource === 'gps' ? 'GPS recorded' : ed.routeSource === 'osrm' ? 'OSRM road route' : 'Add ≥2 stops'}</span>
            </div>
            <div class="kpi-card">
              <span class="kpi-label">Est. duration</span>
              <span class="kpi-value font-mono" id="edDurDisplay">${ed.durationMin > 0 ? U.formatDuration(ed.durationMin) : '—'}</span>
              <span class="kpi-note" id="edDurNote">For ${U.escapeHtml(mode.shortLabel)}</span>
            </div>
            <div class="kpi-card">
              <span class="kpi-label">Stops captured</span>
              <span class="kpi-value font-mono" id="edStopCount">${ed.stops.length}</span>
              <span class="kpi-note">${ed.stops.length >= 2 ? 'Ready to analyse' : 'Need start & destination'}</span>
            </div>
          </div>

          <div>
            <div class="row-between" style="margin-bottom:8px">
              <strong class="text-sm">Ordered stops (drag to reorder)</strong>
              <div class="row">
                ${ed.tab === 'manual' && ed.stops.length >= 2 ? `<button type="button" class="btn btn-secondary btn-sm" id="btnRecalcRoute">${I('refresh', 15)} Recalculate route</button>` : ''}
                ${ed.stops.length ? `<button type="button" class="btn btn-ghost btn-sm" id="btnClearStops">${I('trash', 15)} Clear stops</button>` : ''}
              </div>
            </div>
            <div id="stopsListWrap">${renderStopsList(ed)}</div>
          </div>
        </section>

        <!-- Saved Commute Form + Vehicle/Mode Profile -->
        <form class="card stack-lg" id="commuteForm" novalidate>
          <div>
            <h2 class="section-title">${I('edit', 18)} Commute Details</h2>
            <div class="grid grid-3">
              <div class="field" style="grid-column: span 1">
                <label for="edName">Commute name *</label>
                <input id="edName" class="input" type="text" required value="${U.escapeHtml(ed.name)}" placeholder="e.g. Home to Office" />
              </div>
              <div class="field">
                <label for="edDays">Days per week *</label>
                <select id="edDays" class="select">
                  ${[1, 2, 3, 4, 5, 6, 7].map((d) => `<option value="${d}" ${Number(ed.daysPerWeek) === d ? 'selected' : ''}>${d} day${d > 1 ? 's' : ''} / week</option>`).join('')}
                </select>
              </div>
              <div class="field">
                <label for="edTime">Usual departure time</label>
                <input id="edTime" class="input" type="time" value="${U.escapeHtml(ed.departureTime)}" />
              </div>
            </div>
            <div class="grid grid-3" style="margin-top:12px">
              <div class="field">
                <label for="edTripsPerDay">Trips per day</label>
                <select id="edTripsPerDay" class="select">
                  <option value="2" ${Number(ed.tripsPerDay) === 2 ? 'selected' : ''}>Round-trip (2 trips/day)</option>
                  <option value="1" ${Number(ed.tripsPerDay) === 1 ? 'selected' : ''}>One-way only (1 trip/day)</option>
                </select>
              </div>
              <div class="field">
                <label for="edManualDist">Distance override (km, optional)</label>
                <input id="edManualDist" class="input" type="number" step="0.1" min="0.1" max="300" value="${ed.distanceKm > 0 ? ed.distanceKm : ''}" placeholder="Auto from map/GPS" />
                <span class="field-hint">Useful if you know your exact odometer distance.</span>
              </div>
              <div class="field">
                <label for="edManualDur">Duration override (min, optional)</label>
                <input id="edManualDur" class="input" type="number" step="1" min="1" max="360" value="${ed.durationMin > 0 ? ed.durationMin : ''}" placeholder="Auto-estimated" />
              </div>
            </div>
          </div>

          <div>
            <h2 class="section-title">${I('car', 18)} Vehicle / Mode Profile</h2>
            <p class="muted text-sm" style="margin:-6px 0 12px">Pick how you travel this route. Costs, fuel inputs, and emission factors adapt automatically.</p>
            <div class="mode-grid" role="radiogroup" aria-label="Mode of transport">
              ${C.modeOrder.map((id) => {
                const m = C.modes[id];
                const sel = ed.mode === id;
                return `<button type="button" class="mode-card ${sel ? 'selected' : ''}" role="radio" aria-checked="${sel}" data-mode="${id}">
                  ${I(m.icon, 22)}
                  <span>${U.escapeHtml(m.shortLabel)}</span>
                </button>`;
              }).join('')}
            </div>
            <p class="field-hint" style="margin-top:8px" id="modeDesc">${U.escapeHtml(mode.description)}</p>
          </div>

          <div id="modeProfileFields">${renderModeProfileFields(ed)}</div>

          <div id="formError" class="alert alert-error" style="display:none" role="alert"></div>

          <div class="row-between">
            <a href="#dashboard" class="btn btn-secondary">Cancel</a>
            <button type="submit" class="btn btn-primary">
              ${I('check', 18)} ${ed.isEdit ? 'Update Commute & View Report' : 'Save Commute & Generate Report'}
            </button>
          </div>
        </form>
      `}
    </div>`;

    bindEvents(container);
    if (ed.tab !== 'demo') initMap(container);
  }

  function renderManualControls(ed) {
    const startStop = ed.stops.length ? ed.stops[0] : null;
    const endStop = ed.stops.length >= 2 ? ed.stops[ed.stops.length - 1] : null;
    const cachedLoc = userLoc || S.getLastLocation();
    return `<div class="stack-md">
      <!-- Current location status bar -->
      <div class="row-between card-subtle" style="padding:10px 14px">
        <div class="row" style="gap:8px;min-width:0">
          <span class="text-primary">${I('mapPin', 17)}</span>
          <span class="text-sm" id="locStatusText" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">
            ${cachedLoc ? `Map centered near <strong>${U.escapeHtml(cachedLoc.label || 'your location')}</strong>` : 'Detecting your current location… or search your city below.'}
          </span>
        </div>
        <button type="button" class="btn btn-soft btn-sm" id="btnUseMyLocationBar">${I('navigate', 14)} Use my location</button>
      </div>

      <!-- Dedicated Start & Destination Search Slots -->
      <div class="slot-search-grid">
        <div class="field">
          <span class="field-label">Start location</span>
          <button type="button" class="slot-search-btn" data-open-search="start">
            <span class="stop-num start" style="width:24px;height:24px;font-size:0.72rem">S</span>
            <span class="slot-search-text ${startStop ? '' : 'muted'}">${startStop ? U.escapeHtml(startStop.name) : 'Search city, area, landmark, pincode…'}</span>
            ${I('search', 16)}
          </button>
        </div>
        <div class="field">
          <span class="field-label">Destination</span>
          <button type="button" class="slot-search-btn" data-open-search="end">
            <span class="stop-num end" style="width:24px;height:24px;font-size:0.72rem">E</span>
            <span class="slot-search-text ${endStop ? '' : 'muted'}">${endStop ? U.escapeHtml(endStop.name) : 'Search office, school, station, area…'}</span>
            ${I('search', 16)}
          </button>
        </div>
      </div>

      <!-- Inline Quick Search + Add Stop + Map Click Mode -->
      <div class="grid grid-2">
        <div class="field autocomplete-wrap">
          <label for="placeSearch">Quick search — any city, area, street, school, pincode or lat,lng</label>
          <div class="row-nowrap">
            <input id="placeSearch" class="input" type="search" autocomplete="off" placeholder="Try any city, locality, station, or paste 13.08, 80.27…" aria-autocomplete="list" aria-controls="placeSuggestions" />
            <span id="searchSpinner" style="display:none" class="spinner" aria-label="Searching"></span>
            <button type="button" class="btn btn-soft btn-sm" id="btnAddStopDialog" style="min-height:44px;white-space:nowrap">${I('plus', 15)} Stop</button>
          </div>
          <ul id="placeSuggestions" class="autocomplete-list" style="display:none" role="listbox"></ul>
          <span class="field-hint" id="searchHint">Powered by OpenStreetMap (Photon + Nominatim) + offline city list. Searches nearby first.</span>
        </div>
        <div class="field">
          <span class="field-label">When clicking the map, add as:</span>
          <div class="row" style="gap:6px">
            <button type="button" class="btn btn-sm ${ed.mapClickMode === 'start' ? 'btn-primary' : 'btn-secondary'}" data-clickmode="start">Start</button>
            <button type="button" class="btn btn-sm ${ed.mapClickMode === 'stop' ? 'btn-primary' : 'btn-secondary'}" data-clickmode="stop">Intermediate Stop</button>
            <button type="button" class="btn btn-sm ${ed.mapClickMode === 'end' ? 'btn-primary' : 'btn-secondary'}" data-clickmode="end">Destination</button>
          </div>
          <span class="field-hint">Tip: Clicking Start → auto-switches to Destination; add as many stops as you need.</span>
        </div>
      </div>
    </div>`;
  }

  function renderLiveControls(ed) {
    const tr = ed.tracking;
    return `<div class="stack-md">
      <div class="row-between">
        <div class="row">
          ${tr.active
            ? `<span class="badge badge-red"><span class="live-dot"></span> Recording live</span>`
            : `<span class="badge badge-muted">Ready to track</span>`}
          <span class="font-mono" style="font-weight:800;font-size:1.15rem" id="liveTimer">${formatClock(tr.elapsedSec)}</span>
          ${tr.accuracy != null ? `<span class="badge badge-blue">±${Math.round(tr.accuracy)} m GPS</span>` : ''}
        </div>
        <div class="row">
          ${!tr.active
            ? `<button type="button" class="btn btn-primary" id="btnStartTrip">${I('play', 17)} Start trip</button>`
            : `<button type="button" class="btn btn-soft" id="btnMarkStop">${I('mapPin', 17)} Mark stop</button>
               <button type="button" class="btn btn-danger" id="btnStopTrip">${I('square', 17)} Stop trip</button>`}
        </div>
      </div>
      ${!tr.active ? `<div class="row-between card-subtle">
        <span class="text-sm muted">Testing on a desktop without GPS? Run a quick 10-second simulated commute recording.</span>
        <button type="button" class="btn btn-secondary btn-sm" id="btnSimGps">${I('sparkles', 15)} Simulate GPS trip</button>
      </div>` : ''}
      ${tr.status ? `<div class="alert alert-info" id="liveStatus">${I('info', 18)}<div>${U.escapeHtml(tr.status)}</div></div>` : ''}
    </div>`;
  }

  function renderDemoTab() {
    return `<section class="stack-md">
      <div class="hero">
        <span class="hero-eyebrow">${I('sparkles', 14)} Instant Judge Demo Mode</span>
        <h2 style="margin:0;font-size:1.55rem">Load 3 pre-built Indian commutes in one click</h2>
        <p class="hero-sub">Includes realistic Bengaluru routes, numbered stops, fuel refill logs (with a real-world mileage drop alert!), and a green trip streak.</p>
        <div class="row" style="margin-top:16px">
          <button type="button" class="btn" style="background:#fff;color:#0a5f41" id="btnLoadAllDemos">
            ${I('download', 18)} Load all 3 demo commutes
          </button>
        </div>
      </div>

      <div class="grid grid-3">
        <article class="card card-hover stack-md">
          <div class="row-between">
            <span class="badge badge-green">School Bus</span>
            <span class="font-mono text-sm muted">14 km • 9 stops</span>
          </div>
          <h3 style="margin:0;font-size:1.05rem">School Bus (Diesel)</h3>
          <p class="muted text-sm" style="margin:0">Morning pickup Route 4A, 32 students, ₹2,200/mo fee. Unlocks the special <strong>Per-Student vs Separate Cars</strong> view.</p>
          <button type="button" class="btn btn-soft btn-sm" data-demo-one="demo_school_bus">Load & View Report</button>
        </article>

        <article class="card card-hover stack-md">
          <div class="row-between">
            <span class="badge badge-amber">Petrol Bike</span>
            <span class="font-mono text-sm muted">11 km • Refill log</span>
          </div>
          <h3 style="margin:0;font-size:1.05rem">Daily Office Commute (Petrol Bike)</h3>
          <p class="muted text-sm" style="margin:0">Claimed 52 km/L, but 6 full-tank logs reveal <strong>41.1 km/L (−21%)</strong> — triggers the real vs claimed warning flag!</p>
          <button type="button" class="btn btn-soft btn-sm" data-demo-one="demo_petrol_bike">Load & View Report</button>
        </article>

        <article class="card card-hover stack-md">
          <div class="row-between">
            <span class="badge badge-green">EV Scooter</span>
            <span class="font-mono text-sm muted">8 km • Charging log</span>
          </div>
          <h3 style="margin:0;font-size:1.05rem">EV Scooter Commute</h3>
          <p class="muted text-sm" style="margin:0">6 days/week home charging logs (~37 km/kWh). Shows honest feedback when your mode is already near the top!</p>
          <button type="button" class="btn btn-soft btn-sm" data-demo-one="demo_ev_scooter">Load & View Report</button>
        </article>
      </div>
    </section>`;
  }

  function initMap(container) {
    const mapEl = container.querySelector('#captureMap');
    if (!mapEl) return;
    const smart = R.getSmartInitialCenter();
    const hasStops = editor.stops.length > 0;
    const center = hasStops ? [editor.stops[0].lat, editor.stops[0].lng] : smart.center;
    const zoom = hasStops ? 12 : smart.zoom;

    captureMap = R.createMap(mapEl, { center, zoom, scrollWheelZoom: true });
    userLoc = S.getLastLocation();
    if (userLoc) {
      userMarker = R.drawUserMarker(captureMap, userLoc);
    }
    redrawMap();

    // Automatically center on the user's LIVE current location when creating a new route
    if (!editor.isEdit && !hasStops && captureMap && !captureMap.isFallback) {
      const statusEl = container.querySelector('#locStatusText');
      if (!userLoc && statusEl) statusEl.textContent = 'Detecting your current location…';
      R.locateUser()
        .then((loc) => {
          if (!captureMap || !container.isConnected) return;
          userLoc = loc;
          if (userMarker && captureMap.removeLayer) captureMap.removeLayer(userMarker);
          userMarker = R.drawUserMarker(captureMap, loc);
          if (!editor.stops.length && captureMap.flyTo) {
            captureMap.flyTo([loc.lat, loc.lng], C.mapCityZoom, { duration: 0.9 });
          }
          if (statusEl) {
            setTimeout(() => {
              const updated = S.getLastLocation() || loc;
              if (statusEl.isConnected) {
                statusEl.innerHTML = `Map centered on <strong>${U.escapeHtml(updated.label || 'your location')}</strong> (live GPS)`;
              }
            }, 900);
          }
        })
        .catch(() => {
          if (!statusEl || !statusEl.isConnected) return;
          if (!userLoc) {
            statusEl.innerHTML = `Allow location or <strong>search your city / area</strong> above to jump straight there.`;
          }
        });
    }

    if (captureMap && !captureMap.isFallback && editor.tab === 'manual') {
      captureMap.on('click', async (e) => {
        const lat = e.latlng.lat;
        const lng = e.latlng.lng;
        const labelFallback = editor.mapClickMode === 'start' ? 'Start point'
          : editor.mapClickMode === 'end' ? 'Destination'
          : `Stop ${editor.stops.length}`;
        const stop = { name: labelFallback, lat, lng };
        insertStopByMode(stop, editor.mapClickMode);
        refreshStopsUI(container);
        // Remember clicked area so future visits open near the user's region
        if (!userLoc) {
          userLoc = S.setLastLocation({ lat, lng, label: labelFallback, source: 'map' });
        }
        // Try reverse geocode silently to upgrade the label
        const pretty = await R.reverseGeocode(lat, lng);
        if (pretty) {
          stop.name = pretty;
          refreshSlotLabels(container);
          const wrap = container.querySelector('#stopsListWrap');
          if (wrap) wrap.innerHTML = renderStopsList(editor);
          bindStopListDrag(container);
          redrawMap();
        }
        if (editor.stops.length >= 2) {
          await computeRoute(container);
        }
      });
    }
    setTimeout(() => { if (captureMap && captureMap.invalidateSize) captureMap.invalidateSize(); }, 180);
  }

  function refreshSlotLabels(container) {
    const startBtn = container.querySelector('[data-open-search="start"] .slot-search-text');
    const endBtn = container.querySelector('[data-open-search="end"] .slot-search-text');
    if (startBtn) {
      if (editor.stops.length) {
        startBtn.textContent = editor.stops[0].name;
        startBtn.classList.remove('muted');
      } else {
        startBtn.textContent = 'Search city, area, landmark, pincode…';
        startBtn.classList.add('muted');
      }
    }
    if (endBtn) {
      if (editor.stops.length >= 2) {
        endBtn.textContent = editor.stops[editor.stops.length - 1].name;
        endBtn.classList.remove('muted');
      } else {
        endBtn.textContent = 'Search office, school, station, area…';
        endBtn.classList.add('muted');
      }
    }
  }

  async function centerOnMyLocation(container, alsoSetAsStart) {
    const statusEl = container.querySelector('#locStatusText');
    if (statusEl) statusEl.textContent = 'Finding your live GPS position…';
    try {
      const loc = await R.locateUser();
      userLoc = loc;
      if (captureMap && !captureMap.isFallback) {
        if (userMarker && captureMap.removeLayer) captureMap.removeLayer(userMarker);
        userMarker = R.drawUserMarker(captureMap, loc);
        if (captureMap.flyTo) captureMap.flyTo([loc.lat, loc.lng], 14, { duration: 0.9 });
      }
      const pretty = await R.reverseGeocode(loc.lat, loc.lng);
      const label = pretty || 'My current location';
      userLoc = S.setLastLocation({ lat: loc.lat, lng: loc.lng, accuracy: loc.accuracy, label, source: 'gps' });
      if (statusEl && statusEl.isConnected) {
        statusEl.innerHTML = `Map centered on <strong>${U.escapeHtml(label)}</strong> (live GPS)`;
      }
      if (alsoSetAsStart) {
        insertStopByMode({ name: label, lat: loc.lat, lng: loc.lng }, 'start');
        refreshStopsUI(container);
        if (editor.stops.length >= 2) await computeRoute(container);
      }
      U.toast(`Centered on ${label}`, 'success');
    } catch (err) {
      if (statusEl && statusEl.isConnected) statusEl.textContent = err.message;
      U.toast(err.message, 'warn');
    }
  }

  /**
   * Full accessible "Search Any Place" modal dialog supporting cities, towns,
   * villages, localities, streets, schools, metro stations, malls, pincodes,
   * raw lat,lng coordinates, worldwide toggle, GPS current location, and
   * custom pin fallback at map center.
   */
  function openPlaceSearchModal(container, targetMode) {
    const modeTitle = targetMode === 'start' ? 'Search Start Location'
      : targetMode === 'end' ? 'Search Destination'
      : 'Add a Stop / Landmark';
    let worldwide = false;
    const lastLoc = userLoc || S.getLastLocation();

    const backdrop = document.createElement('div');
    backdrop.className = 'modal-backdrop';
    backdrop.setAttribute('role', 'dialog');
    backdrop.setAttribute('aria-modal', 'true');
    backdrop.innerHTML = `
      <div class="search-modal-card">
        <div class="row-between">
          <h3 style="margin:0;font-size:1.15rem">${I('search', 18)} ${U.escapeHtml(modeTitle)}</h3>
          <button type="button" class="btn btn-ghost btn-icon-sm" data-close aria-label="Close search dialog">${I('x', 18)}</button>
        </div>

        <div class="row-nowrap">
          <input id="modalPlaceInput" class="input" type="search" autocomplete="off" placeholder="Any city, area, village, street, school, station, pincode or lat,lng…" />
          <span id="modalSearchSpin" class="spinner" style="display:none" aria-label="Searching"></span>
        </div>

        <div class="row-between" style="gap:8px">
          <div class="row" style="gap:6px">
            <button type="button" class="btn btn-sm btn-primary" data-scope="india">India + Nearby</button>
            <button type="button" class="btn btn-sm btn-secondary" data-scope="world">Worldwide</button>
          </div>
          <button type="button" class="btn btn-soft btn-sm" id="modalUseGps">${I('navigate', 14)} My GPS</button>
        </div>

        <div id="modalSearchMsg" class="text-xs muted">
          ${lastLoc ? `Prioritizing places near <strong>${U.escapeHtml(lastLoc.label || 'your location')}</strong>.` : 'Tip: type 2+ letters, a pincode, a Google Maps link, or coordinates like <code>13.0827, 80.2707</code>. Move the map to your area first for closer results.'}
        </div>

        <div class="search-modal-results" id="modalSearchResults"></div>

        <div class="card-subtle" style="padding:10px 12px;border-radius:12px">
          <div class="row-between" style="gap:8px;align-items:center">
            <strong class="text-sm">Place not in the results? Use Google Maps</strong>
            <button type="button" class="btn btn-soft btn-sm" id="modalGoogleFind">${I('mapPin', 14)} Find on Google Maps</button>
          </div>
          <ol class="text-xs muted" style="margin:6px 0 0;padding-left:18px;line-height:1.55">
            <li>Click <strong>Find on Google Maps</strong> and click your place there.</li>
            <li><strong>Copy the web address</strong> from the address bar at the top of the browser.</li>
            <li>Come back here and <strong>paste it in the search box</strong>. Your place appears, so tap it.</li>
          </ol>
        </div>

        <div class="row-between" style="border-top:1px solid var(--border);padding-top:10px">
          <span class="text-xs muted" style="flex:1">Place not listed yet? Zoom the map to your place, then drop a pin.</span>
          <button type="button" class="btn btn-secondary btn-sm" id="modalAddCustomPin">${I('mapPin', 14)} Drop pin at map centre (move map first)</button>
        </div>
      </div>
    `;

    const close = () => {
      document.removeEventListener('keydown', onKey);
      backdrop.remove();
    };
    const onKey = (e) => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', onKey);
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop || e.target.closest('[data-close]')) close();
    });

    const input = backdrop.querySelector('#modalPlaceInput');
    const spin = backdrop.querySelector('#modalSearchSpin');
    const msgEl = backdrop.querySelector('#modalSearchMsg');
    const resEl = backdrop.querySelector('#modalSearchResults');

    async function pickPlace(place) {
      close();
      insertStopByMode({ name: place.name, lat: place.lat, lng: place.lng }, targetMode);
      // Center map smoothly on selected place & save city if user had no location
      if (captureMap && captureMap.flyTo && editor.stops.length === 1) {
        captureMap.flyTo([place.lat, place.lng], 13, { duration: 0.8 });
      }
      if (!userLoc) {
        userLoc = S.setLastLocation({ lat: place.lat, lng: place.lng, label: place.name, source: 'search' });
        const statusEl = container.querySelector('#locStatusText');
        if (statusEl) statusEl.innerHTML = `Map centered near <strong>${U.escapeHtml(place.name)}</strong>`;
      }
      refreshStopsUI(container);
      if (editor.stops.length >= 2) await computeRoute(container);
    }

    function renderResultsList(items, isInitial) {
      if (!items.length) {
        resEl.innerHTML = `<div class="card-subtle muted text-sm" style="text-align:center;padding:18px">
          No matching place found nearby. Try just the building or school name, add the area name, move the map to your area first, switch to <strong>Worldwide</strong>, click <strong>Find on Google Maps</strong> below and paste its address-bar link here, or use <strong>Drop pin</strong>.
        </div>`;
        return;
      }
      resEl.innerHTML = (isInitial ? `<div class="text-xs muted" style="padding:2px 6px 4px;font-weight:700">Indian cities (instant offline list)</div>` : '') +
        items.map((r, i) => `
          <button type="button" class="search-result-row" data-pick-idx="${i}">
            <div class="autocomplete-item-meta">
              <strong style="font-size:0.93rem">${U.escapeHtml(r.name)}</strong>
              <div class="row" style="gap:4px;flex-wrap:nowrap">
                ${r.distKm != null ? `<span class="text-xs muted font-mono">${r.distKm < 1 ? `${Math.round(r.distKm * 1000)} m` : `${r.distKm.toFixed(1)} km`}</span>` : ''}
                <span class="badge badge-muted" style="font-size:0.68rem">${U.escapeHtml(r.type || 'Place')}</span>
              </div>
            </div>
            <span class="text-xs muted" style="line-height:1.35">${U.escapeHtml(r.displayName)}</span>
          </button>
        `).join('');
      resEl.querySelectorAll('[data-pick-idx]').forEach((btn) => {
        btn.addEventListener('click', () => pickPlace(items[Number(btn.dataset.pickIdx)]));
      });
    }

    // Show instant popular Indian cities before typing
    const initialCities = (C.majorPlaces || []).map((p) => ({
      name: p.name,
      displayName: `${p.name}, ${p.state}, India`,
      lat: p.lat,
      lng: p.lng,
      type: p.type || 'City',
      distKm: lastLoc ? U.haversineKm(lastLoc.lat, lastLoc.lng, p.lat, p.lng) : null,
    }));
    if (lastLoc) initialCities.sort((a, b) => (a.distKm || 9999) - (b.distKm || 9999));
    renderResultsList(initialCities, true);

    let lastResults = [];
    const runSearch = U.debounce(async () => {
      const q = input.value.trim();
      if (q.length < 2) {
        renderResultsList(initialCities, true);
        return;
      }
      spin.style.display = 'inline-block';
      const { results, error } = await R.searchPlaces(q, { worldwide });
      lastResults = results || [];
      spin.style.display = 'none';
      if (error) msgEl.textContent = error;
      else msgEl.textContent = `${results.length} place${results.length === 1 ? '' : 's'} found (OpenStreetMap search + nearby names + offline catalog). Move the map to your area to see closer places first.`;
      renderResultsList(results, false);
    }, 300);

    input.addEventListener('input', runSearch);
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        runSearch();
      }
    });

    backdrop.querySelectorAll('[data-scope]').forEach((btn) => {
      btn.addEventListener('click', () => {
        worldwide = btn.dataset.scope === 'world';
        backdrop.querySelectorAll('[data-scope]').forEach((b) => {
          const act = (b.dataset.scope === 'world') === worldwide;
          b.classList.toggle('btn-primary', act);
          b.classList.toggle('btn-secondary', !act);
        });
        if (input.value.trim().length >= 2) runSearch();
      });
    });

    backdrop.querySelector('#modalUseGps').addEventListener('click', async () => {
      close();
      await centerOnMyLocation(container, targetMode === 'start');
      if (targetMode !== 'start') {
        const loc = S.getLastLocation();
        if (loc) {
          insertStopByMode({ name: loc.label || 'My location', lat: loc.lat, lng: loc.lng }, targetMode);
          refreshStopsUI(container);
          if (editor.stops.length >= 2) await computeRoute(container);
        }
      }
    });


    backdrop.querySelector('#modalGoogleFind').addEventListener('click', () => {
      const q = (input.value || '').trim();
      const url = q
        ? 'https://www.google.com/maps/search/' + encodeURIComponent(q)
        : 'https://www.google.com/maps';
      window.open(url, '_blank', 'noopener');
      msgEl.innerHTML = 'Google Maps opened in a new tab. Click your place there, <strong>copy the web address</strong> from the address bar at the top, then come back and <strong>paste it here</strong>.';
      input.value = '';
      input.focus();
    });

    backdrop.querySelector('#modalAddCustomPin').addEventListener('click', async () => {
      const typedName = input.value.trim();
      const center = (captureMap && captureMap.getCenter) ? captureMap.getCenter() : { lat: (lastLoc ? lastLoc.lat : 20.5937), lng: (lastLoc ? lastLoc.lng : 78.9629) };
      close();
      const label = typedName || await U.prompt({
        title: 'Name this custom pin',
        label: 'Place name',
        placeholder: 'e.g. Gate 3, New Apartment, Coaching Centre',
        confirmText: 'Add pin',
      });
      if (!label) return;
      insertStopByMode({ name: label, lat: center.lat, lng: center.lng }, targetMode);
      refreshStopsUI(container);
      U.toast(`Added "${label}" at map center — drag/click map to fine-tune`, 'info');
      if (editor.stops.length >= 2) await computeRoute(container);
    });

    document.body.appendChild(backdrop);
    input.focus();
  }

  function insertStopByMode(stop, clickMode) {
    if (clickMode === 'start') {
      if (editor.stops.length === 0) editor.stops.push(stop);
      else editor.stops[0] = stop;
      editor.mapClickMode = editor.stops.length < 2 ? 'end' : 'stop';
    } else if (clickMode === 'end') {
      if (editor.stops.length <= 1) editor.stops.push(stop);
      else editor.stops[editor.stops.length - 1] = stop;
      editor.mapClickMode = 'stop';
    } else {
      if (editor.stops.length >= 2) {
        editor.stops.splice(editor.stops.length - 1, 0, stop);
      } else {
        editor.stops.push(stop);
      }
    }
  }

  function redrawMap() {
    if (!captureMap) return;
    if (routeLayer && captureMap.removeLayer) {
      captureMap.removeLayer(routeLayer);
    }
    const line = editor.tracking.points.length >= 2
      ? editor.tracking.points
      : (editor.polyline.length >= 2 ? editor.polyline : editor.stops.map((s) => [s.lat, s.lng]));
    routeLayer = R.drawRouteOnMap(captureMap, editor.stops, line, null, editor.routeSource === 'fallback');
  }

  async function computeRoute(container) {
    if (editor.stops.length < 2) {
      editor.distanceKm = 0;
      editor.durationMin = 0;
      editor.polyline = [];
      editor.fallbackWarning = null;
      refreshStopsUI(container);
      return;
    }
    const statusArea = container.querySelector('#routeStatusArea');
    if (statusArea) {
      statusArea.innerHTML = `<div class="alert alert-info"><span class="spinner"></span><div>Calculating road route with OSRM…</div></div>`;
    }
    const res = await R.fetchRoute(editor.stops, editor.mode, true);
    if (res.routes && res.routes.length) {
      const best = res.routes[0];
      editor.distanceKm = best.distanceKm;
      editor.durationMin = best.durationMin;
      editor.polyline = best.polyline;
      editor.routeSource = res.fallback ? 'fallback' : 'osrm';
      editor.fallbackWarning = res.fallback ? res.error : null;
      editor.osrmRoutesCache = res.routes;
    }
    if (statusArea) {
      statusArea.innerHTML = editor.fallbackWarning
        ? `<div class="alert alert-warn">${I('wifiOff', 18)}<div>${U.escapeHtml(editor.fallbackWarning)}</div></div>`
        : '';
    }
    const md = container.querySelector('#edManualDist');
    const mt = container.querySelector('#edManualDur');
    if (md) md.value = editor.distanceKm || '';
    if (mt) mt.value = editor.durationMin || '';
    refreshStopsUI(container);
  }

  function refreshStopsUI(container) {
    const wrap = container.querySelector('#stopsListWrap');
    if (wrap) wrap.innerHTML = renderStopsList(editor);
    const distEl = container.querySelector('#edDistDisplay');
    const durEl = container.querySelector('#edDurDisplay');
    const cntEl = container.querySelector('#edStopCount');
    if (distEl) distEl.textContent = editor.distanceKm > 0 ? U.formatDistance(editor.distanceKm) : '—';
    if (durEl) durEl.textContent = editor.durationMin > 0 ? U.formatDuration(editor.durationMin) : '—';
    if (cntEl) cntEl.textContent = editor.stops.length;

    container.querySelectorAll('[data-clickmode]').forEach((btn) => {
      const active = btn.dataset.clickmode === editor.mapClickMode;
      btn.classList.toggle('btn-primary', active);
      btn.classList.toggle('btn-secondary', !active);
    });
    refreshSlotLabels(container);
    bindStopListDrag(container);
    redrawMap();
  }

  function bindStopListDrag(container) {
    const list = container.querySelector('#stopsList');
    if (!list) return;
    let dragFrom = null;

    list.querySelectorAll('.stop-item').forEach((item) => {
      item.addEventListener('dragstart', (e) => {
        dragFrom = Number(item.dataset.index);
        item.classList.add('dragging');
        if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move';
      });
      item.addEventListener('dragend', () => {
        item.classList.remove('dragging');
        list.querySelectorAll('.drag-over').forEach((el) => el.classList.remove('drag-over'));
      });
      item.addEventListener('dragover', (e) => {
        e.preventDefault();
        item.classList.add('drag-over');
      });
      item.addEventListener('dragleave', () => item.classList.remove('drag-over'));
      item.addEventListener('drop', async (e) => {
        e.preventDefault();
        item.classList.remove('drag-over');
        const dragTo = Number(item.dataset.index);
        if (dragFrom == null || dragFrom === dragTo) return;
        const [moved] = editor.stops.splice(dragFrom, 1);
        editor.stops.splice(dragTo, 0, moved);
        refreshStopsUI(container);
        await computeRoute(container);
      });
    });

    list.querySelectorAll('[data-move]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const idx = Number(btn.dataset.index);
        const target = btn.dataset.move === 'up' ? idx - 1 : idx + 1;
        if (target < 0 || target >= editor.stops.length) return;
        const tmp = editor.stops[idx];
        editor.stops[idx] = editor.stops[target];
        editor.stops[target] = tmp;
        refreshStopsUI(container);
        await computeRoute(container);
      });
    });

    list.querySelectorAll('[data-remove-stop]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const idx = Number(btn.dataset.removeStop);
        editor.stops.splice(idx, 1);
        refreshStopsUI(container);
        if (editor.stops.length >= 2) await computeRoute(container);
        else { editor.distanceKm = 0; editor.durationMin = 0; editor.polyline = []; refreshStopsUI(container); }
      });
    });
  }

  function startLiveTracking(container) {
    if (!navigator.geolocation) {
      editor.tracking.status = 'Geolocation is not supported in this browser. Use "Simulate GPS trip" or switch to Manual Builder.';
      drawView(container);
      return;
    }
    editor.tracking = { active: true, startedAt: Date.now(), elapsedSec: 0, points: [], accuracy: null, status: 'Requesting GPS permission…' };
    editor.stops = [];
    editor.polyline = [];
    editor.distanceKm = 0;
    editor.routeSource = 'gps';
    drawView(container);

    timerInterval = setInterval(() => {
      editor.tracking.elapsedSec = Math.floor((Date.now() - editor.tracking.startedAt) / 1000);
      editor.durationMin = Math.max(1, Math.round(editor.tracking.elapsedSec / 60));
      const el = container.querySelector('#liveTimer');
      if (el) el.textContent = formatClock(editor.tracking.elapsedSec);
    }, 1000);

    watchId = navigator.geolocation.watchPosition(
      (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        editor.tracking.accuracy = pos.coords.accuracy;
        editor.tracking.status = 'Recording your route… tap "Mark stop" whenever you pause at a stop.';
        const pts = editor.tracking.points;
        const last = pts[pts.length - 1];
        if (!last || U.haversineKm(last[0], last[1], lat, lng) > 0.01) {
          pts.push([lat, lng]);
          if (pts.length === 1) {
            editor.stops.push({ name: 'Trip Start', lat, lng });
          }
          editor.distanceKm = U.round(U.pathDistanceKm(pts), 2);
          editor.polyline = pts.slice();
          refreshStopsUI(container);
        }
        const statusEl = container.querySelector('#liveStatus');
        if (statusEl) statusEl.innerHTML = `${I('info', 18)}<div>${U.escapeHtml(editor.tracking.status)}</div>`;
      },
      (err) => {
        stopTrackingTimers();
        editor.tracking.active = false;
        const msg = err.code === 1
          ? 'GPS permission was denied. Enable location access, click "Simulate GPS trip", or use Manual Builder.'
          : 'Could not acquire GPS signal. Try again outdoors or use Manual Builder.';
        editor.tracking.status = msg;
        U.toast(msg, 'warn');
        drawView(container);
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 15000 }
    );
  }

  function startSimulatedGps(container) {
    // Center simulation around user's detected location if available, else neutral offset
    const anchor = userLoc || S.getLastLocation();
    const baseLat = anchor ? anchor.lat : 12.9352;
    const baseLng = anchor ? anchor.lng : 77.6245;
    const deltas = [
      [0, 0], [0.0032, 0.0013], [0.0069, 0.0030],
      [0.0110, 0.0045], [0.0152, 0.0060], [0.0196, 0.0075],
      [0.0240, 0.0089], [0.0283, 0.0060], [0.0320, 0.0017],
    ];
    const sample = deltas.map(([dLat, dLng]) => [baseLat + dLat, baseLng + dLng]);
    let step = 0;
    editor.tracking = { active: true, startedAt: Date.now(), elapsedSec: 0, points: [], accuracy: 8, status: 'Simulated GPS demo running (no real sensor used).' };
    editor.stops = [];
    editor.polyline = [];
    editor.distanceKm = 0;
    editor.routeSource = 'gps';
    drawView(container);

    const pushPt = () => {
      if (step >= sample.length) {
        stopLiveTracking(container, true);
        return;
      }
      const [lat, lng] = sample[step];
      editor.tracking.points.push([lat, lng]);
      if (step === 0) editor.stops.push({ name: anchor ? `${anchor.label || 'Local'} Start (Simulated)` : 'Trip Start (Simulated)', lat, lng });
      editor.distanceKm = U.round(U.pathDistanceKm(editor.tracking.points), 2);
      editor.durationMin = Math.max(1, step * 2);
      editor.polyline = editor.tracking.points.slice();
      editor.tracking.elapsedSec = step * 120;
      const timerEl = container.querySelector('#liveTimer');
      if (timerEl) timerEl.textContent = formatClock(editor.tracking.elapsedSec);
      refreshStopsUI(container);
      step++;
    };
    pushPt();
    simInterval = setInterval(pushPt, 1100);
  }

  function stopLiveTracking(container, isSim) {
    stopTrackingTimers();
    editor.tracking.active = false;
    const pts = editor.tracking.points;
    if (pts.length >= 2) {
      const last = pts[pts.length - 1];
      const existingLast = editor.stops[editor.stops.length - 1];
      if (!existingLast || U.haversineKm(existingLast.lat, existingLast.lng, last[0], last[1]) > 0.05) {
        editor.stops.push({ name: isSim ? 'Trip End (Simulated)' : 'Trip Destination', lat: last[0], lng: last[1] });
      }
      editor.distanceKm = U.round(U.pathDistanceKm(pts), 2);
      editor.polyline = pts.slice();
      editor.tracking.status = `Trip saved! Recorded ${U.formatDistance(editor.distanceKm)} across ${editor.stops.length} stops. Fill in details below and hit Save.`;
      U.toast(`Recorded ${U.formatDistance(editor.distanceKm)} trip`, 'success');
    } else {
      editor.tracking.status = 'Not enough GPS points recorded. Try moving a bit farther or switch to Manual Builder.';
    }
    drawView(container);
  }

  function syncFormInputs(container) {
    const val = (id) => {
      const el = container.querySelector(`#${id}`);
      return el ? el.value : undefined;
    };
    if (val('edName') !== undefined) editor.name = val('edName');
    if (val('edDays') !== undefined) editor.daysPerWeek = Number(val('edDays')) || C.defaultDaysPerWeek;
    if (val('edTime') !== undefined) editor.departureTime = val('edTime');
    if (val('edTripsPerDay') !== undefined) editor.tripsPerDay = Number(val('edTripsPerDay')) || 2;
    if (val('edMileage') !== undefined) editor.mileage = val('edMileage');
    if (val('edFareType') !== undefined) editor.fareType = val('edFareType');
    if (val('edFareTrip') !== undefined) editor.farePerTrip = val('edFareTrip');
    if (val('edMonthlyPass') !== undefined) editor.monthlyPass = val('edMonthlyPass');
    if (val('edBusBilling') !== undefined) editor.schoolBusBilling = val('edBusBilling');
    if (val('edBusFuel') !== undefined) editor.fuelType = val('edBusFuel');
    if (val('edMonthlyFee') !== undefined) editor.monthlyFeePerStudent = val('edMonthlyFee');
    if (val('edBusStudents') !== undefined) editor.studentsOnBus = val('edBusStudents');
    if (val('edManualDist') !== undefined && val('edManualDist') !== '') editor.distanceKm = Number(val('edManualDist')) || editor.distanceKm;
    if (val('edManualDur') !== undefined && val('edManualDur') !== '') editor.durationMin = Number(val('edManualDur')) || editor.durationMin;
  }

  function bindEvents(container) {
    const quickDemoBtn = container.querySelector('#btnQuickDemoTop');
    if (quickDemoBtn) {
      quickDemoBtn.addEventListener('click', () => {
        window.GR.demo.loadDemoData({ replace: false });
        window.GR.router.go('report', { id: 'demo_petrol_bike' });
      });
    }

    container.querySelectorAll('[data-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        syncFormInputs(container);
        editor.tab = btn.dataset.tab;
        if (editor.tab !== 'live' && editor.tracking.active) stopTrackingTimers();
        drawView(container);
      });
    });

    // Demo tab actions
    const loadAllBtn = container.querySelector('#btnLoadAllDemos');
    if (loadAllBtn) {
      loadAllBtn.addEventListener('click', () => {
        window.GR.demo.loadDemoData({ replace: false });
        window.GR.router.go('dashboard');
      });
    }
    container.querySelectorAll('[data-demo-one]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const loaded = window.GR.demo.loadSingleDemo(btn.dataset.demoOne);
        if (loaded) window.GR.router.go('report', { id: loaded.id });
      });
    });

    // Click mode buttons
    container.querySelectorAll('[data-clickmode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        editor.mapClickMode = btn.dataset.clickmode;
        refreshStopsUI(container);
      });
    });

    // Locate-me buttons & dedicated Place Search modal triggers
    const locMapBtn = container.querySelector('#btnLocateMap');
    if (locMapBtn) locMapBtn.addEventListener('click', () => centerOnMyLocation(container, false));
    const locBarBtn = container.querySelector('#btnUseMyLocationBar');
    if (locBarBtn) locBarBtn.addEventListener('click', () => centerOnMyLocation(container, editor.stops.length === 0));
    const openFloatBtn = container.querySelector('#btnOpenSearchModalFloat');
    if (openFloatBtn) openFloatBtn.addEventListener('click', () => openPlaceSearchModal(container, editor.mapClickMode || 'stop'));
    const addStopDialogBtn = container.querySelector('#btnAddStopDialog');
    if (addStopDialogBtn) addStopDialogBtn.addEventListener('click', () => openPlaceSearchModal(container, 'stop'));
    container.querySelectorAll('[data-open-search]').forEach((btn) => {
      btn.addEventListener('click', () => openPlaceSearchModal(container, btn.dataset.openSearch));
    });

    // Multi-source inline autocomplete (Photon + Nominatim + offline catalog + coords)
    const searchInput = container.querySelector('#placeSearch');
    const suggestions = container.querySelector('#placeSuggestions');
    const spinner = container.querySelector('#searchSpinner');
    const hint = container.querySelector('#searchHint');
    if (searchInput && suggestions) {
      const doSearch = U.debounce(async () => {
        const q = searchInput.value.trim();
        if (q.length < 2) { suggestions.style.display = 'none'; return; }
        spinner.style.display = 'inline-block';
        const { results, error } = await R.searchPlaces(q);
        spinner.style.display = 'none';
        if (error) {
          hint.textContent = error;
        } else {
          hint.textContent = `Showing ${results.length} matches (nearby first, including partial building and school names).`;
        }
        if (!results.length) {
          suggestions.innerHTML = `<li style="padding:10px 12px" class="muted text-sm">No quick matches — <button type="button" class="btn btn-soft btn-sm" id="btnOpenModalFallback" style="margin-left:6px">Search Worldwide / Drop pin</button></li>`;
          suggestions.style.display = 'block';
          const fb = suggestions.querySelector('#btnOpenModalFallback');
          if (fb) fb.addEventListener('click', () => { suggestions.style.display = 'none'; openPlaceSearchModal(container, editor.mapClickMode || 'stop'); });
          return;
        }
        suggestions.innerHTML = results.map((r, i) => `
          <li><button type="button" class="search-result-row" data-res-idx="${i}">
            <div class="autocomplete-item-meta">
              <strong>${U.escapeHtml(r.name)}</strong>
              <span class="row" style="gap:4px;flex-wrap:nowrap">
                ${r.distKm != null ? `<span class="text-xs muted font-mono">${r.distKm < 1 ? `${Math.round(r.distKm * 1000)} m` : `${r.distKm.toFixed(1)} km`}</span>` : ''}
                <span class="badge badge-muted" style="font-size:0.66rem">${U.escapeHtml(r.type || 'Place')}</span>
              </span>
            </div>
            <span class="muted text-xs">${U.escapeHtml(r.displayName)}</span>
          </button></li>
        `).join('');
        suggestions.style.display = 'block';
        suggestions.querySelectorAll('[data-res-idx]').forEach((b) => {
          b.addEventListener('click', async () => {
            const pick = results[Number(b.dataset.resIdx)];
            suggestions.style.display = 'none';
            searchInput.value = '';
            insertStopByMode({ name: pick.name, lat: pick.lat, lng: pick.lng }, editor.mapClickMode);
            if (!userLoc) {
              userLoc = S.setLastLocation({ lat: pick.lat, lng: pick.lng, label: pick.name, source: 'search' });
            }
            if (captureMap && captureMap.flyTo && editor.stops.length === 1) {
              captureMap.flyTo([pick.lat, pick.lng], 13, { duration: 0.7 });
            }
            refreshStopsUI(container);
            if (editor.stops.length >= 2) await computeRoute(container);
          });
        });
      }, 300);
      searchInput.addEventListener('input', doSearch);
      if (outsideClickHandler) document.removeEventListener('click', outsideClickHandler);
      outsideClickHandler = (e) => {
        if (!searchInput.isConnected) {
          document.removeEventListener('click', outsideClickHandler);
          outsideClickHandler = null;
          return;
        }
        if (!suggestions.contains(e.target) && e.target !== searchInput) {
          suggestions.style.display = 'none';
        }
      };
      document.addEventListener('click', outsideClickHandler);
    }

    // Recalculate / Clear stops
    const recalcBtn = container.querySelector('#btnRecalcRoute');
    if (recalcBtn) recalcBtn.addEventListener('click', () => computeRoute(container));
    const clearBtn = container.querySelector('#btnClearStops');
    if (clearBtn) {
      clearBtn.addEventListener('click', () => {
        editor.stops = [];
        editor.polyline = [];
        editor.distanceKm = 0;
        editor.durationMin = 0;
        editor.fallbackWarning = null;
        editor.mapClickMode = 'start';
        const md = container.querySelector('#edManualDist');
        const mt = container.querySelector('#edManualDur');
        if (md) md.value = '';
        if (mt) mt.value = '';
        refreshStopsUI(container);
      });
    }

    // Live tracking buttons
    const startBtn = container.querySelector('#btnStartTrip');
    if (startBtn) startBtn.addEventListener('click', () => startLiveTracking(container));
    const simBtn = container.querySelector('#btnSimGps');
    if (simBtn) simBtn.addEventListener('click', () => startSimulatedGps(container));
    const stopBtn = container.querySelector('#btnStopTrip');
    if (stopBtn) stopBtn.addEventListener('click', () => stopLiveTracking(container, false));
    const markBtn = container.querySelector('#btnMarkStop');
    if (markBtn) {
      markBtn.addEventListener('click', async () => {
        const pts = editor.tracking.points;
        const latest = pts.length ? pts[pts.length - 1] : C.mapDefaultCenter;
        const name = await U.prompt({
          title: 'Mark a stop',
          label: 'Stop name',
          defaultValue: `Stop ${editor.stops.length}`,
          placeholder: 'e.g. Metro Station, School Gate',
          confirmText: 'Add stop',
        });
        if (name) {
          editor.stops.push({ name, lat: latest[0], lng: latest[1] });
          U.toast(`Stop added: ${name}`, 'success');
          refreshStopsUI(container);
        }
      });
    }

    bindStopListDrag(container);

    // Mode picker cards
    container.querySelectorAll('[data-mode]').forEach((card) => {
      card.addEventListener('click', () => {
        syncFormInputs(container);
        const nextMode = card.dataset.mode;
        const m = C.modes[nextMode];
        editor.mode = nextMode;
        editor.fuelType = m.fuelType || (nextMode === 'school_bus' ? 'diesel' : null);
        editor.mileage = m.defaultMileage != null ? m.defaultMileage : '';
        editor.farePerTrip = m.defaultFarePerTrip != null ? m.defaultFarePerTrip : '';
        editor.monthlyPass = m.defaultMonthlyPass != null ? m.defaultMonthlyPass : '';

        // re-estimate duration for the newly picked mode (skip live-tracked trips)
        if (Number(editor.distanceKm) > 0 && m.avgSpeedKmh && !(editor.tracking && editor.tracking.points && editor.tracking.points.length >= 2)) {
          editor.durationMin = Math.max(2, Math.round((Number(editor.distanceKm) / m.avgSpeedKmh) * 60 + (m.waitMinutes || 0)));
          const durEl = container.querySelector('#edDurDisplay');
          if (durEl) durEl.textContent = U.formatDuration(editor.durationMin);
          const mdur = container.querySelector('#edManualDur');
          if (mdur) mdur.value = editor.durationMin;
        }

        const durNote = container.querySelector('#edDurNote');
        if (durNote) durNote.textContent = 'For ' + m.shortLabel;

        container.querySelectorAll('[data-mode]').forEach((c) => {
          const sel = c.dataset.mode === nextMode;
          c.classList.toggle('selected', sel);
          c.setAttribute('aria-checked', String(sel));
        });
        const desc = container.querySelector('#modeDesc');
        if (desc) desc.textContent = m.description;
        const fieldsWrap = container.querySelector('#modeProfileFields');
        if (fieldsWrap) {
          fieldsWrap.innerHTML = renderModeProfileFields(editor);
          bindProfileSubInputs(container);
        }
      });
    });

    bindProfileSubInputs(container);

    // Form submit
    const form = container.querySelector('#commuteForm');
    if (form) {
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        syncFormInputs(container);
        const errBox = container.querySelector('#formError');
        const showErr = (msg) => {
          errBox.style.display = 'flex';
          errBox.innerHTML = `${I('alert', 18)}<div>${U.escapeHtml(msg)}</div>`;
          errBox.scrollIntoView({ behavior: 'smooth', block: 'center' });
        };
        if (!editor.name.trim()) return showErr('Please give your commute a name (for example, "Home to Office").');
        const dist = Number(editor.distanceKm);
        if (!dist || dist <= 0) return showErr('Please add at least 2 stops on the map, track a live trip, or enter the distance manually in km.');

        const mode = C.modes[editor.mode];
        if ((mode.category === 'private_fuel' || mode.category === 'private_ev') && (!Number(editor.mileage) || Number(editor.mileage) <= 0)) {
          return showErr(`Please enter a valid mileage (${mode.mileageUnit}) greater than 0.`);
        }

        const estDuration = Number(editor.durationMin) > 0
          ? Number(editor.durationMin)
          : Math.max(2, Math.round((dist / mode.avgSpeedKmh) * 60 + (mode.waitMinutes || 0)));

        const saved = S.upsertCommute({
          id: editor.id || undefined,
          createdAt: editor.createdAt,
          isDemo: editor.isDemo,
          name: editor.name.trim(),
          mode: editor.mode,
          fuelType: editor.fuelType,
          mileage: Number(editor.mileage) || mode.defaultMileage || null,
          fareType: editor.fareType,
          farePerTrip: editor.farePerTrip !== '' ? Number(editor.farePerTrip) : null,
          monthlyPass: editor.monthlyPass !== '' ? Number(editor.monthlyPass) : null,
          schoolBusBilling: editor.schoolBusBilling,
          monthlyFeePerStudent: Number(editor.monthlyFeePerStudent) || C.schoolBusDefaults.defaultMonthlyFeePerStudent,
          studentsOnBus: Math.max(1, Number(editor.studentsOnBus) || C.schoolBusDefaults.studentsPerBus),
          studentsPerCar: Number(editor.studentsPerCar) || C.schoolBusDefaults.studentsPerCar,
          daysPerWeek: Number(editor.daysPerWeek) || C.defaultDaysPerWeek,
          tripsPerDay: Number(editor.tripsPerDay) || 2,
          departureTime: editor.departureTime || '08:30',
          distanceKm: U.round(dist, 2),
          durationMin: estDuration,
          stops: editor.stops.slice(),
          polyline: editor.polyline.length >= 2 ? editor.polyline.slice() : editor.stops.map((s) => [s.lat, s.lng]),
          routeSource: editor.routeSource,
          osrmRoutesCache: editor.osrmRoutesCache || null,
        });

        U.toast(`${editor.isEdit ? 'Updated' : 'Saved'} "${saved.name}"`, 'success');
        editor = null;
        window.GR.router.go('report', { id: saved.id });
      });
    }
  }

  function bindProfileSubInputs(container) {
    const fareType = container.querySelector('#edFareType');
    if (fareType) {
      fareType.addEventListener('change', () => {
        editor.fareType = fareType.value;
        const fieldsWrap = container.querySelector('#modeProfileFields');
        if (fieldsWrap) {
          fieldsWrap.innerHTML = renderModeProfileFields(editor);
          bindProfileSubInputs(container);
        }
      });
    }
    const busFuel = container.querySelector('#edBusFuel');
    if (busFuel) {
      busFuel.addEventListener('change', () => {
        editor.fuelType = busFuel.value;
        editor.mileage = busFuel.value === 'electricity' ? 0.9 : 4.2;
        const fieldsWrap = container.querySelector('#modeProfileFields');
        if (fieldsWrap) {
          fieldsWrap.innerHTML = renderModeProfileFields(editor);
          bindProfileSubInputs(container);
        }
      });
    }
  }

  window.GR.views = window.GR.views || {};
  window.GR.views.capture = { render, cleanup };
})();
