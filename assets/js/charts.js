/* Lento 1.0 charts: small dependency-free SVG chart kit.
   Colours come from CSS classes (.s-lento etc.), so day/night switching needs no re-render. */
(function () {
  'use strict';
  const NS = 'http://www.w3.org/2000/svg';
  const D = window.LENTO_DATA;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  function el(tag, attrs, parent) {
    const n = document.createElementNS(NS, tag);
    if (attrs) for (const k in attrs) if (attrs[k] != null) n.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(n);
    return n;
  }
  function svgRoot(container, w, h) {
    container.innerHTML = '';
    const s = el('svg', { viewBox: `0 0 ${w} ${h}`, width: w, height: h, role: 'img' }, container);
    const defs = el('defs', null, s);
    const p = el('pattern', { id: 'hatchLento', width: 6, height: 6, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(135)' }, defs);
    el('rect', { width: 6, height: 6, style: 'fill:var(--surface)' }, p);
    el('rect', { width: 2.4, height: 6, style: 'fill:var(--s-lento)' }, p);
    return s;
  }
  const fmt = (v, d = 1) => (v == null ? 'n/a' : (+v).toFixed(d));
  const ease = t => 1 - Math.pow(1 - t, 3);
  function tween(dur, fn) {
    if (reduce) { fn(1); return; }
    const t0 = performance.now();
    (function step(now) {
      const t = Math.min(1, (now - t0) / dur);
      fn(ease(t));
      if (t < 1) requestAnimationFrame(step);
    })(t0);
  }
  // Bar with 4px rounded data end, square at the baseline.
  function vBarPath(x, y0, w, h, r = 4) {
    if (h <= 0.5) return `M${x},${y0}h${w}v0h${-w}Z`;
    r = Math.min(r, h, w / 2);
    const y = y0 - h;
    return `M${x},${y0}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y0}Z`;
  }
  function hBarPath(x0, y, len, h, r = 4) {
    if (len <= 0.5) return `M${x0},${y}h0v${h}h0Z`;
    r = Math.min(r, len, h / 2);
    const x = x0 + len;
    return `M${x0},${y}H${x - r}Q${x},${y} ${x},${y + r}V${y + h - r}Q${x},${y + h} ${x - r},${y + h}H${x0}Z`;
  }

  /* ---------------- tooltip ---------------- */
  const tip = document.getElementById('tooltip');
  function showTip(html, evt) {
    tip.innerHTML = html; tip.hidden = false;
    const pad = 14, r = tip.getBoundingClientRect();
    let x = evt.clientX + pad, y = evt.clientY + pad;
    if (x + r.width > innerWidth - 8) x = evt.clientX - r.width - pad;
    if (y + r.height > innerHeight - 8) y = evt.clientY - r.height - pad;
    tip.style.left = x + 'px'; tip.style.top = y + 'px';
  }
  function hideTip() { tip.hidden = true; }
  const key = cls => `<i class="k" style="background:var(--${cls.replace('lentovar', 'lento')})"></i>`;
  const row = (cls, label, val) => `<div class="tt-row"><span>${key(cls)}${label}</span><b>${val}</b></div>`;

  /* ---------------- responsive helper ---------------- */
  function responsive(container, render) {
    // One ResizeObserver per container; later calls just swap the render function.
    container._render = render;
    if (!container._ro) {
      let last = Math.round(container.clientWidth);
      container._ro = new ResizeObserver(() => {
        const w = Math.round(container.clientWidth);
        if (w && Math.abs(w - last) > 4) { last = w; container._render(w, true); }
      });
      container._ro.observe(container);
    }
    return () => container._render(Math.round(container.clientWidth) || 600, false);
  }

  /* ---------------- legends + segmented controls ---------------- */
  function legend(container, items, onToggle) {
    container.innerHTML = '';
    items.forEach(it => {
      const b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('aria-pressed', 'true');
      b.innerHTML = `<span class="key ${it.cls}${it.line ? ' line' : ''}"></span>${it.label}`;
      if (onToggle) b.addEventListener('click', () => {
        const on = b.getAttribute('aria-pressed') !== 'true';
        b.setAttribute('aria-pressed', on); onToggle(it.key, on);
      }); else b.style.cursor = 'default';
      container.appendChild(b);
    });
  }
  function segmented(container, options, initial, onChange) {
    container.innerHTML = '';
    options.forEach(opt => {
      const b = document.createElement('button');
      b.type = 'button'; b.setAttribute('role', 'tab'); b.textContent = opt;
      b.setAttribute('aria-selected', opt === initial);
      b.addEventListener('click', () => {
        container.querySelectorAll('button').forEach(x => x.setAttribute('aria-selected', x === b));
        onChange(opt);
      });
      container.appendChild(b);
    });
  }
  function table(container, head, rows) {
    container.innerHTML = '<table><thead><tr>' + head.map(h => `<th>${h}</th>`).join('') + '</tr></thead><tbody>' +
      rows.map(r => '<tr>' + r.map(c => `<td>${c}</td>`).join('') + '</tr>').join('') + '</tbody></table>';
  }

  /* =========================================================
     Grouped vertical bars (Tables 2, 3, 4)
     ========================================================= */
  function groupedBars(container, cfg) {
    const prev = container._prev || {};
    const next = {};
    const render = (W, instant) => {
      const H = cfg.height || 300;
      const s = svgRoot(container, W, H);
      const padL = 34, padR = 6, padT = 22, padB = cfg.padB || 46;
      const iw = W - padL - padR, ih = H - padT - padB;
      const yMax = cfg.yMax || 100;
      const y = v => padT + ih - (v / yMax) * ih;
      (cfg.yTicks || [0, 25, 50, 75, 100]).forEach(t => {
        el('line', { x1: padL, x2: W - padR, y1: y(t), y2: y(t), class: t === 0 ? 'c-axis' : 'c-grid' }, s);
        el('text', { x: padL - 8, y: y(t) + 4, 'text-anchor': 'end', class: 'c-tick' }, s).textContent = t;
      });
      const series = cfg.series.filter(sr => !cfg.hidden || !cfg.hidden.has(sr.key));
      const G = cfg.groups.length, gw = iw / G;
      const gap = 3;
      const bw = Math.max(6, Math.min(cfg.maxBar || 34, (gw * 0.74 - gap * (series.length - 1)) / series.length));
      const groupWidth = bw * series.length + gap * (series.length - 1);
      const bars = [];
      cfg.groups.forEach((g, gi) => {
        const gx = padL + gi * gw + (gw - groupWidth) / 2;
        const gEl = el('g', null, s);
        series.forEach((sr, si) => {
          const v = cfg.value(g, sr.key);
          const x = gx + si * (bw + gap);
          const id = g.label + '|' + sr.key;
          if (v == null) {
            el('text', { x: x + bw / 2, y: y(0) - 6, 'text-anchor': 'middle', class: 'c-na' }, gEl).textContent = 'n/a';
            return;
          }
          const p = el('path', { class: `bar ${sr.cls}` }, gEl);
          const from = instant ? v : (prev[id] != null ? prev[id] : 0);
          next[id] = v;
          bars.push({ p, x, from, to: v });
          if (cfg.label && cfg.label(g, sr.key)) {
            const t = el('text', { x: x + bw / 2, y: y(v) - 6, 'text-anchor': 'middle', class: 'c-val' }, gEl);
            t.textContent = fmt(v, cfg.dec == null ? 1 : cfg.dec);
            if (!instant) { t.style.opacity = 0; setTimeout(() => (t.style.transition = 'opacity .4s', t.style.opacity = 1), 450); }
          }
        });
        // labels
        const lx = padL + gi * gw + gw / 2;
        const lines = [].concat(g.label);
        lines.forEach((ln, li) => {
          el('text', { x: lx, y: H - padB + 18 + li * 14, 'text-anchor': 'middle', class: li ? 'c-tick' : 'c-label strong' }, s).textContent = ln;
        });
        if (g.sub) el('text', { x: lx, y: H - padB + 18 + lines.length * 14, 'text-anchor': 'middle', class: 'c-tick' }, s).textContent = g.sub;
        // hover target
        const hit = el('rect', { x: padL + gi * gw, y: padT, width: gw, height: ih + 8, class: 'hit' }, s);
        hit.addEventListener('mousemove', e => {
          s.querySelectorAll('.bar').forEach(b => b.classList.add('dim'));
          gEl.querySelectorAll('.bar').forEach(b => b.classList.remove('dim'));
          showTip(`<div class="tt-h">${[].concat(g.label).join(' ')}${g.sub ? ' · ' + g.sub : ''}</div>` +
            series.map(sr => row(sr.cls, sr.label, cfg.tipVal ? cfg.tipVal(g, sr.key) : fmt(cfg.value(g, sr.key), 2))).join('') +
            (cfg.tipExtra ? cfg.tipExtra(g) : ''), e);
        });
        hit.addEventListener('mouseleave', () => { s.querySelectorAll('.bar').forEach(b => b.classList.remove('dim')); hideTip(); });
      });
      const draw = k => bars.forEach(b => {
        const v = b.from + (b.to - b.from) * k;
        b.p.setAttribute('d', vBarPath(b.x, y(0), bw, y(0) - y(v)));
      });
      if (instant) draw(1); else tween(700, draw);
      container._prev = next;
    };
    const go = responsive(container, render);
    go();
  }

  /* =========================================================
     Simple bars (ablation panels): one bar per row, colour by model
     ========================================================= */
  function simpleBars(container, items, cfg = {}) {
    const prev = container._prev || {};
    const render = (W, instant) => {
      const H = cfg.height || 250;
      const s = svgRoot(container, W, H);
      const padL = 26, padR = 4, padT = 22, padB = 44;
      const iw = W - padL - padR, ih = H - padT - padB;
      const y = v => padT + ih - (v / 100) * ih;
      [0, 50, 100].forEach(t => {
        el('line', { x1: padL, x2: W - padR, y1: y(t), y2: y(t), class: t === 0 ? 'c-axis' : 'c-grid' }, s);
        el('text', { x: padL - 6, y: y(t) + 4, 'text-anchor': 'end', class: 'c-tick' }, s).textContent = t;
      });
      const n = items.length, gw = iw / n, bw = Math.min(44, gw * 0.62);
      const bars = [], next = {};
      items.forEach((it, i) => {
        const x = padL + i * gw + (gw - bw) / 2;
        const p = el('path', { class: `bar ${D.series[it.model].cls}` }, s);
        const from = instant ? it.value : (prev[it.label] != null ? prev[it.label] : 0);
        next[it.label] = it.value;
        bars.push({ p, x, from, to: it.value });
        const t = el('text', { x: x + bw / 2, y: y(it.value) - 6, 'text-anchor': 'middle', class: 'c-val' }, s);
        t.textContent = fmt(it.value, 1);
        if (it.ours) t.style.fill = 'var(--accent)';
        const parts = it.label.split('\n');
        parts.forEach((pt, j) => el('text', { x: x + bw / 2, y: H - padB + 16 + j * 13, 'text-anchor': 'middle', class: j ? 'c-tick' : 'c-label' + (it.ours ? ' strong' : '') }, s).textContent = pt);
        const hit = el('rect', { x: padL + i * gw, y: padT, width: gw, height: ih, class: 'hit' }, s);
        hit.addEventListener('mousemove', e => showTip(`<div class="tt-h">${it.label.replace('\n', ' · ')}</div>` + row(D.series[it.model].cls, D.series[it.model].label, fmt(it.value, 2)) + (cfg.suite ? `<div class="tt-row"><span>Suite</span><b>${cfg.suite}</b></div>` : ''), e));
        hit.addEventListener('mouseleave', hideTip);
      });
      const draw = k => bars.forEach(b => b.p.setAttribute('d', vBarPath(b.x, y(0), bw, y(0) - y(b.from + (b.to - b.from) * k))));
      if (instant) draw(1); else tween(700, draw);
      container._prev = next;
    };
    responsive(container, render)();
  }

  /* =========================================================
     Horizontal bars (serving latency)
     ========================================================= */
  function hBars(container, items, cfg = {}) {
    const prev = container._prev || {};
    const render = (W, instant) => {
      const rowH = 34, padT = 4, labelW = Math.min(150, W * 0.38), valW = 92;
      const H = padT + items.length * rowH + 4;
      const s = svgRoot(container, W, H);
      const iw = W - labelW - valW;
      const max = Math.max(...items.map(i => i.v));
      const bars = [], next = {};
      items.forEach((it, i) => {
        const yy = padT + i * rowH;
        el('text', { x: labelW - 10, y: yy + rowH / 2 + 4, 'text-anchor': 'end', class: 'c-label' + (it.k === 'lento' ? ' strong' : '') }, s).textContent = it.label;
        el('rect', { x: labelW, y: yy + 8, width: iw, height: rowH - 16, rx: 4, style: 'fill:var(--surface-2)' }, s);
        const p = el('path', { class: `bar s-${it.k}` }, s);
        const from = instant ? it.v : (prev[it.label] != null ? prev[it.label] : 0);
        next[it.label] = it.v;
        bars.push({ p, y: yy + 8, h: rowH - 16, from, to: it.v });
        const t = el('text', { x: labelW + iw + 8, y: yy + rowH / 2 + 4, class: 'c-val' }, s);
        t.textContent = (it.v < 0.2 ? it.v.toFixed(3) : it.v.toFixed(2)) + ' s';
        if (it.speed) {
          const sp = el('text', { x: labelW + iw + 8 + 48, y: yy + rowH / 2 + 4, class: 'c-val' }, s);
          sp.textContent = it.speed; sp.style.fill = 'var(--accent)';
        }
        const hit = el('rect', { x: 0, y: yy, width: W, height: rowH, class: 'hit' }, s);
        hit.addEventListener('mousemove', e => showTip(`<div class="tt-h">${it.label.replace('\n', ' · ')}</div>` + row(`s-${it.k}`, cfg.what || 'Latency', it.v + ' s') + (it.speed ? `<div class="tt-row"><span>Speed-up vs. vanilla vLLM</span><b>${it.speed}</b></div>` : ''), e));
        hit.addEventListener('mouseleave', hideTip);
      });
      const draw = k => bars.forEach(b => b.p.setAttribute('d', hBarPath(labelW, b.y, Math.max(2, ((b.from + (b.to - b.from) * k) / max) * iw), b.h)));
      if (instant) draw(1); else tween(700, draw);
      container._prev = next;
    };
    responsive(container, render)();
  }

  /* =========================================================
     Table 1 line chart (ARI contraction), 3 benchmark buttons
     ========================================================= */
  function table1Chart() {
    const T = D.table1, box = document.getElementById('t1Chart');
    let bench = 'LIBERO-Pro', prevVals = [0, 0, 0, 0], prevQ = 0;
    const render = (W, instant) => {
      const H = 300, padL = 34, padR = 14, padT = 26, padB = 52;
      const s = svgRoot(box, W, H);
      const iw = W - padL - padR, ih = H - padT - padB;
      const x = i => padL + iw * (i + 0.5) / 4;
      const y = v => padT + ih - (v / 100) * ih;
      // Min ARI zone
      el('rect', { x: x(2) - iw / 8, y: padT - 10, width: iw / 4, height: ih + 10, rx: 10, class: 'c-zone' }, s);
      el('text', { x: x(2), y: padT - 14, 'text-anchor': 'middle', class: 'c-ann' }, s).textContent = 'expressivity saturation';
      [0, 25, 50, 75, 100].forEach(t => {
        el('line', { x1: padL, x2: W - padR, y1: y(t), y2: y(t), class: t ? 'c-grid' : 'c-axis' }, s);
        el('text', { x: padL - 8, y: y(t) + 4, 'text-anchor': 'end', class: 'c-tick' }, s).textContent = t;
      });
      T.aris.forEach((a, i) => {
        const words = a.replace(' (I*)', ' (I*)').split(' ');
        const half = Math.ceil(words.length / 2);
        [words.slice(0, half).join(' '), words.slice(half).join(' ')].forEach((ln, j) =>
          el('text', { x: x(i), y: H - padB + 18 + j * 14, 'text-anchor': 'middle', class: i === 2 ? 'c-label strong' : 'c-label' }, s).textContent = ln);
      });
      el('text', { x: padL, y: H - 4, class: 'c-ann' }, s).textContent = '← fewer primitives / no feedback';
      el('text', { x: W - padR, y: H - 4, 'text-anchor': 'end', class: 'c-ann' }, s).textContent = 'richer APIs, free code →';
      // ghost overall
      el('path', { class: 'c-line ghost', d: T.astra.Overall.map((v, i) => (i ? 'L' : 'M') + x(i) + ',' + y(v)).join('') }, s);
      const line = el('path', { class: 'c-line s-astra', style: 'fill:none' }, s);
      const dots = T.astra[bench].map(() => el('circle', { r: 6, class: 'c-dot s-astra' }, s));
      const labels = T.astra[bench].map(() => el('text', { 'text-anchor': 'middle', class: 'c-val' }, s));
      const qDot = el('circle', { r: 6, cx: x(2), class: 'c-dot s-qwen' }, s);
      const qLab = el('text', { x: x(2) + 12, class: 'c-val', style: 'font-weight:500' }, s);
      // gap bracket Astra ↔ Qwen at I*
      const gap = el('line', { x1: x(2), x2: x(2), style: 'stroke:var(--muted);stroke-dasharray:2 3' }, s);
      const vals = T.astra[bench], qv = T.qwen[bench];
      const draw = k => {
        const cur = vals.map((v, i) => prevVals[i] + (v - prevVals[i]) * k);
        const q = prevQ + (qv - prevQ) * k;
        line.setAttribute('d', cur.map((v, i) => (i ? 'L' : 'M') + x(i) + ',' + y(v)).join(''));
        cur.forEach((v, i) => {
          dots[i].setAttribute('cx', x(i)); dots[i].setAttribute('cy', y(v));
          labels[i].setAttribute('x', x(i)); labels[i].setAttribute('y', y(v) - 13); labels[i].textContent = v.toFixed(1);
        });
        qDot.setAttribute('cy', y(q)); qLab.setAttribute('y', y(q) + 4); qLab.textContent = 'Base Qwen ' + q.toFixed(1);
        gap.setAttribute('y1', y(cur[2]) + 8); gap.setAttribute('y2', y(q) - 8);
      };
      if (instant) draw(1); else tween(650, draw);
      prevVals = vals.slice(); prevQ = qv;
      // crosshair hover
      const cross = el('line', { y1: padT, y2: padT + ih, class: 'c-cross', style: 'opacity:0' }, s);
      const hit = el('rect', { x: padL, y: padT, width: iw, height: ih, class: 'hit' }, s);
      hit.addEventListener('mousemove', e => {
        const r = s.getBoundingClientRect();
        const px = (e.clientX - r.left) * (W / r.width);
        const i = Math.max(0, Math.min(3, Math.floor((px - padL) / (iw / 4))));
        cross.setAttribute('x1', x(i)); cross.setAttribute('x2', x(i)); cross.style.opacity = 1;
        showTip(`<div class="tt-h">${T.aris[i]}</div>` + row('s-astra', 'GPT-6 Astra · ' + bench, vals[i].toFixed(2) + '%') +
          `<div class="tt-row"><span>Overall (3 benches)</span><b>${T.astra.Overall[i]}%</b></div>` +
          (i === 2 ? row('s-qwen', 'Base Qwen at I*', qv.toFixed(2) + '%') : ''), e);
      });
      hit.addEventListener('mouseleave', () => { cross.style.opacity = 0; hideTip(); });
    };
    const go = responsive(box, render);
    segmented(document.getElementById('t1Seg'), T.benches, bench, b => { bench = b; go(); });
    legend(document.getElementById('t1Legend'), [
      { cls: 's-astra', label: 'GPT-6 Astra (zero-shot)', line: true },
      { cls: 's-qwen', label: 'Base Qwen at I*' },
      { cls: 'ghost', label: 'Overall, all three benches', line: true }
    ]);
    document.querySelector('#t1Legend .key.ghost').style.background = 'repeating-linear-gradient(90deg,var(--muted) 0 4px,transparent 4px 8px)';
    // prevent the first render animating from equal values
    go();
    table(document.getElementById('t1Table'), ['Model and ARI', 'LIBERO-Pro', 'RoboTwin', 'RoboCasa', 'Overall'],
      T.aris.map((a, i) => ['GPT-6 Astra, ' + a, ...T.benches.map(b => T.astra[b][i].toFixed(2)), T.astra.Overall[i]]).reverse()
        .concat([['Base Qwen, Min ARI (I*)', ...T.benches.map(b => T.qwen[b].toFixed(2)), T.qwen.Overall]]));
  }

  /* =========================================================
     Radar (8 benchmarks)
     ========================================================= */
  function radarChart() {
    const R = D.radar, box = document.getElementById('radar');
    const hidden = new Set();
    const order = ['qwen', 'astra', 'lento'];
    const render = (W) => {
      const H = Math.min(W * 0.96, 330), cx = W / 2, cy = H / 2 + 4, rad = Math.max(80, Math.min(W / 2 - 48, H / 2 - 24));
      const s = svgRoot(box, W, H);
      const n = R.axes.length, ang = i => -Math.PI / 2 + (i * 2 * Math.PI) / n;
      const pt = (i, v) => [cx + Math.cos(ang(i)) * rad * v / 100, cy + Math.sin(ang(i)) * rad * v / 100];
      [25, 50, 75, 100].forEach(t => el('polygon', { points: R.axes.map((_, i) => pt(i, t).join(',')).join(' '), class: 'c-grid', fill: 'none' }, s));
      R.axes.forEach((_, i) => {
        const [x, y] = pt(i, 100);
        el('line', { x1: cx, y1: cy, x2: x, y2: y, class: 'c-grid' }, s);
      });
      order.forEach(k => {
        if (hidden.has(k)) return;
        const pts = R[k].map((v, i) => pt(i, v).join(',')).join(' ');
        const poly = el('polygon', { points: pts, class: 's-' + k, style: `fill-opacity:${k === 'lento' ? .22 : .12};stroke-width:2;stroke-linejoin:round` }, s);
        if (!reduce) {
          poly.style.transformOrigin = `${cx}px ${cy}px`; poly.style.transform = 'scale(.2)'; poly.style.opacity = 0;
          poly.style.transition = 'transform .9s cubic-bezier(.2,.8,.2,1), opacity .6s';
          requestAnimationFrame(() => requestAnimationFrame(() => { poly.style.transform = 'scale(1)'; poly.style.opacity = 1; }));
        }
        R[k].forEach((v, i) => { const [x, y] = pt(i, v); el('circle', { cx: x, cy: y, r: k === 'lento' ? 3.5 : 2.5, class: 's-' + k, style: 'stroke:none' }, s); });
      });
      // Pull labels close into empty outer quadrants (esp. upper-right & lower-left) so the radar stays large & unclipped
      const labR = [106, 70, 56, 94, 96, 106, 82, 76, 96, 104];
      const labs = R.axes.map((a, i) => {
        const [lx, ly] = pt(i, labR[i] || 106);
        const isTopBottom = Math.abs(lx - cx) < 8;
        const dy = isTopBottom ? (ly < cy ? -4 : 10) : 3.5;
        const t = el('text', {
          x: lx, y: ly + dy,
          'text-anchor': isTopBottom ? 'middle' : (lx > cx ? 'start' : 'end'),
          class: 'c-label',
          style: 'font-size:10px;paint-order:stroke;stroke:var(--surface);stroke-width:3px;stroke-linejoin:round'
        }, s);
        t.textContent = a; return t;
      });
      // hover wedges
      R.axes.forEach((a, i) => {
        const a0 = ang(i) - Math.PI / n, a1 = ang(i) + Math.PI / n, rr = rad * 1.25;
        const d = `M${cx},${cy}L${cx + Math.cos(a0) * rr},${cy + Math.sin(a0) * rr}A${rr},${rr} 0 0 1 ${cx + Math.cos(a1) * rr},${cy + Math.sin(a1) * rr}Z`;
        const w = el('path', { d, class: 'hit' }, s);
        w.addEventListener('mousemove', e => {
          labs.forEach((l, j) => l.classList.toggle('strong', j === i));
          showTip(`<div class="tt-h">${a} <span style="font-weight:400;color:var(--muted)">${R.metric[i]}</span></div>` +
            ['lento', 'astra', 'qwen'].map(k => row('s-' + k, D.series[k].label, R[k][i].toFixed(2))).join(''), e);
        });
        w.addEventListener('mouseleave', () => { labs.forEach(l => l.classList.remove('strong')); hideTip(); });
      });
    };
    const go = responsive(box, render);
    legend(document.getElementById('radarLegend'), ['lento', 'astra', 'qwen'].map(k => ({ key: k, cls: 's-' + k, label: D.series[k].label })),
      (k, on) => { on ? hidden.delete(k) : hidden.add(k); go(); });
    go();
  }

  /* =========================================================
     Speed vs OOD (Generalization-Speed Frontier, Fig. 1 bottom-right)
     ========================================================= */
  function scatterChart() {
    const box = document.getElementById('scatter');
    const render = (W) => {
      const H = Math.min(W * 0.98, 330), padL = 16, padB = 30, padT = 22, padR = 10;
      const s = svgRoot(box, W, H);
      const X = v => padL + v * (W - padL - padR), Y = v => padT + (1 - v) * (H - padT - padB);
      const mk = el('marker', { id: 'arr', viewBox: '0 0 10 10', refX: 8, refY: 5, markerWidth: 7, markerHeight: 7, orient: 'auto-start-reverse' }, s.querySelector('defs'));
      el('path', { d: 'M0,0L10,5L0,10z', style: 'fill:var(--axis)' }, mk);
      const mk2 = el('marker', { id: 'arr2', viewBox: '0 0 10 10', refX: 8, refY: 5, markerWidth: 6, markerHeight: 6, orient: 'auto' }, s.querySelector('defs'));
      el('path', { d: 'M0,0L10,5L0,10z', style: 'fill:var(--accent)' }, mk2);

      // Real World Deployable Zone (upper-right dashed box, matching Fig. 1)
      const zx = X(0.49), zy = Y(0.95), zw = X(0.99) - zx, zh = Y(0.42) - zy;
      const zone = el('rect', { x: zx, y: zy, width: zw, height: zh, rx: 12, style: 'fill:var(--s-prior);fill-opacity:.11;stroke:var(--s-prior);stroke-width:1.4;stroke-dasharray:5 4' }, s);
      const zt = el('text', { x: zx + zw / 2, y: zy + 16, 'text-anchor': 'middle', class: 'c-ann', style: 'font-weight:700;font-size:11px;fill:var(--accent)' }, s);
      el('tspan', { x: zx + zw / 2, dy: 0 }, zt).textContent = 'Real World';
      el('tspan', { x: zx + zw / 2, dy: 13 }, zt).textContent = 'Deployable Zone';
      if (!reduce) zone.animate([{ opacity: .55 }, { opacity: 1 }], { duration: 1800, iterations: Infinity, direction: 'alternate' });

      // Axes + italic Fig. 1 labels
      el('line', { x1: padL, y1: Y(0), x2: W - padR, y2: Y(0), class: 'c-axis', 'marker-end': 'url(#arr)' }, s);
      el('line', { x1: padL, y1: Y(0), x2: padL, y2: padT - 4, class: 'c-axis', 'marker-end': 'url(#arr)' }, s);
      el('text', { x: padL + 8, y: padT - 6, 'text-anchor': 'start', class: 'c-label', style: 'font-style:italic;font-size:11px;fill:var(--muted)' }, s).textContent = 'Zero-Shot Generalization';
      el('text', { x: W - padR - 2, y: H - 8, 'text-anchor': 'end', class: 'c-label', style: 'font-style:italic;font-size:11px;fill:var(--muted)' }, s).textContent = 'Inference Speed (1/latency)';

      const P = Object.fromEntries(D.scatter.map(p => [p.key, p]));
      // Two clean curved arrows into Lento (matching Fig. 1)
      const curvedArrow = (x1, y1, cx1, cy1, x2, y2) => {
        const path = el('path', { d: `M${x1},${y1}Q${cx1},${cy1} ${x2},${y2}`, style: 'fill:none;stroke:var(--accent);stroke-width:1.5;stroke-opacity:.75', 'marker-end': 'url(#arr2)' }, s);
        return path;
      };
      // Proprietary RUAs -> Lento
      curvedArrow(X(P.astra.x) + 12, Y(P.astra.y) + 2, X(0.48), Y(0.67), X(P.lento.x) - 16, Y(P.lento.y) + 1);
      // Base Qwen -> Lento
      curvedArrow(X(P.qwen.x) + 1, Y(P.qwen.y) - 10, X(0.51), Y(0.54), X(P.lento.x) - 15, Y(P.lento.y) + 8);

      D.scatter.forEach(p => {
        const g = el('g', { style: 'cursor:pointer' }, s);
        const cls = p.key === 'vla' ? 's-vla' : 's-' + p.key;
        const px = X(p.x), py = Y(p.y);
        if (p.key === 'lento') {
          const star = [];
          for (let i = 0; i < 10; i++) { const r = i % 2 ? 5.5 : 13, a = -Math.PI / 2 + i * Math.PI / 5; star.push([px + Math.cos(a) * r, py + Math.sin(a) * r].join(',')); }
          el('polygon', { points: star.join(' '), class: cls, style: 'stroke:var(--surface);stroke-width:2' }, g);
        } else {
          el('circle', { cx: px, cy: py, r: 7.5, class: cls, style: 'fill-opacity:.22;stroke-width:2.4' }, g);
        }
        const labelY = py + (p.key === 'lento' ? 23 : 20);
        const t = el('text', { x: px, y: labelY, 'text-anchor': 'middle', class: 'c-label strong', style: `font-size:${p.key === 'lento' ? '11.5px' : '10.5px'}${p.key === 'lento' ? ';fill:var(--accent)' : ''}` }, g);
        (p.lines || [p.label]).forEach((ln, idx) => {
          el('tspan', { x: px, dy: idx === 0 ? 0 : 12.5 }, t).textContent = ln;
        });
        if (p.subLine) {
          el('tspan', { x: px, dy: 12, style: 'font-weight:500;font-size:9.5px;fill:var(--muted)' }, t).textContent = p.subLine;
        }
        el('circle', { cx: px, cy: py, r: 22, class: 'hit' }, g);
        g.addEventListener('mousemove', e => showTip(`<div class="tt-h">${p.label}</div><div style="color:var(--muted);margin-bottom:4px">${p.sub}</div>${p.tip}`, e));
        g.addEventListener('mouseleave', hideTip);
      });
    };
    responsive(box, render)();
  }

  /* =========================================================
     Runtime race (Fig. 1 bottom centre)
     ========================================================= */
  function runtimeRace() {
    const box = document.getElementById('race');
    const R = D.runtime, horizon = 23.4, playFor = 7000;
    box.innerHTML = R.map(r => `
      <div class="lane ${r.key}">
        <div class="lane-top"><b>${r.label}</b><span class="val">${r.total}<small>s / decision</small></span></div>
        <div class="lane-bar"><div class="lane-fill"></div></div>
        ${r.infer != null ? `<div class="lane-split" title="inference + other"><i style="flex:${r.infer};background:var(--s-lento)"></i><i style="flex:${r.rest};background:#E3B969"></i></div>
          <div class="lane-count">${r.infer} s inference + ${r.rest} s other · decisions: <b data-c>0</b></div>`
        : `<div class="lane-count">proprietary API, end to end · decisions: <b data-c>0</b></div>`}
      </div>`).join('');
    const lanes = R.map((r, i) => ({ r, fill: box.children[i].querySelector('.lane-fill'), cnt: box.children[i].querySelector('[data-c]') }));
    let raf = 0, started = false;
    function play() {
      cancelAnimationFrame(raf);
      const t0 = performance.now();
      const step = now => {
        const sim = Math.min(horizon, ((now - t0) / playFor) * horizon);
        lanes.forEach(L => {
          const done = Math.floor(sim / L.r.total + 1e-9);
          const frac = sim >= horizon ? (done * L.r.total >= horizon - 1e-6 ? 1 : (sim % L.r.total) / L.r.total) : (sim % L.r.total) / L.r.total;
          L.fill.style.width = (frac * 100) + '%';
          L.cnt.textContent = done;
        });
        if (sim < horizon) raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
    }
    if (reduce) { lanes.forEach(L => { L.fill.style.width = '100%'; L.cnt.textContent = Math.floor(horizon / L.r.total + 1e-9); }); }
    else new IntersectionObserver((es, ob) => es.forEach(e => { if (e.isIntersecting && !started) { started = true; play(); ob.disconnect(); } }), { threshold: .5 }).observe(box);
    document.getElementById('raceReplay').addEventListener('click', play);
  }

  /* =========================================================
     Tables 2 / 3 / 4, ablations, serving
     ========================================================= */
  function table2Chart() {
    const T = D.table2, box = document.getElementById('t2Chart');
    const series = ['prior', 'qwen', 'astra', 'lento'].map(k => ({ key: k, cls: 's-' + k, label: D.series[k].label }));
    const hidden = new Set();
    let split = 'Unseen (zero-shot)';
    const draw = () => {
      const rows = split.startsWith('Seen') ? T.seen : T.unseen;
      groupedBars(box, {
        height: 330, series, hidden, padB: 52,
        groups: rows.map(r => ({ label: r.name, sub: r.emb, r })),
        value: (g, k) => g.r[k],
        label: (g, k) => k === 'lento',
        tipVal: (g, k) => g.r[k] == null ? (k === 'prior' ? 'unsupported / unreported' : 'n/a') : g.r[k].toFixed(2) + (k === 'prior' && g.r.priorBy ? ` (${g.r.priorBy})` : ''),
        tipExtra: g => `<div class="tt-row" style="color:var(--muted)"><span>Metric</span><b>${g.r.metric}</b></div>`
      });
    };
    segmented(document.getElementById('t2Seg'), ['Seen (held-out)', 'Unseen (zero-shot)'], split, s => { split = s; draw(); });
    legend(document.getElementById('t2Legend'), series, (k, on) => { on ? hidden.delete(k) : hidden.add(k); box._prev = {}; draw(); });
    draw();
    const A = T.average;
    document.getElementById('t2Avg').innerHTML =
      `<div class="stat"><span class="v">${A.qwen}%</span><span class="k">Base Qwen · average of all 10 splits</span></div>
       <div class="stat us"><span class="v" style="color:var(--accent)">${A.lento}%</span><span class="k">Lento (Ours) · no CoT</span></div>
       <div class="stat"><span class="v">${A.astra}%</span><span class="k">GPT-6 Astra · unconstrained, low reasoning</span></div>`;
    const all = T.seen.map(r => ['Seen', r]).concat(T.unseen.map(r => ['Unseen', r]));
    table(document.getElementById('t2Table'), ['Benchmark', 'Split', 'Metric', 'Prior Open (Best)', 'Base Qwen', 'GPT-6 Astra', 'Lento'],
      all.map(([sp, r]) => [r.name, sp, r.metric, r.prior == null ? '/' : `${r.prior} (${r.priorBy})`, r.qwen.toFixed(2), r.astra.toFixed(2), '<b>' + r.lento.toFixed(2) + '</b>'])
        .concat([['Average (10 splits)', '', 'Unified %', '/', A.qwen, A.astra, '<b>' + A.lento + '</b>']]));
  }

  function table3Chart() {
    const T = D.table3, box = document.getElementById('t3Chart');
    if (!box) return;
    const series = ['qwen', 'lento', 'astra'].map(k => ({ key: k, cls: 's-' + k, label: D.series[k].label }));
    const hidden = new Set();
    const draw = () => groupedBars(box, {
      height: 300, series, hidden, maxBar: 54,
      groups: T.caps.map((c, i) => ({ label: T.short[i], sub: c, i })),
      value: (g, k) => T[k][g.i], label: () => true,
      tipExtra: g => `<div class="tt-row" style="color:var(--muted)"><span>Lento vs. Astra</span><b>${(T.lento[g.i] - T.astra[g.i]).toFixed(2)} pp</b></div>`
    });
    legend(document.getElementById('t3Legend'), series, (k, on) => { on ? hidden.delete(k) : hidden.add(k); box._prev = {}; draw(); });
    draw();
  }

  function table4Chart() {
    const T = D.table4, box = document.getElementById('t4Chart');
    const series = ['qwen', 'lento'].map(k => ({ key: k, cls: 's-' + k, label: D.series[k].label }));
    groupedBars(box, {
      height: 300, series, maxBar: 30,
      groups: T.benches.map((b, i) => ({ label: b, sub: i < 3 ? 'multimodal QA' : 'reasoning · code', i })),
      value: (g, k) => T[k][g.i], label: (g, k) => k === 'lento',
      tipExtra: g => `<div class="tt-row" style="color:var(--muted)"><span>Change</span><b>${(T.lento[g.i] - T.qwen[g.i]).toFixed(2)} pp</b></div>`
    });
    legend(document.getElementById('t4Legend'), series);
  }

  function ablationCharts() {
    const A = D.ablation;
    let si = 0;
    const panels = [...document.querySelectorAll('#ablation .abl-panel')];
    const draw = () => panels.forEach((p, gi) => {
      const g = A.groups[gi];
      p.querySelector('.abl-take').textContent = g.take;
      simpleBars(p.querySelector('.chart'), g.rows.map(r => ({ label: r.label, value: r.v[si], model: r.model, ours: r.ours })), { suite: A.suites[si] });
    });
    segmented(document.getElementById('ablSeg'), A.suites, A.suites[0], s => { si = A.suites.indexOf(s); draw(); });
    legend(document.getElementById('ablLegend'), [
      { cls: 's-lento', label: 'Lento (Ours)' }, { cls: 's-lentovar', label: 'Lento ablated variant' },
      { cls: 's-astra', label: 'GPT-6 Astra (zero-shot reference)' }, { cls: 's-qwen', label: 'Qwen SFT, unconstrained coding' }]);
    draw();
    table(document.getElementById('ablTable'), ['Group', 'Variant', ...A.suites.slice(1), 'Avg.'],
      A.groups.flatMap(g => g.rows.map(r => [g.title, r.label, ...r.v.slice(1).map(v => v.toFixed(2)), (r.ours ? '<b>' : '') + r.v[0].toFixed(2) + (r.ours ? '</b>' : '')])));
  }

  function servingCharts() {
    const S = D.serving;
    const speed = { decode: { '8× A800': '10.3×', '8× H100': '16.2×', '1× B300': '45.1×' }, e2e: { '8× A800': '3.2×', '8× H100': '4.4×', '1× B300': '7.4×' } };
    let gpu = '1× B300';
    const draw = () => {
      hBars(document.getElementById('decodeChart'), S.decode[gpu].map(i => ({ ...i, speed: i.k === 'lento' ? speed.decode[gpu] : null })), { what: 'Decode per turn' });
      hBars(document.getElementById('e2eChart'), S.e2e[gpu].map(i => ({ ...i, speed: i.k === 'lento' ? speed.e2e[gpu] : null })), { what: 'Inter-action latency' });
    };
    segmented(document.getElementById('gpuSeg'), S.gpus, gpu, g => { gpu = g; draw(); });
    draw();
  }

  /* ---------------- boot: render each chart when it first approaches the viewport ---------------- */
  const lazy = [
    ['race', runtimeRace], ['radar', radarChart], ['scatter', scatterChart], ['t1Chart', table1Chart],
    ['ablation', ablationCharts], ['decodeChart', servingCharts], ['t2Chart', table2Chart], ['t3Chart', table3Chart], ['t4Chart', table4Chart]
  ];
  const io = new IntersectionObserver((es) => es.forEach(e => {
    if (!e.isIntersecting) return;
    io.unobserve(e.target);
    const f = lazy.find(l => l[0] === e.target.id); if (f) f[1]();
  }), { rootMargin: '0px 0px -12% 0px' });
  lazy.forEach(([id]) => { const n = document.getElementById(id); if (n) io.observe(n); });
})();
