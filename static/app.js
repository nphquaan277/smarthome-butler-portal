/*
 * static/app.js - Full-Stack Smart Home Butler Portal v2 (All-English)
 * Backed completely by FastAPI REST API (/api/*) + WebSocket (/ws/homes/{id}).
 * Zero localStorage dependence for accounts, homes, MAC devices, or telemetry.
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

  const LED_NAMES = ['OFF', 'WHITE', 'UV', '3S RGB', '10-COLOR'];
  const LED_LABEL = { 'OFF': 'Off', 'WHITE': 'White Light', 'UV': 'UV Purple', '3S RGB': '3s RGB Cycle', '10-COLOR': '10-Color Rainbow' };
  const CYCLE = ['#FF0000', '#FF7F00', '#FFFF00', '#00FF00', '#00FFFF', '#0000FF', '#FF00FF'];
  const RAINBOW = ['#FF0000', '#FF5500', '#FFAA00', '#FFFF00', '#66FF00', '#00FF00', '#00FFAA', '#00AAFF', '#0022FF', '#CC00FF'];
  const TV_TAGS = ['CH01 NEWS', 'CH02 CARTOON', 'CH03 MUSIC', 'CH04 COOKING', 'CH05 GAME'];
  const SERIES_COLORS = ['#4E84B2', '#C9706B', '#C99A3E', '#2E7D5B', '#8F5FB9'];

  const CATALOG = [
    { type: 'bar-chart', name: 'Multi-Metric Bar Chart', icon: 'barChart', span: 2, custom: false, desc: 'Compare normalized real-time numeric values across all declared MAC sensors.' },
    { type: 'donut-chart', name: 'Status Distribution Donut', icon: 'pieChart', span: 1, custom: false, desc: 'Pie/donut overview of healthy, warning, danger, and offline metrics.' },
    { type: 'heatmap', name: 'Threshold Activity Heatmap', icon: 'grid', span: 2, custom: false, desc: 'Color-coded time matrix revealing sensor stress spikes from blue to crimson.' },
    { type: 'raw-json', name: 'Live Raw JSON Monitor', icon: 'terminal', span: 1, custom: 'raw', desc: 'Inspect raw incoming JSON packets per MAC address with pause and copy.' },
    { type: 'custom-kpi', name: 'Metric KPI & Sparkline', icon: 'activity', span: 1, custom: 'single', desc: 'Pin any JSON field from any MAC with live value, min/max, and sparkline.' },
    { type: 'custom-gauge', name: 'Custom Radial Gauge', icon: 'gauge', span: 1, custom: 'single', desc: 'Bind any numeric JSON field from any MAC with warning/danger ticks.' },
    { type: 'custom-line', name: 'Custom Multi-Series Line Chart', icon: 'lineChart', span: 2, custom: 'multi', desc: 'Plot up to 4 selected JSON fields from one or multiple MAC boards together.' },
    { type: 'custom-control', name: 'Custom MQTT Switch / Trigger', icon: 'sliders', span: 1, custom: 'control', desc: 'Publish custom command payloads directly to any MAC command topic.' },
    { type: 'living-keypad', name: 'Living Room Keypad & Mode', icon: 'sliders', span: 1, custom: false, desc: 'AUTO/MANUAL switch, 3 virtual wall buttons (LEFT/OK/RIGHT), and quick chimes.' },
    { type: 'led-studio', name: '10-LED RGB Strip Studio', icon: 'bulb', span: 2, custom: false, desc: 'Live 10-pixel WS2813 visualizer, 5 modes, brightness slider, and color swatches.' },
    { type: 'living-gauges', name: 'Living Room Sensor Gauges', icon: 'sun', span: 1, custom: false, desc: 'LDR light gauge, MQ-135 air quality gauge, and SW-420 vibration level bars.' },
    { type: 'living-chart', name: 'Living Room Line Chart', icon: 'lineChart', span: 2, custom: false, desc: 'Real-time Light & MQ-135 chart with 40%/65% thresholds and CSV export.' },
    { type: 'climate-chart', name: 'Multi-Room Climate Chart', icon: 'thermometer', span: 2, custom: false, desc: 'Bedroom and Kitchen temperature and humidity telemetry over time.' },
    { type: 'kitchen-node', name: 'Kitchen Monitor (Node 3)', icon: 'flame', span: 1, custom: false, desc: 'Kitchen DHT20, BH1750 Lux, PIR Motion, MQ-2 gas ADC, and alarm controls.' },
    { type: 'bedroom-door', name: 'Bedroom & Door Radar (2 & 4)', icon: 'radar', span: 1, custom: false, desc: 'Bedroom stats plus animated Ultrasonic proximity radar sweep and welcome light.' },
    { type: 'scenes-security', name: 'Scenes & Security Shield', icon: 'shield', span: 1, custom: false, desc: 'One-click ambiance scenes plus unified alarm shield and siren mute.' },
    { type: 'tft-log', name: '3.2" TFT / Smart TV & Event Log', icon: 'tv', span: 2, custom: false, desc: 'Live 320x240 TFT screen mirror (3 pages + 5-channel Smart TV) and event stream.' }
  ];

  const EMPTY_STATE = {
    light: null, air: null, airLevel: 0, warmup: 0, vibLevel: 0, vibAlarm: 0,
    led: 0, ledMode: 'OFF', ledCount: 0, bright: 0, mode: 'manual', alarm: 0, muted: 0,
    n2_on: 0, n2_ldr: null, n2_temp: null, n2_hum: null,
    n3_on: 0, n3_pir: 0, n3_lux: null, n3_temp: null, n3_hum: null, n3_gas: null, n3_gasAlarm: 0,
    n4_on: 0, n4_dist: null, n4_near: 0
  };

  const app = {
    user: null,
    homes: [],
    home: null,
    view: 'auth',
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
    pixelEls: []
  };

  // ============================ HTTP API ============================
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

  function toast(msg, type = 'info', ms = 3200) {
    const el = document.createElement('div');
    el.className = 'toast toast-' + type;
    el.textContent = msg;
    const stack = $('#toast-stack');
    stack.appendChild(el);
    while (stack.children.length > 4) stack.firstChild.remove();
    requestAnimationFrame(() => el.classList.add('show'));
    setTimeout(() => { el.classList.remove('show'); setTimeout(() => el.remove(), 320); }, ms);
  }

  function renderLogs() {
    const ul = $('#ws-log-list');
    if (!ul) return;
    ul.innerHTML = app.eventLogs.map((e) =>
      `<li class="log-${esc(e.level)}"><time>${fmtTime(new Date(e.ts))}</time><span>${esc(e.message)}</span></li>`
    ).join('');
  }

  // ============================ ROUTING & VIEWS ============================
  function setView(v, urlPath) {
    app.view = v;
    $$('.view-panel').forEach((p) => p.classList.toggle('is-active', p.id === 'view-' + v));
    const logged = !!app.user;
    $('#user-chip').hidden = !logged;
    $('#btn-signout').hidden = !logged;
    if (logged) {
      $('#user-chip').innerHTML = `${iconHtml('user', 'ico-sm')}<span>${esc(app.user.display_name)} (${esc(app.user.primary_mac)})</span>`;
    }
    const inWs = v === 'workspace' && !!app.home;
    $('#conn-pill').hidden = !inWs;
    $('#btn-top-conn').hidden = !inWs;
    $('#top-subtitle').textContent = inWs
      ? `${app.home.name} · Cloud Telemetry & Remote Control`
      : logged ? `Signed in as ${app.user.display_name} · Select a residence` : 'Welcome Homeowner · Cloud Telemetry & Remote Control Portal';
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
      const data = await api('POST', '/api/auth/login', {
        username: $('#l-user').value.trim(),
        password: $('#l-pass').value
      });
      app.user = data.user;
      toast(`Welcome back, ${app.user.display_name}.`, 'ok');
      await openHomeHub('/homes');
    } catch (ex) {
      err.textContent = ex.message;
      err.hidden = false;
    }
  }

  async function handleRegister(e) {
    e.preventDefault();
    const err = $('#reg-err');
    err.hidden = true;
    try {
      const data = await api('POST', '/api/auth/register', {
        displayName: $('#r-name').value.trim(),
        username: $('#r-user').value.trim(),
        primaryMac: $('#r-mac').value.trim().toUpperCase(),
        password: $('#r-pass').value
      });
      app.user = data.user;
      toast(`Account "${app.user.username}" created with MAC ${app.user.primary_mac}.`, 'ok');
      await openHomeHub('/homes');
    } catch (ex) {
      err.textContent = ex.message;
      err.hidden = false;
    }
  }

  async function signOut() {
    closeWs();
    try { await api('POST', '/api/auth/logout'); } catch (e) { /* ignore */ }
    app.user = null;
    app.home = null;
    app.homes = [];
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
    } catch (ex) {
      toast(ex.message, 'danger');
    }
  }

  function renderHomeHub() {
    const grid = $('#homes-grid');
    let html = app.homes.map((h) => {
      const macTags = h.macs.length
        ? h.macs.map((m) => `<span class="mac-tag">${iconHtml('cpu', 'ico-sm')}<span>${esc(m.name)}</span><code>${esc(m.mac)}</code></span>`).join('')
        : '<span class="hint">No MAC boards declared yet. Open to add MAC devices manually.</span>';
      return `
        <article class="home-card">
          <div>
            <div class="hc-top">
              <div class="hc-ico">${iconHtml('home', 'ico-lg')}</div>
              <div>
                <h3>${esc(h.name)}</h3>
                <small>${esc(h.location || 'Custom MQTT Residence')}</small>
              </div>
              <span class="hc-badge">${h.isBlank && !h.widgets.length ? 'Blank Canvas' : 'Your Home'}</span>
            </div>
            <div class="hc-macs" style="margin-top:14px">${macTags}</div>
          </div>
          <div>
            <div class="hc-meta" style="margin-bottom:10px">
              <span>${iconHtml('cpu', 'ico-sm')} ${h.macs.length} MAC board(s)</span>
              <span>${iconHtml('grid', 'ico-sm')} ${h.widgets.length} widget(s)</span>
            </div>
            <div class="hc-actions">
              <button class="btn btn-primary" data-open-home="${esc(h.id)}" type="button">Open Dashboard ${iconHtml('arrowRight', 'ico-sm')}</button>
              <button class="btn btn-ghost btn-sm" data-del-home="${esc(h.id)}" type="button" title="Remove home">${iconHtml('trash', 'ico-sm')}</button>
            </div>
          </div>
        </article>`;
    }).join('');

    html += `
      <form id="form-new-home" class="new-home-card" autocomplete="off">
        <h3>${iconHtml('homePlus', 'ico-lg')}New Home (Blank Setup)</h3>
        <p class="hint">Start with an empty workspace, declare any MAC addresses, MQTT topics, and JSON keys manually, then add your widgets.</p>
        <label class="field">
          <span>Home Name</span>
          <input id="nh-name" type="text" placeholder="e.g. Lakeside Villa" maxlength="40" required />
        </label>
        <label class="field">
          <span>Notes / Location (Optional)</span>
          <input id="nh-loc" type="text" placeholder="e.g. Second Floor Lab" maxlength="50" />
        </label>
        <button class="btn btn-primary btn-block" type="submit">${iconHtml('plus', 'ico-sm')}Create Blank New Home</button>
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
        const data = await api('POST', '/api/homes', {
          name: $('#nh-name').value.trim(),
          location: $('#nh-loc').value.trim()
        });
        toast(`Created blank home "${data.home.name}".`, 'ok');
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
      app.history = data.history || [];
      app.eventLogs = data.logs || [];
      applyRuntimeSnapshot(data.runtime, false);
      renderWorkspaceHeader();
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
    if (app.ws) {
      try { app.ws.close(); } catch (e) { /* ignore */ }
      app.ws = null;
    }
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

    document.body.classList.remove('conn-off', 'conn-live', 'conn-sim');
    document.body.classList.add('conn-' + app.conn);

    if (recordPoint && app.home && app.hasState) {
      const flat = {};
      app.home.macs.forEach((m) => {
        const d = app.telemetryByMac[m.id] && app.telemetryByMac[m.id].data;
        if (!d) return;
        m.fields.forEach((f) => {
          if (f.type === 'number' && d[f.key] != null && isNum(Number(d[f.key]))) {
            flat[`${m.id}.${f.key}`] = Number(d[f.key]);
          }
        });
      });
      app.history.push({ t: app.lastStateAt || Date.now(), base: Object.assign({}, app.state), flat });
      if (app.history.length > 300) app.history.shift();
    }
  }

  function renderWorkspaceHeader() {
    const h = app.home;
    $('#ws-title').textContent = h.name;
    $('#ws-subtitle').textContent = `${h.location} · Broker: ${h.brokerHost}:${h.brokerPort}${h.brokerTls ? ' (TLS)' : ''}`;
    const strip = $('#ws-mac-strip');
    const pills = h.macs.map((m) => {
      const tel = app.telemetryByMac[m.id];
      const cls = app.conn === 'off' ? '' : (tel && tel.online === false ? 'offline' : (tel && tel.updatedAt ? 'online' : ''));
      return `<button class="mac-pill ${cls}" data-edit-mac="${esc(m.id)}" type="button" title="${esc(m.stateTopic)}"><i></i><b>${esc(m.name)}</b><code>${esc(m.mac)}</code></button>`;
    }).join('');
    strip.innerHTML = `<span class="label">Registered MACs (${h.macs.length}):</span>` +
      (pills || '<span class="hint">None yet — click "Add / Manage MAC" to register a board.</span>');
    $$('[data-edit-mac]', strip).forEach((b) => b.addEventListener('click', () => openMacModal(b.dataset.editMac)));
  }

  // ============================ WIDGET RENDERING (17 TYPES) ============================
  function destroyCharts() {
    app.chartInstances.forEach((inst) => { if (inst && typeof inst.destroy === 'function') inst.destroy(); });
    app.chartInstances.clear();
    app.tftCtx = null;
    app.pixelEls = [];
  }

  function renderWidgets() {
    destroyCharts();
    const grid = $('#widget-grid');
    const widgets = (app.home && app.home.widgets) || [];
    $('#empty-canvas').hidden = widgets.length > 0;
    grid.innerHTML = '';

    widgets.forEach((w, idx) => {
      const meta = CATALOG.find((c) => c.type === w.type) || { icon: 'cpu', name: w.type };
      const card = document.createElement('article');
      card.className = `widget-card span-${w.span || 1} reveal`;
      card.style.setProperty('--i', idx);
      card.dataset.uid = w.uid;
      card.dataset.wtype = w.type;
      card.innerHTML = `
        <header class="widget-head">
          <span class="widget-drag-handle" tabindex="0" title="Drag to reorder (or Arrow keys)">⋮⋮</span>
          <span class="w-h-ico">${iconHtml(meta.icon, 'ico')}</span>
          <h3 title="${esc(w.title)}">${esc(w.title)}</h3>
          <span class="widget-meta">${esc(widgetBadgeText(w))}</span>
          <div class="w-ctrl-btns">
            <button class="w-icon-btn" data-resize="${esc(w.uid)}" type="button" title="Cycle column width">${w.span || 1}c</button>
            <button class="w-icon-btn del" data-remove-w="${esc(w.uid)}" type="button" title="Remove widget">×</button>
          </div>
        </header>
        <div class="widget-body" id="wb-${esc(w.uid)}"></div>
      `;
      grid.appendChild(card);
      mountWidgetBody(w, $(`#wb-${w.uid}`, card));
    });
    refreshWidgetValues();
  }

  function widgetBadgeText(w) {
    if (w.config && w.config.macId && w.config.macId !== 'all') {
      const m = app.home.macs.find((x) => x.id === w.config.macId);
      if (m) return m.mac.slice(-5);
    }
    if (w.type.startsWith('living') || w.type === 'led-studio') return 'Node 1';
    if (w.type === 'kitchen-node') return 'Node 3';
    if (w.type === 'bedroom-door') return 'Nodes 2 & 4';
    return `${app.home.macs.length} MAC(s)`;
  }

  function mountWidgetBody(w, body) {
    switch (w.type) {
      case 'living-keypad':
        body.innerHTML = `
          <div class="w-section">
            <div class="w-label">${iconHtml('sliders', 'ico-sm')}Operating Mode</div>
            <div class="seg" data-seg-mode>
              <button class="ctl" data-cmd="mode" data-val="auto" type="button">AUTO<small>Light sensor driven</small></button>
              <button class="ctl" data-cmd="mode" data-val="manual" type="button">MANUAL<small>Owner controlled</small></button>
            </div>
          </div>
          <div class="w-section">
            <div class="w-label">${iconHtml('cpu', 'ico-sm')}3 Physical Wall Buttons (Virtual)</div>
            <div class="pad">
              <button class="pad-btn" data-vbtn="0" type="button">◀<small>LEFT</small></button>
              <button class="pad-btn pad-ok" data-vbtn="1" type="button">●<small>OK</small></button>
              <button class="pad-btn" data-vbtn="2" type="button">▶<small>RIGHT</small></button>
            </div>
            <p class="hint" data-pad-hint></p>
          </div>
          <div class="w-section">
            <div class="w-label">${iconHtml('sparkles', 'ico-sm')}Quick Actions</div>
            <div class="quick-grid">
              <button class="ctl qbtn" data-cmd="led" data-val="on" type="button">${iconHtml('bulb', 'ico-sm')}Lights On</button>
              <button class="ctl qbtn" data-cmd="led" data-val="off" type="button">${iconHtml('power', 'ico-sm')}Lights Off</button>
              <button class="ctl qbtn" data-cmd="led" data-val="toggle" type="button">${iconHtml('palette', 'ico-sm')}Next LED Mode</button>
              <button class="ctl qbtn" data-cmd="door" data-val="open" type="button">${iconHtml('door', 'ico-sm')}Welcome 30s</button>
              <button class="ctl qbtn" data-cmd="speaker" data-val="chime" type="button">${iconHtml('bell', 'ico-sm')}Door Chime</button>
              <button class="ctl qbtn" data-cmd="speaker" data-val="beep" type="button">${iconHtml('speaker', 'ico-sm')}Beep</button>
              <button class="ctl qbtn warn" data-cmd="speaker" data-val="alarm" type="button">${iconHtml('alert', 'ico-sm')}Test Siren</button>
              <button class="ctl qbtn" data-cmd="mute" data-val="1" type="button">${iconHtml('bellOff', 'ico-sm')}Mute Siren</button>
            </div>
          </div>`;
        break;

      case 'led-studio':
        body.innerHTML = `
          <div class="led-stage"><div class="led-pcb" data-led-strip>${Array.from({ length: 10 }, () => '<span class="px"><i></i></span>').join('')}</div></div>
          <div class="led-meta">
            <span>Mode: <b data-led-mode-name>—</b></span>
            <span>Active Pixels: <b data-led-count>0</b>/10</span>
            <span>Brightness: <b data-led-bright-val>—</b></span>
            <span>State: <b data-led-op-mode>—</b></span>
          </div>
          <div class="led-modes">
            <button class="ctl lm" data-cmd="led_mode" data-val="off" data-name="OFF" type="button"><i class="sw sw-off"></i>1. Off</button>
            <button class="ctl lm" data-cmd="led_mode" data-val="white" data-name="WHITE" type="button"><i class="sw sw-white"></i>2. White</button>
            <button class="ctl lm" data-cmd="led_mode" data-val="uv" data-name="UV" type="button"><i class="sw sw-uv"></i>3. UV Purple</button>
            <button class="ctl lm" data-cmd="led_mode" data-val="cycle" data-name="3S RGB" type="button"><i class="sw sw-cycle"></i>4. 3s Cycle</button>
            <button class="ctl lm" data-cmd="led_mode" data-val="rainbow" data-name="10-COLOR" type="button"><i class="sw sw-rainbow"></i>5. 10-Color</button>
          </div>
          <div class="led-controls">
            <label class="field"><span>Brightness (0 – 255)</span>
              <span class="range-row"><input type="range" data-bright-slider class="ctl" min="0" max="255" step="5" value="200" /><output data-bright-out>200</output></span>
            </label>
            <div class="field"><span>Custom Color Hex</span>
              <div class="color-row">
                <input type="color" data-color-picker class="ctl" value="#ffffff" />
                ${['#FFF4E0', '#9CC8F0', '#F5B7B1', '#A9DFBF', '#F9E79F'].map((c) => `<button class="swatch ctl" data-swatch="${c}" style="background:${c}" type="button"></button>`).join('')}
              </div>
            </div>
          </div>`;
        app.pixelEls = $$('.px', body);
        break;

      case 'living-gauges':
        body.innerHTML = `
          <div class="gauges">
            <figure class="gauge" data-g-light>${gaugeSvg('Ambient Light (LDR)', '%', [30, 60])}</figure>
            <figure class="gauge" data-g-air>${gaugeSvg('Air Quality (MQ-135)', '%', [40, 65])}</figure>
          </div>
          <div class="vib-row" data-vib-row data-level="0">
            <div><span class="w-label">${iconHtml('activity', 'ico-sm')}SW-420 Vibration</span><b data-vib-text>—</b></div>
            <div class="vib-bars"><i></i><i></i><i></i></div>
          </div>`;
        break;

      case 'living-chart':
        body.innerHTML = `
          <div class="chart-tools">
            <label class="chk"><input type="checkbox" data-lc-series="light" checked /><i style="--c:#C99A3E"></i>Light (%)</label>
            <label class="chk"><input type="checkbox" data-lc-series="air" checked /><i style="--c:#4E84B2"></i>MQ-135 Air (%)</label>
            <select data-lc-win><option value="20">Last 20</option><option value="50" selected>Last 50</option><option value="120">Last 120</option></select>
            <button class="btn btn-ghost btn-sm" data-export-csv type="button">${iconHtml('download', 'ico-sm')}CSV</button>
          </div>
          <div class="chart-box"><canvas></canvas></div>`;
        app.chartInstances.set(w.uid, new window.SmartCharts.LineChart($('canvas', body), {
          yMin: 0, yMax: 100, unit: '%', empty: 'Connect board or simulation to stream Living Room data',
          thresholds: [{ value: 40, label: '40% Warn', color: '#C98A2B' }, { value: 65, label: '65% Danger', color: '#B83B3B' }],
          series: [
            { key: 'light', label: 'Light', color: '#C99A3E', unit: '%' },
            { key: 'air', label: 'MQ-135 Air', color: '#4E84B2', unit: '%', fill: true }
          ]
        }));
        break;

      case 'climate-chart':
        body.innerHTML = `
          <div class="chart-legend">
            <span><i style="--c:#C9706B"></i>Bedroom °C</span>
            <span><i style="--c:#D39B5A"></i>Kitchen °C</span>
            <span><i style="--c:#5B8FB9"></i>Kitchen Hum %</span>
            <span><i style="--c:#8AB6D6"></i>Bedroom Hum %</span>
          </div>
          <div class="chart-box"><canvas></canvas></div>`;
        app.chartInstances.set(w.uid, new window.SmartCharts.LineChart($('canvas', body), {
          auto: true, empty: 'Waiting for Bedroom (Node 2) & Kitchen (Node 3) packets...',
          series: [
            { key: 'n2t', label: 'Bedroom Temp', color: '#C9706B', unit: '°C', dec: 1 },
            { key: 'n3t', label: 'Kitchen Temp', color: '#D39B5A', unit: '°C', dec: 1 },
            { key: 'n3h', label: 'Kitchen Hum', color: '#5B8FB9', unit: '%', dec: 1, fill: true },
            { key: 'n2h', label: 'Bedroom Hum', color: '#8AB6D6', unit: '%', dec: 1 }
          ]
        }));
        break;

      case 'bar-chart':
        body.innerHTML = `
          <div class="chart-legend">
            <span><i style="--c:#4E84B2"></i>Normal</span>
            <span><i style="--c:#C07F1E"></i>Warning</span>
            <span><i style="--c:#B83B3B"></i>Danger</span>
            <span style="margin-left:auto" class="hint">Normalized across connected MAC scales</span>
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
        const macOpts = ['<option value="all">All Registered MACs (Combined)</option>']
          .concat(app.home.macs.map((m) => `<option value="${esc(m.id)}" ${w.config && w.config.macId === m.id ? 'selected' : ''}>${esc(m.name)} (${esc(m.mac)})</option>`)).join('');
        body.innerHTML = `
          <div class="json-toolbar">
            <select data-json-mac="${esc(w.uid)}">${macOpts}</select>
            <button class="btn btn-ghost btn-xs" data-json-pause type="button">${app.jsonPaused ? iconHtml('play', 'ico-sm') + 'Resume' : iconHtml('pause', 'ico-sm') + 'Pause'}</button>
            <button class="btn btn-ghost btn-xs" data-json-copy="${esc(w.uid)}" type="button">${iconHtml('copy', 'ico-sm')}Copy</button>
          </div>
          <pre class="json-view" data-json-pre="${esc(w.uid)}">{ "status": "Waiting for telemetry..." }</pre>`;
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
        app.chartInstances.set(w.uid, new window.SmartCharts.Sparkline($('canvas', body), '#4E84B2'));
        break;

      case 'custom-gauge': {
        const field = resolveFieldMeta(w.config.macId, w.config.fieldKey);
        const ticks = [];
        if (field && isNum(field.warn)) ticks.push(field.warn);
        if (field && isNum(field.danger)) ticks.push(field.danger);
        body.innerHTML = `<figure class="gauge single" data-cg>${gaugeSvg(field ? field.label : 'Custom Metric', field ? field.unit : '', ticks)}</figure>`;
        break;
      }

      case 'custom-line': {
        const bindings = (w.config && Array.isArray(w.config.bindings) ? w.config.bindings : []).filter(Boolean);
        const legend = bindings.map((b, i) => {
          const fm = resolveFieldMeta(b.macId, b.key);
          return `<span><i style="--c:${SERIES_COLORS[i % SERIES_COLORS.length]}"></i>${esc(fm ? fm.label : b.key)}</span>`;
        }).join('');
        body.innerHTML = `
          <div class="chart-legend">${legend || '<span class="hint">No series bound</span>'}</div>
          <div class="chart-box"><canvas></canvas></div>`;
        app.chartInstances.set(w.uid, new window.SmartCharts.LineChart($('canvas', body), {
          auto: true, empty: 'Collecting samples for bound MAC fields...',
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
          <p class="hint">Target topic: <code>${esc(topic)}</code></p>
          <div class="btn-row">
            <button class="ctl btn btn-primary" data-custom-pub="${esc(topic)}" data-payload="${esc(onP)}" type="button">${iconHtml('power', 'ico-sm')}Send "${esc(onP)}"</button>
            <button class="ctl btn btn-ghost" data-custom-pub="${esc(topic)}" data-payload="${esc(offP)}" type="button">Send "${esc(offP)}"</button>
          </div>`;
        break;
      }

      case 'kitchen-node':
        body.innerHTML = `
          <div class="node-head"><h4>${iconHtml('flame', 'ico-sm')}Kitchen Telemetry</h4><span class="badge badge-off" data-n3-badge>—</span></div>
          <div class="stat-grid">
            <div class="stat"><span>${iconHtml('thermometer', 'ico-sm')}Temp</span><b data-n3-temp>--</b><em>°C</em></div>
            <div class="stat"><span>${iconHtml('droplet', 'ico-sm')}Humidity</span><b data-n3-hum>--</b><em>%</em></div>
            <div class="stat"><span>${iconHtml('sun', 'ico-sm')}Light Lux</span><b data-n3-lux>--</b><em>lx</em></div>
            <div class="stat" data-n3-pir-box><span>${iconHtml('eye', 'ico-sm')}PIR Motion</span><b data-n3-pir>--</b></div>
            <div class="stat" data-n3-gas-box style="grid-column:span 2"><span>${iconHtml('wind', 'ico-sm')}MQ-2 Gas ADC</span><b data-n3-gas>--</b> <em data-n3-gas-state></em></div>
          </div>
          <div class="btn-row">
            <button class="ctl btn btn-ghost btn-sm" data-cmd="gas" data-val="1" type="button">Test Gas Alarm</button>
            <button class="ctl btn btn-ghost btn-sm" data-cmd="gas" data-val="0" type="button">Clear Gas Alarm</button>
          </div>`;
        break;

      case 'bedroom-door':
        body.innerHTML = `
          <div class="sub">
            <div class="node-head"><h4>${iconHtml('moon', 'ico-sm')}Bedroom (Node 2)</h4><span class="badge badge-off" data-n2-badge>—</span></div>
            <div class="stat-grid three">
              <div class="stat"><span>Temp</span><b data-n2-temp>--</b><em>°C</em></div>
              <div class="stat"><span>Hum</span><b data-n2-hum>--</b><em>%</em></div>
              <div class="stat"><span>LDR</span><b data-n2-ldr>--</b><em>ADC</em></div>
            </div>
          </div>
          <div class="sub">
            <div class="node-head"><h4>${iconHtml('door', 'ico-sm')}Front Door Radar (Node 4)</h4><span class="badge badge-off" data-n4-badge>—</span></div>
            <div class="radar-wrap">
              <div class="radar-disk" data-radar-disk><div class="radar-sweep"></div></div>
              <div style="flex:1;min-width:0">
                <div class="door-dist"><b data-n4-dist>--</b><em>cm</em><span class="badge badge-off" data-n4-near style="margin-left:auto">—</span></div>
                <div class="prox"><div class="prox-fill" data-n4-bar></div><span class="prox-mark" style="left:15%" title="30 cm Near Threshold"></span></div>
              </div>
            </div>
            <button class="ctl btn btn-ghost btn-sm" data-cmd="door" data-val="open" type="button">${iconHtml('bulb', 'ico-sm')}Activate Welcome Light (30s)</button>
          </div>`;
        break;

      case 'scenes-security':
        body.innerHTML = `
          <div class="scenes-grid">
            <button class="ctl scene-btn" data-scene="welcome" type="button">${iconHtml('home', 'ico')}<div><b>Welcome Home</b><small>White LED + Door chime</small></div></button>
            <button class="ctl scene-btn" data-scene="away" type="button">${iconHtml('shield', 'ico')}<div><b>Away Guard</b><small>AUTO light + security active</small></div></button>
            <button class="ctl scene-btn" data-scene="night" type="button">${iconHtml('moon', 'ico')}<div><b>Night Rest</b><small>Lights OFF + UV standby</small></div></button>
            <button class="ctl scene-btn" data-scene="party" type="button">${iconHtml('sparkles', 'ico')}<div><b>Rainbow Evening</b><small>10-Color RGB 220 bright</small></div></button>
          </div>
          <div class="shield-list" data-shield-list></div>`;
        break;

      case 'tft-log':
        body.innerHTML = `
          <div class="tft-log">
            <div class="tft-wrap">
              <div class="tft-bezel"><canvas data-tft-canvas width="320" height="240"></canvas></div>
              <p class="hint">Live preview synced with virtual buttons. Auto-switches to 5-channel Smart TV after 10s idle.</p>
            </div>
            <div class="log-wrap">
              <div class="log-head"><span class="w-label">${iconHtml('terminal', 'ico-sm')}Server Activity Log</span><button class="btn btn-ghost btn-xs" data-clear-log type="button">Clear</button></div>
              <ul id="ws-log-list" class="log"></ul>
            </div>
          </div>`;
        app.tftCtx = $('[data-tft-canvas]', body).getContext('2d');
        renderLogs();
        break;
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

  function refreshWidgetValues() {
    if (!app.home || app.view !== 'workspace') return;
    const s = app.state, has = app.hasState;

    renderWorkspaceHeader();
    $('#banner-offline').hidden = app.conn !== 'off';
    $('#offline-text').textContent = app.lastStateAt
      ? `Controls are paused. Showing last saved telemetry from ${fmtTime(new Date(app.lastStateAt))}.`
      : 'Remote controls are paused until you connect to your board or open Simulation Mode.';
    const showAlarm = app.conn !== 'off' && has && !!s.alarm;
    $('#banner-alarm').hidden = !showAlarm;
    if (showAlarm) {
      $('#alarm-cause').textContent = alarmCause(s) + (s.muted ? ' (Siren Muted).' : ' (Siren Active).');
      $('#btn-alarm-mute').hidden = !!s.muted;
    }
    $('#banner-gas').hidden = !(app.conn !== 'off' && has && s.n3_on && s.n3_gasAlarm && !s.alarm);
    $('#sim-bar').hidden = app.conn !== 'sim';

    $$('[data-seg-mode] button').forEach((b) => b.classList.toggle('is-active', has && b.dataset.val === s.mode));
    $$('[data-led-mode-name]').forEach((el) => { el.textContent = !has ? '—' : s.alarm ? 'Alarm Flash' : (s.led ? LED_LABEL[s.ledMode] : 'Off'); });
    $$('[data-led-count]').forEach((el) => { el.textContent = has ? (s.alarm ? 10 : s.ledCount) : 0; });
    $$('[data-led-bright-val]').forEach((el) => { el.textContent = has ? `${s.bright}/255` : '—'; });
    $$('[data-led-op-mode]').forEach((el) => { el.textContent = has ? s.mode.toUpperCase() : '—'; });
    $$('.lm').forEach((b) => b.classList.toggle('is-active', has && s.mode === 'manual' && b.dataset.name === s.ledMode));
    if (has && !app.sliderBusy && s.bright > 0) {
      $$('[data-bright-slider]').forEach((inp) => { inp.value = s.bright; });
      $$('[data-bright-out]').forEach((o) => { o.textContent = s.bright; });
    }

    $$('[data-g-light]').forEach((g) => applyGauge(g, has ? s.light : null, 100, !has ? 'Waiting' : s.light < 30 ? 'Dark' : s.light < 60 ? 'Moderate' : 'Bright', !has ? 'wait' : s.light < 30 ? 'dim' : 'light'));
    $$('[data-g-air]').forEach((g) => applyGauge(g, has ? s.air : null, 100, !has ? 'Waiting' : s.warmup ? 'Warming Up' : ['Clean', 'Warning', 'Danger'][s.airLevel], !has || s.warmup ? 'wait' : ['ok', 'warn', 'danger'][s.airLevel]));
    $$('[data-vib-row]').forEach((r) => { r.dataset.level = has ? s.vibLevel : 0; });
    $$('[data-vib-text]').forEach((t) => { t.textContent = !has ? '—' : ['Quiet', 'Light Vibration', 'Strong Vibration!'][s.vibLevel]; });

    const on3 = has && !!s.n3_on, on2 = has && !!s.n2_on, on4 = has && !!s.n4_on;
    $$('[data-n3-badge]').forEach((b) => setBadge(b, !has ? '—' : on3 ? 'Online' : 'Offline', on3 ? 'ok' : 'off'));
    $$('[data-n3-temp]').forEach((el) => { el.textContent = on3 ? fmt(s.n3_temp) : '--'; });
    $$('[data-n3-hum]').forEach((el) => { el.textContent = on3 ? fmt(s.n3_hum) : '--'; });
    $$('[data-n3-lux]').forEach((el) => { el.textContent = on3 ? fmt(s.n3_lux, 0) : '--'; });
    $$('[data-n3-pir]').forEach((el) => { el.textContent = on3 ? (s.n3_pir ? 'Motion' : 'Clear') : '--'; });
    $$('[data-n3-pir-box]').forEach((el) => el.classList.toggle('active', on3 && !!s.n3_pir));
    $$('[data-n3-gas]').forEach((el) => { el.textContent = on3 ? fmtInt(s.n3_gas) : '--'; });
    $$('[data-n3-gas-state]').forEach((el) => { el.textContent = on3 ? (s.n3_gasAlarm ? '· GAS ALERT!' : '· Normal') : ''; });
    $$('[data-n3-gas-box]').forEach((el) => el.classList.toggle('alert', on3 && !!s.n3_gasAlarm));

    $$('[data-n2-badge]').forEach((b) => setBadge(b, !has ? '—' : on2 ? 'Online' : 'Offline', on2 ? 'ok' : 'off'));
    $$('[data-n2-temp]').forEach((el) => { el.textContent = on2 ? fmt(s.n2_temp) : '--'; });
    $$('[data-n2-hum]').forEach((el) => { el.textContent = on2 ? fmt(s.n2_hum) : '--'; });
    $$('[data-n2-ldr]').forEach((el) => { el.textContent = on2 && isNum(s.n2_ldr) ? fmtInt(s.n2_ldr) : '--'; });

    $$('[data-n4-badge]').forEach((b) => setBadge(b, !has ? '—' : on4 ? 'Online' : 'Offline', on4 ? 'ok' : 'off'));
    $$('[data-n4-dist]').forEach((el) => { el.textContent = on4 ? fmt(s.n4_dist) : '--'; });
    $$('[data-n4-near]').forEach((b) => setBadge(b, !on4 ? '—' : s.n4_near ? 'Visitor Near' : 'Clear', on4 ? (s.n4_near ? 'warn' : 'ok') : 'off'));
    $$('[data-n4-bar]').forEach((el) => { el.style.width = on4 && isNum(s.n4_dist) ? clamp(s.n4_dist / 200 * 100, 0, 100) + '%' : '0%'; });
    $$('[data-radar-disk]').forEach((el) => el.classList.toggle('is-near', on4 && !!s.n4_near));

    $$('[data-shield-list]').forEach((box) => {
      const items = [
        ['Living Air (MQ-135)', !has ? 'Idle' : s.airLevel === 2 ? 'Danger' : s.airLevel === 1 ? 'Warning' : 'Clean', !has ? 'off' : ['ok', 'warn', 'danger'][s.airLevel]],
        ['Vibration (SW-420)', !has ? 'Idle' : s.vibLevel === 2 ? 'Alarm' : s.vibLevel === 1 ? 'Light' : 'Quiet', !has ? 'off' : ['ok', 'warn', 'danger'][s.vibLevel]],
        ['Kitchen Gas (MQ-2)', !on3 ? 'Offline' : s.n3_gasAlarm ? 'Gas Alert' : 'Safe', !on3 ? 'off' : s.n3_gasAlarm ? 'danger' : 'ok'],
        ['Front Door Proximity', !on4 ? 'Offline' : s.n4_near ? 'Person Near' : 'Clear', !on4 ? 'off' : s.n4_near ? 'warn' : 'ok']
      ];
      box.innerHTML = items.map(([k, txt, cls]) => `<div class="shield-item"><span>${k}</span><span class="badge badge-${cls}">${txt}</span></div>`).join('');
    });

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

  function updateAllChartsAndCustomWidgets() {
    if (!app.home) return;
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
        const bars = metrics.slice(0, 10).map((m) => {
          const u = m.field.unit || '';
          const guessMax = u === '%' ? 100 : u === '°C' ? 50 : u === 'lx' ? 1000 : u === 'px' ? 10 : u === 'lv' ? 2 : u === 'cm' ? 200
            : (isNum(m.field.danger) ? m.field.danger * 1.25 : (m.field.key.includes('ldr') || m.field.key.includes('gas') ? 4095 : 100));
          return {
            label: m.field.label,
            sub: m.mac.name.split('(')[0].trim(),
            value: m.value,
            max: guessMax,
            warn: m.field.warn,
            danger: m.field.danger,
            unit: u
          };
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
          { label: 'Healthy', value: ok, color: '#5BAA88' },
          { label: 'Warning', value: warn, color: '#D99A3C' },
          { label: 'Danger', value: danger, color: '#D25656' },
          { label: 'Offline', value: offline, color: '#B8C8D8' }
        ], String(ok + warn + danger), 'Live Metrics');
      } else if (w.type === 'heatmap' && inst) {
        const recent = app.history.slice(-16);
        const rows = metrics.slice(0, 6).map((m) => {
          const fk = `${m.mac.id}.${m.field.key}`;
          const scale = isNum(m.field.danger) ? m.field.danger * 1.15 : (m.field.unit === '%' ? 100 : 100);
          return {
            label: m.field.label,
            unit: m.field.unit,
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
        let st = 'Idle', bcls = 'off', col = '#4E84B2';
        if (isNum(val) && fm) {
          if (isNum(fm.danger) && val >= fm.danger) { st = 'Danger'; bcls = 'danger'; col = '#B83B3B'; }
          else if (isNum(fm.warn) && val >= fm.warn) { st = 'Warning'; bcls = 'warn'; col = '#C07F1E'; }
          else { st = 'Normal'; bcls = 'ok'; col = '#2E7D5B'; }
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
          const m = app.home.macs.find((x) => x.id === selId);
          const tel = app.telemetryByMac[selId];
          obj = m ? { device: m.name, mac: m.mac, topic: m.stateTopic, packets: tel ? tel.packets : 0, payload: tel ? tel.data : null } : { info: 'Select a MAC device' };
        }
        const pre = $('[data-json-pre]', card);
        if (pre) pre.innerHTML = syntaxHighlightJson(obj);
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
        $('#btn-save-mac').textContent = 'Update MAC Device';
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
    $('#btn-save-mac').textContent = 'Save MAC Device';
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
    const editId = $('#m-edit-id').value;
    const err = $('#mac-err');
    err.hidden = true;
    const fields = $$('.field-row-def', $('#mac-fields-list')).map((r) => {
      const key = r.querySelector('[data-fk]').value.trim();
      if (!key) return null;
      const wRaw = r.querySelector('[data-fw]').value.trim();
      const dRaw = r.querySelector('[data-fd]').value.trim();
      return {
        key,
        label: r.querySelector('[data-fl]').value.trim() || key,
        unit: r.querySelector('[data-fu]').value.trim(),
        type: r.querySelector('[data-ft]').value,
        warn: wRaw === '' ? null : Number(wRaw),
        danger: dRaw === '' ? null : Number(dRaw)
      };
    }).filter(Boolean);

    const payload = {
      name: $('#m-name').value.trim(),
      mac: $('#m-mac').value.trim().toUpperCase(),
      stateTopic: $('#m-topic').value.trim(),
      onlineTopic: $('#m-online-topic').value.trim(),
      cmdTopic: $('#m-cmd-topic').value.trim(),
      fields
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
      toast(`Saved MAC "${payload.name}".`, 'ok');
    } catch (ex) {
      err.textContent = ex.message;
      err.hidden = false;
    }
  }

  function renderExistingMacList() {
    const box = $('#mac-existing-list');
    if (!app.home.macs.length) { box.innerHTML = '<p class="hint">No MAC boards declared in this home yet.</p>'; return; }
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
        <div class="hint">Fields: ${m.fields.map((f) => `<code>${esc(f.key)}</code>`).join(' ')}</div>
      </div>`).join('');

    $$('[data-m-edit]', box).forEach((b) => b.addEventListener('click', () => openMacModal(b.dataset.mEdit)));
    $$('[data-m-del]', box).forEach((b) => b.addEventListener('click', async () => {
      try {
        const data = await api('DELETE', `/api/homes/${app.home.id}/macs/${b.dataset.mDel}`);
        app.home = data.home;
        renderExistingMacList();
        renderWorkspaceHeader();
        refreshWidgetValues();
        toast('MAC device removed.', 'info');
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
      recs.push({ type: 'bar-chart', reason: 'Compare all numeric fields across your MACs' });
      recs.push({ type: 'donut-chart', reason: 'Visualize sensor health ratio at a glance' });
      recs.push({ type: 'heatmap', reason: 'Track threshold activity across recent samples' });
    }
    if (macs.length) recs.push({ type: 'raw-json', reason: `Inspect live JSON from ${macs[0].name}` });
    if (hasLiving) {
      recs.push({ type: 'led-studio', reason: 'Control 10-LED WS2813 strip modes' });
      recs.push({ type: 'living-keypad', reason: 'AUTO/MANUAL & virtual wall buttons' });
      recs.push({ type: 'scenes-security', reason: 'One-click scenes & unified alarm shield' });
    }
    if (!recs.length) { box.innerHTML = '<p class="hint">Declare a MAC device first to unlock tailored widget recommendations.</p>'; return; }
    box.innerHTML = recs.slice(0, 6).map((r) => {
      const cat = CATALOG.find((c) => c.type === r.type);
      return `<div class="rec-card"><div class="rec-top"><span class="rec-ico">${iconHtml(cat.icon, 'ico')}</span><div><b>${esc(cat.name)}</b><small>${esc(r.reason)}</small></div></div><button class="btn btn-primary btn-xs" data-add-widget="${esc(cat.type)}" type="button">${iconHtml('plus', 'ico-sm')}Add Recommended</button></div>`;
    }).join('');
    $$('[data-add-widget]', box).forEach((b) => b.addEventListener('click', () => handleCatalogClick(b.dataset.addWidget)));
  }

  function renderMetricsByMac() {
    const box = $('#w-metrics-by-mac');
    if (!app.home.macs.length) { box.innerHTML = '<p class="hint">No MAC boards declared yet.</p>'; return; }
    box.innerHTML = app.home.macs.map((m) => {
      const tel = app.telemetryByMac[m.id] && app.telemetryByMac[m.id].data;
      const chips = m.fields.map((f) => {
        const v = tel && tel[f.key] != null ? tel[f.key] : '--';
        const valStr = isNum(v) ? `${Math.round(v * 10) / 10}${f.unit || ''}` : String(v);
        const btns = f.type === 'number'
          ? `<button class="btn btn-ghost btn-xs" data-quick-kpi="${esc(m.id)}|${esc(f.key)}" type="button">+ KPI</button><button class="btn btn-ghost btn-xs" data-quick-gauge="${esc(m.id)}|${esc(f.key)}" type="button">+ Gauge</button>` : '';
        return `<span class="metric-chip"><b>${esc(f.label)}</b> <code>${esc(f.key)}</code> <span class="val">${esc(valStr)}</span> ${btns}</span>`;
      }).join('');
      return `<div class="metrics-mac-group"><div class="metrics-mac-head"><b>${iconHtml('cpu', 'ico-sm')} ${esc(m.name)} <code>${esc(m.mac)}</code></b><span class="hint">${esc(m.stateTopic)}</span></div><div class="metric-chips">${chips}</div></div>`;
    }).join('');

    $$('[data-quick-kpi]', box).forEach((b) => b.addEventListener('click', () => {
      const [macId, fieldKey] = b.dataset.quickKpi.split('|'), fm = resolveFieldMeta(macId, fieldKey);
      addWidgetInstance('custom-kpi', fm ? `${fm.label} KPI` : fieldKey, 1, { macId, fieldKey });
    }));
    $$('[data-quick-gauge]', box).forEach((b) => b.addEventListener('click', () => {
      const [macId, fieldKey] = b.dataset.quickGauge.split('|'), fm = resolveFieldMeta(macId, fieldKey);
      addWidgetInstance('custom-gauge', fm ? `${fm.label} Gauge` : fieldKey, 1, { macId, fieldKey });
    }));
  }

  function renderFullCatalog() {
    const box = $('#w-catalog-grid');
    box.innerHTML = CATALOG.map((c) => `
      <div class="rec-card">
        <div class="rec-top"><span class="rec-ico">${iconHtml(c.icon, 'ico')}</span><div><b>${esc(c.name)}</b><small>${c.span} col default</small></div></div>
        <p class="hint">${esc(c.desc)}</p>
        <button class="btn btn-ghost btn-xs" data-cat-add="${esc(c.type)}" type="button">${iconHtml('plus', 'ico-sm')}Add to Grid</button>
      </div>`).join('');
    $$('[data-cat-add]', box).forEach((b) => b.addEventListener('click', () => handleCatalogClick(b.dataset.catAdd)));
  }

  function handleCatalogClick(type) {
    const cat = CATALOG.find((c) => c.type === type);
    if (!cat) return;
    if (!cat.custom) { addWidgetInstance(cat.type, cat.name, cat.span, {}); return; }
    if (!app.home.macs.length) { toast('Declare at least one MAC device first to bind metrics.', 'warn'); return; }
    const panel = $('#custom-bind-panel'), body = $('#bind-form-body');
    $('#bind-title').textContent = `Bind ${cat.name} to Your MAC Metrics`;
    const metrics = allNumericMetrics();

    if (cat.custom === 'raw') {
      const macOpts = ['<option value="all">All Registered MACs</option>']
        .concat(app.home.macs.map((m) => `<option value="${esc(m.id)}">${esc(m.name)} (${esc(m.mac)})</option>`)).join('');
      body.innerHTML = `<label class="field"><span>Widget Title</span><input id="bw-title" type="text" value="Live Raw JSON Monitor" /></label><label class="field"><span>Target MAC</span><select id="bw-mac">${macOpts}</select></label>`;
      $('#btn-confirm-bind').onclick = () => { addWidgetInstance('raw-json', $('#bw-title').value.trim() || cat.name, 1, { macId: $('#bw-mac').value }); panel.hidden = true; };
    } else if (cat.custom === 'single') {
      if (!metrics.length) { toast('No numeric JSON fields found on your MAC devices.', 'warn'); return; }
      const opts = metrics.map((m) => `<option value="${esc(m.mac.id)}|${esc(m.field.key)}">${esc(m.mac.name)} → ${esc(m.field.label)} (${esc(m.field.key)})</option>`).join('');
      body.innerHTML = `<label class="field"><span>Widget Title</span><input id="bw-title" type="text" value="${esc(metrics[0].field.label)}" /></label><label class="field"><span>MAC &amp; JSON Metric</span><select id="bw-metric">${opts}</select></label>`;
      $('#bw-metric').onchange = () => { const [mid, fk] = $('#bw-metric').value.split('|'), fm = resolveFieldMeta(mid, fk); if (fm) $('#bw-title').value = fm.label; };
      $('#btn-confirm-bind').onclick = () => { const [macId, fieldKey] = $('#bw-metric').value.split('|'); addWidgetInstance(cat.type, $('#bw-title').value.trim() || cat.name, 1, { macId, fieldKey }); panel.hidden = true; };
    } else if (cat.custom === 'multi') {
      if (!metrics.length) { toast('No numeric JSON fields found on your MAC devices.', 'warn'); return; }
      const cbs = metrics.slice(0, 12).map((m, i) => `<label class="chk"><input type="checkbox" data-bw-m="${esc(m.mac.id)}|${esc(m.field.key)}" ${i < 2 ? 'checked' : ''} /> ${esc(m.mac.name)}: ${esc(m.field.label)}</label>`).join('');
      body.innerHTML = `<label class="field" style="grid-column:1/-1"><span>Chart Title</span><input id="bw-title" type="text" value="Custom Sensor Trends" /></label><div style="grid-column:1/-1;display:flex;flex-wrap:wrap;gap:10px">${cbs}</div>`;
      $('#btn-confirm-bind').onclick = () => {
        const bindings = $$('[data-bw-m]:checked', body).slice(0, 4).map((el) => { const [macId, key] = el.dataset.bwM.split('|'); return { macId, key }; });
        if (!bindings.length) { toast('Select at least 1 metric series.', 'warn'); return; }
        addWidgetInstance('custom-line', $('#bw-title').value.trim() || 'Custom Trends', 2, { bindings });
        panel.hidden = true;
      };
    } else if (cat.custom === 'control') {
      const macOpts = app.home.macs.map((m) => `<option value="${esc(m.id)}">${esc(m.name)}</option>`).join('');
      body.innerHTML = `<label class="field"><span>Switch Title</span><input id="bw-title" type="text" value="Custom Relay Switch" /></label><label class="field"><span>Target MAC</span><select id="bw-mac">${macOpts}</select></label><label class="field"><span>Command Topic</span><input id="bw-topic" type="text" value="${esc(app.home.macs[0].cmdTopic || app.home.macs[0].stateTopic.replace(/\/state$/, '/cmd'))}" /></label><label class="field"><span>ON / OFF Payloads</span><div style="display:flex;gap:6px"><input id="bw-on" type="text" value="1" /><input id="bw-off" type="text" value="0" /></div></label>`;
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
    renderWidgets();
    $('#modal-widget').hidden = true;
    toast(`Added "${title}".`, 'ok');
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
      toast(mode === 'sim' ? 'Connected to Server Hardware Simulation.' : mode === 'live' ? 'Connecting Server MQTT Worker...' : 'Disconnected cleanly.', mode === 'off' ? 'info' : 'ok');
    } catch (ex) {
      toast(ex.message, 'danger');
    }
  }

  function updateConnUI() {
    const pill = $('#conn-pill'), txt = $('#conn-text'), btn = $('#btn-top-conn');
    let cls = 'pill-off', lbl = 'Disconnected';
    if (app.conn === 'sim') { cls = 'pill-sim'; lbl = 'Connected · Simulation'; }
    else if (app.conn === 'live') {
      if (!app.brokerUp) { cls = 'pill-wait'; lbl = 'Connecting MQTT...'; }
      else if (app.boardOnline) { cls = 'pill-live'; lbl = 'Connected · Live Board'; }
      else { cls = 'pill-wait'; lbl = 'Awaiting Board...'; }
    }
    pill.className = 'pill ' + cls;
    txt.textContent = lbl;
    btn.textContent = app.conn === 'off' ? 'Connect' : 'Disconnect';
    btn.className = 'btn btn-sm ' + (app.conn === 'off' ? 'btn-primary' : 'btn-ghost');

    $$('.mode-card').forEach((b) => b.classList.toggle('is-active', b.dataset.connect === app.conn));
    setHealth('h-broker', app.conn === 'off' ? 'off' : app.brokerUp ? 'ok' : 'wait', app.conn === 'off' ? 'Disconnected' : app.conn === 'sim' ? 'Server Emulator' : app.brokerUp ? 'Connected' : 'Connecting...');
    setHealth('h-sub', app.conn === 'off' ? 'off' : 'ok', app.conn === 'sim' ? `${app.home ? app.home.macs.length : 0} MACs` : `${app.subCount} Topic(s)`);
    setHealth('h-board', app.conn === 'off' ? 'off' : app.boardOnline ? 'ok' : 'wait', app.conn === 'off' ? 'Offline' : app.boardOnline ? 'Online' : 'Waiting');
    setHealth('h-last', app.lastStateAt ? (app.conn === 'off' ? 'off' : 'ok') : 'off', app.lastStateAt ? fmtTime(new Date(app.lastStateAt)) : '—');
  }

  function setHealth(id, st, txt) { const li = $('#' + id); if (li) { li.dataset.state = st; li.querySelector('em').textContent = txt; } }
  function alarmCause(s) {
    const c = [];
    if (s.vibAlarm) c.push('Strong living room vibration (SW-420)');
    if (s.airLevel === 2) c.push(`Air quality danger (${fmtInt(s.air)}%)`);
    if (!c.length) c.push('Kitchen MQ-2 gas alarm');
    return c.join(' & ');
  }

  async function sendCmd(kind, val, customTopic, customPayload) {
    if (app.conn === 'off') {
      toast('Not connected to home board. Click "Connect" to send remote commands.', 'warn');
      return false;
    }
    try {
      const body = customTopic ? { kind: 'custom', value: '', topic: customTopic, payload: String(customPayload) } : { kind, value: String(val) };
      const data = await api('POST', `/api/homes/${app.home.id}/command`, body);
      applyRuntimeSnapshot(data.runtime, false);
      refreshWidgetValues();
      toast(customTopic ? `Sent "${customPayload}" to ${customTopic}` : `Command: ${kind} = ${val}`, 'ok', 1600);
      return true;
    } catch (ex) {
      toast(ex.message, 'warn');
      return false;
    }
  }

  async function applyScene(scene) {
    if (app.conn === 'off') { toast('Connect first to run a Home Scene.', 'warn'); return; }
    if (scene === 'welcome') { await sendCmd('mode', 'manual'); await sendCmd('led_mode', 'white'); await sendCmd('led_bright', '210'); await sendCmd('speaker', 'chime'); }
    else if (scene === 'away') { await sendCmd('mode', 'auto'); await sendCmd('mute', '0'); }
    else if (scene === 'night') { await sendCmd('mode', 'manual'); await sendCmd('led_mode', 'uv'); await sendCmd('led_bright', '55'); }
    else if (scene === 'party') { await sendCmd('mode', 'manual'); await sendCmd('led_mode', 'rainbow'); await sendCmd('led_bright', '220'); }
  }

  // ============================ LED ANIMATION & TFT ============================
  function ledPixels(s, now) {
    const out = new Array(10).fill(null);
    if (!app.hasState) return out;
    if (s.alarm) { if (Math.floor(now / 400) % 2 === 1) out.fill('#FF2020'); return out; }
    if (!s.led) return out;
    for (let i = 0; i < clamp(s.ledCount, 0, 10); i++) {
      if (s.ledMode === '10-COLOR') out[i] = RAINBOW[i];
      else if (s.ledMode === '3S RGB') out[i] = CYCLE[Math.floor(now / 3000) % CYCLE.length];
      else if (s.ledMode === 'UV') out[i] = '#8F00FF';
      else out[i] = '#FFFFFF';
    }
    return out;
  }

  let lastLed = 0;
  function ledLoop(ts) {
    if (ts - lastLed > 90 && app.pixelEls.length) {
      lastLed = ts;
      const px = ledPixels(app.state, Date.now());
      const a = app.state.alarm ? 1 : 0.35 + 0.65 * clamp(app.state.bright, 0, 255) / 255;
      app.pixelEls.forEach((el, i) => {
        const c = px[i];
        if (c) { el.classList.add('on'); el.style.setProperty('--c', c); el.style.setProperty('--a', a.toFixed(2)); }
        else el.classList.remove('on');
      });
    }
    requestAnimationFrame(ledLoop);
  }

  const vt = { page: 0, tv: false, ch: 0, chStart: Date.now(), lastBtn: Date.now() };
  function vPress(i) {
    const s = app.state;
    vt.lastBtn = Date.now();
    if (app.conn !== 'off' && app.hasState && s.alarm && !s.muted) { vt.tv = false; sendCmd('mute', '1'); renderPadHint(); return; }
    if (vt.tv) { vt.tv = false; renderPadHint(); return; }
    if (i === 1) {
      if (vt.page === 1) sendCmd('mode', s.mode === 'auto' ? 'manual' : 'auto');
      else if (vt.page === 2) sendCmd('led', 'toggle');
      else toast('Overview page: OK takes no action here.', 'info', 1600);
    } else vt.page = (vt.page + (i === 2 ? 1 : 2)) % 3;
    renderPadHint();
  }
  function renderPadHint() {
    $$('[data-pad-hint]').forEach((el) => {
      el.textContent = vt.tv ? 'Smart TV active — press any button for Menu.'
        : ['Page 1/3 · Overview (◀/▶ switch).', 'Page 2/3 · Sensors (OK = AUTO/MANUAL).', 'Page 3/3 · LED Strip (OK = Next Mode).'][vt.page];
    });
  }

  function drawTft() {
    const ctx = app.tftCtx;
    if (!ctx || app.view !== 'workspace') return;
    const now = Date.now(), s = app.state;
    if (!vt.tv && now - vt.lastBtn >= 10000) { vt.tv = true; vt.chStart = now; renderPadHint(); }
    if (vt.tv && !s.alarm && now - vt.chStart >= 15000) { vt.ch = (vt.ch + 1) % 5; vt.chStart = now; }
    const rr = window.SmartCharts.roundRect;
    const T = (x, y, sz, col, text, al) => { ctx.font = `${sz}px Consolas, monospace`; ctx.fillStyle = col; ctx.textAlign = al || 'left'; ctx.textBaseline = 'top'; ctx.fillText(text, x, y); };
    const box = (x, y, w, h, r, fill, stroke) => { rr(ctx, x, y, w, h, r); if (fill) { ctx.fillStyle = fill; ctx.fill(); } if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 1; ctx.stroke(); } };
    const circ = (x, y, r, fill, stroke) => { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); if (fill) { ctx.fillStyle = fill; ctx.fill(); } if (stroke) { ctx.strokeStyle = stroke; ctx.stroke(); } };

    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, 320, 240);
    if (!app.hasState) {
      T(160, 96, 15, '#B9C2CC', 'NOT CONNECTED', 'center');
      T(160, 122, 11, '#6B7785', 'Connect Live Board or Simulation', 'center');
      return;
    }
    const d = new Date(), hm = `${pad2(d.getHours())}:${pad2(d.getMinutes())}`, full = `${hm}:${pad2(d.getSeconds())}`;
    if (vt.tv) {
      ctx.strokeStyle = '#525252'; rr(ctx, 2, 2, 316, 236, 8); ctx.stroke();
      ctx.fillStyle = '#080808'; ctx.fillRect(8, 8, 304, 24);
      circ(18, 20, 4, '#FF3B3B'); T(28, 15, 10, '#FFF', TV_TAGS[vt.ch]);
      T(162, 15, 10, '#00E5FF', `NEXT:${Math.max(0, Math.ceil((15000 - (now - vt.chStart)) / 1000))}s`);
      T(308, 15, 10, '#FFF', full, 'right');
      if (s.alarm) {
        box(16, 46, 288, 134, 8, Math.floor(now / 400) % 2 ? '#FF3B3B' : '#600000');
        T(160, 62, 18, '#FFE600', 'BREAKING ALERT!', 'center');
        T(160, 104, 14, '#FFF', alarmCause(s).slice(0, 28), 'center');
      } else {
        box(14, 42, 292, 142, 6, '#101410', '#383C38');
        T(24, 50, 11, '#00E5FF', `SMART TV · ${TV_TAGS[vt.ch]}`);
        T(24, 72, 28, '#FFF', hm);
        T(24, 112, 11, '#FFE600', `Light: ${fmtInt(s.light)}% | Air: ${fmtInt(s.air)}% | Vib: ${s.vibLevel}`);
        T(24, 134, 11, '#2BE36B', `Mode: ${s.mode.toUpperCase()} | LED: ${s.ledMode} (${s.ledCount}/10)`);
        T(24, 156, 11, '#B9C2CC', `Nodes: Kitchen ${s.n3_on ? 'ON' : 'OFF'} · Bedroom ${s.n2_on ? 'ON' : 'OFF'} · Door ${s.n4_on ? 'ON' : 'OFF'}`);
      }
      ctx.fillStyle = '#000082'; ctx.fillRect(8, 194, 304, 24);
      ctx.fillStyle = '#FF3B3B'; ctx.fillRect(10, 196, 42, 20); T(31, 201, 10, '#FFF', 'LIVE', 'center');
      T(62, 201, 10, '#FFF', `Living: ${fmtInt(s.air)}% Air | Door: ${fmt(s.n4_dist)}cm`);
      return;
    }
    ctx.fillStyle = '#002468'; ctx.fillRect(0, 0, 320, 34);
    T(8, 8, 17, '#FFF', 'LIVING ROOM'); T(168, 8, 17, '#00E5FF', hm);
    box(10, 44, 300, 166, 6, '#101410', '#383C38');
    if (vt.page === 0) {
      T(160, 58, 30, '#FFF', full, 'center');
      T(160, 104, 12, '#00E5FF', `Mode: ${s.mode.toUpperCase()} | LEDs: ${s.ledCount}/10`, 'center');
      T(160, 134, 11, '#2BE36B', `Kitchen: ${fmt(s.n3_temp)}C | Bedroom: ${fmt(s.n2_temp)}C | Door: ${fmt(s.n4_dist)}cm`, 'center');
    } else if (vt.page === 1) {
      T(24, 58, 12, '#FFE600', `LIGHT (LDR): ${fmtInt(s.light)}%`);
      T(24, 94, 12, '#00E5FF', `AIR (MQ-135): ${fmtInt(s.air)}%`);
      T(24, 130, 12, '#2BE36B', `VIBRATION (SW-420): Lv ${s.vibLevel}`);
    } else {
      T(24, 56, 12, '#00E5FF', `LED MODE: ${s.ledMode} (${s.mode.toUpperCase()})`);
      const px = ledPixels(s, now);
      for (let i = 0; i < 10; i++) circ(28 + i * 29, 130, 9, px[i] || '#202020', '#808080');
    }
    T(160, 224, 10, '#B9C2CC', `<  Page ${vt.page + 1}/3 · Smart TV in ${Math.max(0, Math.ceil((10000 - (now - vt.lastBtn)) / 1000))}s  >`, 'center');
  }

  // ============================ DRAG & DROP (FLIP) ============================
  function flip(mutate) {
    const grid = $('#widget-grid'), cards = $$('.widget-card', grid);
    const first = new Map(cards.map((c) => [c, c.getBoundingClientRect()]));
    mutate();
    cards.forEach((c) => {
      const a = first.get(c), b = c.getBoundingClientRect(), dx = a.left - b.left, dy = a.top - b.top;
      if (!dx && !dy) return;
      c.style.transition = 'none'; c.style.transform = `translate(${dx}px, ${dy}px)`;
      requestAnimationFrame(() => requestAnimationFrame(() => { c.style.transition = 'transform 280ms cubic-bezier(.22,1,.36,1)'; c.style.transform = ''; }));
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
      if (target === lastTarget && t - lastSwap < 380) return;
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
      if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { sib = card.previousElementSibling; if (sib) { e.preventDefault(); flip(() => sib.before(card)); } }
      else if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { sib = card.nextElementSibling; if (sib) { e.preventDefault(); flip(() => sib.after(card)); } }
      if (sib) { h.focus(); syncOrderFromDom(); }
    });
  }

  function syncOrderFromDom() {
    if (!app.home) return;
    const map = new Map(app.home.widgets.map((w) => [w.uid, w]));
    app.home.widgets = $$('#widget-grid .widget-card').map((c) => map.get(c.dataset.uid)).filter(Boolean);
    persistWidgets();
  }

  // ============================ EVENT WIRING ============================
  function bindEvents() {
    document.addEventListener('pointerdown', (e) => {
      const btn = e.target.closest('.btn');
      if (!btn) return;
      const r = btn.getBoundingClientRect(), d = Math.max(r.width, r.height);
      const w = document.createElement('span');
      w.className = 'ripple-wave';
      w.style.width = w.style.height = d + 'px';
      w.style.left = (e.clientX - r.left - d / 2) + 'px';
      w.style.top = (e.clientY - r.top - d / 2) + 'px';
      btn.appendChild(w);
      setTimeout(() => w.remove(), 550);
    });

    $$('.auth-tab').forEach((b) => b.addEventListener('click', () => setAuthTab(b.dataset.authTab)));
    $('#go-register').addEventListener('click', () => setAuthTab('register'));
    $('#go-login').addEventListener('click', () => setAuthTab('login'));
    $('#btn-fill-demo').addEventListener('click', () => { $('#l-user').value = 'owner'; $('#l-pass').value = 'smarthome123'; });
    $('#form-login').addEventListener('submit', handleLogin);
    $('#form-register').addEventListener('submit', handleRegister);
    $('#btn-signout').addEventListener('click', signOut);

    $('#btn-back-homes').addEventListener('click', () => openHomeHub('/homes'));
    $('#btn-open-mac-modal').addEventListener('click', () => openMacModal(null));
    $('#btn-empty-mac').addEventListener('click', () => openMacModal(null));
    $('#btn-open-widget-modal').addEventListener('click', openWidgetModal);
    $('#btn-empty-widget').addEventListener('click', openWidgetModal);
    $('#btn-open-conn-modal').addEventListener('click', openConnModal);
    $('#btn-banner-conn').addEventListener('click', openConnModal);
    $('#btn-top-conn').addEventListener('click', () => { if (app.conn === 'off') openConnModal(); else setServerConn('off'); });
    $('#btn-reset-ws').addEventListener('click', async () => {
      if (!app.home) return;
      const r = await api('GET', `/api/homes/${app.home.id}`);
      app.home = r.home;
      renderWidgets();
      toast('Workspace refreshed from server.', 'info');
    });

    $$('[data-close-modal]').forEach((b) => b.addEventListener('click', () => { $('#' + b.dataset.closeModal).hidden = true; }));
    $$('.modal').forEach((m) => m.addEventListener('click', (e) => { if (e.target === m) m.hidden = true; }));
    $('#btn-close-bind').addEventListener('click', () => { $('#custom-bind-panel').hidden = true; });

    $('#btn-add-field-row').addEventListener('click', () => addMacFieldRow({}));
    $('#btn-cancel-mac-edit').addEventListener('click', resetMacForm);
    $('#mac-form').addEventListener('submit', saveMacDevice);

    $('#btn-copy-access').addEventListener('click', () => {
      if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText($('#c-access-url').value);
      toast('Home link copied to clipboard.', 'ok');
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
        await persistWidgets();
        renderWidgets();
        toast('Widget removed.', 'info');
        return;
      }
      if (e.target.closest('#btn-alarm-mute')) { sendCmd('mute', '1'); return; }
      if (e.target.closest('[data-clear-log]') && app.home) {
        await api('DELETE', `/api/homes/${app.home.id}/logs`);
        app.eventLogs = [];
        renderLogs();
        return;
      }
      const jp = e.target.closest('[data-json-pause]');
      if (jp) { app.jsonPaused = !app.jsonPaused; jp.innerHTML = app.jsonPaused ? iconHtml('play', 'ico-sm') + 'Resume' : iconHtml('pause', 'ico-sm') + 'Pause'; return; }
      const jc = e.target.closest('[data-json-copy]');
      if (jc) { const pre = $(`[data-json-pre="${jc.dataset.jsonCopy}"]`); if (pre && navigator.clipboard) navigator.clipboard.writeText(pre.textContent); toast('Raw JSON copied.', 'ok'); return; }
      if (e.target.closest('[data-export-csv]')) exportCsv();
    });

    document.addEventListener('input', (e) => {
      if (e.target.matches('[data-bright-slider]')) {
        app.sliderBusy = true;
        $$('[data-bright-out]').forEach((o) => { o.textContent = e.target.value; });
      }
    });
    document.addEventListener('change', (e) => {
      if (e.target.matches('[data-bright-slider]')) { app.sliderBusy = false; sendCmd('led_bright', e.target.value); }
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

  function exportCsv() {
    if (!app.history.length) { toast('No telemetry samples to export yet.', 'warn'); return; }
    const head = 'time,light_pct,air_pct,bedroom_temp_C,kitchen_temp_C,kitchen_hum_pct';
    const rows = app.history.map((r) => [new Date(r.t).toISOString(), r.base.light ?? '', r.base.air ?? '', r.base.n2_temp ?? '', r.base.n3_temp ?? '', r.base.n3_hum ?? ''].join(','));
    const blob = new Blob([head + '\n' + rows.join('\n')], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'smart_home_telemetry.csv';
    document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }

  // ============================ BOOT ============================
  function injectStaticIcons() {
    $$('[data-ico]').forEach((el) => { el.innerHTML = iconHtml(el.dataset.ico, el.classList.contains('empty-ico') ? 'ico-lg' : ''); });
  }

  async function init() {
    injectStaticIcons();
    initDrag();
    bindEvents();

    try {
      const h = await api('GET', '/api/health');
      $('#db-text').textContent = h.database === 'postgresql' ? 'Cloud PostgreSQL' : 'Server SQLite';
    } catch (e) {
      $('#db-text').textContent = 'Backend Offline';
    }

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
    setInterval(drawTft, 100);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
