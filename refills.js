/**
 * GreenRoute Daily — Refill / Charging Log (Feature 3 — Key Differentiator)
 * Full-tank-to-full-tank real mileage, refill frequency, actual monthly spend,
 * cost/km, claimed vs real comparison with warning flag, spend chart, CSV export.
 */
(function () {
  window.GR = window.GR || {};
  const C = window.GR.CONFIG;
  const U = window.GR.utils;
  const S = window.GR.storage;
  const E = window.GR.emissions;
  const CH = window.GR.charts;
  const I = window.GR.icon;

  let selectedCommuteId = null;

  function render(container, params) {
    const allCommutes = S.getCommutes();
    const fuelCommutes = allCommutes.filter((c) => E.supportsRefills(c));

    if (!allCommutes.length) {
      container.innerHTML = `<div class="view-enter stack-lg">
        <div class="page-header"><div><h1 class="page-title">Refill & Charging Log</h1><p class="page-subtitle">Turn real fuel bills into true mileage, cost/km, and early efficiency alerts.</p></div></div>
        <div class="empty-state">
          <div class="empty-icon">${I('fuel', 28)}</div>
          <h2 style="margin:0 0 8px">No vehicles saved yet</h2>
          <p class="muted" style="max-width:440px;margin:0 auto 18px">Add a bike, car, EV scooter, or school bus — or load our 3 demo commutes to inspect real-world vs claimed mileage alerts right away.</p>
          <div class="row" style="justify-content:center">
            <button type="button" class="btn btn-primary" id="btnRefDemo">${I('sparkles', 18)} Try demo (3 routes)</button>
            <a href="#capture" class="btn btn-secondary">${I('plus', 18)} Add commute</a>
          </div>
        </div>
      </div>`;
      const b = container.querySelector('#btnRefDemo');
      if (b) b.addEventListener('click', () => { window.GR.demo.loadDemoData({ replace: false }); render(container); });
      return;
    }

    if (params && params.id && fuelCommutes.some((c) => c.id === params.id)) {
      selectedCommuteId = params.id;
    } else if (!selectedCommuteId || !fuelCommutes.some((c) => c.id === selectedCommuteId)) {
      selectedCommuteId = fuelCommutes.length ? fuelCommutes[0].id : null;
    }

    if (!fuelCommutes.length) {
      container.innerHTML = `<div class="view-enter stack-lg">
        <div class="page-header"><div><h1 class="page-title">Refill & Charging Log</h1></div></div>
        <div class="alert alert-info">${I('info', 20)}<div>Your saved commutes use walk/cycle/public transit, so no fuel or charging logs are needed. <a href="#capture">Add a private vehicle commute</a> to track real mileage.</div></div>
      </div>`;
      return;
    }

    const commute = fuelCommutes.find((c) => c.id === selectedCommuteId);
    const fuelType = E.getFuelTypeForCommute(commute) || 'petrol';
    const fm = C.fuelMeta[fuelType] || C.fuelMeta.petrol;
    const isEV = fuelType === 'electricity';
    const logs = S.getRefills(commute.id);
    const { metrics, refills } = E.evaluateCommute(commute);

    const varianceBanner = buildVarianceBanner(refills, isEV);

    container.innerHTML = `<div class="view-enter stack-lg">
      <div class="page-header">
        <div>
          <h1 class="page-title">${isEV ? 'Charging Log' : 'Refill Log'}</h1>
          <p class="page-subtitle">Real-world ${isEV ? 'efficiency' : 'mileage'} using full-tank-to-full-tank logic — our key differentiator.</p>
        </div>
        <div class="row">
          <select id="refCommuteSelect" class="select" aria-label="Select commute vehicle" style="min-width:220px">
            ${fuelCommutes.map((c) => `<option value="${U.escapeHtml(c.id)}" ${c.id === commute.id ? 'selected' : ''}>${U.escapeHtml(c.name)} (${C.modes[c.mode].shortLabel})</option>`).join('')}
          </select>
          ${logs.length ? `<button type="button" class="btn btn-secondary btn-sm" id="btnExportCsv">${I('download', 15)} CSV</button>` : ''}
        </div>
      </div>

      ${!refills.hasLogs ? `<div class="alert alert-info">
        ${I('info', 19)}
        <div>
          <strong>Currently showing estimated values.</strong> Log your first 2 full ${isEV ? 'charges' : 'refills'} with odometer readings below to unlock real-world ${fm.mileageUnit}, refill frequency, and efficiency alerts.
        </div>
      </div>` : ''}

      ${varianceBanner}

      <!-- KPI Analytics Strip -->
      <div class="grid grid-4">
        <div class="kpi-card">
          <span class="kpi-label">Real-world mileage</span>
          <span class="kpi-value font-mono">${refills.realMileage != null ? `${refills.realMileage.toFixed(1)}` : (metrics.mileageUsed ? `${metrics.mileageUsed.toFixed(1)}` : '—')} <span class="text-sm muted">${fm.mileageUnit}</span></span>
          <span class="kpi-note">${refills.hasFullTankPair
            ? `<span class="badge badge-green">Actual (${refills.segments.length} span${refills.segments.length > 1 ? 's' : ''})</span>`
            : `<span class="badge badge-amber">Estimated</span>`}</span>
        </div>

        <div class="kpi-card">
          <span class="kpi-label">${isEV ? 'Charging' : 'Refill'} frequency</span>
          <span class="kpi-value font-mono">${refills.avgDaysBetweenRefills != null ? `Every ${refills.avgDaysBetweenRefills.toFixed(0)}d` : '—'}</span>
          <span class="kpi-note">${logs.length} log${logs.length === 1 ? '' : 's'} recorded</span>
        </div>

        <div class="kpi-card">
          <span class="kpi-label">${refills.hasLogs && logs.length >= 2 ? 'Actual monthly spend' : 'Est. monthly spend'}</span>
          <span class="kpi-value font-mono">${U.formatINR(refills.hasLogs && logs.length >= 2 ? refills.actualMonthlySpend : metrics.costPerMonth)}</span>
          <span class="kpi-note">${refills.hasLogs && logs.length >= 2
            ? `<span class="badge badge-green">From refill log</span>`
            : `<span class="badge badge-amber">Estimated</span>`}</span>
        </div>

        <div class="kpi-card">
          <span class="kpi-label">Cost per km</span>
          <span class="kpi-value font-mono">${refills.actualCostPerKm != null
            ? U.formatINR(refills.actualCostPerKm, true)
            : U.formatINR(metrics.costPerTrip / Math.max(0.1, commute.distanceKm), true)}</span>
          <span class="kpi-note">${refills.avgUnitPrice != null ? `Avg ₹${refills.avgUnitPrice.toFixed(2)}/${fm.unit}` : `Default ₹${S.getSettings().fuelPrices[fuelType]}/${fm.unit}`}</span>
        </div>
      </div>

      <div class="grid grid-2">
        <!-- Add Refill Form -->
        <form class="card stack-md" id="refillForm" novalidate>
          <h2 class="section-title">${I('plus', 18)} Log a ${isEV ? 'Charge' : 'Refill'}</h2>
          <div class="grid grid-2">
            <div class="field">
              <label for="rfDate">Date *</label>
              <input id="rfDate" class="input" type="date" required value="${U.todayISO()}" />
            </div>
            <div class="field">
              <label for="rfQty">Quantity (${fm.unit}) *</label>
              <div class="input-group">
                <input id="rfQty" class="input" type="number" step="0.01" min="0.05" required placeholder="e.g. ${isEV ? '3.5' : '6.0'}" />
                <span class="input-addon">${fm.unit}</span>
              </div>
            </div>
          </div>
          <div class="grid grid-2">
            <div class="field">
              <label for="rfAmount">Amount paid (₹) *</label>
              <div class="input-group">
                <input id="rfAmount" class="input" type="number" step="1" min="0" required placeholder="e.g. ${isEV ? '24' : '620'}" />
                <span class="input-addon">₹</span>
              </div>
            </div>
            <div class="field">
              <label for="rfOdo">Odometer (km, optional)</label>
              <div class="input-group">
                <input id="rfOdo" class="input" type="number" step="1" min="0" placeholder="e.g. ${logs.length && logs[0].odometer ? logs[0].odometer + 220 : 12450}" />
                <span class="input-addon">km</span>
              </div>
            </div>
          </div>
          <label class="checkbox-row">
            <input id="rfFull" type="checkbox" checked />
            <span>${isEV ? 'Full charge (100%)' : 'Full tank fill'} <span class="muted text-xs">(needed for accurate full-to-full mileage)</span></span>
          </label>
          <div class="field">
            <label for="rfNotes">Station / note (optional)</label>
            <input id="rfNotes" class="input" type="text" placeholder="e.g. Shell Ring Road, highway ride" />
          </div>
          <div id="rfError" class="alert alert-error" style="display:none" role="alert"></div>
          <button type="submit" class="btn btn-primary">${I('check', 17)} Add ${isEV ? 'Charging' : 'Refill'} Entry</button>
        </form>

        <!-- Spend Over Time Chart -->
        <section class="card stack-md">
          <div class="row-between">
            <h2 class="section-title" style="margin:0">${I('trendingDown', 18)} ${isEV ? 'Charging' : 'Fuel'} Spend Over Time</h2>
            <span class="badge badge-muted">${refills.hasLogs ? `${U.formatINR(refills.totalSpent)} total` : 'No data yet'}</span>
          </div>
          ${refills.monthlySeries.length
            ? `<div class="chart-wrap"><canvas id="refSpendChart" aria-label="Bar chart of monthly spend"></canvas></div>`
            : `<div class="card-subtle muted text-sm" style="flex:1;display:grid;place-content:center;min-height:200px;text-align:center">Log entries on the left to see your monthly spend chart here.</div>`}
          ${refills.segments.length ? `<div class="card-subtle text-xs muted">
            <strong>Full-tank logic:</strong> Real mileage sums odometer distance divided by all ${fm.unit} added between consecutive full fills (including partial top-ups in between).
            ${refills.segments.slice(-2).map((sg) => `<br>• ${U.formatDate(sg.fromDate)} → ${U.formatDate(sg.toDate)}: <strong>${sg.distanceKm} km ÷ ${sg.quantity.toFixed(1)} ${fm.unit} = ${sg.mileage.toFixed(1)} ${fm.mileageUnit}</strong>${sg.partialCount ? ` (includes ${sg.partialCount} partial)` : ''}`).join('')}
          </div>` : ''}
        </section>
      </div>

      <!-- Log Table -->
      <section class="card stack-md">
        <div class="row-between">
          <h2 class="section-title" style="margin:0">Recorded Entries (${logs.length})</h2>
          <a href="#report/${U.escapeHtml(commute.id)}" class="btn btn-soft btn-sm">View in Report ${I('arrowRight', 15)}</a>
        </div>
        ${logs.length ? `<div class="table-wrap">
          <table class="gr-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Qty</th>
                <th>Amount Paid</th>
                <th>Unit Price</th>
                <th>Odometer</th>
                <th>Type</th>
                <th>Notes</th>
                <th style="text-align:right">Action</th>
              </tr>
            </thead>
            <tbody>
              ${logs.map((r) => `<tr>
                <td>${U.formatDate(r.date)}</td>
                <td class="font-mono">${Number(r.quantity).toFixed(2)} ${fm.unit}</td>
                <td class="font-mono"><strong>${U.formatINR(r.amountPaid)}</strong></td>
                <td class="font-mono muted">₹${(r.amountPaid / Math.max(0.01, r.quantity)).toFixed(2)}/${fm.unit}</td>
                <td class="font-mono">${r.odometer != null ? `${Number(r.odometer).toLocaleString('en-IN')} km` : '—'}</td>
                <td>${r.fullTank !== false ? `<span class="badge badge-green">Full</span>` : `<span class="badge badge-amber">Partial</span>`}</td>
                <td class="muted text-sm">${U.escapeHtml(r.notes || '—')}</td>
                <td style="text-align:right">
                  <button type="button" class="btn btn-ghost btn-icon-sm" data-del-ref="${U.escapeHtml(r.id)}" aria-label="Delete refill from ${U.formatDate(r.date)}">${I('trash', 16)}</button>
                </td>
              </tr>`).join('')}
            </tbody>
          </table>
        </div>` : `<div class="muted text-sm">No refill or charging entries yet for this commute.</div>`}
      </section>
    </div>`;

    // Render Chart.js spend chart
    if (refills.monthlySeries.length) {
      CH.renderSpendChart('refSpend', container.querySelector('#refSpendChart'), refills.monthlySeries, fm.unit);
    }

    // Bindings
    container.querySelector('#refCommuteSelect').addEventListener('change', (e) => {
      selectedCommuteId = e.target.value;
      S.setActiveCommuteId(selectedCommuteId);
      render(container);
    });

    const csvBtn = container.querySelector('#btnExportCsv');
    if (csvBtn) {
      csvBtn.addEventListener('click', () => {
        const header = ['Date', `Quantity (${fm.unit})`, 'Amount Paid (INR)', 'Odometer (km)', 'Full Tank', 'Notes'];
        const rows = logs.map((r) => [r.date, r.quantity, r.amountPaid, r.odometer ?? '', r.fullTank !== false ? 'Yes' : 'No', `"${String(r.notes || '').replace(/"/g, '""')}"`]);
        const csv = [header.join(','), ...rows.map((row) => row.join(','))].join('\n');
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = `greenroute-refills-${commute.id}.csv`;
        a.click();
        URL.revokeObjectURL(a.href);
        U.toast('Exported refill log CSV', 'success');
      });
    }

    container.querySelector('#refillForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const errEl = container.querySelector('#rfError');
      const date = container.querySelector('#rfDate').value;
      const qty = Number(container.querySelector('#rfQty').value);
      const amt = Number(container.querySelector('#rfAmount').value);
      const odoRaw = container.querySelector('#rfOdo').value.trim();
      const odo = odoRaw === '' ? null : Number(odoRaw);
      const fullTank = container.querySelector('#rfFull').checked;
      const notes = container.querySelector('#rfNotes').value.trim();

      if (!date || !qty || qty <= 0 || isNaN(amt) || amt < 0) {
        errEl.style.display = 'flex';
        errEl.innerHTML = `${I('alert', 18)}<div>Please enter a valid date, quantity greater than 0, and non-negative amount paid.</div>`;
        return;
      }
      if (odo != null && (isNaN(odo) || odo < 0)) {
        errEl.style.display = 'flex';
        errEl.innerHTML = `${I('alert', 18)}<div>Odometer reading must be a valid positive number.</div>`;
        return;
      }

      S.upsertRefill({ commuteId: commute.id, date, quantity: qty, amountPaid: amt, odometer: odo, fullTank, notes });
      U.toast('Entry added — mileage & report updated!', 'success');
      render(container);
    });

    container.querySelectorAll('[data-del-ref]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const ok = await U.confirm({
          title: 'Delete this log entry?',
          message: 'Real-world mileage and monthly spend will recalculate immediately.',
          confirmText: 'Delete',
          danger: true,
        });
        if (!ok) return;
        S.deleteRefill(btn.dataset.delRef);
        U.toast('Entry deleted', 'success');
        render(container);
      });
    });
  }

  function buildVarianceBanner(refills, isEV) {
    if (!refills.hasFullTankPair || refills.variancePct == null) return '';
    const pct = Math.abs(refills.variancePct).toFixed(1);
    const real = refills.realMileage.toFixed(1);
    const claimed = refills.claimedMileage.toFixed(1);
    const u = refills.mileageUnit;
    if (refills.varianceStatus === 'severe' || refills.varianceStatus === 'warning') {
      const cls = refills.varianceStatus === 'severe' ? 'alert-error' : 'alert-warn';
      const tip = isEV
        ? 'Check tyre pressure, eco riding mode, and battery health / steep gradients.'
        : 'Check tyre pressure, air filter, spark plug, chain lube, and stop-and-go idling.';
      return `<div class="alert ${cls}" role="alert">
        ${I('alert', 22)}
        <div>
          <strong>Efficiency Alert: Real ${isEV ? 'range' : 'mileage'} is ${pct}% worse than claimed!</strong><br>
          Your full-tank log averages <strong>${real} ${u}</strong> vs claimed <strong>${claimed} ${u}</strong>. ${tip}
        </div>
      </div>`;
    }
    if (refills.varianceStatus === 'better') {
      return `<div class="alert alert-ok">
        ${I('checkCircle', 20)}
        <div><strong>Great job!</strong> Your real-world ${real} ${u} beats the claimed ${claimed} ${u} by <strong>+${pct}%</strong>.</div>
      </div>`;
    }
    return `<div class="alert alert-ok">
      ${I('checkCircle', 20)}
      <div>Real-world ${real} ${u} is right on track with claimed ${claimed} ${u} (${refills.variancePct >= 0 ? '+' : ''}${refills.variancePct.toFixed(1)}%).</div>
    </div>`;
  }

  function cleanup() {
    CH.destroy('refSpend');
  }

  window.GR.views = window.GR.views || {};
  window.GR.views.refills = { render, cleanup };
})();
