/*
 * static/app.js - Simple, Colorful, Full-Stack Smart Home Butler Portal
 * Backed by FastAPI REST API (/api/*) + WebSocket (/ws/homes/{id}).
 */
(function () {
  'use strict';

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const pad2 = (n) => String(n).padStart(2, '0');
  const fmtTime = (d) => `${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`;
  const isNum = (v) => typeof v === 'number' && isFinite(v);
  const fmt = (v, d = 1) => (isNum(v) ? v.toFixed(d) : '--');
  const fmtInt = (v) => (isNum(v) ? String(Math.round(v)) : '--');
  const uid = (p) => (p || 'w') + '_' + Math.random().toString(36).slice(2, 9);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));

  const LED_NAMES = ['OFF', 'WHITE', 'UV', 'CUSTOM', '3S RGB', 'RAINBOW', 'STATUS', 'CANDLE', 'CHASE', 'SUNRISE', 'POMODORO'];
  const LED_KEYS = ['off', 'white', 'uv', 'custom', 'cycle', 'rainbow', 'status', 'candle', 'chase', 'sunrise', 'pomodoro'];
  const LED_LABEL = {
    'OFF': 'Off', 'WHITE': 'White', 'UV': 'UV Purple', 'CUSTOM': 'Custom',
    '3S RGB': '3s Cycle', 'RAINBOW': 'Rainbow', 'STATUS': 'Status',
    'CANDLE': 'Candle', 'CHASE': 'Chase', 'SUNRISE': 'Sunrise', 'POMODORO': 'Pomodoro'
  };
  const CYCLE = ['#EF4444', '#F97316', '#FACC15', '#10B981', '#06B6D4', '#3B82F6', '#EC4899'];
  const RAINBOW = ['#EF4444', '#F97316', '#F59E0B', '#EAB308', '#84CC16', '#10B981', '#14B8A6', '#06B6D4', '#3B82F6', '#A855F7'];
  const TV_CHANNELS = [
    { tag: 'CH01 NEWS',     title: 'WORLD TV · LIVE HOME BRIEFING',    bg: '#07172E', accent: '#38BDF8', badge: 'LIVE NEWS' },
    { tag: 'CH02 CARTOON',  title: 'ROBO & FRIENDS',                   bg: '#0E4A73', accent: '#FB923C', badge: 'KIDS TV' },
    { tag: 'CH03 MUSIC',    title: '2-BUZZER JUKEBOX · ODE TO JOY',    bg: '#24072B', accent: '#E879F9', badge: 'DUET SYNC' },
    { tag: 'CH04 COOKING',  title: 'COOKING CHANNEL · VIETNAMESE PHO', bg: '#2C180A', accent: '#F59E0B', badge: 'CHEF STOVE' },
    { tag: 'CH05 GAME',     title: 'ARCADE PONG · CPU1 vs CPU2',       bg: '#090F1F', accent: '#FACC15', badge: 'ARCADE' },
    { tag: 'CH06 AD',       title: 'SPARK COLA · BUY 1 GET 1 FREE',    bg: '#3B0D0C', accent: '#FDE047', badge: 'PROMO' },
    { tag: 'CH07 SERIES',   title: 'CITY NIGHTS · EPISODE 42',         bg: '#0D1333', accent: '#60A5FA', badge: 'SERIES' },
    { tag: 'CH08 DRAMA',    title: 'K-DRAMA · RAINY FAREWELL',         bg: '#230F29', accent: '#F472B6', badge: 'DRAMA' },
    { tag: 'CH09 CONCERT',  title: 'LIVE CONCERT STAGE · LED SYNC',    bg: '#1D0926', accent: '#22D3EE', badge: 'CONCERT' },
    { tag: 'CH10 DORAEMON', title: 'DORAEMON TV · 4D POCKET FUN',      bg: '#0C4A6E', accent: '#38BDF8', badge: '4D POCKET' },
    { tag: 'CH11 PIKACHU',  title: 'PIKACHU SHOW · PIKA-PIKA!',        bg: '#0B1B40', accent: '#FACC15', badge: 'THUNDER' },
    { tag: 'CH12 SHOPPING', title: 'HOME SHOPPING 24/7 · MEGA SALE',   bg: '#2E0922', accent: '#F472B6', badge: '50% OFF' },
    { tag: 'CH13 WEATHER',  title: 'HO CHI MINH CITY · LIVE WEATHER',  bg: '#0B2545', accent: '#38BDF8', badge: 'WEATHER' }
  ];
  const SERIES_COLORS = ['#3B82F6', '#F43F5E', '#F59E0B', '#10B981', '#8B5CF6'];

  const CATALOG = [
    { type: 'espnow-peers',    name: 'Connected Rooms Overview',   icon: 'wifi',        tone: 'blue',   group: 'rooms',    span: 2, custom: false, desc: 'Live overview of all 4 rooms linked through the Living Room hub.' },
    { type: 'living-keypad',   name: 'Living Room Controls',       icon: 'sliders',     tone: 'blue',   group: 'controls', span: 1, custom: false, desc: 'Auto/Manual, wall buttons, night quiet mode, speaker volume, and Pomodoro timer.' },
    { type: 'led-studio',      name: 'Living Room RGB Lighting',   icon: 'bulb',        tone: 'amber',  group: 'controls', span: 2, custom: false, desc: 'Live 10-LED preview with 11 lighting effects, brightness slider, and color swatches.' },
    { type: 'scenes-security', name: 'Home Scenes & Safety',       icon: 'shield',      tone: 'violet', group: 'controls', span: 1, custom: false, desc: 'One-tap Welcome, Away, Night, and Rainbow presets plus safety summary.' },
    { type: 'custom-control',  name: 'Custom MQTT Switch',         icon: 'power',       tone: 'teal',   group: 'controls', span: 1, custom: 'control', desc: 'Send custom ON/OFF commands to any registered MAC board.' },
    { type: 'living-gauges',   name: 'Living Room Sensors',        icon: 'leaf',        tone: 'mint',   group: 'rooms',    span: 1, custom: false, desc: 'Ambient light, MQ-135 air quality, vibration level, and outdoor weather.' },
    { type: 'kitchen-node',    name: 'Kitchen Safety & Controls',  icon: 'kitchen',     tone: 'coral',  group: 'rooms',    span: 1, custom: false, desc: 'MQ-2 gas alert, DHT20 climate, lux, PIR motion, exhaust fan, and light controls.' },
    { type: 'bedroom-control', name: 'Bedroom Sensors & Lights',   icon: 'bed',         tone: 'violet', group: 'rooms',    span: 1, custom: false, desc: 'DHT11 temp/humidity, LDR light, Home/Away mode, chandelier LED1, and nightlight LED2.' },
    { type: 'bedroom-music',   name: 'Bedroom I2S Music Speaker',  icon: 'speaker',     tone: 'violet', group: 'rooms',    span: 1, custom: false, desc: 'Choose audio or Demo Melody, play/pause, download 44.1 kHz WAV, and stream to I2S speaker.' },
    { type: 'bedroom-alarm',   name: 'Bedroom Alarm & Limits',     icon: 'bell',        tone: 'amber',  group: 'rooms',    span: 1, custom: false, desc: 'Alarm clock HH:MM, auto nightlight hours, and DHT11 temperature/humidity alert limits.' },
    { type: 'door-lock',       name: 'Front Door Smart Lock',      icon: 'door',        tone: 'teal',   group: 'rooms',    span: 1, custom: false, desc: 'Servo 0°/90° lock, PIN/RFID/fingerprint status, fail counter, and emergency escape.' },
    { type: 'tft-log',         name: 'Living Room Display & Smart TV', icon: 'tv',      tone: 'violet', group: 'controls', span: 2, custom: false, desc: 'Remote control for the Living Room display (Pages 1-5 & 13-CH Smart TV) plus event log.' },
    { type: 'bar-chart',       name: 'Multi-Room Bar Chart',       icon: 'barChart',    tone: 'blue',   group: 'charts',   span: 2, custom: false, desc: 'Colorful normalized bar comparison across all live sensors in your home.' },
    { type: 'donut-chart',     name: 'Home Health Donut',          icon: 'pieChart',    tone: 'mint',   group: 'charts',   span: 1, custom: false, desc: 'At-a-glance pie ring of healthy, warning, and alert sensors.' },
    { type: 'heatmap',         name: 'Sensor Activity Heatmap',    icon: 'grid',        tone: 'amber',  group: 'charts',   span: 2, custom: false, desc: 'Color-coded timeline matrix highlighting spikes from sky blue to coral.' },
    { type: 'living-chart',    name: 'Light & Air Trend Line',     icon: 'lineChart',   tone: 'blue',   group: 'charts',   span: 2, custom: false, desc: 'Real-time Light & Air Quality graph with thresholds and CSV export.' },
    { type: 'climate-chart',   name: 'Room Climate Chart',         icon: 'thermometer', tone: 'coral',  group: 'charts',   span: 1, custom: false, desc: 'Bedroom and Kitchen temperature and humidity curves over time.' },
    { type: 'raw-json',        name: 'Live JSON Monitor',          icon: 'terminal',    tone: 'violet', group: 'charts',   span: 1, custom: 'raw', desc: 'Syntax-colored live JSON stream per MAC device with pause and copy.' },
    { type: 'custom-kpi',      name: 'Single Sensor KPI Card',     icon: 'activity',    tone: 'mint',   group: 'charts',   span: 1, custom: 'single', desc: 'Pin any JSON sensor from any MAC with large number, min/max, and sparkline.' },
    { type: 'custom-gauge',    name: 'Custom Radial Meter',        icon: 'gauge',       tone: 'amber',  group: 'charts',   span: 1, custom: 'single', desc: 'Bind any numeric JSON field from any MAC to a colorful arc gauge.' },
    { type: 'custom-line',     name: 'Custom Multi-Line Chart',    icon: 'lineChart',   tone: 'teal',   group: 'charts',   span: 2, custom: 'multi', desc: 'Plot up to 4 custom JSON fields from any connected MAC boards.' }
  ];

  const BED_ALERT_NAMES = ['Normal', 'High Temp!', 'Low Temp!', 'High Hum!', 'Low Hum!'];

  const EMPTY_STATE = {
    light: null, air: null, airLevel: 0, warmup: 0, vibLevel: 0, vibAlarm: 0,
    led: 0, ledMode: 'OFF', ledCount: 0, bright: 0, mode: 'auto', night: 0, vol: 70, out_temp: null, out_rain: 0, pomodoro: 0,
    alarm: 0, muted: 0, page: 0, tv: 0, tvCh: 0, tftSynced: 0,
    n2_on: 0, n2_ldr: null, n2_temp: null, n2_hum: null, n2_dark: 0, n2_alert: 0, n2_ring: 0,
    n2_led1: 0, n2_led1Br: 50, n2_led2: 0, n2_led2Mode: 0, n2_away: 0, n2_vol: 70, n2_alarmEn: 0,
    n3_on: 0, n3_pir: 0, n3_lux: null, n3_temp: null, n3_hum: null, n3_gas: null, n3_gasAlarm: 0, n3_tempAlarm: 0, n3_fan: 0, n3_fanManual: 0, n3_light: 0, n3_lightMode: 'AUTO', n3_gasTest: 0, n3_muted: 0,
    n4_on: 0, n4_open: 0, n4_alert: 0, n4_auth: 'IDLE', n4_fails: 0, n4_emergency: 0, n4_servoAngle: 0
  };

  const app = {
    user: null,
    homes: [],
    home: null,
    view: 'auth',
    filter: 'all',
    conn: 'off',
    brokerUp: false,
    subCount: 0,
    boardOnline: null,
    lastStateAt: 0,
    hasState: false,
    state: Object.assign({}, EMPTY_STATE),
    telemetryByMac: {},
    history: [],
    eventLogs: [],
    ws: null,
    wsHomeId: null,
    jsonPaused: false,
    sliderBusy: false,
    chartInstances: new Map(),
    tftCtx: null,
    pixelEls: [],
    bedTab: 'room',
    bedSettings: {
      node2Url: 'http://phongngu.local',
      alarmEn: false, alarmH: 7, alarmM: 0,
      nightFrom: 22, nightTo: 6,
      tempMax: 36, tempMin: 18, humMax: 70, humMin: 30,
      volume: 70, led1: false, led1Br: 50, led2Mode: 0, away: false
    },
    bedAudio: {
      target: 'browser', file: null, fileName: 'No track selected',
      url: '', el: null, playing: false, streaming: false,
      cur: 0, dur: 0, pcmBuffer: null, abort: false, status: 'Ready'
    }
  };

  async function api(method, path, body) {
    const opts = { method, credentials: 'same-origin', headers: {} };
    if (body !== undefined) {
      opts.headers['Content-Type'] = 'application/json';
      opts.body = JSON.stringify(body);
    }
    const res = await fetch(path, opts);
    let data = {};
    try { data = await res.json(); } catch (e) { data = {}; }
    if (!res.ok) {
      const msg = (data && data.detail) || `Request failed (${res.status})`;
      throw new Error(typeof msg === 'string' ? msg : JSON.stringify(msg));
    }
    return data;
  }

  function toast(msg, type = 'info', ms = 3000) {
    const el = document.createElement('div');
    el.className = 'toast toast-' + type;
    el.textContent = msg;
    const stack = $('#toast-stack');
    stack.appendChild(el);
    while (stack.children.length > 4) stack.firstChild.remove();
    requestAnimationFrame(() => el.classList.add('show'));
    setTimeout(() => { el.classList.remove('show'); setTimeout(() => el.remove(), 300); }, ms);
  }

  function renderLogs() {
    const ul = $('#ws-log-list');
    if (!ul) return;
    ul.innerHTML = app.eventLogs.map((e) =>
      `<li class="log-${esc(e.level)}"><time>${fmtTime(new Date(e.ts))}</time><span>${esc(e.message)}</span></li>`
    ).join('');
  }

  // ============================ VIEWS & AUTH ============================
  function setView(v, urlPath) {
    app.view = v;
    $$('.view-panel').forEach((p) => p.classList.toggle('is-active', p.id === 'view-' + v));
    const logged = !!app.user;
    $('#user-chip').hidden = !logged;
    $('#btn-signout').hidden = !logged;
    if (logged) {
      const initial = (app.user.display_name || app.user.username || 'H').slice(0, 1).toUpperCase();
      $('#user-chip').innerHTML = `<span class="user-avatar">${esc(initial)}</span><span>${esc(app.user.display_name)}</span>`;
    }
    const inWs = v === 'workspace' && !!app.home;
    $('#btn-conn-status').hidden = !inWs;
    $('#top-subtitle').textContent = inWs
      ? `${app.home.name} · Live Home Dashboard`
      : logged ? `Welcome, ${app.user.display_name}` : 'Simple Remote Control for Your Home';
    if (urlPath && location.pathname !== urlPath) {
      try { history.pushState({}, '', urlPath); } catch (e) { /* ignore */ }
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function setAuthTab(tab) {
    $$('.auth-tab').forEach((b) => b.classList.toggle('is-active', b.dataset.authTab === tab));
    $('#form-login').hidden = tab !== 'login';
    $('#form-register').hidden = tab !== 'register';
    $('#login-err').hidden = true;
    $('#reg-err').hidden = true;
  }

  async function handleLogin(e) {
    e.preventDefault();
    const err = $('#login-err');
    err.hidden = true;
    try {
      const data = await api('POST', '/api/auth/login', { username: $('#l-user').value.trim(), password: $('#l-pass').value });
      app.user = data.user;
      toast(`Welcome back, ${app.user.display_name}!`, 'ok');
      await openHomeHub('/homes');
    } catch (ex) { err.textContent = ex.message; err.hidden = false; }
  }

  async function handleRegister(e) {
    e.preventDefault();
    const err = $('#reg-err');
    err.hidden = true;
    const pass = $('#r-pass').value;
    const pass2 = $('#r-pass2').value;
    if (pass !== pass2) {
      err.textContent = 'Passwords do not match. Please re-enter your password.';
      err.hidden = false;
      return;
    }
    try {
      const data = await api('POST', '/api/auth/register', {
        displayName: $('#r-name').value.trim(),
        username: $('#r-user').value.trim(),
        password: pass,
        confirmPassword: pass2
      });
      app.user = data.user;
      toast(`Account "${app.user.username}" created!`, 'ok');
      await openHomeHub('/homes');
    } catch (ex) { err.textContent = ex.message; err.hidden = false; }
  }

  async function signOut() {
    closeWs();
    try { await api('POST', '/api/auth/logout'); } catch (e) { /* ignore */ }
    app.user = null; app.home = null; app.homes = [];
    setView('auth', '/login');
    toast('Signed out safely.', 'info');
  }

  // ============================ HOME HUB ============================
  async function openHomeHub(pushUrl) {
    closeWs();
    app.home = null;
    try {
      const data = await api('GET', '/api/homes');
      app.homes = data.homes || [];
      renderHomeHub();
      setView('homes', pushUrl || '/homes');
    } catch (ex) { toast(ex.message, 'danger'); }
  }

  function renderHomeHub() {
    const grid = $('#homes-grid');
    const tones = ['blue', 'mint', 'violet', 'amber'];
    let html = app.homes.map((h, i) => {
      const tone = tones[i % tones.length];
      const macTags = h.macs.length
        ? h.macs.map((m) => `<span class="mac-tag">${iconHtml('cpu', 'ico-sm')}<span>${esc(m.name)}</span></span>`).join('')
        : '<span class="hint">No devices yet — open to add your boards.</span>';
      return `
        <article class="home-card">
          <div>
            <div class="hc-top">
              ${iconBadge('home', tone, 'ib-lg')}
              <div>
                <h3>${esc(h.name)}</h3>
                <small>${esc(h.location || 'Custom Smart Home')}</small>
              </div>
              <span class="hc-badge">${h.isBlank && !h.widgets.length ? 'Blank' : 'Saved Home'}</span>
            </div>
            <div class="hc-macs" style="margin-top:14px">${macTags}</div>
          </div>
          <div>
            <div class="hc-meta" style="margin-bottom:10px">
              <span>${iconHtml('cpu', 'ico-sm')} ${h.macs.length} Device(s)</span>
              <span>${iconHtml('grid', 'ico-sm')} ${h.widgets.length} Widget(s)</span>
            </div>
            <div class="hc-actions">
              <button class="btn btn-primary" data-open-home="${esc(h.id)}" type="button">Open Home ${iconHtml('arrowRight', 'ico-sm')}</button>
              <button class="btn btn-ghost btn-sm" data-del-home="${esc(h.id)}" type="button" title="Delete home">${iconHtml('trash', 'ico-sm')}</button>
            </div>
          </div>
        </article>`;
    }).join('');

    html += `
      <form id="form-new-home" class="new-home-card" autocomplete="off">
        <h3>${iconBadge('homePlus', 'violet', 'ib-sm')}Create New Home</h3>
        <p class="hint">Start with a clean blank canvas and manually add any MAC boards, sensors, and charts.</p>
        <label class="field"><span>Home Name</span><input id="nh-name" type="text" placeholder="e.g. Garden Villa" maxlength="40" required /></label>
        <label class="field"><span>Short Note (Optional)</span><input id="nh-loc" type="text" placeholder="e.g. Upstairs Rooms" maxlength="50" /></label>
        <button class="btn btn-primary btn-block" type="submit">${iconHtml('plus', 'ico-sm')}Create Blank Home</button>
      </form>`;
    grid.innerHTML = html;

    $$('[data-open-home]', grid).forEach((b) => b.addEventListener('click', () => openWorkspace(b.dataset.openHome)));
    $$('[data-del-home]', grid).forEach((b) => b.addEventListener('click', async () => {
      const id = b.dataset.delHome;
      try {
        await api('DELETE', `/api/homes/${id}`);
        app.homes = app.homes.filter((x) => x.id !== id);
        renderHomeHub();
        toast('Home removed.', 'info');
      } catch (ex) { toast(ex.message, 'danger'); }
    }));

    $('#form-new-home').addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        const data = await api('POST', '/api/homes', { name: $('#nh-name').value.trim(), location: $('#nh-loc').value.trim() });
        toast(`Created "${data.home.name}"!`, 'ok');
        await openWorkspace(data.home.id);
      } catch (ex) { toast(ex.message, 'danger'); }
    });
  }

  // ============================ WORKSPACE & WEBSOCKET ============================
  async function openWorkspace(homeId, pushUrl = true) {
    closeWs();
    try {
      const data = await api('GET', `/api/homes/${homeId}`);
      app.home = data.home;
      app.filter = 'all';
      $$('.ftab').forEach((t) => t.classList.toggle('is-active', t.dataset.filter === 'all'));
      app.history = data.history || [];
      app.eventLogs = data.logs || [];
      applyRuntimeSnapshot(data.runtime, false);
      renderWorkspaceHeader();
      await loadBedroomSettings();
      renderWidgets();
      updateConnUI();
      setView('workspace', pushUrl ? `/homes/${homeId}` : null);
      openWs(homeId);
    } catch (ex) {
      toast(ex.message, 'danger');
      await openHomeHub('/homes');
    }
  }

  function closeWs() {
    app.wsHomeId = null;
    if (app.ws) { try { app.ws.close(); } catch (e) { /* ignore */ } app.ws = null; }
  }

  function openWs(homeId) {
    closeWs();
    app.wsHomeId = homeId;
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${proto}//${location.host}/ws/homes/${homeId}`);
    app.ws = ws;
    ws.onmessage = (ev) => {
      if (ws !== app.ws) return;
      try {
        const msg = JSON.parse(ev.data);
        if (msg.type === 'snapshot') {
          applyRuntimeSnapshot(msg, true);
          updateConnUI();
          refreshWidgetValues();
        } else if (msg.type === 'log' && msg.entry) {
          app.eventLogs.unshift(msg.entry);
          if (app.eventLogs.length > 80) app.eventLogs.pop();
          renderLogs();
        }
      } catch (e) { /* ignore */ }
    };
    ws.onclose = () => {
      if (ws !== app.ws || app.view !== 'workspace' || app.wsHomeId !== homeId) return;
      setTimeout(() => { if (app.wsHomeId === homeId && app.view === 'workspace') openWs(homeId); }, 2500);
    };
  }

  function applyRuntimeSnapshot(rt, recordPoint) {
    if (!rt) return;
    app.conn = rt.connMode || 'off';
    app.brokerUp = !!rt.brokerUp;
    app.subCount = rt.subCount || 0;
    app.boardOnline = rt.boardOnline;
    app.lastStateAt = rt.lastStateAt || 0;
    app.hasState = !!rt.hasState;
    app.state = Object.assign({}, EMPTY_STATE, rt.baseState || {});
    app.telemetryByMac = rt.telemetryByMac || {};
    if (app.hasState && (app.conn === 'sim' || app.state.tftSynced)) {
      vt.page = clamp(Number(app.state.page) || 0, 0, 4);
      vt.tv = !!app.state.tv;
      vt.ch = clamp(Number(app.state.tvCh) || 0, 0, TV_CHANNELS.length - 1);
    } else if (!app.hasState) {
      vt.page = 0;
      vt.tv = false;
      vt.ch = 0;
    }

    document.body.classList.remove('conn-off', 'conn-live', 'conn-sim');
    document.body.classList.add('conn-' + app.conn);

    if (recordPoint && app.home && app.hasState) {
      const flat = {};
      app.home.macs.forEach((m) => {
        const d = app.telemetryByMac[m.id] && app.telemetryByMac[m.id].data;
        if (!d) return;
        m.fields.forEach((f) => {
          if (f.type === 'number' && d[f.key] != null && isNum(Number(d[f.key]))) flat[`${m.id}.${f.key}`] = Number(d[f.key]);
        });
      });
      app.history.push({ t: app.lastStateAt || Date.now(), base: Object.assign({}, app.state), flat });
      if (app.history.length > 300) app.history.shift();
    }
  }

  function renderWorkspaceHeader() {
    const h = app.home;
    $('#ws-title').textContent = h.name;
    $('#ws-subtitle').textContent = `${h.location} · ${h.macs.length} Device(s)`;
    const onlineCnt = h.macs.filter((m) => app.telemetryByMac[m.id] && app.telemetryByMac[m.id].online).length;
    $('#dev-dot').className = 'dot-mini ' + (app.conn === 'off' ? 'off' : '');
    $('#dev-count-text').textContent = app.conn === 'off'
      ? `${h.macs.length} Device(s) Registered`
      : `${onlineCnt}/${h.macs.length} Devices Active`;
  }

  // ============================ WIDGET RENDERING ============================
  function destroyCharts() {
    app.chartInstances.forEach((inst) => { if (inst && typeof inst.destroy === 'function') inst.destroy(); });
    app.chartInstances.clear();
    app.tftCtx = null;
    app.pixelEls = [];
  }

  function renderWidgets() {
    destroyCharts();
    const grid = $('#widget-grid');
    const allWidgets = (app.home && app.home.widgets) || [];
    $('#empty-canvas').hidden = allWidgets.length > 0;
    $('#glance-grid').hidden = allWidgets.length === 0;
    grid.innerHTML = '';

    allWidgets.forEach((w, idx) => {
      const meta = CATALOG.find((c) => c.type === w.type) || { icon: 'cpu', tone: 'blue', group: 'charts', name: w.type };
      const match = app.filter === 'all' || meta.group === app.filter;
      const card = document.createElement('article');
      card.className = `widget-card accent-${meta.tone} span-${w.span || 1} reveal`;
      card.hidden = !match;
      card.style.setProperty('--i', idx);
      card.dataset.uid = w.uid;
      card.dataset.wtype = w.type;
      card.innerHTML = `
        <header class="widget-head">
          <span class="widget-drag-handle" tabindex="0" title="Drag to reorder">⋮⋮</span>
          ${iconBadge(meta.icon, meta.tone, 'ib-sm')}
          <h3 title="${esc(w.title)}">${esc(w.title)}</h3>
          <div class="w-ctrl-btns">
            <button class="w-icon-btn" data-resize="${esc(w.uid)}" type="button" title="Change card width">${w.span || 1}c</button>
            <button class="w-icon-btn del" data-remove-w="${esc(w.uid)}" type="button" title="Remove card">×</button>
          </div>
        </header>
        <div class="widget-body" id="wb-${esc(w.uid)}"></div>
      `;
      grid.appendChild(card);
      mountWidgetBody(w, $(`#wb-${w.uid}`, card));
    });
    refreshWidgetValues();
  }

  function mountWidgetBody(w, body) {
    switch (w.type) {
      case 'living-keypad':
        body.innerHTML = `
          <div class="w-section">
            <div class="w-label">${iconHtml('sliders', 'ico-sm')}Lighting Mode</div>
            <div class="seg" data-seg-mode>
              <button class="ctl" data-cmd="mode" data-val="auto" type="button">AUTO<small>LDR + TV Music Sync</small></button>
              <button class="ctl" data-cmd="mode" data-val="manual" type="button">MANUAL<small>Your choice</small></button>
            </div>
          </div>
          <div class="w-section">
            <div class="w-label">${iconHtml('cpu', 'ico-sm')}Wall Keypad (Virtual)</div>
            <div class="pad">
              <button class="pad-btn" data-vbtn="0" type="button">◀<small>LEFT</small></button>
              <button class="pad-btn pad-ok" data-vbtn="1" type="button">●<small>OK</small></button>
              <button class="pad-btn" data-vbtn="2" type="button">▶<small>RIGHT</small></button>
            </div>
            <p class="hint" data-pad-hint></p>
          </div>
          <div class="w-section">
            <div class="w-label">${iconHtml('sparkles', 'ico-sm')}One-Tap Buttons</div>
            <div class="quick-grid">
              <button class="ctl qbtn q-amber" data-cmd="led" data-val="on" type="button">${iconHtml('bulb', 'ico-sm')}Lights On</button>
              <button class="ctl qbtn" data-cmd="led" data-val="off" type="button">${iconHtml('bulbOff', 'ico-sm')}Lights Off</button>
              <button class="ctl qbtn q-violet" data-cmd="led" data-val="toggle" type="button">${iconHtml('rainbow', 'ico-sm')}Next Mode</button>
              <button class="ctl qbtn q-mint" data-cmd="door" data-val="open" type="button">${iconHtml('door', 'ico-sm')}Welcome 30s</button>
              <button class="ctl qbtn" data-cmd="speaker" data-val="chime" type="button">${iconHtml('bell', 'ico-sm')}Door Chime</button>
              <button class="ctl qbtn" data-cmd="pomodoro" data-val="25" type="button">${iconHtml('activity', 'ico-sm')}Pomodoro 25m</button>
              <button class="ctl qbtn q-coral" data-cmd="night" data-val="toggle" data-night-btn type="button">${iconHtml('moon', 'ico-sm')}Night Quiet</button>
              <button class="ctl qbtn" data-cmd="mute" data-val="1" type="button">${iconHtml('bellOff', 'ico-sm')}Mute Siren</button>
            </div>
            <div class="living-extra-row" style="margin-top:8px">
              <span class="range-row"><span>${iconHtml('speaker', 'ico-sm')} Vol</span><input type="range" data-vol-slider class="ctl" min="0" max="100" step="5" value="70" /><output data-vol-out>70%</output></span>
            </div>
          </div>`;
        break;

      case 'led-studio':
        body.innerHTML = `
          <div class="led-stage"><div class="led-pcb" data-led-strip>${Array.from({ length: 10 }, () => '<span class="px"><i></i></span>').join('')}</div></div>
          <div class="led-meta">
            <span>Mode: <b data-led-mode-name>—</b></span>
            <span>Lit: <b data-led-count>0</b>/10</span>
            <span>Brightness: <b data-led-bright-val>—</b></span>
            <span>Control: <b data-led-op-mode>—</b></span>
          </div>
          <div class="led-modes">
            <button class="ctl lm" data-cmd="led_mode" data-val="off" data-name="OFF" type="button"><i class="sw sw-off"></i>Off</button>
            <button class="ctl lm" data-cmd="led_mode" data-val="white" data-name="WHITE" type="button"><i class="sw sw-white"></i>White</button>
            <button class="ctl lm" data-cmd="led_mode" data-val="uv" data-name="UV" type="button"><i class="sw sw-uv"></i>UV</button>
            <button class="ctl lm" data-cmd="led_mode" data-val="custom" data-name="CUSTOM" type="button"><i class="sw sw-custom"></i>Custom</button>
            <button class="ctl lm" data-cmd="led_mode" data-val="cycle" data-name="3S RGB" type="button"><i class="sw sw-cycle"></i>3s Cycle</button>
            <button class="ctl lm" data-cmd="led_mode" data-val="rainbow" data-name="RAINBOW" type="button"><i class="sw sw-rainbow"></i>Rainbow</button>
            <button class="ctl lm" data-cmd="led_mode" data-val="status" data-name="STATUS" type="button"><i class="sw sw-status"></i>Status</button>
            <button class="ctl lm" data-cmd="led_mode" data-val="candle" data-name="CANDLE" type="button"><i class="sw sw-candle"></i>Candle</button>
            <button class="ctl lm" data-cmd="led_mode" data-val="chase" data-name="CHASE" type="button"><i class="sw sw-chase"></i>Chase</button>
            <button class="ctl lm" data-cmd="led_mode" data-val="sunrise" data-name="SUNRISE" type="button"><i class="sw sw-sunrise"></i>Sunrise</button>
            <button class="ctl lm" data-cmd="led_mode" data-val="pomodoro" data-name="POMODORO" type="button"><i class="sw sw-pomodoro"></i>Pomodoro</button>
          </div>
          <div class="led-controls">
            <label class="field"><span>Brightness</span>
              <span class="range-row"><input type="range" data-bright-slider class="ctl" min="0" max="255" step="5" value="200" /><output data-bright-out>200</output></span>
            </label>
            <div class="field"><span>Custom Tint</span>
              <div class="color-row">
                <input type="color" data-color-picker class="ctl" value="#ffffff" />
                ${['#FEF08A', '#93C5FD', '#FBCFE8', '#6EE7B7', '#C4B5FD'].map((c) => `<button class="swatch ctl" data-swatch="${c}" style="background:${c}" type="button"></button>`).join('')}
              </div>
            </div>
          </div>`;
        app.pixelEls = $$('.px', body);
        break;

      case 'living-gauges':
        body.innerHTML = `
          <div class="gauges">
            <figure class="gauge" data-g-light>${gaugeSvg('Room Light', '%', [30, 60])}</figure>
            <figure class="gauge" data-g-air>${gaugeSvg('Air Quality', '%', [40, 65])}</figure>
          </div>
          <div class="vib-row" data-vib-row data-level="0">
            <div><span class="w-label">${iconHtml('activity', 'ico-sm')}Vibration Sensor</span><b data-vib-text>—</b></div>
            <div class="vib-bars"><i></i><i></i><i></i></div>
          </div>
          <div class="living-extra-row" style="justify-content:space-between">
            <span class="weather-pill" data-weather-pill>${iconHtml('sun', 'ico-sm')}Outside: --°C</span>
            <span class="badge badge-off" data-night-pill>Day Mode</span>
          </div>`;
        break;

      case 'living-chart':
        body.innerHTML = `
          <div class="chart-tools">
            <label class="chk"><input type="checkbox" data-lc-series="light" checked /><i style="--c:#F59E0B"></i>Light %</label>
            <label class="chk"><input type="checkbox" data-lc-series="air" checked /><i style="--c:#3B82F6"></i>Air %</label>
            <select data-lc-win><option value="20">Last 20</option><option value="50" selected>Last 50</option><option value="120">Last 120</option></select>
            <button class="btn btn-ghost btn-xs" data-export-csv type="button">${iconHtml('download', 'ico-sm')}CSV</button>
          </div>
          <div class="chart-box"><canvas></canvas></div>`;
        app.chartInstances.set(w.uid, new window.SmartCharts.LineChart($('canvas', body), {
          yMin: 0, yMax: 100, unit: '%', empty: 'Connect to view live Light & Air curves',
          thresholds: [{ value: 40, label: '40% Warn', color: '#D97706' }, { value: 65, label: '65% Danger', color: '#E11D48' }],
          series: [
            { key: 'light', label: 'Light', color: '#F59E0B', unit: '%' },
            { key: 'air', label: 'Air Quality', color: '#3B82F6', unit: '%', fill: true }
          ]
        }));
        break;

      case 'climate-chart':
        body.innerHTML = `
          <div class="chart-legend">
            <span><i style="--c:#F43F5E"></i>Bedroom °C</span>
            <span><i style="--c:#F59E0B"></i>Kitchen °C</span>
            <span><i style="--c:#3B82F6"></i>Kitchen %</span>
            <span><i style="--c:#06B6D4"></i>Bedroom %</span>
          </div>
          <div class="chart-box"><canvas></canvas></div>`;
        app.chartInstances.set(w.uid, new window.SmartCharts.LineChart($('canvas', body), {
          auto: true, empty: 'Waiting for Bedroom & Kitchen temperature data...',
          series: [
            { key: 'n2t', label: 'Bedroom Temp', color: '#F43F5E', unit: '°C', dec: 1 },
            { key: 'n3t', label: 'Kitchen Temp', color: '#F59E0B', unit: '°C', dec: 1 },
            { key: 'n3h', label: 'Kitchen Hum', color: '#3B82F6', unit: '%', dec: 1, fill: true },
            { key: 'n2h', label: 'Bedroom Hum', color: '#06B6D4', unit: '%', dec: 1 }
          ]
        }));
        break;

      case 'bar-chart':
        body.innerHTML = `
          <div class="chart-legend">
            <span><i style="--c:#3B82F6"></i>Healthy</span>
            <span><i style="--c:#F59E0B"></i>Warning</span>
            <span><i style="--c:#F43F5E"></i>Danger</span>
            <span style="margin-left:auto" class="hint">Auto-scaled across rooms</span>
          </div>
          <div class="chart-box tall"><canvas></canvas></div>`;
        app.chartInstances.set(w.uid, new window.SmartCharts.BarChart($('canvas', body), { normalized: true }));
        break;

      case 'donut-chart':
        body.innerHTML = `<div class="chart-box"><canvas></canvas></div>`;
        app.chartInstances.set(w.uid, new window.SmartCharts.DonutChart($('canvas', body)));
        break;

      case 'heatmap':
        body.innerHTML = `<div class="chart-box tall"><canvas></canvas></div>`;
        app.chartInstances.set(w.uid, new window.SmartCharts.HeatmapChart($('canvas', body)));
        break;

      case 'raw-json': {
        const macOpts = ['<option value="all">All Connected Devices</option>']
          .concat(app.home.macs.map((m) => `<option value="${esc(m.id)}" ${w.config && w.config.macId === m.id ? 'selected' : ''}>${esc(m.name)}</option>`)).join('');
        body.innerHTML = `
          <div class="json-toolbar">
            <select data-json-mac="${esc(w.uid)}">${macOpts}</select>
            <button class="btn btn-ghost btn-xs" data-json-pause type="button">${app.jsonPaused ? iconHtml('play', 'ico-sm') + 'Resume' : iconHtml('pause', 'ico-sm') + 'Pause'}</button>
            <button class="btn btn-ghost btn-xs" data-json-copy="${esc(w.uid)}" type="button">${iconHtml('copy', 'ico-sm')}Copy</button>
          </div>
          <pre class="json-view" data-json-pre="${esc(w.uid)}">{ "status": "Waiting for live packets..." }</pre>`;
        break;
      }

      case 'custom-kpi':
        body.innerHTML = `
          <div class="kpi-top">
            <div><span class="kpi-val" data-kpi-val>--</span><span class="kpi-unit" data-kpi-unit></span></div>
            <span class="badge badge-off" data-kpi-badge>Idle</span>
          </div>
          <div class="kpi-minmax" data-kpi-minmax><span>Min: --</span><span>Max: --</span></div>
          <div class="spark-box"><canvas></canvas></div>`;
        app.chartInstances.set(w.uid, new window.SmartCharts.Sparkline($('canvas', body), '#10B981'));
        break;

      case 'custom-gauge': {
        const field = resolveFieldMeta(w.config.macId, w.config.fieldKey);
        const ticks = [];
        if (field && isNum(field.warn)) ticks.push(field.warn);
        if (field && isNum(field.danger)) ticks.push(field.danger);
        body.innerHTML = `<figure class="gauge single" data-cg>${gaugeSvg(field ? field.label : 'Sensor', field ? field.unit : '', ticks)}</figure>`;
        break;
      }

      case 'custom-line': {
        const bindings = (w.config && Array.isArray(w.config.bindings) ? w.config.bindings : []).filter(Boolean);
        const legend = bindings.map((b, i) => {
          const fm = resolveFieldMeta(b.macId, b.key);
          return `<span><i style="--c:${SERIES_COLORS[i % SERIES_COLORS.length]}"></i>${esc(fm ? fm.label : b.key)}</span>`;
        }).join('');
        body.innerHTML = `<div class="chart-legend">${legend || '<span class="hint">No sensors selected</span>'}</div><div class="chart-box"><canvas></canvas></div>`;
        app.chartInstances.set(w.uid, new window.SmartCharts.LineChart($('canvas', body), {
          auto: true, empty: 'Collecting samples...',
          series: bindings.map((b, i) => {
            const fm = resolveFieldMeta(b.macId, b.key);
            return { key: `${b.macId}.${b.key}`, label: fm ? fm.label : b.key, unit: fm ? fm.unit : '', color: SERIES_COLORS[i % SERIES_COLORS.length], dec: 1, fill: i === 0 };
          })
        }));
        break;
      }

      case 'custom-control': {
        const m = app.home.macs.find((x) => x.id === (w.config && w.config.macId));
        const topic = (w.config && w.config.topic) || (m && m.cmdTopic) || 'nhom01/smarthome/custom/cmd';
        const onP = (w.config && w.config.onPayload) || '1';
        const offP = (w.config && w.config.offPayload) || '0';
        body.innerHTML = `
          <p class="hint">Topic: <code>${esc(topic)}</code></p>
          <div class="btn-row">
            <button class="ctl btn btn-mint" data-custom-pub="${esc(topic)}" data-payload="${esc(onP)}" type="button">${iconHtml('power', 'ico-sm')}Turn ON (${esc(onP)})</button>
            <button class="ctl btn btn-ghost" data-custom-pub="${esc(topic)}" data-payload="${esc(offP)}" type="button">Turn OFF (${esc(offP)})</button>
          </div>`;
        break;
      }

      case 'espnow-peers': {
        const selfRoom = (w.config && w.config.selfRoom) || 'all';
        body.innerHTML = `<div class="peer-relay-grid" data-peer-grid="${esc(selfRoom)}"></div>`;
        break;
      }

      case 'kitchen-node':
        body.innerHTML = `
          <div class="node-head"><h4>${iconHtml('kitchen', 'ico-sm')}Kitchen Safety &amp; Controls</h4><span class="badge badge-off" data-n3-badge>—</span></div>
          <div class="stat-grid">
            <div class="stat st-coral" data-n3-temp-box><span>${iconHtml('thermometer', 'ico-sm')}Temp</span><b data-n3-temp>--</b><em>°C</em></div>
            <div class="stat st-blue"><span>${iconHtml('droplet', 'ico-sm')}Humidity</span><b data-n3-hum>--</b><em>%</em></div>
            <div class="stat st-amber"><span>${iconHtml('sun', 'ico-sm')}Lux</span><b data-n3-lux>--</b><em>lx</em></div>
            <div class="stat st-mint" data-n3-pir-box><span>${iconHtml('walk', 'ico-sm')}Motion</span><b data-n3-pir>--</b></div>
            <div class="stat" data-n3-gas-box style="grid-column:span 2"><span>${iconHtml('flame', 'ico-sm')}MQ-2 Gas Sensor</span><b data-n3-gas>--</b> <em data-n3-gas-state></em></div>
          </div>
          <div class="room-live-pills">
            <span class="badge badge-off" data-n3-fan-pill>Fan: --</span>
            <span class="badge badge-off" data-n3-led-pill>White LED: --</span>
          </div>
          <div class="room-control-row sim-only-ctl">
            <button class="ctl btn btn-ghost btn-xs" data-cmd="kitchen_fan" data-val="1" data-n3-fan-on type="button">Fan ON</button>
            <button class="ctl btn btn-ghost btn-xs" data-cmd="kitchen_fan" data-val="0" type="button">Fan OFF</button>
            <button class="ctl btn btn-ghost btn-xs" data-cmd="kitchen_light" data-val="cycle" data-n3-light-btn type="button">Light: AUTO</button>
            <button class="ctl btn btn-ghost btn-xs" data-cmd="kitchen_gas_test" data-val="toggle" type="button">${iconHtml('siren', 'ico-sm')}Gas Test</button>
            <button class="ctl btn btn-ghost btn-xs" data-cmd="kitchen_mute" data-val="1" type="button">${iconHtml('bellOff', 'ico-sm')}Mute</button>
          </div>
          <div class="live-only-ctl">
            <div class="room-control-row">
              <button class="ctl btn btn-ghost btn-xs" data-cmd="gas" data-val="1" type="button">${iconHtml('siren', 'ico-sm')}Trigger Gas Alert</button>
              <button class="ctl btn btn-ghost btn-xs" data-cmd="gas" data-val="0" type="button">Clear Alert</button>
              <button class="ctl btn btn-ghost btn-xs" data-cmd="mute" data-val="1" type="button">${iconHtml('bellOff', 'ico-sm')}Mute Siren</button>
            </div>
            <p class="room-live-note">Synced live with the Living Room hub · Local fan &amp; light rules run on the Kitchen board.</p>
          </div>`;
        break;

      case 'bedroom-control': {
        const bs = app.bedSettings;
        body.innerHTML = `
          <div class="node-head"><h4>${iconHtml('bed', 'ico-sm')}Bedroom Comfort &amp; Lights</h4><span class="badge badge-off" data-n2-badge>—</span></div>
          <div class="stat-grid">
            <div class="stat st-coral"><span>${iconHtml('thermometer', 'ico-sm')}Temp (DHT11)</span><b data-n2-temp>--</b><em>°C</em></div>
            <div class="stat st-blue"><span>${iconHtml('droplet', 'ico-sm')}Humidity</span><b data-n2-hum>--</b><em>%</em></div>
            <div class="stat st-amber"><span>${iconHtml('sun', 'ico-sm')}Light (LDR)</span><b data-n2-ldr>--</b> <em data-n2-dark></em></div>
            <div class="stat st-mint" data-n2-alert-box><span>${iconHtml('shield', 'ico-sm')}Comfort</span><b data-n2-alert>--</b></div>
          </div>
          <div class="room-live-pills">
            <span class="badge badge-off" data-n2-ring-pill>Alarm: --</span>
            <span class="badge badge-off" data-n2-dark-pill>Light: --</span>
            <span class="badge badge-off" data-n2-away-pill>${bs.away ? 'Away Mode' : 'At Home'}</span>
          </div>
          <div class="room-control-row">
            <button class="btn btn-ghost btn-xs" data-bed-cmd="home" data-bed-val="1" data-bed-home-btn type="button">${iconHtml('home', 'ico-sm')}At Home</button>
            <button class="btn btn-ghost btn-xs" data-bed-cmd="away" data-bed-val="1" data-bed-away-btn type="button">${iconHtml('shield', 'ico-sm')}Away</button>
            <button class="btn btn-ghost btn-xs" data-bed-cmd="l1" data-bed-val="${bs.led1 ? '0' : '1'}" data-n2-led1-btn type="button">${iconHtml('bulb', 'ico-sm')}Chandelier: ${bs.led1 ? 'ON' : 'OFF'}</button>
            <button class="btn btn-ghost btn-xs" data-bed-cmd="stop" data-bed-val="1" type="button">${iconHtml('bellOff', 'ico-sm')}Stop Alarm</button>
          </div>
          <div class="living-extra-row" style="flex-direction:column;align-items:stretch;gap:7px;margin-top:8px">
            <span class="range-row"><span>Chandelier</span><input type="range" data-n2-br-slider min="0" max="100" step="5" value="${bs.led1Br}" /><output data-n2-br-out>${bs.led1Br}%</output></span>
            <div style="display:flex;align-items:center;justify-content:space-between;gap:6px">
              <span style="font-size:11.5px;font-weight:700;color:var(--muted)">Nightlight</span>
              <div class="bed-seg3" data-n2-l2-seg>
                <button data-bed-cmd="l2" data-bed-val="0" class="${bs.led2Mode === 0 ? 'is-active' : ''}" type="button">Auto</button>
                <button data-bed-cmd="l2" data-bed-val="1" class="${bs.led2Mode === 1 ? 'is-active' : ''}" type="button">On</button>
                <button data-bed-cmd="l2" data-bed-val="2" class="${bs.led2Mode === 2 ? 'is-active' : ''}" type="button">Off</button>
              </div>
            </div>
          </div>`;
        break;
      }

      case 'bedroom-music': {
        const bs = app.bedSettings;
        const ba = app.bedAudio;
        body.innerHTML = `
          <div class="bed-music-box">
            <div class="bed-music-top">
              <div class="bed-vinyl ${ba.playing || ba.streaming ? 'is-playing' : ''}" data-bed-vinyl></div>
              <div class="bed-track-meta">
                <b data-bed-track-name>${esc(ba.fileName)}</b>
                <small data-bed-audio-status>${esc(ba.status)}</small>
              </div>
            </div>
            <div class="bed-progress-wrap">
              <span data-bed-cur>${fmtSec(ba.cur)}</span>
              <div class="bed-progress" data-bed-seek><i data-bed-prog-bar style="width:${ba.dur > 0 ? Math.round(ba.cur / ba.dur * 100) : 0}%"></i></div>
              <span data-bed-dur>${fmtSec(ba.dur)}</span>
            </div>
            <div class="room-control-row">
              <label class="btn btn-primary btn-xs bed-file-label">${iconHtml('plus', 'ico-sm')}Choose Audio<input type="file" accept="audio/*" data-bed-file /></label>
              <button class="btn btn-ghost btn-xs" data-bed-demo type="button">${iconHtml('sparkles', 'ico-sm')}Demo Melody</button>
              <button class="btn btn-mint btn-xs" data-bed-play type="button">${iconHtml(ba.playing || ba.streaming ? 'pause' : 'play', 'ico-sm')}${ba.playing || ba.streaming ? 'Pause' : 'Play'}</button>
              <button class="btn btn-ghost btn-xs" data-bed-stop type="button">Stop</button>
              <button class="btn btn-ghost btn-xs" data-bed-download type="button">${iconHtml('download', 'ico-sm')}WAV</button>
            </div>
            <div class="living-extra-row">
              <span class="range-row"><span>${iconHtml('speaker', 'ico-sm')} Vol</span><input type="range" data-n2-vol-slider min="0" max="100" step="5" value="${bs.volume}" /><output data-n2-vol-out>${bs.volume}%</output></span>
            </div>
            <div class="bed-target-row">
              <select data-bed-target aria-label="Audio output target">
                <option value="browser" ${ba.target === 'browser' ? 'selected' : ''}>Browser Preview</option>
                <option value="lan" ${ba.target === 'lan' ? 'selected' : ''}>Bedroom Speaker (LAN)</option>
              </select>
              <input type="text" data-bed-url value="${esc(bs.node2Url)}" placeholder="http://phongngu.local" ${ba.target === 'lan' ? '' : 'hidden'} />
              <a class="btn btn-ghost btn-xs" href="${esc(bs.node2Url)}" target="_blank" rel="noopener" data-bed-open-local title="Open local Bedroom speaker web on home Wi-Fi">Open Local</a>
            </div>
          </div>`;
        break;
      }

      case 'bedroom-alarm': {
        const bs = app.bedSettings;
        const ba = app.bedAudio;
        const ah = `${pad2(bs.alarmH)}:${pad2(bs.alarmM)}`;
        body.innerHTML = `
          <div class="bed-alarm-panel">
            <div class="bed-form-grid">
              <div class="bed-alarm-row">
                <label class="chk"><input type="checkbox" data-bs-ae ${bs.alarmEn ? 'checked' : ''} /> Alarm Clock</label>
                <input type="time" data-bs-time value="${ah}" style="padding:4px 8px;border:1px solid var(--border);border-radius:8px;background:#fff" />
              </div>
              <label class="field"><span>Nightlight From</span><input type="number" min="0" max="23" data-bs-nf value="${bs.nightFrom}" /></label>
              <label class="field"><span>Nightlight To</span><input type="number" min="0" max="23" data-bs-nt value="${bs.nightTo}" /></label>
              <label class="field"><span>Temp Min (°C)</span><input type="number" step="0.5" data-bs-tn value="${bs.tempMin}" /></label>
              <label class="field"><span>Temp Max (°C)</span><input type="number" step="0.5" data-bs-tx value="${bs.tempMax}" /></label>
              <label class="field"><span>Humidity Min (%)</span><input type="number" step="1" data-bs-hn value="${bs.humMin}" /></label>
              <label class="field"><span>Humidity Max (%)</span><input type="number" step="1" data-bs-hx value="${bs.humMax}" /></label>
            </div>
            <div class="room-control-row" style="justify-content:space-between;margin-top:8px">
              <div style="display:flex;gap:5px;flex-wrap:wrap">
                <button class="ctl btn btn-ghost btn-xs" data-cmd="bed_alarm" data-val="ring" type="button">${iconHtml('bell', 'ico-sm')}Test Alarm</button>
                <button class="btn btn-ghost btn-xs" data-bed-cmd="stop" data-bed-val="1" type="button">${iconHtml('bellOff', 'ico-sm')}Stop</button>
              </div>
              <button class="btn btn-primary btn-xs" data-bs-save type="button">${iconHtml('check', 'ico-sm')}Save</button>
            </div>
            <label class="chk" style="margin-top:6px;font-size:11.5px"><input type="checkbox" data-bs-push ${ba.target === 'lan' ? 'checked' : ''} /> Sync to Bedroom Speaker (LAN)</label>
            <div class="bed-status-note" data-bs-status></div>
          </div>`;
        break;
      }

      case 'door-lock':
        body.innerHTML = `
          <div class="node-head"><h4>${iconHtml('door', 'ico-sm')}Front Door Smart Lock</h4><span class="badge badge-off" data-n4-badge>—</span></div>
          <div class="door-lock-stage" data-door-stage>
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px">
              <strong data-n4-status-txt style="font-size:17px;color:var(--text-strong)">LOCKED</strong>
              <span class="badge badge-off" data-n4-auth-badge>IDLE</span>
            </div>
            <div class="servo-bar-wrap">
              <small style="font-weight:700;min-width:68px" data-n4-servo-lbl>Servo 0°</small>
              <div class="servo-bar"><i data-n4-servo-bar></i></div>
            </div>
            <div style="display:flex;justify-content:space-between;font-size:12px;color:var(--muted)">
              <span>Failed Tries: <b data-n4-fails>0</b></span>
              <span data-n4-emerg-lbl>Normal Security</span>
            </div>
          </div>
          <div class="room-control-row sim-only-ctl" style="margin-top:10px">
            <button class="ctl btn btn-mint btn-xs" data-cmd="door_unlock" data-val="pin" type="button">${iconHtml('key', 'ico-sm')}Unlock PIN</button>
            <button class="ctl btn btn-mint btn-xs" data-cmd="door_unlock" data-val="rfid" type="button">Unlock RFID</button>
            <button class="ctl btn btn-mint btn-xs" data-cmd="door_unlock" data-val="finger" type="button">Finger #1</button>
            <button class="ctl btn btn-ghost btn-xs" data-cmd="door_deny" data-val="pin" type="button">${iconHtml('siren', 'ico-sm')}Wrong Key</button>
            <button class="ctl btn btn-ghost btn-xs" data-cmd="door_lock" data-val="1" type="button">${iconHtml('lock', 'ico-sm')}Lock</button>
          </div>
          <div class="live-only-ctl">
            <div class="room-control-row" style="margin-top:10px">
              <button class="ctl btn btn-mint btn-xs" data-cmd="door" data-val="open" type="button">${iconHtml('bell', 'ico-sm')}Welcome Chime</button>
              <button class="ctl btn btn-ghost btn-xs" data-cmd="mute" data-val="1" type="button">${iconHtml('bellOff', 'ico-sm')}Mute Siren</button>
            </div>
            <p class="room-live-note">PIN, RFID &amp; Fingerprint keypad on the door · Auto-opens to 90° during kitchen emergencies.</p>
          </div>`;
        break;

      case 'bedroom-door':
        body.innerHTML = `
          <div class="sub">
            <div class="node-head"><h4>${iconHtml('bed', 'ico-sm')}Bedroom</h4><span class="badge badge-off" data-n2-badge>—</span></div>
            <div class="stat-grid three">
              <div class="stat st-coral"><span>Temp</span><b data-n2-temp>--</b><em>°C</em></div>
              <div class="stat st-blue"><span>Hum</span><b data-n2-hum>--</b><em>%</em></div>
              <div class="stat st-amber"><span>Light</span><b data-n2-ldr>--</b></div>
            </div>
          </div>
          <div class="sub">
            <div class="node-head"><h4>${iconHtml('door', 'ico-sm')}Front Door Lock</h4><span class="badge badge-off" data-n4-badge>—</span></div>
            <p class="hint" data-n4-status-txt style="margin:6px 0">LOCKED · Fails: 0</p>
            <button class="ctl btn btn-mint btn-sm" data-cmd="door_unlock" data-val="pin" type="button">${iconHtml('key', 'ico-sm')}Unlock Door &amp; Welcome Light</button>
          </div>`;
        break;

      case 'scenes-security':
        body.innerHTML = `
          <div class="scenes-grid">
            <button class="ctl scene-btn" data-scene="welcome" type="button">${iconBadge('sun', 'amber', 'ib-sm')}<div><b>Welcome</b><small>Bright white + chime</small></div></button>
            <button class="ctl scene-btn" data-scene="away" type="button">${iconBadge('shield', 'mint', 'ib-sm')}<div><b>Away Guard</b><small>Auto light + alerts</small></div></button>
            <button class="ctl scene-btn" data-scene="night" type="button">${iconBadge('moon', 'violet', 'ib-sm')}<div><b>Night Rest</b><small>Soft dim UV glow</small></div></button>
            <button class="ctl scene-btn" data-scene="party" type="button">${iconBadge('rainbow', 'coral', 'ib-sm')}<div><b>Rainbow</b><small>10-Color bright LEDs</small></div></button>
          </div>
          <div class="shield-list" data-shield-list></div>`;
        break;

      case 'tft-log': {
        const chOpts = TV_CHANNELS.map((c, i) => `<option value="${i}">${esc(c.tag)} — ${esc(c.badge)}</option>`).join('');
        body.innerHTML = `
          <div class="tft-log">
            <div class="tft-wrap">
              <div class="tft-bezel"><canvas data-tft-canvas width="320" height="240"></canvas></div>
              <div class="tft-remote">
                <div class="tft-status-line">
                  <span>Living Room Display Remote</span>
                  <code data-tft-state-lbl>P1 · Home</code>
                </div>
                <div class="tft-fw-warn" data-tft-fw-warn hidden></div>
                <div class="tft-page-row">
                  <button class="ctl btn btn-ghost btn-xs tft-page-btn" data-cmd="tft_page" data-val="0" data-tft-page="0" type="button">P1 Home</button>
                  <button class="ctl btn btn-ghost btn-xs tft-page-btn" data-cmd="tft_page" data-val="1" data-tft-page="1" type="button">P2 Sensors</button>
                  <button class="ctl btn btn-ghost btn-xs tft-page-btn" data-cmd="tft_page" data-val="2" data-tft-page="2" type="button">P3 LEDs</button>
                  <button class="ctl btn btn-ghost btn-xs tft-page-btn" data-cmd="tft_page" data-val="3" data-tft-page="3" type="button">P4 Kitchen</button>
                  <button class="ctl btn btn-ghost btn-xs tft-page-btn" data-cmd="tft_page" data-val="4" data-tft-page="4" type="button">P5 Bed/Door</button>
                </div>
                <div class="tft-tv-row">
                  <button class="ctl btn btn-ghost btn-xs tft-tv-toggle" data-cmd="tv" data-val="toggle" data-tv-toggle-btn type="button">${iconHtml('tv', 'ico-sm')}TV ON/OFF</button>
                  <button class="ctl btn btn-ghost btn-xs" data-cmd="tv_ch" data-val="prev" type="button">◀ Prev</button>
                  <select class="ctl tft-ch-select" data-tv-ch-select aria-label="Smart TV Channel">${chOpts}</select>
                  <button class="ctl btn btn-ghost btn-xs" data-cmd="tv_ch" data-val="next" type="button">Next ▶</button>
                  <button class="ctl btn btn-ghost btn-xs" data-cmd="tv_ch" data-val="random" type="button">${iconHtml('sparkles', 'ico-sm')}Rand</button>
                </div>
              </div>
            </div>
            <div class="log-wrap">
              <div class="log-head"><span class="w-label">${iconHtml('terminal', 'ico-sm')}Recent Events</span><button class="btn btn-ghost btn-xs" data-clear-log type="button">Clear</button></div>
              <ul id="ws-log-list" class="log"></ul>
            </div>
          </div>`;
        app.tftCtx = $('[data-tft-canvas]', body).getContext('2d');
        renderLogs();
        break;
      }
    }
  }

  function gaugeSvg(name, unit, ticks) {
    const pt = (deg, r) => [60 + r * Math.cos(deg * Math.PI / 180), 60 + r * Math.sin(deg * Math.PI / 180)];
    const p0 = pt(150, 48), p1 = pt(390, 48);
    const d = `M ${p0[0].toFixed(2)} ${p0[1].toFixed(2)} A 48 48 0 1 1 ${p1[0].toFixed(2)} ${p1[1].toFixed(2)}`;
    const tk = (ticks || []).map((t) => {
      const ang = 150 + 240 * clamp(t, 0, 100) / 100;
      const a = pt(ang, 42), b = pt(ang, 54), l = pt(ang, 63);
      return `<line class="g-tick" x1="${a[0].toFixed(1)}" y1="${a[1].toFixed(1)}" x2="${b[0].toFixed(1)}" y2="${b[1].toFixed(1)}"/><text class="g-tick-label" x="${l[0].toFixed(1)}" y="${(l[1] + 2.5).toFixed(1)}" text-anchor="middle">${t}</text>`;
    }).join('');
    return `<svg viewBox="0 0 120 104" aria-hidden="true"><path class="g-track" d="${d}"/><path class="g-fill" pathLength="100" d="${d}"/>${tk}</svg>` +
      `<figcaption><span class="g-num"><b class="g-val">--</b><span class="g-unit">${esc(unit)}</span></span><small class="g-state">Waiting</small><span class="g-name">${esc(name)}</span></figcaption>`;
  }

  function resolveFieldMeta(macId, key) {
    const m = app.home && app.home.macs.find((x) => x.id === macId);
    return m ? (m.fields.find((f) => f.key === key) || null) : null;
  }

  function allNumericMetrics() {
    if (!app.home) return [];
    const out = [];
    app.home.macs.forEach((m) => {
      const tel = app.telemetryByMac[m.id] && app.telemetryByMac[m.id].data;
      m.fields.forEach((f) => {
        if (f.type === 'number') {
          const val = tel && tel[f.key] != null && isNum(Number(tel[f.key])) ? Number(tel[f.key]) : null;
          out.push({ mac: m, field: f, value: val });
        }
      });
    });
    return out;
  }

  function refreshGlanceCards() {
    const s = app.state, has = app.hasState;
    $('#gl-light').textContent = has && isNum(s.light) ? `${fmtInt(s.light)}%` : '--';
    $('#gl-light-sub').textContent = !has ? 'Tap Connect to start' : `${s.light < 30 ? 'Dark' : s.light < 60 ? 'Moderate' : 'Bright'} · ${s.led ? s.ledCount + ' LEDs On' : 'LEDs Off'}`;

    $('#gl-air').textContent = has && isNum(s.air) ? `${fmtInt(s.air)}%` : '--';
    $('#gl-air-sub').textContent = !has ? 'MQ-135 Air Sensor' : s.warmup ? 'Warming up...' : ['Fresh & Clean', 'Warning (>40%)', 'Danger (>65%)'][s.airLevel];
    const airCard = $('#gl-air-card');
    airCard.className = 'glance-card ' + (has && s.airLevel === 2 ? 'g-alert' : has && s.airLevel === 1 ? 'g-amber' : 'g-mint');

    const bT = has && s.n2_on && isNum(s.n2_temp) ? `${s.n2_temp.toFixed(1)}°C` : '--';
    const kT = has && s.n3_on && isNum(s.n3_temp) ? `${s.n3_temp.toFixed(1)}°C` : '--';
    $('#gl-climate').textContent = bT !== '--' ? bT : kT;
    $('#gl-climate-sub').textContent = !has ? 'Bedroom & Kitchen' : `Bedroom ${bT} · Kitchen ${kT}`;

    const secCard = $('#gl-sec-card');
    if (!has) {
      $('#gl-sec').textContent = 'Standby';
      $('#gl-sec-sub').textContent = 'Not connected';
      secCard.className = 'glance-card g-violet';
    } else if (s.alarm || s.n3_gasAlarm || s.n3_tempAlarm || s.n4_alert) {
      $('#gl-sec').textContent = s.n4_emergency ? 'Escape 90°!' : 'Alert Active!';
      $('#gl-sec-sub').textContent = alarmCause(s);
      secCard.className = 'glance-card g-alert';
    } else if (s.n4_on && s.n4_open) {
      $('#gl-sec').textContent = 'Door Open';
      $('#gl-sec-sub').textContent = `Auth: ${s.n4_auth || 'PIN'} (Servo ${s.n4_servoAngle || 90}°)`;
      secCard.className = 'glance-card g-amber';
    } else {
      $('#gl-sec').textContent = 'All Safe';
      $('#gl-sec-sub').textContent = s.n4_on ? `Locked (0°) · Fails: ${s.n4_fails || 0}` : 'Home Secure';
      secCard.className = 'glance-card g-violet';
    }
  }

  function refreshWidgetValues() {
    if (!app.home || app.view !== 'workspace') return;
    const s = app.state, has = app.hasState;

    renderWorkspaceHeader();
    refreshGlanceCards();

    $('#banner-offline').hidden = app.conn !== 'off';
    $('#offline-text').textContent = app.lastStateAt
      ? `Controls are paused. Last saved reading: ${fmtTime(new Date(app.lastStateAt))}.`
      : 'Click Connect to control your live board or try Demo Simulation.';
    const showAlarm = app.conn !== 'off' && has && !!s.alarm;
    $('#banner-alarm').hidden = !showAlarm;
    if (showAlarm) {
      $('#alarm-cause').textContent = alarmCause(s) + (s.muted ? ' (Siren Muted).' : ' (Siren Active).');
      $('#btn-alarm-mute').hidden = !!s.muted;
    }
    $('#banner-gas').hidden = !(app.conn !== 'off' && has && s.n3_on && s.n3_gasAlarm && !s.alarm);
    $('#sim-bar').hidden = app.conn !== 'sim';

    const tvSync = isTvMusicSync(s);
    $$('[data-seg-mode] button').forEach((b) => b.classList.toggle('is-active', has && b.dataset.val === s.mode));
    $$('[data-led-mode-name]').forEach((el) => { el.textContent = !has ? '—' : s.alarm ? 'Alarm Flash' : tvSync ? 'TV Music Sync' : (s.led ? LED_LABEL[s.ledMode] : 'Off'); });
    $$('[data-led-count]').forEach((el) => { el.textContent = has ? (s.alarm ? 10 : s.ledCount) : 0; });
    $$('[data-led-bright-val]').forEach((el) => { el.textContent = has ? `${s.bright}/255` : '—'; });
    $$('[data-led-op-mode]').forEach((el) => { el.textContent = !has ? '—' : tvSync ? 'AUTO · MUSIC SYNC' : s.mode.toUpperCase(); });
    $$('.lm').forEach((b) => b.classList.toggle('is-active', has && s.mode === 'manual' && b.dataset.name === s.ledMode));
    if (has && !app.sliderBusy && s.bright > 0) {
      $$('[data-bright-slider]').forEach((inp) => { inp.value = s.bright; });
      $$('[data-bright-out]').forEach((o) => { o.textContent = s.bright; });
    }

    $$('[data-g-light]').forEach((g) => applyGauge(g, has ? s.light : null, 100, !has ? 'Waiting' : s.light < 30 ? 'Dark' : s.light < 60 ? 'Moderate' : 'Bright', !has ? 'wait' : s.light < 30 ? 'dim' : 'light'));
    $$('[data-g-air]').forEach((g) => applyGauge(g, has ? s.air : null, 100, !has ? 'Waiting' : s.warmup ? 'Warming Up' : ['Fresh', 'Warning', 'Danger'][s.airLevel], !has || s.warmup ? 'wait' : ['ok', 'warn', 'danger'][s.airLevel]));
    $$('[data-vib-row]').forEach((r) => { r.dataset.level = has ? s.vibLevel : 0; });
    $$('[data-vib-text]').forEach((t) => { t.textContent = !has ? '—' : ['Calm & Quiet', 'Light Vibration', 'Strong Vibration!'][s.vibLevel]; });

    const on3 = has && !!s.n3_on, on2 = has && !!s.n2_on, on4 = has && !!s.n4_on;
    $$('[data-n3-badge]').forEach((b) => setBadge(b, !has ? '—' : on3 ? (s.n3_gasAlarm || s.n3_tempAlarm ? 'ALARM!' : 'Online') : 'Offline', !has || !on3 ? 'off' : (s.n3_gasAlarm || s.n3_tempAlarm ? 'danger' : 'ok')));
    $$('[data-n3-temp]').forEach((el) => { el.textContent = on3 ? fmt(s.n3_temp) : '--'; });
    $$('[data-n3-temp-box]').forEach((el) => el.classList.toggle('alert', on3 && !!s.n3_tempAlarm));
    $$('[data-n3-hum]').forEach((el) => { el.textContent = on3 ? fmt(s.n3_hum) : '--'; });
    $$('[data-n3-lux]').forEach((el) => { el.textContent = on3 ? fmt(s.n3_lux, 0) : '--'; });
    $$('[data-n3-pir]').forEach((el) => { el.textContent = on3 ? (s.n3_pir ? 'Detected' : 'Clear') : '--'; });
    $$('[data-n3-pir-box]').forEach((el) => el.classList.toggle('active', on3 && !!s.n3_pir));
    $$('[data-n3-gas]').forEach((el) => { el.textContent = on3 ? fmtInt(s.n3_gas) : '--'; });
    $$('[data-n3-gas-state]').forEach((el) => { el.textContent = on3 ? (s.n3_gasAlarm ? '· GAS ALERT!' : `· Fan ${s.n3_fan ? 'ON' : 'OFF'}`) : ''; });
    $$('[data-n3-gas-box]').forEach((el) => el.classList.toggle('alert', on3 && !!s.n3_gasAlarm));
    $$('[data-n3-fan-on]').forEach((el) => el.classList.toggle('btn-mint', on3 && !!s.n3_fan));
    $$('[data-n3-fan-pill]').forEach((b) => setBadge(b, !on3 ? 'Fan: --' : (s.n3_fan ? 'Fan: ON' : 'Fan: OFF'), !on3 ? 'off' : (s.n3_fan ? 'ok' : 'off')));
    $$('[data-n3-led-pill]').forEach((b) => setBadge(b, !on3 ? 'White LED: --' : (s.n3_light ? 'White LED: ON' : 'White LED: OFF'), !on3 ? 'off' : (s.n3_light ? 'warn' : 'off')));
    $$('[data-n3-light-btn]').forEach((el) => { el.textContent = `Light: ${s.n3_lightMode || (s.n3_light ? 'ON' : 'OFF')}${s.n3_lightMode && s.n3_light ? ' (ON)' : ''}`; });

    $$('[data-n2-badge]').forEach((b) => setBadge(b, !has ? '—' : on2 ? (s.n2_alert ? BED_ALERT_NAMES[s.n2_alert] || 'Alert' : 'Online') : 'Offline', !has || !on2 ? 'off' : (s.n2_alert ? 'warn' : 'ok')));
    $$('[data-n2-temp]').forEach((el) => { el.textContent = on2 ? fmt(s.n2_temp) : '--'; });
    $$('[data-n2-hum]').forEach((el) => { el.textContent = on2 ? fmt(s.n2_hum) : '--'; });
    $$('[data-n2-ldr]').forEach((el) => { el.textContent = on2 && isNum(s.n2_ldr) ? fmtInt(s.n2_ldr) : '--'; });
    $$('[data-n2-dark]').forEach((el) => { el.textContent = on2 ? (s.n2_dark ? '· Dark' : '· Bright') : ''; });
    $$('[data-n2-ring-pill]').forEach((b) => setBadge(b, !on2 ? 'Alarm Clock: --' : (s.n2_ring ? 'Alarm Clock: RINGING!' : 'Alarm Clock: Quiet'), !on2 ? 'off' : (s.n2_ring ? 'danger' : 'ok')));
    $$('[data-n2-dark-pill]').forEach((b) => setBadge(b, !on2 ? 'Room Light: --' : (s.n2_dark ? 'Room Light: Dark' : 'Room Light: Bright'), !on2 ? 'off' : (s.n2_dark ? 'warn' : 'ok')));
    $$('[data-n2-away-pill]').forEach((b) => setBadge(b, app.bedSettings.away || s.n2_away ? 'Away Mode' : 'At Home', app.bedSettings.away || s.n2_away ? 'warn' : 'ok'));
    $$('[data-n2-alert]').forEach((el) => { el.textContent = on2 ? (s.n2_ring ? 'ALARM!' : (BED_ALERT_NAMES[s.n2_alert] || 'Normal')) : '--'; });
    $$('[data-n2-alert-box]').forEach((el) => el.classList.toggle('alert', on2 && (!!s.n2_alert || !!s.n2_ring)));
    const l1On = on2 ? (s.n2_led1 != null ? !!s.n2_led1 : !!app.bedSettings.led1) : !!app.bedSettings.led1;
    const l2Mode = s.n2_led2Mode != null ? Number(s.n2_led2Mode) : Number(app.bedSettings.led2Mode || 0);
    $$('[data-n2-led1-btn]').forEach((el) => {
      el.classList.toggle('btn-amber', l1On);
      el.dataset.bedVal = l1On ? '0' : '1';
      el.innerHTML = `${iconHtml('bulb', 'ico-sm')}Chandelier: ${l1On ? 'ON' : 'OFF'}`;
    });
    $$('[data-n2-l2-seg] button').forEach((el) => { el.classList.toggle('is-active', Number(el.dataset.bedVal) === l2Mode); });
    $$('[data-bed-home-btn]').forEach((el) => el.classList.toggle('btn-mint', !(app.bedSettings.away || s.n2_away)));
    $$('[data-bed-away-btn]').forEach((el) => el.classList.toggle('btn-amber', !!(app.bedSettings.away || s.n2_away)));
    if (!app.sliderBusy && isNum(s.n2_led1Br)) {
      $$('[data-n2-br-slider]').forEach((inp) => { inp.value = clamp(Number(s.n2_led1Br), 0, 100); });
      $$('[data-n2-br-out]').forEach((o) => { o.textContent = `${clamp(Number(s.n2_led1Br), 0, 100)}%`; });
    }
    if (!app.sliderBusy && isNum(s.vol)) {
      $$('[data-vol-slider]').forEach((inp) => { inp.value = clamp(Number(s.vol), 0, 100); });
      $$('[data-vol-out]').forEach((o) => { o.textContent = `${clamp(Number(s.vol), 0, 100)}%`; });
    }
    $$('[data-night-btn]').forEach((b) => { b.classList.toggle('is-on', !!s.night); });
    $$('[data-night-pill]').forEach((b) => setBadge(b, s.night ? 'Night Quiet ON' : 'Day Mode', s.night ? 'warn' : 'ok'));
    $$('[data-weather-pill]').forEach((el) => {
      const wt = has && isNum(s.out_temp) ? `${s.out_temp.toFixed(1)}°C` : '--°C';
      const rainPct = has && isNum(s.out_rain) && s.out_rain >= 0 ? s.out_rain : null;
      const rain = rainPct != null ? (rainPct > 0 ? ` · Rain ${rainPct}%` : ' · Clear') : '';
      const txt = `${iconHtml('sun', 'ico-sm')}Outside: ${wt}${has && isNum(s.out_temp) ? rain : ''}`;
      setHtmlIfChanged(el, txt);
    });

    $$('[data-n4-badge]').forEach((b) => setBadge(b, !has ? '—' : on4 ? (s.n4_emergency ? 'EMERGENCY' : s.n4_alert ? 'WRONG KEY!' : s.n4_open ? 'OPEN' : 'LOCKED') : 'Offline', !has || !on4 ? 'off' : (s.n4_emergency || s.n4_alert ? 'danger' : s.n4_open ? 'ok' : 'ok')));
    $$('[data-door-stage]').forEach((el) => {
      el.classList.toggle('is-open', on4 && !!s.n4_open && !s.n4_emergency);
      el.classList.toggle('is-alert', on4 && (!!s.n4_alert || !!s.n4_emergency));
    });
    $$('[data-n4-status-txt]').forEach((el) => {
      el.textContent = !on4 ? 'OFFLINE' : s.n4_emergency ? 'EMERGENCY OPEN (90°)' : s.n4_alert ? 'ACCESS DENIED!' : s.n4_open ? 'DOOR OPEN' : 'LOCKED';
    });
    $$('[data-n4-auth-badge]').forEach((b) => setBadge(b, on4 ? (s.n4_auth || 'IDLE') : '—', on4 && s.n4_open ? 'ok' : (on4 && s.n4_alert ? 'danger' : 'off')));
    $$('[data-n4-servo-lbl]').forEach((el) => { el.textContent = `Servo ${on4 ? (s.n4_servoAngle || (s.n4_open ? 90 : 0)) : 0}°`; });
    $$('[data-n4-servo-bar]').forEach((el) => { el.style.width = `${on4 ? Math.round(((s.n4_servoAngle || (s.n4_open ? 90 : 0)) / 90) * 100) : 0}%`; });
    $$('[data-n4-fails]').forEach((el) => { el.textContent = on4 ? String(s.n4_fails || 0) : '0'; });
    $$('[data-n4-emerg-lbl]').forEach((el) => { el.textContent = on4 && s.n4_emergency ? 'Kitchen Danger Auto-Escape!' : 'Normal Security'; });

    $$('[data-peer-grid]').forEach((box) => {
      const selfRoom = box.dataset.peerGrid || 'all';
      const cards = [
        {
          id: 'livingroom', cls: 'pc-living', icon: 'sofa', title: 'Living Room', role: 'HUB', mac: '28:84:85:50:B3:48',
          online: has, alert: has && (s.airLevel === 2 || s.vibAlarm),
          text: has ? `Light ${fmtInt(s.light)}% · Air ${fmtInt(s.air)}% · ${s.ledCount}/10 LED · ${vt.tv ? TV_CHANNELS[vt.ch].tag : 'P' + (vt.page + 1)}` : 'Waiting for Living Room...'
        },
        {
          id: 'kitchen', cls: 'pc-kitchen', icon: 'kitchen', title: 'Kitchen', role: 'ROOM', mac: '28:84:85:B5:F7:CC',
          online: on3, alert: on3 && (s.n3_gasAlarm || s.n3_tempAlarm),
          text: on3 ? `${fmt(s.n3_temp)}°C · ${fmt(s.n3_hum, 0)}% · Gas ${fmtInt(s.n3_gas)} · Fan ${s.n3_fan ? 'ON' : 'OFF'}` : 'Waiting for Kitchen...'
        },
        {
          id: 'bedroom', cls: 'pc-bed', icon: 'bed', title: 'Bedroom', role: 'ROOM', mac: '9C:96:D5:E9:39:DC',
          online: on2, alert: on2 && (s.n2_alert > 0 || s.n2_ring),
          text: on2 ? `${fmt(s.n2_temp)}°C · ${fmt(s.n2_hum, 0)}% · ${s.n2_dark ? 'Dark' : 'Bright'} · ${BED_ALERT_NAMES[s.n2_alert] || 'Normal'}` : 'Waiting for Bedroom...'
        },
        {
          id: 'frontdoor', cls: 'pc-door', icon: 'door', title: 'Front Door', role: 'LOCK', mac: '68:EE:8F:4F:87:50',
          online: on4, alert: on4 && (s.n4_alert || s.n4_emergency),
          text: on4 ? `${s.n4_emergency ? 'ESCAPE 90°' : s.n4_open ? 'OPEN (90°)' : 'LOCKED (0°)'} · ${s.n4_auth || 'IDLE'} · Fails ${s.n4_fails || 0}` : 'Waiting for Front Door...'
        }
      ].filter((c) => selfRoom === 'all' || c.id !== selfRoom);

      const peerHtml = cards.map((c) => `
        <div class="peer-card ${c.cls} ${c.alert ? 'is-alert' : ''}">
          <div class="peer-head">
            <b>${iconHtml(c.icon, 'ico-sm')}${esc(c.title)}</b>
            <span class="peer-role ${c.role === 'HUB' ? 'master' : ''}">${c.role}</span>
          </div>
          <div class="peer-metrics">${esc(c.text)}</div>
          <div class="peer-mac">${esc(c.mac)} · ${c.online ? 'ONLINE' : 'OFFLINE'}</div>
        </div>`).join('');
      setHtmlIfChanged(box, peerHtml);
    });

    $$('[data-shield-list]').forEach((box) => {
      const items = [
        ['Air Quality', !has ? 'Idle' : s.airLevel === 2 ? 'Danger' : s.airLevel === 1 ? 'Warning' : 'Fresh', !has ? 'off' : ['ok', 'warn', 'danger'][s.airLevel]],
        ['Vibration', !has ? 'Idle' : s.vibLevel === 2 ? 'Alert' : s.vibLevel === 1 ? 'Light' : 'Calm', !has ? 'off' : ['ok', 'warn', 'danger'][s.vibLevel]],
        ['Kitchen Gas/Temp', !on3 ? 'Offline' : (s.n3_gasAlarm ? 'Gas Alert' : s.n3_tempAlarm ? 'Overheat' : 'Safe'), !on3 ? 'off' : (s.n3_gasAlarm || s.n3_tempAlarm ? 'danger' : 'ok')],
        ['Front Door Lock', !on4 ? 'Offline' : (s.n4_emergency ? 'Escape 90°' : s.n4_alert ? 'Wrong Key' : s.n4_open ? 'Open' : 'Locked'), !on4 ? 'off' : (s.n4_emergency || s.n4_alert ? 'danger' : s.n4_open ? 'warn' : 'ok')]
      ];
      const shHtml = items.map(([k, txt, cls]) => `<div class="shield-item"><span>${k}</span><span class="badge badge-${cls}">${txt}</span></div>`).join('');
      setHtmlIfChanged(box, shHtml);
    });

    updateTftRemoteUI();
    updateAllChartsAndCustomWidgets();
    renderPadHint();
  }

  function applyGauge(el, val, maxVal, stateText, level) {
    const pct = isNum(val) ? clamp((val / (maxVal || 100)) * 100, 0, 100) : 0;
    el.querySelector('.g-fill').style.strokeDashoffset = isNum(val) ? String(100 - pct) : '100';
    el.querySelector('.g-val').textContent = isNum(val) ? (Math.abs(val) < 100 && val % 1 !== 0 ? val.toFixed(1) : fmtInt(val)) : '--';
    el.querySelector('.g-state').textContent = stateText;
    el.dataset.level = level;
  }

  function setBadge(el, text, kind) { el.textContent = text; el.className = 'badge badge-' + kind; }
  function setHtmlIfChanged(el, html) {
    if (!el || el._lastHtml === html) return;
    el._lastHtml = html;
    el.innerHTML = html;
  }

  let _lastChartDrawAt = 0;
  let _lastChartStateAt = -1;
  function updateAllChartsAndCustomWidgets() {
    if (!app.home) return;
    const nowPerf = performance.now();
    if (app.lastStateAt === _lastChartStateAt && (nowPerf - _lastChartDrawAt) < 850) return;
    _lastChartStateAt = app.lastStateAt;
    _lastChartDrawAt = nowPerf;
    const metrics = allNumericMetrics();

    app.home.widgets.forEach((w) => {
      const card = $(`[data-uid="${w.uid}"]`);
      const inst = app.chartInstances.get(w.uid);

      if (w.type === 'living-chart' && inst) {
        const win = Number($('[data-lc-win]', card)?.value) || 50;
        inst.setData(app.history.slice(-win).map((r) => ({ t: r.t, light: r.base.light, air: r.base.air })));
      } else if (w.type === 'climate-chart' && inst) {
        inst.setData(app.history.slice(-100).map((r) => ({ t: r.t, n2t: r.base.n2_on ? r.base.n2_temp : null, n3t: r.base.n3_on ? r.base.n3_temp : null, n3h: r.base.n3_on ? r.base.n3_hum : null, n2h: r.base.n2_on ? r.base.n2_hum : null })));
      } else if (w.type === 'bar-chart' && inst) {
        const skipSecondary = new Set(['bright', 'ledCount', 'airLevel']);
        const filtered = metrics.length > 10 ? metrics.filter((m) => !skipSecondary.has(m.field.key)) : metrics;
        const bars = (filtered.length ? filtered : metrics).slice(0, 10).map((m) => {
          const u = m.field.unit || '';
          const guessMax = m.field.key === 'bright' ? 255 : u === '%' ? 100 : u === '°C' ? 50 : u === 'lx' ? 1000 : u === 'px' ? 10 : u === 'lv' ? 2 : u === 'cm' ? 200
            : (isNum(m.field.danger) ? m.field.danger * 1.25 : (m.field.key.includes('ldr') || m.field.key.includes('gas') ? 4095 : 100));
          return { label: m.field.label, sub: m.mac.name.split('(')[0].trim(), value: m.value, max: guessMax, warn: m.field.warn, danger: m.field.danger, unit: u };
        });
        inst.setBars(bars);
      } else if (w.type === 'donut-chart' && inst) {
        let ok = 0, warn = 0, danger = 0, offline = 0;
        metrics.forEach((m) => {
          if (!isNum(m.value)) offline++;
          else if (isNum(m.field.danger) && m.value >= m.field.danger) danger++;
          else if (isNum(m.field.warn) && m.value >= m.field.warn) warn++;
          else ok++;
        });
        inst.setData([
          { label: 'Healthy', value: ok, color: '#10B981' },
          { label: 'Warning', value: warn, color: '#F59E0B' },
          { label: 'Alert', value: danger, color: '#F43F5E' },
          { label: 'Offline', value: offline, color: '#CBD5E1' }
        ], String(ok + warn + danger), 'Live Sensors');
      } else if (w.type === 'heatmap' && inst) {
        const recent = app.history.slice(-16);
        const rows = metrics.slice(0, 6).map((m) => {
          const fk = `${m.mac.id}.${m.field.key}`;
          const scale = isNum(m.field.danger) ? m.field.danger * 1.15 : (m.field.unit === '%' ? 100 : 100);
          return {
            label: m.field.label, unit: m.field.unit,
            cells: recent.map((r) => {
              const v = r.flat[fk];
              return { has: isNum(v), raw: isNum(v) ? Math.round(v * 10) / 10 : null, norm: isNum(v) ? clamp(v / scale, 0, 1) : 0, t: r.t };
            })
          };
        });
        inst.setMatrix(rows);
      } else if (w.type === 'custom-kpi' && card) {
        const fk = `${w.config.macId}.${w.config.fieldKey}`;
        const fm = resolveFieldMeta(w.config.macId, w.config.fieldKey);
        const tel = app.telemetryByMac[w.config.macId] && app.telemetryByMac[w.config.macId].data;
        const val = tel && tel[w.config.fieldKey] != null ? Number(tel[w.config.fieldKey]) : null;
        $('[data-kpi-val]', card).textContent = isNum(val) ? (val % 1 !== 0 ? val.toFixed(1) : fmtInt(val)) : '--';
        $('[data-kpi-unit]', card).textContent = fm ? fm.unit : '';
        const vals = app.history.slice(-30).map((r) => r.flat[fk]).filter(isNum);
        const mm = vals.length ? [Math.min(...vals), Math.max(...vals)] : [null, null];
        $('[data-kpi-minmax]', card).innerHTML = `<span>Min: ${fmt(mm[0], 1)}</span><span>Max: ${fmt(mm[1], 1)}</span>`;
        let st = 'Idle', bcls = 'off', col = '#3B82F6';
        if (isNum(val) && fm) {
          if (isNum(fm.danger) && val >= fm.danger) { st = 'Danger'; bcls = 'danger'; col = '#F43F5E'; }
          else if (isNum(fm.warn) && val >= fm.warn) { st = 'Warning'; bcls = 'warn'; col = '#F59E0B'; }
          else { st = 'Healthy'; bcls = 'ok'; col = '#10B981'; }
        }
        setBadge($('[data-kpi-badge]', card), st, bcls);
        if (inst) inst.setValues(vals, col);
      } else if (w.type === 'custom-gauge' && card) {
        const fm = resolveFieldMeta(w.config.macId, w.config.fieldKey);
        const tel = app.telemetryByMac[w.config.macId] && app.telemetryByMac[w.config.macId].data;
        const val = tel && tel[w.config.fieldKey] != null ? Number(tel[w.config.fieldKey]) : null;
        const maxV = fm && isNum(fm.danger) ? Math.max(100, fm.danger * 1.25) : 100;
        let lvl = 'wait', txt = 'Waiting';
        if (isNum(val) && fm) {
          if (isNum(fm.danger) && val >= fm.danger) { lvl = 'danger'; txt = 'Danger'; }
          else if (isNum(fm.warn) && val >= fm.warn) { lvl = 'warn'; txt = 'Warning'; }
          else { lvl = 'ok'; txt = 'Healthy'; }
        }
        applyGauge($('[data-cg]', card), val, maxV, txt, lvl);
      } else if (w.type === 'custom-line' && inst) {
        const bindings = (w.config && w.config.bindings) || [];
        inst.setData(app.history.slice(-60).map((r) => {
          const row = { t: r.t };
          bindings.forEach((b) => { if (b) row[`${b.macId}.${b.key}`] = r.flat[`${b.macId}.${b.key}`]; });
          return row;
        }));
      } else if (w.type === 'raw-json' && card && !app.jsonPaused) {
        const selId = (w.config && w.config.macId) || 'all';
        let obj;
        if (selId === 'all') {
          obj = {};
          app.home.macs.forEach((m) => {
            const tel = app.telemetryByMac[m.id];
            obj[m.mac] = { device: m.name, topic: m.stateTopic, packets: tel ? tel.packets : 0, payload: tel ? tel.data : null };
          });
        } else {
          const m = app.home.macs.find((x) => x.id === selId || x.id.endsWith('_' + selId));
          const tel = m ? app.telemetryByMac[m.id] : null;
          obj = m ? { device: m.name, mac: m.mac, topic: m.stateTopic, online: tel ? !!tel.online : false, packets: tel ? tel.packets : 0, payload: tel ? tel.data : null } : { info: 'Select a device' };
        }
        const pre = $('[data-json-pre]', card);
        if (pre) setHtmlIfChanged(pre, syntaxHighlightJson(obj));
      }
    });
  }

  function syntaxHighlightJson(obj) {
    const raw = JSON.stringify(obj, null, 2);
    return esc(raw).replace(/(&quot;.*?&quot;)(\s*:)?|\b(true|false|null)\b|-?\d+(?:\.\d+)?/g, (m, str, colon, bool) => {
      if (str) return colon ? `<span class="jk">${str}</span>${colon}` : `<span class="js">${str}</span>`;
      if (bool) return `<span class="jb">${bool}</span>`;
      return `<span class="jn">${m}</span>`;
    });
  }

  // ============================ MANUAL MAC MODAL ============================
  function openMacModal(editMacId) {
    resetMacForm();
    if (editMacId) {
      const m = app.home.macs.find((x) => x.id === editMacId);
      if (m) {
        $('#m-edit-id').value = m.id;
        $('#m-name').value = m.name;
        $('#m-mac').value = m.mac;
        $('#m-topic').value = m.stateTopic;
        $('#m-online-topic').value = m.onlineTopic || '';
        $('#m-cmd-topic').value = m.cmdTopic || '';
        $('#mac-fields-list').innerHTML = '';
        (m.fields || []).forEach((f) => addMacFieldRow(f));
        $('#btn-save-mac').textContent = 'Update Device';
        $('#btn-cancel-mac-edit').hidden = false;
      }
    }
    renderExistingMacList();
    $('#modal-mac').hidden = false;
  }

  function resetMacForm() {
    $('#m-edit-id').value = '';
    $('#m-name').value = '';
    $('#m-mac').value = '';
    $('#m-topic').value = '';
    $('#m-online-topic').value = '';
    $('#m-cmd-topic').value = '';
    $('#mac-err').hidden = true;
    $('#btn-save-mac').innerHTML = `${iconHtml('check', 'ico-sm')}Save Device`;
    $('#btn-cancel-mac-edit').hidden = true;
    $('#mac-fields-list').innerHTML = '';
    addMacFieldRow({});
  }

  function addMacFieldRow(f) {
    f = f || {};
    const row = document.createElement('div');
    row.className = 'field-row-def';
    row.innerHTML = `
      <input type="text" data-fk placeholder="co2" value="${esc(f.key || '')}" spellcheck="false" />
      <input type="text" data-fl placeholder="CO2 Level" value="${esc(f.label || '')}" />
      <input type="text" data-fu placeholder="ppm" value="${esc(f.unit || '')}" />
      <select data-ft>
        <option value="number" ${f.type !== 'boolean' && f.type !== 'control' ? 'selected' : ''}>Numeric</option>
        <option value="boolean" ${f.type === 'boolean' ? 'selected' : ''}>Boolean</option>
        <option value="control" ${f.type === 'control' ? 'selected' : ''}>Control</option>
      </select>
      <input type="number" step="any" data-fw placeholder="Warn" value="${f.warn != null ? esc(f.warn) : ''}" />
      <input type="number" step="any" data-fd placeholder="Danger" value="${f.danger != null ? esc(f.danger) : ''}" />
      <button class="btn btn-ghost btn-xs" data-del-frow type="button" title="Remove field">×</button>`;
    row.querySelector('[data-del-frow]').addEventListener('click', () => row.remove());
    $('#mac-fields-list').appendChild(row);
  }

  async function saveMacDevice(e) {
    e.preventDefault();
    const editId = $('#m-edit-id').value, err = $('#mac-err');
    err.hidden = true;
    const fields = $$('.field-row-def', $('#mac-fields-list')).map((r) => {
      const key = r.querySelector('[data-fk]').value.trim();
      if (!key) return null;
      const wRaw = r.querySelector('[data-fw]').value.trim(), dRaw = r.querySelector('[data-fd]').value.trim();
      return { key, label: r.querySelector('[data-fl]').value.trim() || key, unit: r.querySelector('[data-fu]').value.trim(), type: r.querySelector('[data-ft]').value, warn: wRaw === '' ? null : Number(wRaw), danger: dRaw === '' ? null : Number(dRaw) };
    }).filter(Boolean);

    const payload = {
      name: $('#m-name').value.trim(), mac: $('#m-mac').value.trim().toUpperCase(),
      stateTopic: $('#m-topic').value.trim(), onlineTopic: $('#m-online-topic').value.trim(),
      cmdTopic: $('#m-cmd-topic').value.trim(), fields
    };

    try {
      const data = editId
        ? await api('PUT', `/api/homes/${app.home.id}/macs/${editId}`, payload)
        : await api('POST', `/api/homes/${app.home.id}/macs`, payload);
      app.home = data.home;
      resetMacForm();
      renderExistingMacList();
      renderWorkspaceHeader();
      refreshWidgetValues();
      toast(`Saved "${payload.name}"!`, 'ok');
    } catch (ex) { err.textContent = ex.message; err.hidden = false; }
  }

  function renderExistingMacList() {
    const box = $('#mac-existing-list');
    if (!app.home.macs.length) { box.innerHTML = '<p class="hint">No devices added yet.</p>'; return; }
    box.innerHTML = app.home.macs.map((m) => `
      <div class="mac-item">
        <div class="mac-item-top">
          <b>${esc(m.name)}</b>
          <div class="btn-row">
            <button class="btn btn-ghost btn-xs" data-m-edit="${esc(m.id)}" type="button">${iconHtml('edit', 'ico-sm')}</button>
            <button class="btn btn-ghost btn-xs" data-m-del="${esc(m.id)}" type="button">${iconHtml('trash', 'ico-sm')}</button>
          </div>
        </div>
        <div><code>${esc(m.mac)}</code> · <span class="hint">${esc(m.stateTopic)}</span></div>
        <div class="hint">Sensors: ${m.fields.map((f) => `<code>${esc(f.key)}</code>`).join(' ')}</div>
      </div>`).join('');
    $$('[data-m-edit]', box).forEach((b) => b.addEventListener('click', () => openMacModal(b.dataset.mEdit)));
    $$('[data-m-del]', box).forEach((b) => b.addEventListener('click', async () => {
      try {
        const data = await api('DELETE', `/api/homes/${app.home.id}/macs/${b.dataset.mDel}`);
        app.home = data.home; renderExistingMacList(); renderWorkspaceHeader(); refreshWidgetValues();
        toast('Device removed.', 'info');
      } catch (ex) { toast(ex.message, 'danger'); }
    }));
  }

  // ============================ ADD WIDGET MODAL ============================
  function openWidgetModal() {
    $('#custom-bind-panel').hidden = true;
    renderWidgetRecommendations();
    renderMetricsByMac();
    renderFullCatalog();
    $('#modal-widget').hidden = false;
  }

  function renderWidgetRecommendations() {
    const box = $('#w-rec-grid');
    const macs = app.home.macs, recs = [];
    const hasLiving = macs.some((m) => m.stateTopic.includes('phongkhach') || m.fields.some((f) => f.key === 'air'));
    if (allNumericMetrics().length) {
      recs.push({ type: 'bar-chart', reason: 'Colorful bar view of every sensor' });
      recs.push({ type: 'donut-chart', reason: 'Quick healthy vs warning overview' });
      recs.push({ type: 'heatmap', reason: 'Spot spikes across recent history' });
    }
    if (macs.length) recs.push({ type: 'raw-json', reason: `Inspect live data from ${macs[0].name}` });
    if (hasLiving) {
      recs.push({ type: 'led-studio', reason: 'Control 11 RGB lighting effects & brightness' });
      recs.push({ type: 'scenes-security', reason: 'One-tap room scenes & safety shield' });
    }
    if (macs.some((m) => m.mac === '9C:96:D5:E9:39:DC')) {
      recs.push({ type: 'bedroom-music', reason: 'Play music, Demo Melody & export WAV 44.1 kHz' });
      recs.push({ type: 'bedroom-alarm', reason: 'Alarm clock, nightlight hours & DHT11 limits' });
    }
    if (!recs.length) { box.innerHTML = '<p class="hint">Add a MAC device first to unlock smart recommendations.</p>'; return; }
    box.innerHTML = recs.slice(0, 6).map((r) => {
      const cat = CATALOG.find((c) => c.type === r.type);
      return `<div class="rec-card"><div class="rec-top">${iconBadge(cat.icon, cat.tone, 'ib-sm')}<div><b>${esc(cat.name)}</b><small>${esc(r.reason)}</small></div></div><button class="btn btn-primary btn-xs" data-add-widget="${esc(cat.type)}" type="button">${iconHtml('plus', 'ico-sm')}Add</button></div>`;
    }).join('');
    $$('[data-add-widget]', box).forEach((b) => b.addEventListener('click', () => handleCatalogClick(b.dataset.addWidget)));
  }

  function renderMetricsByMac() {
    const box = $('#w-metrics-by-mac');
    if (!app.home.macs.length) { box.innerHTML = '<p class="hint">No devices declared yet.</p>'; return; }
    box.innerHTML = app.home.macs.map((m) => {
      const tel = app.telemetryByMac[m.id] && app.telemetryByMac[m.id].data;
      const chips = m.fields.map((f) => {
        const v = tel && tel[f.key] != null ? tel[f.key] : '--';
        const valStr = isNum(v) ? `${Math.round(v * 10) / 10}${f.unit || ''}` : String(v);
        const btns = f.type === 'number'
          ? `<button class="btn btn-ghost btn-xs" data-quick-kpi="${esc(m.id)}|${esc(f.key)}" type="button">+ KPI</button><button class="btn btn-ghost btn-xs" data-quick-gauge="${esc(m.id)}|${esc(f.key)}" type="button">+ Meter</button>` : '';
        return `<span class="metric-chip"><b>${esc(f.label)}</b> <span class="val">${esc(valStr)}</span> ${btns}</span>`;
      }).join('');
      return `<div class="metrics-mac-group"><div class="metrics-mac-head"><b>${iconHtml('cpu', 'ico-sm')} ${esc(m.name)}</b><code>${esc(m.mac)}</code></div><div class="metric-chips">${chips}</div></div>`;
    }).join('');

    $$('[data-quick-kpi]', box).forEach((b) => b.addEventListener('click', () => {
      const [macId, fieldKey] = b.dataset.quickKpi.split('|'), fm = resolveFieldMeta(macId, fieldKey);
      addWidgetInstance('custom-kpi', fm ? fm.label : fieldKey, 1, { macId, fieldKey });
    }));
    $$('[data-quick-gauge]', box).forEach((b) => b.addEventListener('click', () => {
      const [macId, fieldKey] = b.dataset.quickGauge.split('|'), fm = resolveFieldMeta(macId, fieldKey);
      addWidgetInstance('custom-gauge', fm ? `${fm.label} Meter` : fieldKey, 1, { macId, fieldKey });
    }));
  }

  function renderFullCatalog() {
    const box = $('#w-catalog-grid');
    box.innerHTML = CATALOG.map((c) => `
      <div class="rec-card">
        <div class="rec-top">${iconBadge(c.icon, c.tone, 'ib-sm')}<div><b>${esc(c.name)}</b><small>${esc(c.group)}</small></div></div>
        <p class="hint">${esc(c.desc)}</p>
        <button class="btn btn-ghost btn-xs" data-cat-add="${esc(c.type)}" type="button">${iconHtml('plus', 'ico-sm')}Add Card</button>
      </div>`).join('');
    $$('[data-cat-add]', box).forEach((b) => b.addEventListener('click', () => handleCatalogClick(b.dataset.catAdd)));
  }

  function handleCatalogClick(type) {
    const cat = CATALOG.find((c) => c.type === type);
    if (!cat) return;
    if (!cat.custom) { addWidgetInstance(cat.type, cat.name, cat.span, {}); return; }
    if (!app.home.macs.length) { toast('Add a MAC device first to bind metrics.', 'warn'); return; }
    const panel = $('#custom-bind-panel'), body = $('#bind-form-body');
    $('#bind-title').textContent = `Configure ${cat.name}`;
    const metrics = allNumericMetrics();

    if (cat.custom === 'raw') {
      const macOpts = ['<option value="all">All Connected Devices</option>'].concat(app.home.macs.map((m) => `<option value="${esc(m.id)}">${esc(m.name)}</option>`)).join('');
      body.innerHTML = `<label class="field"><span>Title</span><input id="bw-title" type="text" value="Live JSON Monitor" /></label><label class="field"><span>Device</span><select id="bw-mac">${macOpts}</select></label>`;
      $('#btn-confirm-bind').onclick = () => { addWidgetInstance('raw-json', $('#bw-title').value.trim() || cat.name, 1, { macId: $('#bw-mac').value }); panel.hidden = true; };
    } else if (cat.custom === 'single') {
      if (!metrics.length) { toast('No numeric sensors found on your devices.', 'warn'); return; }
      const opts = metrics.map((m) => `<option value="${esc(m.mac.id)}|${esc(m.field.key)}">${esc(m.mac.name)} → ${esc(m.field.label)}</option>`).join('');
      body.innerHTML = `<label class="field"><span>Title</span><input id="bw-title" type="text" value="${esc(metrics[0].field.label)}" /></label><label class="field"><span>Sensor</span><select id="bw-metric">${opts}</select></label>`;
      $('#bw-metric').onchange = () => { const [mid, fk] = $('#bw-metric').value.split('|'), fm = resolveFieldMeta(mid, fk); if (fm) $('#bw-title').value = fm.label; };
      $('#btn-confirm-bind').onclick = () => { const [macId, fieldKey] = $('#bw-metric').value.split('|'); addWidgetInstance(cat.type, $('#bw-title').value.trim() || cat.name, 1, { macId, fieldKey }); panel.hidden = true; };
    } else if (cat.custom === 'multi') {
      if (!metrics.length) { toast('No numeric sensors found.', 'warn'); return; }
      const cbs = metrics.slice(0, 12).map((m, i) => `<label class="chk"><input type="checkbox" data-bw-m="${esc(m.mac.id)}|${esc(m.field.key)}" ${i < 2 ? 'checked' : ''} /> ${esc(m.field.label)}</label>`).join('');
      body.innerHTML = `<label class="field" style="grid-column:1/-1"><span>Chart Title</span><input id="bw-title" type="text" value="Custom Sensor Chart" /></label><div style="grid-column:1/-1;display:flex;flex-wrap:wrap;gap:10px">${cbs}</div>`;
      $('#btn-confirm-bind').onclick = () => {
        const bindings = $$('[data-bw-m]:checked', body).slice(0, 4).map((el) => { const [macId, key] = el.dataset.bwM.split('|'); return { macId, key }; });
        if (!bindings.length) { toast('Select at least one sensor.', 'warn'); return; }
        addWidgetInstance('custom-line', $('#bw-title').value.trim() || 'Custom Chart', 2, { bindings });
        panel.hidden = true;
      };
    } else if (cat.custom === 'control') {
      const macOpts = app.home.macs.map((m) => `<option value="${esc(m.id)}">${esc(m.name)}</option>`).join('');
      body.innerHTML = `<label class="field"><span>Switch Name</span><input id="bw-title" type="text" value="Custom Switch" /></label><label class="field"><span>Device</span><select id="bw-mac">${macOpts}</select></label><label class="field"><span>Command Topic</span><input id="bw-topic" type="text" value="${esc(app.home.macs[0].cmdTopic || app.home.macs[0].stateTopic.replace(/\/state$/, '/cmd'))}" /></label><label class="field"><span>ON / OFF Payloads</span><div style="display:flex;gap:6px"><input id="bw-on" type="text" value="1" /><input id="bw-off" type="text" value="0" /></div></label>`;
      $('#btn-confirm-bind').onclick = () => { addWidgetInstance('custom-control', $('#bw-title').value.trim() || 'Custom Switch', 1, { macId: $('#bw-mac').value, topic: $('#bw-topic').value.trim(), onPayload: $('#bw-on').value.trim(), offPayload: $('#bw-off').value.trim() }); panel.hidden = true; };
    }
    panel.hidden = false;
  }

  async function persistWidgets() {
    if (!app.home) return;
    try { await api('PUT', `/api/homes/${app.home.id}/widgets`, { widgets: app.home.widgets }); }
    catch (ex) { toast(ex.message, 'danger'); }
  }

  async function addWidgetInstance(type, title, span, config) {
    app.home.widgets.push({ uid: uid('w'), type, title, span: span || 1, config: config || {} });
    await persistWidgets();
    app.filter = 'all';
    $$('.ftab').forEach((t) => t.classList.toggle('is-active', t.dataset.filter === 'all'));
    renderWidgets();
    $('#modal-widget').hidden = true;
    toast(`Added "${title}"!`, 'ok');
  }

  // ============================ CONNECTION & COMMANDS ============================
  function openConnModal() {
    const h = app.home;
    $('#c-host').value = h.brokerHost || 'broker.hivemq.com';
    $('#c-port').value = h.brokerPort || 1883;
    $('#c-tls').value = h.brokerTls ? '1' : '0';
    $('#c-user').value = h.mqttUser || '';
    $('#c-access-url').value = `${location.origin}/homes/${h.id}`;
    updateConnUI();
    $('#modal-connect').hidden = false;
  }

  async function setServerConn(mode) {
    if (!app.home) return;
    try {
      const data = await api('POST', `/api/homes/${app.home.id}/connect`, {
        mode,
        brokerHost: $('#c-host').value.trim() || app.home.brokerHost,
        brokerPort: Number($('#c-port').value) || app.home.brokerPort || 1883,
        brokerTls: $('#c-tls').value === '1',
        mqttUser: $('#c-user').value.trim(),
        mqttPass: $('#c-pass').value
      });
      app.home = data.home;
      applyRuntimeSnapshot(data.runtime, false);
      updateConnUI();
      refreshWidgetValues();
      $('#modal-connect').hidden = true;
      toast(mode === 'sim' ? 'Demo Simulation connected!' : mode === 'live' ? 'Connecting to Live Board...' : 'Disconnected.', mode === 'off' ? 'info' : 'ok');
    } catch (ex) { toast(ex.message, 'danger'); }
  }

  function updateConnUI() {
    const btn = $('#btn-conn-status'), txt = $('#conn-text');
    let cls = 'pill-off', lbl = 'Offline';
    if (app.conn === 'sim') { cls = 'pill-sim'; lbl = 'Demo Mode'; }
    else if (app.conn === 'live') {
      if (!app.brokerUp) { cls = 'pill-wait'; lbl = 'Connecting...'; }
      else if (app.boardOnline) { cls = 'pill-live'; lbl = 'Live Online'; }
      else { cls = 'pill-wait'; lbl = 'Waiting Board...'; }
    }
    btn.className = 'conn-btn ' + cls;
    txt.textContent = lbl;

    const wsBtn = $('#btn-open-conn-modal');
    if (wsBtn) {
      wsBtn.innerHTML = app.conn === 'off' ? `${iconHtml('plug', 'ico-sm')}Connect` : `${iconHtml('power', 'ico-sm')}Connection`;
      wsBtn.className = 'btn btn-sm ' + (app.conn === 'off' ? 'btn-mint' : 'btn-ghost');
    }

    $$('.mode-card').forEach((b) => b.classList.toggle('is-active', b.dataset.connect === app.conn));
    setHealth('h-broker', app.conn === 'off' ? 'off' : app.brokerUp ? 'ok' : 'wait', app.conn === 'off' ? 'Offline' : app.conn === 'sim' ? 'Demo Active' : app.brokerUp ? 'Connected' : 'Connecting...');
    setHealth('h-sub', app.conn === 'off' ? 'off' : 'ok', app.conn === 'sim' ? `${app.home ? app.home.macs.length : 0} Devices` : `${app.subCount} Topic(s)`);
    setHealth('h-board', app.conn === 'off' ? 'off' : app.boardOnline ? 'ok' : 'wait', app.conn === 'off' ? 'Offline' : app.boardOnline ? 'Online' : 'Waiting');
  }

  function setHealth(id, st, txt) { const li = $('#' + id); if (li) { li.dataset.state = st; li.querySelector('em').textContent = txt; } }
  function alarmCause(s) {
    const c = [];
    if (s.vibAlarm) c.push('Strong Vibration (M1)');
    if (s.airLevel === 2) c.push(`Air Danger (${fmtInt(s.air)}%)`);
    if (s.n3_gasAlarm) c.push('Kitchen Gas Leak (N3)');
    if (s.n3_tempAlarm) c.push('Kitchen Overheat (N3)');
    if (s.n4_alert) c.push(`Door Access Alert (Fails: ${s.n4_fails || 0})`);
    if (!c.length) c.push('Home Alert');
    return c.join(' & ');
  }

  async function sendCmd(kind, val, customTopic, customPayload) {
    if (app.conn === 'off') { toast('Tap Connect first to control your home.', 'warn'); return false; }
    try {
      const body = customTopic ? { kind: 'custom', value: '', topic: customTopic, payload: String(customPayload) } : { kind, value: String(val) };
      const data = await api('POST', `/api/homes/${app.home.id}/command`, body);
      applyRuntimeSnapshot(data.runtime, false);
      refreshWidgetValues();
      toast(customTopic ? `Sent "${customPayload}"` : `Updated ${kind}: ${val}`, 'ok', 1500);
      return true;
    } catch (ex) { toast(ex.message, 'warn'); return false; }
  }

  async function applyScene(scene) {
    if (app.conn === 'off') { toast('Tap Connect first to activate a scene.', 'warn'); return; }
    if (scene === 'welcome') { await sendCmd('mode', 'manual'); await sendCmd('led_mode', 'white'); await sendCmd('led_bright', '210'); await sendCmd('speaker', 'chime'); }
    else if (scene === 'away') { await sendCmd('mode', 'auto'); await sendCmd('mute', '0'); }
    else if (scene === 'night') { await sendCmd('mode', 'manual'); await sendCmd('led_mode', 'uv'); await sendCmd('led_bright', '55'); }
    else if (scene === 'party') { await sendCmd('mode', 'manual'); await sendCmd('led_mode', 'rainbow'); await sendCmd('led_bright', '220'); }
  }

  // ============================ LED & TFT ANIMATIONS ============================
  function pickRandomTvChannel(cur) {
    let nxt = Math.floor(Math.random() * TV_CHANNELS.length);
    if (nxt === cur) nxt = (nxt + 1 + Math.floor(Math.random() * (TV_CHANNELS.length - 1))) % TV_CHANNELS.length;
    return nxt;
  }

  function isTvMusicSync(s) {
    return !!(app.hasState && s && !s.alarm && !s.muted && s.mode === 'auto' && vt.tv);
  }

  function ledPixels(s, now) {
    const out = new Array(10).fill(null);
    if (!app.hasState) return out;
    if (s.alarm) { if (Math.floor(now / 400) % 2 === 1) out.fill('#EF4444'); return out; }
    if (isTvMusicSync(s)) {
      const seq = Math.floor(now / 200);
      const beat = Math.floor(now / 130);
      const lit = clamp(3 + ((Math.sin(now * 0.011) + 1) * 3.5 | 0) + (beat % 2), 2, 10);
      if (vt.ch === 8) {
        const half = Math.ceil(lit / 2);
        for (let i = 0; i < half; i++) {
          const c = CYCLE[(seq + i) % CYCLE.length];
          if (4 - i >= 0) out[4 - i] = c;
          if (5 + i < 10) out[5 + i] = c;
        }
      } else {
        for (let i = 0; i < lit; i++) out[i] = RAINBOW[(i + seq) % RAINBOW.length];
      }
      return out;
    }
    if (!s.led) return out;
    const count = clamp(s.ledCount, 0, 10);
    for (let i = 0; i < count; i++) {
      if (s.ledMode === 'RAINBOW') out[i] = RAINBOW[(i + Math.floor(now / 180)) % RAINBOW.length];
      else if (s.ledMode === '3S RGB') out[i] = CYCLE[Math.floor(now / 3000) % CYCLE.length];
      else if (s.ledMode === 'UV') out[i] = '#A855F7';
      else if (s.ledMode === 'CUSTOM') out[i] = ($('[data-color-picker]')?.value || '#38BDF8');
      else if (s.ledMode === 'STATUS') out[i] = s.airLevel === 2 ? '#EF4444' : s.airLevel === 1 ? '#F59E0B' : '#10B981';
      else if (s.ledMode === 'CANDLE') { const fl = 0.65 + 0.35 * Math.sin(now * 0.015 + i * 1.9); out[i] = fl > 0.8 ? '#FDE047' : '#F97316'; }
      else if (s.ledMode === 'CHASE') { const head = Math.floor(now / 110) % 10; out[i] = (i === head || i === (head + 9) % 10) ? '#22D3EE' : '#0F172A'; }
      else if (s.ledMode === 'SUNRISE') out[i] = i < 4 ? '#F97316' : i < 8 ? '#FACC15' : '#FEF08A';
      else if (s.ledMode === 'POMODORO') out[i] = i < 8 ? '#F43F5E' : '#334155';
      else out[i] = '#FFFFFF';
    }
    return out;
  }

  let lastLed = 0;
  function ledLoop(ts) {
    if (ts - lastLed > 85 && app.pixelEls.length) {
      lastLed = ts;
      const px = ledPixels(app.state, Date.now());
      const sync = isTvMusicSync(app.state);
      const a = app.state.alarm ? 1 : sync ? 0.92 : 0.35 + 0.65 * clamp(app.state.bright, 0, 255) / 255;
      app.pixelEls.forEach((el, i) => {
        const c = px[i];
        if (c) { el.classList.add('on'); el.style.setProperty('--c', c); el.style.setProperty('--a', a.toFixed(2)); }
        else el.classList.remove('on');
      });
    }
    requestAnimationFrame(ledLoop);
  }

  const vt = { page: 0, tv: false, ch: 0, tickX: 252 };
  const TFT_PAGE_NAMES = ['P1 Home', 'P2 Sensors', 'P3 LEDs', 'P4 Kitchen', 'P5 Bed/Door'];

  function updateTftRemoteUI() {
    $$('[data-tft-page]').forEach((b) => b.classList.toggle('is-active', !vt.tv && Number(b.dataset.tftPage) === vt.page));
    $$('[data-tv-toggle-btn]').forEach((b) => {
      b.classList.toggle('is-on', !!vt.tv);
      b.innerHTML = `${iconHtml('tv', 'ico-sm')}${vt.tv ? 'TV: ON' : 'TV: OFF'}`;
    });
    $$('[data-tv-ch-select]').forEach((sel) => {
      if (document.activeElement !== sel) sel.value = String(vt.ch);
    });
    $$('[data-tft-state-lbl]').forEach((el) => {
      const chInfo = TV_CHANNELS[vt.ch] || TV_CHANNELS[0];
      if (app.conn === 'live' && app.hasState && !app.state.tftSynced) {
        el.textContent = 'Live · TFT Pending';
      } else {
        el.textContent = vt.tv ? `TV · ${chInfo.tag}` : `${TFT_PAGE_NAMES[vt.page] || 'P1'} · Home`;
      }
    });
    const showFwWarn = app.conn === 'live' && app.hasState && !app.state.tftSynced;
    $$('[data-tft-fw-warn]').forEach((el) => {
      el.hidden = !showFwWarn;
      if (showFwWarn) {
        el.textContent = 'Board Living Room chưa gửi trạng thái màn hình (page/tv/tvCh). Hãy nạp lại file phongkhach2.ino vừa cập nhật để đồng bộ 1:1 và điều khiển màn TFT thật từ Web.';
      }
    });
  }

  function vPress(i) {
    const names = ['left', 'ok', 'right'];
    sendCmd('btn', names[i] || 'ok');
  }
  function renderPadHint() {
    $$('[data-pad-hint]').forEach((el) => {
      const chInfo = TV_CHANNELS[vt.ch] || TV_CHANNELS[0];
      el.textContent = vt.tv
        ? `Smart TV (${chInfo.tag}${isTvMusicSync(app.state) ? ' · LED Music Sync' : ''}) — ◀/▶ change CH, OK exits TV.`
        : [
            'Page 1/5: Clock & 3 Slaves (OK = Open Smart TV)',
            'Page 2/5: Living Sensors (OK = AUTO / MANUAL)',
            'Page 3/5: 10-LED Control (OK = Next LED Mode)',
            'Page 4/5: Kitchen Slave (OK = Home)',
            'Page 5/5: Bedroom & Front Door (OK = Home)'
          ][vt.page] || 'Page 1/5: Clock & 3 Slaves';
    });
  }

  function drawTvScene(ctx, chIdx, now, s, musicSync, T, box, circ) {
    const phase = now * 0.004;
    if (chIdx === 0) {
      // CH01 NEWS: studio anchor desk + live globe
      box(10, 36, 300, 154, 6, '#07172E', '#334155');
      circ(246, 98, 36, '#0B3A6B', '#38BDF8');
      ctx.strokeStyle = 'rgba(56,189,248,.45)';
      ctx.beginPath(); ctx.ellipse(246, 98, 16, 36, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(210, 98); ctx.lineTo(282, 98); ctx.stroke();
      // Anchor
      circ(98, 92, 16, '#FCD34D');
      box(74, 110, 48, 42, 6, '#1E3A8A');
      ctx.fillStyle = '#0EA5E9'; ctx.fillRect(36, 146, 130, 30);
      T(101, 154, 10, '#FFF', 'WORLD TV NEWS', 'center');
      T(18, 48, 10, '#38BDF8', 'BREAKING: SMART HOME LIVE');
      T(18, 64, 9, '#CBD5E1', `Light ${fmtInt(s.light)}% | Air ${fmtInt(s.air)}%`);
    } else if (chIdx === 1) {
      // CH02 CARTOON: cheerful robot waving
      box(10, 36, 300, 154, 6, '#0E4A73', '#38BDF8');
      const bob = Math.sin(phase * 1.4) * 5;
      ctx.fillStyle = '#065F46'; ctx.fillRect(10, 164, 300, 26);
      circ(54, 68, 16, '#FDE047');
      box(126, 72 + bob, 68, 48, 10, '#E2E8F0', '#38BDF8');
      circ(146, 94 + bob, 7, '#0F172A'); circ(174, 94 + bob, 7, '#0F172A');
      circ(146, 94 + bob, 2.5, '#38BDF8'); circ(174, 94 + bob, 2.5, '#38BDF8');
      ctx.strokeStyle = '#FB923C'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(160, 72 + bob); ctx.lineTo(160, 56 + bob); ctx.stroke();
      circ(160, 54 + bob, 5, '#EF4444');
      box(134, 124 + bob, 52, 36, 6, '#3B82F6');
      ctx.fillStyle = '#FB923C'; ctx.fillRect(114, 126 + bob + Math.sin(phase * 2) * 8, 16, 8);
      ctx.fillRect(190, 126 + bob - Math.sin(phase * 2) * 8, 16, 8);
      T(18, 46, 10, '#FDE047', 'ROBO & FRIENDS');
    } else if (chIdx === 2 || chIdx === 8) {
      // CH03 MUSIC / CH09 CONCERT: equalizer + concert spotlights
      box(10, 36, 300, 154, 6, chIdx === 8 ? '#1B0726' : '#24072B', '#64748B');
      if (chIdx === 8) {
        const sw = Math.sin(phase) * 40;
        ctx.fillStyle = 'rgba(34,211,238,.18)';
        ctx.beginPath(); ctx.moveTo(60, 36); ctx.lineTo(120 + sw, 188); ctx.lineTo(20 + sw, 188); ctx.closePath(); ctx.fill();
        ctx.fillStyle = 'rgba(232,121,249,.18)';
        ctx.beginPath(); ctx.moveTo(260, 36); ctx.lineTo(300 - sw, 188); ctx.lineTo(200 - sw, 188); ctx.closePath(); ctx.fill();
        for (let i = 0; i < 16; i++) {
          const jump = Math.abs(Math.sin(phase * 1.8 + i)) * 6;
          circ(20 + i * 18.5, 180 - jump, 6, '#0F172A');
        }
      }
      for (let i = 0; i < 14; i++) {
        const h = 14 + Math.round((Math.sin(now * 0.009 + i * 0.8) + 1) * 28);
        ctx.fillStyle = chIdx === 8 ? RAINBOW[i % RAINBOW.length] : (i < 7 ? '#38BDF8' : '#E879F9');
        ctx.fillRect(22 + i * 20, 160 - h, 14, h);
      }
      T(160, 44, 10, '#FDE047', chIdx === 8 ? 'LIVE CONCERT STAGE · LED SYNC' : '2-BUZZER JUKEBOX · ODE TO JOY', 'center');
    } else if (chIdx === 3) {
      // CH04 COOKING: hot Pho pot + rising steam
      box(10, 36, 300, 154, 6, '#2C180A', '#F59E0B');
      for (let i = 0; i < 4; i++) {
        const sx = 122 + i * 24 + Math.sin(phase + i) * 6;
        const sy = 102 - ((now / 30 + i * 12) % 34);
        circ(sx, sy, 6, 'rgba(255,255,255,.35)');
      }
      box(102, 114, 116, 48, 8, '#CBD5E1', '#94A3B8');
      ctx.fillStyle = '#F59E0B'; ctx.fillRect(108, 108, 104, 10);
      ctx.fillStyle = '#16A34A'; ctx.fillRect(120, 109, 14, 6); ctx.fillRect(160, 109, 18, 6);
      box(90, 162, 140, 12, 4, '#334155');
      T(160, 46, 11, '#FDE047', 'COOKING CHANNEL · VIETNAMESE PHO', 'center');
      T(160, 176, 9, '#FDBA74', 'Simmering aromatic broth...', 'center');
    } else if (chIdx === 4) {
      // CH05 GAME: Arcade Pong
      box(10, 36, 300, 154, 6, '#090F1F', '#FACC15');
      const bx = 40 + Math.abs(((now / 7) % 480) - 240);
      const by = 108 + Math.round(Math.sin(now * 0.006) * 36);
      ctx.strokeStyle = 'rgba(148,163,184,.4)'; ctx.setLineDash([5, 5]);
      ctx.beginPath(); ctx.moveTo(160, 42); ctx.lineTo(160, 184); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = '#38BDF8'; ctx.fillRect(24, by - 16, 6, 32);
      ctx.fillStyle = '#E879F9'; ctx.fillRect(290, by - 16, 6, 32);
      ctx.fillStyle = '#FACC15'; ctx.fillRect(bx, by, 8, 8);
      T(160, 168, 10, '#94A3B8', 'CPU1 vs CPU2 · RETRO ARCADE PONG', 'center');
    } else if (chIdx === 5) {
      // CH06 AD: Spark Cola
      box(10, 36, 300, 154, 6, '#3B0D0C', '#FDE047');
      const pulse = 1 + Math.sin(phase * 1.6) * 0.06;
      box(130, 62, 60, 96, 10, '#EF4444', '#FDE047');
      ctx.fillStyle = '#FFF'; ctx.fillRect(130, 96, 60, 24);
      T(160, 103, 9, '#B91C1C', 'SPARK', 'center');
      for (let i = 0; i < 10; i++) {
        circ(40 + i * 26, 170 - ((now / 18 + i * 27) % 120), 3 * pulse, 'rgba(253,224,71,.7)');
      }
      T(160, 44, 10, '#FDE047', 'SPARK COLA · BUY 1 GET 1 FREE!', 'center');
      T(160, 168, 10, '#FFF', 'REFRESH YOUR SMART HOME!', 'center');
    } else if (chIdx === 6) {
      // CH07 SERIES: City Nights glowing skyline
      box(10, 36, 300, 154, 6, '#0D1333', '#60A5FA');
      circ(266, 66, 14, '#FEF08A');
      const hs = [70, 95, 58, 110, 82, 66, 102, 74, 88];
      hs.forEach((h, i) => {
        const x = 16 + i * 32;
        ctx.fillStyle = '#1E293B'; ctx.fillRect(x, 188 - h, 26, h);
        for (let wy = 196 - h; wy < 180; wy += 12) {
          for (let wx = x + 4; wx < x + 22; wx += 9) {
            ctx.fillStyle = ((i + wy + Math.floor(now / 1400)) % 3 === 0) ? '#FACC15' : '#334155';
            ctx.fillRect(wx, wy, 5, 6);
          }
        }
      });
      T(18, 44, 10, '#93C5FD', 'CITY NIGHTS · EPISODE 42');
    } else if (chIdx === 7) {
      // CH08 DRAMA: K-Drama rainy farewell + umbrella + hearts
      box(10, 36, 300, 154, 6, '#230F29', '#F472B6');
      ctx.strokeStyle = 'rgba(147,197,253,.55)'; ctx.lineWidth = 1.2;
      for (let i = 0; i < 24; i++) {
        const rx = (i * 37 + now * 0.08) % 292 + 14;
        const ry = (i * 23 + now * 0.16) % 140 + 40;
        ctx.beginPath(); ctx.moveTo(rx, ry); ctx.lineTo(rx - 4, ry + 11); ctx.stroke();
      }
      // Umbrella silhouette
      ctx.fillStyle = '#F472B6'; ctx.beginPath(); ctx.arc(160, 118, 34, Math.PI, 0); ctx.fill();
      ctx.strokeStyle = '#FFF'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(160, 118); ctx.lineTo(160, 156); ctx.stroke();
      // Couple silhouettes
      circ(146, 134, 9, '#0F172A'); box(136, 144, 20, 34, 5, '#0F172A');
      circ(174, 136, 8, '#0F172A'); box(165, 145, 18, 33, 5, '#0F172A');
      // Floating heart
      const hy = 72 + Math.sin(phase) * 5;
      T(160, hy, 16, '#FB7185', '♥', 'center');
      T(160, 44, 10, '#FBCFE8', 'K-DRAMA · RAINY FAREWELL', 'center');
    } else if (chIdx === 9) {
      // CH10 DORAEMON
      box(10, 36, 300, 154, 6, '#0C4A6E', '#38BDF8');
      circ(160, 112, 46, '#0EA5E9', '#FFF');
      circ(160, 122, 36, '#FFF');
      circ(146, 94, 10, '#FFF', '#0F172A'); circ(174, 94, 10, '#FFF', '#0F172A');
      circ(148, 94, 3.5, '#0F172A'); circ(172, 94, 3.5, '#0F172A');
      circ(160, 108, 7, '#EF4444');
      ctx.strokeStyle = '#0F172A'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(160, 115); ctx.lineTo(160, 136); ctx.stroke();
      ctx.beginPath(); ctx.arc(160, 122, 22, 0.25, Math.PI - 0.25); ctx.stroke();
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath(); ctx.moveTo(132, 120 + i * 7); ctx.lineTo(110, 116 + i * 9); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(188, 120 + i * 7); ctx.lineTo(210, 116 + i * 9); ctx.stroke();
      }
      box(126, 152, 68, 9, 4, '#EF4444');
      circ(160, 160, 8, '#FACC15', '#B45309');
      T(160, 44, 10, '#FDE047', 'DORAEMON TV · 4D POCKET FUN', 'center');
    } else if (chIdx === 10) {
      // CH11 PIKACHU
      box(10, 36, 300, 154, 6, '#0B1B40', '#FACC15');
      // Ears
      ctx.fillStyle = '#FACC15';
      ctx.beginPath(); ctx.moveTo(126, 86); ctx.lineTo(106, 46); ctx.lineTo(144, 76); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(194, 86); ctx.lineTo(214, 46); ctx.lineTo(176, 76); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#0F172A';
      ctx.beginPath(); ctx.moveTo(113, 60); ctx.lineTo(106, 46); ctx.lineTo(122, 57); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(207, 60); ctx.lineTo(214, 46); ctx.lineTo(198, 57); ctx.closePath(); ctx.fill();
      // Face
      circ(160, 120, 44, '#FACC15', '#CA8A04');
      circ(142, 112, 6, '#0F172A'); circ(178, 112, 6, '#0F172A');
      circ(144, 110, 2, '#FFF'); circ(180, 110, 2, '#FFF');
      circ(128, 128, 9, '#EF4444'); circ(192, 128, 9, '#EF4444');
      ctx.strokeStyle = '#0F172A'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(152, 126, 7, 0.1, Math.PI - 0.1); ctx.stroke();
      ctx.beginPath(); ctx.arc(168, 126, 7, 0.1, Math.PI - 0.1); ctx.stroke();
      // Lightning bolt
      if (Math.floor(now / 350) % 2 === 0) {
        T(60, 92, 24, '#FDE047', '⚡', 'center');
        T(260, 92, 24, '#FDE047', '⚡', 'center');
      }
      T(160, 170, 10, '#FDE047', 'PIKACHU SHOW · PIKA-PIKA!', 'center');
    } else if (chIdx === 12) {
      // CH13 WEATHER: Ho Chi Minh City outdoor weather
      box(10, 36, 300, 154, 6, '#0B2545', '#38BDF8');
      const isRainy = isNum(s.out_rain) && s.out_rain > 25;
      circ(86, 102, 28, isRainy ? '#94A3B8' : '#FACC15');
      if (isRainy) {
        for (let i = 0; i < 10; i++) {
          ctx.strokeStyle = '#38BDF8'; ctx.lineWidth = 1.5;
          const rx = 56 + i * 20, ry = 136 + ((now / 15 + i * 11) % 36);
          ctx.beginPath(); ctx.moveTo(rx, ry); ctx.lineTo(rx - 3, ry + 9); ctx.stroke();
        }
      }
      T(136, 62, 11, '#93C5FD', 'HO CHI MINH CITY');
      T(136, 86, 28, '#FFF', isNum(s.out_temp) ? `${s.out_temp.toFixed(1)}°C` : '31.4°C');
      T(136, 128, 12, isRainy ? '#38BDF8' : '#FDE047', isNum(s.out_rain) && s.out_rain >= 0 ? (isRainy ? `RAIN ${s.out_rain}%` : `CLEAR · ${s.out_rain}%`) : 'CLEAR / SUNNY');
      T(136, 154, 9, '#CBD5E1', `Indoor Light ${fmtInt(s.light)}% | Air ${fmtInt(s.air)}%`);
    } else {
      // CH12 SHOPPING
      box(10, 36, 300, 154, 6, '#2E0922', '#F472B6');
      box(40, 74, 106, 86, 8, '#FDF2F8', '#F472B6');
      T(93, 98, 22, '#DB2777', '50%', 'center');
      T(93, 128, 11, '#9D174D', 'MEGA OFF', 'center');
      T(224, 82, 12, '#FDE047', 'SMART HOME', 'center');
      T(224, 104, 10, '#FFF', 'ESP32-S3 KIT', 'center');
      box(176, 126, 96, 26, 6, '#EF4444');
      T(224, 134, 10, '#FFF', 'ORDER NOW!', 'center');
      T(160, 44, 10, '#FBCFE8', 'HOME SHOPPING 24/7 · MEGA SALE', 'center');
    }
    if (musicSync) {
      box(202, 42, 100, 18, 4, '#0F172A', '#38BDF8');
      T(252, 47, 9, '#38BDF8', 'LED-MUSIC SYNC', 'center');
    }
  }

  function drawTft() {
    const ctx = app.tftCtx;
    if (!ctx || app.view !== 'workspace') return;
    const now = Date.now(), s = app.state;
    const rr = window.SmartCharts.roundRect;
    const T = (x, y, sz, col, text, al) => { ctx.font = `${sz}px Consolas, monospace`; ctx.fillStyle = col; ctx.textAlign = al || 'left'; ctx.textBaseline = 'top'; ctx.fillText(text, x, y); };
    const box = (x, y, w, h, r, fill, stroke) => { rr(ctx, x, y, w, h, r); if (fill) { ctx.fillStyle = fill; ctx.fill(); } if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 1; ctx.stroke(); } };
    const circ = (x, y, r, fill, stroke) => { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); if (fill) { ctx.fillStyle = fill; ctx.fill(); } if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 1; ctx.stroke(); } };

    ctx.fillStyle = '#0B1120'; ctx.fillRect(0, 0, 320, 240);
    if (!app.hasState) {
      T(160, 90, 15, '#94A3B8', 'LIVING ROOM DISPLAY', 'center');
      T(160, 118, 11, '#64748B', 'Tap Connect to view display & Smart TV', 'center');
      return;
    }
    const d = new Date(), hm = `${pad2(d.getHours())}:${pad2(d.getMinutes())}`, full = `${hm}:${pad2(d.getSeconds())}`;
    const ch = TV_CHANNELS[vt.ch] || TV_CHANNELS[0];
    const musicSync = isTvMusicSync(s);

    if (vt.tv) {
      ctx.strokeStyle = '#334155'; rr(ctx, 2, 2, 316, 236, 8); ctx.stroke();
      ctx.fillStyle = '#0F172A'; ctx.fillRect(8, 8, 304, 24);
      circ(18, 20, 4, '#EF4444'); T(28, 15, 10, '#FFF', `${ch.tag} (${pad2(vt.ch + 1)}/13)`);
      T(308, 15, 10, '#38BDF8', full, 'right');

      if (s.alarm) {
        box(16, 46, 288, 134, 8, Math.floor(now / 400) % 2 ? '#E11D48' : '#7F1D1D');
        T(160, 64, 18, '#FDE047', 'BREAKING ALERT!', 'center');
        T(160, 106, 13, '#FFF', alarmCause(s).slice(0, 30), 'center');
        T(160, 144, 10, '#FECDD3', 'Tap Mute or press OK to silence', 'center');
      } else {
        drawTvScene(ctx, vt.ch, now, s, musicSync, T, box, circ);
      }

      ctx.fillStyle = '#1D4ED8'; ctx.fillRect(8, 194, 304, 24);
      const n3Txt = !s.n3_on ? 'OFF' : (s.n3_gasAlarm ? 'GAS!' : fmt(s.n3_temp) + 'C');
      const n2Txt = !s.n2_on ? 'OFF' : fmt(s.n2_temp) + 'C';
      const n4Txt = !s.n4_on ? 'OFF' : (s.n4_alert ? 'ALERT!' : s.n4_open ? 'OPEN' : 'LOCKED');
      const ticker = `M1: L${fmtInt(s.light)}% A${fmtInt(s.air)}% | N3: ${n3Txt} | N2: ${n2Txt} | N4: ${n4Txt}${musicSync ? ' [LED SYNC]' : ''}`;
      vt.tickX -= 2.6;
      if (vt.tickX < -ticker.length * 6) vt.tickX = 252;
      ctx.save();
      ctx.beginPath(); ctx.rect(56, 194, 252, 24); ctx.clip();
      T(56 + vt.tickX, 201, 10, '#FFF', ticker);
      ctx.restore();
      ctx.fillStyle = '#EF4444'; ctx.fillRect(10, 196, 42, 20); T(31, 201, 10, '#FFF', 'LIVE', 'center');
      T(160, 225, 9, '#94A3B8', 'SMART TV · Synced Live', 'center');
      return;
    }

    // Full-screen alarm overlay matching phongkhach.ino drawAlarmScreen()
    if (s.alarm) {
      const blink = Math.floor(now / 400) % 2 === 0;
      ctx.fillStyle = blink ? '#7F1D1D' : '#450A0A'; ctx.fillRect(0, 0, 320, 240);
      ctx.fillStyle = blink ? '#EF4444' : '#B91C1C'; ctx.fillRect(0, 0, 320, 38);
      T(160, 12, 16, '#FDE047', 'SYSTEM ALARM!', 'center');
      box(14, 52, 292, 132, 6, '#3B0707', '#F87171');
      T(160, 82, 15, '#FFF', alarmCause(s).slice(0, 28), 'center');
      T(160, 118, 11, '#38BDF8', `Light ${fmtInt(s.light)}% | Air ${fmtInt(s.air)}%`, 'center');
      box(12, 194, 296, 36, 6, s.muted ? '#1E293B' : '#DC2626', s.muted ? '#FB923C' : '#FDE047');
      T(160, 207, 10, s.muted ? '#FB923C' : '#FDE047', s.muted ? 'SIREN MUTED | WAITING SAFE STATE...' : 'SIREN ON | PRESS ANY BUTTON TO MUTE', 'center');
      return;
    }

    // 5-page Living Room display menu
    ctx.fillStyle = '#0F294A'; ctx.fillRect(0, 0, 320, 32);
    T(10, 9, 13, '#FFF', 'LIVING ROOM HUB'); T(222, 9, 13, '#38BDF8', hm);
    T(312, 11, 10, '#4ADE80', `${vt.page + 1}/5`, 'right');

    if (vt.page === 0) {
      box(10, 38, 300, 74, 6, '#16263F', '#0EA5E9');
      T(20, 46, 26, '#FFF', full);
      T(20, 78, 10, '#6EE7B7', `MODE: ${s.mode.toUpperCase()}  |  LED: ${s.ledMode} (${s.ledCount}/10)`);
      box(212, 46, 90, 20, 4, s.mode === 'auto' ? '#065F46' : '#6B21A8');
      T(257, 51, 10, '#FFF', s.mode === 'auto' ? 'AUTO' : 'MANUAL', 'center');
      box(212, 74, 90, 20, 4, '#0284C7');
      T(257, 79, 9, '#FDE047', `TV: CH${pad2(vt.ch + 1)}`, 'center');
      T(12, 118, 9, '#38BDF8', 'CONNECTED ROOMS');
      const slaves = [
        ['KITCHEN', s.n3_on, s.n3_gasAlarm || s.n3_tempAlarm, '#FB923C', s.n3_on ? `${fmt(s.n3_temp)}C G:${fmtInt(s.n3_gas)}` : 'Node 3'],
        ['BEDROOM', s.n2_on, s.n2_alert || s.n2_ring, '#C084FC', s.n2_on ? `${fmt(s.n2_temp)}C ${fmtInt(s.n2_hum)}%` : 'Node 2'],
        ['DOOR', s.n4_on, s.n4_alert, '#22D3EE', s.n4_on ? (s.n4_alert ? 'ALERT!' : s.n4_open ? 'OPEN' : 'LOCKED') : 'Node 4']
      ];
      slaves.forEach(([nm, on, al, col, sub], i) => {
        const x = 8 + i * 104;
        box(x, 134, 96, 80, 6, '#16263F', al ? '#EF4444' : on ? col : '#475569');
        T(x + 48, 144, 10, col, nm, 'center');
        T(x + 48, 166, 10, al ? '#EF4444' : on ? '#4ADE80' : '#F87171', al ? 'ALERT!' : on ? 'ONLINE' : 'OFFLINE', 'center');
        T(x + 48, 190, 9, '#CBD5E1', sub, 'center');
      });
    } else if (vt.page === 1) {
      box(10, 38, 300, 22, 4, s.mode === 'auto' ? '#065F46' : '#6B21A8');
      T(18, 44, 10, '#FFF', s.mode === 'auto' ? 'LIVING (M1) - AUTO' : 'LIVING (M1) - MANUAL');
      T(298, 44, 9, '#FDE047', '[OK: SWITCH]', 'right');
      const bars = [
        ['LIGHT (LDR)', fmtInt(s.light) + '%', clamp(s.light || 0, 0, 100), '#FACC15'],
        ['AIR (MQ-135)', fmtInt(s.air) + '%', clamp(s.air || 0, 0, 100), s.airLevel === 2 ? '#EF4444' : s.airLevel === 1 ? '#F59E0B' : '#4ADE80'],
        ['VIB (SW-420)', ['QUIET', 'LIGHT VIB', 'STRONG!'][s.vibLevel || 0], (s.vibLevel || 0) * 50, s.vibLevel === 2 ? '#EF4444' : s.vibLevel === 1 ? '#FACC15' : '#4ADE80']
      ];
      bars.forEach(([lbl, val, pct, col], i) => {
        const y = 66 + i * 50;
        box(10, y, 300, 44, 6, '#16263F', col);
        T(18, y + 8, 9, '#CBD5E1', lbl);
        T(18, y + 23, 13, col, val);
        box(130, y + 24, 168, 10, 4, '#0F172A');
        if (pct > 0) box(130, y + 24, Math.round(168 * pct / 100), 10, 4, col);
      });
    } else if (vt.page === 2) {
      T(12, 38, 10, '#38BDF8', 'LIVING LED CONTROL [OK]');
      T(308, 38, 10, s.mode === 'auto' ? '#4ADE80' : '#E879F9', s.mode === 'auto' ? '[AUTO]' : '[MANUAL]', 'right');
      LED_NAMES.forEach((nm, m) => {
        const sel = s.mode === 'manual' && s.ledMode === nm;
        box(10, 56 + m * 23, 300, 19, 4, sel ? '#0369A1' : '#16263F', sel ? '#38BDF8' : '#334155');
        T(18, 61 + m * 23, 10, sel ? '#FDE047' : '#CBD5E1', `${sel ? '>' : ' '} ${m + 1}. ${nm}`);
        if (sel) T(300, 61 + m * 23, 9, '#4ADE80', '[ACTIVE]', 'right');
      });
      box(10, 178, 300, 34, 6, '#16263F', '#334155');
      const px = ledPixels(s, now);
      for (let i = 0; i < 10; i++) circ(28 + i * 29, 195, 9, px[i] || '#334155', '#64748B');
    } else if (vt.page === 3) {
      box(10, 38, 300, 20, 4, s.n3_gasAlarm || s.n3_tempAlarm ? '#7F1D1D' : '#431407', '#FB923C');
      T(18, 43, 10, '#FDE047', 'KITCHEN (NODE 3 - SLAVE)');
      T(300, 43, 9, s.n3_on ? '#4ADE80' : '#EF4444', s.n3_on ? '[ONLINE]' : '[OFFLINE]', 'right');
      const q = [
        [10, 64, '#FB923C', 'TEMP & HUM', s.n3_on ? `${fmt(s.n3_temp)} C` : '--', s.n3_on ? `Hum: ${fmtInt(s.n3_hum)}%` : 'Waiting N3'],
        [164, 64, '#EF4444', 'GAS (MQ-2)', s.n3_on ? fmtInt(s.n3_gas) : '--', s.n3_gasAlarm ? 'GAS LEAK!' : 'Safe'],
        [10, 140, '#FACC15', 'LIGHT & LED', s.n3_on ? `${fmtInt(s.n3_lux)} lx` : '--', `LED: ${s.n3_light ? 'ON' : 'OFF'}`],
        [164, 140, '#22D3EE', 'PIR & FAN', s.n3_pir ? 'MOTION' : 'QUIET', `Fan: ${s.n3_fan ? 'ON' : 'OFF'}`]
      ];
      q.forEach(([x, y, col, lbl, v, sub]) => {
        box(x, y, 146, 70, 6, '#16263F', col);
        T(x + 10, y + 8, 9, col, lbl);
        T(x + 10, y + 28, 16, '#FFF', v);
        T(x + 10, y + 52, 9, '#CBD5E1', sub);
      });
    } else {
      box(10, 40, 300, 82, 6, '#16263F', '#C084FC');
      T(18, 48, 10, '#FDE047', 'BEDROOM (NODE 2 - SLAVE)');
      T(300, 48, 9, s.n2_on ? '#4ADE80' : '#EF4444', s.n2_on ? '[ONLINE]' : '[OFFLINE]', 'right');
      T(18, 70, 16, '#FFF', s.n2_on ? `${fmt(s.n2_temp)}C  H:${fmtInt(s.n2_hum)}%` : 'OFFLINE');
      T(18, 98, 10, '#CBD5E1', s.n2_on ? `Light: ${s.n2_dark ? 'DARK' : 'BRIGHT'} | ${BED_ALERT_NAMES[s.n2_alert] || 'Normal'}` : 'Waiting Node 2...');

      box(10, 130, 300, 82, 6, '#16263F', '#22D3EE');
      T(18, 138, 10, '#FDE047', 'FRONT DOOR (NODE 4 - SLAVE)');
      T(300, 138, 9, s.n4_on ? '#4ADE80' : '#EF4444', s.n4_on ? '[ONLINE]' : '[OFFLINE]', 'right');
      T(18, 160, 16, s.n4_alert ? '#EF4444' : s.n4_open ? '#4ADE80' : '#38BDF8', s.n4_on ? (s.n4_alert ? 'ACCESS DENIED!' : s.n4_open ? 'DOOR: OPEN' : 'DOOR: LOCKED') : 'OFFLINE');
      T(18, 188, 10, '#CBD5E1', s.n4_on ? `Auth: ${s.n4_auth || 'IDLE'} | Fails: ${s.n4_fails || 0}` : 'Waiting Node 4...');
    }
    T(10, 224, 9, s.alarm ? '#EF4444' : '#4ADE80', s.alarm ? (s.muted ? 'ALARM(MUTE)' : 'ALARM!') : 'Normal');
    const rightFoot = vt.page === 0 ? '[OK: TV]' : vt.page === 1 ? '[OK: MODE]' : vt.page === 2 ? '[OK: LED]' : '[OK: HOME]';
    T(310, 224, 9, '#93C5FD', rightFoot, 'right');
  }

  // ============================ DRAG & DROP ============================
  function flip(mutate) {
    const grid = $('#widget-grid'), cards = $$('.widget-card', grid).filter((c) => !c.hidden);
    const first = new Map(cards.map((c) => [c, c.getBoundingClientRect()]));
    mutate();
    cards.forEach((c) => {
      const a = first.get(c), b = c.getBoundingClientRect(), dx = a.left - b.left, dy = a.top - b.top;
      if (!dx && !dy) return;
      c.style.transition = 'none'; c.style.transform = `translate(${dx}px, ${dy}px)`;
      requestAnimationFrame(() => requestAnimationFrame(() => { c.style.transition = 'transform 260ms cubic-bezier(.22,1,.36,1)'; c.style.transform = ''; }));
    });
  }

  function initDrag() {
    const grid = $('#widget-grid');
    let drag = null, lastTarget = null, lastSwap = 0;
    grid.addEventListener('pointerdown', (e) => {
      const h = e.target.closest('.widget-drag-handle');
      if (!h || e.button > 0) return;
      e.preventDefault();
      drag = h.closest('.widget-card');
      drag.classList.add('dragging');
      document.body.classList.add('is-dragging');
    });
    window.addEventListener('pointermove', (e) => {
      if (!drag) return;
      e.preventDefault();
      const el = document.elementFromPoint(e.clientX, e.clientY), target = el && el.closest('.widget-card');
      if (!target || target === drag || target.parentElement !== grid) { lastTarget = null; return; }
      const t = performance.now();
      if (target === lastTarget && t - lastSwap < 360) return;
      const cards = Array.from(grid.children);
      flip(() => { if (cards.indexOf(drag) < cards.indexOf(target)) target.after(drag); else target.before(drag); });
      lastTarget = target; lastSwap = t;
    }, { passive: false });
    const end = () => {
      if (!drag) return;
      drag.classList.remove('dragging');
      document.body.classList.remove('is-dragging');
      drag = null; lastTarget = null;
      syncOrderFromDom();
    };
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
    grid.addEventListener('keydown', (e) => {
      const h = e.target.closest('.widget-drag-handle');
      if (!h) return;
      const card = h.closest('.widget-card');
      let sib = null;
      if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { sib = card.previousElementSibling; while (sib && sib.hidden) sib = sib.previousElementSibling; if (sib) { e.preventDefault(); flip(() => sib.before(card)); } }
      else if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { sib = card.nextElementSibling; while (sib && sib.hidden) sib = sib.nextElementSibling; if (sib) { e.preventDefault(); flip(() => sib.after(card)); } }
      if (sib) { h.focus(); syncOrderFromDom(); }
    });
  }

  function syncOrderFromDom() {
    if (!app.home) return;
    const map = new Map(app.home.widgets.map((w) => [w.uid, w]));
    app.home.widgets = $$('#widget-grid .widget-card').map((c) => map.get(c.dataset.uid)).filter(Boolean);
    persistWidgets();
  }

  // ============================ EVENTS ============================
  function bindEvents() {
    document.addEventListener('pointerdown', (e) => {
      const btn = e.target.closest('.btn');
      if (!btn) return;
      const r = btn.getBoundingClientRect(), d = Math.max(r.width, r.height);
      const w = document.createElement('span');
      w.className = 'ripple-wave'; w.style.width = w.style.height = d + 'px';
      w.style.left = (e.clientX - r.left - d / 2) + 'px'; w.style.top = (e.clientY - r.top - d / 2) + 'px';
      btn.appendChild(w); setTimeout(() => w.remove(), 500);
    });

    $$('.auth-tab').forEach((b) => b.addEventListener('click', () => setAuthTab(b.dataset.authTab)));
    $('#go-register').addEventListener('click', () => setAuthTab('register'));
    $('#go-login').addEventListener('click', () => setAuthTab('login'));
    $('#form-login').addEventListener('submit', handleLogin);
    $('#form-register').addEventListener('submit', handleRegister);
    $('#btn-signout').addEventListener('click', signOut);

    $('#btn-back-homes').addEventListener('click', () => openHomeHub('/homes'));
    $('#btn-open-mac-modal').addEventListener('click', () => openMacModal(null));
    $('#btn-devices-pill').addEventListener('click', () => openMacModal(null));
    $('#btn-empty-mac').addEventListener('click', () => openMacModal(null));
    $('#btn-open-widget-modal').addEventListener('click', openWidgetModal);
    $('#btn-empty-widget').addEventListener('click', openWidgetModal);
    $('#btn-open-conn-modal').addEventListener('click', openConnModal);
    $('#btn-banner-conn').addEventListener('click', openConnModal);
    $('#btn-conn-status').addEventListener('click', openConnModal);

    // Filter tabs
    $$('.ftab').forEach((tab) => tab.addEventListener('click', () => {
      app.filter = tab.dataset.filter;
      $$('.ftab').forEach((t) => t.classList.toggle('is-active', t === tab));
      renderWidgets();
    }));

    $$('[data-close-modal]').forEach((b) => b.addEventListener('click', () => { $('#' + b.dataset.closeModal).hidden = true; }));
    $$('.modal').forEach((m) => m.addEventListener('click', (e) => { if (e.target === m) m.hidden = true; }));
    $('#btn-close-bind').addEventListener('click', () => { $('#custom-bind-panel').hidden = true; });

    $('#btn-add-field-row').addEventListener('click', () => addMacFieldRow({}));
    $('#btn-cancel-mac-edit').addEventListener('click', resetMacForm);
    $('#mac-form').addEventListener('submit', saveMacDevice);

    $('#btn-copy-access').addEventListener('click', () => {
      if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText($('#c-access-url').value);
      toast('Home link copied!', 'ok');
    });
    $$('.mode-card').forEach((b) => b.addEventListener('click', () => setServerConn(b.dataset.connect)));

    $$('#sim-bar .chip').forEach((c) => c.addEventListener('click', async () => {
      if (app.conn !== 'sim') return;
      $$('#sim-bar .chip').forEach((x) => x.classList.toggle('is-active', x === c && c.dataset.scenario !== 'calm'));
      try {
        const data = await api('POST', `/api/homes/${app.home.id}/scenario`, { scenario: c.dataset.scenario });
        applyRuntimeSnapshot(data.runtime, false);
        refreshWidgetValues();
      } catch (ex) { toast(ex.message, 'warn'); }
    }));

    document.addEventListener('click', async (e) => {
      const cmdBtn = e.target.closest('[data-cmd]');
      if (cmdBtn) { sendCmd(cmdBtn.dataset.cmd, cmdBtn.dataset.val); return; }
      const pubBtn = e.target.closest('[data-custom-pub]');
      if (pubBtn) { sendCmd('custom', '', pubBtn.dataset.customPub, pubBtn.dataset.payload); return; }
      const scBtn = e.target.closest('[data-scene]');
      if (scBtn) { applyScene(scBtn.dataset.scene); return; }
      const vb = e.target.closest('[data-vbtn]');
      if (vb) { vPress(Number(vb.dataset.vbtn)); return; }
      if (e.target.closest('[data-tv-toggle]')) { sendCmd('tv', 'toggle'); return; }
      if (e.target.closest('[data-tv-next]')) { sendCmd('tv_ch', 'random'); return; }
      const sw = e.target.closest('[data-swatch]');
      if (sw) { sendCmd('led_color', sw.dataset.swatch); return; }
      const rsz = e.target.closest('[data-resize]');
      if (rsz && app.home) {
        const w = app.home.widgets.find((x) => x.uid === rsz.dataset.resize);
        if (w) { w.span = (w.span % 3) + 1; persistWidgets(); flip(() => renderWidgets()); }
        return;
      }
      const delW = e.target.closest('[data-remove-w]');
      if (delW && app.home) {
        app.home.widgets = app.home.widgets.filter((x) => x.uid !== delW.dataset.removeW);
        await persistWidgets(); renderWidgets(); toast('Card removed.', 'info');
        return;
      }
      const bTab = e.target.closest('[data-bed-tab]');
      if (bTab) {
        app.bedTab = bTab.dataset.bedTab;
        const card = bTab.closest('.widget-body');
        if (card) {
          $$('[data-bed-tab]', card).forEach((t) => t.classList.toggle('is-active', t.dataset.bedTab === app.bedTab));
          $$('[data-bed-pane]', card).forEach((p) => { p.hidden = p.dataset.bedPane !== app.bedTab; });
        }
        return;
      }
      const bCmd = e.target.closest('[data-bed-cmd]');
      if (bCmd) {
        sendBedroomCmd(bCmd.dataset.bedCmd, bCmd.dataset.bedVal);
        return;
      }
      if (e.target.closest('[data-bed-demo]')) { loadBedroomDemoMelody(); return; }
      if (e.target.closest('[data-bed-play]')) { toggleBedroomAudio(); return; }
      if (e.target.closest('[data-bed-stop]')) { stopBedroomAudio(); return; }
      if (e.target.closest('[data-bed-download]')) { downloadBedroomAudio(); return; }
      if (e.target.closest('[data-bs-save]')) { saveBedroomSettingsFromUI(e.target.closest('.widget-body')); return; }
      const seekEl = e.target.closest('[data-bed-seek]');
      if (seekEl && app.bedAudio.el && app.bedAudio.dur > 0) {
        const r = seekEl.getBoundingClientRect();
        const frac = clamp((e.clientX - r.left) / Math.max(1, r.width), 0, 1);
        app.bedAudio.el.currentTime = frac * app.bedAudio.dur;
        app.bedAudio.cur = app.bedAudio.el.currentTime;
        updateBedroomAudioUI();
        return;
      }
      if (e.target.closest('#btn-alarm-mute')) { sendCmd('mute', '1'); return; }
      if (e.target.closest('[data-clear-log]') && app.home) { await api('DELETE', `/api/homes/${app.home.id}/logs`); app.eventLogs = []; renderLogs(); return; }
      const jp = e.target.closest('[data-json-pause]');
      if (jp) { app.jsonPaused = !app.jsonPaused; jp.innerHTML = app.jsonPaused ? iconHtml('play', 'ico-sm') + 'Resume' : iconHtml('pause', 'ico-sm') + 'Pause'; return; }
      const jc = e.target.closest('[data-json-copy]');
      if (jc) { const pre = $(`[data-json-pre="${jc.dataset.jsonCopy}"]`); if (pre && navigator.clipboard) navigator.clipboard.writeText(pre.textContent); toast('JSON copied!', 'ok'); return; }
      if (e.target.closest('[data-export-csv]')) exportCsv();
    });

    document.addEventListener('input', (e) => {
      if (e.target.matches('[data-bright-slider]')) {
        app.sliderBusy = true;
        $$('[data-bright-out]').forEach((o) => { o.textContent = e.target.value; });
      } else if (e.target.matches('[data-vol-slider]')) {
        app.sliderBusy = true;
        $$('[data-vol-out]').forEach((o) => { o.textContent = `${e.target.value}%`; });
      } else if (e.target.matches('[data-n2-br-slider]')) {
        app.sliderBusy = true;
        $$('[data-n2-br-out]').forEach((o) => { o.textContent = `${e.target.value}%`; });
      } else if (e.target.matches('[data-n2-vol-slider]')) {
        $$('[data-n2-vol-out]').forEach((o) => { o.textContent = `${e.target.value}%`; });
        if (app.bedAudio.el) app.bedAudio.el.volume = clamp(Number(e.target.value) / 100, 0, 1);
      }
    });
    document.addEventListener('change', (e) => {
      if (e.target.matches('[data-bright-slider]')) { app.sliderBusy = false; sendCmd('led_bright', e.target.value); }
      else if (e.target.matches('[data-vol-slider]')) { app.sliderBusy = false; sendCmd('vol', e.target.value); }
      else if (e.target.matches('[data-n2-br-slider]')) { app.sliderBusy = false; sendBedroomCmd('br', e.target.value); }
      else if (e.target.matches('[data-n2-vol-slider]')) { sendBedroomCmd('vol', e.target.value); }
      else if (e.target.matches('[data-bed-target]')) {
        app.bedAudio.target = e.target.value;
        $$('[data-bed-url]').forEach((inp) => { inp.hidden = e.target.value !== 'lan'; });
        $$('[data-bs-push]').forEach((cb) => { cb.checked = e.target.value === 'lan'; });
        app.bedAudio.status = e.target.value === 'lan' ? 'Ready to stream 44.1 kHz PCM to Bedroom Speaker' : 'Ready for browser preview';
        updateBedroomAudioUI();
      } else if (e.target.matches('[data-bed-url]')) {
        app.bedSettings.node2Url = e.target.value.trim() || 'http://phongngu.local';
        $$('[data-bed-open-local]').forEach((a) => { a.href = app.bedSettings.node2Url; });
      } else if (e.target.matches('[data-bed-file]')) {
        const f = e.target.files && e.target.files[0];
        if (f) handleBedroomFileSelect(f);
      }
      else if (e.target.matches('[data-tv-ch-select]')) sendCmd('tv_ch', e.target.value);
      else if (e.target.matches('[data-color-picker]')) sendCmd('led_color', e.target.value.toUpperCase());
      else if (e.target.matches('[data-json-mac]')) {
        const w = app.home.widgets.find((x) => x.uid === e.target.dataset.jsonMac);
        if (w) { w.config.macId = e.target.value; persistWidgets(); refreshWidgetValues(); }
      } else if (e.target.matches('[data-lc-series]') || e.target.matches('[data-lc-win]')) {
        const card = e.target.closest('.widget-card');
        const inst = card && app.chartInstances.get(card.dataset.uid);
        if (inst && e.target.matches('[data-lc-series]')) {
          const s = inst.o.series.find((x) => x.key === e.target.dataset.lcSeries);
          if (s) s.visible = e.target.checked;
        }
        refreshWidgetValues();
      }
    });
  }

  // ============================ BEDROOM MUSIC, ALARM & LAN PROXY ============================
  function fmtSec(sec) {
    if (!isNum(sec) || sec < 0) return '0:00';
    const m = Math.floor(sec / 60), s = Math.floor(sec % 60);
    return `${m}:${pad2(s)}`;
  }

  async function loadBedroomSettings() {
    if (!app.home) return;
    try {
      const data = await api('GET', `/api/homes/${app.home.id}/bedroom/settings`);
      if (data.settings) app.bedSettings = Object.assign({}, app.bedSettings, data.settings);
    } catch (e) { /* keep defaults */ }
  }

  async function sendBedroomCmd(key, val) {
    if (!app.home) return;
    try {
      const payload = { key, value: String(val) };
      if (app.bedAudio.target === 'lan') payload.node2Url = app.bedSettings.node2Url;
      const data = await api('POST', `/api/homes/${app.home.id}/bedroom/node2/cmd`, payload);
      if (data.settings) app.bedSettings = Object.assign({}, app.bedSettings, data.settings);
      if (data.node2Error) toast(data.node2Error, 'warn', 2600);
      else if (data.mqttPublished) toast(`Sent to Bedroom via MQTT (${key})`, 'ok', 1500);
      else toast(`Bedroom updated (${key})`, 'ok', 1400);
      refreshWidgetValues();
    } catch (ex) { toast(ex.message, 'danger'); }
  }

  async function saveBedroomSettingsFromUI(body) {
    if (!body || !app.home) return;
    const tVal = ($('[data-bs-time]', body)?.value || '07:00').split(':');
    const push = !!($('[data-bs-push]', body)?.checked);
    const note = $('[data-bs-status]', body);
    const urlInput = $('[data-bed-url]');
    const req = {
      node2Url: (urlInput?.value || app.bedSettings.node2Url || 'http://phongngu.local').trim(),
      alarmEn: !!($('[data-bs-ae]', body)?.checked),
      alarmH: clamp(parseInt(tVal[0], 10) || 0, 0, 23),
      alarmM: clamp(parseInt(tVal[1], 10) || 0, 0, 59),
      nightFrom: clamp(parseInt($('[data-bs-nf]', body)?.value, 10) || 22, 0, 23),
      nightTo: clamp(parseInt($('[data-bs-nt]', body)?.value, 10) || 6, 0, 23),
      tempMin: parseFloat($('[data-bs-tn]', body)?.value) || 18,
      tempMax: parseFloat($('[data-bs-tx]', body)?.value) || 36,
      humMin: parseFloat($('[data-bs-hn]', body)?.value) || 30,
      humMax: parseFloat($('[data-bs-hx]', body)?.value) || 70,
      volume: app.bedSettings.volume,
      led1: !!app.bedSettings.led1,
      led1Br: app.bedSettings.led1Br,
      led2Mode: app.bedSettings.led2Mode,
      away: !!app.bedSettings.away,
      pushToNode2: push
    };
    try {
      const data = await api('PUT', `/api/homes/${app.home.id}/bedroom/settings`, req);
      app.bedSettings = Object.assign({}, app.bedSettings, data.settings);
      if (note) {
        note.textContent = data.node2Synced
          ? 'Saved and synced to Bedroom speaker (LAN).'
          : data.mqttSynced
            ? (data.node2Error ? 'Saved and sent via MQTT (LAN unreachable from cloud).' : 'Saved and sent to Bedroom via MQTT.')
            : (push ? (data.node2Error || 'Saved locally.') : 'Saved successfully.');
      }
      toast(
        data.node2Synced ? 'Saved & synced to Bedroom speaker!' : data.mqttSynced ? 'Saved & sent to Bedroom via MQTT!' : 'Bedroom settings saved!',
        (data.node2Error && !data.mqttSynced) ? 'warn' : 'ok'
      );
    } catch (ex) {
      if (note) note.textContent = ex.message;
      toast(ex.message, 'danger');
    }
  }

  function updateBedroomAudioUI() {
    const ba = app.bedAudio;
    $$('[data-bed-track-name]').forEach((el) => { el.textContent = ba.fileName; });
    $$('[data-bed-audio-status]').forEach((el) => { el.textContent = ba.status; });
    $$('[data-bed-vinyl]').forEach((el) => { el.classList.toggle('is-playing', !!(ba.playing || ba.streaming)); });
    $$('[data-bed-play]').forEach((el) => {
      const active = ba.playing || ba.streaming;
      el.innerHTML = `${iconHtml(active ? 'pause' : 'play', 'ico-sm')}${active ? 'Pause' : 'Play'}`;
    });
    $$('[data-bed-cur]').forEach((el) => { el.textContent = fmtSec(ba.cur); });
    $$('[data-bed-dur]').forEach((el) => { el.textContent = fmtSec(ba.dur); });
    $$('[data-bed-prog-bar]').forEach((el) => { el.style.width = `${ba.dur > 0 ? Math.min(100, (ba.cur / ba.dur) * 100) : 0}%`; });
  }

  function loadBedroomDemoMelody() {
    stopBedroomAudio();
    const ba = app.bedAudio;
    const sr = 44100;
    const notes = [523.25, 659.25, 783.99, 1046.50, 783.99, 659.25, 587.33, 523.25];
    const noteSec = 0.45;
    const total = Math.floor(sr * notes.length * noteSec);
    const pcm = new Int16Array(total);
    for (let i = 0; i < total; i++) {
      const idx = Math.min(notes.length - 1, Math.floor(i / (sr * noteSec)));
      const localT = (i - idx * sr * noteSec) / sr;
      const env = Math.min(1, localT * 40) * Math.exp(-localT * 4.5);
      const s = Math.sin(2 * Math.PI * notes[idx] * localT) * 0.72 + Math.sin(4 * Math.PI * notes[idx] * localT) * 0.18;
      pcm[i] = Math.round(clamp(s * env, -1, 1) * 0x7000);
    }
    const blob = encodeWavFromInt16(pcm, sr);
    if (ba.url) { try { URL.revokeObjectURL(ba.url); } catch (e) { /* ignore */ } }
    ba.file = new File([blob], 'bedroom_chime_demo.wav', { type: 'audio/wav' });
    ba.fileName = 'Bedroom Chime Demo (44.1 kHz)';
    ba.pcmBuffer = pcm;
    ba.url = URL.createObjectURL(blob);
    ba.el = new Audio(ba.url);
    ba.el.volume = clamp((app.bedSettings.volume || 70) / 100, 0, 1);
    ba.el.addEventListener('loadedmetadata', () => { ba.dur = ba.el.duration || (total / sr); updateBedroomAudioUI(); });
    ba.el.addEventListener('timeupdate', () => { ba.cur = ba.el.currentTime || 0; updateBedroomAudioUI(); });
    ba.el.addEventListener('ended', () => { ba.playing = false; ba.cur = 0; ba.status = 'Finished'; updateBedroomAudioUI(); });
    ba.dur = total / sr;
    ba.cur = 0;
    ba.status = 'Demo melody loaded — tap Play or WAV!';
    updateBedroomAudioUI();
    toast('Demo melody ready (44.1 kHz WAV)!', 'ok', 1800);
  }

  function handleBedroomFileSelect(file) {
    stopBedroomAudio();
    const ba = app.bedAudio;
    if (ba.url) { try { URL.revokeObjectURL(ba.url); } catch (e) { /* ignore */ } }
    ba.file = file;
    ba.fileName = file.name;
    ba.pcmBuffer = null;
    ba.url = URL.createObjectURL(file);
    ba.el = new Audio(ba.url);
    ba.el.volume = clamp((app.bedSettings.volume || 70) / 100, 0, 1);
    ba.el.addEventListener('loadedmetadata', () => { ba.dur = ba.el.duration || 0; ba.status = 'Ready to play or download'; updateBedroomAudioUI(); });
    ba.el.addEventListener('timeupdate', () => { ba.cur = ba.el.currentTime || 0; updateBedroomAudioUI(); });
    ba.el.addEventListener('ended', () => { ba.playing = false; ba.cur = 0; ba.status = 'Finished'; updateBedroomAudioUI(); });
    ba.status = 'Loading track...';
    updateBedroomAudioUI();
  }

  async function decodeToMono44100Int16(file) {
    const arr = await file.arrayBuffer();
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    const ac = new AudioCtx();
    const decoded = await ac.decodeAudioData(arr);
    await ac.close();
    const targetLen = Math.ceil(decoded.duration * 44100);
    const off = new OfflineAudioContext(1, targetLen, 44100);
    const src = off.createBufferSource();
    src.buffer = decoded;
    src.connect(off.destination);
    src.start(0);
    const rendered = await off.startRendering();
    const ch = rendered.getChannelData(0);
    const pcm = new Int16Array(ch.length);
    for (let i = 0; i < ch.length; i++) {
      const v = clamp(ch[i], -1, 1);
      pcm[i] = v < 0 ? v * 0x8000 : v * 0x7FFF;
    }
    return pcm;
  }

  function encodeWavFromInt16(pcm, sampleRate = 44100) {
    const buf = new ArrayBuffer(44 + pcm.byteLength);
    const view = new DataView(buf);
    const ws = (off, str) => { for (let i = 0; i < str.length; i++) view.setUint8(off + i, str.charCodeAt(i)); };
    ws(0, 'RIFF'); view.setUint32(4, 36 + pcm.byteLength, true); ws(8, 'WAVE');
    ws(12, 'fmt '); view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
    view.setUint32(24, sampleRate, true); view.setUint32(28, sampleRate * 2, true);
    view.setUint16(32, 2, true); view.setUint16(34, 16, true);
    ws(36, 'data'); view.setUint32(40, pcm.byteLength, true);
    new Uint8Array(buf, 44).set(new Uint8Array(pcm.buffer));
    return new Blob([buf], { type: 'audio/wav' });
  }

  async function toggleBedroomAudio() {
    const ba = app.bedAudio;
    if (!ba.file) { toast('Choose an audio file first.', 'warn'); return; }
    if (ba.target === 'lan') {
      if (ba.streaming) { ba.abort = true; ba.streaming = false; ba.status = 'Stream paused'; updateBedroomAudioUI(); return; }
      try {
        ba.abort = false; ba.streaming = true; ba.status = 'Converting to 44.1 kHz PCM...'; updateBedroomAudioUI();
        if (!ba.pcmBuffer) ba.pcmBuffer = await decodeToMono44100Int16(ba.file);
        ba.dur = ba.pcmBuffer.length / 44100;
        const bytes = new Uint8Array(ba.pcmBuffer.buffer);
        const chunkBytes = 16384;
        const urlParam = encodeURIComponent(app.bedSettings.node2Url || 'http://phongngu.local');
        for (let off = 0; off < bytes.length && !ba.abort; off += chunkBytes) {
          const slice = bytes.subarray(off, Math.min(off + chunkBytes, bytes.length));
          const res = await fetch(`/api/homes/${app.home.id}/bedroom/node2/audio?node2Url=${urlParam}`, {
            method: 'POST', credentials: 'same-origin',
            headers: { 'Content-Type': 'application/octet-stream' }, body: slice
          });
          if (!res.ok) {
            const err = await res.json().catch(() => ({}));
            throw new Error(err.detail || `Speaker stream failed (${res.status})`);
          }
          ba.cur = off / 88200;
          ba.status = `Streaming to speaker... ${Math.round((off / bytes.length) * 100)}%`;
          updateBedroomAudioUI();
        }
        ba.streaming = false;
        ba.status = ba.abort ? 'Stopped' : 'Stream finished';
        updateBedroomAudioUI();
      } catch (ex) {
        ba.streaming = false;
        ba.status = ex.message;
        toast(ex.message, 'warn', 3500);
        updateBedroomAudioUI();
      }
      return;
    }

    if (!ba.el) return;
    if (ba.playing) { ba.el.pause(); ba.playing = false; ba.status = 'Paused'; }
    else { await ba.el.play().catch(() => {}); ba.playing = true; ba.status = 'Playing in browser preview'; }
    updateBedroomAudioUI();
  }

  function stopBedroomAudio() {
    const ba = app.bedAudio;
    ba.abort = true; ba.streaming = false;
    if (ba.el) { ba.el.pause(); ba.el.currentTime = 0; }
    ba.playing = false; ba.cur = 0;
    if (ba.file) ba.status = 'Stopped';
    updateBedroomAudioUI();
  }

  async function downloadBedroomAudio() {
    const ba = app.bedAudio;
    if (!ba.file) { toast('Choose an audio file first to export WAV.', 'warn'); return; }
    try {
      ba.status = 'Preparing 44.1 kHz WAV...'; updateBedroomAudioUI();
      if (!ba.pcmBuffer) ba.pcmBuffer = await decodeToMono44100Int16(ba.file);
      const blob = encodeWavFromInt16(ba.pcmBuffer, 44100);
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      const baseName = (ba.fileName || 'bedroom_track').replace(/\.[^/.]+$/, '');
      a.download = `${baseName}_44k1_mono.wav`;
      document.body.appendChild(a); a.click();
      setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 600);
      ba.status = 'WAV downloaded!'; updateBedroomAudioUI();
      toast('Downloaded 44.1 kHz WAV file!', 'ok');
    } catch (ex) {
      ba.status = 'Download failed'; updateBedroomAudioUI();
      toast(ex.message, 'danger');
    }
  }

  function exportCsv() {
    if (!app.history.length) { toast('No data yet to export.', 'warn'); return; }
    const head = 'time,light_pct,air_pct,bedroom_temp_C,kitchen_temp_C,kitchen_hum_pct';
    const rows = app.history.map((r) => [new Date(r.t).toISOString(), r.base.light ?? '', r.base.air ?? '', r.base.n2_temp ?? '', r.base.n3_temp ?? '', r.base.n3_hum ?? ''].join(','));
    const blob = new Blob([head + '\n' + rows.join('\n')], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'smart_home_data.csv';
    document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }

  // ============================ BOOT ============================
  function injectStaticIcons() {
    $$('[data-ico]').forEach((el) => { el.innerHTML = iconHtml(el.dataset.ico, el.classList.contains('brand-logo') ? 'ico-lg' : ''); });
    $$('[data-badge]').forEach((el) => {
      const [name, tone, sz] = el.dataset.badge.split('|');
      el.outerHTML = iconBadge(name, tone, sz || '');
    });
  }

  async function init() {
    injectStaticIcons();
    initDrag();
    bindEvents();

    try {
      const h = await api('GET', '/api/health');
      const dbEl = $('#db-text');
      if (dbEl) dbEl.textContent = h.database === 'postgresql' ? 'PostgreSQL' : 'SQLite';
    } catch (e) { /* ignore */ }

    try {
      const me = await api('GET', '/api/auth/me');
      app.user = me.user;
      const m = location.pathname.match(/^\/homes\/([^/]+)$/);
      if (m) await openWorkspace(m[1], false);
      else await openHomeHub(null);
    } catch (e) {
      setView('auth', location.pathname === '/login' ? null : '/login');
    }

    requestAnimationFrame(ledLoop);
    let _lastStaticTft = 0;
    setInterval(() => {
      const now = Date.now();
      if (vt.tv || app.state.alarm || (now - _lastStaticTft) >= 500) {
        _lastStaticTft = now;
        drawTft();
      }
    }, 100);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
