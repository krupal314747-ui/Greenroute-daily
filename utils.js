/**
 * GreenRoute Daily — Utility Helpers
 * Formatting, math (Haversine + detour fallback), safe HTML escaping,
 * accessible toast notifications, custom confirm modal, count-up animations.
 */
(function () {
  window.GR = window.GR || {};
  const C = window.GR.CONFIG;

  const U = {
    uid(prefix) {
      const rand = Math.random().toString(36).slice(2, 8);
      return `${prefix || 'id'}_${Date.now().toString(36)}_${rand}`;
    },

    escapeHtml(str) {
      return String(str == null ? '' : str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
    },

    clamp(n, min, max) {
      return Math.max(min, Math.min(max, n));
    },

    round(n, digits) {
      const f = Math.pow(10, digits || 0);
      return Math.round((Number(n) || 0) * f) / f;
    },

    formatINR(amount, showDecimals) {
      const n = Number(amount) || 0;
      const abs = Math.abs(n);
      const opts = showDecimals
        ? { minimumFractionDigits: 2, maximumFractionDigits: 2 }
        : { maximumFractionDigits: 0 };
      const formatted = abs.toLocaleString('en-IN', opts);
      return `${n < 0 ? '-' : ''}₹${formatted}`;
    },

    formatCO2(kg) {
      const n = Number(kg) || 0;
      if (Math.abs(n) === 0) return '0 kg';
      if (Math.abs(n) < 1) {
        return `${Math.round(n * 1000)} g`;
      }
      if (Math.abs(n) < 10) {
        return `${n.toFixed(2)} kg`;
      }
      return `${n.toFixed(1)} kg`;
    },

    formatCO2Short(kg) {
      const n = Number(kg) || 0;
      if (n === 0) return '0 kg';
      if (Math.abs(n) < 1) return `${Math.round(n * 1000)} g`;
      return `${n.toFixed(1)} kg`;
    },

    formatDistance(km) {
      const n = Number(km) || 0;
      if (n < 1) return `${Math.round(n * 1000)} m`;
      return `${n.toFixed(1)} km`;
    },

    formatDuration(minutes) {
      const m = Math.max(0, Math.round(Number(minutes) || 0));
      if (m < 60) return `${m} min`;
      const h = Math.floor(m / 60);
      const rem = m % 60;
      return rem ? `${h} hr ${rem} min` : `${h} hr`;
    },

    formatDate(iso) {
      if (!iso) return '—';
      const d = new Date(iso);
      if (isNaN(d.getTime())) return String(iso);
      return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
    },

    formatDateTime(iso) {
      if (!iso) return 'Never';
      const d = new Date(iso);
      if (isNaN(d.getTime())) return String(iso);
      return d.toLocaleString('en-IN', {
        day: 'numeric', month: 'short', year: 'numeric',
        hour: '2-digit', minute: '2-digit',
      });
    },

    todayISO() {
      const d = new Date();
      const pad = (x) => String(x).padStart(2, '0');
      return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    },

    daysBetween(dateA, dateB) {
      const a = new Date(dateA);
      const b = new Date(dateB);
      if (isNaN(a) || isNaN(b)) return 0;
      return Math.abs((b.getTime() - a.getTime()) / (1000 * 60 * 60 * 24));
    },

    /** Great-circle Haversine distance in km between two [lat, lng] points. */
    haversineKm(lat1, lng1, lat2, lng2) {
      const R = 6371;
      const toRad = (deg) => (deg * Math.PI) / 180;
      const dLat = toRad(lat2 - lat1);
      const dLng = toRad(lng2 - lng1);
      const a =
        Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
        Math.sin(dLng / 2) * Math.sin(dLng / 2);
      return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    },

    /** Straight-line polyline total distance in km. */
    pathDistanceKm(points) {
      if (!Array.isArray(points) || points.length < 2) return 0;
      let total = 0;
      for (let i = 1; i < points.length; i++) {
        const p1 = points[i - 1];
        const p2 = points[i];
        const lat1 = Array.isArray(p1) ? p1[0] : p1.lat;
        const lng1 = Array.isArray(p1) ? p1[1] : p1.lng;
        const lat2 = Array.isArray(p2) ? p2[0] : p2.lat;
        const lng2 = Array.isArray(p2) ? p2[1] : p2.lng;
        total += U.haversineKm(lat1, lng1, lat2, lng2);
      }
      return total;
    },

    /** Fallback road distance estimate: straight-line × 1.3 (from CONFIG). */
    estimateRoadDistanceKm(stops, factor) {
      const mult = factor || C.straightLineDetourFactor;
      return U.round(U.pathDistanceKm(stops) * mult, 2);
    },

    debounce(fn, wait) {
      let t;
      return function (...args) {
        clearTimeout(t);
        t = setTimeout(() => fn.apply(this, args), wait);
      };
    },

    toast(message, type) {
      let container = document.getElementById('toastContainer');
      if (!container) {
        container = document.createElement('div');
        container.id = 'toastContainer';
        container.className = 'toast-container';
        container.setAttribute('aria-live', 'polite');
        document.body.appendChild(container);
      }
      const el = document.createElement('div');
      el.className = `toast ${type || ''}`;
      const iconName = type === 'success' ? 'checkCircle' : type === 'error' ? 'alert' : type === 'warn' ? 'alert' : 'info';
      el.innerHTML = `${window.GR.icon(iconName, 18)}<span>${U.escapeHtml(message)}</span>`;
      container.appendChild(el);
      setTimeout(() => {
        el.style.transition = 'opacity 0.25s ease, transform 0.25s ease';
        el.style.opacity = '0';
        el.style.transform = 'translateY(8px)';
        setTimeout(() => el.remove(), 260);
      }, 3400);
    },

    /** Accessible in-app confirmation modal (replaces native confirm()). */
    confirm(opts) {
      return new Promise((resolve) => {
        const backdrop = document.createElement('div');
        backdrop.className = 'modal-backdrop';
        backdrop.setAttribute('role', 'dialog');
        backdrop.setAttribute('aria-modal', 'true');
        backdrop.setAttribute('aria-labelledby', 'grModalTitle');
        backdrop.innerHTML = `
          <div class="modal-card stack-md">
            <h3 id="grModalTitle" style="margin:0;font-size:1.15rem">${U.escapeHtml(opts.title || 'Please confirm')}</h3>
            <p class="muted" style="margin:0;font-size:0.92rem">${U.escapeHtml(opts.message || '')}</p>
            <div class="row" style="justify-content:flex-end;margin-top:6px">
              <button type="button" class="btn btn-secondary" data-action="cancel">${U.escapeHtml(opts.cancelText || 'Cancel')}</button>
              <button type="button" class="btn ${opts.danger ? 'btn-danger' : 'btn-primary'}" data-action="confirm">${U.escapeHtml(opts.confirmText || 'Confirm')}</button>
            </div>
          </div>
        `;
        const close = (val) => {
          document.removeEventListener('keydown', onKey);
          backdrop.remove();
          resolve(val);
        };
        const onKey = (e) => { if (e.key === 'Escape') close(false); };
        backdrop.addEventListener('click', (e) => {
          if (e.target === backdrop) close(false);
          const btn = e.target.closest('[data-action]');
          if (btn) close(btn.dataset.action === 'confirm');
        });
        document.addEventListener('keydown', onKey);
        document.body.appendChild(backdrop);
        const focusBtn = backdrop.querySelector('[data-action="confirm"]');
        if (focusBtn) focusBtn.focus();
      });
    },

    /** Smooth animated count-up for hero KPI numbers. */
    animateCountUp(el, targetValue, formatter, durationMs) {
      if (!el) return;
      const target = Number(targetValue) || 0;
      const prefersReduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (prefersReduced || durationMs === 0) {
        el.textContent = formatter(target);
        return;
      }
      const dur = durationMs || 700;
      const startTime = performance.now();
      const step = (now) => {
        const t = Math.min(1, (now - startTime) / dur);
        const eased = 1 - Math.pow(1 - t, 3);
        el.textContent = formatter(target * eased);
        if (t < 1) requestAnimationFrame(step);
        else el.textContent = formatter(target);
      };
      requestAnimationFrame(step);
    },

    /** Simple accessible inline prompt modal for naming a live stop. */
    prompt(opts) {
      return new Promise((resolve) => {
        const backdrop = document.createElement('div');
        backdrop.className = 'modal-backdrop';
        backdrop.setAttribute('role', 'dialog');
        backdrop.setAttribute('aria-modal', 'true');
        backdrop.innerHTML = `
          <form class="modal-card stack-md" id="grPromptForm">
            <h3 style="margin:0;font-size:1.12rem">${U.escapeHtml(opts.title || 'Enter value')}</h3>
            ${opts.message ? `<p class="muted text-sm" style="margin:0">${U.escapeHtml(opts.message)}</p>` : ''}
            <div class="field">
              <label for="grPromptInput">${U.escapeHtml(opts.label || 'Name')}</label>
              <input id="grPromptInput" class="input" type="text" value="${U.escapeHtml(opts.defaultValue || '')}" placeholder="${U.escapeHtml(opts.placeholder || '')}" required />
            </div>
            <div class="row" style="justify-content:flex-end">
              <button type="button" class="btn btn-secondary" data-action="cancel">Cancel</button>
              <button type="submit" class="btn btn-primary">${U.escapeHtml(opts.confirmText || 'Save')}</button>
            </div>
          </form>
        `;
        const close = (val) => {
          document.removeEventListener('keydown', onKey);
          backdrop.remove();
          resolve(val);
        };
        const onKey = (e) => { if (e.key === 'Escape') close(null); };
        backdrop.addEventListener('click', (e) => {
          if (e.target === backdrop || e.target.closest('[data-action="cancel"]')) close(null);
        });
        backdrop.querySelector('#grPromptForm').addEventListener('submit', (e) => {
          e.preventDefault();
          const v = backdrop.querySelector('#grPromptInput').value.trim();
          close(v || null);
        });
        document.addEventListener('keydown', onKey);
        document.body.appendChild(backdrop);
        const input = backdrop.querySelector('#grPromptInput');
        if (input) { input.focus(); input.select(); }
      });
    },
  };

  window.GR.utils = U;
})();
