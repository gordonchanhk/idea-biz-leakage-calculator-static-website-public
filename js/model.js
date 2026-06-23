/* ============================================================================
   Business Leakage Model  —  PayPal vs Competitor PSP
   Pure math. No DOM. Exposed as window.LeakageModel for file:// compatibility.
   All figures are ILLUSTRATIVE and meant to be overridden by the calculator.
   ============================================================================ */
(function (global) {
  'use strict';

  // Default assumptions — the story's baseline. Every one is slider-editable.
  const DEFAULTS = {
    eTPV: 10_000_000,        // annual eligible payment volume (€)
    cr:   { comp: 0.46, pp: 0.52 },   // conversion rate
    ar:   { comp: 0.85, pp: 0.89 },   // approval / auth rate
    fraud:{ comp: 0.0055, pp: 0.0018 }, // fraud-loss rate on approved vol
    disp: { comp: 0.0090, pp: 0.0030 }, // dispute / chargeback-loss rate
    bnplUplift: 0.06,        // PayPal-only incremental approved volume (BNPL/PLCC)
  };

  // Compute one provider's funnel from inputs.
  function provider(eTPV, cr, ar, fraud, disp, uplift) {
    const completed = eTPV * cr;
    const approvedBase = completed * ar;
    const approved = approvedBase * (1 + (uplift || 0));
    const fraudLoss = approved * fraud;
    const dispLoss = approved * disp;
    const net = approved - fraudLoss - dispLoss;
    return {
      eTPV, cr, ar,
      fraudRate: fraud, dispRate: disp, upliftRate: uplift || 0,
      completed,
      approved,
      approvedBase,
      uplift: approved - approvedBase,
      fraudLoss, dispLoss,
      loss: fraudLoss + dispLoss,
      net,
    };
  }

  // Progressive "frame" for the scroll story: PayPal starts identical to the
  // competitor, then each gate in `unlocked` swaps in PayPal's better rate.
  function frame(input, unlocked) {
    const i = Object.assign({}, DEFAULTS, input || {});
    const cr   = Object.assign({}, DEFAULTS.cr,   i.cr);
    const ar   = Object.assign({}, DEFAULTS.ar,   i.ar);
    const fraud= Object.assign({}, DEFAULTS.fraud,i.fraud);
    const disp = Object.assign({}, DEFAULTS.disp, i.disp);
    const eTPV = i.eTPV;
    const uplift = i.bnplUplift;
    const has = (k) => unlocked && (unlocked.has ? unlocked.has(k) : unlocked.indexOf(k) >= 0);

    const comp = provider(eTPV, cr.comp, ar.comp, fraud.comp, disp.comp, 0);
    const pp = provider(
      eTPV,
      has('conversion') ? cr.pp    : cr.comp,
      has('approval')   ? ar.pp    : ar.comp,
      has('fraud')      ? fraud.pp : fraud.comp,
      has('dispute')    ? disp.pp  : disp.comp,
      has('value')      ? uplift   : 0
    );
    return { comp, pp, leakage: pp.net - comp.net };
  }

  // Full comparison + per-gate waterfall attribution of the gap.
  function compute(input) {
    const i = Object.assign({}, DEFAULTS, input || {});
    // allow nested overrides
    const cr   = Object.assign({}, DEFAULTS.cr,   i.cr);
    const ar   = Object.assign({}, DEFAULTS.ar,   i.ar);
    const fraud= Object.assign({}, DEFAULTS.fraud,i.fraud);
    const disp = Object.assign({}, DEFAULTS.disp, i.disp);
    const eTPV = i.eTPV;
    const uplift = i.bnplUplift;

    const comp = provider(eTPV, cr.comp, ar.comp, fraud.comp, disp.comp, 0);
    const pp   = provider(eTPV, cr.pp,   ar.pp,   fraud.pp,   disp.pp,   uplift);

    const leakage = pp.net - comp.net;

    // Waterfall: start at competitor net, add each PayPal advantage in turn.
    // Each step recomputes holding later stages at competitor's level so the
    // deltas are additive and sum exactly to the total gap.
    const s0 = comp.net;
    // step 1: PayPal conversion (rest at comp levels)
    const a1 = provider(eTPV, cr.pp, ar.comp, fraud.comp, disp.comp, 0).net;
    // step 2: + PayPal approval
    const a2 = provider(eTPV, cr.pp, ar.pp, fraud.comp, disp.comp, 0).net;
    // step 3: + PayPal fraud protection
    const a3 = provider(eTPV, cr.pp, ar.pp, fraud.pp, disp.comp, 0).net;
    // step 4: + PayPal seller protection / dispute
    const a4 = provider(eTPV, cr.pp, ar.pp, fraud.pp, disp.pp, 0).net;
    // step 5: + BNPL/PLCC uplift  → equals pp.net
    const a5 = pp.net;

    const waterfall = [
      { key: 'base',       label: 'Competitor net',   value: s0,        delta: 0,        kind: 'base' },
      { key: 'conversion', label: 'Conversion',       value: a1,        delta: a1 - s0,  kind: 'gain', product: 'Fastlane · Branded checkout' },
      { key: 'approval',   label: 'Approval',         value: a2,        delta: a2 - a1,  kind: 'gain', product: 'Risk Engine' },
      { key: 'fraud',      label: 'Fraud protection', value: a3,        delta: a3 - a2,  kind: 'gain', product: 'ACDC · Apple/Google Pay' },
      { key: 'dispute',    label: 'Seller Protection',value: a4,        delta: a4 - a3,  kind: 'gain', product: 'CBP · SPP dispute automation' },
      { key: 'bnpl',       label: 'BNPL / PLCC',      value: a5,        delta: a5 - a4,  kind: 'gain', product: 'AOV uplift · loyalty' },
      { key: 'total',      label: 'PayPal net',       value: pp.net,    delta: 0,        kind: 'total' },
    ];

    return { input: { eTPV, cr, ar, fraud, disp, uplift }, comp, pp, leakage, waterfall };
  }

  // ---- formatting helpers (shared by views) -------------------------------
  function money(n, opts) {
    const o = opts || {};
    const abs = Math.abs(n);
    if (o.compact && abs >= 1_000_000) return '€' + (n / 1_000_000).toFixed(2) + 'M';
    if (o.compact && abs >= 1_000)     return '€' + Math.round(n / 1_000) + 'k';
    return '€' + Math.round(n).toLocaleString('en-US');
  }
  function pct(n, dp) { return (n * 100).toFixed(dp == null ? 0 : dp) + '%'; }

  global.LeakageModel = { DEFAULTS, compute, frame, provider, money, pct };
})(typeof window !== 'undefined' ? window : this);
