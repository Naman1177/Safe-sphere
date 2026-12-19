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
    const items = ['SafeSphere®', 'CH₄ · CO · NH₃ · O₂', 'Fall detection', 'LoRa mesh · 3 hops', 'Atmosphere field', 'Zero towers required', 'Live digital twin'];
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

  /* ── Synthesized sound: WebAudio only, created on the toggle gesture ── */
  const soundBtn = document.getElementById('soundToggle');
  let audioCtx = null, masterGain = null, ambient = null, soundOn = false, lastStepAt = 0;
  let siren = null, rumble = null, noiseBuf = null;
  const beep = (freq, dur = .08, type = 'sine', vol = .14, slideTo) => {
    if (!soundOn || !audioCtx || !masterGain) return;
    const t = audioCtx.currentTime, osc = audioCtx.createOscillator(), g = audioCtx.createGain();
    osc.type = type; osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    osc.connect(g); g.connect(masterGain); osc.start(t); osc.stop(t + dur + .02);
  };
  const stopSiren = () => {
    if (!siren) return;
    const s = siren; siren = null; if (!audioCtx) return;
    try { const t = audioCtx.currentTime; s.g.gain.cancelScheduledValues(t); s.g.gain.setTargetAtTime(.0001, t, .06); s.osc.stop(t + .5); s.lfo.stop(t + .5); } catch (e) {}
  };
  const startSiren = high => { // wailing two-tone sweep, continuous while an emergency is active
    if (siren || !audioCtx) return;
    const t = audioCtx.currentTime, osc = audioCtx.createOscillator(), lfo = audioCtx.createOscillator(), depth = audioCtx.createGain(), lp = audioCtx.createBiquadFilter(), g = audioCtx.createGain();
    osc.type = 'sawtooth'; osc.frequency.value = high ? 840 : 640;
    lfo.type = 'sine'; lfo.frequency.value = high ? 1.25 : .85; depth.gain.value = high ? 320 : 230;
    lfo.connect(depth); depth.connect(osc.frequency);
    lp.type = 'lowpass'; lp.frequency.value = 1500; lp.Q.value = 1.4;
    g.gain.value = .0001; g.gain.setTargetAtTime(.055, t, .08);
    osc.connect(lp); lp.connect(g); g.connect(masterGain); osc.start(t); lfo.start(t);
    siren = { osc, lfo, depth, g };
  };
  const makeRumble = () => { // looping filtered noise → freefall wind rush
    if (!audioCtx) return null;
    if (!noiseBuf) {
      noiseBuf = audioCtx.createBuffer(1, audioCtx.sampleRate * 2, audioCtx.sampleRate);
      const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    const src = audioCtx.createBufferSource(), lp = audioCtx.createBiquadFilter(), g = audioCtx.createGain();
    src.buffer = noiseBuf; src.loop = true; lp.type = 'lowpass'; lp.frequency.value = 190; lp.Q.value = .8;
    g.gain.value = .0001; src.connect(lp); lp.connect(g); g.connect(masterGain); src.start();
    return { src, lp, g };
  };
  /* PA voice announcements (SpeechSynthesis) — only while sound is on, on state transitions */
  const speak = text => {
    if (!soundOn || !('speechSynthesis' in window)) return;
    try {
      const u = new SpeechSynthesisUtterance(text); u.rate = 1.02; u.pitch = .85; u.volume = 1;
      window.speechSynthesis.cancel(); window.speechSynthesis.speak(u);
    } catch (e) {}
  };
  const vState = { fall: false, danger: false, flame: false, announced: false };
  const syncAnnouncer = force => {
    const fall = !!document.getElementById('freefallAlert')?.classList.contains('active');
    const dangerOn = !!document.getElementById('dangerOverlay')?.classList.contains('active') || (window.__dangerLevel || 0) >= 60;
    const flame = !!document.getElementById('fireAlarm')?.classList.contains('active');
    if (!force && soundOn) {
      if (fall && !vState.fall) { speak('Warning. Free fall detected. Emergency response required.'); vState.announced = true; }
      else if (dangerOn && !vState.danger && !fall) { speak('Warning. Gas hazard critical. Evacuate the shaft.'); vState.announced = true; }
      else if (flame && !vState.flame) { speak('Warning. Flame detected. Evacuate immediately.'); vState.announced = true; }
      else if (!fall && !dangerOn && !flame && (vState.fall || vState.danger || vState.flame) && vState.announced) { speak('All clear. Atmosphere nominal.'); vState.announced = false; }
    }
    if (force) vState.announced = false;
    vState.fall = fall; vState.danger = dangerOn; vState.flame = flame;
  };
  const setSound = on => {
    soundOn = on;
    soundBtn?.setAttribute('aria-pressed', on);
    const lbl = soundBtn?.querySelector('span'); if (lbl) lbl.textContent = on ? 'Sound on' : 'Sound off';
    if (!on) {
      stopSiren();
      ambient?.nodes.forEach(n => { try { n.stop?.(); } catch (e) {} }); ambient = null;
      if (rumble) { try { rumble.src.stop(); } catch (e) {} rumble = null; }
      try { window.speechSynthesis?.cancel(); } catch (e) {}
      syncAnnouncer(true);
      audioCtx?.suspend(); return;
    }
    if (!audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) { soundOn = false; return; }
      audioCtx = new AC(); masterGain = audioCtx.createGain(); masterGain.gain.value = .9; masterGain.connect(audioCtx.destination);
    }
    audioCtx.resume();
    if (!ambient) { // low mine hum: detuned saws through a lowpass
      const o1 = audioCtx.createOscillator(), o2 = audioCtx.createOscillator(), f = audioCtx.createBiquadFilter(), g = audioCtx.createGain();
      o1.type = 'sawtooth'; o1.frequency.value = 49; o2.type = 'sawtooth'; o2.frequency.value = 98.7;
      f.type = 'lowpass'; f.frequency.value = 170; g.gain.value = .016;
      o1.connect(f); o2.connect(f); f.connect(g); g.connect(masterGain); o1.start(); o2.start();
      ambient = { nodes: [o1, o2] };
    }
    if (!rumble) rumble = makeRumble();
    syncAnnouncer(true);
    beep(660, .08, 'sine', .12, 880);
  };
  soundBtn?.addEventListener('click', () => setSound(!soundOn));
  document.addEventListener('click', e => { // soft UI blips
    if (soundOn && e.target.closest?.('button, a, input, .sensor-tab')) beep(600 + Math.random() * 90, .05, 'sine', .06);
  });
  setInterval(() => { // siren / wind rush / footsteps / PA voice follow live DOM state
    if (!soundOn || !audioCtx) return;
    const now = performance.now();
    const fall = !!document.getElementById('freefallAlert')?.classList.contains('active');
    const em = document.body.classList.contains('emergency');
    if (em && !siren) startSiren(fall);
    if (siren) {
      siren.lfo.frequency.setTargetAtTime(fall ? 1.25 : .85, audioCtx.currentTime, .2);
      siren.depth.gain.setTargetAtTime(fall ? 320 : 230, audioCtx.currentTime, .2);
      siren.osc.frequency.setTargetAtTime(fall ? 840 : 640, audioCtx.currentTime, .2);
    }
    if (rumble) rumble.g.gain.setTargetAtTime(fall ? .085 : .0001, audioCtx.currentTime, .22);
    if (!em && siren) stopSiren();
    const motion = document.getElementById('motionText')?.textContent || '';
    const gap = motion.includes('RUN') ? 330 : motion.includes('WALK') ? 560 : 0;
    if (gap && now - lastStepAt > gap) { lastStepAt = now; beep(motion.includes('RUN') ? 125 : 92, .07, 'sine', .15, 55); }
    syncAnnouncer();
  }, 120);

  /* ── Emergency takeover class (shake + vignette while danger is active) ── */
  const syncEmergency = () => {
    const on = document.getElementById('dangerOverlay')?.classList.contains('active')
      || document.getElementById('freefallAlert')?.classList.contains('active');
    document.body.classList.toggle('emergency', !!on);
  };
  ['dangerOverlay', 'freefallAlert'].forEach(id => {
    const el = document.getElementById(id);
    if (el) new MutationObserver(syncEmergency).observe(el, { attributes: true, attributeFilter: ['class'] });
  });
  syncEmergency();

  /* ── Incident report export: readings + chart snapshot as one HTML file ── */
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  document.getElementById('reportBtn')?.addEventListener('click', () => {
    const val = id => document.getElementById(id)?.textContent.trim() || '--';
    const now = new Date(), pad = n => String(n).padStart(2, '0');
    const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
    const active = window.getActiveSensor?.() || 'ch4';
    const series = window.__seriesBank?.[active], data = (series?.data || []).slice(-20), labels = (series?.labels || []).slice(-20);
    const rows = data.map((v, i) => `<tr><td>${esc(labels[i] || '')}</td><td>${esc(Number(v).toFixed(1))}</td></tr>`).join('') || '<tr><td colspan="2">No samples yet</td></tr>';
    let chartImg = '';
    try { chartImg = document.getElementById('mainChart')?.toDataURL('image/png') || ''; } catch (e) {}
    const row = (k, v) => `<tr><th>${esc(k)}</th><td>${esc(v)}</td></tr>`;
    const html = '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>SafeSphere Incident Report</title>'
      + '<style>body{font-family:Arial,sans-serif;background:#171310;color:#FAF6ED;margin:40px}h1{color:#FF5E00}table{border-collapse:collapse;margin:16px 0}th,td{border:1px solid #4a3f30;padding:8px 14px;text-align:left}th{color:#C6FF00;background:#241c15}img{max-width:100%;border:1px solid #4a3f30}</style></head><body>'
      + `<h1>SafeSphere Incident Report</h1><p>Generated ${esc(now.toLocaleString())} · Feed: ${esc(val('statusText'))} · ${esc(val('packetAge'))}</p>`
      + `<table>${row('Danger level', val('dangerLevelText'))}${row('Helmet', val('helmetStatus'))}${row('Motion', val('motionText'))}`
      + `${row('CH4 (ppm)', val('ch4Reading'))}${row('CO (ppm)', val('coReading'))}${row('Smoke/LPG', val('smokeReading'))}`
      + `${row('Temperature', val('tempValue'))}${row('Humidity', val('humValue'))}${row('Pressure', val('pressureValue'))}${row('Altitude', val('heightValue'))}${row('Flame sensor', val('flameValue'))}</table>`
      + `<h2>${esc(val('chartSensorName'))} — ${esc(val('chartActiveValue'))} ${esc(val('chartActiveUnit'))} (${esc(val('chartStatus'))}, ${esc(val('chartThresholdLabel'))})</h2>`
      + (chartImg ? `<img src="${chartImg}" alt="Gas chart snapshot">` : '')
      + `<h3>Last 20 samples</h3><table><tr><th>Time</th><th>Value</th></tr>${rows}</table></body></html>`;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([html], { type: 'text/html' }));
    a.download = `safesphere-incident-${stamp}.html`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    beep(880, .09, 'sine', .12, 1180);
  });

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

  /* ── Keyboard shortcuts: D feed · S sound · M motion · F free fall · 1–5 sensor · E report · R reset ── */
  const keyToast = document.getElementById('keyToast');
  let toastTimer = null;
  const toast = html => {
    if (!keyToast) return;
    keyToast.innerHTML = html; keyToast.classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => keyToast.classList.remove('show'), 1600);
  };
  const clickMotionKey = motion => {
    const btn = document.querySelector(`#ctlMotion button[data-motion="${motion}"]`);
    if (btn) btn.click();
  };
  document.addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
    const t = e.target;
    if (t && t.closest && t.closest('input, textarea, select, [contenteditable="true"]')) return;
    const k = e.key.toLowerCase();
    if (k === 'd') { e.preventDefault(); demoBtn?.click(); toast(`<b>D</b> · ${window.__safeSphereDemo ? 'Simulated feed live' : 'Hardware feed'}${window.__safeSphereDemo ? '' : ' / demo off'}`); }
    else if (k === 's') { e.preventDefault(); soundBtn?.click(); toast(`<b>S</b> · Sound ${soundOn ? 'on' : 'off'}`); }
    else if (k === 'm') {
      e.preventDefault();
      const order = ['auto', 'resting', 'walking', 'running', 'freefall'];
      const cur = document.querySelector('#ctlMotion button.active')?.dataset.motion || 'auto';
      const next = order[(order.indexOf(cur) + 1) % order.length];
      clickMotionKey(next); toast(`<b>M</b> · Motion → ${next === 'auto' ? 'Auto cycle' : next}`);
    } else if (k === 'f') {
      e.preventDefault();
      const cur = document.querySelector('#ctlMotion button.active')?.dataset.motion;
      const next = cur === 'freefall' ? 'auto' : 'freefall';
      clickMotionKey(next); toast(`<b>F</b> · ${next === 'freefall' ? '⚠ Free fall triggered' : 'Free fall cleared'}`);
    } else if (k === 'r') { e.preventDefault(); document.getElementById('ctlReset')?.click(); toast('<b>R</b> · Back to auto demo'); }
    else if (k === 'e') { e.preventDefault(); document.getElementById('reportBtn')?.click(); toast('<b>E</b> · Incident report exported'); }
    else if (k >= '1' && k <= '5') {
      const keys = ['ch4', 'co', 'nh3', 'smoke', 'oxygen'], btn = document.querySelector(`.sensor-tab[data-sensor="${keys[+k - 1]}"]`);
      if (btn) { e.preventDefault(); btn.click(); toast(`<b>${k}</b> · Chart → ${btn.querySelector('i')?.textContent || keys[+k - 1]}`); }
    }
  });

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
  document.querySelectorAll('.card:not(.chart-stage):not(.plume-panel):not(.uplink-panel), #viewer-container').forEach(el => {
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
