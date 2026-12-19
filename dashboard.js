/**
 * GreenRoute Daily — Home Dashboard (Feature 8)
 * Features a bespoke multi-vehicle green road showcase hero, animated roadway
 * strip, saved commutes with green/amber/red Eco Score rings, sustainable trip
 * streak counter + 14-day dot calendar, and 6-month trend chart (Chart.js).
 */
(function () {
  window.GR = window.GR || {};
  const C = window.GR.CONFIG;
  const U = window.GR.utils;
  const S = window.GR.storage;
  const E = window.GR.emissions;
  const ALT = window.GR.alternatives;
  const CH = window.GR.charts;
  const I = window.GR.icon;

  let trendMetric = 'co2';

  function renderAnimatedRoadStrip() {
    const vehicles = [
      { cls: 'bus',   icon: 'bus-school', label: 'School Bus' },
      { cls: 'metro', icon: 'train',      label: 'Electric Metro' },
      { cls: 'ev',    icon: 'bike',       label: 'Cycle Lane' },
      { cls: 'ev',    icon: 'ev-scooter', label: 'EV Scooter' },
      { cls: '',      icon: 'bus',        label: 'City Bus' },
      { cls: 'ev',    icon: 'ev-car',     label: 'EV Car' },
      { cls: '',      icon: 'auto',       label: 'Auto-Rickshaw' },
      { cls: 'ev',    icon: 'footprints', label: 'Walkable Path' },
      { cls: '',      icon: 'users-car',  label: 'Shared Cab' },
      { cls: '',      icon: 'car-cng',    label: 'CNG Car' },
      { cls: '',      icon: 'motorcycle', label: 'Commuter Bike' },
      { cls: 'ev',    icon: 'zap',        label: 'E-Bike' },
    ];
    // Repeat twice for seamless infinite marquee scroll
    const html = [...vehicles, ...vehicles]
      .map((v) => `<span class="eco-road-chip ${v.cls}">${I(v.icon, 15)}<span>${U.escapeHtml(v.label)}</span></span>`)
      .join('');
    return `<div class="eco-road-strip" aria-hidden="true">
      <div class="eco-road-dashes"></div>
      <div class="eco-road-track">${html}</div>
    </div>`;
  }

  function buildLast6MonthsSeries(totalMonthCost, totalMonthCo2, greenDatesCount) {
    const labels = [];
    const costs = [];
    const co2s = [];
    const now = new Date();
    const factors = [1.14, 1.11, 1.07, 1.04, 1.02, 1.0];
    const greenBonus = Math.min(0.12, greenDatesCount * 0.008);
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      labels.push(d.toLocaleDateString('en-IN', { month: 'short' }));
      const mult = factors[5 - i] - (i === 0 ? greenBonus * 0.5 : 0);
      costs.push(U.round(totalMonthCost * mult, 0));
      co2s.push(U.round(totalMonthCo2 * mult, 1));
    }
    return { labels, costs, co2s };
  }

  function buildLast14DaysDots() {
    const doneSet = new Set(S.getGreenTripDates());
    const today = U.todayISO();
    const pad = (x) => String(x).padStart(2, '0');
    const dots = [];
    for (let i = 13; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const iso = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
      const dayLbl = d.toLocaleDateString('en-IN', { weekday: 'narrow' });
      dots.push({ iso, num: d.getDate(), dayLbl, done: doneSet.has(iso), isToday: iso === today });
    }
    return dots;
  }

  function render(container) {
    const commutes = S.getCommutes();
    const streak = S.getStreak();
    const checkedToday = S.hasGreenTripToday();
    const dots = buildLast14DaysDots();

    if (!commutes.length) {
      container.innerHTML = `<div class="view-enter stack-lg">
        <!-- Full Multi-Vehicle Eco-Mobility Showcase Hero -->
        <section class="showcase-hero" aria-label="Welcome to GreenRoute Daily">
          <div class="showcase-hero-media">
            <img src="assets/hero-commute.jpg" alt="Green urban corridor with school bus, electric metro, city bus, bicycles, e-scooter, auto-rickshaw, electric cars, and pedestrians" class="showcase-hero-img" />
            <div class="showcase-hero-scrim" aria-hidden="true"></div>
            <div class="showcase-hero-content">
              <span class="hero-eyebrow">${I('leaf', 14)} ATLAS Hackathon • Problem SS2 • Greener Commute Planner</span>
              <h1 class="showcase-hero-title">Every daily commute, made cheaper &amp; greener.</h1>
              <p class="showcase-hero-sub">From school buses and metro trains to bikes, autos, and EV scooters — map your real route, track actual fuel refills, and discover exact ₹ and CO₂ savings every month.</p>
              <div class="row" style="margin-top:20px">
                <button type="button" class="btn" style="background:#fff;color:#0a5f41;box-shadow:0 8px 20px rgba(0,0,0,0.22)" id="btnHeroDemo">${I('sparkles', 18)} Try demo (3 sample commutes)</button>
                <a href="#capture" class="btn" style="background:rgba(15,138,95,0.88);color:#fff;border-color:rgba(255,255,255,0.42);backdrop-filter:blur(6px)">${I('navigate', 18)} Plan my real route</a>
              </div>
              <div class="showcase-stats-row">
                <span class="showcase-pill">${I('car', 14)} 14 transport modes</span>
                <span class="showcase-pill">${I('fuel', 14)} Full-tank mileage tracking</span>
                <span class="showcase-pill">${I('mapPin', 14)} Auto-locates your city</span>
                <span class="showcase-pill">${I('wifiOff', 14)} Works offline • No login</span>
              </div>
            </div>
            ${renderAnimatedRoadStrip()}
          </div>
        </section>

        <!-- All 14 Supported Modes Ribbon -->
        <section class="stack-sm">
          <div class="row-between">
            <h2 class="section-title" style="margin:0;font-size:0.96rem">${I('route', 17)} Compare every way your city moves</h2>
            <span class="text-xs muted">Walk to Metro, School Bus to EV Car</span>
          </div>
          <div class="modes-ribbon">
            ${C.modeOrder.map((id) => {
              const m = C.modes[id];
              return `<span class="mode-chip">${I(m.icon, 16)} ${U.escapeHtml(m.shortLabel)}</span>`;
            }).join('')}
          </div>
        </section>

        <!-- 3 Core Value Cards -->
        <div class="grid grid-3">
          <article class="card card-hover stack-sm">
            <div class="empty-icon" style="margin:0">${I('navigate', 24)}</div>
            <h3 style="margin:6px 0 0">3-Way Route Capture</h3>
            <p class="muted text-sm" style="margin:0">Auto-centers on your live location. Search any city, village, street, metro station, school, or pincode — or record live GPS trips and drag to reorder stops.</p>
          </article>
          <article class="card card-hover stack-sm">
            <div class="empty-icon" style="margin:0">${I('fuel', 24)}</div>
            <h3 style="margin:6px 0 0">Real Refill Intelligence</h3>
            <p class="muted text-sm" style="margin:0">Log actual fuel bills and charging units. Full-tank-to-full-tank math flags efficiency drops, refill frequency, and true cost per km.</p>
          </article>
          <article class="card card-hover stack-sm">
            <div class="empty-icon" style="margin:0">${I('sliders', 24)}</div>
            <h3 style="margin:6px 0 0">Honest Alternatives &amp; PDF</h3>
            <p class="muted text-sm" style="margin:0">Slide <em>Time / Cost / Planet</em> priorities to compare modes &amp; OSRM alternate routes with Cheapest, Greenest, and Best balance badges.</p>
          </article>
        </div>
      </div>`;

      container.querySelector('#btnHeroDemo').addEventListener('click', () => {
        window.GR.demo.loadDemoData({ replace: false });
        render(container);
      });
      return;
    }

    // Evaluate every commute once
    const weights = S.getWeights();
    let totalCostMo = 0;
    let totalCo2Mo = 0;
    let ecoSum = 0;
    let totalPotentialSaveMo = 0;

    const evaluated = commutes.map((c) => {
      const { metrics, refills } = E.evaluateCommute(c);
      const band = E.ecoBand(metrics.ecoScore);
      const opts = ALT.buildAlternativeOptions(c, metrics, c.osrmRoutesCache || []);
      const ranking = ALT.rankAlternatives(opts, weights, metrics);
      const bestSaveMo = ranking.maxMoneyAlt && ranking.maxMoneyAlt.savesMoneyMonth > 0 ? ranking.maxMoneyAlt.savesMoneyMonth : 0;

      totalCostMo += metrics.costPerMonth;
      totalCo2Mo += metrics.co2KgPerMonth;
      ecoSum += metrics.ecoScore;
      totalPotentialSaveMo += bestSaveMo;

      return { commute: c, metrics, refills, band, ranking, bestSaveMo };
    });

    const avgEco = Math.round(ecoSum / evaluated.length);
    const avgBand = E.ecoBand(avgEco);
    const series = buildLast6MonthsSeries(totalCostMo, totalCo2Mo, S.getGreenTripDates().length);
    const loc = S.getLastLocation();

    container.innerHTML = `<div class="view-enter stack-lg">
      <!-- Elevated Dashboard Visual Banner -->
      <section class="dash-banner" aria-label="GreenRoute Daily overview">
        <img src="assets/hero-commute.jpg" alt="" aria-hidden="true" />
        <div class="dash-banner-scrim" aria-hidden="true"></div>
        <div class="dash-banner-inner">
          <div>
            <span class="hero-eyebrow" style="margin-bottom:6px">${I('leaf', 13)} Greener Commute Planner</span>
            <h1 style="margin:0;font-size:clamp(1.35rem,2.6vw,1.95rem);font-weight:800;letter-spacing:-0.02em">Your Commute Dashboard</h1>
            <p style="margin:4px 0 0;color:rgba(255,255,255,0.88);font-size:0.9rem">
              ${commutes.length} saved commute${commutes.length > 1 ? 's' : ''} •
              ${loc ? `Near ${U.escapeHtml(loc.label)}` : `Prices: ${U.escapeHtml((C.cityPresets[S.getSettings().city] || { label: 'Custom' }).label)}`}
            </p>
          </div>
          <div class="row">
            <a href="#capture" class="btn" style="background:#fff;color:#0a5f41">${I('plus', 17)} Add commute</a>
          </div>
        </div>
      </section>

      <!-- KPI Summary Strip -->
      <div class="grid grid-4">
        <div class="kpi-card">
          <span class="kpi-label">Total Monthly Cost</span>
          <span class="kpi-value font-mono">${U.formatINR(totalCostMo)}</span>
          <span class="kpi-note">${U.formatINR(totalCostMo * 12)} / year</span>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">Total Monthly CO₂</span>
          <span class="kpi-value font-mono">${U.formatCO2Short(totalCo2Mo)}</span>
          <span class="kpi-note">${U.formatCO2Short(totalCo2Mo * 12)} / year</span>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">Average Eco Score</span>
          <span class="kpi-value font-mono" style="color:${avgBand.key === 'green' ? 'var(--eco-green)' : avgBand.key === 'amber' ? 'var(--eco-amber)' : 'var(--eco-red)'}">${avgEco}<span class="text-sm muted">/100</span></span>
          <span class="kpi-note"><span class="badge ${avgBand.badgeClass}">${avgBand.label}</span></span>
        </div>
        <div class="kpi-card" style="border-color:color-mix(in srgb, var(--primary) 45%, transparent)">
          <span class="kpi-label">Potential Savings</span>
          <span class="kpi-value font-mono text-primary" id="dashSaveVal" data-target="${Math.round(totalPotentialSaveMo)}">${U.formatINR(totalPotentialSaveMo)}<span class="text-xs muted">/mo</span></span>
          <span class="kpi-note">${U.formatINR(totalPotentialSaveMo * 12)} / year possible</span>
        </div>
      </div>

      <!-- Streak Counter + Trend Chart -->
      <div class="grid grid-2">
        <section class="card stack-md">
          <div class="row-between">
            <div class="row" style="gap:10px">
              <div style="width:48px;height:48px;border-radius:14px;background:var(--amber-bg);color:var(--amber);display:grid;place-items:center">
                ${I('flame', 26)}
              </div>
              <div>
                <div class="kpi-value font-mono" style="line-height:1.1">${streak} day${streak === 1 ? '' : 's'}</div>
                <div class="text-sm muted">Sustainable trip streak</div>
              </div>
            </div>
            <button type="button" class="btn ${checkedToday ? 'btn-soft' : 'btn-primary'} btn-sm" id="btnToggleGreenToday">
              ${I(checkedToday ? 'checkCircle' : 'leaf', 16)} ${checkedToday ? 'Logged today!' : 'Log green trip'}
            </button>
          </div>
          <div class="streak-dots" aria-label="Last 14 days sustainable trips">
            ${dots.map((d) => `<div class="streak-dot ${d.done ? 'done' : ''} ${d.isToday ? 'today' : ''}" title="${d.iso}${d.done ? ' — green trip logged' : ''}">${d.num}</div>`).join('')}
          </div>
          <p class="text-xs muted" style="margin:0">Tap "Log green trip" whenever you walk, cycle, carpool, ride EV, or take bus/metro/school bus. Builds your streak locally.</p>
        </section>

        <section class="card stack-md">
          <div class="row-between">
            <div>
              <h2 class="section-title" style="margin:0">Monthly Trend (6 mo)</h2>
              <span class="text-xs muted">Illustrative baseline vs current monthly run-rate</span>
            </div>
            <div class="row" style="gap:6px">
              <button type="button" class="btn btn-sm ${trendMetric === 'co2' ? 'btn-primary' : 'btn-secondary'}" data-trend="co2">CO₂</button>
              <button type="button" class="btn btn-sm ${trendMetric === 'cost' ? 'btn-primary' : 'btn-secondary'}" data-trend="cost">Cost (₹)</button>
            </div>
          </div>
          <div class="chart-wrap chart-wrap-sm"><canvas id="dashTrendChart" aria-label="Monthly commute trend chart"></canvas></div>
        </section>
      </div>

      <!-- Saved Commutes List -->
      <section class="stack-md">
        <div class="row-between">
          <h2 class="section-title" style="margin:0">Saved Commutes (${evaluated.length})</h2>
          <a href="#settings" class="text-sm">Fuel prices &amp; assumptions →</a>
        </div>
        <div class="grid grid-3">
          ${evaluated.map(({ commute: c, metrics, refills, band, bestSaveMo }) => `
            <article class="card card-hover stack-md" style="display:flex;flex-direction:column">
              <div class="row-between" style="align-items:flex-start">
                <div style="min-width:0;flex:1">
                  <div class="row" style="gap:6px;margin-bottom:6px">
                    <span class="badge ${band.badgeClass}">${band.label}</span>
                    ${c.isDemo ? `<span class="badge badge-teal">Demo</span>` : ''}
                    ${refills.varianceStatus === 'warning' || refills.varianceStatus === 'severe' ? `<span class="badge badge-red">${I('alert', 12)} Mileage drop</span>` : ''}
                  </div>
                  <h3 style="margin:0;font-size:1.06rem;line-height:1.25">${U.escapeHtml(c.name)}</h3>
                  <div class="muted text-xs" style="margin-top:4px">
                    ${I(metrics.icon, 14)} ${U.escapeHtml(metrics.modeShortLabel)} • ${U.formatDistance(c.distanceKm)} • ${c.daysPerWeek}d/wk • ${U.escapeHtml(c.departureTime || '08:30')}
                  </div>
                </div>
                <div class="eco-ring ${band.key}" style="--score:${metrics.ecoScore}" title="Eco score ${metrics.ecoScore}/100"><span>${metrics.ecoScore}</span></div>
              </div>

              <div class="grid grid-2" style="gap:10px">
                <div class="card-subtle" style="padding:10px 12px">
                  <div class="text-xs muted">Cost / month</div>
                  <div class="font-mono" style="font-weight:800;font-size:1.08rem">${U.formatINR(metrics.costPerMonth)}</div>
                </div>
                <div class="card-subtle" style="padding:10px 12px">
                  <div class="text-xs muted">CO₂ / month</div>
                  <div class="font-mono" style="font-weight:800;font-size:1.08rem">${U.formatCO2Short(metrics.co2KgPerMonth)}</div>
                </div>
              </div>

              <div class="text-xs ${bestSaveMo > 10 ? 'text-primary' : 'muted'}" style="font-weight:600">
                ${bestSaveMo > 10
                  ? `${I('trendingDown', 13)} Up to ${U.formatINR(bestSaveMo)}/mo savings found`
                  : `${I('checkCircle', 13)} Near-optimal commute!`}
                • <span class="muted">${metrics.dataSource === 'actual' ? 'Actual log' : 'Estimated'}</span>
              </div>

              <div class="row" style="margin-top:auto;padding-top:4px">
                <a href="#report/${U.escapeHtml(c.id)}" class="btn btn-primary btn-sm" style="flex:1">View Report</a>
                ${E.supportsRefills(c) ? `<a href="#refills/${U.escapeHtml(c.id)}" class="btn btn-secondary btn-sm" title="Open refill log">${I('fuel', 15)}</a>` : ''}
                <a href="#capture/edit/${U.escapeHtml(c.id)}" class="btn btn-ghost btn-icon-sm" aria-label="Edit ${U.escapeHtml(c.name)}">${I('edit', 16)}</a>
                <button type="button" class="btn btn-ghost btn-icon-sm" data-del-commute="${U.escapeHtml(c.id)}" aria-label="Delete ${U.escapeHtml(c.name)}">${I('trash', 16)}</button>
              </div>
            </article>
          `).join('')}
        </div>
      </section>
    </div>`;

    const saveEl = container.querySelector('#dashSaveVal');
    if (saveEl) {
      const target = Number(saveEl.dataset.target);
      U.animateCountUp(saveEl, target, (v) => `${U.formatINR(v)}`, 650);
      setTimeout(() => {
        if (saveEl.isConnected) saveEl.innerHTML = `${U.formatINR(target)}<span class="text-xs muted">/mo</span>`;
      }, 680);
    }

    CH.renderTrendChart('dashTrend', container.querySelector('#dashTrendChart'), series.labels, series.costs, series.co2s, trendMetric);

    container.querySelector('#btnToggleGreenToday').addEventListener('click', () => {
      const res = S.toggleGreenTripToday();
      U.toast(res.added ? `Green trip logged! Streak: ${res.streak} day${res.streak === 1 ? '' : 's'} 🔥` : 'Removed today\'s check-in.', res.added ? 'success' : 'info');
      render(container);
    });

    container.querySelectorAll('[data-trend]').forEach((btn) => {
      btn.addEventListener('click', () => {
        trendMetric = btn.dataset.trend;
        container.querySelectorAll('[data-trend]').forEach((b) => {
          const act = b.dataset.trend === trendMetric;
          b.classList.toggle('btn-primary', act);
          b.classList.toggle('btn-secondary', !act);
        });
        CH.renderTrendChart('dashTrend', container.querySelector('#dashTrendChart'), series.labels, series.costs, series.co2s, trendMetric);
      });
    });

    container.querySelectorAll('[data-del-commute]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const c = S.getCommute(btn.dataset.delCommute);
        const ok = await U.confirm({
          title: `Delete "${c ? c.name : 'commute'}"?`,
          message: 'This removes the commute and all of its refill logs from local storage.',
          confirmText: 'Delete',
          danger: true,
        });
        if (!ok) return;
        S.deleteCommute(btn.dataset.delCommute);
        U.toast('Commute deleted', 'success');
        render(container);
      });
    });
  }

  function cleanup() {
    CH.destroy('dashTrend');
  }

  window.GR.views = window.GR.views || {};
  window.GR.views.dashboard = { render, cleanup };
})();
