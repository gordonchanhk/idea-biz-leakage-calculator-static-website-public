/* ============================================================================
   Scroll choreography — IntersectionObserver step triggers, rAF counters,
   reveal-on-enter, progress rail. No libraries; works on file://.
   ============================================================================ */
(function (global) {
  'use strict';
  const M = global.LeakageModel;
  const Funnel = global.Funnel;
  const Waterfall = global.Waterfall;
  // ?nofx — instant, no-animation mode for screenshots / printing / a11y testing.
  const NOFX = /(?:\?|&)nofx\b/.test(location.search);
  const prefersReduced = NOFX || matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (NOFX) {
    document.documentElement.style.scrollBehavior = 'auto';
    addEventListener('DOMContentLoaded', () => {
      document.querySelectorAll('[data-reveal]').forEach((el) => el.classList.add('in'));
      document.querySelectorAll('.step[data-step]').forEach((el) => el.classList.add('is-on'));
      const go = (location.search.match(/[?&]go=([\w-]+)/) || [])[1];
      if (go) { const t = document.getElementById(go); if (t) setTimeout(() => t.scrollIntoView(), 0); }
      const only = (location.search.match(/[?&]only=([\w-]+)/) || [])[1];
      if (only) {
        document.querySelectorAll('body > section').forEach((s) => {
          if (s.id !== only) s.style.display = 'none';
        });
        document.body.style.paddingTop = '0';
      }
    });
  }

  /* ---------- number counter ---------- */
  function animateCount(el, to, opts) {
    const o = opts || {};
    const isMoney = el.hasAttribute('data-money') || o.money;
    const dur = prefersReduced ? 0 : (o.dur || 1400);
    const from = o.from || 0;
    const start = performance.now();
    function fmt(v){ return isMoney ? M.money(v) : Math.round(v).toLocaleString('en-US'); }
    if (dur === 0){ el.textContent = fmt(to); return; }
    function frame(now){
      const t = Math.min(1, (now - start) / dur);
      const e = 1 - Math.pow(1 - t, 3); // easeOutCubic
      el.textContent = fmt(from + (to - from) * e);
      if (t < 1) requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }

  /* ---------- reveal-on-enter ---------- */
  const revealObs = new IntersectionObserver((entries) => {
    entries.forEach((en) => {
      if (en.isIntersecting) { en.target.classList.add('in'); revealObs.unobserve(en.target); }
    });
  }, { threshold: 0.18 });
  document.querySelectorAll('[data-reveal]').forEach((el) => revealObs.observe(el));

  /* ---------- progress rail ---------- */
  const bar = document.getElementById('progressBar');
  function onScroll(){
    const h = document.documentElement;
    const p = h.scrollTop / (h.scrollHeight - h.clientHeight || 1);
    if (bar) bar.style.width = (p * 100) + '%';
  }
  addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  /* ---------- hero eTPV counter ---------- */
  const hero = document.getElementById('heroETPV');
  if (hero) {
    const obs = new IntersectionObserver((ents) => {
      ents.forEach((en) => {
        if (en.isIntersecting) { animateCount(hero, +hero.dataset.count, { money:true, dur:1800 }); obs.unobserve(en.target); }
      });
    }, { threshold: 0.5 });
    obs.observe(hero);
  }

  /* ---------- sticky funnel: react to active step ---------- */
  const funnelEl  = document.getElementById('funnel');
  const captionEl = document.getElementById('stageCaption');
  const climaxEl  = document.getElementById('climaxGap');

  // Helper: get current inputs — uses CalcState if available, else DEFAULTS
  function currentInput() {
    return global.CalcState || undefined;
  }

  let funnel = null, climaxDone = false;
  // Track the last active gate/showGap so we can re-render on calc change
  let lastGate = 'all', lastShowGap = false;

  const CAPTIONS = {
    all:        'Eligible volume → net captured',
    conversion: 'Gate 1 · more checkouts complete',
    approval:   'Gate 2 · more approvals clear',
    fraud:      'Gate 3 · fraud loss contained',
    dispute:    'Gate 4 · disputes absorbed',
    value:      'Bonus · bigger baskets',
    pricing:    'Pricing · PSP fee comparison',
  };

  // gates unlock cumulatively as you scroll down; both providers start on-par.
  const GATE_ORDER = ['conversion', 'approval', 'fraud', 'dispute', 'value', 'pricing'];
  function unlockedFor(gate, showGap) {
    if (showGap) return GATE_ORDER.slice();
    if (!gate || gate === 'all') return [];
    const idx = GATE_ORDER.indexOf(gate);
    return idx < 0 ? [] : GATE_ORDER.slice(0, idx + 1);
  }

  // Re-render story funnel, attribution waterfall, and climax gap with latest inputs
  function refreshStory(opts) {
    const gate    = (opts && opts.gate    != null) ? opts.gate    : lastGate;
    const showGap = (opts && opts.showGap != null) ? opts.showGap : lastShowGap;
    lastGate    = gate;
    lastShowGap = showGap;

    const inp = currentInput();

    if (funnel) {
      funnel.render(M.frame(inp, unlockedFor(gate, showGap)), { activeGate: gate, showGap });
    }

    // Attribution waterfall — always re-render with latest inputs
    const wfEl = document.getElementById('waterfall');
    if (wfEl && Waterfall) {
      Waterfall.render(wfEl, M.compute(inp));
    }

    // Climax gap number — update immediately if already revealed
    if (climaxEl && climaxDone) {
      climaxEl.textContent = M.money(M.compute(inp).leakage);
    }
  }

  if (funnelEl) {
    funnel = Funnel.create(funnelEl);
    funnel.render(M.frame(currentInput(), []), { activeGate: 'all' });

    // capture/debug: ?gate=conversion|approval|...|all forces a funnel state
    const forced = (location.search.match(/[?&]gate=([\w-]+)/) || [])[1];
    if (forced) {
      const showGap = forced === 'all' || forced === 'gap';
      refreshStory({ gate: showGap ? 'all' : forced, showGap });
    }

    const steps = Array.from(document.querySelectorAll('.step[data-step]'));
    const stepObs = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        en.target.classList.toggle('is-on', en.isIntersecting);
      });
      // choose the entry closest to viewport centre that is intersecting
      const visible = steps.filter((s) => s.classList.contains('is-on'));
      if (!visible.length) return;
      const mid = innerHeight / 2;
      visible.sort((a, b) => {
        const da = Math.abs(a.getBoundingClientRect().top + a.offsetHeight / 2 - mid);
        const db = Math.abs(b.getBoundingClientRect().top + b.offsetHeight / 2 - mid);
        return da - db;
      });
      const active  = visible[0];
      const gate    = active.dataset.gate || 'all';
      const showGap = active.dataset.showGap === '1';

      refreshStory({ gate, showGap });

      if (captionEl) captionEl.textContent = CAPTIONS[gate] || CAPTIONS.all;
      if (showGap && climaxEl && !climaxDone) {
        climaxDone = true;
        animateCount(climaxEl, M.compute(currentInput()).leakage, { money:true, dur:1600 });
      }
    }, { threshold: [0.35, 0.6], rootMargin: '-10% 0px -10% 0px' });
    if (!forced) steps.forEach((s) => stepObs.observe(s));
  }

  /* ---------- waterfall (attribution section) — render on first view ---------- */
  const wfEl = document.getElementById('waterfall');
  if (wfEl && Waterfall) {
    const obs = new IntersectionObserver((ents) => {
      ents.forEach((en) => {
        if (en.isIntersecting) { Waterfall.render(wfEl, M.compute(currentInput())); obs.unobserve(en.target); }
      });
    }, { threshold: 0.25 });
    obs.observe(wfEl);
  }

  /* ---------- hook: re-render story whenever calculator inputs change ---------- */
  global.onCalcChange = function (state /*, model */) {
    refreshStory();
    // Also update hero eTPV display to match new TPV
    if (hero) {
      hero.dataset.count = state.eTPV;
      hero.textContent   = M.money(state.eTPV);
    }
  };

})(typeof window !== 'undefined' ? window : this);
