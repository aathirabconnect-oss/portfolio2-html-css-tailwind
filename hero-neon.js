/* No libraries. Call after the hero markup exists. Returns a cleanup function. */
function mountHeroNeon(home = document.querySelector('#home')) {
  const stage = home?.querySelector('.hero-neon-stage');
  const anchor = stage?.querySelector('.hero-figure');
  if (!stage || !anchor) return () => {};

  const fine = matchMedia('(hover: hover) and (pointer: fine)');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const canMask = CSS.supports('mask-image', 'radial-gradient(black, transparent)') ||
    CSS.supports('-webkit-mask-image', 'radial-gradient(black, transparent)');

  /* Rest: left rim. Spot stays on the outer edge — never the face center. */
  const rest = [4, 50, .84, 0, 0, -28, 0];
  const keys = ['--spot-x', '--spot-y', '--light-strength', '--shift-x', '--shift-y', '--glow-x', '--glow-y'];
  const units = ['%', '%', '', 'px', 'px', 'px', 'px'];
  const eps = [.12, .12, .0015, .04, .04, .12, .12];
  let current = [...rest], target = [...rest], rect = null;
  let raf = 0, last = 0, inside = false, point = null;
  let listeners = null, observer = null;
  /* Held unit direction; rest faces left (-1, 0). */
  let ux = -1, uy = 0;

  function render() {
    keys.forEach((key, i) => stage.style.setProperty(key, current[i].toFixed(4) + units[i]));
  }
  function stop() {
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
  }
  function resetImmediately(mode = 'idle') {
    stop(); inside = false; point = null;
    ux = -1; uy = 0;
    current = [...rest]; target = [...rest]; render();
    stage.dataset.motion = mode;
  }
  function tick(now) {
    const dt = Math.max(0, Math.min(64, now - last));
    last = now;
    /* Approximate 95% response in 180ms tracking and 450ms returning. */
    const tau = inside ? 60 : 150;
    const k = 1 - Math.exp(-dt / tau);
    let settled = true;
    current = current.map((v, i) => {
      const next = v + (target[i] - v) * k;
      if (Math.abs(target[i] - next) <= eps[i]) return target[i];
      settled = false;
      return next;
    });
    render();
    if (settled) { raf = 0; stage.dataset.motion = 'idle'; }
    else raf = requestAnimationFrame(tick);
  }
  function wake() {
    if (raf || current.every((v, i) => Math.abs(v - target[i]) <= eps[i])) return;
    last = performance.now();
    stage.dataset.motion = 'active';
    raf = requestAnimationFrame(tick);
  }
  function measure() { rect = anchor.getBoundingClientRect(); }
  function updateTarget() {
    if (!point || !rect?.width || !rect?.height) return;
    const dx = (point.x - (rect.left + rect.width / 2)) / (rect.width / 2);
    const dy = (point.y - (rect.top + rect.height / 2)) / (rect.height / 2);
    const distance = Math.hypot(dx, dy);
    /* Dead zone holds last unit direction so the lobe never collapses to center. */
    if (distance > 0.22) {
      ux = dx / distance;
      uy = dy / distance;
    }
    const x = ux;
    const y = uy;
    /* Spot parks on the outer rim (~4% … 96%). */
    const spotX = 50 + 46 * x;
    const spotY = 50 + 46 * y;
    const strength = .72 + .16 * (1 - Math.min(1, distance / 2.8));
    target = [spotX, spotY, strength, 4 * x, 4 * y, 28 * x, 28 * y];
    wake();
  }
  function move(e) {
    if (e.pointerType && e.pointerType !== 'mouse' && e.pointerType !== 'pen') return;
    if (!inside || !rect) measure();
    inside = true;
    point = { x: e.clientX, y: e.clientY };
    updateTarget();
  }
  function leave() {
    inside = false; point = null; target = [...rest]; ux = -1; uy = 0; wake();
  }
  function refresh() {
    measure();
    if (inside) updateTarget();
  }
  function visible() {
    if (document.hidden) resetImmediately();
    else refresh();
  }
  function unbind() {
    listeners?.abort(); listeners = null;
    observer?.disconnect(); observer = null;
  }
  function configure() {
    unbind();
    const enabled = canMask && fine.matches && !reduced.matches;
    resetImmediately(enabled ? 'idle' : 'static');
    if (!enabled) return;
    listeners = new AbortController();
    const opts = { passive: true, signal: listeners.signal };
    home.addEventListener('pointerenter', refresh, opts);
    home.addEventListener('pointermove', move, opts);
    home.addEventListener('pointerleave', leave, opts);
    home.addEventListener('pointercancel', leave, opts);
    window.addEventListener('resize', refresh, opts);
    window.addEventListener('scroll', refresh, { ...opts, capture: true });
    window.addEventListener('blur', leave, opts);
    home.addEventListener('transitionend', refresh, opts);
    document.addEventListener('visibilitychange', visible, opts);
    if ('ResizeObserver' in window) {
      observer = new ResizeObserver(refresh);
      observer.observe(anchor);
    }
    measure();
  }
  fine.addEventListener('change', configure);
  reduced.addEventListener('change', configure);
  configure();
  return () => {
    unbind(); stop();
    fine.removeEventListener('change', configure);
    reduced.removeEventListener('change', configure);
    resetImmediately('static');
  };
}
