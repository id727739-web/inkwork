/* KITT Trading Tower — Full Broker Execution, Market Data, KITT Risk Engine, Strategies, Backtester, Gemini AI & 3D Tower */
(function (global) {
  'use strict';

  const STORAGE_KEY = 'inkwork.kitt.tower.v1';
  const BRIDGE_STATE_KEY = 'inkwork.kitt.state.v1';
  const PAPER_URL = 'https://paper-api.alpaca.markets';
  const LIVE_URL = 'https://api.alpaca.markets';
  const DATA_URL = 'https://data.alpaca.markets';

  const SYMBOLS = ['SPY', 'QQQ', 'AAPL', 'NVDA', 'MSFT', 'TSLA', 'BTC/USD', 'ETH/USD', 'SOL/USD'];

  const DEFAULT_CONFIG = {
    mode: 'sim', // 'sim' | 'alpaca-paper' | 'alpaca-live' | 'local-backend'
    alpacaKey: '',
    alpacaSecret: '',
    dataFeed: 'iex', // 'iex' | 'sip'
    geminiKey: '',
    geminiModel: 'gemini-2.5-flash',
    localBackendUrl: 'http://127.0.0.1:8765',
    persistKeys: true,
    allowLiveOrders: false,
    riskEnabled: true,
    maxWeightPct: 30,
    maxDrawdownPct: 8,
    dailyLossPct: 4,
    maxSpreadPct: 0.5,
    ordersPerMin: 6
  };

  function synthCandle(n) {
    const rnd = seed => {
      const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
      return x - Math.floor(x);
    };
    const px = i => 100 + 1.6 * Math.sin(i / 12) + 0.7 * Math.sin(i / 5) + 2.4 * Math.sin(i / 137) + (rnd(i + 55788) - 0.5) * 0.42;
    const o = px(n - 1);
    const c = px(n);
    const h = Math.max(o, c) + rnd(n + 7) * 0.32;
    const l = Math.min(o, c) - rnd(n + 19) * 0.32;
    const v = Math.round(160 + rnd(n + 31) * 4340);
    return { ts: Math.floor(Date.now() / 1000) - (120 - n) * 60, o, h, l, c, v };
  }

  function fmtMoney(v, digits = 2) {
    const n = Number(v);
    if (!Number.isFinite(n)) return '—';
    return (n < 0 ? '-$' : '$') + Math.abs(n).toLocaleString(undefined, { minimumFractionDigits: digits, maximumFractionDigits: digits });
  }

  function fmtPct(v) {
    const n = Number(v);
    if (!Number.isFinite(n)) return '—';
    return (n * 100).toFixed(2) + '%';
  }

  function esc(s) {
    return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  class KittTradingTowerUI {
    constructor(root, deps) {
      this.root = root;
      this.deps = deps || {};
      this.mounted = false;
      this.subtab = 'overview';
      this.symbol = 'SPY';
      this.timeframe = '5Min';
      this.config = this._loadConfig();

      this.sim = {
        mode: 'paused', // 'running' | 'paused' | 'stopped'
        initial: 15,
        cash: 15,
        positions: {}, // symbol -> { qty, basis }
        peak: 15,
        opening: 15,
        realized: 0,
        seq: 120,
        bars: Array.from({ length: 120 }, (_, i) => synthCandle(i + 1)),
        orders: [],
        curve: [],
        audit: [],
        recentTimestamps: []
      };
      this.sim.curve = this.sim.bars.slice(-60).map((b, idx) => ({ ts: b.ts, equity: 15 + Math.sin(idx / 9) * 0.05 }));

      this.broker = {
        connected: false,
        account: null,
        clock: null,
        positions: [],
        orders: [],
        quote: null,
        bars: [],
        news: [],
        lastError: ''
      };

      this.autoTrader = {
        running: false,
        strategy: 'dual_mean',
        intervalSec: 15,
        allocPct: 20,
        timer: null,
        lastSignal: 'Standby'
      };

      this.lastForecast = null;
      this.lastBacktest = null;
      this._pollTimer = null;
      this._simTimer = null;
    }

    _loadConfig() {
      try {
        const raw = localStorage.getItem(STORAGE_KEY) || sessionStorage.getItem(STORAGE_KEY);
        if (raw) return Object.assign({}, DEFAULT_CONFIG, JSON.parse(raw));
      } catch {}
      return Object.assign({}, DEFAULT_CONFIG);
    }

    _saveConfig() {
      try {
        const data = JSON.stringify(this.config);
        if (this.config.persistKeys) {
          localStorage.setItem(STORAGE_KEY, data);
          sessionStorage.removeItem(STORAGE_KEY);
        } else {
          const safeCopy = Object.assign({}, this.config, { alpacaKey: '', alpacaSecret: '', geminiKey: '' });
          localStorage.setItem(STORAGE_KEY, JSON.stringify(safeCopy));
          sessionStorage.setItem(STORAGE_KEY, data);
        }
      } catch {}
    }

    _tradingBase() {
      if (this.config.mode === 'alpaca-live' && this.config.allowLiveOrders) return LIVE_URL;
      return PAPER_URL;
    }

    _hasAlpacaKeys() {
      return !!(this.config.alpacaKey.trim() && this.config.alpacaSecret.trim());
    }

    _alpacaHeaders() {
      return {
        'APCA-API-KEY-ID': this.config.alpacaKey.trim(),
        'APCA-API-SECRET-KEY': this.config.alpacaSecret.trim(),
        'Content-Type': 'application/json'
      };
    }

    async _alpacaFetch(base, path, options) {
      const res = await fetch(base + path, Object.assign({
        headers: this._alpacaHeaders(),
        cache: 'no-store'
      }, options || {}));
      const text = await res.text();
      let json = null;
      try { json = text ? JSON.parse(text) : null; } catch { json = { raw: text }; }
      if (!res.ok) {
        const msg = (json && (json.message || json.error || json.raw)) || ('HTTP ' + res.status);
        throw new Error(msg);
      }
      return json;
    }

    _logAudit(service, kind, data) {
      this.sim.audit.unshift({
        id: Date.now() + '-' + Math.floor(Math.random() * 1000),
        ts: Math.floor(Date.now() / 1000),
        service,
        kind,
        data: data || {}
      });
      if (this.sim.audit.length > 120) this.sim.audit.length = 120;
      this._publishBridgeState();
    }

    _publishBridgeState() {
      const snap = this.getKittState();
      try { localStorage.setItem(BRIDGE_STATE_KEY, JSON.stringify(snap)); } catch {}
    }

    getKittState() {
      const now = Math.floor(Date.now() / 1000);
      const bars = this._activeBars();
      const mark = bars.length ? bars[bars.length - 1].c : 100;
      const simPos = this.sim.positions[this.symbol] || { qty: 0, basis: 0 };
      const simEq = this.sim.cash + Object.entries(this.sim.positions).reduce((acc, [sym, p]) => {
        const px = sym === this.symbol ? mark : (p.lastPrice || p.basis || mark);
        return acc + (p.qty || 0) * px;
      }, 0);
      const isPaper = this.config.mode === 'alpaca-paper' || this.config.mode === 'alpaca-live';
      const bAcct = this.broker.account;
      return {
        ts: now,
        heartbeat: now,
        mode: this.sim.mode === 'stopped' ? 'stopped' : (this.autoTrader.running || this.sim.mode === 'running' ? 'running' : 'paused'),
        simulation: !isPaper,
        version: '2.0.0',
        initial: this.sim.initial,
        account: { cash: this.sim.cash, qty: simPos.qty, basis: simPos.basis, peak: this.sim.peak, opening: this.sim.opening, realized: this.sim.realized },
        bars: bars.slice(-90).map((b, i) => ({ seq: i + 1, ts: b.ts, symbol: this.symbol, o: b.o, h: b.h, l: b.l, c: b.c, v: b.v })),
        curve: this.sim.curve.slice(-120),
        orders: (isPaper && this.broker.orders.length ? this.broker.orders.map(o => ({
          client: o.client_order_id || o.id,
          ts: Math.floor(Date.parse(o.submitted_at || o.created_at || new Date().toISOString()) / 1000),
          symbol: o.symbol,
          side: o.side,
          quantity: Number(o.filled_qty || o.qty || 0),
          price: Number(o.filled_avg_price || o.limit_price || mark),
          cost: 0,
          pnl: 0,
          status: o.status || 'accepted'
        })) : this.sim.orders.slice(0, 50)),
        events: this.sim.audit.slice(0, 35).map(e => ({ id: e.id, ts: e.ts, service: e.service, kind: e.kind, trace: String(e.id), data: e.data })),
        news: (this.broker.news || []).slice(0, 10).map(n => ({ id: String(n.id), title: n.headline, url: n.url, source: n.source || 'Alpaca', published: Math.floor(Date.parse(n.created_at || new Date().toISOString()) / 1000) })),
        forecasts: [],
        research: [],
        evaluations: {},
        charges: [],
        cost: 0,
        provider: this.config.geminiKey ? this.config.geminiModel : 'not configured',
        operator: { name: 'CEO', role: 'CEO', scope: 'Inkwork Trading Tower' },
        accounts: {
          operator: { name: 'CEO', role: 'CEO' },
          fake: { id: 'simulation', label: 'KITT-SIM', initial: this.sim.initial, cash: this.sim.cash, qty: simPos.qty, basis: simPos.basis, equity: simEq, realized: this.sim.realized, mode: this.sim.mode },
          real: { id: 'live', label: 'Live Alpaca', enabled: this.config.mode === 'alpaca-live' && this.config.allowLiveOrders, status: this.config.mode === 'alpaca-live' ? 'enabled' : 'paper-first' },
          paper: bAcct ? {
            configured: true,
            connected: this.broker.connected,
            brokerLive: this.broker.connected,
            account: {
              equity: Number(bAcct.equity), last_equity: Number(bAcct.last_equity), cash: Number(bAcct.cash),
              buying_power: Number(bAcct.buying_power), portfolio_value: Number(bAcct.portfolio_value),
              status: bAcct.status, account_last4: String(bAcct.account_number || '').slice(-4),
              trading_blocked: !!bAcct.trading_blocked, account_blocked: !!bAcct.account_blocked
            },
            positions: this.broker.positions,
            orders: this.broker.orders,
            clock: this.broker.clock
          } : null
        },
        health: { cpu: 12, memory: 2.1 * 1024 ** 3, total: 16 * 1024 ** 3, disk: 34, received: 1.2e8, sent: 4.5e7, uptime: 3600 }
      };
    }

    _activeBars() {
      if (this.broker.bars && this.broker.bars.length) return this.broker.bars;
      return this.sim.bars;
    }

    _currentPrice() {
      if (this.broker.quote && Number.isFinite(this.broker.quote.mid)) return this.broker.quote.mid;
      const bars = this._activeBars();
      return bars.length ? bars[bars.length - 1].c : 100;
    }

    mount() {
      if (this.mounted || !this.root) return;
      this.mounted = true;
      this.root.innerHTML = `
        <div class="tt-shell">
          <header class="tt-hero">
            <div>
              <h1>KITT Trading Tower</h1>
              <p>Real Alpaca Paper &amp; Live Trading, Market Data, Deterministic Risk Engine, Strategy Auto-Trader, Backtester, Gemini AI Advisor &amp; 3D Tower.</p>
            </div>
            <div class="tt-hero-badges">
              <span class="tt-pill" id="tt-mode-pill">Mode: KITT-SIM</span>
              <span class="tt-pill" id="tt-broker-pill">Broker: Standby</span>
              <span class="tt-pill" id="tt-auto-pill">Auto-Trader: Off</span>
            </div>
          </header>

          <nav class="tt-subtabs" role="tablist">
            <button type="button" class="tt-subtab active" data-subtab="overview">Overview &amp; Chart</button>
            <button type="button" class="tt-subtab" data-subtab="trade">Trade &amp; API Keys</button>
            <button type="button" class="tt-subtab" data-subtab="auto">Auto-Trader &amp; Backtest</button>
            <button type="button" class="tt-subtab" data-subtab="risk">Risk &amp; Audit</button>
            <button type="button" class="tt-subtab" data-subtab="advisor">Gemini AI &amp; News</button>
            <button type="button" class="tt-subtab" data-subtab="tower3d">3D Tower &amp; Dubai</button>
          </nav>

          <div class="tt-metrics" id="tt-metrics"></div>

          <section class="tt-view" data-view="overview"></section>
          <section class="tt-view" data-view="trade" hidden></section>
          <section class="tt-view" data-view="auto" hidden></section>
          <section class="tt-view" data-view="risk" hidden></section>
          <section class="tt-view" data-view="advisor" hidden></section>
          <section class="tt-view" data-view="tower3d" hidden></section>
        </div>
      `;

      for (const btn of this.root.querySelectorAll('.tt-subtab')) {
        btn.addEventListener('click', () => this.switchSubtab(btn.dataset.subtab));
      }
      this._renderAll();
      this.refreshMarketData();
    }

    show() {
      if (!this.mounted) this.mount();
      if (!this._pollTimer) {
        this._pollTimer = setInterval(() => {
          if (!this.root.hidden) {
            if (this._hasAlpacaKeys() || this.symbol.includes('/')) this.refreshMarketData({ silent: true });
            if (this.config.mode === 'sim' && this.sim.mode === 'running') this._stepSimBar();
          }
        }, 8000);
      }
      this._publishBridgeState();
    }

    hide() {
      if (this._pollTimer) {
        clearInterval(this._pollTimer);
        this._pollTimer = null;
      }
    }

    switchSubtab(name) {
      this.subtab = name;
      for (const btn of this.root.querySelectorAll('.tt-subtab')) {
        btn.classList.toggle('active', btn.dataset.subtab === name);
      }
      for (const sec of this.root.querySelectorAll('.tt-view')) {
        sec.hidden = sec.dataset.view !== name;
      }
      this._renderSubtab(name);
    }

    _stepSimBar() {
      this.sim.seq += 1;
      const b = synthCandle(this.sim.seq);
      b.ts = Math.floor(Date.now() / 1000);
      this.sim.bars.push(b);
      if (this.sim.bars.length > 240) this.sim.bars.shift();
      const eq = this._computeSimEquity(b.c);
      this.sim.peak = Math.max(this.sim.peak, eq);
      this.sim.curve.push({ ts: b.ts, equity: eq });
      if (this.sim.curve.length > 200) this.sim.curve.shift();
      this._renderAll();
    }

    _computeSimEquity(mark) {
      let eq = this.sim.cash;
      for (const [sym, p] of Object.entries(this.sim.positions)) {
        const px = sym === this.symbol ? mark : (p.lastPrice || p.basis || mark);
        eq += (p.qty || 0) * px;
      }
      return eq;
    }

    // -----------------------------------------------------------------------
    // Market Data & Broker Refresh
    // -----------------------------------------------------------------------
    async refreshMarketData(opts = {}) {
      const sym = this.symbol.trim().toUpperCase();
      const isCrypto = sym.includes('/');
      try {
        if (this._hasAlpacaKeys()) {
          const headers = this._alpacaHeaders();
          if (isCrypto) {
            const qRes = await fetch(`${DATA_URL}/v1beta3/crypto/us/latest/quotes?symbols=${encodeURIComponent(sym)}`, { headers, cache: 'no-store' });
            const bRes = await fetch(`${DATA_URL}/v1beta3/crypto/us/bars?symbols=${encodeURIComponent(sym)}&timeframe=${encodeURIComponent(this.timeframe)}&limit=120`, { headers, cache: 'no-store' });
            if (qRes.ok) {
              const qj = await qRes.json();
              const q = qj?.quotes?.[sym];
              if (q) this.broker.quote = { bid: q.bp, ask: q.ap, mid: (q.bp + q.ap) / 2, ts: Math.floor(Date.parse(q.t) / 1000), source: 'Alpaca Crypto' };
            }
            if (bRes.ok) {
              const bj = await bRes.json();
              const arr = bj?.bars?.[sym] || [];
              if (arr.length) this.broker.bars = arr.map(b => ({ ts: Math.floor(Date.parse(b.t) / 1000), o: b.o, h: b.h, l: b.l, c: b.c, v: b.v }));
            }
          } else {
            const feed = this.config.dataFeed || 'iex';
            const qRes = await fetch(`${DATA_URL}/v2/stocks/${encodeURIComponent(sym)}/quotes/latest?feed=${feed}`, { headers, cache: 'no-store' });
            const bRes = await fetch(`${DATA_URL}/v2/stocks/${encodeURIComponent(sym)}/bars?timeframe=${encodeURIComponent(this.timeframe)}&limit=120&feed=${feed}`, { headers, cache: 'no-store' });
            if (qRes.ok) {
              const qj = await qRes.json();
              const q = qj?.quote;
              if (q) this.broker.quote = { bid: q.bp, ask: q.ap, mid: (q.bp + q.ap) / 2, ts: Math.floor(Date.parse(q.t) / 1000), source: `Alpaca ${feed.toUpperCase()}` };
            }
            if (bRes.ok) {
              const bj = await bRes.json();
              const arr = bj?.bars || [];
              if (arr.length) this.broker.bars = arr.map(b => ({ ts: Math.floor(Date.parse(b.t) / 1000), o: b.o, h: b.h, l: b.l, c: b.c, v: b.v }));
            }
          }
        } else if (isCrypto) {
          // Public Coinbase market data fallback (no API key needed for BTC/ETH/SOL)
          const pair = sym.replace('/', '-');
          const [spotRes, candleRes] = await Promise.all([
            fetch(`https://api.coinbase.com/v2/prices/${pair}/spot`, { cache: 'no-store' }),
            fetch(`https://api.exchange.coinbase.com/products/${pair}/candles?granularity=300`, { cache: 'no-store' })
          ]);
          if (spotRes.ok) {
            const sj = await spotRes.json();
            const px = Number(sj?.data?.amount);
            if (Number.isFinite(px) && px > 0) {
              this.broker.quote = { bid: px * 0.9997, ask: px * 1.0003, mid: px, ts: Math.floor(Date.now() / 1000), source: 'Coinbase Public' };
            }
          }
          if (candleRes.ok) {
            const arr = await candleRes.json();
            if (Array.isArray(arr) && arr.length) {
              this.broker.bars = arr.slice(0, 120).reverse().map(c => ({ ts: c[0], l: c[1], h: c[2], o: c[3], c: c[4], v: c[5] }));
            }
          }
        } else {
          this.broker.quote = null;
          this.broker.bars = [];
        }
      } catch (err) {
        if (!opts.silent) this.broker.lastError = String(err?.message || err);
      }
      if (!opts.silent) this._renderAll();
      else {
        this._renderMetrics();
        if (this.subtab === 'overview') this._drawChart();
        this._publishBridgeState();
      }
    }

    async connectBroker() {
      if (this.config.mode === 'local-backend') {
        try {
          const base = this.config.localBackendUrl.replace(/\/+$/, '');
          const res = await fetch(base + '/api/health', { cache: 'no-store' });
          if (!res.ok) throw new Error('HTTP ' + res.status);
          this.broker.connected = true;
          this.broker.lastError = '';
          this._logAudit('Broker', 'connected', { mode: 'local-backend', url: base });
          this._renderAll();
          return { ok: true, message: 'Connected to local KITT backend.' };
        } catch (err) {
          this.broker.connected = false;
          this.broker.lastError = err.message;
          this._renderAll();
          return { ok: false, message: 'Local KITT backend unreachable: ' + err.message };
        }
      }

      if (!this._hasAlpacaKeys()) {
        this.broker.connected = false;
        this.broker.lastError = 'Enter Alpaca API Key ID and Secret Key first.';
        this._renderAll();
        return { ok: false, message: this.broker.lastError };
      }

      if (this.config.mode === 'sim') {
        this.config.mode = 'alpaca-paper';
        this._saveConfig();
      }

      const base = this._tradingBase();
      try {
        const [account, clock, positions, orders] = await Promise.all([
          this._alpacaFetch(base, '/v2/account'),
          this._alpacaFetch(base, '/v2/clock').catch(() => null),
          this._alpacaFetch(base, '/v2/positions').catch(() => []),
          this._alpacaFetch(base, '/v2/orders?status=all&limit=50&direction=desc').catch(() => [])
        ]);
        this.broker.connected = true;
        this.broker.account = account;
        this.broker.clock = clock;
        this.broker.positions = Array.isArray(positions) ? positions : [];
        this.broker.orders = Array.isArray(orders) ? orders : [];
        this.broker.lastError = '';
        await this.refreshMarketData({ silent: true });
        this._logAudit('Broker', 'alpaca-connected', { endpoint: base, equity: account.equity, status: account.status });
        this._renderAll();
        return { ok: true, message: `Connected (${this.config.mode}): Equity ${fmtMoney(account.equity)}` };
      } catch (err) {
        this.broker.connected = false;
        this.broker.lastError = String(err?.message || err);
        this._logAudit('Broker', 'error', { error: this.broker.lastError });
        this._renderAll();
        return { ok: false, message: 'Alpaca connection failed: ' + this.broker.lastError };
      }
    }

    async fetchNews() {
      if (!this._hasAlpacaKeys()) return { ok: false, message: 'Connect Alpaca keys to fetch live news.' };
      try {
        const cleanSym = this.symbol.replace('/USD', '');
        const res = await this._alpacaFetch(DATA_URL, `/v1beta1/news?symbols=${encodeURIComponent(cleanSym)}&limit=12`);
        this.broker.news = res?.news || [];
        this._renderAll();
        return { ok: true, count: this.broker.news.length };
      } catch (err) {
        return { ok: false, message: String(err?.message || err) };
      }
    }

    // -----------------------------------------------------------------------
    // Deterministic KITT Risk Engine & Order Execution
    // -----------------------------------------------------------------------
    _checkRisk(side, qty, price) {
      if (!this.config.riskEnabled) return { allowed: true, reason: 'risk guard bypassed' };
      if (this.sim.mode === 'stopped') return { allowed: false, reason: 'emergency stop latched — reset stop first' };
      const now = Date.now() / 1000;
      this.sim.recentTimestamps = this.sim.recentTimestamps.filter(t => now - t < 60);
      if (this.sim.recentTimestamps.length >= this.config.ordersPerMin) {
        return { allowed: false, reason: `order rate limit (${this.config.ordersPerMin}/min)` };
      }
      if (this.broker.quote && this.broker.quote.bid > 0) {
        const spread = (this.broker.quote.ask - this.broker.quote.bid) / this.broker.quote.bid;
        if (spread * 100 > this.config.maxSpreadPct) {
          return { allowed: false, reason: `spread ${(spread * 100).toFixed(2)}% > max ${this.config.maxSpreadPct}%` };
        }
      }

      const isBroker = this.config.mode !== 'sim' && this.broker.connected && this.broker.account;
      const equity = isBroker ? Number(this.broker.account.equity) : this._computeSimEquity(price);
      const cash = isBroker ? Number(this.broker.account.cash) : this.sim.cash;
      const notional = qty * price;
      if (!Number.isFinite(notional) || notional <= 0) return { allowed: false, reason: 'invalid order size' };
      if (side === 'buy') {
        if (!isBroker && notional > cash) return { allowed: false, reason: 'insufficient simulation cash' };
        if (isBroker && notional > Number(this.broker.account.buying_power || cash)) {
          return { allowed: false, reason: 'insufficient buying power' };
        }
        if (equity > 0 && notional > (this.config.maxWeightPct / 100) * equity) {
          return { allowed: false, reason: `exceeds max position weight (${this.config.maxWeightPct}% of equity)` };
        }
        if (!isBroker) {
          if (equity <= this.sim.peak * (1 - this.config.maxDrawdownPct / 100)) return { allowed: false, reason: 'max drawdown limit hit' };
          if (equity <= this.sim.opening * (1 - this.config.dailyLossPct / 100)) return { allowed: false, reason: 'daily loss limit hit' };
        }
      }
      return { allowed: true, reason: 'within KITT risk limits' };
    }

    async submitOrder(params) {
      if (this.sim.mode === 'stopped') {
        return { ok: false, message: 'Emergency stop is latched. Reset stop before trading.' };
      }
      const sym = String(params.symbol || this.symbol).trim().toUpperCase();
      const side = String(params.side || 'buy').toLowerCase();
      const type = String(params.type || 'market').toLowerCase();
      const tif = String(params.tif || (sym.includes('/') ? 'gtc' : 'day')).toLowerCase();
      const refPrice = Number(params.limitPrice || params.stopPrice || this._currentPrice());

      let qty = Number(params.qty || 0);
      const notional = Number(params.notional || 0);
      if (notional > 0 && (!qty || qty <= 0) && refPrice > 0) {
        qty = Number((notional / refPrice).toFixed(6));
      }
      if (!Number.isFinite(qty) || qty <= 0) {
        return { ok: false, message: 'Enter a valid quantity or dollar notional.' };
      }

      const risk = this._checkRisk(side, qty, refPrice);
      this._logAudit('Risk', risk.allowed ? 'approved' : 'rejected', { symbol: sym, side, qty, price: refPrice, reason: risk.reason });
      if (!risk.allowed) {
        this._renderAll();
        return { ok: false, message: 'Blocked by Risk Engine: ' + risk.reason };
      }

      this.sim.recentTimestamps.push(Date.now() / 1000);

      // Real Alpaca execution (Paper or Live)
      if ((this.config.mode === 'alpaca-paper' || this.config.mode === 'alpaca-live')) {
        if (!this._hasAlpacaKeys()) {
          return { ok: false, message: 'Connect Alpaca API keys first, or switch mode to KITT-SIM.' };
        }
        if (this.config.mode === 'alpaca-live' && !this.config.allowLiveOrders) {
          return { ok: false, message: 'Check "Unlock Live Real-Money Orders" to send orders to live api.alpaca.markets.' };
        }
        const payload = {
          symbol: sym,
          side,
          type,
          time_in_force: tif
        };
        if (notional > 0 && type === 'market' && !params.qty) payload.notional = String(Number(notional.toFixed(2)));
        else payload.qty = String(qty);
        if (type === 'limit' || type === 'stop_limit') payload.limit_price = String(Number(params.limitPrice));
        if (type === 'stop' || type === 'stop_limit') payload.stop_price = String(Number(params.stopPrice));
        if (params.tpPrice && params.slPrice) {
          payload.order_class = 'bracket';
          payload.take_profit = { limit_price: String(Number(params.tpPrice)) };
          payload.stop_loss = { stop_price: String(Number(params.slPrice)) };
        }
        try {
          const order = await this._alpacaFetch(this._tradingBase(), '/v2/orders', {
            method: 'POST',
            body: JSON.stringify(payload)
          });
          this._logAudit('Alpaca', 'order-submitted', { id: order.id, symbol: sym, side, qty: order.qty || order.notional, type, status: order.status });
          await this.connectBroker();
          return { ok: true, message: `Order submitted (${order.status}): ${side.toUpperCase()} ${order.qty || ('$' + order.notional)} ${sym}`, order };
        } catch (err) {
          this._logAudit('Alpaca', 'order-error', { symbol: sym, side, error: err.message });
          this._renderAll();
          return { ok: false, message: 'Order rejected: ' + err.message };
        }
      }

      // Simulation KITT-SIM execution
      const fee = qty * refPrice * 0.0002;
      const pos = this.sim.positions[sym] || { qty: 0, basis: 0, lastPrice: refPrice };
      let pnl = 0;
      if (side === 'buy') {
        const cost = qty * refPrice + fee;
        if (cost > this.sim.cash) return { ok: false, message: 'Insufficient KITT-SIM cash.' };
        const newQty = pos.qty + qty;
        pos.basis = (pos.qty * pos.basis + cost) / newQty;
        pos.qty = newQty;
        pos.lastPrice = refPrice;
        this.sim.cash -= cost;
        this.sim.positions[sym] = pos;
      } else {
        if (qty > pos.qty + 1e-9) return { ok: false, message: `Only ${pos.qty.toFixed(6)} ${sym} held in simulation.` };
        const sellQty = Math.min(qty, pos.qty);
        const proceeds = sellQty * refPrice - fee;
        pnl = sellQty * (refPrice - pos.basis) - fee;
        this.sim.cash += proceeds;
        this.sim.realized += pnl;
        pos.qty -= sellQty;
        if (pos.qty <= 1e-8) delete this.sim.positions[sym];
        else { pos.lastPrice = refPrice; this.sim.positions[sym] = pos; }
      }
      const client = 'sim-' + Date.now().toString(36);
      this.sim.orders.unshift({ client, ts: Math.floor(Date.now() / 1000), symbol: sym, side, quantity: qty, price: refPrice, cost: fee, status: 'filled', reason: 'sim', pnl });
      if (this.sim.orders.length > 80) this.sim.orders.length = 80;
      const eq = this._computeSimEquity(refPrice);
      this.sim.peak = Math.max(this.sim.peak, eq);
      this.sim.curve.push({ ts: Math.floor(Date.now() / 1000), equity: eq });
      this._logAudit('KITT-SIM', 'filled', { symbol: sym, side, qty, price: refPrice, pnl });
      this._renderAll();
      return { ok: true, message: `KITT-SIM filled: ${side.toUpperCase()} ${qty} ${sym} @ ${fmtMoney(refPrice, 3)}` };
    }

    async closePosition(sym) {
      if (this.config.mode === 'sim') {
        const pos = this.sim.positions[sym];
        if (!pos) return { ok: false, message: `No ${sym} position.` };
        return this.submitOrder({ symbol: sym, side: 'sell', qty: pos.qty, type: 'market' });
      }
      try {
        await this._alpacaFetch(this._tradingBase(), `/v2/positions/${encodeURIComponent(sym)}`, { method: 'DELETE' });
        this._logAudit('Alpaca', 'position-closed', { symbol: sym });
        await this.connectBroker();
        return { ok: true, message: `Closed ${sym} position.` };
      } catch (err) {
        return { ok: false, message: 'Close failed: ' + err.message };
      }
    }

    async closeAllPositions() {
      if (this.config.mode === 'sim') {
        for (const sym of Object.keys(this.sim.positions)) {
          await this.closePosition(sym);
        }
        return { ok: true, message: 'Closed all simulation positions.' };
      }
      try {
        await this._alpacaFetch(this._tradingBase(), '/v2/positions', { method: 'DELETE' });
        this._logAudit('Alpaca', 'all-positions-closed', {});
        await this.connectBroker();
        return { ok: true, message: 'Closed all Alpaca positions.' };
      } catch (err) {
        return { ok: false, message: 'Close all failed: ' + err.message };
      }
    }

    async cancelOrder(orderId) {
      try {
        await this._alpacaFetch(this._tradingBase(), `/v2/orders/${encodeURIComponent(orderId)}`, { method: 'DELETE' });
        this._logAudit('Alpaca', 'order-canceled', { id: orderId });
        await this.connectBroker();
        return { ok: true, message: 'Order canceled.' };
      } catch (err) {
        return { ok: false, message: 'Cancel failed: ' + err.message };
      }
    }

    // -----------------------------------------------------------------------
    // KITT Strategies & Auto-Trader & Backtester
    // -----------------------------------------------------------------------
    evaluateStrategySignal(strategy, bars, heldQty) {
      if (!bars || bars.length < 25) return { action: 'hold', reason: 'warming up bars (<25)' };
      const closes = bars.map(b => b.c);
      const mean = arr => arr.reduce((a, b) => a + b, 0) / arr.length;
      const last = bars[bars.length - 1];

      if (strategy === 'dual_mean') {
        const m6 = mean(closes.slice(-6));
        const m24 = mean(closes.slice(-24));
        const edge = (m6 - m24) / m24;
        if (edge > 0.001 && heldQty <= 0) return { action: 'buy', strength: edge, reason: `Dual Mean 6/24 +${(edge * 100).toFixed(2)}%` };
        if (edge < -0.001 && heldQty > 0) return { action: 'sell', strength: edge, reason: `Dual Mean 6/24 ${(edge * 100).toFixed(2)}%` };
        return { action: 'hold', strength: edge, reason: `Dual Mean edge ${(edge * 100).toFixed(2)}%` };
      }

      if (strategy === 'ibs') {
        const rng = last.h - last.l;
        if (rng <= 0) return { action: 'hold', reason: 'zero bar range' };
        const ibs = (last.c - last.l) / rng;
        if (ibs < 0.22 && heldQty <= 0) return { action: 'buy', strength: 1 - ibs, reason: `IBS oversold (${ibs.toFixed(2)})` };
        if (ibs > 0.68 && heldQty > 0) return { action: 'sell', strength: ibs, reason: `IBS exit (${ibs.toFixed(2)})` };
        return { action: 'hold', reason: `IBS neutral (${ibs.toFixed(2)})` };
      }

      if (strategy === 'trend_ma') {
        const fast = mean(closes.slice(-10));
        const slow = mean(closes.slice(-30));
        const long = mean(closes.slice(-Math.min(60, closes.length)));
        const score = (last.c > fast ? 1 : 0) + (last.c > slow ? 1 : 0) + (last.c > long ? 1 : 0);
        if (score >= 3 && heldQty <= 0) return { action: 'buy', strength: 1, reason: 'All 3 MAs bullish (3/3)' };
        if (score <= 1 && heldQty > 0) return { action: 'sell', strength: -1, reason: `Trend weakened (${score}/3)` };
        return { action: 'hold', reason: `Trend score ${score}/3` };
      }

      if (strategy === 'breakout') {
        const prior = bars.slice(-13, -1);
        const hi = Math.max(...prior.map(b => b.h));
        const lo = Math.min(...prior.map(b => b.l));
        if (last.c > hi && heldQty <= 0) return { action: 'buy', strength: 1, reason: `Upside breakout > ${hi.toFixed(2)}` };
        if (last.c < lo && heldQty > 0) return { action: 'sell', strength: -1, reason: `Breakdown < ${lo.toFixed(2)}` };
        return { action: 'hold', reason: `Inside range [${lo.toFixed(2)} - ${hi.toFixed(2)}]` };
      }

      return { action: 'hold', reason: 'AI mode requires manual/scheduled forecast' };
    }

    async runAutoTick() {
      if (!this.autoTrader.running || this.sim.mode === 'stopped') return;
      await this.refreshMarketData({ silent: true });
      const bars = this._activeBars();
      const price = this._currentPrice();
      const isBroker = this.config.mode !== 'sim' && this.broker.connected;
      let heldQty = 0;
      if (isBroker) {
        const pos = this.broker.positions.find(p => p.symbol.replace('/', '') === this.symbol.replace('/', ''));
        heldQty = pos ? Number(pos.qty) : 0;
      } else {
        heldQty = (this.sim.positions[this.symbol]?.qty) || 0;
      }

      const sig = this.evaluateStrategySignal(this.autoTrader.strategy, bars, heldQty);
      this.autoTrader.lastSignal = `${new Date().toLocaleTimeString()} · ${sig.action.toUpperCase()} (${sig.reason})`;
      if (sig.action === 'buy' && price > 0) {
        const equity = isBroker && this.broker.account ? Number(this.broker.account.equity) : this._computeSimEquity(price);
        const targetUsd = Math.max(1, equity * (this.autoTrader.allocPct / 100));
        const qty = Number((targetUsd / price).toFixed(4));
        if (qty > 0) {
          const res = await this.submitOrder({ symbol: this.symbol, side: 'buy', qty, type: 'market' });
          this.autoTrader.lastSignal += ' -> ' + res.message;
        }
      } else if (sig.action === 'sell' && heldQty > 0) {
        const res = await this.submitOrder({ symbol: this.symbol, side: 'sell', qty: heldQty, type: 'market' });
        this.autoTrader.lastSignal += ' -> ' + res.message;
      }
      this._renderAll();
    }

    startAutoTrader() {
      if (this.sim.mode === 'stopped') return { ok: false, message: 'Emergency stop latched — reset stop first.' };
      this.sim.mode = 'running';
      this.autoTrader.running = true;
      clearInterval(this.autoTrader.timer);
      this.autoTrader.timer = setInterval(() => this.runAutoTick(), Math.max(5, this.autoTrader.intervalSec) * 1000);
      this._logAudit('AutoTrader', 'started', { strategy: this.autoTrader.strategy, symbol: this.symbol, intervalSec: this.autoTrader.intervalSec });
      this.runAutoTick();
      this._renderAll();
      return { ok: true, message: `Auto-trader started (${this.autoTrader.strategy} on ${this.symbol}).` };
    }

    pauseAutoTrader() {
      this.autoTrader.running = false;
      if (this.sim.mode === 'running') this.sim.mode = 'paused';
      clearInterval(this.autoTrader.timer);
      this.autoTrader.timer = null;
      this._logAudit('AutoTrader', 'paused', {});
      this._renderAll();
      return { ok: true, message: 'Auto-trader paused.' };
    }

    emergencyStop() {
      this.autoTrader.running = false;
      clearInterval(this.autoTrader.timer);
      this.autoTrader.timer = null;
      this.sim.mode = 'stopped';
      this._logAudit('Risk', 'emergency-stop', { latched: true });
      this._renderAll();
      return { ok: true, message: 'Emergency stop latched.' };
    }

    resetStop() {
      this.sim.mode = 'paused';
      this._logAudit('Risk', 'stop-reset', {});
      this._renderAll();
      return { ok: true, message: 'Stop latch cleared (paused).' };
    }

    runBacktest(strategy, initialUsd = 1000) {
      const bars = this._activeBars();
      if (bars.length < 30) return null;
      let cash = Number(initialUsd) || 1000;
      let qty = 0;
      let basis = 0;
      let peak = cash;
      let maxDd = 0;
      let wins = 0;
      let trades = 0;
      const curve = [];
      const returns = [];
      let prevEq = cash;

      for (let i = 25; i < bars.length; i++) {
        const windowBars = bars.slice(0, i + 1);
        const px = bars[i].c;
        const sig = this.evaluateStrategySignal(strategy, windowBars, qty);
        if (sig.action === 'buy' && qty === 0 && cash > 1) {
          const spend = cash * 0.95;
          const fee = spend * 0.0005;
          qty = (spend - fee) / px;
          basis = px;
          cash -= spend;
        } else if (sig.action === 'sell' && qty > 0) {
          const proceeds = qty * px * (1 - 0.0005);
          if (px > basis) wins++;
          trades++;
          cash += proceeds;
          qty = 0;
        }
        const eq = cash + qty * px;
        peak = Math.max(peak, eq);
        maxDd = Math.max(maxDd, (peak - eq) / peak);
        returns.push((eq - prevEq) / prevEq);
        prevEq = eq;
        curve.push(eq);
      }

      const finalEq = cash + qty * bars[bars.length - 1].c;
      const meanR = returns.reduce((a, b) => a + b, 0) / (returns.length || 1);
      const stdR = Math.sqrt(returns.reduce((a, b) => a + (b - meanR) ** 2, 0) / (returns.length || 1)) || 1e-6;
      const sharpe = (meanR / stdR) * Math.sqrt(252);
      this.lastBacktest = {
        strategy,
        symbol: this.symbol,
        bars: bars.length,
        initial: initialUsd,
        finalEq,
        net: finalEq - initialUsd,
        retPct: (finalEq / initialUsd - 1),
        maxDd,
        sharpe,
        trades,
        winRate: trades ? wins / trades : 0,
        curve
      };
      this._renderAll();
      return this.lastBacktest;
    }

    async runGeminiForecast() {
      const key = (this.config.geminiKey || '').trim();
      if (!key) return { ok: false, message: 'Enter a Gemini API key in Trade & API Keys or Advisor first.' };
      const bars = this._activeBars().slice(-30);
      const price = this._currentPrice();
      const summary = bars.map(b => `${b.c.toFixed(2)}`).join(', ');
      const prompt = `Analyze ${this.symbol} at price ${price.toFixed(4)}. Recent ${bars.length} closes: [${summary}]. ` +
        'Return ONLY valid JSON with keys: asset (string), probability_up (0..1), uncertainty (0..1), suggested_side ("buy"|"sell"|"hold"), ' +
        'evidence (array of up to 3 short strings), invalidation (short string), warning (short string).';
      try {
        const model = encodeURIComponent(this.config.geminiModel || 'gemini-2.5-flash');
        const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(key)}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: { responseMimeType: 'application/json', temperature: 0.1 }
          })
        });
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const data = await res.json();
        const text = data?.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
        this.lastForecast = Object.assign({ at: new Date().toLocaleTimeString(), price }, JSON.parse(text));
        this._logAudit('Gemini', 'forecast', this.lastForecast);
        this._renderAll();
        return { ok: true, forecast: this.lastForecast };
      } catch (err) {
        return { ok: false, message: 'Gemini error: ' + err.message };
      }
    }

    // -----------------------------------------------------------------------
    // Freefall Voice / Natural Language Trading Entry Point
    // -----------------------------------------------------------------------
    async runCommand(raw) {
      const cmd = String(raw || '').trim();
      const low = cmd.toLowerCase().replace(/[.!?]+$/, '').trim();
      if (!low) return null;

      if (/\b(?:start|enable)\s+(?:auto\s*)?trad(?:e|ing)\b/.test(low)) {
        const r = this.startAutoTrader();
        return r.message;
      }
      if (/\b(?:stop|pause|halt)\s+(?:auto\s*)?trad(?:e|ing)\b/.test(low)) {
        const r = low.includes('stop') ? this.emergencyStop() : this.pauseAutoTrader();
        return r.message;
      }
      if (/\breset\s+stop\b/.test(low)) return this.resetStop().message;

      if (/\b(?:trading\s+status|portfolio|balance|positions)\b/.test(low)) {
        const k = this.getKittState();
        const acct = this.broker.account;
        if (acct) {
          return `Alpaca (${this.config.mode}): Equity ${fmtMoney(acct.equity)} · Cash ${fmtMoney(acct.cash)} · Open positions: ${this.broker.positions.length}.`;
        }
        return `KITT-SIM: Equity ${fmtMoney(k.accounts.fake.equity)} · Cash ${fmtMoney(k.accounts.fake.cash)} · Mode: ${this.sim.mode}.`;
      }

      if (/\bbacktest\b/.test(low)) {
        const bt = this.runBacktest(this.autoTrader.strategy);
        if (bt) return `Backtest (${bt.strategy} on ${bt.symbol}): Net ${fmtMoney(bt.net)} (${fmtPct(bt.retPct)}), Max DD ${fmtPct(bt.maxDd)}, Trades ${bt.trades}.`;
      }

      const closeMatch = low.match(/\bclose\s+(all|position\s+([a-z0-9/.-]+)|([a-z0-9/.-]+))\b/);
      if (closeMatch) {
        if (closeMatch[1] === 'all') return (await this.closeAllPositions()).message;
        const sym = (closeMatch[2] || closeMatch[3] || this.symbol).toUpperCase();
        return (await this.closePosition(sym)).message;
      }

      const orderMatch = low.match(/\b(buy|sell)\s+(\$?)(\d+(?:\.\d+)?)\s*(dollars?|usd)?(?:\s+(?:of|in))?\s*([a-z]{1,6}(?:\/usd)?)?\b/);
      if (orderMatch) {
        const side = orderMatch[1];
        const isDollars = !!(orderMatch[2] || orderMatch[4]);
        const amt = Number(orderMatch[3]);
        const sym = (orderMatch[5] || this.symbol).toUpperCase();
        this.symbol = sym;
        const r = await this.submitOrder({
          symbol: sym,
          side,
          qty: isDollars ? 0 : amt,
          notional: isDollars ? amt : 0,
          type: 'market'
        });
        return r.message;
      }

      const symSwitch = low.match(/\b(?:switch|watch|chart|analyze)\s+([a-z]{1,6}(?:\/usd)?)\b/);
      if (symSwitch) {
        this.symbol = symSwitch[1].toUpperCase();
        await this.refreshMarketData();
        const sig = this.evaluateStrategySignal(this.autoTrader.strategy, this._activeBars(), 0);
        return `${this.symbol} @ ${fmtMoney(this._currentPrice(), 3)} · Signal: ${sig.action.toUpperCase()} (${sig.reason}).`;
      }

      return null;
    }

    // -----------------------------------------------------------------------
    // Rendering
    // -----------------------------------------------------------------------
    _renderAll() {
      if (!this.mounted) return;
      this._renderPills();
      this._renderMetrics();
      this._renderSubtab(this.subtab);
      this._publishBridgeState();
    }

    _renderPills() {
      const mPill = this.root.querySelector('#tt-mode-pill');
      const bPill = this.root.querySelector('#tt-broker-pill');
      const aPill = this.root.querySelector('#tt-auto-pill');
      if (mPill) {
        const label = this.config.mode === 'alpaca-live' ? 'Alpaca LIVE' : this.config.mode === 'alpaca-paper' ? 'Alpaca PAPER' : this.config.mode === 'local-backend' ? 'Local KITT' : 'KITT-SIM';
        mPill.textContent = 'Mode: ' + label;
        mPill.className = 'tt-pill ' + (this.config.mode === 'alpaca-live' ? 'danger' : this.config.mode === 'alpaca-paper' ? 'ok' : '');
      }
      if (bPill) {
        bPill.textContent = this.broker.connected ? 'Broker: Connected' : (this._hasAlpacaKeys() ? 'Broker: Ready to connect' : 'Broker: Sim only');
        bPill.className = 'tt-pill ' + (this.broker.connected ? 'ok' : '');
      }
      if (aPill) {
        aPill.textContent = this.sim.mode === 'stopped' ? 'Auto-Trader: STOPPED' : (this.autoTrader.running ? 'Auto-Trader: LIVE' : 'Auto-Trader: Off');
        aPill.className = 'tt-pill ' + (this.sim.mode === 'stopped' ? 'danger' : (this.autoTrader.running ? 'ok' : ''));
      }
    }

    _renderMetrics() {
      const box = this.root.querySelector('#tt-metrics');
      if (!box) return;
      const px = this._currentPrice();
      const useBroker = this.config.mode !== 'sim' && this.broker.connected && this.broker.account;
      const eq = useBroker ? Number(this.broker.account.equity) : this._computeSimEquity(px);
      const cash = useBroker ? Number(this.broker.account.cash) : this.sim.cash;
      const bp = useBroker ? Number(this.broker.account.buying_power) : this.sim.cash;
      const dayPl = useBroker ? (eq - Number(this.broker.account.last_equity || eq)) : (eq - this.sim.initial);
      const posCount = useBroker ? this.broker.positions.length : Object.keys(this.sim.positions).length;
      const src = this.broker.quote ? this.broker.quote.source : 'KITT-SIM Synthetic';

      box.innerHTML = `
        <article class="tt-metric"><span>Equity</span><strong>${fmtMoney(eq, 2)}</strong><small>${useBroker ? 'Alpaca account' : 'Starter ' + fmtMoney(this.sim.initial)}</small></article>
        <article class="tt-metric"><span>Cash / Buying Power</span><strong>${fmtMoney(cash, 2)}</strong><small>BP: ${fmtMoney(bp, 2)}</small></article>
        <article class="tt-metric"><span>P/L</span><strong class="${dayPl >= 0 ? 'tt-up' : 'tt-down'}">${dayPl >= 0 ? '+' : ''}${fmtMoney(dayPl, 2)}</strong><small>${posCount} open position(s)</small></article>
        <article class="tt-metric"><span>${esc(this.symbol)} Price</span><strong>${fmtMoney(px, px >= 10 ? 2 : 4)}</strong><small>${esc(src)}</small></article>
      `;
    }

    _renderSubtab(name) {
      const sec = this.root.querySelector(`.tt-view[data-view="${name}"]`);
      if (!sec) return;
      if (name === 'overview') this._renderOverview(sec);
      else if (name === 'trade') this._renderTrade(sec);
      else if (name === 'auto') this._renderAuto(sec);
      else if (name === 'risk') this._renderRisk(sec);
      else if (name === 'advisor') this._renderAdvisor(sec);
      else if (name === 'tower3d') this._renderTower3d(sec);
    }

    _renderOverview(sec) {
      const posRows = (this.config.mode !== 'sim' && this.broker.connected ? this.broker.positions : Object.entries(this.sim.positions).map(([sym, p]) => {
        const cur = sym === this.symbol ? this._currentPrice() : (p.lastPrice || p.basis);
        return { symbol: sym, side: 'long', qty: p.qty, avg_entry_price: p.basis, current_price: cur, unrealized_pl: (cur - p.basis) * p.qty };
      }));
      sec.innerHTML = `
        <div class="tt-grid-2">
          <div class="tt-panel">
            <div class="tt-panel-head">
              <h2>${esc(this.symbol)} Market Tape (${esc(this.timeframe)})</h2>
              <div class="tt-row">
                <select class="tt-select" id="tt-ov-sym" style="width:auto;">
                  ${SYMBOLS.map(s => `<option value="${esc(s)}" ${s === this.symbol ? 'selected' : ''}>${esc(s)}</option>`).join('')}
                </select>
                <select class="tt-select" id="tt-ov-tf" style="width:auto;">
                  ${['1Min', '5Min', '15Min', '1Hour', '1Day'].map(tf => `<option value="${tf}" ${tf === this.timeframe ? 'selected' : ''}>${tf}</option>`).join('')}
                </select>
                <button type="button" class="tt-btn sm" id="tt-ov-refresh">Refresh</button>
              </div>
            </div>
            <canvas class="tt-chart" id="tt-chart-canvas" width="760" height="280"></canvas>
            <div class="tt-chips">
              ${SYMBOLS.map(s => `<button type="button" class="tt-chip" data-sym="${esc(s)}">${esc(s)}</button>`).join('')}
            </div>
          </div>
          <div class="tt-panel">
            <div class="tt-panel-head">
              <h2>Quick Trade Ticket</h2>
              <span class="tt-pill">${this.config.mode === 'sim' ? 'KITT-SIM' : 'Alpaca'}</span>
            </div>
            <div class="tt-form-grid">
              <div class="tt-field"><label>Symbol</label><input class="tt-input" id="tt-qt-sym" value="${esc(this.symbol)}"></div>
              <div class="tt-field"><label>Type</label><select class="tt-select" id="tt-qt-type"><option value="market">Market</option><option value="limit">Limit</option></select></div>
              <div class="tt-field"><label>Qty (shares/coins)</label><input class="tt-input" id="tt-qt-qty" type="number" step="any" value="1"></div>
              <div class="tt-field"><label>Or Notional ($ USD)</label><input class="tt-input" id="tt-qt-usd" type="number" step="any" placeholder="Optional $"></div>
              <div class="tt-field"><label>Limit Price</label><input class="tt-input" id="tt-qt-limit" type="number" step="any" placeholder="For limit"></div>
            </div>
            <div class="tt-row" style="margin-top:12px;">
              <button type="button" class="tt-btn buy" id="tt-qt-buy">Buy ${esc(this.symbol)}</button>
              <button type="button" class="tt-btn sell" id="tt-qt-sell">Sell ${esc(this.symbol)}</button>
              <button type="button" class="tt-btn" id="tt-qt-keys">Configure API Keys</button>
            </div>
            <div class="tt-status-line" id="tt-qt-status">${this.broker.lastError ? esc(this.broker.lastError) : 'Ready. Connect Alpaca keys in Trade & API Keys for live/paper broker orders.'}</div>
          </div>
        </div>
        <div class="tt-panel">
          <div class="tt-panel-head">
            <h2>Open Positions (${posRows.length})</h2>
            <button type="button" class="tt-btn sm warn" id="tt-close-all" ${posRows.length ? '' : 'disabled'}>Close All</button>
          </div>
          <div class="tt-table-wrap">
            <table class="tt-table">
              <thead><tr><th>Symbol</th><th>Side</th><th>Qty</th><th>Avg Entry</th><th>Current</th><th>Unrealized P/L</th><th></th></tr></thead>
              <tbody>
                ${posRows.length ? posRows.map(p => `
                  <tr>
                    <td><b>${esc(p.symbol)}</b></td>
                    <td>${esc(p.side || 'long')}</td>
                    <td>${Number(p.qty).toFixed(5)}</td>
                    <td>${fmtMoney(p.avg_entry_price, 3)}</td>
                    <td>${fmtMoney(p.current_price, 3)}</td>
                    <td class="${Number(p.unrealized_pl || 0) >= 0 ? 'tt-up' : 'tt-down'}">${fmtMoney(p.unrealized_pl, 2)}</td>
                    <td><button type="button" class="tt-btn sm sell" data-close-sym="${esc(p.symbol)}">Close</button></td>
                  </tr>
                `).join('') : '<tr><td colspan="7" class="tt-muted">No open positions yet.</td></tr>'}
              </tbody>
            </table>
          </div>
        </div>
      `;

      this._drawChart();
      sec.querySelector('#tt-ov-sym').addEventListener('change', e => { this.symbol = e.target.value; this.refreshMarketData(); });
      sec.querySelector('#tt-ov-tf').addEventListener('change', e => { this.timeframe = e.target.value; this.refreshMarketData(); });
      sec.querySelector('#tt-ov-refresh').addEventListener('click', () => this.refreshMarketData());
      for (const chip of sec.querySelectorAll('[data-sym]')) {
        chip.addEventListener('click', () => { this.symbol = chip.dataset.sym; this.refreshMarketData(); });
      }
      const runQuick = async side => {
        const st = sec.querySelector('#tt-qt-status');
        st.textContent = 'Submitting order…';
        const res = await this.submitOrder({
          symbol: sec.querySelector('#tt-qt-sym').value,
          side,
          type: sec.querySelector('#tt-qt-type').value,
          qty: Number(sec.querySelector('#tt-qt-qty').value) || 0,
          notional: Number(sec.querySelector('#tt-qt-usd').value) || 0,
          limitPrice: Number(sec.querySelector('#tt-qt-limit').value) || 0
        });
        const newSt = this.root.querySelector('#tt-qt-status');
        if (newSt) {
          newSt.textContent = res.message;
          newSt.className = 'tt-status-line ' + (res.ok ? 'ok' : 'err');
        }
      };
      sec.querySelector('#tt-qt-buy').addEventListener('click', () => runQuick('buy'));
      sec.querySelector('#tt-qt-sell').addEventListener('click', () => runQuick('sell'));
      sec.querySelector('#tt-qt-keys').addEventListener('click', () => this.switchSubtab('trade'));
      sec.querySelector('#tt-close-all').addEventListener('click', () => this.closeAllPositions());
      for (const btn of sec.querySelectorAll('[data-close-sym]')) {
        btn.addEventListener('click', () => this.closePosition(btn.dataset.closeSym));
      }
    }

    _renderTrade(sec) {
      const orders = (this.config.mode !== 'sim' && this.broker.connected ? this.broker.orders : this.sim.orders);
      sec.innerHTML = `
        <div class="tt-grid-equal">
          <div class="tt-panel">
            <div class="tt-panel-head">
              <h2>API Keys &amp; Broker Connection</h2>
              <span class="tt-pill ${this.broker.connected ? 'ok' : ''}">${this.broker.connected ? 'Connected' : 'Standby'}</span>
            </div>
            <div class="tt-form-grid">
              <div class="tt-field"><label>Trading Mode</label>
                <select class="tt-select" id="tt-cfg-mode">
                  <option value="sim" ${this.config.mode === 'sim' ? 'selected' : ''}>KITT-SIM (Local Simulation)</option>
                  <option value="alpaca-paper" ${this.config.mode === 'alpaca-paper' ? 'selected' : ''}>Alpaca Paper (paper-api.alpaca.markets)</option>
                  <option value="alpaca-live" ${this.config.mode === 'alpaca-live' ? 'selected' : ''}>Alpaca Live (api.alpaca.markets)</option>
                  <option value="local-backend" ${this.config.mode === 'local-backend' ? 'selected' : ''}>Local KITT Python Backend</option>
                </select>
              </div>
              <div class="tt-field"><label>Stock Data Feed</label>
                <select class="tt-select" id="tt-cfg-feed">
                  <option value="iex" ${this.config.dataFeed === 'iex' ? 'selected' : ''}>IEX (Free Alpaca Paper)</option>
                  <option value="sip" ${this.config.dataFeed === 'sip' ? 'selected' : ''}>SIP (Paid Alpaca Data)</option>
                </select>
              </div>
              <div class="tt-field"><label>Alpaca API Key ID</label><input class="tt-input" id="tt-cfg-akey" type="password" value="${esc(this.config.alpacaKey)}" placeholder="PK... or AK..." autocomplete="off"></div>
              <div class="tt-field"><label>Alpaca Secret Key</label><input class="tt-input" id="tt-cfg-asec" type="password" value="${esc(this.config.alpacaSecret)}" placeholder="Secret key" autocomplete="off"></div>
              <div class="tt-field"><label>Gemini API Key (Optional)</label><input class="tt-input" id="tt-cfg-gkey" type="password" value="${esc(this.config.geminiKey)}" placeholder="AIza..." autocomplete="off"></div>
              <div class="tt-field"><label>Local KITT URL (Optional)</label><input class="tt-input" id="tt-cfg-local" value="${esc(this.config.localBackendUrl)}"></div>
            </div>
            <div class="tt-row" style="margin-top:10px;">
              <label class="tt-check"><input type="checkbox" id="tt-cfg-persist" ${this.config.persistKeys ? 'checked' : ''}> Remember keys in this browser</label>
              <label class="tt-check"><input type="checkbox" id="tt-cfg-live" ${this.config.allowLiveOrders ? 'checked' : ''}> Unlock Live Real-Money Orders</label>
            </div>
            <div class="tt-row" style="margin-top:10px;">
              <button type="button" class="tt-btn primary" id="tt-cfg-save">Save &amp; Connect Broker</button>
              <button type="button" class="tt-btn" id="tt-cfg-clear">Clear Keys</button>
            </div>
            <div class="tt-status-line" id="tt-cfg-status">${this.broker.lastError ? esc(this.broker.lastError) : 'Keys stay strictly in your browser and are only sent to Alpaca / Google Gemini APIs.'}</div>
          </div>

          <div class="tt-panel">
            <div class="tt-panel-head"><h2>Full Order Ticket (Market / Limit / Stop / Bracket)</h2></div>
            <div class="tt-form-grid">
              <div class="tt-field"><label>Symbol</label><input class="tt-input" id="tt-ord-sym" value="${esc(this.symbol)}"></div>
              <div class="tt-field"><label>Side</label><select class="tt-select" id="tt-ord-side"><option value="buy">BUY</option><option value="sell">SELL</option></select></div>
              <div class="tt-field"><label>Order Type</label><select class="tt-select" id="tt-ord-type"><option value="market">Market</option><option value="limit">Limit</option><option value="stop">Stop</option><option value="stop_limit">Stop-Limit</option></select></div>
              <div class="tt-field"><label>Time in Force</label><select class="tt-select" id="tt-ord-tif"><option value="day">day</option><option value="gtc">gtc</option><option value="ioc">ioc</option></select></div>
              <div class="tt-field"><label>Quantity</label><input class="tt-input" id="tt-ord-qty" type="number" step="any" value="1"></div>
              <div class="tt-field"><label>Notional ($ USD)</label><input class="tt-input" id="tt-ord-usd" type="number" step="any" placeholder="Market only"></div>
              <div class="tt-field"><label>Limit Price</label><input class="tt-input" id="tt-ord-lim" type="number" step="any"></div>
              <div class="tt-field"><label>Stop Price</label><input class="tt-input" id="tt-ord-stp" type="number" step="any"></div>
              <div class="tt-field"><label>Bracket Take Profit</label><input class="tt-input" id="tt-ord-tp" type="number" step="any" placeholder="Optional"></div>
              <div class="tt-field"><label>Bracket Stop Loss</label><input class="tt-input" id="tt-ord-sl" type="number" step="any" placeholder="Optional"></div>
            </div>
            <div class="tt-row" style="margin-top:12px;">
              <button type="button" class="tt-btn primary" id="tt-ord-submit">Submit Order</button>
            </div>
            <div class="tt-status-line" id="tt-ord-status">Order ready.</div>
          </div>
        </div>

        <div class="tt-panel">
          <div class="tt-panel-head">
            <h2>Order Journal (${orders.length})</h2>
            <button type="button" class="tt-btn sm" id="tt-ord-refresh">Sync Orders</button>
          </div>
          <div class="tt-table-wrap">
            <table class="tt-table">
              <thead><tr><th>Time</th><th>Symbol</th><th>Side</th><th>Qty / $</th><th>Type</th><th>Price</th><th>Status</th><th></th></tr></thead>
              <tbody>
                ${orders.length ? orders.slice(0, 30).map(o => {
                  const id = o.id || o.client;
                  const sym = o.symbol || this.symbol;
                  const ts = o.submitted_at ? new Date(o.submitted_at).toLocaleTimeString() : new Date((o.ts || 0) * 1000).toLocaleTimeString();
                  const qtyStr = o.qty || o.quantity || (o.notional ? '$' + o.notional : '—');
                  const px = o.filled_avg_price || o.limit_price || o.price;
                  const st = o.status || 'unknown';
                  const cancelable = o.id && !['filled', 'canceled', 'expired', 'rejected'].includes(st);
                  return `<tr><td>${esc(ts)}</td><td><b>${esc(sym)}</b></td><td class="${o.side === 'buy' ? 'tt-up' : 'tt-down'}">${esc(String(o.side).toUpperCase())}</td><td>${esc(qtyStr)}</td><td>${esc(o.type || 'market')}</td><td>${px ? fmtMoney(px, 3) : '—'}</td><td>${esc(st)}</td><td>${cancelable ? `<button type="button" class="tt-btn sm warn" data-cancel-id="${esc(id)}">Cancel</button>` : ''}</td></tr>`;
                }).join('') : '<tr><td colspan="8" class="tt-muted">No orders yet.</td></tr>'}
              </tbody>
            </table>
          </div>
        </div>
      `;

      sec.querySelector('#tt-cfg-save').addEventListener('click', async () => {
        this.config.mode = sec.querySelector('#tt-cfg-mode').value;
        this.config.dataFeed = sec.querySelector('#tt-cfg-feed').value;
        this.config.alpacaKey = sec.querySelector('#tt-cfg-akey').value.trim();
        this.config.alpacaSecret = sec.querySelector('#tt-cfg-asec').value.trim();
        this.config.geminiKey = sec.querySelector('#tt-cfg-gkey').value.trim();
        this.config.localBackendUrl = sec.querySelector('#tt-cfg-local').value.trim() || 'http://127.0.0.1:8765';
        this.config.persistKeys = !!sec.querySelector('#tt-cfg-persist').checked;
        this.config.allowLiveOrders = !!sec.querySelector('#tt-cfg-live').checked;
        this._saveConfig();
        const st = sec.querySelector('#tt-cfg-status');
        st.textContent = 'Connecting…';
        const res = await this.connectBroker();
        const el = this.root.querySelector('#tt-cfg-status');
        if (el) { el.textContent = res.message; el.className = 'tt-status-line ' + (res.ok ? 'ok' : 'err'); }
      });
      sec.querySelector('#tt-cfg-clear').addEventListener('click', () => {
        this.config.alpacaKey = '';
        this.config.alpacaSecret = '';
        this.config.geminiKey = '';
        this.config.mode = 'sim';
        this.broker.connected = false;
        this.broker.account = null;
        this._saveConfig();
        this._renderAll();
      });
      sec.querySelector('#tt-ord-submit').addEventListener('click', async () => {
        const res = await this.submitOrder({
          symbol: sec.querySelector('#tt-ord-sym').value,
          side: sec.querySelector('#tt-ord-side').value,
          type: sec.querySelector('#tt-ord-type').value,
          tif: sec.querySelector('#tt-ord-tif').value,
          qty: Number(sec.querySelector('#tt-ord-qty').value) || 0,
          notional: Number(sec.querySelector('#tt-ord-usd').value) || 0,
          limitPrice: Number(sec.querySelector('#tt-ord-lim').value) || 0,
          stopPrice: Number(sec.querySelector('#tt-ord-stp').value) || 0,
          tpPrice: Number(sec.querySelector('#tt-ord-tp').value) || 0,
          slPrice: Number(sec.querySelector('#tt-ord-sl').value) || 0
        });
        const el = this.root.querySelector('#tt-ord-status');
        if (el) { el.textContent = res.message; el.className = 'tt-status-line ' + (res.ok ? 'ok' : 'err'); }
      });
      sec.querySelector('#tt-ord-refresh').addEventListener('click', () => this.connectBroker());
      for (const b of sec.querySelectorAll('[data-cancel-id]')) {
        b.addEventListener('click', () => this.cancelOrder(b.dataset.cancelId));
      }
    }

    _renderAuto(sec) {
      const bt = this.lastBacktest;
      sec.innerHTML = `
        <div class="tt-grid-equal">
          <div class="tt-panel">
            <div class="tt-panel-head">
              <h2>Autonomous Strategy Trader</h2>
              <span class="tt-pill ${this.autoTrader.running ? 'ok' : ''}">${this.autoTrader.running ? 'Running' : 'Standby'}</span>
            </div>
            <div class="tt-form-grid">
              <div class="tt-field"><label>Strategy</label>
                <select class="tt-select" id="tt-auto-strat">
                  <option value="dual_mean" ${this.autoTrader.strategy === 'dual_mean' ? 'selected' : ''}>Dual Mean 6/24 (KITT v1)</option>
                  <option value="ibs" ${this.autoTrader.strategy === 'ibs' ? 'selected' : ''}>IBS Mean Reversion (Gemini Contest)</option>
                  <option value="trend_ma" ${this.autoTrader.strategy === 'trend_ma' ? 'selected' : ''}>3-MA Trend Slices (Grok Contest)</option>
                  <option value="breakout" ${this.autoTrader.strategy === 'breakout' ? 'selected' : ''}>Range Breakout (ChatGPT Contest)</option>
                </select>
              </div>
              <div class="tt-field"><label>Symbol</label><input class="tt-input" id="tt-auto-sym" value="${esc(this.symbol)}"></div>
              <div class="tt-field"><label>Poll Interval (sec)</label><input class="tt-input" id="tt-auto-sec" type="number" min="5" max="300" value="${this.autoTrader.intervalSec}"></div>
              <div class="tt-field"><label>Order Allocation (% Equity)</label><input class="tt-input" id="tt-auto-alloc" type="number" min="1" max="100" value="${this.autoTrader.allocPct}"></div>
            </div>
            <div class="tt-row" style="margin-top:12px;">
              ${this.autoTrader.running
                ? '<button type="button" class="tt-btn warn" id="tt-auto-pause">Pause Auto-Trade</button>'
                : '<button type="button" class="tt-btn buy" id="tt-auto-start">Start Auto-Trade</button>'}
              <button type="button" class="tt-btn sell" id="tt-auto-stop">Emergency Stop</button>
              <button type="button" class="tt-btn" id="tt-auto-tick">Run 1 Signal Check Now</button>
            </div>
            <div class="tt-status-line">${esc(this.autoTrader.lastSignal)}</div>
          </div>

          <div class="tt-panel">
            <div class="tt-panel-head"><h2>Historical Strategy Backtester</h2></div>
            <div class="tt-form-grid">
              <div class="tt-field"><label>Starting Capital ($)</label><input class="tt-input" id="tt-bt-cap" type="number" value="1000"></div>
              <div class="tt-field"><label>Bars Loaded</label><input class="tt-input" value="${this._activeBars().length}" disabled></div>
            </div>
            <div class="tt-row" style="margin-top:12px;">
              <button type="button" class="tt-btn primary" id="tt-bt-run">Run Backtest on ${esc(this.symbol)}</button>
            </div>
            ${bt ? `
              <div class="tt-metrics" style="margin-top:12px;margin-bottom:0;">
                <article class="tt-metric"><span>Final Equity</span><strong>${fmtMoney(bt.finalEq, 2)}</strong><small>Net ${fmtMoney(bt.net, 2)} (${fmtPct(bt.retPct)})</small></article>
                <article class="tt-metric"><span>Max Drawdown</span><strong>${fmtPct(bt.maxDd)}</strong><small>Sharpe ${bt.sharpe.toFixed(2)}</small></article>
                <article class="tt-metric"><span>Trades / Win Rate</span><strong>${bt.trades}</strong><small>Win ${fmtPct(bt.winRate)}</small></article>
              </div>
            ` : '<p class="tt-muted" style="margin-top:12px;">Run a backtest against the active market bars (Alpaca, Coinbase, or KITT-SIM).</p>'}
          </div>
        </div>
      `;

      const syncOpts = () => {
        this.autoTrader.strategy = sec.querySelector('#tt-auto-strat').value;
        this.symbol = sec.querySelector('#tt-auto-sym').value.trim().toUpperCase() || 'SPY';
        this.autoTrader.intervalSec = Math.max(5, Number(sec.querySelector('#tt-auto-sec').value) || 15);
        this.autoTrader.allocPct = Math.max(1, Math.min(100, Number(sec.querySelector('#tt-auto-alloc').value) || 20));
      };
      const startBtn = sec.querySelector('#tt-auto-start');
      if (startBtn) startBtn.addEventListener('click', () => { syncOpts(); this.startAutoTrader(); });
      const pauseBtn = sec.querySelector('#tt-auto-pause');
      if (pauseBtn) pauseBtn.addEventListener('click', () => this.pauseAutoTrader());
      sec.querySelector('#tt-auto-stop').addEventListener('click', () => this.emergencyStop());
      sec.querySelector('#tt-auto-tick').addEventListener('click', () => { syncOpts(); this.autoTrader.running = true; this.runAutoTick().then(() => { this.autoTrader.running = false; this._renderAll(); }); });
      sec.querySelector('#tt-bt-run').addEventListener('click', () => { syncOpts(); this.runBacktest(this.autoTrader.strategy, Number(sec.querySelector('#tt-bt-cap').value) || 1000); });
    }

    _renderRisk(sec) {
      const eq = this.broker.connected && this.broker.account ? Number(this.broker.account.equity) : this._computeSimEquity(this._currentPrice());
      const dd = Math.max(0, 1 - eq / Math.max(1, this.sim.peak));
      const dl = Math.max(0, 1 - eq / Math.max(1, this.sim.opening));
      sec.innerHTML = `
        <div class="tt-grid-equal">
          <div class="tt-panel">
            <div class="tt-panel-head">
              <h2>Deterministic Risk Controls</h2>
              <span class="tt-pill ${this.sim.mode === 'stopped' ? 'danger' : 'ok'}">${esc(this.sim.mode)}</span>
            </div>
            <div class="tt-meter"><div class="tt-meter-head"><span>Drawdown</span><b>${fmtPct(dd)} / ${this.config.maxDrawdownPct}%</b></div><div class="tt-meter-bar"><i style="width:${Math.min(100, (dd * 100 / this.config.maxDrawdownPct) * 100)}%"></i></div></div>
            <div class="tt-meter"><div class="tt-meter-head"><span>Daily Loss</span><b>${fmtPct(dl)} / ${this.config.dailyLossPct}%</b></div><div class="tt-meter-bar"><i style="width:${Math.min(100, (dl * 100 / this.config.dailyLossPct) * 100)}%"></i></div></div>
            <div class="tt-form-grid" style="margin-top:10px;">
              <div class="tt-field"><label>Max Weight %</label><input class="tt-input" id="tt-rk-wt" type="number" value="${this.config.maxWeightPct}"></div>
              <div class="tt-field"><label>Max Drawdown %</label><input class="tt-input" id="tt-rk-dd" type="number" value="${this.config.maxDrawdownPct}"></div>
              <div class="tt-field"><label>Max Spread %</label><input class="tt-input" id="tt-rk-sp" type="number" step="0.1" value="${this.config.maxSpreadPct}"></div>
              <div class="tt-field"><label>Orders / Min</label><input class="tt-input" id="tt-rk-opm" type="number" value="${this.config.ordersPerMin}"></div>
            </div>
            <div class="tt-row" style="margin-top:10px;">
              <label class="tt-check"><input type="checkbox" id="tt-rk-en" ${this.config.riskEnabled ? 'checked' : ''}> Enforce KITT Risk Guard</label>
            </div>
            <div class="tt-row" style="margin-top:10px;">
              <button type="button" class="tt-btn primary" id="tt-rk-save">Save Risk Limits</button>
              ${this.sim.mode === 'stopped' ? '<button type="button" class="tt-btn" id="tt-rk-reset">Reset Stop Latch</button>' : '<button type="button" class="tt-btn sell" id="tt-rk-stop">Emergency Stop</button>'}
            </div>
          </div>

          <div class="tt-panel">
            <div class="tt-panel-head">
              <h2>Financial Audit Log</h2>
              <button type="button" class="tt-btn sm" id="tt-audit-dl">Download JSON</button>
            </div>
            <div class="tt-log">
              ${this.sim.audit.length ? this.sim.audit.slice(0, 35).map(e => `
                <div class="tt-log-row">
                  <span><b>${esc(e.service)}</b> · ${esc(e.kind)} <small class="tt-muted">${esc(JSON.stringify(e.data))}</small></span>
                  <span class="tt-muted">${new Date(e.ts * 1000).toLocaleTimeString()}</span>
                </div>
              `).join('') : '<p class="tt-muted">No audit events recorded in this session yet.</p>'}
            </div>
          </div>
        </div>
      `;

      sec.querySelector('#tt-rk-save').addEventListener('click', () => {
        this.config.maxWeightPct = Math.max(1, Math.min(100, Number(sec.querySelector('#tt-rk-wt').value) || 30));
        this.config.maxDrawdownPct = Math.max(1, Math.min(90, Number(sec.querySelector('#tt-rk-dd').value) || 8));
        this.config.maxSpreadPct = Math.max(0.05, Number(sec.querySelector('#tt-rk-sp').value) || 0.5);
        this.config.ordersPerMin = Math.max(1, Number(sec.querySelector('#tt-rk-opm').value) || 6);
        this.config.riskEnabled = !!sec.querySelector('#tt-rk-en').checked;
        this._saveConfig();
        this._logAudit('Risk', 'limits-updated', { maxWeightPct: this.config.maxWeightPct, riskEnabled: this.config.riskEnabled });
        this._renderAll();
      });
      const resetBtn = sec.querySelector('#tt-rk-reset');
      if (resetBtn) resetBtn.addEventListener('click', () => this.resetStop());
      const stopBtn = sec.querySelector('#tt-rk-stop');
      if (stopBtn) stopBtn.addEventListener('click', () => this.emergencyStop());
      sec.querySelector('#tt-audit-dl').addEventListener('click', () => {
        const blob = new Blob([JSON.stringify({ state: this.getKittState(), audit: this.sim.audit }, null, 2)], { type: 'application/json' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = 'kitt-trading-audit.json';
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 2000);
      });
    }

    _renderAdvisor(sec) {
      const f = this.lastForecast;
      sec.innerHTML = `
        <div class="tt-grid-equal">
          <div class="tt-panel">
            <div class="tt-panel-head"><h2>Gemini AI Market Advisor</h2></div>
            <div class="tt-form-grid">
              <div class="tt-field"><label>Gemini API Key</label><input class="tt-input" id="tt-ai-key" type="password" value="${esc(this.config.geminiKey)}" placeholder="AIza..."></div>
              <div class="tt-field"><label>Model</label>
                <select class="tt-select" id="tt-ai-model">
                  <option value="gemini-2.5-flash" ${this.config.geminiModel === 'gemini-2.5-flash' ? 'selected' : ''}>gemini-2.5-flash</option>
                  <option value="gemini-2.5-pro" ${this.config.geminiModel === 'gemini-2.5-pro' ? 'selected' : ''}>gemini-2.5-pro</option>
                </select>
              </div>
            </div>
            <div class="tt-row" style="margin-top:12px;">
              <button type="button" class="tt-btn primary" id="tt-ai-run">Forecast ${esc(this.symbol)}</button>
            </div>
            <div class="tt-status-line" id="tt-ai-status">${f ? `At ${esc(f.at)} · P(up) ${fmtPct(f.probability_up)} · Suggested: ${esc(String(f.suggested_side).toUpperCase())}` : 'Enter your Gemini API key and run a live bar forecast.'}</div>
            ${f ? `
              <div style="margin-top:10px;font-size:0.84rem;">
                <p><b>Evidence:</b> ${(f.evidence || []).map(esc).join(' · ')}</p>
                <p><b>Invalidation:</b> ${esc(f.invalidation)}</p>
                <p><b>Warning:</b> ${esc(f.warning)}</p>
                ${f.suggested_side === 'buy' || f.suggested_side === 'sell' ? `<button type="button" class="tt-btn ${f.suggested_side === 'buy' ? 'buy' : 'sell'}" id="tt-ai-exec">Execute Suggested ${esc(f.suggested_side.toUpperCase())} ($25)</button>` : ''}
              </div>
            ` : ''}
          </div>

          <div class="tt-panel">
            <div class="tt-panel-head">
              <h2>Market News</h2>
              <button type="button" class="tt-btn sm" id="tt-news-load">Load News</button>
            </div>
            <div class="tt-log">
              ${this.broker.news.length ? this.broker.news.map(n => `
                <a class="tt-log-row" href="${esc(n.url)}" target="_blank" rel="noopener" style="text-decoration:none;color:#e2e8f0;">
                  <span><b>${esc(n.source || 'News')}</b> · ${esc(n.headline)}</span>
                  <span class="tt-muted">${new Date(n.created_at).toLocaleDateString()}</span>
                </a>
              `).join('') : '<p class="tt-muted">Connect Alpaca keys and click Load News to pull live market headlines.</p>'}
            </div>
          </div>
        </div>
      `;

      sec.querySelector('#tt-ai-run').addEventListener('click', async () => {
        this.config.geminiKey = sec.querySelector('#tt-ai-key').value.trim();
        this.config.geminiModel = sec.querySelector('#tt-ai-model').value;
        this._saveConfig();
        const st = sec.querySelector('#tt-ai-status');
        st.textContent = 'Asking Gemini…';
        const res = await this.runGeminiForecast();
        if (!res.ok) {
          const el = this.root.querySelector('#tt-ai-status');
          if (el) { el.textContent = res.message; el.className = 'tt-status-line err'; }
        }
      });
      const execBtn = sec.querySelector('#tt-ai-exec');
      if (execBtn && f) {
        execBtn.addEventListener('click', async () => {
          const r = await this.submitOrder({ symbol: this.symbol, side: f.suggested_side, notional: 25, type: 'market' });
          const el = this.root.querySelector('#tt-ai-status');
          if (el) { el.textContent = r.message; el.className = 'tt-status-line ' + (r.ok ? 'ok' : 'err'); }
        });
      }
      sec.querySelector('#tt-news-load').addEventListener('click', () => this.fetchNews());
    }

    _renderTower3d(sec) {
      if (!sec.querySelector('iframe')) {
        sec.innerHTML = `
          <div class="tt-panel">
            <div class="tt-panel-head">
              <h2>3D KITT Tower &amp; Dubai World (152 Floors + Solace)</h2>
              <a class="tt-btn sm primary" href="kitt-tower/index.html" target="_blank" rel="noopener">Open Fullscreen 3D</a>
            </div>
            <iframe class="tt-3d-frame" src="kitt-tower/index.html" title="KITT 3D Trading Tower" loading="lazy"></iframe>
          </div>
        `;
      }
    }

    _drawChart() {
      const canvas = this.root.querySelector('#tt-chart-canvas');
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      const bars = this._activeBars().slice(-80);
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = '#060b16';
      ctx.fillRect(0, 0, w, h);
      if (!bars.length) return;

      let lo = Infinity, hi = -Infinity;
      for (const b of bars) { lo = Math.min(lo, b.l); hi = Math.max(hi, b.h); }
      const pad = (hi - lo) * 0.08 || 1;
      lo -= pad; hi += pad;
      const toY = v => h - 22 - ((v - lo) / (hi - lo)) * (h - 38);
      const step = (w - 64) / bars.length;

      ctx.strokeStyle = 'rgba(148,163,184,0.12)';
      ctx.lineWidth = 1;
      for (let i = 0; i < 4; i++) {
        const gy = 16 + i * ((h - 38) / 3);
        ctx.beginPath(); ctx.moveTo(8, gy); ctx.lineTo(w - 54, gy); ctx.stroke();
        const priceLbl = hi - (i / 3) * (hi - lo);
        ctx.fillStyle = '#94a3b8';
        ctx.font = '11px monospace';
        ctx.fillText(priceLbl.toFixed(2), w - 50, gy + 4);
      }

      bars.forEach((b, i) => {
        const x = 10 + i * step + step * 0.5;
        const up = b.c >= b.o;
        ctx.strokeStyle = up ? '#22c55e' : '#ef4444';
        ctx.fillStyle = up ? '#22c55e' : '#ef4444';
        ctx.beginPath();
        ctx.moveTo(x, toY(b.h));
        ctx.lineTo(x, toY(b.l));
        ctx.stroke();
        const y1 = toY(Math.max(b.o, b.c));
        const y2 = toY(Math.min(b.o, b.c));
        ctx.fillRect(x - Math.max(1.5, step * 0.3), y1, Math.max(3, step * 0.6), Math.max(2, y2 - y1));
      });
    }
  }

  global.KittTradingTowerUI = KittTradingTowerUI;
})(window);
