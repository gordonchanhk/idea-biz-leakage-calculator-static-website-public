/* ============================================================================
   Waterfall renderer + live Calculator + Moat grid.
   Exposes window.Waterfall; self-initialises the calculator + moat on load.
   ============================================================================ */
(function (global) {
  'use strict';
  const M = global.LeakageModel;
  const Funnel = global.Funnel;

  /* ---- Tooltip helper -------------------------------------------------------
     tt(label, rows)
       label  : string shown as the hover target
       rows   : array of { l: 'label', v: 'value', sep: bool, neg: bool }
     Returns an HTML string for a .tt-wrap element.
  --------------------------------------------------------------------------- */
  function tt(label, rows, opts) {
    const o = opts || {};
    const icon = o.noIcon ? '' : '<span class="tt-icon" aria-hidden="true">?</span>';
    const rowsHtml = rows.map((r) => {
      const cls = 'tt-row' + (r.sep ? ' tt-sep' : '') + (r.neg ? ' tt-neg' : '');
      return '<div class="' + cls + '"><span>' + r.l + '</span><b>' + r.v + '</b></div>';
    }).join('');
    const title = o.title ? '<div class="tt-title">' + o.title + '</div>' : '';
    return (
      '<span class="tt-wrap" tabindex="0">' +
        label + icon +
        '<div class="tt-box">' + title + rowsHtml + '</div>' +
      '</span>'
    );
  }

  /* ---- Waterfall ---------------- */
  function renderWaterfall(container, model) {
    const items = model.waterfall;
    const maxV = Math.max.apply(null, items.map((i) => Math.abs(i.value))) || 1;
    container.innerHTML = '';
    let prev = items[0].value;
    items.forEach((it) => {
      const bar = document.createElement('div');
      bar.className = 'wf-bar wf-' + it.kind;
      const colH = 100;
      let bottomPct, heightPct, deltaTxt;

      if (it.kind === 'gain') {
        bottomPct  = (prev / maxV) * colH;
        heightPct  = (it.delta / maxV) * colH;
        deltaTxt   = '+' + M.money(it.delta, { compact: true });
      } else if (it.kind === 'loss') {
        bottomPct  = (it.value / maxV) * colH;
        heightPct  = (Math.abs(it.delta) / maxV) * colH;
        deltaTxt   = M.money(it.delta, { compact: true });
      } else {
        bottomPct  = 0;
        heightPct  = (Math.abs(it.value) / maxV) * colH;
        deltaTxt   = M.money(it.value, { compact: true });
      }

      // Build tooltip for each waterfall bar
      const ttRows = waterfallTooltipRows(it, model);
      const labelHtml = ttRows.length
        ? tt(it.label, ttRows, { title: it.label + ' — how it\'s calculated', noIcon: false })
        : it.label;

      bar.innerHTML =
        '<div class="wf-col">' +
          '<div class="wf-rect" style="bottom:' + bottomPct.toFixed(1) + '%;height:' + Math.max(2, heightPct).toFixed(1) + '%">' +
            '<span class="wf-delta">' + deltaTxt + '</span>' +
          '</div>' +
        '</div>' +
        '<div class="wf-meta">' +
          '<span class="wf-label">' + labelHtml + '</span>' +
          (it.product ? '<span class="wf-product">' + it.product + '</span>' : '<span class="wf-product">&nbsp;</span>') +
          '<span class="wf-val">' + M.money(it.value, { compact: true }) + '</span>' +
        '</div>';
      container.appendChild(bar);
      if (it.kind === 'gain' || it.kind === 'loss') prev = it.value;
    });
  }

  // Build tooltip rows for each waterfall step
  function waterfallTooltipRows(it, model) {
    const p = model.pp;
    const c = model.comp;
    const inp = model.input;

    switch (it.key) {
      case 'base':
        return [
          { l: 'eTPV',                  v: M.money(inp.eTPV, { compact: true }) },
          { l: '× Conversion rate',     v: M.pct(inp.cr.comp, 2) },
          { l: '= Completed',           v: M.money(c.completed, { compact: true }) },
          { l: '× Approval rate',       v: M.pct(inp.ar.comp, 2) },
          { l: '= Approved',            v: M.money(c.approvedBase, { compact: true }) },
          { l: '− Fraud loss',          v: M.money(c.fraudLoss, { compact: true }), sep: true },
          { l: '− Dispute loss',        v: M.money(c.dispLoss, { compact: true }) },
          { l: '− PSP fee',             v: M.money(c.feeCost, { compact: true }) },
          { l: '= Competitor net',      v: M.money(c.net, { compact: true }), sep: true },
        ];
      case 'conversion':
        return [
          { l: 'PayPal CR',             v: M.pct(inp.cr.pp, 2) + ' vs ' + M.pct(inp.cr.comp, 2) },
          { l: 'Extra completed vol',   v: M.money((inp.cr.pp - inp.cr.comp) * inp.eTPV, { compact: true }) },
          { l: 'Uplift to net',         v: M.money(it.delta, { compact: true }) },
        ];
      case 'approval':
        return [
          { l: 'PayPal AR',             v: M.pct(inp.ar.pp, 2) + ' vs ' + M.pct(inp.ar.comp, 2) },
          { l: 'Fewer false declines',  v: M.pct(inp.ar.pp - inp.ar.comp, 2) + ' of completed' },
          { l: 'Uplift to net',         v: M.money(it.delta, { compact: true }) },
        ];
      case 'fraud':
        return [
          { l: 'Competitor fraud rate', v: M.pct(inp.fraud.comp, 3) },
          { l: 'PayPal fraud rate',     v: M.pct(inp.fraud.pp, 3) },
          { l: 'Saving on approved vol',v: M.money(it.delta, { compact: true }) },
        ];
      case 'dispute':
        return [
          { l: 'Competitor dispute rate',v: M.pct(inp.disp.comp, 3) },
          { l: 'PayPal dispute rate',    v: M.pct(inp.disp.pp, 3) },
          { l: 'Saving on approved vol', v: M.money(it.delta, { compact: true }) },
        ];
      case 'bnpl':
        return [
          { l: 'BNPL / PLCC uplift',    v: M.pct(inp.uplift, 2) + ' of approved' },
          { l: 'Extra approved vol',    v: M.money(p.uplift, { compact: true }) },
          { l: 'Uplift to net',         v: M.money(it.delta, { compact: true }) },
        ];
      case 'pricing': {
        const txnComp = inp.atv > 0 ? c.approvedBase / inp.atv : 0;
        const txnPP   = inp.atv > 0 ? p.approved   / inp.atv : 0;
        const neg = it.delta < 0;
        return [
          { l: 'Competitor fee %',      v: M.pct(inp.fee.comp.pct, 2) },
          { l: 'Competitor fixed fee',  v: '€' + inp.fee.comp.fixed.toFixed(2) + ' × ' + Math.round(txnComp).toLocaleString('en-US') + ' txns' },
          { l: 'Competitor total fee',  v: M.money(c.feeCost, { compact: true }) },
          { l: 'PayPal fee %',          v: M.pct(inp.fee.pp.pct, 2), sep: true },
          { l: 'PayPal fixed fee',      v: '€' + inp.fee.pp.fixed.toFixed(2) + ' × ' + Math.round(txnPP).toLocaleString('en-US') + ' txns' },
          { l: 'PayPal total fee',      v: M.money(p.feeCost, { compact: true }) },
          { l: 'Net pricing delta',     v: M.money(it.delta, { compact: true }), sep: true, neg: neg },
        ];
      }
      case 'total':
        return [
          { l: 'Approved vol',          v: M.money(p.approved, { compact: true }) },
          { l: '− Fraud loss',          v: M.money(p.fraudLoss, { compact: true }) },
          { l: '− Dispute loss',        v: M.money(p.dispLoss, { compact: true }) },
          { l: '− PSP fee',             v: M.money(p.feeCost, { compact: true }) },
          { l: '= PayPal net',          v: M.money(p.net, { compact: true }), sep: true },
        ];
      default:
        return [];
    }
  }

  global.Waterfall = { render: renderWaterfall };

  /* ---- Moat grid ---- */
  const ICONS = {
    risk:'<path d="M12 3l7 3v6c0 4.4-3 7.6-7 9-4-1.4-7-4.6-7-9V6l7-3z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M9 12l2 2 4-4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>',
    fraud:'<path d="M12 2l8 4v5c0 5-3.5 9-8 11-4.5-2-8-6-8-11V6l8-4z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><circle cx="12" cy="11" r="2.4" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M12 13.4V16" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
    fastlane:'<path d="M3 12h12M3 7h16M3 17h9" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><path d="M16 9l3 3-3 3" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>',
    seller:'<rect x="4" y="9" width="16" height="11" rx="2" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M8 9V7a4 4 0 018 0v2" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M12 13v3" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
    bnpl:'<rect x="3" y="6" width="18" height="12" rx="2" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M3 10h18" stroke="currentColor" stroke-width="1.8"/><path d="M7 14h4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
    plcc:'<rect x="3" y="5" width="18" height="14" rx="2" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M3 9h18" stroke="currentColor" stroke-width="1.8"/><circle cx="17" cy="14" r="1.4" fill="currentColor"/>',
    pricing:'<rect x="3" y="6" width="18" height="13" rx="2" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M3 10h18" stroke="currentColor" stroke-width="1.8"/><path d="M7 14.5h2m3 0h4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
  };
  const MOAT = [
    { ico:'risk',    t:'PayPal Risk Engine',   g:'Approval',  d:'Two-sided network signal lifts auth rates and cuts false declines the card schemes alone would reject.' },
    { ico:'fraud',   t:'Fraud Protection',     g:'Fraud',     d:'Advanced protection across ACDC, Apple Pay and Google Pay — not just the branded wallet.' },
    { ico:'fastlane',t:'Fastlane',             g:'Conversion',d:'First-party, one-click guest checkout that recognises returning buyers and finishes the sale.' },
    { ico:'seller',  t:'Seller Protection',    g:'Disputes',  d:'Eligible chargebacks and item-not-received claims absorbed instead of written off.' },
    { ico:'bnpl',    t:'Pay Later (BNPL)',      g:'Value',     d:'Lifts average order value and conversion with flexible, underwritten installments.' },
    { ico:'plcc',    t:'PayPal Credit (PLCC)', g:'Value',     d:'A revolving line that drives repeat purchase and merchant loyalty.' },
    { ico:'pricing', t:'PSP Pricing',          g:'Pricing',   d:'Blended rate comparison: percentage fee plus fixed fee per transaction, applied on net captured volume.' },
  ];
  function renderMoat() {
    const grid = document.getElementById('moatGrid');
    if (!grid) return;
    grid.innerHTML = MOAT.map((m) =>
      '<div class="moat-card">' +
        '<div class="moat-ico"><svg viewBox="0 0 24 24">' + ICONS[m.ico] + '</svg></div>' +
        '<h3>' + m.t + '</h3><p>' + m.d + '</p>' +
        '<span class="moat-gate">' + m.g + '</span>' +
      '</div>').join('');
  }

  /* ---- Calculator ---- */
  function pctFmt(v)  { return (v * 100).toFixed(2) + '%'; }
  function moneyFmt(v){ return M.money(v, { compact: true }); }
  function fixedFmt(v){ return '€' + v.toFixed(2); }

  function buildControls(state, onChange) {
    const host = document.getElementById('calcControls');
    if (!host) return;

    function single(opts) {
      const wrap = document.createElement('div');
      wrap.className = 'ctrl';
      wrap.innerHTML =
        '<div class="ctrl-top"><span class="ctrl-lab">' + opts.label + '</span>' +
        '<span class="ctrl-val"></span></div>' +
        (opts.sub ? '<span class="ctrl-sub">' + opts.sub + '</span>' : '') +
        '<input type="range" min="' + opts.min + '" max="' + opts.max + '" step="' + opts.step + '">';
      const input = wrap.querySelector('input');
      const valEl = wrap.querySelector('.ctrl-val');
      input.value = opts.get();
      const sync = () => { valEl.textContent = opts.fmt(parseFloat(input.value)); };
      sync();
      input.addEventListener('input', () => { opts.set(parseFloat(input.value)); sync(); onChange(); });
      wrap._reset = () => { input.value = opts.get(); sync(); };
      host.appendChild(wrap);
      return wrap;
    }

    function pair(opts) {
      const wrap = document.createElement('div');
      wrap.className = 'ctrl';
      wrap.innerHTML =
        '<div class="ctrl-top"><span class="ctrl-lab">' + opts.label + '</span></div>' +
        (opts.sub ? '<span class="ctrl-sub">' + opts.sub + '</span>' : '') +
        '<div class="ctrl-pair">' +
          '<div class="mini"><span class="mini-lab comp">Competitor <b></b></span>' +
            '<input class="comp" type="range" min="' + opts.min + '" max="' + opts.max + '" step="' + opts.step + '"></div>' +
          '<div class="mini"><span class="mini-lab pp">PayPal <b></b></span>' +
            '<input class="pp" type="range" min="' + opts.min + '" max="' + opts.max + '" step="' + opts.step + '"></div>' +
        '</div>';
      const ci = wrap.querySelector('input.comp'), pi = wrap.querySelector('input.pp');
      const cb = wrap.querySelector('.mini-lab.comp b'), pb = wrap.querySelector('.mini-lab.pp b');
      ci.value = opts.getC(); pi.value = opts.getP();
      const sync = () => { cb.textContent = opts.fmt(parseFloat(ci.value)); pb.textContent = opts.fmt(parseFloat(pi.value)); };
      sync();
      ci.addEventListener('input', () => { opts.setC(parseFloat(ci.value)); sync(); onChange(); });
      pi.addEventListener('input', () => { opts.setP(parseFloat(pi.value)); sync(); onChange(); });
      wrap._reset = () => { ci.value = opts.getC(); pi.value = opts.getP(); sync(); };
      host.appendChild(wrap);
      return wrap;
    }

    function sectionHead(label) {
      const h = document.createElement('div');
      h.className = 'ctrl-section-head';
      h.textContent = label;
      host.appendChild(h);
    }

    const ctrls = [];

    sectionHead('Volume & Transactions');
    ctrls.push(single({ label:'Eligible TPV (annual)', sub:'Total volume entering the funnel',
      min:1_000_000, max:50_000_000, step:500_000,
      get:()=>state.eTPV, set:(v)=>state.eTPV=v, fmt:moneyFmt }));
    ctrls.push(single({ label:'Average Transaction Value (ATV)', sub:'Used to estimate transaction count for fixed-fee calculation',
      min:10, max:1000, step:5,
      get:()=>state.atv, set:(v)=>state.atv=v, fmt:(v)=>'€'+v.toFixed(0) }));

    sectionHead('PSP Pricing');
    ctrls.push(pair({ label:'Processing fee (%)', sub:'Percentage of transaction value charged by PSP',
      min:0.005, max:0.06, step:0.001,
      getC:()=>state.fee.comp.pct, getP:()=>state.fee.pp.pct,
      setC:(v)=>state.fee.comp.pct=v, setP:(v)=>state.fee.pp.pct=v, fmt:pctFmt }));
    ctrls.push(pair({ label:'Fixed fee per transaction (€)', sub:'Flat fee charged per approved transaction',
      min:0, max:1.00, step:0.01,
      getC:()=>state.fee.comp.fixed, getP:()=>state.fee.pp.fixed,
      setC:(v)=>state.fee.comp.fixed=v, setP:(v)=>state.fee.pp.fixed=v, fmt:fixedFmt }));

    sectionHead('Funnel Rates');
    ctrls.push(pair({ label:'Conversion rate', sub:'Completed checkouts ÷ eligible',
      min:.30, max:1.00, step:.005,
      getC:()=>state.cr.comp, getP:()=>state.cr.pp, setC:(v)=>state.cr.comp=v, setP:(v)=>state.cr.pp=v, fmt:pctFmt }));
    ctrls.push(pair({ label:'Approval rate', sub:'Approved ÷ attempted',
      min:.75, max:.98, step:.005,
      getC:()=>state.ar.comp, getP:()=>state.ar.pp, setC:(v)=>state.ar.comp=v, setP:(v)=>state.ar.pp=v, fmt:pctFmt }));
    ctrls.push(single({ label:'BNPL / PLCC uplift (PayPal)', sub:'Incremental approved volume',
      min:0, max:.15, step:.005,
      get:()=>state.bnplUplift, set:(v)=>state.bnplUplift=v, fmt:pctFmt }));
    ctrls.push(pair({ label:'Fraud-loss rate', sub:'Loss on approved volume',
      min:0, max:.010, step:.0005,
      getC:()=>state.fraud.comp, getP:()=>state.fraud.pp, setC:(v)=>state.fraud.comp=v, setP:(v)=>state.fraud.pp=v, fmt:pctFmt }));
    ctrls.push(pair({ label:'Dispute / chargeback-loss rate', sub:'Loss on approved volume',
      min:0, max:.010, step:.0005,
      getC:()=>state.disp.comp, getP:()=>state.disp.pp, setC:(v)=>state.disp.comp=v, setP:(v)=>state.disp.pp=v, fmt:pctFmt }));

    return ctrls;
  }

  /* ---- Build tooltip HTML for a provider breakdown ---- */
  function providerTooltipHTML(p, inp, side) {
    const isComp = side === 'comp';
    const cr   = isComp ? inp.cr.comp   : inp.cr.pp;
    const ar   = isComp ? inp.ar.comp   : inp.ar.pp;
    const fr   = isComp ? inp.fraud.comp: inp.fraud.pp;
    const dr   = isComp ? inp.disp.comp : inp.disp.pp;
    const fee  = isComp ? inp.fee.comp  : inp.fee.pp;
    const txns = inp.atv > 0 ? Math.round(p.approved / inp.atv) : 0;
    const rows = [
      { l: 'eTPV',                   v: M.money(inp.eTPV, { compact: true }) },
      { l: '× Conversion ' + M.pct(cr,2), v: M.money(p.completed, { compact: true }) },
      { l: '× Approval ' + M.pct(ar,2),   v: M.money(p.approvedBase, { compact: true }) },
    ];
    if (!isComp && p.uplift > 0) {
      rows.push({ l: '+ BNPL/PLCC uplift', v: M.money(p.uplift, { compact: true }) });
      rows.push({ l: '= Approved (incl. uplift)', v: M.money(p.approved, { compact: true }) });
    }
    rows.push({ l: '− Fraud ' + M.pct(fr,3),  v: M.money(p.fraudLoss, { compact: true }), sep: !isComp && p.uplift > 0 });
    rows.push({ l: '− Dispute ' + M.pct(dr,3), v: M.money(p.dispLoss, { compact: true }) });
    rows.push({ l: '= Gross net',              v: M.money(p.grossNet, { compact: true }), sep: true });
    rows.push({ l: '− Fee ' + M.pct(fee.pct,2) + ' + €' + fee.fixed.toFixed(2) + '×' + txns.toLocaleString('en-US'), v: M.money(p.feeCost, { compact: true }), neg: true });
    rows.push({ l: '= Net captured',           v: M.money(p.net, { compact: true }), sep: true });
    return rows;
  }

  function feeTooltipHTML(p, inp, side) {
    const isComp = side === 'comp';
    const fee  = isComp ? inp.fee.comp : inp.fee.pp;
    const txns = inp.atv > 0 ? Math.round(p.approved / inp.atv) : 0;
    const pctPart   = p.approved * fee.pct;
    const fixedPart = txns * fee.fixed;
    return [
      { l: 'Approved volume',              v: M.money(p.approved, { compact: true }) },
      { l: '× Fee rate ' + M.pct(fee.pct,2), v: M.money(pctPart, { compact: true }) },
      { l: 'Transactions (vol ÷ ATV)',     v: txns.toLocaleString('en-US') },
      { l: '× Fixed €' + fee.fixed.toFixed(2) + '/txn', v: M.money(fixedPart, { compact: true }) },
      { l: 'Total PSP fee',                v: M.money(p.feeCost, { compact: true }), sep: true },
    ];
  }

  function initCalculator() {
    const host = document.getElementById('calcControls');
    if (!host) return;
    const D = M.DEFAULTS;
    // Expose state globally so scroll.js can read it for story re-renders
    const state = global.CalcState = {
      eTPV: D.eTPV,
      atv:  D.atv,
      cr:   { comp:D.cr.comp,    pp:D.cr.pp },
      ar:   { comp:D.ar.comp,    pp:D.ar.pp },
      fraud:{ comp:D.fraud.comp, pp:D.fraud.pp },
      disp: { comp:D.disp.comp,  pp:D.disp.pp },
      bnplUplift: D.bnplUplift,
      fee:  {
        comp: { pct:D.fee.comp.pct, fixed:D.fee.comp.fixed },
        pp:   { pct:D.fee.pp.pct,   fixed:D.fee.pp.fixed   },
      },
    };

    const calcFunnel = Funnel.create(document.getElementById('calcFunnel'));
    const gapEl      = document.getElementById('calcGap');
    const compNetEl  = document.getElementById('calcCompNet');
    const ppNetEl    = document.getElementById('calcPPNet');
    const wfEl       = document.getElementById('calcWaterfall');

    // Fee summary row (injected once)
    let feeCompEl, feePPEl, compNetWrap, ppNetWrap, feeCompWrap, feePPWrap;
    const headline = document.querySelector('.calc-headline-row');
    if (headline) {
      const feeRow = document.createElement('div');
      feeRow.className = 'calc-headline-row calc-fee-row';
      feeRow.innerHTML =
        '<span>Competitor fee <b id="calcFeeComp">—</b></span>' +
        '<span>PayPal fee <b id="calcFeePP">—</b></span>';
      headline.parentNode.insertBefore(feeRow, headline.nextSibling);
      feeCompEl = document.getElementById('calcFeeComp');
      feePPEl   = document.getElementById('calcFeePP');
    }

    function recompute() {
      const model = M.compute(state);
      const inp   = model.input;
      calcFunnel.render(model, { showGap:true });
      // Notify scroll.js (and any other listener) that state has changed
      if (typeof global.onCalcChange === 'function') global.onCalcChange(state, model);
      renderWaterfall(wfEl, model);

      // ---- headline gap (no tooltip needed, it's the summary) ----
      gapEl.textContent = M.money(model.leakage);

      // ---- Competitor net with tooltip ----
      if (compNetEl) {
        const rows = providerTooltipHTML(model.comp, inp, 'comp');
        compNetEl.innerHTML = tt(M.money(model.comp.net, { compact:true }), rows, { title:'Competitor net — calculation', noIcon:false });
      }

      // ---- PayPal net with tooltip ----
      if (ppNetEl) {
        const rows = providerTooltipHTML(model.pp, inp, 'pp');
        ppNetEl.innerHTML = tt(M.money(model.pp.net, { compact:true }), rows, { title:'PayPal net — calculation', noIcon:false });
      }

      // ---- Competitor fee with tooltip ----
      if (feeCompEl) {
        const rows = feeTooltipHTML(model.comp, inp, 'comp');
        feeCompEl.innerHTML = tt(M.money(model.comp.feeCost, { compact:true }), rows, { title:'Competitor fee — breakdown', noIcon:false });
      }

      // ---- PayPal fee with tooltip ----
      if (feePPEl) {
        const rows = feeTooltipHTML(model.pp, inp, 'pp');
        feePPEl.innerHTML = tt(M.money(model.pp.feeCost, { compact:true }), rows, { title:'PayPal fee — breakdown', noIcon:false });
      }
    }

    const ctrls = buildControls(state, recompute);

    // gear-toggled config drawer
    const stage    = document.getElementById('calcStage');
    const gear     = document.getElementById('calcGear');
    const closeBtn = document.getElementById('calcClose');
    const scrim    = document.getElementById('calcScrim');
    if (stage && gear) {
      const setOpen = (on) => {
        stage.classList.toggle('open', on);
        gear.setAttribute('aria-expanded', on ? 'true' : 'false');
        if (scrim) scrim.hidden = !on;
        const drawer = document.getElementById('calcDrawer');
        if (drawer) drawer.setAttribute('aria-hidden', on ? 'false' : 'true');
      };
      gear.addEventListener('click', () => setOpen(!stage.classList.contains('open')));
      if (closeBtn) closeBtn.addEventListener('click', () => setOpen(false));
      if (scrim) scrim.addEventListener('click', () => setOpen(false));
      document.addEventListener('keydown', (e) => { if (e.key === 'Escape') setOpen(false); });
      if (/[?&](drawer|open)\b/.test(location.search)) setOpen(true);
    }

    const reset = document.getElementById('calcReset');
    if (reset) reset.addEventListener('click', () => {
      state.eTPV  = D.eTPV;
      state.atv   = D.atv;
      state.cr    = { comp:D.cr.comp,    pp:D.cr.pp };
      state.ar    = { comp:D.ar.comp,    pp:D.ar.pp };
      state.fraud = { comp:D.fraud.comp, pp:D.fraud.pp };
      state.disp  = { comp:D.disp.comp,  pp:D.disp.pp };
      state.bnplUplift = D.bnplUplift;
      state.fee   = {
        comp: { pct:D.fee.comp.pct, fixed:D.fee.comp.fixed },
        pp:   { pct:D.fee.pp.pct,   fixed:D.fee.pp.fixed   },
      };
      ctrls.forEach((c) => c._reset && c._reset());
      recompute();
    });

    recompute();
  }

  function init() { renderMoat(); initCalculator(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})(typeof window !== 'undefined' ? window : this);
