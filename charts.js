/**
 * GreenRoute Daily — Chart.js Wrapper (with Offline SVG Fallback)
 * Automatically adapts colors to Light / Dark theme.
 */
(function () {
  window.GR = window.GR || {};
  const U = window.GR.utils;
  const instances = new Map();

  function getPalette() {
    const dark = document.documentElement.getAttribute('data-theme') === 'dark';
    return {
      text: dark ? '#b7d2c6' : '#3c564b',
      grid: dark ? 'rgba(132, 168, 152, 0.16)' : 'rgba(15, 36, 28, 0.08)',
      primary: dark ? '#22c58b' : '#0f8a5f',
      primaryFill: dark ? 'rgba(34, 197, 139, 0.22)' : 'rgba(15, 138, 95, 0.16)',
      teal: dark ? '#2dd4bf' : '#0d9488',
      tealFill: dark ? 'rgba(45, 212, 191, 0.2)' : 'rgba(13, 148, 136, 0.15)',
      amber: dark ? '#fbbf24' : '#d97706',
      blue: dark ? '#38bdf8' : '#0284c7',
      red: dark ? '#f87171' : '#dc2626',
    };
  }

  function destroy(key) {
    if (instances.has(key)) {
      try { instances.get(key).destroy(); } catch (_) {}
      instances.delete(key);
    }
  }

  function renderSvgBarFallback(container, labels, values, unit, color) {
    const maxV = Math.max(1, ...values);
    const bars = labels.map((lbl, i) => {
      const pct = Math.max(4, Math.round((values[i] / maxV) * 100));
      return `<div style="flex:1;display:flex;flex-direction:column;align-items:center;gap:4px;min-width:34px">
        <span style="font-size:0.7rem;font-weight:700;color:var(--text-secondary)">${unit === '₹' ? U.formatINR(values[i]) : `${U.round(values[i], 1)}${unit}`}</span>
        <div style="width:100%;max-width:44px;height:120px;display:flex;align-items:flex-end;background:var(--bg-subtle);border-radius:8px;overflow:hidden">
          <div style="width:100%;height:${pct}%;background:${color};border-radius:8px 8px 0 0"></div>
        </div>
        <span style="font-size:0.7rem;color:var(--text-muted)">${U.escapeHtml(lbl)}</span>
      </div>`;
    }).join('');
    container.innerHTML = `<div style="display:flex;align-items:flex-end;gap:10px;height:100%;padding:8px 4px">${bars}</div>`;
  }

  const CH = {
    destroy,

    /** Bar chart for Fuel / Charging spend over time. */
    renderSpendChart(key, canvasOrWrap, series, unitLabel) {
      destroy(key);
      if (!canvasOrWrap) return;
      const p = getPalette();
      const labels = series.map((s) => s.label);
      const spends = series.map((s) => U.round(s.spend, 0));

      if (typeof window.Chart === 'undefined') {
        const host = canvasOrWrap.parentElement || canvasOrWrap;
        renderSvgBarFallback(host, labels, spends, '₹', p.primary);
        return;
      }

      const ctx = canvasOrWrap.getContext('2d');
      const chart = new Chart(ctx, {
        type: 'bar',
        data: {
          labels,
          datasets: [{
            label: `Spend (₹) — ${unitLabel || 'fuel'}`,
            data: spends,
            backgroundColor: p.primary,
            borderRadius: 8,
            maxBarThickness: 46,
          }],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { display: false },
            tooltip: {
              callbacks: {
                label: (c) => {
                  const row = series[c.dataIndex];
                  return ` ${U.formatINR(c.parsed.y)} (${row.qty.toFixed(1)} ${unitLabel || ''}, ${row.count} fill${row.count > 1 ? 's' : ''})`;
                },
              },
            },
          },
          scales: {
            x: { ticks: { color: p.text }, grid: { display: false } },
            y: {
              beginAtZero: true,
              ticks: { color: p.text, callback: (v) => `₹${v}` },
              grid: { color: p.grid },
            },
          },
        },
      });
      instances.set(key, chart);
    },

    /** Dual-series Monthly Trend chart (Dashboard). */
    renderTrendChart(key, canvas, labels, costSeries, co2Series, activeMetric) {
      destroy(key);
      if (!canvas) return;
      const p = getPalette();
      const isCo2 = activeMetric === 'co2';
      const data = isCo2 ? co2Series : costSeries;
      const color = isCo2 ? p.teal : p.primary;
      const fill = isCo2 ? p.tealFill : p.primaryFill;
      const unit = isCo2 ? ' kg' : '₹';

      if (typeof window.Chart === 'undefined') {
        renderSvgBarFallback(canvas.parentElement || canvas, labels, data, unit, color);
        return;
      }

      const chart = new Chart(canvas.getContext('2d'), {
        type: 'line',
        data: {
          labels,
          datasets: [{
            label: isCo2 ? 'Monthly CO₂ (kg)' : 'Monthly Cost (₹)',
            data,
            borderColor: color,
            backgroundColor: fill,
            fill: true,
            tension: 0.36,
            borderWidth: 3,
            pointRadius: 5,
            pointHoverRadius: 7,
            pointBackgroundColor: color,
          }],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { display: false },
            tooltip: {
              callbacks: {
                label: (c) => isCo2 ? ` ${c.parsed.y.toFixed(1)} kg CO₂` : ` ${U.formatINR(c.parsed.y)}`,
              },
            },
          },
          scales: {
            x: { ticks: { color: p.text }, grid: { display: false } },
            y: {
              beginAtZero: true,
              ticks: {
                color: p.text,
                callback: (v) => (isCo2 ? `${v} kg` : `₹${v}`),
              },
              grid: { color: p.grid },
            },
          },
        },
      });
      instances.set(key, chart);
    },

    /** Horizontal comparison bar chart for Report alternatives (CO2 or Cost). */
    renderAltCompareChart(key, canvas, items, metric) {
      destroy(key);
      if (!canvas) return;
      const p = getPalette();
      const top = items.slice(0, 6);
      const labels = top.map((o) => o.isCurrent ? `Current (${o.metrics.modeShortLabel})` : o.title.length > 22 ? o.title.slice(0, 21) + '…' : o.title);
      const values = top.map((o) => metric === 'cost' ? U.round(o.metrics.costPerMonth, 0) : U.round(o.metrics.co2KgPerMonth, 1));
      const bgColors = top.map((o) => o.isCurrent ? p.amber : o.badges.includes('Greenest') && metric === 'co2' ? p.primary : p.teal);

      if (typeof window.Chart === 'undefined') {
        renderSvgBarFallback(canvas.parentElement || canvas, labels, values, metric === 'cost' ? '₹' : ' kg', p.teal);
        return;
      }

      const chart = new Chart(canvas.getContext('2d'), {
        type: 'bar',
        data: {
          labels,
          datasets: [{
            label: metric === 'cost' ? 'Monthly Cost (₹)' : 'Monthly CO₂ (kg)',
            data: values,
            backgroundColor: bgColors,
            borderRadius: 8,
            maxBarThickness: 28,
          }],
        },
        options: {
          indexAxis: 'y',
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { display: false },
            tooltip: {
              callbacks: {
                label: (c) => metric === 'cost' ? ` ${U.formatINR(c.parsed.x)}/month` : ` ${c.parsed.x.toFixed(1)} kg CO₂/month`,
              },
            },
          },
          scales: {
            x: {
              beginAtZero: true,
              ticks: {
                color: p.text,
                callback: (v) => (metric === 'cost' ? `₹${v}` : `${v} kg`),
              },
              grid: { color: p.grid },
            },
            y: { ticks: { color: p.text, font: { weight: '600' } }, grid: { display: false } },
          },
        },
      });
      instances.set(key, chart);
    },
  };

  window.GR.charts = CH;
})();
