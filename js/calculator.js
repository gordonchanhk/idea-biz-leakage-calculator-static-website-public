/* ============================================================================
   Waterfall renderer + live Calculator + Moat grid.
   Exposes window.Waterfall; self-initialises the calculator + moat on load.
   ============================================================================ */
(function (global) {
  'use strict';
  const M = global.LeakageModel;
  const Funnel = global.Funnel;

  /* ---------------- Waterfall ---------------- */
  function renderWaterfall(container, model) {
    const items = model.waterfall;
    const maxV = Math.max.apply(null, items.map((i) => i.value)) || 1;
    container.innerHTML = '';
    let prev = items[0].value;
    items.forEach((it, idx) => {
      const bar = document.createElement('div');
      bar.className = 'wf-bar wf-' + it.kind;
      const colH = 100; // % of .wf-col height
      let bottomPct, heightPct, deltaTxt;
      if (it.kind === 'gain') {
        bottomPct = (prev / maxV) * colH;
        heightPct = (it.delta / maxV) * colH;
        deltaTxt = (it.delta >= 0 ? '+' : '') + M.money(it.delta, { compact: true });
      } else {
        bottomPct = 0;
        heightPct = (it.value / maxV) * colH;
        deltaTxt = M.money(it.value, { compact: true });
      }
      bar.innerHTML =
        '<div class="wf-col">' +
          '<div class="wf-rect" style="bottom:' + bottomPct.toFixed(1) + '%;height:' + Math.max(2, heightPct).toFixed(1) + '%">' +
            '<span class="wf-delta">' + deltaTxt + '</span>' +
          '</div>' +
        '</div>' +
        '<div class="wf-meta">' +
          '<span class="wf-label">' + it.label + '</span>' +
          (it.product ? '<span class="wf-product">' + it.product + '</span>' : '<span class="wf-product">&nbsp;</span>') +
          '<span class="wf-val">' + M.money(it.value, { compact: true }) + '</span>' +
        '</div>';
      container.appendChild(bar);
      if (it.kind === 'gain') prev = it.value;
    });
  }
  global.Waterfall = { render: renderWaterfall };

  /* ---------------- Moat grid ---------------- */
  const ICONS = {
    risk:'<path d="M12 3l7 3v6c0 4.4-3 7.6-7 9-4-1.4-7-4.6-7-9V6l7-3z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M9 12l2 2 4-4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>',
    fraud:'<path d="M12 2l8 4v5c0 5-3.5 9-8 11-4.5-2-8-6-8-11V6l8-4z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><circle cx="12" cy="11" r="2.4" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M12 13.4V16" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
    fastlane:'<path d="M3 12h12M3 7h16M3 17h9" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><path d="M16 9l3 3-3 3" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>',
    seller:'<rect x="4" y="9" width="16" height="11" rx="2" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M8 9V7a4 4 0 018 0v2" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M12 13v3" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
    bnpl:'<rect x="3" y="6" width="18" height="12" rx="2" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M3 10h18" stroke="currentColor" stroke-width="1.8"/><path d="M7 14h4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
    plcc:'<rect x="3" y="5" width="18" height="14" rx="2" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M3 9h18" stroke="currentColor" stroke-width="1.8"/><circle cx="17" cy="14" r="1.4" fill="currentColor"/>',
  };
  const MOAT = [
    { ico:'risk', t:'PayPal Risk Engine', g:'Approval', d:'Two-sided network signal lifts auth rates and cuts false declines the card schemes alone would reject.' },
    { ico:'fraud', t:'Fraud Protection', g:'Fraud', d:'Advanced protection across ACDC, Apple Pay and Google Pay — not just the branded wallet.' },
    { ico:'fastlane', t:'Fastlane', g:'Conversion', d:'First-party, one-click guest checkout that recognises returning buyers and finishes the sale.' },
    { ico:'seller', t:'Seller Protection', g:'Disputes', d:'Eligible chargebacks and item-not-received claims absorbed instead of written off.' },
    { ico:'bnpl', t:'Pay Later (BNPL)', g:'Value', d:'Lifts average order value and conversion with flexible, underwritten installments.' },
    { ico:'plcc', t:'PayPal Credit (PLCC)', g:'Value', d:'A revolving line that drives repeat purchase and merchant loyalty.' },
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

  /* ---------------- Calculator ---------------- */
  // slider spec: id, label, sub, get/set on state, min,max,step, fmt, klass
  function pctFmt(v){ return (v*100).toFixed(1) + '%'; }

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

    const ctrls = [];
    ctrls.push(single({ label:'Eligible TPV (annual)', sub:'Total volume entering the funnel',
      min:1_000_000, max:50_000_000, step:500_000,
      get:()=>state.eTPV, set:(v)=>state.eTPV=v, fmt:(v)=>M.money(v,{compact:true}) }));
    ctrls.push(pair({ label:'Conversion rate', sub:'Completed checkouts ÷ eligible',
      min:.30, max:.70, step:.005,
      getC:()=>state.cr.comp, getP:()=>state.cr.pp, setC:(v)=>state.cr.comp=v, setP:(v)=>state.cr.pp=v, fmt:pctFmt }));
    ctrls.push(pair({ label:'Approval rate', sub:'Approved ÷ attempted',
      min:.75, max:.98, step:.005,
      getC:()=>state.ar.comp, getP:()=>state.ar.pp, setC:(v)=>state.ar.comp=v, setP:(v)=>state.ar.pp=v, fmt:pctFmt }));
    ctrls.push(pair({ label:'Fraud-loss rate', sub:'Loss on approved volume',
      min:0, max:.010, step:.0005,
      getC:()=>state.fraud.comp, getP:()=>state.fraud.pp, setC:(v)=>state.fraud.comp=v, setP:(v)=>state.fraud.pp=v, fmt:pctFmt }));
    ctrls.push(pair({ label:'Dispute / chargeback-loss rate', sub:'Loss on approved volume',
      min:0, max:.010, step:.0005,
      getC:()=>state.disp.comp, getP:()=>state.disp.pp, setC:(v)=>state.disp.comp=v, setP:(v)=>state.disp.pp=v, fmt:pctFmt }));
    ctrls.push(single({ label:'BNPL / PLCC uplift (PayPal)', sub:'Incremental approved volume',
      min:0, max:.15, step:.005,
      get:()=>state.bnplUplift, set:(v)=>state.bnplUplift=v, fmt:pctFmt }));

    return ctrls;
  }

  function initCalculator() {
    const host = document.getElementById('calcControls');
    if (!host) return;
    // deep-clone defaults into mutable state
    const D = M.DEFAULTS;
    const state = {
      eTPV: D.eTPV,
      cr: { comp:D.cr.comp, pp:D.cr.pp },
      ar: { comp:D.ar.comp, pp:D.ar.pp },
      fraud: { comp:D.fraud.comp, pp:D.fraud.pp },
      disp: { comp:D.disp.comp, pp:D.disp.pp },
      bnplUplift: D.bnplUplift,
    };

    const calcFunnel = Funnel.create(document.getElementById('calcFunnel'));
    const gapEl = document.getElementById('calcGap');
    const compNetEl = document.getElementById('calcCompNet');
    const ppNetEl = document.getElementById('calcPPNet');
    const wfEl = document.getElementById('calcWaterfall');

    function recompute() {
      const model = M.compute(state);
      calcFunnel.render(model, { showGap:true });
      renderWaterfall(wfEl, model);
      gapEl.textContent = M.money(model.leakage);
      compNetEl.textContent = M.money(model.comp.net, { compact:true });
      ppNetEl.textContent = M.money(model.pp.net, { compact:true });
    }

    const ctrls = buildControls(state, recompute);

    // gear-toggled config drawer
    const stage = document.getElementById('calcStage');
    const gear = document.getElementById('calcGear');
    const closeBtn = document.getElementById('calcClose');
    const scrim = document.getElementById('calcScrim');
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
      state.eTPV = D.eTPV;
      state.cr = { comp:D.cr.comp, pp:D.cr.pp };
      state.ar = { comp:D.ar.comp, pp:D.ar.pp };
      state.fraud = { comp:D.fraud.comp, pp:D.fraud.pp };
      state.disp = { comp:D.disp.comp, pp:D.disp.pp };
      state.bnplUplift = D.bnplUplift;
      ctrls.forEach((c) => c._reset && c._reset());
      recompute();
    });

    recompute();
  }

  function init() { renderMoat(); initCalculator(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})(typeof window !== 'undefined' ? window : this);
