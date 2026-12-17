/* Browser bridge for KITT 3D Trading Tower on GitHub Pages / standalone static hosting */
(function () {
  'use strict';

  const STATE_KEY = 'inkwork.kitt.state.v1';

  function baseUrl() {
    return new URL('./', location.href).href;
  }

  function rewriteStaticUrl(rawUrl) {
    if (typeof rawUrl !== 'string') return rawUrl;
    if (rawUrl.startsWith('/assets/') || rawUrl.startsWith('/directory/') || rawUrl === '/kitt.svg') {
      return new URL(rawUrl.slice(1), baseUrl()).href;
    }
    return rawUrl;
  }

  function fallbackState() {
    try {
      if (window.parent && window.parent !== window && window.parent.InkworkTradingTower) {
        return window.parent.InkworkTradingTower.getKittState();
      }
    } catch {}
    try {
      const saved = localStorage.getItem(STATE_KEY);
      if (saved) return JSON.parse(saved);
    } catch {}
    const now = Math.floor(Date.now() / 1000);
    const bars = Array.from({ length: 60 }, (_, i) => {
      const px = 100 + Math.sin(i / 8) * 1.4;
      return { seq: i + 1, ts: now - (60 - i) * 60, symbol: 'KITT-SIM', o: px - 0.1, h: px + 0.25, l: px - 0.25, c: px, v: 900 };
    });
    return {
      ts: now, heartbeat: now, mode: 'paused', simulation: true, version: '2.0.0', initial: 15,
      account: { cash: 15, qty: 0, basis: 0, peak: 15, opening: 15, realized: 0 },
      bars, curve: bars.map(b => ({ ts: b.ts, equity: 15 })),
      orders: [], events: [], news: [], forecasts: [], research: [], evaluations: {}, charges: [], cost: 0,
      provider: 'not configured', operator: { name: 'CEO', role: 'CEO', scope: 'Browser Tower' },
      accounts: { operator: { name: 'CEO', role: 'CEO' }, fake: { id: 'simulation', label: 'KITT-SIM', initial: 15, cash: 15, qty: 0, equity: 15, realized: 0 }, real: { enabled: false }, paper: null },
      health: { cpu: 10, memory: 2e9, total: 16e9, disk: 30, received: 1e7, sent: 1e7, uptime: 3600 }
    };
  }

  function jsonResponse(obj, status = 200) {
    return new Response(JSON.stringify(obj), {
      status,
      headers: { 'Content-Type': 'application/json' }
    });
  }

  const origFetch = window.fetch.bind(window);
  window.fetch = async function (input, init) {
    const rawUrl = typeof input === 'string' ? input : (input && input.url ? input.url : '');
    let path = rawUrl;
    try {
      if (/^https?:\/\//i.test(rawUrl)) path = new URL(rawUrl).pathname;
    } catch {}

    if (path.startsWith('/api/')) {
      const apiPath = path.slice(5);
      if (apiPath === 'state') return jsonResponse(fallbackState());
      if (apiPath === 'health') return jsonResponse({ status: 'ok' });
      if (apiPath === 'sync-status') return jsonResponse({ status: 'GitHub / Browser Live' });
      if (apiPath.startsWith('control/')) {
        const cmd = apiPath.slice('control/'.length);
        const tt = window.parent && window.parent !== window ? window.parent.InkworkTradingTower : null;
        if (tt) {
          if (cmd === 'start' || cmd === 'resume') tt.startAutoTrader();
          else if (cmd === 'pause') tt.pauseAutoTrader();
          else if (cmd === 'stop') tt.emergencyStop();
          else if (cmd === 'reset-stop') tt.resetStop();
        }
        return jsonResponse({ mode: fallbackState().mode });
      }
      if (apiPath === 'report/lab' || apiPath === 'report/academy') {
        const file = apiPath.slice('report/'.length) + '.json';
        try {
          const r = await origFetch(new URL('../kitt_trading_tower/reports/' + file, baseUrl()).href);
          if (r.ok) return r;
        } catch {}
        return jsonResponse({});
      }
      if (apiPath.startsWith('team/')) {
        const worker = apiPath.slice('team/'.length);
        try {
          const r = await origFetch(new URL('../kitt_trading_tower/reports/workforce_evaluation/team.json', baseUrl()).href);
          if (r.ok) {
            const j = await r.json();
            return jsonResponse((j.evaluations && j.evaluations[worker]) || {});
          }
        } catch {}
        return jsonResponse({});
      }
      if (apiPath.startsWith('audit')) return jsonResponse(fallbackState().events || []);
      if (apiPath.startsWith('trace/')) return jsonResponse([]);
      if (apiPath.startsWith('search')) return jsonResponse([]);
      if (apiPath === 'research') return jsonResponse({ id: 'browser-' + Date.now(), status: 'queued' });
      if (apiPath === 'session' || apiPath === 'logout') return jsonResponse({ ok: true });
      return jsonResponse({});
    }

    const rewritten = rewriteStaticUrl(rawUrl);
    if (rewritten !== rawUrl) {
      return origFetch(rewritten, init);
    }
    return origFetch(input, init);
  };

  const OrigXHR = window.XMLHttpRequest;
  const origOpen = OrigXHR.prototype.open;
  OrigXHR.prototype.open = function (method, url, ...rest) {
    return origOpen.call(this, method, rewriteStaticUrl(url), ...rest);
  };

  const OrigWorker = window.Worker;
  window.Worker = function (scriptUrl, options) {
    return new OrigWorker(rewriteStaticUrl(String(scriptUrl)), options);
  };
  window.Worker.prototype = OrigWorker.prototype;

  const OrigWS = window.WebSocket;
  window.WebSocket = function (url, protocols) {
    if (String(url).includes('/api/live')) {
      const ws = {
        readyState: 1,
        onmessage: null,
        onclose: null,
        onerror: null,
        onopen: null,
        send() {},
        close() { clearInterval(timer); }
      };
      const push = () => {
        if (typeof ws.onmessage === 'function') {
          ws.onmessage({ data: JSON.stringify(fallbackState()) });
        }
      };
      setTimeout(() => { if (typeof ws.onopen === 'function') ws.onopen({}); push(); }, 80);
      const timer = setInterval(push, 2500);
      return ws;
    }
    return new OrigWS(url, protocols);
  };
})();
