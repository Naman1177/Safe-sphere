/* SAFESPHERE · Atmosphere field (plume.js)
   Interactive gas-dispersion particle canvas. Particle colour, density and
   airflow are seeded from the live readings (window.__lastReadings set by
   script.js each poll, DOM fallback). Transparent trails via destination-out
   so the card's coal aurora stays visible underneath. No images, no libs. */
(() => {
  const cv = document.getElementById('plumeCanvas');
  if (!cv) return;
  const scope = document.getElementById('plumeScope');
  const ctx = cv.getContext('2d');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));

  const $ = id => document.getElementById(id);
  const out = { ch4: $('plumeCh4'), co: $('plumeCo'), smoke: $('plumeSmoke'), o2: $('plumeO2'), tox: $('plumeTox'), flow: $('plumeFlow'), count: $('plumeCount') };

  const MAX = 1800;
  const COL = {
    clean: [198, 255, 0], ch4: [255, 94, 0], co: [255, 46, 31], smoke: [255, 196, 0], o2: [45, 212, 191],
  };
  let W = 0, H = 0, DPR = 1;
  let tAcc = 0, visible = true;
  let targetCount = 860;
  const env = { energy: .1, flow: .58, cCh4: 0, cCo: 0, cSmoke: 0, cO2: 0 };
  let weights = [{ c: COL.clean, w: 1 }], weightTotal = 1;

  const pickColor = () => {
    let r = Math.random() * weightTotal;
    for (const k of weights) { if ((r -= k.w) <= 0) return k.c; }
    return weights[0].c;
  };

  /* ── live readings → colour weights, density, airflow ───── */
  const readLive = () => {
    const lr = window.__lastReadings;
    const domNum = (id, fb) => { const m = (document.getElementById(id)?.textContent || '').match(/-?[\d.]+/); return m ? parseFloat(m[0]) : fb; };
    const n = (v, fallback) => (Number.isFinite(+v) ? +v : fallback);
    const live = lr ? { ch4: n(lr.ch4, 210), co: n(lr.co, 120), smoke: n(lr.smoke, 180), oxygen: n(lr.oxygen, 20.6), danger: n(lr.danger, 0) }
      : { ch4: domNum('ch4Reading', 210), co: domNum('coReading', 120), smoke: domNum('smokeReading', 180), oxygen: domNum('tabVal-oxygen', 20.6), danger: window.__dangerLevel || 10 };
    const cCh4 = clamp((live.ch4 - 180) / 900);
    const cCo = clamp((live.co - 80) / 450);
    const cSmoke = clamp((live.smoke - 150) / 900);
    const cO2 = clamp((20.0 - live.oxygen) / 2.2);
    env.cCh4 = cCh4; env.cCo = cCo; env.cSmoke = cSmoke; env.cO2 = cO2;
    env.energy = clamp((live.danger || 0) / 100);
    env.flow = .62 - env.energy * .36;                          // stagnant air as danger climbs
    const clean = clamp(1 - Math.max(cCh4, cCo, cSmoke, cO2) * 1.15) * .9 + .08;
    weights = [
      { c: COL.clean, w: clean * 1.85 },
      { c: COL.ch4,   w: cCh4 * 1.65 + .045 },
      { c: COL.co,    w: cCo * 2.05 + .03 },
      { c: COL.smoke, w: cSmoke * 1.5 + .035 },
      { c: COL.o2,    w: cO2 * 1.9 + .035 },
    ];
    weightTotal = weights.reduce((s, k) => s + k.w, 0);
    const load = clamp(cCh4 + cCo + cSmoke + cO2);
    targetCount = Math.min(MAX, Math.round(820 + load * 760 + env.energy * 220));

    if (out.ch4) out.ch4.textContent = Math.round(live.ch4);
    if (out.co) out.co.textContent = Math.round(live.co);
    if (out.smoke) out.smoke.textContent = Math.round(live.smoke);
    if (out.o2) out.o2.textContent = live.oxygen.toFixed(1);
    if (out.tox) out.tox.textContent = Math.round(live.danger || 0);
    if (out.flow) out.flow.textContent = `AIRFLOW · ${env.flow.toFixed(2)} m/s`;
    if (out.count) out.count.textContent = `${targetCount.toLocaleString()} particles · live-seeded · drag to stir`;
    if (reduced) queueStatic();
  };

  /* ── flow field: time-varying curl-ish field + ventilation drift ── */
  const flowAngle = (x, y, t) => {
    const nx = x / W, ny = y / H;
    return Math.sin(ny * 5.4 + nx * 2.1 + t * .52) * 1.25
         + Math.cos(nx * 4.3 - t * .36 + ny * 3.2) * .95
         + Math.sin((nx + ny) * 6.6 - t * .21) * .55;
  };

  /* ── particles ───────────────────────────────────────────── */
  const parts = [];
  for (let i = 0; i < MAX; i++) parts.push({ x: 0, y: 0, px: 0, py: 0, ix: 0, iy: 0, life: 0, max: 1, sp: 60, w: 1, col: COL.clean, alive: false });

  const spawn = (p, anywhere) => {
    p.x = Math.random() * W; p.y = Math.random() * H; p.px = p.x; p.py = p.y;
    p.max = 2.2 + Math.random() * 5.4;
    p.life = anywhere ? 0 : Math.random() * p.max;
    p.sp = 44 + Math.random() * 64 + env.energy * 18;
    p.w = .7 + Math.random() * 1.2;
    p.ix = p.iy = 0; p.col = pickColor();
  };

  /* ── pointer interaction: drift, swirl, click burst ──────── */
  const mouse = { x: 0, y: 0, on: false, dir: 1, power: 0, push: 1 };
  const setPointer = e => {
    const r = scope.getBoundingClientRect();
    mouse.x = e.clientX - r.left; mouse.y = e.clientY - r.top; mouse.on = true;
  };
  scope.addEventListener('pointerenter', setPointer);
  scope.addEventListener('pointermove', e => { setPointer(e); mouse.power = Math.min(1, mouse.power + .04); }, { passive: true });
  scope.addEventListener('pointerleave', () => { mouse.on = false; mouse.power = 0; });
  scope.addEventListener('pointerdown', e => {
    setPointer(e); mouse.dir *= -1; mouse.power = .9;
    for (let i = 0; i < targetCount; i++) {
      const p = parts[i], dx = p.x - mouse.x, dy = p.y - mouse.y, d = Math.hypot(dx, dy) + .001;
      if (d < 280) { const f = 1 - d / 280; p.ix += (dx / d) * f * 560; p.iy += (dy / d) * f * 560; }
    }
  });

  const step = dt => {
    tAcc += dt;
    mouse.power *= Math.pow(.94, dt * 60);
    const damp = Math.pow(.9, dt * 60);
    const drift = env.flow * 52;
    for (let i = 0; i < targetCount; i++) {
      const p = parts[i];
      if (!p.alive || p.x === 0 && p.y === 0) { spawn(p, true); p.alive = true; }
      p.life += dt;
      if (p.life >= p.max) spawn(p, true);
      const a = flowAngle(p.x, p.y, tAcc) * (1 - env.energy * .18);
      let vx = Math.cos(a) * p.sp + drift, vy = Math.sin(a) * p.sp;
      if (mouse.on) {
        const dx = p.x - mouse.x, dy = p.y - mouse.y, d2 = dx * dx + dy * dy, R = 150;
        if (d2 < R * R) {
          const d = Math.sqrt(d2) + .001, f = 1 - d / R, swirl = (1 + mouse.power * 3.4) * 190 * mouse.dir;
          vx += (-dy / d) * f * swirl + (dx / d) * f * 42;
          vy += (dx / d) * f * swirl + (dy / d) * f * 42;
        }
      }
      vx += p.ix; vy += p.iy; p.ix *= damp; p.iy *= damp;
      p.px = p.x; p.py = p.y;
      p.x += vx * dt; p.y += vy * dt;
      if (p.x < -34) { p.x += W + 68; p.px = p.x; } else if (p.x > W + 34) { p.x -= W + 68; p.px = p.x; }
      if (p.y < -34) { p.y += H + 68; p.py = p.y; } else if (p.y > H + 34) { p.y -= H + 68; p.py = p.y; }
    }
  };

  const render = () => {
    // erode old trails so the canvas stays transparent over the card aurora
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fillStyle = 'rgba(0,0,0,.12)';
    ctx.fillRect(0, 0, W, H);
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    for (let i = 0; i < targetCount; i++) {
      const p = parts[i]; if (!p.alive) continue;
      const c = p.col, fadeIn = Math.min(1, p.life * 2.4), fadeOut = Math.min(1, (p.max - p.life) * 1.4 + .1);
      const dx = p.x - p.px, dy = p.y - p.py;
      ctx.strokeStyle = `rgba(${c[0]},${c[1]},${c[2]},${(.62 * fadeIn * fadeOut).toFixed(3)})`;
      ctx.lineWidth = p.w;
      ctx.beginPath(); ctx.moveTo(p.x - dx * 3.1, p.y - dy * 3.1); ctx.lineTo(p.x, p.y); ctx.stroke();
    }
    if (mouse.on) { // pointer vortex reticle
      ctx.globalCompositeOperation = 'source-over';
      ctx.strokeStyle = 'rgba(250,246,237,.28)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(mouse.x, mouse.y, 22, 0, 6.2832); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(mouse.x - 30, mouse.y); ctx.lineTo(mouse.x - 14, mouse.y);
      ctx.moveTo(mouse.x + 14, mouse.y); ctx.lineTo(mouse.x + 30, mouse.y);
      ctx.moveTo(mouse.x, mouse.y - 30); ctx.lineTo(mouse.x, mouse.y - 14);
      ctx.moveTo(mouse.x, mouse.y + 14); ctx.lineTo(mouse.x, mouse.y + 30); ctx.stroke();
    }
    ctx.globalCompositeOperation = 'source-over';
  };

  /* ── reduced motion: one static seeded field, redrawn on demand ── */
  let staticTimer = null;
  const drawStatic = () => {
    if (!W || !H) return;
    ctx.clearRect(0, 0, W, H);
    ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
    const n = Math.min(targetCount, 950);
    for (let i = 0; i < n; i++) {
      let x = Math.random() * W, y = Math.random() * H;
      const c = pickColor(), a0 = flowAngle(x, y, 0);
      ctx.strokeStyle = `rgba(${c[0]},${c[1]},${c[2]},.5)`; ctx.lineWidth = .8 + Math.random() * 1.3;
      ctx.beginPath(); ctx.moveTo(x, y);
      for (let s = 0; s < 3; s++) { const a = flowAngle(x, y, 0) + (a0 - flowAngle(x, y, 0)) * .4; x += Math.cos(a) * 15; y += Math.sin(a) * 15; ctx.lineTo(x, y); }
      ctx.stroke();
    }
    ctx.globalCompositeOperation = 'source-over';
  };
  const queueStatic = () => { clearTimeout(staticTimer); staticTimer = setTimeout(drawStatic, 120); };

  /* ── sizing ──────────────────────────────────────────────── */
  const resize = () => {
    const r = scope.getBoundingClientRect();
    const oldW = W || r.width, oldH = H || r.height;
    W = Math.max(2, Math.round(r.width)); H = Math.max(2, Math.round(r.height));
    DPR = Math.min(2, window.devicePixelRatio || 1);
    cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    for (const p of parts) {
      if (!p.alive) { p.x = Math.random() * W; p.y = Math.random() * H; p.px = p.x; p.py = p.y; continue; }
      p.x *= W / oldW; p.y *= H / oldH; p.px = p.x; p.py = p.y;
    }
    if (reduced) queueStatic();
  };

  readLive();
  resize();
  if ('ResizeObserver' in window) new ResizeObserver(resize).observe(scope); else addEventListener('resize', resize);
  new IntersectionObserver(es => { visible = es[0].isIntersecting; }, { rootMargin: '100px' }).observe(scope);

  if (reduced) {
    drawStatic();
    window.addEventListener('safesphere:packet', readLive);
    setInterval(readLive, 1000); // DOM fallback when hardware feed is silent
  } else {
    for (let i = 0; i < targetCount; i++) { spawn(parts[i], false); parts[i].alive = true; }
    let last = performance.now(), readAt = 0;
    const loop = now => {
      requestAnimationFrame(loop);
      const dt = Math.min(.05, (now - last) / 1000) || .016; last = now;
      if (!visible) return;
      if (now - readAt > 400) { readAt = now; readLive(); } // DOM fallback + readout refresh
      step(dt); render();
    };
    requestAnimationFrame(loop);
    window.addEventListener('safesphere:packet', readLive);
  }
})();
