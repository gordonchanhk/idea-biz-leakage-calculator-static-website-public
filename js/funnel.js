/* ============================================================================
   SVG Funnel renderer — two segmented funnels (Competitor vs PayPal).
   Money leaks out the sides at each gate; PayPal's bars lengthen and its net
   TPV counts up as gates unlock. Bars are JS-tweened for smoothness.
   Exposed as window.Funnel.
   ============================================================================ */
(function (global) {
  'use strict';
  const M = global.LeakageModel;
  const SVGNS = 'http://www.w3.org/2000/svg';
  const reduced = /[?&]nofx\b/.test(location.search) || matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---- geometry -----------------------------------------------------------
  const VBW = 760, VBH = 416;
  const cx = { comp: 206, pp: 554 };          // funnel centre per side
  const MAXW = 232;                            // width of the eTPV (top) bar
  const BARH = 30;
  const ROWY = [78, 136, 194, 252, 310, 368];  // y for each of the 6 stages
  const CX_MID = VBW / 2;

  // 6 stage rows; 5 of them follow a gate transition (the leak happens above them)
  const STAGES = [
    { key: 'etpv',  gate: null,         label: 'eTPV' },
    { key: 'conv',  gate: 'conversion', label: 'Conversion' },
    { key: 'appr',  gate: 'approval',   label: 'Approval' },
    { key: 'fraud', gate: 'fraud',      label: 'Fraud' },
    { key: 'disp',  gate: 'dispute',    label: 'Disputes' },
    { key: 'net',   gate: 'value',      label: 'Net + BNPL' },
  ];

  // cumulative retained volume at each stage (reconciles exactly to provider.net)
  function vals(p) {
    const ab = p.approvedBase;
    return [
      p.eTPV,                                    // etpv
      p.completed,                               // conversion
      ab,                                        // approval
      ab * (1 - p.fraudRate),                    // fraud
      ab * (1 - p.fraudRate - p.dispRate),       // disputes
      p.net,                                     // net (+ BNPL uplift)
    ];
  }

  function el(tag, attrs, html) {
    const e = document.createElementNS(SVGNS, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (html != null) e.innerHTML = html;
    return e;
  }

  function create(container) {
    container.classList.add('funnel-wrap');
    const svg = el('svg', { viewBox: `0 0 ${VBW} ${VBH}`, class: 'funnel-svg', preserveAspectRatio: 'xMidYMid meet' });

    // defs: gradients + droplet
    svg.appendChild(el('defs', {}, `
      <linearGradient id="gPP" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#009cde"/><stop offset="1" stop-color="#0070ba"/>
      </linearGradient>
      <linearGradient id="gComp" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#9ca3af"/><stop offset="1" stop-color="#6b7280"/>
      </linearGradient>
      <linearGradient id="wallPP" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#009cde" stop-opacity=".14"/><stop offset="1" stop-color="#0070ba" stop-opacity=".05"/>
      </linearGradient>
      <linearGradient id="wallComp" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#9ca3af" stop-opacity=".16"/><stop offset="1" stop-color="#6b7280" stop-opacity=".05"/>
      </linearGradient>
    `));

    const groups = {};
    ['comp', 'pp'].forEach((side) => {
      const g = el('g', { class: 'fn-side fn-' + side });
      // funnel wall (silhouette) behind the bars
      const wall = el('path', { class: 'fn-wall', fill: side === 'pp' ? 'url(#wallPP)' : 'url(#wallComp)' });
      g.appendChild(wall);

      // header: provider name + net
      const sign = side === 'comp' ? -1 : 1;
      const head = el('text', { class: 'fn-name', x: cx[side], y: 44, 'text-anchor': 'middle' }, side === 'pp' ? 'PayPal' : 'Competitor PSP');
      g.appendChild(head);

      // bars + value labels
      const bars = [], labels = [];
      STAGES.forEach((s, i) => {
        const rect = el('rect', { class: 'fn-bar', y: ROWY[i] - BARH / 2, height: BARH, rx: 8,
          fill: side === 'pp' ? 'url(#gPP)' : 'url(#gComp)' });
        g.appendChild(rect);
        bars.push(rect);
        const lab = el('text', { class: 'fn-val', y: ROWY[i] + 4, 'text-anchor': side === 'comp' ? 'end' : 'start' });
        g.appendChild(lab);
        labels.push(lab);
      });

      // leak groups (one per gate transition: indexes 1..5 follow a gate)
      const leaks = [];
      for (let i = 1; i < STAGES.length; i++) {
        const ly = (ROWY[i - 1] + ROWY[i]) / 2 + 4;
        const lg = el('g', { class: 'fn-leak', 'data-gate': STAGES[i].gate });
        // three droplets streaming outward+down
        for (let d = 0; d < 3; d++) {
          const drop = el('circle', { class: 'fn-drop', r: 5.5 - d * 0.7, cx: 0, cy: ly,
            fill: '#ffc439', style: `--dly:${d * 0.32}s` });
          lg.appendChild(drop);
        }
        lg.dataset.ly = ly;
        lg.dataset.sign = sign;
        g.appendChild(lg);
        leaks.push(lg);
      }

      // net headline under funnel
      const net = el('text', { class: 'fn-net', x: cx[side], y: VBH - 10, 'text-anchor': 'middle' }, '—');
      g.appendChild(net);

      groups[side] = { g, wall, bars, labels, leaks, net };
      svg.appendChild(g);
    });

    // centre gate labels (speech-bubble style)
    const center = el('g', { class: 'fn-center' });
    const centerLabels = {};
    for (let i = 1; i < STAGES.length; i++) {
      const s = STAGES[i];
      const y = (ROWY[i - 1] + ROWY[i]) / 2;
      const cg = el('g', { class: 'fn-glab', 'data-gate': s.gate });
      const w = s.label.length * 7.4 + 22;
      cg.appendChild(el('rect', { class: 'fn-glab-bg', x: CX_MID - w / 2, y: y - 14, width: w, height: 26, rx: 13 }));
      cg.appendChild(el('text', { class: 'fn-glab-tx', x: CX_MID, y: y + 4, 'text-anchor': 'middle' }, s.label));
      center.appendChild(cg);
      centerLabels[s.gate] = cg;
    }
    svg.appendChild(center);

    // gap pill (shown at climax / calculator)
    const gap = el('g', { class: 'fn-gap', opacity: 0 });
    gap.appendChild(el('rect', { class: 'fn-gap-bg', x: CX_MID - 92, y: 6, width: 184, height: 52, rx: 14 }));
    gap.appendChild(el('text', { class: 'fn-gap-lab', x: CX_MID, y: 25, 'text-anchor': 'middle' }, 'RECOVERED / YR'));
    gap.appendChild(el('text', { class: 'fn-gap-num', x: CX_MID, y: 48, 'text-anchor': 'middle' }, '—'));
    svg.appendChild(gap);

    container.innerHTML = '';
    container.appendChild(svg);

    // ---- painting ---------------------------------------------------------
    function barGeom(v, etpv, side) {
      const w = Math.max(8, MAXW * (v / etpv));
      return { w, x: cx[side] - w / 2 };
    }

    function paint(state) {
      ['comp', 'pp'].forEach((side) => {
        const gr = groups[side];
        const vv = state[side];
        const etpv = vv[0];
        const sign = side === 'comp' ? -1 : 1;
        // bars + labels
        const edges = [];
        STAGES.forEach((s, i) => {
          const { w, x } = barGeom(vv[i], etpv, side);
          gr.bars[i].setAttribute('x', x);
          gr.bars[i].setAttribute('width', w);
          const lab = gr.labels[i];
          lab.setAttribute('x', side === 'comp' ? x - 9 : x + w + 9);
          lab.textContent = M.money(vv[i], { compact: true });
          edges.push({ l: cx[side] - w / 2, r: cx[side] + w / 2 });
        });
        // wall silhouette through bar edges
        let d = 'M ' + edges[0].l + ' ' + (ROWY[0] - BARH / 2);
        for (let i = 0; i < edges.length; i++) d += ' L ' + edges[i].l + ' ' + (ROWY[i] + BARH / 2);
        for (let i = edges.length - 1; i >= 0; i--) d += ' L ' + edges[i].r + ' ' + (ROWY[i] + (i === 0 ? -BARH / 2 : BARH / 2));
        d += ' Z';
        gr.wall.setAttribute('d', d);
        // net
        gr.net.textContent = M.money(vv[5], { compact: true });
        // leaks: opacity ∝ loss fraction at that gate; droplets sit just outside the bar
        for (let i = 1; i < STAGES.length; i++) {
          const lg = gr.leaks[i - 1];
          const loss = Math.max(0, vv[i - 1] - vv[i]);
          const frac = loss / etpv;
          const op = Math.max(0, Math.min(1, Math.sqrt(frac) * 1.5));
          lg.style.opacity = op.toFixed(3);
          // anchor droplets to the wider (upper) bar's outer edge
          const wUp = Math.max(8, MAXW * (vv[i - 1] / etpv));
          const baseX = cx[side] + sign * (wUp / 2 + 10);
          Array.prototype.forEach.call(lg.querySelectorAll('.fn-drop'), (drop, di) => {
            drop.setAttribute('cx', baseX + sign * di * 9);
            drop.style.setProperty('--lx', (sign * 26) + 'px');
          });
        }
      });
      gapNum.value = state.pp[5] - state.comp[5];
    }

    // current numeric state for tweening
    let cur = null;
    let token = 0;
    const gapNum = { value: 0 };
    const gapNumEl = gap.querySelector('.fn-gap-num');

    function targetState(model) {
      return { comp: vals(model.comp), pp: vals(model.pp) };
    }

    function tweenTo(to, dur) {
      const from = { comp: cur.comp.slice(), pp: cur.pp.slice() };
      const my = ++token;
      const t0 = performance.now();
      (function frameLoop(now) {
        if (my !== token) return;
        const t = Math.min(1, (now - t0) / dur);
        const e = 1 - Math.pow(1 - t, 3);
        cur = {
          comp: from.comp.map((f, i) => f + (to.comp[i] - f) * e),
          pp:   from.pp.map((f, i)   => f + (to.pp[i]   - f) * e),
        };
        paint(cur);
        gapNumEl.textContent = M.money(gapNum.value);
        if (t < 1) requestAnimationFrame(frameLoop);
      })(t0);
    }

    function render(model, opts) {
      const o = opts || {};
      const to = targetState(model);
      if (!cur || reduced) { cur = to; paint(cur); gapNumEl.textContent = M.money(gapNum.value); }
      else tweenTo(to, o.dur || 900);

      // active-gate highlight
      const ag = o.activeGate && o.activeGate !== 'all' ? o.activeGate : null;
      svg.querySelectorAll('.fn-glab').forEach((n) => n.classList.toggle('is-active', n.dataset.gate === ag));
      svg.querySelectorAll('.fn-leak').forEach((n) => n.classList.toggle('is-active', n.dataset.gate === ag));

      // gap pill
      gap.setAttribute('opacity', o.showGap ? 1 : 0);
      gap.classList.toggle('on', !!o.showGap);
    }

    return { render, el: container, svg };
  }

  global.Funnel = { create, STAGES };
})(typeof window !== 'undefined' ? window : this);
