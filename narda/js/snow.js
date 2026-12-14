/* Yengil qor yog'ishi (canvas). Harakatni kamaytirish yoqilgan bo'lsa yoki sahifa yashirin bo'lsa — to'xtaydi. */
(function () {
  if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const cv = document.createElement('canvas');
  cv.id = 'snow'; cv.setAttribute('aria-hidden', 'true');
  document.body.prepend(cv);
  const ctx = cv.getContext('2d');
  let W = 0, H = 0, flakes = [], raf = 0, last = 0;
  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = innerWidth; H = innerHeight;
    cv.width = W * dpr; cv.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const n = Math.round(Math.min(110, Math.max(35, W * H / 14000)));
    while (flakes.length < n) flakes.push(make(true));
    flakes.length = n;
  }
  function make(any) {
    const z = Math.random();
    return { x: Math.random() * W, y: any ? Math.random() * H : -10, r: .8 + z * 2.6, vy: 18 + z * 42, ph: Math.random() * 6.28, sw: 6 + Math.random() * 18, a: .35 + z * .55 };
  }
  function frame(ts) {
    const dt = Math.min(.05, (ts - (last || ts)) / 1000); last = ts;
    ctx.clearRect(0, 0, W, H);
    for (const f of flakes) {
      f.y += f.vy * dt; f.ph += dt * .9;
      const x = f.x + Math.sin(f.ph) * f.sw;
      if (f.y > H + 8) Object.assign(f, make(false));
      ctx.globalAlpha = f.a; ctx.fillStyle = '#eaf6ff';
      ctx.beginPath(); ctx.arc(x, f.y, f.r, 0, 6.283); ctx.fill();
    }
    raf = requestAnimationFrame(frame);
  }
  function start() { if (!raf) { last = 0; raf = requestAnimationFrame(frame); } }
  function stop() { cancelAnimationFrame(raf); raf = 0; }
  addEventListener('resize', resize);
  document.addEventListener('visibilitychange', () => document.hidden ? stop() : start());
  resize(); start();
})();
