/* SAFESPHERE fx primitives: MeshBackground · MagneticButton ·
   SpotlightCard (cursor light + 3° tilt) · TextReveal · parallax.
   Vanilla rAF lerp loops — no springs, no default easing.      */
(() => {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const finePointer = matchMedia('(pointer: fine)').matches;

  /* ── Boot sequence: type lines, fill bar, lift the curtain ── */
  {
    const overlay = document.getElementById('bootOverlay');
    if (overlay) {
      if (reduced) { overlay.remove(); document.body.classList.remove('booting'); }
      else {
        const lines = overlay.querySelectorAll('.boot-line');
        const fill = document.getElementById('bootBarFill'), pct = document.getElementById('bootPct');
        lines.forEach((l, i) => setTimeout(() => l.classList.add('on'), 180 + i * 300));
        let p = 0;
        const iv = setInterval(() => {
          p = Math.min(100, p + 3 + Math.random() * 4);
          if (fill) fill.style.width = p + '%';
          if (pct) pct.textContent = Math.floor(p) + '%';
          if (p >= 100) {
            clearInterval(iv);
            document.body.classList.remove('booting'); // hero line reveals start now
            overlay.classList.add('done');
            setTimeout(() => overlay.remove(), 850);
          }
        }, 55);
        setTimeout(() => { clearInterval(iv); document.body.classList.remove('booting'); overlay.classList.add('done'); setTimeout(() => overlay.remove(), 850); }, 4000); // failsafe
      }
    } else document.body.classList.remove('booting');
  }

  /* ── Ticker ─────────────────────────────────────────────── */
  const track = document.getElementById('tickerTrack');
  if (track) {
    const items = ['SafeSphere®', 'CH₄ · CO · NH₃ · O₂', 'Fall detection', 'LoRa sub-GHz uplink', 'Zero towers required', 'Live digital twin'];
    const seq = items.map(t => `<span>${t} ✦</span>`).join('');
    track.innerHTML = seq + seq;
  }

  /* ── MeshBackground: reactive liquid-gradient canvas ────── */
  const cv = document.getElementById('meshCanvas');
  if (cv) {
    const ctx = cv.getContext('2d');
    let W, H, t = 0, mx = .72, my = .28, vx = 0, vy = 0, energy = 0, visible = true;
    const resize = () => { const r = cv.parentElement.getBoundingClientRect();
      cv.width = W = Math.max(2, r.width >> 1); cv.height = H = Math.max(2, r.height >> 1); };
    resize(); addEventListener('resize', resize);
    addEventListener('pointermove', e => {
      const nx = e.clientX / innerWidth, ny = e.clientY / innerHeight;
      vx += (nx - mx) * .06; vy += (ny - my) * .06; mx = nx; my = ny;
    }, { passive: true });
    new IntersectionObserver(en => visible = en[0].isIntersecting).observe(cv);
    const blobs = [
      { c: '255,94,0',  r: .52, fx: .11, fy: .07, px: 0,   py: 2.1, ax: .74, ay: .26 }, // amber
      { c: '198,255,0', r: .36, fx: .06, fy: .13, px: 3.4, py: .6,  ax: .14, ay: .82 }, // lime
      { c: '255,122,26',r: .30, fx: .17, fy: .05, px: 5.2, py: 4.0, ax: .42, ay: .60 }, // ember
    ];
    const draw = () => {
      ctx.clearRect(0, 0, W, H);
      ctx.globalCompositeOperation = 'lighter';
      energy = Math.min(1, energy + Math.abs(vx) + Math.abs(vy)); energy *= .965;
      vx *= .86; vy *= .86;
      for (const b of blobs) {
        const x = (b.ax + Math.sin(t * b.fx + b.px) * .17 + vx * 2.4) * W;
        const y = (b.ay + Math.cos(t * b.fy + b.py) * .15 + vy * 2.4) * H;
        const r = b.r * Math.max(W, H) * (1 + energy * .22 + Math.sin(t * .3 + b.px) * .05);
        const g = ctx.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, `rgba(${b.c},${.34 + energy * .16})`); g.addColorStop(1, `rgba(${b.c},0)`);
        ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
      }
      // cursor ember
      const g = ctx.createRadialGradient(mx * W, my * H, 0, mx * W, my * H, 190);
      g.addColorStop(0, 'rgba(255,166,77,.20)'); g.addColorStop(1, 'rgba(255,166,77,0)');
      ctx.fillStyle = g; ctx.fillRect(mx * W - 190, my * H - 190, 380, 380);
      ctx.globalCompositeOperation = 'source-over';
    };
    if (reduced) draw();
    else (function loop() { requestAnimationFrame(loop); if (visible) { t += .012; draw(); } })();
  }

  /* ── Demo-feed toggle (feeds script.js telemetry pipeline) ── */
  const demoBtn = document.getElementById('demoToggle');
  let wasDemo = false, loaderTimer = null, loaderHideTimer = null;
  const showFeedLoader = () => {
    const l = document.getElementById('feedLoader'); if (!l) return;
    clearTimeout(loaderTimer); clearTimeout(loaderHideTimer);
    l.hidden = false; requestAnimationFrame(() => l.classList.add('show'));
    loaderTimer = setTimeout(hideFeedLoader, 2500); // ~2.5s spin, then the feed takes over
  };
  const hideFeedLoader = () => {
    const l = document.getElementById('feedLoader'); if (!l) return;
    clearTimeout(loaderTimer); l.classList.remove('show');
    loaderHideTimer = setTimeout(() => { l.hidden = true; }, 380);
  };
  const syncDemo = () => { if (!demoBtn) return;
    const on = !!window.__safeSphereDemo;
    if (on && !wasDemo) showFeedLoader();        // feed just switched on (button or auto-fallback)
    if (!on && wasDemo) hideFeedLoader();        // switched off mid-load
    wasDemo = on;
    demoBtn.setAttribute('aria-pressed', on);
    demoBtn.querySelector('span').textContent = on ? 'Demo feed live — tap to stop' : 'Simulate feed';
  };
  demoBtn?.addEventListener('click', () => { window.__safeSphereDemo = !window.__safeSphereDemo; syncDemo(); });

  /* ── Present-mode deck: overrides consumed by demoTelemetry() ── */
  window.__demoControl = {};
  const enableDemo = () => { if (!window.__safeSphereDemo) { window.__safeSphereDemo = true; syncDemo(); } };
  ['ch4', 'co', 'smoke', 'nh3', 'oxygen'].forEach(key => {
    const input = document.getElementById('ctl-' + key), out = document.getElementById('out-' + key);
    if (!input) return;
    input.addEventListener('input', () => {
      enableDemo();
      const v = parseFloat(input.value);
      window.__demoControl[key] = v;
      out.textContent = key === 'oxygen' ? v.toFixed(1) + '%' : Math.round(v);
    });
  });
  document.querySelectorAll('#ctlMotion button').forEach(btn => {
    btn.addEventListener('click', () => {
      enableDemo();
      document.querySelectorAll('#ctlMotion button').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      window.__demoMotion = btn.dataset.motion === 'auto' ? null : btn.dataset.motion;
    });
  });
  const wornBtn = document.getElementById('ctlWorn'), flameBtn = document.getElementById('ctlFlame');
  wornBtn?.addEventListener('click', () => {
    enableDemo();
    window.__demoWorn = window.__demoWorn === false ? true : false;
    wornBtn.setAttribute('aria-pressed', window.__demoWorn);
    wornBtn.textContent = window.__demoWorn ? '✓ Helmet worn' : '✗ Helmet removed';
  });
  flameBtn?.addEventListener('click', () => {
    enableDemo();
    window.__demoFlame = !window.__demoFlame;
    flameBtn.setAttribute('aria-pressed', window.__demoFlame);
  });
  document.getElementById('ctlReset')?.addEventListener('click', () => {
    enableDemo();
    window.__demoControl = {}; window.__demoMotion = null;
    window.__demoWorn = true; window.__demoFlame = false;
    document.querySelectorAll('#ctlMotion button').forEach(b => b.classList.toggle('active', b.dataset.motion === 'auto'));
    wornBtn?.setAttribute('aria-pressed', 'true'); wornBtn && (wornBtn.textContent = '✓ Helmet worn');
    flameBtn?.setAttribute('aria-pressed', 'false');
    ['ch4', 'co', 'smoke', 'nh3', 'oxygen'].forEach(k => { const o = document.getElementById('out-' + k); if (o) o.textContent = 'auto'; });
  });
  syncDemo();

  /* ── Scroll reveal w/ stagger ───────────────────────────── */
  const revealEls = document.querySelectorAll('.reveal');
  revealEls.forEach((el, i) => el.style.setProperty('--d', (i % 6) * .06 + 's'));
  if (reduced || !('IntersectionObserver' in window)) revealEls.forEach(el => el.classList.add('in'));
  else {
    const io = new IntersectionObserver(es => es.forEach(e => {
      if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
    }), { threshold: .12 });
    revealEls.forEach(el => io.observe(el));
  }

  /* ── Chart tabs + window pills (setters live in script.js) ── */
  document.querySelectorAll('.sensor-tab').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.sensor-tab').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      window.setActiveSensor?.(btn.dataset.sensor);
    });
  });
  document.querySelectorAll('.window-pills button').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.window-pills button').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      window.setChartWindow?.(+btn.dataset.window);
    });
  });

  /* ── Scroll FX: progress bar, aurora parallax, panel drift/tilt ── */
  const progressBar = document.getElementById('scrollProgress');
  const featureEls = [...document.querySelectorAll('.feature')];
  let lastScrollY = scrollY, scrollVel = 0;
  (function scrollLoop() {
    requestAnimationFrame(scrollLoop);
    const max = document.documentElement.scrollHeight - innerHeight;
    if (progressBar) progressBar.style.transform = `scaleX(${max > 0 ? scrollY / max : 0})`;
    if (reduced) return;
    document.documentElement.style.setProperty('--sy', (scrollY * .06) + 'px');
    scrollVel = scrollVel * .92 + (scrollY - lastScrollY) * .08; lastScrollY = scrollY;
    const tilt = Math.max(-1, Math.min(1, scrollVel * .012));
    for (const el of featureEls) {
      const r = el.getBoundingClientRect();
      if (r.bottom < -120 || r.top > innerHeight + 120) continue;
      const off = (r.top + r.height / 2 - innerHeight / 2) / innerHeight;
      el.style.translate = `0 ${(-off * 26).toFixed(1)}px`;
      el.style.rotate = (-tilt * .9).toFixed(3) + 'deg';
    }
  })();

  /* ── Colour cursor trail + reactive ring (fine pointers only) ── */
  if (finePointer && !reduced) {
    const palette = ['#FF5E00', '#C6FF00', '#FF2E1F', '#FFC400', '#2DD4BF'];
    const cv = document.createElement('canvas'); cv.id = 'cursorCanvas'; document.body.appendChild(cv);
    const cx = cv.getContext('2d');
    let W, H; const rs = () => { W = cv.width = innerWidth; H = cv.height = innerHeight; };
    rs(); addEventListener('resize', rs);
    let mx = innerWidth / 2, my = innerHeight / 2, rx = mx, ry = my, scale = 1, tScale = 1, distAcc = 0, ci = 0;
    const parts = [];
    addEventListener('pointermove', e => {
      const dx = e.clientX - mx, dy = e.clientY - my, sp = Math.hypot(dx, dy);
      mx = e.clientX; my = e.clientY; distAcc += sp;
      ci = Math.floor(distAcc / 130) % palette.length;
      const n = Math.min(4, 1 + (sp / 16 | 0));
      for (let i = 0; i < n; i++) parts.push({ x: mx, y: my, vx: -dx * .05 + (Math.random() - .5) * 1.6, vy: -dy * .05 + (Math.random() - .5) * 1.6, l: 1, s: 2 + Math.random() * 3 + sp * .035, c: palette[ci] });
      if (e.target.closest?.('a,button,.card,#viewer-container,.sensor-tab')) tScale = 1.9; else tScale = 1;
    }, { passive: true });
    (function cursorLoop() {
      requestAnimationFrame(cursorLoop);
      cx.clearRect(0, 0, W, H); cx.globalCompositeOperation = 'lighter';
      for (let i = parts.length - 1; i >= 0; i--) {
        const p = parts[i]; p.x += p.vx; p.y += p.vy; p.vx *= .96; p.vy *= .96; p.l -= .02;
        if (p.l <= 0) { parts.splice(i, 1); continue; }
        cx.globalAlpha = p.l * .85; cx.fillStyle = p.c;
        cx.beginPath(); cx.arc(p.x, p.y, Math.max(.5, p.s * p.l), 0, 7); cx.fill();
      }
      cx.globalAlpha = 1;
    })();
  }

  /* ── Last-packet age in the status pill (timestamp set by script.js) ── */
  const packetAgeEl = document.getElementById('packetAge');
  if (packetAgeEl) setInterval(() => {
    const at = window.__lastPacketAt;
    if (!at) { packetAgeEl.textContent = '· waiting for first packet'; return; }
    const s = Math.floor((Date.now() - at) / 1000);
    packetAgeEl.textContent = s <= 0 ? '· just now' : `· last packet ${s}s ago`;
  }, 500);

  /* ── Split trailing units (1012.4 hPa → big number + small unit) ── */
  const wrapUnit = el => {
    if (!el || el.querySelector('.unit')) return;
    const m = el.textContent.match(/^(-?[\d.]+|--)\s*(°C|%|hPa|m)$/);
    if (m) el.innerHTML = `${m[1]}<small class="unit">${m[2]}</small>`;
  };
  ['tempValue', 'humValue', 'pressureValue', 'heightValue'].forEach(id => {
    const el = document.getElementById(id); wrapUnit(el);
    new MutationObserver(() => wrapUnit(el)).observe(el, { childList: true, characterData: true, subtree: true });
  });

  /* ── Gauges follow their sensor value (ranges via data-min/max) ── */
  document.querySelectorAll('.gauge i').forEach(bar => {
    const src = document.getElementById(bar.dataset.for); if (!src) return;
    const upd = () => {
      const v = parseFloat(src.textContent), min = +bar.dataset.min, max = +bar.dataset.max;
      bar.style.width = isNaN(v) ? '0%' : Math.max(0, Math.min(100, (v - min) / (max - min) * 100)) + '%';
    };
    upd(); new MutationObserver(upd).observe(src, { childList: true, characterData: true, subtree: true });
  });

  /* ── Fire-state pill mirrors the alarm card's active class ── */
  const fireCard = document.getElementById('fireAlarm'), fireState = document.getElementById('fireState');
  if (fireCard && fireState) {
    const syncFire = () => { const on = fireCard.classList.contains('active');
      fireState.textContent = on ? '⚠ Flame detected' : 'No flame · clear'; };
    syncFire(); new MutationObserver(syncFire).observe(fireCard, { attributes: true, attributeFilter: ['class'] });
  }

  if (reduced || !finePointer) return;

  /* ── MagneticButton + SpotlightCard tilt (one rAF loop) ─── */
  const magnets = [], tilts = [];
  document.querySelectorAll('.magnetic').forEach(el => {
    const m = { el, x: 0, y: 0, tx: 0, ty: 0 };
    el.addEventListener('pointermove', e => { const r = el.getBoundingClientRect();
      m.tx = (e.clientX - r.left - r.width / 2) * .28; m.ty = (e.clientY - r.top - r.height / 2) * .38; });
    el.addEventListener('pointerleave', () => { m.tx = m.ty = 0; });
    magnets.push(m);
  });
  document.querySelectorAll('.card:not(.chart-stage), #viewer-container').forEach(el => {
    const s = { el, rx: 0, ry: 0, trx: 0, try_: 0, on: false };
    el.addEventListener('pointermove', e => {
      const r = el.getBoundingClientRect(), px = e.clientX - r.left, py = e.clientY - r.top;
      el.style.setProperty('--mx', px + 'px'); el.style.setProperty('--my', py + 'px');
      s.try_ = ((px / r.width) - .5) * 5; s.trx = (.5 - (py / r.height)) * 4; s.on = true;
    });
    el.addEventListener('pointerleave', () => { s.trx = s.try_ = 0; s.on = false; });
    tilts.push(s);
  });
  const heroInner = document.getElementById('heroInner');
  const parallaxImgs = [...document.querySelectorAll('[data-parallax]')].map(img => ({ img, box: img.parentElement }));
  let frame = 0;
  (function fxLoop() {
    requestAnimationFrame(fxLoop);
    for (const m of magnets) { m.x += (m.tx - m.x) * .16; m.y += (m.ty - m.y) * .16;
      m.el.style.transform = `translate3d(${m.x.toFixed(2)}px,${m.y.toFixed(2)}px,0)`; }
    for (const s of tilts) {
      s.rx += (s.trx - s.rx) * .12; s.ry += (s.try_ - s.ry) * .12;
      if (!s.el.classList.contains('reveal') || s.el.classList.contains('in'))
        s.el.style.transform = `perspective(1100px) rotateX(${s.rx.toFixed(2)}deg) rotateY(${s.ry.toFixed(2)}deg)`;
    }
    for (const p of parallaxImgs) { // story images drift against the scroll
      const r = p.box.getBoundingClientRect();
      if (r.bottom < 0 || r.top > innerHeight) continue;
      const off = (r.top + r.height / 2 - innerHeight / 2) * -0.07;
      p.img.style.transform = `translateY(${off.toFixed(1)}px) scale(1.02)`;
    }
    if (heroInner && scrollY < innerHeight) { // parallax: copy drifts up slower, mesh sinks
      heroInner.style.transform = `translateY(${scrollY * -.14}px)`;
      heroInner.style.opacity = 1 - scrollY / (innerHeight * 1.15);
      if (cv) cv.style.transform = `translateY(${scrollY * .16}px) scale(${1 + scrollY * .00004})`;
    }
    if (++frame % 45 === 0) syncDemo();
  })();

  /* mirror motion state into the 3D HUD */
  const mt = document.getElementById('motionText'), hud = document.getElementById('viewerMotionHud');
  if (mt && hud) new MutationObserver(() => hud.textContent = 'STATE · ' + mt.textContent)
    .observe(mt, { childList: true, characterData: true, subtree: true });
})();
