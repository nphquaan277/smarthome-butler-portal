/*
 * static/charts.js - Vibrant, Friendly High-DPI Canvas Charts for Smart Home Portal.
 * Includes: LineChart, BarChart (multi-color normalized), DonutChart, HeatmapChart, Sparkline.
 */
(function (global) {
  'use strict';

  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const isNum = (v) => typeof v === 'number' && isFinite(v);
  const pad2 = (n) => String(n).padStart(2, '0');
  const fmtTime = (d) => `${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`;

  const BAR_PALETTE = [
    ['#60A5FA', '#2563EB'], // Sky Blue
    ['#34D399', '#059669'], // Mint Emerald
    ['#FBBF24', '#D97706'], // Sunny Amber
    ['#A78BFA', '#7C3AED'], // Soft Violet
    ['#22D3EE', '#0891B2'], // Fresh Cyan
    ['#F472B6', '#DB2777'], // Rose Pink
    ['#818CF8', '#4F46E5'], // Indigo
    ['#2DD4BF', '#0D9488']  // Teal
  ];

  function roundRect(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function setupHiDpiCanvas(canvas, onResize) {
    const ctx = canvas.getContext('2d');
    const state = { w: 0, h: 0, dpr: 1 };
    const resize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      const r = parent.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      const w = Math.floor(r.width), h = Math.floor(r.height);
      if (w < 10 || h < 10) return;
      if (w === state.w && h === state.h && dpr === state.dpr) return;
      state.w = w; state.h = h; state.dpr = dpr;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      canvas.style.width = w + 'px';
      canvas.style.height = h + 'px';
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      onResize();
    };
    const ro = new ResizeObserver(resize);
    if (canvas.parentElement) ro.observe(canvas.parentElement);
    return { ctx, state, resize, ro };
  }

  function drawTooltip(ctx, canvasW, bx, by, lines, colors) {
    ctx.font = '12px "Segoe UI", system-ui, sans-serif';
    const bw = Math.max(...lines.map((l) => ctx.measureText(l).width)) + 22;
    const bh = lines.length * 18 + 12;
    if (bx + bw > canvasW - 6) bx = Math.max(6, bx - bw - 22);
    ctx.save();
    ctx.shadowColor = 'rgba(30, 58, 138, 0.12)';
    ctx.shadowBlur = 12;
    ctx.fillStyle = 'rgba(255,255,255,0.98)';
    ctx.strokeStyle = '#BFDBFE';
    ctx.lineWidth = 1;
    roundRect(ctx, bx, by, bw, bh, 10);
    ctx.fill();
    ctx.restore();
    ctx.strokeStyle = '#BFDBFE';
    roundRect(ctx, bx, by, bw, bh, 10);
    ctx.stroke();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    lines.forEach((l, i) => {
      ctx.fillStyle = colors && colors[i] ? colors[i] : (i === 0 ? '#1E3A5F' : '#2563EB');
      ctx.font = (i === 0 ? '700 ' : '600 ') + '12px "Segoe UI", system-ui, sans-serif';
      ctx.fillText(l, bx + 11, by + 8 + i * 18);
    });
  }

  // ============================ 1. LINE CHART ============================
  class LineChart {
    constructor(canvas, opts) {
      this.c = canvas;
      this.o = opts || {};
      this.rows = [];
      this.hi = -1;
      this.mx = 0;
      this.pad = { l: 44, r: 16, t: 18, b: 28 };
      const hi = setupHiDpiCanvas(canvas, () => this.draw());
      this.ctx = hi.ctx;
      this.st = hi.state;
      this.ro = hi.ro;
      canvas.addEventListener('pointermove', (e) => {
        const r = canvas.getBoundingClientRect();
        this.mx = e.clientX - r.left;
        this.updateHover(true);
      });
      canvas.addEventListener('pointerleave', () => { this.hi = -1; this.draw(); });
    }
    destroy() { this.ro.disconnect(); }
    setSeries(series) { this.o.series = series; this.draw(); }
    setData(rows) {
      this.rows = rows || [];
      if (this.hi >= 0) this.updateHover(false);
      this.draw();
    }
    updateHover(redraw) {
      const n = this.rows.length;
      if (!n || !this.st.w) { this.hi = -1; return; }
      const W = this.st.w - this.pad.l - this.pad.r;
      this.hi = n === 1 ? 0 : clamp(Math.round((this.mx - this.pad.l) / W * (n - 1)), 0, n - 1);
      if (redraw) this.draw();
    }
    draw() {
      const ctx = this.ctx, w = this.st.w, h = this.st.h, o = this.o, p = this.pad, rows = this.rows;
      if (!w) return;
      ctx.clearRect(0, 0, w, h);
      const series = (o.series || []).filter((s) => s.visible !== false);

      let yMin = o.yMin != null ? o.yMin : 0;
      let yMax = o.yMax != null ? o.yMax : 100;
      if (o.auto) {
        let lo = Infinity, hi = -Infinity;
        rows.forEach((r) => series.forEach((s) => { const v = r[s.key]; if (isNum(v)) { lo = Math.min(lo, v); hi = Math.max(hi, v); } }));
        if (lo === Infinity) { lo = 20; hi = 80; }
        const span = Math.max(6, hi - lo);
        yMin = Math.floor(lo - span * 0.15);
        yMax = Math.ceil(hi + span * 0.15);
      }
      const X = (i) => p.l + (rows.length <= 1 ? (w - p.l - p.r) / 2 : i * (w - p.l - p.r) / (rows.length - 1));
      const Y = (v) => p.t + (1 - (v - yMin) / (yMax - yMin || 1)) * (h - p.t - p.b);

      ctx.font = '11px "Segoe UI", system-ui, sans-serif';
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'right';
      for (let k = 0; k <= 4; k++) {
        const v = yMin + (yMax - yMin) * k / 4;
        const y = Math.round(Y(v)) + 0.5;
        ctx.strokeStyle = k === 0 ? '#CBD5E1' : '#EBF2FA';
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(p.l, y); ctx.lineTo(w - p.r, y); ctx.stroke();
        ctx.fillStyle = '#64748B';
        ctx.fillText(Math.round(v) + (o.unit || ''), p.l - 7, y);
      }

      (o.thresholds || []).forEach((t) => {
        if (t.value < yMin || t.value > yMax) return;
        const y = Math.round(Y(t.value)) + 0.5;
        ctx.save();
        ctx.setLineDash([5, 4]);
        ctx.strokeStyle = t.color;
        ctx.globalAlpha = 0.85;
        ctx.beginPath(); ctx.moveTo(p.l, y); ctx.lineTo(w - p.r, y); ctx.stroke();
        ctx.restore();
        ctx.fillStyle = t.color;
        ctx.font = '600 10.5px "Segoe UI", system-ui, sans-serif';
        ctx.textAlign = 'right';
        ctx.fillText(t.label, w - p.r - 4, y - 8);
      });

      if (!rows.length) {
        ctx.textAlign = 'center';
        ctx.fillStyle = '#94A3B8';
        ctx.font = '600 13px "Segoe UI", system-ui, sans-serif';
        ctx.fillText(o.empty || 'Waiting for live sensor data...', (p.l + w - p.r) / 2, (p.t + h - p.b) / 2);
        return;
      }

      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillStyle = '#64748B';
      ctx.font = '11px "Segoe UI", system-ui, sans-serif';
      const nl = Math.min(4, rows.length);
      for (let k = 0; k < nl; k++) {
        const i = nl === 1 ? 0 : Math.round(k * (rows.length - 1) / (nl - 1));
        ctx.fillText(fmtTime(new Date(rows[i].t)), clamp(X(i), p.l + 28, w - p.r - 28), h - p.b + 8);
      }

      series.forEach((s) => {
        const segs = [];
        let cur = null;
        rows.forEach((r, i) => {
          const v = r[s.key];
          if (!isNum(v)) { cur = null; return; }
          if (!cur) { cur = []; segs.push(cur); }
          cur.push([X(i), Y(clamp(v, yMin, yMax))]);
        });
        if (s.fill) {
          const g = ctx.createLinearGradient(0, p.t, 0, h - p.b);
          g.addColorStop(0, s.color + '40');
          g.addColorStop(1, s.color + '04');
          ctx.fillStyle = g;
          segs.forEach((sg) => {
            ctx.beginPath();
            ctx.moveTo(sg[0][0], h - p.b);
            sg.forEach(([x, y]) => ctx.lineTo(x, y));
            ctx.lineTo(sg[sg.length - 1][0], h - p.b);
            ctx.closePath();
            ctx.fill();
          });
        }
        ctx.strokeStyle = s.color;
        ctx.lineWidth = 2.6;
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';
        segs.forEach((sg) => {
          ctx.beginPath();
          sg.forEach(([x, y], j) => (j ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
          if (sg.length === 1) ctx.arc(sg[0][0], sg[0][1], 3, 0, Math.PI * 2);
          ctx.stroke();
          // Glowing end dot
          const last = sg[sg.length - 1];
          ctx.beginPath(); ctx.arc(last[0], last[1], 3.8, 0, Math.PI * 2);
          ctx.fillStyle = '#fff'; ctx.fill();
          ctx.strokeStyle = s.color; ctx.lineWidth = 2.2; ctx.stroke();
        });
      });

      if (this.hi >= 0 && this.hi < rows.length) {
        const r = rows[this.hi];
        const x = X(this.hi);
        ctx.strokeStyle = '#93C5FD';
        ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.moveTo(x + 0.5, p.t); ctx.lineTo(x + 0.5, h - p.b); ctx.stroke();
        const lines = [fmtTime(new Date(r.t))];
        const colors = ['#475569'];
        series.forEach((s) => {
          const v = r[s.key];
          if (isNum(v)) {
            ctx.beginPath();
            ctx.arc(x, Y(clamp(v, yMin, yMax)), 4.6, 0, Math.PI * 2);
            ctx.fillStyle = '#fff'; ctx.fill();
            ctx.strokeStyle = s.color; ctx.lineWidth = 2.4; ctx.stroke();
          }
          lines.push(`${s.label}: ${isNum(v) ? v.toFixed(s.dec || 0) : '--'}${s.unit || ''}`);
          colors.push(s.color);
        });
        drawTooltip(ctx, w, x + 12, p.t + 4, lines, colors);
      }
    }
  }

  // ============================ 2. BAR CHART (MULTI-COLOR) ============================
  class BarChart {
    constructor(canvas, opts) {
      this.c = canvas;
      this.o = opts || {};
      this.bars = [];
      this.hoverIdx = -1;
      this.pad = { l: 42, r: 16, t: 26, b: 44 };
      const hi = setupHiDpiCanvas(canvas, () => this.draw());
      this.ctx = hi.ctx;
      this.st = hi.state;
      this.ro = hi.ro;
      canvas.addEventListener('pointermove', (e) => {
        const r = canvas.getBoundingClientRect();
        this.onMove(e.clientX - r.left);
      });
      canvas.addEventListener('pointerleave', () => { this.hoverIdx = -1; this.draw(); });
    }
    destroy() { this.ro.disconnect(); }
    setBars(bars) { this.bars = bars || []; this.draw(); }
    onMove(mx) {
      const n = this.bars.length;
      if (!n || !this.st.w) { this.hoverIdx = -1; return; }
      const W = this.st.w - this.pad.l - this.pad.r;
      const idx = Math.floor((mx - this.pad.l) / (W / n));
      const next = (idx >= 0 && idx < n) ? idx : -1;
      if (next !== this.hoverIdx) { this.hoverIdx = next; this.draw(); }
    }
    draw() {
      const ctx = this.ctx, w = this.st.w, h = this.st.h, p = this.pad, bars = this.bars;
      if (!w) return;
      ctx.clearRect(0, 0, w, h);

      if (!bars.length) {
        ctx.textAlign = 'center'; ctx.fillStyle = '#94A3B8'; ctx.font = '600 13px "Segoe UI", system-ui, sans-serif';
        ctx.fillText('Add sensors or connect to compare metrics', w / 2, h / 2);
        return;
      }

      const normalized = !!this.o.normalized;
      const maxVal = normalized ? 100 : Math.max(100, ...bars.map((b) => isNum(b.max) ? b.max : (isNum(b.value) ? b.value * 1.2 : 100)));
      const plotW = w - p.l - p.r;
      const plotH = h - p.t - p.b;
      const Y = (v) => p.t + (1 - clamp(v, 0, maxVal) / maxVal) * plotH;

      ctx.font = '11px "Segoe UI", system-ui, sans-serif';
      ctx.textBaseline = 'middle'; ctx.textAlign = 'right';
      for (let k = 0; k <= 4; k++) {
        const v = maxVal * k / 4;
        const y = Math.round(Y(v)) + 0.5;
        ctx.strokeStyle = k === 0 ? '#CBD5E1' : '#EBF2FA';
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(p.l, y); ctx.lineTo(w - p.r, y); ctx.stroke();
        ctx.fillStyle = '#64748B';
        ctx.fillText(Math.round(v) + (normalized ? '%' : ''), p.l - 7, y);
      }

      const slotW = plotW / bars.length;
      const bw = clamp(slotW * 0.54, 18, 48);

      bars.forEach((b, i) => {
        const cx = p.l + slotW * (i + 0.5);
        const x = cx - bw / 2;
        const val = isNum(b.value) ? b.value : 0;
        const plotVal = normalized ? clamp((val / (b.max || 100)) * 100, 0, 100) : val;
        const topY = Y(plotVal);
        const barH = Math.max(isNum(b.value) ? 4 : 0, (p.t + plotH) - topY);

        let [cTop, cBot] = BAR_PALETTE[i % BAR_PALETTE.length];
        if (isNum(b.danger) && val >= b.danger) { cTop = '#FB7185'; cBot = '#E11D48'; }
        else if (isNum(b.warn) && val >= b.warn) { cTop = '#FBBF24'; cBot = '#D97706'; }

        if (i === this.hoverIdx) {
          ctx.fillStyle = '#EFF6FF';
          roundRect(ctx, cx - slotW * 0.44, p.t, slotW * 0.88, plotH, 9);
          ctx.fill();
        }

        ctx.fillStyle = '#F1F5F9';
        roundRect(ctx, x, p.t, bw, plotH, 8);
        ctx.fill();

        if (barH > 0) {
          const gr = ctx.createLinearGradient(0, topY, 0, p.t + plotH);
          gr.addColorStop(0, cTop);
          gr.addColorStop(1, cBot);
          ctx.fillStyle = gr;
          roundRect(ctx, x, topY, bw, barH, 8);
          ctx.fill();
        }

        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        ctx.font = '700 11.5px "Segoe UI", system-ui, sans-serif';
        ctx.fillStyle = '#1E3A5F';
        ctx.fillText(isNum(b.value) ? `${Math.round(b.value * 10) / 10}${b.unit || ''}` : '--', cx, Math.max(p.t + 12, topY - 4));

        ctx.textBaseline = 'top';
        ctx.font = '600 11px "Segoe UI", system-ui, sans-serif';
        ctx.fillStyle = '#334155';
        const lbl = b.label.length > 11 ? b.label.slice(0, 10) + '..' : b.label;
        ctx.fillText(lbl, cx, p.t + plotH + 7);
        if (b.sub) {
          ctx.font = '10px "Segoe UI", system-ui, sans-serif';
          ctx.fillStyle = '#64748B';
          ctx.fillText(b.sub.length > 12 ? b.sub.slice(0, 11) + '..' : b.sub, cx, p.t + plotH + 22);
        }
      });

      if (this.hoverIdx >= 0 && this.hoverIdx < bars.length) {
        const b = bars[this.hoverIdx];
        const cx = p.l + slotW * (this.hoverIdx + 0.5);
        const lines = [
          b.label + (b.sub ? ` (${b.sub})` : ''),
          `Current: ${isNum(b.value) ? b.value.toFixed(1) + (b.unit || '') : 'Offline'}`
        ];
        if (isNum(b.warn) || isNum(b.danger)) lines.push(`Warn ${b.warn ?? '--'} · Danger ${b.danger ?? '--'}`);
        drawTooltip(ctx, w, cx + 10, p.t + 6, lines);
      }
    }
  }

  // ============================ 3. DONUT CHART ============================
  class DonutChart {
    constructor(canvas, opts) {
      this.c = canvas;
      this.o = opts || {};
      this.slices = [];
      this.centerTitle = '0';
      this.centerSub = 'Sensors';
      this.hoverIdx = -1;
      const hi = setupHiDpiCanvas(canvas, () => this.draw());
      this.ctx = hi.ctx;
      this.st = hi.state;
      this.ro = hi.ro;
      canvas.addEventListener('pointermove', (e) => {
        const r = canvas.getBoundingClientRect();
        this.onMove(e.clientX - r.left, e.clientY - r.top);
      });
      canvas.addEventListener('pointerleave', () => { this.hoverIdx = -1; this.draw(); });
    }
    destroy() { this.ro.disconnect(); }
    setData(slices, centerTitle, centerSub) {
      this.slices = (slices || []).filter((s) => s.value > 0);
      this.centerTitle = centerTitle || '0';
      this.centerSub = centerSub || '';
      this.draw();
    }
    onMove(mx, my) {
      const w = this.st.w, h = this.st.h;
      if (!w || !this.slices.length) return;
      const cx = Math.min(w * 0.34, h * 0.52), cy = h * 0.5;
      const R = Math.min(cx - 10, cy - 10);
      const dx = mx - cx, dy = my - cy, dist = Math.hypot(dx, dy);
      let next = -1;
      if (dist >= R * 0.52 && dist <= R + 6) {
        let ang = Math.atan2(dy, dx) + Math.PI / 2;
        if (ang < 0) ang += Math.PI * 2;
        const total = this.slices.reduce((a, b) => a + b.value, 0) || 1;
        let acc = 0;
        for (let i = 0; i < this.slices.length; i++) {
          const sweep = (this.slices[i].value / total) * Math.PI * 2;
          if (ang >= acc && ang <= acc + sweep) { next = i; break; }
          acc += sweep;
        }
      }
      if (next !== this.hoverIdx) { this.hoverIdx = next; this.draw(); }
    }
    draw() {
      const ctx = this.ctx, w = this.st.w, h = this.st.h;
      if (!w) return;
      ctx.clearRect(0, 0, w, h);

      const cx = Math.min(w * 0.33, h * 0.5 + 8), cy = h * 0.5;
      const R = clamp(Math.min(cx - 12, cy - 12), 42, 84);
      const rIn = R * 0.62;
      const total = this.slices.reduce((a, b) => a + b.value, 0);

      if (!total) {
        ctx.beginPath(); ctx.arc(cx, cy, (R + rIn) / 2, 0, Math.PI * 2);
        ctx.strokeStyle = '#E2E8F0'; ctx.lineWidth = R - rIn; ctx.stroke();
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillStyle = '#94A3B8'; ctx.font = '600 12.5px "Segoe UI", system-ui, sans-serif';
        ctx.fillText('Waiting for sensors', w / 2, cy);
        return;
      }

      let a0 = -Math.PI / 2;
      this.slices.forEach((s, i) => {
        const sweep = (s.value / total) * Math.PI * 2;
        const gap = this.slices.length > 1 ? 0.035 : 0;
        const rad = i === this.hoverIdx ? R + 4 : R;
        ctx.beginPath();
        ctx.arc(cx, cy, rad, a0 + gap / 2, a0 + sweep - gap / 2);
        ctx.arc(cx, cy, rIn, a0 + sweep - gap / 2, a0 + gap / 2, true);
        ctx.closePath();
        ctx.fillStyle = s.color;
        ctx.fill();
        a0 += sweep;
      });

      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = '#1E3A5F'; ctx.font = '700 24px "Segoe UI", system-ui, sans-serif';
      const activeSlice = this.hoverIdx >= 0 ? this.slices[this.hoverIdx] : null;
      ctx.fillText(activeSlice ? String(activeSlice.value) : this.centerTitle, cx, cy - 8);
      ctx.fillStyle = '#64748B'; ctx.font = '600 11px "Segoe UI", system-ui, sans-serif';
      ctx.fillText(activeSlice ? activeSlice.label : this.centerSub, cx, cy + 12);

      const lx = cx + R + 22;
      if (lx + 90 < w) {
        const rowH = 27;
        const startY = Math.max(14, cy - (this.slices.length * rowH) / 2);
        this.slices.forEach((s, i) => {
          const ry = startY + i * rowH;
          const pct = Math.round((s.value / total) * 100);
          if (i === this.hoverIdx) {
            ctx.fillStyle = '#EFF6FF';
            roundRect(ctx, lx - 6, ry - 4, w - lx - 4, 23, 7);
            ctx.fill();
          }
          ctx.fillStyle = s.color;
          roundRect(ctx, lx, ry + 2, 11, 11, 3.5);
          ctx.fill();
          ctx.textAlign = 'left'; ctx.textBaseline = 'top';
          ctx.font = '600 12.5px "Segoe UI", system-ui, sans-serif';
          ctx.fillStyle = '#1E293B';
          ctx.fillText(s.label, lx + 17, ry);
          ctx.textAlign = 'right';
          ctx.fillStyle = '#64748B';
          ctx.font = '600 12px "Segoe UI", system-ui, sans-serif';
          ctx.fillText(`${s.value} (${pct}%)`, w - 12, ry + 1);
        });
      }
    }
  }

  // ============================ 4. THRESHOLD HEATMAP ============================
  class HeatmapChart {
    constructor(canvas, opts) {
      this.c = canvas;
      this.o = opts || {};
      this.matrix = [];
      this.hoverCell = null;
      this.pad = { l: 112, r: 12, t: 18, b: 28 };
      const hi = setupHiDpiCanvas(canvas, () => this.draw());
      this.ctx = hi.ctx;
      this.st = hi.state;
      this.ro = hi.ro;
      canvas.addEventListener('pointermove', (e) => {
        const r = canvas.getBoundingClientRect();
        this.onMove(e.clientX - r.left, e.clientY - r.top);
      });
      canvas.addEventListener('pointerleave', () => { this.hoverCell = null; this.draw(); });
    }
    destroy() { this.ro.disconnect(); }
    setMatrix(rows) { this.matrix = rows || []; this.draw(); }
    onMove(mx, my) {
      const m = this.matrix;
      if (!m.length || !this.st.w) { this.hoverCell = null; return; }
      const p = this.pad, plotW = this.st.w - p.l - p.r, plotH = this.st.h - p.t - p.b;
      const cols = Math.max(1, ...m.map((r) => r.cells.length));
      const rIdx = Math.floor((my - p.t) / (plotH / m.length));
      const cIdx = Math.floor((mx - p.l) / (plotW / cols));
      this.hoverCell = (rIdx >= 0 && rIdx < m.length && cIdx >= 0 && cIdx < m[rIdx].cells.length) ? { r: rIdx, c: cIdx } : null;
      this.draw();
    }
    cellColor(norm, hasVal) {
      if (!hasVal) return '#F1F5F9';
      if (norm < 0.35) return '#93C5FD'; // Calm Sky Blue
      if (norm < 0.58) return '#34D399'; // Active Mint
      if (norm < 0.78) return '#FBBF24'; // Warm Amber
      return '#FB7185';                  // Vivid Coral Alert
    }
    draw() {
      const ctx = this.ctx, w = this.st.w, h = this.st.h, p = this.pad, m = this.matrix;
      if (!w) return;
      ctx.clearRect(0, 0, w, h);

      if (!m.length || m.every((r) => !r.cells.length)) {
        ctx.textAlign = 'center'; ctx.fillStyle = '#94A3B8'; ctx.font = '600 13px "Segoe UI", system-ui, sans-serif';
        ctx.fillText('Collecting sensor timeline for heatmap...', w / 2, h / 2);
        return;
      }

      const cols = Math.max(1, ...m.map((r) => r.cells.length));
      const plotW = w - p.l - p.r, plotH = h - p.t - p.b;
      const cellW = plotW / cols, cellH = plotH / m.length;

      m.forEach((row, ri) => {
        const y = p.t + ri * cellH;
        ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
        ctx.font = '600 11.5px "Segoe UI", system-ui, sans-serif';
        ctx.fillStyle = '#334155';
        const name = row.label.length > 14 ? row.label.slice(0, 13) + '..' : row.label;
        ctx.fillText(name, p.l - 10, y + cellH / 2);

        for (let ci = 0; ci < cols; ci++) {
          const cell = row.cells[ci];
          const x = p.l + ci * cellW;
          const cw = Math.max(4, cellW - 4);
          const ch = Math.max(10, cellH - 5);
          ctx.fillStyle = cell ? this.cellColor(cell.norm, cell.has) : '#F1F5F9';
          roundRect(ctx, x + 2, y + 2.5, cw, ch, 5);
          ctx.fill();
          if (this.hoverCell && this.hoverCell.r === ri && this.hoverCell.c === ci) {
            ctx.strokeStyle = '#1E3A5F'; ctx.lineWidth = 2;
            roundRect(ctx, x + 2, y + 2.5, cw, ch, 5);
            ctx.stroke();
          }
        }
      });

      const items = [['Calm', '#93C5FD'], ['Normal', '#34D399'], ['Warning', '#FBBF24'], ['Alert', '#FB7185']];
      let lx = p.l, ly = h - 14;
      ctx.font = '600 11px "Segoe UI", system-ui, sans-serif'; ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
      items.forEach(([txt, col]) => {
        ctx.fillStyle = col;
        roundRect(ctx, lx, ly - 5, 11, 11, 3); ctx.fill();
        ctx.fillStyle = '#64748B';
        ctx.fillText(txt, lx + 15, ly);
        lx += ctx.measureText(txt).width + 28;
      });
      ctx.textAlign = 'right'; ctx.fillStyle = '#94A3B8';
      ctx.fillText('Older → Now', w - p.r, ly);

      if (this.hoverCell) {
        const row = m[this.hoverCell.r], cell = row && row.cells[this.hoverCell.c];
        if (cell) {
          const x = p.l + this.hoverCell.c * cellW + cellW / 2, y = p.t + this.hoverCell.r * cellH;
          const lines = [
            row.label,
            cell.has ? `Value: ${cell.raw}${row.unit || ''} (${Math.round(cell.norm * 100)}% scale)` : 'No sample',
            cell.t ? `Time: ${fmtTime(new Date(cell.t))}` : ''
          ].filter(Boolean);
          drawTooltip(ctx, w, x + 8, Math.max(6, y - 6), lines);
        }
      }
    }
  }

  // ============================ 5. SPARKLINE ============================
  class Sparkline {
    constructor(canvas, color) {
      this.c = canvas;
      this.color = color || '#3B82F6';
      this.vals = [];
      const hi = setupHiDpiCanvas(canvas, () => this.draw());
      this.ctx = hi.ctx; this.st = hi.state; this.ro = hi.ro;
    }
    destroy() { this.ro.disconnect(); }
    setValues(vals, color) {
      this.vals = (vals || []).filter(isNum);
      if (color) this.color = color;
      this.draw();
    }
    draw() {
      const ctx = this.ctx, w = this.st.w, h = this.st.h, vals = this.vals;
      if (!w) return;
      ctx.clearRect(0, 0, w, h);
      if (vals.length < 2) return;
      const lo = Math.min(...vals), hi = Math.max(...vals);
      const span = Math.max(1e-3, hi - lo);
      const X = (i) => 3 + (i * (w - 6)) / (vals.length - 1);
      const Y = (v) => 5 + (1 - (v - lo) / span) * (h - 10);

      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, this.color + '44');
      g.addColorStop(1, this.color + '04');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(X(0), h);
      vals.forEach((v, i) => ctx.lineTo(X(i), Y(v)));
      ctx.lineTo(X(vals.length - 1), h);
      ctx.closePath(); ctx.fill();

      ctx.strokeStyle = this.color; ctx.lineWidth = 2.2; ctx.lineJoin = 'round';
      ctx.beginPath();
      vals.forEach((v, i) => (i ? ctx.lineTo(X(i), Y(v)) : ctx.moveTo(X(i), Y(v))));
      ctx.stroke();

      const lx = X(vals.length - 1), ly = Y(vals[vals.length - 1]);
      ctx.beginPath(); ctx.arc(lx, ly, 3.6, 0, Math.PI * 2);
      ctx.fillStyle = this.color; ctx.fill();
    }
  }

  global.SmartCharts = { LineChart, BarChart, DonutChart, HeatmapChart, Sparkline, roundRect };
})(window);
