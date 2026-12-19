/**
 * GreenRoute Daily — Settings, Fuel Prices & Emissions Engine (Features 4 & 5)
 * Plus full "How we calculate this" transparency panel & backup/reset tools.
 */
(function () {
  window.GR = window.GR || {};
  const C = window.GR.CONFIG;
  const U = window.GR.utils;
  const S = window.GR.storage;
  const I = window.GR.icon;

  // Dropdown: Custom, then all States & UTs. A previously-saved city preset is kept so nothing breaks.
  function cityOptionsHtml(selectedKey) {
    const opt = (key, p) => `<option value="${key}" ${selectedKey === key ? 'selected' : ''}>${U.escapeHtml(p.label)}</option>`;
    const all = Object.entries(C.cityPresets);
    let html = C.cityPresets.custom ? opt('custom', C.cityPresets.custom) : '';
    const states = all.filter(([, p]) => p.isState).sort((a, b) => a[1].label.localeCompare(b[1].label));
    html += `<optgroup label="States &amp; Union Territories">${states.map(([k, p]) => opt(k, p)).join('')}</optgroup>`;
    const cities = all.filter(([k, p]) => !p.isState && k !== 'custom').sort((a, b) => a[1].label.localeCompare(b[1].label));
    html += `<optgroup label="Metro city presets">${cities.map(([k, p]) => opt(k, p)).join('')}</optgroup>`;
    return html;
  }

  function render(container) {
    const settings = S.getSettings();
    const fp = settings.fuelPrices;
    const ef = settings.emissionFactors;

    const factorRows = [
      { key: 'petrol',      label: 'Petrol',            unit: 'kg CO₂ / L',     note: 'Direct tailpipe combustion (~2.3 kg/L)' },
      { key: 'diesel',      label: 'Diesel',            unit: 'kg CO₂ / L',     note: 'Direct tailpipe combustion (~2.68 kg/L)' },
      { key: 'cng',         label: 'CNG',               unit: 'kg CO₂ / kg',    note: 'Compressed natural gas (~2.7 kg/kg)' },
      { key: 'electricity', label: 'Grid Electricity',  unit: 'kg CO₂ / kWh',   note: 'India grid average for EV charging (~0.70 kg/kWh)' },
      { key: 'school_bus',  label: 'School Bus (ref)',  unit: 'g CO₂ / pkm',    note: 'Used as reference fallback per passenger-km' },
      { key: 'city_bus',    label: 'City Bus',          unit: 'g CO₂ / pkm',    note: 'Urban public bus per passenger-km' },
      { key: 'metro',       label: 'Metro Rail',        unit: 'g CO₂ / pkm',    note: 'Indian electric metro per passenger-km' },
      { key: 'auto_rickshaw', label: 'Auto-Rickshaw',   unit: 'g CO₂ / pkm',    note: 'CNG/LPG 3-wheeler per passenger-km' },
      { key: 'shared_cab',  label: 'Shared Cab / Carpool', unit: 'g CO₂ / pkm', note: 'Shared ride per passenger-km' },
      { key: 'walk',        label: 'Walk',              unit: 'g CO₂ / pkm',    note: 'Zero tailpipe & grid emissions' },
      { key: 'cycle',       label: 'Bicycle',           unit: 'g CO₂ / pkm',    note: 'Zero tailpipe & grid emissions' },
    ];

    container.innerHTML = `<div class="view-enter stack-lg">
      <div class="page-header">
        <div>
          <h1 class="page-title">Prices, Assumptions & Data</h1>
          <p class="page-subtitle">Every fuel price and emission factor is editable and updates all reports instantly.</p>
        </div>
      </div>

      <!-- Feature 4: Fuel & Energy Prices -->
      <section class="card stack-md">
        <div class="row-between">
          <h2 class="section-title" style="margin:0">${I('fuel', 19)} Fuel & Energy Prices</h2>
          <span class="badge badge-muted">Last updated: ${U.formatDateTime(settings.pricesLastUpdated)}</span>
        </div>

        <div class="alert alert-warn">
          ${I('info', 18)}
          <div><strong>Update to your local price.</strong> Sensible placeholder defaults are prefilled (no live free fuel API exists). Pick a city preset or type your exact local pump/electricity tariff below.</div>
        </div>

        <form id="fuelPriceForm" class="stack-md">
          <div class="field" style="max-width:420px">
            <label for="stTownSearch">Find your town or village</label>
            <input id="stTownSearch" class="input" type="search" placeholder="Search any town, city or village in India…" autocomplete="off" />
            <div id="stTownResults" class="stack-sm" style="margin-top:6px"></div>
          </div>
          <div class="field" style="max-width:420px">
            <label for="stCity">State / UT preset <span class="muted text-xs">(fuel tax is set by state)</span></label>
            <select id="stCity" class="select">${cityOptionsHtml(settings.city)}</select>
            <div id="stCityNote" class="text-xs muted" style="margin-top:4px"></div>
          </div>

          <div class="grid grid-4">
            <div class="field">
              <label for="fpPetrol">Petrol (₹/L)</label>
              <div class="input-group">
                <input id="fpPetrol" class="input font-mono" type="number" step="0.01" min="0" value="${fp.petrol}" required />
                <span class="input-addon">₹/L</span>
              </div>
            </div>
            <div class="field">
              <label for="fpDiesel">Diesel (₹/L)</label>
              <div class="input-group">
                <input id="fpDiesel" class="input font-mono" type="number" step="0.01" min="0" value="${fp.diesel}" required />
                <span class="input-addon">₹/L</span>
              </div>
            </div>
            <div class="field">
              <label for="fpCng">CNG (₹/kg)</label>
              <div class="input-group">
                <input id="fpCng" class="input font-mono" type="number" step="0.01" min="0" value="${fp.cng}" required />
                <span class="input-addon">₹/kg</span>
              </div>
            </div>
            <div class="field">
              <label for="fpElec">Electricity (₹/kWh)</label>
              <div class="input-group">
                <input id="fpElec" class="input font-mono" type="number" step="0.01" min="0" value="${fp.electricity}" required />
                <span class="input-addon">₹/kWh</span>
              </div>
            </div>
          </div>
          <div class="row">
            <button type="submit" class="btn btn-primary">${I('check', 17)} Save Fuel Prices</button>
          </div>
        </form>
      </section>

      <!-- Feature 5: Editable Emission Factors Table -->
      <section class="card stack-md">
        <div class="row-between">
          <div>
            <h2 class="section-title" style="margin:0">${I('leaf', 19)} Emissions Engine — Editable Assumptions Table</h2>
            <p class="muted text-xs" style="margin:4px 0 0">Last updated: ${U.formatDateTime(settings.factorsLastUpdated)}</p>
          </div>
          <button type="button" class="btn btn-secondary btn-sm" id="btnResetFactors">${I('refresh', 15)} Reset defaults</button>
        </div>

        <form id="factorsForm" class="stack-md">
          <div class="table-wrap">
            <table class="gr-table">
              <thead>
                <tr>
                  <th>Fuel / Mode</th>
                  <th>Factor</th>
                  <th>Unit</th>
                  <th>Default</th>
                  <th>Notes</th>
                </tr>
              </thead>
              <tbody>
                ${factorRows.map((row) => `
                  <tr>
                    <td><strong>${U.escapeHtml(row.label)}</strong></td>
                    <td style="width:140px">
                      <input class="input font-mono" style="min-height:38px" type="number" step="0.01" min="0" data-ef-key="${row.key}" value="${ef[row.key]}" aria-label="${U.escapeHtml(row.label)} emission factor" />
                    </td>
                    <td class="text-xs muted">${U.escapeHtml(row.unit)}</td>
                    <td class="font-mono text-xs muted">${C.defaultEmissionFactors[row.key]}</td>
                    <td class="text-xs muted">${U.escapeHtml(row.note)}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
          <div class="row">
            <button type="submit" class="btn btn-primary">${I('check', 17)} Save Emission Factors</button>
          </div>
        </form>
      </section>

      <!-- Transparency: How We Calculate This -->
      <section class="card stack-md" id="methodology">
        <h2 class="section-title" style="margin:0">${I('info', 19)} How We Calculate This</h2>
        <div class="grid grid-2">
          <div class="card-subtle stack-sm">
            <strong>1. Trip Multipliers</strong>
            <p class="text-sm muted" style="margin:0">Monthly trips = <code>days/week × ${C.weeksPerMonth} weeks/mo × trips/day</code> (1 = one-way, 2 = round-trip). Yearly = <code>monthly × ${C.monthsPerYear}</code>.</p>
          </div>
          <div class="card-subtle stack-sm">
            <strong>2. Private Vehicle Cost & CO₂</strong>
            <p class="text-sm muted" style="margin:0"><code>fuel/trip = distance ÷ mileage</code>. Cost = <code>fuel × local price</code>. CO₂ = <code>fuel × emission factor</code>. If full-tank logs exist, real-world mileage automatically overrides claimed mileage.</p>
          </div>
          <div class="card-subtle stack-sm">
            <strong>3. Full-Tank-to-Full-Tank Refill Logic</strong>
            <p class="text-sm muted" style="margin:0"><code>mileage = (odo_B − odo_A) ÷ Σ(qty between A and B)</code>. Partial fills between two full tanks are summed properly so mileage is never artificially inflated.</p>
          </div>
          <div class="card-subtle stack-sm">
            <strong>4. Eco Score (0–100)</strong>
            <p class="text-sm muted" style="margin:0">Scaled linearly from <code>0 g CO₂/pkm → 100</code> down to <code>${C.ecoScore.worstCaseGPerPkm} g/pkm → 5</code>. Green: ≥${C.ecoScore.greenThreshold}, Amber: ${C.ecoScore.amberThreshold}–${C.ecoScore.greenThreshold - 1}, Red: &lt;${C.ecoScore.amberThreshold}.</p>
          </div>
          <div class="card-subtle stack-sm">
            <strong>5. School Bus "Per Student" Math</strong>
            <p class="text-sm muted" style="margin:0">Bus CO₂ = <code>(distance ÷ bus mileage) × fuel factor ÷ students</code>. Compared against <code>⌈students ÷ ${C.schoolBusDefaults.studentsPerCar}⌉</code> petrol cars at ${C.schoolBusDefaults.comparisonCarMileageKmPerL} km/L.</p>
          </div>
          <div class="card-subtle stack-sm">
            <strong>6. Weighted Ranking & Offline Fallback</strong>
            <p class="text-sm muted" style="margin:0">Each option's Time, Cost, and CO₂ are normalized (0–100) across alternatives and weighted by your 3 sliders. When OSRM is unreachable, road distance falls back to <code>straight-line × ${C.straightLineDetourFactor}</code>.</p>
          </div>
        </div>
        <p class="text-xs muted" style="margin:0">
          All default assumptions live in a single commented object inside <code>js/config.js</code> (<code>window.GR.CONFIG</code>). Emission factors are approximate Indian averages (IPCC / CEA India grid reference) meant for personal decision support.
        </p>
      </section>

      <!-- Local Data Management -->
      <section class="card stack-md">
        <h2 class="section-title" style="margin:0">Local Data & Backup</h2>
        <p class="muted text-sm" style="margin:-6px 0 0">Everything is stored only in your browser's <code>localStorage</code> — no login, no server, works fully offline for saved data.</p>
        <div class="row">
          <button type="button" class="btn btn-secondary" id="btnExportJson">${I('download', 16)} Export JSON backup</button>
          <label class="btn btn-secondary" style="cursor:pointer">
            ${I('upload', 16)} Import JSON
            <input type="file" id="importJsonInput" accept="application/json" class="sr-only" />
          </label>
          <button type="button" class="btn btn-soft" id="btnReloadDemo">${I('sparkles', 16)} Load / reset demo data</button>
          <button type="button" class="btn btn-danger" id="btnClearAll">${I('trash', 16)} Clear all data</button>
        </div>
      </section>
    </div>`;

    // Bind City preset change
    const citySel = container.querySelector('#stCity');
    const cityNote = container.querySelector('#stCityNote');
    let townLabel = '';
    const updateNote = () => {
      const p = C.cityPresets[citySel.value];
      let t = '';
      if (p && p.isState) {
        t = p.fuelVerified
          ? 'Petrol & diesel: state rates from 16 Dec 2026 (±₹1–2 within a state). CNG & electricity are placeholders — edit to your local rates.'
          : 'Placeholder prices (no verified rate for this state yet) — please edit to your local pump / tariff rates.';
        if (townLabel) t = `Using ${p.label} prices for ${townLabel}. ` + t;
      }
      cityNote.textContent = t;
    };
    const applyPreset = () => {
      const preset = C.cityPresets[citySel.value];
      if (!preset) return;
      container.querySelector('#fpPetrol').value = preset.petrol;
      container.querySelector('#fpDiesel').value = preset.diesel;
      container.querySelector('#fpCng').value = preset.cng;
      container.querySelector('#fpElec').value = preset.electricity;
    };
    updateNote();

    // Town / village search → picks that place's state preset
    const townInput = container.querySelector('#stTownSearch');
    const townRes = container.querySelector('#stTownResults');
    let townSeq = 0;
    const runTownSearch = U.debounce(async () => {
      const q = townInput.value.trim();
      const seq = ++townSeq;
      if (q.length < 2) { townRes.innerHTML = ''; return; }
      townRes.innerHTML = '<div class="text-xs muted">Searching…</div>';
      let out;
      try { out = await window.GR.routing.searchPlaces(q, { worldwide: false }); }
      catch (e) { out = { results: [], error: 'Search unavailable — pick your state below.' }; }
      if (seq !== townSeq) return;
      const items = (out.results || []).slice(0, 8);
      if (!items.length) {
        townRes.innerHTML = `<div class="text-xs muted">${U.escapeHtml(out.error || 'No matching place found. Try another spelling or pick your state below.')}</div>`;
        return;
      }
      townRes.innerHTML = (out.error ? `<div class="text-xs muted">${U.escapeHtml(out.error)}</div>` : '') + items.map((r, i) => `
        <button type="button" class="search-result-row" data-town="${i}">
          <strong style="font-size:0.93rem">${U.escapeHtml(r.name)}</strong>
          <span class="text-xs muted">${U.escapeHtml(r.displayName || '')}</span>
        </button>`).join('');
      townRes.querySelectorAll('[data-town]').forEach((btn) => btn.addEventListener('click', () => {
        const r = items[Number(btn.dataset.town)];
        const key = window.GR.stateKeyFromText(r.displayName || r.name);
        if (!key || !C.cityPresets[key]) {
          townRes.innerHTML = '<div class="text-xs muted">Couldn\u2019t tell which state that place is in — please pick your state from the list below.</div>';
          return;
        }
        townLabel = r.name;
        citySel.value = key;
        applyPreset();
        updateNote();
        townRes.innerHTML = '';
        townInput.value = r.name;
      }));
    }, 450);
    townInput.addEventListener('input', runTownSearch);

    citySel.addEventListener('change', () => {
      townLabel = '';
      updateNote();
      applyPreset();
    });

    // Save fuel prices
    container.querySelector('#fuelPriceForm').addEventListener('submit', (e) => {
      e.preventDefault();
      S.updateFuelPrices(citySel.value, {
        petrol: container.querySelector('#fpPetrol').value,
        diesel: container.querySelector('#fpDiesel').value,
        cng: container.querySelector('#fpCng').value,
        electricity: container.querySelector('#fpElec').value,
      });
      U.toast('Fuel & energy prices saved — all reports updated!', 'success');
      render(container);
    });

    // Save emission factors
    container.querySelector('#factorsForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const map = {};
      container.querySelectorAll('[data-ef-key]').forEach((inp) => {
        map[inp.dataset.efKey] = inp.value;
      });
      S.updateEmissionFactors(map);
      U.toast('Emission factors updated!', 'success');
      render(container);
    });

    container.querySelector('#btnResetFactors').addEventListener('click', async () => {
      const ok = await U.confirm({
        title: 'Reset emission factors?',
        message: 'All factors will revert to the default India-average assumptions in config.js.',
        confirmText: 'Reset',
      });
      if (!ok) return;
      S.resetEmissionFactors();
      U.toast('Emission factors reset to defaults', 'success');
      render(container);
    });

    // Export JSON
    container.querySelector('#btnExportJson').addEventListener('click', () => {
      const blob = new Blob([S.exportJSON()], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `greenroute-backup-${U.todayISO()}.json`;
      a.click();
      URL.revokeObjectURL(a.href);
      U.toast('Backup JSON downloaded', 'success');
    });

    // Import JSON
    container.querySelector('#importJsonInput').addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          S.importJSON(String(reader.result));
          U.toast('Backup imported successfully!', 'success');
          window.GR.router.go('dashboard');
        } catch (err) {
          U.toast('Could not import file — invalid JSON backup.', 'error');
        }
      };
      reader.readAsText(file);
    });

    // Load / reset demo data
    container.querySelector('#btnReloadDemo').addEventListener('click', async () => {
      const ok = await U.confirm({
        title: 'Reload demo data?',
        message: 'This replaces your current list with the 3 polished sample commutes and sample refill logs.',
        confirmText: 'Load demo data',
      });
      if (!ok) return;
      window.GR.demo.loadDemoData({ replace: true });
      window.GR.router.go('dashboard');
    });

    // Clear all data
    container.querySelector('#btnClearAll').addEventListener('click', async () => {
      const ok = await U.confirm({
        title: 'Clear all saved data?',
        message: 'This permanently deletes every saved commute, refill log, and streak date from this browser.',
        confirmText: 'Clear everything',
        danger: true,
      });
      if (!ok) return;
      S.clearAll();
      U.toast('All local data cleared', 'success');
      window.GR.router.go('dashboard');
    });
  }

  function cleanup() {}

  window.GR.views = window.GR.views || {};
  window.GR.views.settings = { render, cleanup };
})();
