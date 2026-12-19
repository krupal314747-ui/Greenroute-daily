/**
 * GreenRoute Daily — The Report & Alternatives Engine (Features 6 & 7)
 * Main shareable output screen:
 *  - Hero "Total potential savings" with animated count-up
 *  - Route map with numbered stops + optional OSRM alternative route overlay
 *  - Current commute summary (distance, time, cost & CO2 day/month/year)
 *  - Real vs claimed mileage insight (when refill data exists)
 *  - School Bus "Per student" view vs separate cars
 *  - Interactive sliders: "I care about Time / Cost / Planet" (live re-rank!)
 *  - Badges: Cheapest, Greenest, Best balance + honest "already best" banner
 *  - Top 3 recommendations ("Saves ₹X/month and Y kg CO2/month" + time diff)
 *  - Plain-words equivalent impact (trees planted/yr, litres avoided, etc.)
 *  - Download report as PDF (html2pdf.js with print stylesheet fallback)
 */
(function () {
  window.GR = window.GR || {};
  const C = window.GR.CONFIG;
  const U = window.GR.utils;
  const S = window.GR.storage;
  const E = window.GR.emissions;
  const R = window.GR.routing;
  const ALT = window.GR.alternatives;
  const CH = window.GR.charts;
  const I = window.GR.icon;

  let reportMap = null;
  let routeLayer = null;
  let currentChartMetric = 'co2';
  let activeAltPolyline = null;
  let osrmRoutes = [];
  let cachedCommute = null;
  let cachedEval = null;
  let cachedOptions = [];
  let activeRenderToken = 0;

  function cleanup() {
    CH.destroy('repAltChart');
    if (reportMap && typeof reportMap.remove === 'function') reportMap.remove();
    reportMap = null;
    routeLayer = null;
    activeAltPolyline = null;
  }

  function renderBadgeHTML(badge) {
    if (badge === 'Cheapest') return `<span class="badge badge-cheapest">💰 Cheapest</span>`;
    if (badge === 'Greenest') return `<span class="badge badge-greenest">🌱 Greenest</span>`;
    if (badge === 'Best balance') return `<span class="badge badge-balance">⚖️ Best balance</span>`;
    return '';
  }

  function renderHeroContent(ranking, metrics) {
    if (ranking.currentIsBest || !ranking.heroPick) {
      // Honest celebration when current commute wins!
      const vsCarMonth = Math.max(0, (C.equivalencies.petrolCarBaselineGPerKm / 1000) * metrics.monthlyKm - metrics.co2KgPerMonth);
      return `<div class="hero">
        <span class="hero-eyebrow">${I('trophy', 15)} Honest Assessment — Rank #1</span>
        <div class="hero-value">You're already on the best option!</div>
        <p class="hero-sub">Based on your current Time / Cost / Planet priorities, <strong>${U.escapeHtml(metrics.modeLabel)}</strong> beats every alternative we checked.</p>
        <div class="hero-stats">
          <div class="hero-stat">
            <div class="hero-stat-label">Monthly cost</div>
            <div class="hero-stat-num">${U.formatINR(metrics.costPerMonth)}</div>
          </div>
          <div class="hero-stat">
            <div class="hero-stat-label">Monthly CO₂</div>
            <div class="hero-stat-num">${U.formatCO2Short(metrics.co2KgPerMonth)}</div>
          </div>
          <div class="hero-stat">
            <div class="hero-stat-label">CO₂ saved vs solo car</div>
            <div class="hero-stat-num">${U.formatCO2Short(vsCarMonth)}/mo</div>
          </div>
          <div class="hero-stat">
            <div class="hero-stat-label">Eco score</div>
            <div class="hero-stat-num">${metrics.ecoScore}/100</div>
          </div>
        </div>
      </div>`;
    }

    const pick = ranking.heroPick;
    const maxMoney = ranking.maxMoneyAlt && ranking.maxMoneyAlt.savesMoneyMonth > 0 ? ranking.maxMoneyAlt : pick;
    const maxCo2 = ranking.maxCo2Alt && ranking.maxCo2Alt.savesCo2Month > 0 ? ranking.maxCo2Alt : pick;
    const yearlyMoney = Math.max(0, maxMoney.savesMoneyYear);
    const yearlyCo2 = Math.max(0, maxCo2.savesCo2Year);

    return `<div class="hero">
      <span class="hero-eyebrow">${I('sparkles', 15)} Total Potential Savings</span>
      <div class="hero-value" id="heroSavingsVal" data-target="${Math.round(yearlyMoney)}">${U.formatINR(yearlyMoney)}<span style="font-size:0.42em;font-weight:700;opacity:0.88"> / year</span></div>
      <p class="hero-sub">
        Up to <strong>${U.formatINR(Math.max(0, maxMoney.savesMoneyMonth))}/month</strong> (${U.escapeHtml(maxMoney.title)}) and
        <strong>${U.formatCO2Short(yearlyCo2)} CO₂/year</strong> (${U.escapeHtml(maxCo2.title)}).
        Top balanced pick: <strong>${U.escapeHtml(pick.title)}</strong>.
      </p>
      <div class="hero-stats">
        <div class="hero-stat">
          <div class="hero-stat-label">Balanced pick saves</div>
          <div class="hero-stat-num" id="heroPickMoney">${pick.savesMoneyMonth >= 0 ? U.formatINR(pick.savesMoneyMonth) : `−${U.formatINR(Math.abs(pick.savesMoneyMonth))}`}/mo</div>
        </div>
        <div class="hero-stat">
          <div class="hero-stat-label">CO₂ cut (balanced)</div>
          <div class="hero-stat-num" id="heroPickCo2">${pick.savesCo2Month >= 0 ? U.formatCO2Short(pick.savesCo2Month) : `0 kg`}/mo</div>
        </div>
        <div class="hero-stat">
          <div class="hero-stat-label">Max CO₂ cut / year</div>
          <div class="hero-stat-num" id="heroMaxCo2">${U.formatCO2Short(yearlyCo2)}</div>
        </div>
        <div class="hero-stat">
          <div class="hero-stat-label">Time change (balanced)</div>
          <div class="hero-stat-num">${pick.timeDiffMin === 0 ? 'Same' : pick.timeDiffMin > 0 ? `+${pick.timeDiffMin} min` : `${pick.timeDiffMin} min`}</div>
        </div>
      </div>
    </div>`;
  }

  function renderTop3HTML(ranking) {
    if (!ranking.top3.length) return '';
    return ranking.top3.map((alt, i) => {
      const mText = alt.savesMoneyMonth >= 0
        ? `Saves <strong>${U.formatINR(alt.savesMoneyMonth)}/month</strong>`
        : `Costs <strong>+${U.formatINR(Math.abs(alt.savesMoneyMonth))}/month</strong>`;
      const cText = alt.savesCo2Month >= 0
        ? `and <strong>${U.formatCO2Short(alt.savesCo2Month)} CO₂/month</strong>`
        : `(<strong>+${U.formatCO2Short(Math.abs(alt.savesCo2Month))} CO₂/mo</strong>)`;
      const tText = alt.timeDiffMin === 0 ? 'Same travel time'
        : alt.timeDiffMin > 0 ? `+${alt.timeDiffMin} min longer`
        : `${Math.abs(alt.timeDiffMin)} min faster`;
      return `<article class="alt-card ${i === 0 && !ranking.currentIsBest ? 'is-top' : ''}">
        <div class="row-between">
          <div class="row" style="gap:8px">
            <span style="width:32px;height:32px;border-radius:10px;background:var(--primary-soft);color:var(--primary-text);display:grid;place-items:center">${I(alt.icon, 18)}</span>
            <div>
              <strong style="font-size:0.96rem">${U.escapeHtml(alt.title)}</strong>
              <div class="muted text-xs">${U.escapeHtml(alt.subtitle)}</div>
            </div>
          </div>
          <span class="badge badge-muted font-mono">Score ${alt.weightedScore}</span>
        </div>
        <div class="row" style="gap:6px">${alt.badges.map(renderBadgeHTML).join('')}</div>
        <div class="text-sm" style="line-height:1.45">
          ${mText} ${cText} • <span class="muted">${I('clock', 13)} ${tText}</span>
        </div>
        <div class="muted text-xs">${U.escapeHtml(alt.tip)}</div>
        ${alt.type === 'route' && alt.routePolyline ? `<button type="button" class="btn btn-secondary btn-sm no-print" data-preview-route="${U.escapeHtml(alt.id)}">${I('route', 14)} Preview route on map</button>` : ''}
      </article>`;
    }).join('');
  }

  function renderRankedListHTML(ranking) {
    return `<div class="table-wrap">
      <table class="gr-table">
        <thead>
          <tr>
            <th>#</th>
            <th>Option</th>
            <th>Time / trip</th>
            <th>Cost / mo</th>
            <th>CO₂ / mo</th>
            <th>Score</th>
            <th class="no-print">Action</th>
          </tr>
        </thead>
        <tbody>
          ${ranking.ranked.map((opt, idx) => `
            <tr class="${opt.isCurrent ? 'row-current' : ''}">
              <td class="font-mono"><strong>${idx + 1}</strong></td>
              <td>
                <div class="row" style="gap:8px;flex-wrap:nowrap">
                  ${I(opt.icon, 18)}
                  <div>
                    <div style="font-weight:700">${U.escapeHtml(opt.title)} ${opt.isCurrent ? '<span class="badge badge-teal">You</span>' : ''}</div>
                    <div class="row" style="gap:4px;margin-top:3px">${opt.badges.map(renderBadgeHTML).join('')}</div>
                  </div>
                </div>
              </td>
              <td class="font-mono">
                ${U.formatDuration(opt.metrics.durationMin)}
                ${!opt.isCurrent && opt.timeDiffMin !== 0 ? `<div class="text-xs muted">${opt.timeDiffMin > 0 ? `+${opt.timeDiffMin}` : opt.timeDiffMin} min</div>` : ''}
              </td>
              <td class="font-mono">
                <strong>${U.formatINR(opt.metrics.costPerMonth)}</strong>
                ${!opt.isCurrent ? `<div class="text-xs ${opt.savesMoneyMonth >= 0 ? 'text-primary' : 'text-danger'}">${opt.savesMoneyMonth >= 0 ? `Save ${U.formatINR(opt.savesMoneyMonth)}` : `+${U.formatINR(Math.abs(opt.savesMoneyMonth))}`}</div>` : ''}
              </td>
              <td class="font-mono">
                <strong>${U.formatCO2Short(opt.metrics.co2KgPerMonth)}</strong>
                ${!opt.isCurrent ? `<div class="text-xs ${opt.savesCo2Month >= 0 ? 'text-primary' : 'text-danger'}">${opt.savesCo2Month >= 0 ? `−${U.formatCO2Short(opt.savesCo2Month)}` : `+${U.formatCO2Short(Math.abs(opt.savesCo2Month))}`}</div>` : ''}
              </td>
              <td style="min-width:110px">
                <div class="row-between text-xs" style="margin-bottom:3px"><strong class="font-mono">${opt.weightedScore}</strong><span class="muted">/100</span></div>
                <div class="score-bar"><span style="width:${opt.weightedScore}%"></span></div>
              </td>
              <td class="no-print">
                ${opt.type === 'route' && opt.routePolyline
                  ? `<button type="button" class="btn btn-secondary btn-sm" data-preview-route="${U.escapeHtml(opt.id)}">Show on map</button>`
                  : opt.isCurrent ? `<span class="muted text-xs">Active</span>` : `<span class="muted text-xs">${opt.type === 'mode' ? 'Mode swap' : '—'}</span>`}
              </td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>`;
  }

  function renderEquivalenciesHTML(ranking, metrics) {
    const target = ranking.maxCo2Alt && ranking.maxCo2Alt.savesCo2Year > 0
      ? ranking.maxCo2Alt
      : ranking.heroPick;
    const co2SavedYear = target ? Math.max(0, target.savesCo2Year) : 0;
    const fuelSavedYear = target && (metrics.fuelType === 'petrol' || metrics.fuelType === 'diesel')
      ? Math.max(0, metrics.fuelLitresPerYear - (target.metrics.fuelLitresPerYear || 0))
      : null;
    const eq = E.computeEquivalencies(co2SavedYear, fuelSavedYear, metrics.fuelType);

    if (co2SavedYear <= 0.5) {
      const vsCarYear = Math.max(0, ((C.equivalencies.petrolCarBaselineGPerKm / 1000) * metrics.monthlyKm - metrics.co2KgPerMonth) * 12);
      const eqCar = E.computeEquivalencies(vsCarYear, null, 'L');
      return `<div class="card stack-md">
        <h2 class="section-title">${I('tree', 19)} Equivalent Impact (vs Driving a Solo Petrol Car)</h2>
        <div class="grid grid-3">
          <div class="card-subtle stack-sm">
            <span class="text-primary">${I('tree', 24)}</span>
            <div class="kpi-value font-mono">${eqCar.treesPerYear.toFixed(1)} trees/yr</div>
            <div class="muted text-sm">Same CO₂ absorbed by mature trees each year</div>
          </div>
          <div class="card-subtle stack-sm">
            <span class="text-primary">${I('droplet', 24)}</span>
            <div class="kpi-value font-mono">${Math.round(eqCar.petrolLitresAvoided)} L/yr</div>
            <div class="muted text-sm">Equivalent petrol kept unburned every year</div>
          </div>
          <div class="card-subtle stack-sm">
            <span class="text-primary">${I('car', 24)}</span>
            <div class="kpi-value font-mono">${Math.round(eqCar.carKmAvoided).toLocaleString('en-IN')} km</div>
            <div class="muted text-sm">Solo car driving equivalent avoided per year</div>
          </div>
        </div>
      </div>`;
    }

    return `<div class="card stack-md">
      <div class="row-between">
        <h2 class="section-title" style="margin:0">${I('tree', 19)} Real-World Equivalent Impact</h2>
        <span class="badge badge-green">Switching to ${U.escapeHtml(target.title)}</span>
      </div>
      <p class="muted text-sm" style="margin:-6px 0 0">Cutting <strong>${U.formatCO2Short(co2SavedYear)} of CO₂ per year</strong> is roughly equal to:</p>
      <div class="grid grid-3">
        <div class="card-subtle stack-sm">
          <span class="text-primary">${I('tree', 24)}</span>
          <div class="kpi-value font-mono">${eq.treesPerYear.toFixed(1)} trees</div>
          <div class="muted text-sm">Planted & absorbing CO₂ every single year</div>
        </div>
        <div class="card-subtle stack-sm">
          <span class="text-primary">${I('droplet', 24)}</span>
          <div class="kpi-value font-mono">${Math.round(eq.petrolLitresAvoided)} L</div>
          <div class="muted text-sm">Litres of fuel avoided per year</div>
        </div>
        <div class="card-subtle stack-sm">
          <span class="text-primary">${I('zap', 24)}</span>
          <div class="kpi-value font-mono">${Math.round(eq.phoneCharges).toLocaleString('en-IN')}</div>
          <div class="muted text-sm">Full smartphone charges saved (India grid)</div>
        </div>
      </div>
    </div>`;
  }

  function renderSchoolBusSection(commute, metrics) {
    const ps = metrics.perStudent;
    if (!ps) return '';
    const maxCost = Math.max(1, ps.busCostPerStudentMonth, ps.carCostPerStudentMonth);
    const maxCo2 = Math.max(1, ps.busCo2PerStudentMonth, ps.carCo2PerStudentMonth);
    const costPctBus = Math.round((ps.busCostPerStudentMonth / maxCost) * 100);
    const costPctCar = Math.round((ps.carCostPerStudentMonth / maxCost) * 100);
    const co2PctBus = Math.round((ps.busCo2PerStudentMonth / maxCo2) * 100);
    const co2PctCar = Math.round((ps.carCo2PerStudentMonth / maxCo2) * 100);

    return `<section class="card stack-md" style="border-color:color-mix(in srgb, var(--primary) 45%, transparent)">
      <div class="row-between">
        <div>
          <h2 class="section-title" style="margin:0">${I('users', 19)} School Bus — "Per Student" Impact View</h2>
          <p class="muted text-sm" style="margin:4px 0 0">Comparing <strong>${ps.students} students</strong> on this bus vs travelling in <strong>${ps.carCount} separate petrol cars</strong> (~${ps.studentsPerCar} students/car).</p>
        </div>
        <div class="row no-print">
          <label class="text-xs muted" for="sbStudents">Students:</label>
          <input id="sbStudents" class="input" type="number" min="5" max="120" value="${ps.students}" style="width:76px;min-height:36px" />
          <label class="text-xs muted" for="sbPerCar">Per car:</label>
          <input id="sbPerCar" class="input" type="number" min="1" max="5" step="0.5" value="${ps.studentsPerCar}" style="width:72px;min-height:36px" />
        </div>
      </div>

      <div class="grid grid-4">
        <div class="kpi-card">
          <span class="kpi-label">Cost / student / mo</span>
          <span class="kpi-value font-mono text-primary">${U.formatINR(ps.busCostPerStudentMonth)}</span>
          <span class="kpi-note">vs ${U.formatINR(ps.carCostPerStudentMonth)} in cars</span>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">CO₂ / student / mo</span>
          <span class="kpi-value font-mono text-primary">${U.formatCO2Short(ps.busCo2PerStudentMonth)}</span>
          <span class="kpi-note">vs ${U.formatCO2Short(ps.carCo2PerStudentMonth)} in cars</span>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">Cars kept off road</span>
          <span class="kpi-value font-mono">${ps.carsReplaced} cars</span>
          <span class="kpi-note">Every school morning & afternoon</span>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">Whole bus CO₂ saved/yr</span>
          <span class="kpi-value font-mono text-primary">${(ps.totalBusFleetCo2SavedYear / 1000).toFixed(2)} t</span>
          <span class="kpi-note">${Math.round(ps.totalBusFleetCo2SavedYear).toLocaleString('en-IN')} kg CO₂/yr</span>
        </div>
      </div>

      <div class="grid grid-2">
        <div class="card-subtle">
          <div class="row-between text-sm"><strong>Monthly CO₂ per student</strong><span class="badge badge-green">Bus cuts ${Math.max(0, Math.round((1 - ps.busCo2PerStudentMonth / Math.max(0.1, ps.carCo2PerStudentMonth)) * 100))}%</span></div>
          <div class="text-xs muted" style="margin-top:8px">School Bus: <strong>${U.formatCO2Short(ps.busCo2PerStudentMonth)}</strong></div>
          <div class="compare-bar-track"><div class="compare-bar-fill" style="width:${co2PctBus}%;background:var(--primary)"></div></div>
          <div class="text-xs muted" style="margin-top:10px">Separate Cars (${ps.carMileage} km/L): <strong>${U.formatCO2Short(ps.carCo2PerStudentMonth)}</strong></div>
          <div class="compare-bar-track"><div class="compare-bar-fill" style="width:${co2PctCar}%;background:#dc2626"></div></div>
        </div>
        <div class="card-subtle">
          <div class="row-between text-sm"><strong>Monthly Cost per student</strong><span class="badge badge-blue">Save ${U.formatINR(Math.max(0, ps.costSavedPerStudentMonth))}/mo</span></div>
          <div class="text-xs muted" style="margin-top:8px">School Bus: <strong>${U.formatINR(ps.busCostPerStudentMonth)}</strong></div>
          <div class="compare-bar-track"><div class="compare-bar-fill" style="width:${costPctBus}%;background:var(--teal)"></div></div>
          <div class="text-xs muted" style="margin-top:10px">Separate Cars: <strong>${U.formatINR(ps.carCostPerStudentMonth)}</strong></div>
          <div class="compare-bar-track"><div class="compare-bar-fill" style="width:${costPctCar}%;background:#d97706"></div></div>
        </div>
      </div>
    </section>`;
  }

  function renderRealMileageInsight(commute, refills) {
    if (!E.supportsRefills(commute)) return '';
    if (!refills.hasLogs) {
      return `<div class="alert alert-info no-print">
        ${I('fuel', 20)}
        <div style="flex:1">
          <strong>Want real-world numbers instead of estimates?</strong>
          Log 2 full fills in the <a href="#refills/${U.escapeHtml(commute.id)}">Refill / Charging Log</a> to unlock real mileage vs claimed mileage alerts.
        </div>
      </div>`;
    }
    if (!refills.hasFullTankPair) {
      return `<div class="alert alert-info">
        ${I('fuel', 20)}
        <div><strong>${refills.count} refill log${refills.count > 1 ? 's' : ''} recorded</strong> (total spend ${U.formatINR(refills.totalSpent)}). Add odometer readings on 2 full fills to compute real-world ${refills.mileageUnit}.</div>
      </div>`;
    }
    const isWarn = refills.varianceStatus === 'warning' || refills.varianceStatus === 'severe';
    const cls = refills.varianceStatus === 'severe' ? 'alert-error' : isWarn ? 'alert-warn' : 'alert-ok';
    const pct = `${refills.variancePct >= 0 ? '+' : ''}${refills.variancePct.toFixed(1)}%`;
    return `<div class="alert ${cls}">
      ${I(isWarn ? 'alert' : 'checkCircle', 22)}
      <div style="flex:1">
        <strong>Real vs Claimed Mileage Insight:</strong>
        Your logged full-tank average is <strong>${refills.realMileage.toFixed(1)} ${refills.mileageUnit}</strong> vs claimed <strong>${refills.claimedMileage.toFixed(1)} ${refills.mileageUnit}</strong> (<strong>${pct}</strong>).
        Avg refill every <strong>${refills.avgDaysBetweenRefills ? refills.avgDaysBetweenRefills.toFixed(0) : '—'} days</strong> • Cost/km <strong>${U.formatINR(refills.actualCostPerKm, true)}</strong>.
        ${isWarn ? '<br><em>Flagged: real efficiency is significantly worse than claimed — check tyres, filters, or riding habits.</em>' : ''}
      </div>
      <a href="#refills/${U.escapeHtml(commute.id)}" class="btn btn-secondary btn-sm no-print">Open log</a>
    </div>`;
  }

  function updateRankDependentUI(container) {
    const weights = S.getWeights();
    const ranking = ALT.rankAlternatives(cachedOptions, weights, cachedEval.metrics);

    const wSum = (weights.time + weights.cost + weights.planet) || 1;
    const lblT = container.querySelector('#wTimePct');
    const lblC = container.querySelector('#wCostPct');
    const lblP = container.querySelector('#wPlanetPct');
    if (lblT) lblT.textContent = `${Math.round((weights.time / wSum) * 100)}%`;
    if (lblC) lblC.textContent = `${Math.round((weights.cost / wSum) * 100)}%`;
    if (lblP) lblP.textContent = `${Math.round((weights.planet / wSum) * 100)}%`;

    const heroSlot = container.querySelector('#reportHeroSlot');
    if (heroSlot) heroSlot.innerHTML = renderHeroContent(ranking, cachedEval.metrics);

    const top3Slot = container.querySelector('#top3Slot');
    if (top3Slot) top3Slot.innerHTML = renderTop3HTML(ranking);

    const honestSlot = container.querySelector('#honestSlot');
    if (honestSlot) {
      honestSlot.innerHTML = ranking.currentIsBest
        ? `<div class="alert alert-ok">${I('trophy', 20)}<div><strong>Honest check:</strong> Your current commute already ranks <strong>#1</strong> for your selected priorities! Moving the sliders lets you explore trade-offs.</div></div>`
        : '';
    }

    const eqSlot = container.querySelector('#equivSlot');
    if (eqSlot) eqSlot.innerHTML = renderEquivalenciesHTML(ranking, cachedEval.metrics);

    const tableSlot = container.querySelector('#rankedTableSlot');
    if (tableSlot) tableSlot.innerHTML = renderRankedListHTML(ranking);

    // Comparison Chart
    const chartCanvas = container.querySelector('#repAltChart');
    if (chartCanvas) CH.renderAltCompareChart('repAltChart', chartCanvas, ranking.ranked, currentChartMetric);

    // Bind route preview buttons
    container.querySelectorAll('[data-preview-route]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const opt = cachedOptions.find((o) => o.id === btn.dataset.previewRoute);
        if (opt && opt.routePolyline) {
          activeAltPolyline = opt.routePolyline;
          const clearOverlayBtn = container.querySelector('#btnClearAltLine');
          if (clearOverlayBtn) clearOverlayBtn.style.display = 'inline-flex';
          redrawReportMap();
          const mapEl = container.querySelector('#reportMap');
          if (mapEl) mapEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
          U.toast(`Overlaying ${opt.title} in blue dashed line`, 'info');
        }
      });
    });

    return ranking;
  }

  function redrawReportMap() {
    if (!reportMap || !cachedCommute) return;
    if (routeLayer && reportMap.removeLayer) reportMap.removeLayer(routeLayer);
    const poly = (cachedCommute._livePolyline && cachedCommute._livePolyline.length >= 2)
      ? cachedCommute._livePolyline
      : (cachedCommute.polyline && cachedCommute.polyline.length >= 2 ? cachedCommute.polyline : cachedCommute.stops.map((s) => [s.lat, s.lng]));
    routeLayer = R.drawRouteOnMap(reportMap, cachedCommute.stops || [], poly, activeAltPolyline, cachedCommute.routeSource === 'fallback');
  }

  function exportReportPDF(commute) {
    const target = document.getElementById('reportPrintable');
    if (!target) { window.print(); return; }
    const filename = `GreenRoute-Report-${commute.name.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.pdf`;

    if (typeof window.html2pdf === 'function') {
      U.toast('Generating PDF report…', 'info');
      document.body.classList.add('pdf-exporting');
      const opt = {
        margin: [8, 8, 8, 8],
        filename,
        image: { type: 'jpeg', quality: 0.94 },
        html2canvas: { scale: 1.6, useCORS: true, logging: false },
        jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' },
        pagebreak: { mode: ['avoid-all', 'css', 'legacy'] },
      };
      window.html2pdf().set(opt).from(target).save()
        .then(() => {
          document.body.classList.remove('pdf-exporting');
          U.toast('PDF downloaded!', 'success');
        })
        .catch(() => {
          document.body.classList.remove('pdf-exporting');
          U.toast('Opening print dialog to save as PDF…', 'warn');
          window.print();
        });
    } else {
      U.toast('Opening print dialog — choose "Save as PDF".', 'info');
      window.print();
    }
  }

  function render(container, params) {
    cleanup();
    const token = ++activeRenderToken;
    const commutes = S.getCommutes();

    if (!commutes.length) {
      container.innerHTML = `<div class="view-enter stack-lg">
        <div class="page-header"><div><h1 class="page-title">Commute Report</h1></div></div>
        <div class="empty-state">
          <div class="empty-icon">${I('fileText', 28)}</div>
          <h2 style="margin:0 0 8px">No saved commutes to report yet</h2>
          <p class="muted" style="max-width:440px;margin:0 auto 18px">Create a commute or load the 3 sample routes to inspect your savings report, interactive sliders, and PDF export.</p>
          <div class="row" style="justify-content:center">
            <button type="button" class="btn btn-primary" id="btnRepDemo">${I('sparkles', 18)} Try demo (3 routes)</button>
            <a href="#capture" class="btn btn-secondary">${I('plus', 18)} Add commute</a>
          </div>
        </div>
      </div>`;
      const dBtn = container.querySelector('#btnRepDemo');
      if (dBtn) dBtn.addEventListener('click', () => {
        window.GR.demo.loadDemoData({ replace: false });
        window.GR.router.go('report', { id: 'demo_petrol_bike' });
      });
      return;
    }

    const id = (params && params.id && commutes.some((c) => c.id === params.id))
      ? params.id
      : S.getActiveCommuteId();
    S.setActiveCommuteId(id);
    const commute = S.getCommute(id);
    cachedCommute = { ...commute };
    cachedEval = E.evaluateCommute(commute);
    const { metrics, refills } = cachedEval;
    const band = E.ecoBand(metrics.ecoScore);
    const weights = S.getWeights();

    osrmRoutes = Array.isArray(commute.osrmRoutesCache) ? commute.osrmRoutesCache : [];
    cachedOptions = ALT.buildAlternativeOptions(commute, metrics, osrmRoutes);
    const initialRanking = ALT.rankAlternatives(cachedOptions, weights, metrics);

    container.innerHTML = `<div class="view-enter stack-lg" id="reportPrintable">
      <!-- Report Header Controls -->
      <div class="page-header">
        <div>
          <div class="row" style="gap:8px">
            <span class="badge ${band.badgeClass}">${band.label} • Eco ${metrics.ecoScore}/100</span>
            <span class="badge ${metrics.dataSource === 'actual' ? 'badge-green' : 'badge-amber'}">${metrics.dataSource === 'actual' ? 'Actual (refill log)' : 'Estimated'}</span>
          </div>
          <h1 class="page-title" style="margin-top:6px">${U.escapeHtml(commute.name)}</h1>
          <p class="page-subtitle">
            ${I(metrics.icon, 16)} ${U.escapeHtml(metrics.modeLabel)} •
            ${U.formatDistance(commute.distanceKm)} one-way •
            ${commute.tripsPerDay === 2 ? 'Round-trip' : 'One-way'} × ${commute.daysPerWeek} days/wk •
            Departs ${U.escapeHtml(commute.departureTime || '08:30')}
          </p>
        </div>
        <div class="row no-print">
          <select id="repCommuteSelect" class="select" aria-label="Switch saved commute" style="min-width:210px">
            ${commutes.map((c) => `<option value="${U.escapeHtml(c.id)}" ${c.id === commute.id ? 'selected' : ''}>${U.escapeHtml(c.name)}</option>`).join('')}
          </select>
          <a href="#capture/edit/${U.escapeHtml(commute.id)}" class="btn btn-secondary">${I('edit', 16)} Edit</a>
          <button type="button" class="btn btn-primary" id="btnDownloadPdf">${I('download', 17)} Download PDF</button>
        </div>
      </div>

      <!-- Hero Savings Banner -->
      <div id="reportHeroSlot">${renderHeroContent(initialRanking, metrics)}</div>

      <!-- Current Commute Summary (Day / Month / Year) -->
      <section class="card stack-md">
        <div class="row-between">
          <h2 class="section-title" style="margin:0">Current Commute Summary</h2>
          <div class="eco-ring lg ${band.key}" style="--score:${metrics.ecoScore}" aria-label="Eco score ${metrics.ecoScore} out of 100"><span>${metrics.ecoScore}</span></div>
        </div>
        <div class="grid grid-4">
          <div class="kpi-card">
            <span class="kpi-label">Distance / Time</span>
            <span class="kpi-value font-mono">${U.formatDistance(commute.distanceKm)}</span>
            <span class="kpi-note">${U.formatDuration(metrics.durationMin)} per trip (${Math.round(metrics.monthlyKm)} km/mo)</span>
          </div>
          <div class="kpi-card">
            <span class="kpi-label">Cost / Day</span>
            <span class="kpi-value font-mono">${U.formatINR(metrics.costPerDay)}</span>
            <span class="kpi-note">${U.formatINR(metrics.costPerTrip, true)} per trip</span>
          </div>
          <div class="kpi-card">
            <span class="kpi-label">Cost / Month & Year</span>
            <span class="kpi-value font-mono">${U.formatINR(metrics.costPerMonth)}</span>
            <span class="kpi-note">${U.formatINR(metrics.costPerYear)} / year</span>
          </div>
          <div class="kpi-card">
            <span class="kpi-label">CO₂ Impact</span>
            <span class="kpi-value font-mono">${U.formatCO2Short(metrics.co2KgPerMonth)}<span class="text-xs muted">/mo</span></span>
            <span class="kpi-note">${U.formatCO2Short(metrics.co2KgPerDay)}/day • ${U.formatCO2Short(metrics.co2KgPerYear)}/yr</span>
          </div>
        </div>
        <div class="text-xs muted">
          Basis: ${U.escapeHtml(metrics.costNote)} • Emission intensity: <strong>${Math.round(metrics.gPerPkm)} g CO₂/passenger-km</strong> •
          <a href="#settings">Adjust prices & emission factors</a>
        </div>
      </section>

      <!-- Real vs Claimed Mileage Insight -->
      ${renderRealMileageInsight(commute, refills)}

      <!-- School Bus Special "Per Student" View -->
      ${renderSchoolBusSection(commute, metrics)}

      <!-- Route Map + Stop List -->
      <section class="card stack-md">
        <div class="row-between">
          <h2 class="section-title" style="margin:0">${I('mapPin', 19)} Route Map & Stops (${(commute.stops || []).length})</h2>
          <div class="row no-print">
            <span id="osrmAltBadge" class="badge badge-muted">${osrmRoutes.length > 1 ? `${osrmRoutes.length - 1} alt road route${osrmRoutes.length > 2 ? 's' : ''}` : 'Checking OSRM alternatives…'}</span>
            <button type="button" class="btn btn-ghost btn-sm" id="btnClearAltLine" style="display:none">${I('x', 14)} Clear overlay</button>
          </div>
        </div>
        <div class="map-box map-box-lg" id="reportMap" aria-label="Commute route map with numbered stops"></div>
        ${(commute.stops || []).length ? `<div class="row" style="gap:6px">
          ${commute.stops.map((s, idx) => {
            const isFirst = idx === 0;
            const isLast = idx === commute.stops.length - 1 && commute.stops.length > 1;
            const cls = isFirst ? 'badge-green' : isLast ? 'badge-red' : 'badge-teal';
            return `<span class="badge ${cls}">${idx + 1}. ${U.escapeHtml(s.name || 'Stop')}</span>`;
          }).join('')}
        </div>` : ''}
      </section>

      <!-- Top 3 Recommendations -->
      <section class="card stack-md">
        <div class="row-between">
          <h2 class="section-title" style="margin:0">${I('sparkles', 19)} Top 3 Recommendations</h2>
          <span class="text-xs muted">Updates live as you move the sliders below</span>
        </div>
        <div id="honestSlot"></div>
        <div class="grid grid-3" id="top3Slot">${renderTop3HTML(initialRanking)}</div>
      </section>

      <!-- Interactive Priority Sliders & Full Comparison -->
      <section class="card stack-md">
        <div class="row-between">
          <h2 class="section-title" style="margin:0">${I('sliders', 19)} Tune Your Priorities</h2>
          <button type="button" class="btn btn-ghost btn-sm no-print" id="btnResetSliders">${I('refresh', 14)} Balanced reset</button>
        </div>
        <p class="muted text-sm" style="margin:-6px 0 0">Move the sliders below to re-rank every alternative mode and OSRM road route live.</p>

        <div class="grid grid-3 no-print">
          <div class="slider-wrap card-subtle">
            <div class="row-between"><label for="slTime"><strong>I care about Time</strong></label><span class="badge badge-blue font-mono" id="wTimePct">${initialRanking.normalizedWeights.time}%</span></div>
            <input id="slTime" class="gr-slider" type="range" min="0" max="100" value="${weights.time}" aria-label="Weight for travel time" />
          </div>
          <div class="slider-wrap card-subtle">
            <div class="row-between"><label for="slCost"><strong>I care about Cost</strong></label><span class="badge badge-amber font-mono" id="wCostPct">${initialRanking.normalizedWeights.cost}%</span></div>
            <input id="slCost" class="gr-slider" type="range" min="0" max="100" value="${weights.cost}" aria-label="Weight for cost savings" />
          </div>
          <div class="slider-wrap card-subtle">
            <div class="row-between"><label for="slPlanet"><strong>I care about Planet</strong></label><span class="badge badge-green font-mono" id="wPlanetPct">${initialRanking.normalizedWeights.planet}%</span></div>
            <input id="slPlanet" class="gr-slider" type="range" min="0" max="100" value="${weights.planet}" aria-label="Weight for lower CO2 emissions" />
          </div>
        </div>

        <div class="row-between" style="margin-top:4px">
          <strong class="text-sm">Visual comparison (top options)</strong>
          <div class="row no-print" style="gap:6px">
            <button type="button" class="btn btn-sm ${currentChartMetric === 'co2' ? 'btn-primary' : 'btn-secondary'}" data-chart-metric="co2">CO₂ / mo</button>
            <button type="button" class="btn btn-sm ${currentChartMetric === 'cost' ? 'btn-primary' : 'btn-secondary'}" data-chart-metric="cost">Cost (₹) / mo</button>
          </div>
        </div>
        <div class="chart-wrap"><canvas id="repAltChart" aria-label="Comparison chart of commute alternatives"></canvas></div>

        <div id="rankedTableSlot">${renderRankedListHTML(initialRanking)}</div>
      </section>

      <!-- Equivalent Impact in Plain Words -->
      <div id="equivSlot">${renderEquivalenciesHTML(initialRanking, metrics)}</div>

      <!-- Transparency note inside PDF too -->
      <div class="card-subtle text-xs muted">
        <strong>How we calculate this:</strong> Monthly trips = days/week × ${C.weeksPerMonth} weeks/mo × trips/day.
        Private vehicle CO₂ = (km ÷ mileage) × fuel emission factor.
        Public transit CO₂ = km × g CO₂/passenger-km factor.
        Full-tank-to-full-tank logs override claimed mileage automatically.
        Generated by ${C.appName} on ${U.formatDate(new Date().toISOString())}.
      </div>
    </div>`;

    // Animate Hero count-up on load!
    const heroNumEl = container.querySelector('#heroSavingsVal');
    if (heroNumEl && heroNumEl.dataset.target) {
      const target = Number(heroNumEl.dataset.target);
      U.animateCountUp(heroNumEl, target, (v) => `${U.formatINR(v)}`, 750);
      setTimeout(() => {
        if (heroNumEl.isConnected) {
          heroNumEl.innerHTML = `${U.formatINR(target)}<span style="font-size:0.42em;font-weight:700;opacity:0.88"> / year</span>`;
        }
      }, 780);
    }

    // Init Leaflet map
    const mapEl = container.querySelector('#reportMap');
    const center = (commute.stops && commute.stops.length) ? [commute.stops[0].lat, commute.stops[0].lng] : C.mapDefaultCenter;
    reportMap = R.createMap(mapEl, { center, zoom: 12 });
    redrawReportMap();
    setTimeout(() => { if (reportMap && reportMap.invalidateSize) reportMap.invalidateSize(); }, 180);

    // Chart init
    const chartCanvas = container.querySelector('#repAltChart');
    if (chartCanvas) CH.renderAltCompareChart('repAltChart', chartCanvas, initialRanking.ranked, currentChartMetric);

    // Bind events
    container.querySelector('#repCommuteSelect').addEventListener('change', (e) => {
      window.GR.router.go('report', { id: e.target.value });
    });
    container.querySelector('#btnDownloadPdf').addEventListener('click', () => exportReportPDF(commute));

    const clearOverlayBtn = container.querySelector('#btnClearAltLine');
    if (clearOverlayBtn) {
      clearOverlayBtn.addEventListener('click', () => {
        activeAltPolyline = null;
        clearOverlayBtn.style.display = 'none';
        redrawReportMap();
      });
    }

    // School bus interactive sliders/inputs
    const sbStudents = container.querySelector('#sbStudents');
    const sbPerCar = container.querySelector('#sbPerCar');
    const updateSchoolBus = () => {
      const next = S.getCommute(commute.id);
      if (!next) return;
      next.studentsOnBus = Math.max(1, Number(sbStudents.value) || 32);
      next.studentsPerCar = Math.max(1, Number(sbPerCar.value) || 1.5);
      S.upsertCommute(next);
      render(container, { id: commute.id });
    };
    if (sbStudents) sbStudents.addEventListener('change', updateSchoolBus);
    if (sbPerCar) sbPerCar.addEventListener('change', updateSchoolBus);

    // Live sliders
    const slTime = container.querySelector('#slTime');
    const slCost = container.querySelector('#slCost');
    const slPlanet = container.querySelector('#slPlanet');
    const onSlider = () => {
      S.setWeights({ time: slTime.value, cost: slCost.value, planet: slPlanet.value });
      updateRankDependentUI(container);
    };
    [slTime, slCost, slPlanet].forEach((s) => s && s.addEventListener('input', onSlider));

    container.querySelector('#btnResetSliders').addEventListener('click', () => {
      slTime.value = C.defaultWeights.time;
      slCost.value = C.defaultWeights.cost;
      slPlanet.value = C.defaultWeights.planet;
      onSlider();
    });

    // Chart metric toggle
    container.querySelectorAll('[data-chart-metric]').forEach((btn) => {
      btn.addEventListener('click', () => {
        currentChartMetric = btn.dataset.chartMetric;
        container.querySelectorAll('[data-chart-metric]').forEach((b) => {
          const act = b.dataset.chartMetric === currentChartMetric;
          b.classList.toggle('btn-primary', act);
          b.classList.toggle('btn-secondary', !act);
        });
        const rank = ALT.rankAlternatives(cachedOptions, S.getWeights(), cachedEval.metrics);
        CH.renderAltCompareChart('repAltChart', container.querySelector('#repAltChart'), rank.ranked, currentChartMetric);
      });
    });

    // Initial route preview bind
    container.querySelectorAll('[data-preview-route]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const opt = cachedOptions.find((o) => o.id === btn.dataset.previewRoute);
        if (opt && opt.routePolyline) {
          activeAltPolyline = opt.routePolyline;
          if (clearOverlayBtn) clearOverlayBtn.style.display = 'inline-flex';
          redrawReportMap();
        }
      });
    });

    // Fetch live OSRM road geometry + alternatives=true asynchronously (non-blocking!)
    if ((commute.stops || []).length >= 2) {
      // For multi-stop routes, query start->end with alternatives=true so OSRM returns real alternate corridors
      const startEndStops = commute.stops.length > 2
        ? [commute.stops[0], commute.stops[commute.stops.length - 1]]
        : commute.stops;

      Promise.all([
        commute.routeSource === 'demo' ? R.fetchRoute(commute.stops, commute.mode, false) : Promise.resolve(null),
        R.fetchRoute(startEndStops, commute.mode, true),
      ]).then(([fullRes, altRes]) => {
        if (token !== activeRenderToken || !container.isConnected) return;
        const badgeEl = container.querySelector('#osrmAltBadge');
        if (fullRes && !fullRes.fallback && fullRes.routes.length) {
          cachedCommute._livePolyline = fullRes.routes[0].polyline;
          redrawReportMap();
        }
        if (altRes && !altRes.fallback && altRes.routes.length) {
          osrmRoutes = altRes.routes;
          const altCount = Math.max(0, altRes.routes.length - 1);
          if (badgeEl) {
            badgeEl.className = altCount > 0 ? 'badge badge-blue' : 'badge badge-muted';
            badgeEl.textContent = altCount > 0
              ? `${altCount} OSRM alt route${altCount > 1 ? 's' : ''} found`
              : '1 optimal OSRM road route';
          }
          cachedOptions = ALT.buildAlternativeOptions(commute, metrics, osrmRoutes);
          updateRankDependentUI(container);
        } else if (badgeEl) {
          badgeEl.className = 'badge badge-amber';
          badgeEl.textContent = 'Offline estimate (×1.3)';
        }
      });
    }
  }

  window.GR.views = window.GR.views || {};
  window.GR.views.report = { render, cleanup };
})();
