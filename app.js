/**
 * GreenRoute Daily — App Shell & Hash Router
 * Zero-build client-side SPA router that works on file://, localhost,
 * Netlify, and GitHub Pages.
 */
(function () {
  window.GR = window.GR || {};
  const S = window.GR.storage;
  const I = window.GR.icon;

  let currentViewKey = null;

  function applyTheme(theme) {
    const t = theme === 'dark' ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', t);
    const btn = document.getElementById('themeToggle');
    if (btn) {
      btn.setAttribute('aria-label', t === 'dark' ? 'Switch to light mode' : 'Switch to dark mode');
      btn.setAttribute('title', t === 'dark' ? 'Light mode' : 'Dark mode');
      btn.innerHTML = I(t === 'dark' ? 'sun' : 'moon', 19);
    }
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) metaTheme.setAttribute('content', t === 'dark' ? '#0b1612' : '#0f8a5f');
  }

  function parseHash() {
    const raw = (window.location.hash || '#dashboard').replace(/^#\/?/, '');
    const parts = raw.split('/').filter(Boolean);
    const page = parts[0] || 'dashboard';
    if (page === 'capture') {
      if (parts[1] === 'edit' && parts[2]) return { view: 'capture', params: { editId: parts[2] } };
      if (parts[1] === 'demo') return { view: 'capture', params: { tab: 'demo' } };
      if (parts[1] === 'live') return { view: 'capture', params: { tab: 'live' } };
      return { view: 'capture', params: {} };
    }
    if (page === 'refills') return { view: 'refills', params: { id: parts[1] || null } };
    if (page === 'report')  return { view: 'report',  params: { id: parts[1] || null } };
    if (page === 'settings') return { view: 'settings', params: {} };
    return { view: 'dashboard', params: {} };
  }

  function updateActiveNav(viewKey) {
    document.querySelectorAll('[data-nav]').forEach((el) => {
      const isAct = el.dataset.nav === viewKey;
      el.classList.toggle('active', isAct);
      if (isAct) el.setAttribute('aria-current', 'page');
      else el.removeAttribute('aria-current');
    });
  }

  function updateSidebarStats() {
    const slot = document.getElementById('sidebarSummary');
    if (!slot) return;
    const count = S.getCommutes().length;
    const streak = S.getStreak();
    slot.innerHTML = `
      <div style="display:flex;justify-content:space-between"><span>Saved routes</span><strong>${count}</strong></div>
      <div style="display:flex;justify-content:space-between"><span>Green streak</span><strong>${streak} day${streak === 1 ? '' : 's'}</strong></div>
      <div style="display:flex;justify-content:space-between"><span>Storage</span><strong>Local / Offline</strong></div>
    `;
  }

  function renderRoute() {
    const { view, params } = parseHash();
    const outlet = document.getElementById('appContent');
    if (!outlet) return;

    if (currentViewKey && window.GR.views[currentViewKey] && typeof window.GR.views[currentViewKey].cleanup === 'function') {
      window.GR.views[currentViewKey].cleanup();
    }

    const viewMod = window.GR.views[view] || window.GR.views.dashboard;
    currentViewKey = window.GR.views[view] ? view : 'dashboard';
    updateActiveNav(currentViewKey);
    viewMod.render(outlet, params);
    updateSidebarStats();
    window.scrollTo({ top: 0, behavior: 'auto' });
  }

  function go(view, params) {
    let hash = `#${view}`;
    if (view === 'report' && params && params.id) hash = `#report/${params.id}`;
    else if (view === 'refills' && params && params.id) hash = `#refills/${params.id}`;
    else if (view === 'capture' && params && params.editId) hash = `#capture/edit/${params.editId}`;
    else if (view === 'capture' && params && params.tab) hash = `#capture/${params.tab}`;

    if (window.location.hash === hash) {
      renderRoute();
    } else {
      window.location.hash = hash;
    }
  }

  function populateStaticIcons() {
    document.querySelectorAll('[data-icon]').forEach((el) => {
      el.innerHTML = I(el.dataset.icon, Number(el.dataset.iconSize) || 20);
    });
  }

  function updateOnlineBanner() {
    const banner = document.getElementById('offlineBanner');
    if (!banner) return;
    banner.style.display = navigator.onLine ? 'none' : 'flex';
  }

  function init() {
    populateStaticIcons();
    applyTheme(S.getTheme());

    const themeBtn = document.getElementById('themeToggle');
    if (themeBtn) {
      themeBtn.addEventListener('click', () => {
        const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
        S.setTheme(next);
        applyTheme(next);
        // Re-render active view if it has charts so chart axis colors update immediately
        if (currentViewKey === 'dashboard' || currentViewKey === 'refills' || currentViewKey === 'report') {
          renderRoute();
        }
      });
    }

    const demoBtn = document.getElementById('headerDemoBtn');
    if (demoBtn) {
      demoBtn.addEventListener('click', () => {
        window.GR.demo.loadDemoData({ replace: false });
        go('dashboard');
      });
    }

    window.addEventListener('hashchange', renderRoute);
    window.addEventListener('online', updateOnlineBanner);
    window.addEventListener('offline', updateOnlineBanner);
    updateOnlineBanner();

    renderRoute();
  }

  window.GR.router = { go, refresh: renderRoute };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
