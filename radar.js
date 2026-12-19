/* SAFESPHERE · LoRa mesh uplink radar (radar.js)
   Canvas scope: concentric range rings, rotating sweep, four nodes
   (helmet SS-01 → relay RLY-1 → relay RLY-2 → surface gateway) and a
   glowing packet that hops the whole path on every `safesphere:packet`
   event dispatched by script.js. Hover a node to inspect it in the side
   card. Reduced motion: static plot, DOM metrics still update.           */
(() => {
  const cv = document.getElementById('radarCanvas');
  if (!cv) return;
  const scope = document.getElementById('radarScope');
  const ctx = cv.getContext('2d');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const $ = id => document.getElementById(id);
  const UI = {
    rssi: $('radarRssi'), snr: $('radarSnr'), airtime: $('radarAirtime'), packets: $('radarPackets'),
    log: $('radarLog'), lastHop: $('radarLastHop'),
    tag: $('radarNodeTag'), name: $('radarNodeName'), desc: $('radarNodeDesc'),
    role: $('radarNodeRole'), hops: $('radarNodeHops'),
  };

  const NODES = [
    { id: 'ss01', short: 'SS-01', name: 'HELMET SS-01', tag: 'NODE · SS-01 · END DEVICE',
      desc: 'The miner. Every second it broadcasts one 32-byte frame — gas, motion, pulse, position.',
      role: 'End device · battery', r: .86, a: 122, rssi: -112, snr: 4.6, jitter: 0 },
    { id: 'r1', short: 'RLY-1', name: 'RELAY RLY-1', tag: 'NODE · RLY-1 · SHAFT RELAY',
      desc: 'Bolted to the shaft lining 240 m down. Hears SS-01 through rock and re-shouts it upward.',
      role: 'Mains relay · 240 m', r: .62, a: 200, rssi: -94, snr: 7.3, jitter: 2.6 },
    { id: 'r2', short: 'RLY-2', name: 'RELAY RLY-2', tag: 'NODE · RLY-2 · DRIFT RELAY',
      desc: 'Anchored in the return airway drift. The last echo before open sky.',
      role: 'Mains relay · 510 m', r: .38, a: 280, rssi: -71, snr: 9.9, jitter: 2.2 },
    { id: 'gw', short: 'GATEWAY', name: 'SURFACE GATEWAY', tag: 'NODE · GW · PIT HEAD',
      desc: 'Pit-head gateway. Decodes the frame and hands it straight to the dashboard you are reading.',
      role: 'Gateway · Ethernet uplink', r: 0, a: 0, rssi: -44, snr: 11.4, jitter: 1.4 },
  ];
  const HOPS = 3;
  const states = NODES.map(n => ({ node: n, ang: n.a * Math.PI / 180, r: n.r, x: 0, y: 0, blip: 0, pingAt: -1e9 }));

  let W = 0, H = 0, DPR = 1, cx = 0, cy = 0, R = 100;
  let visible = true, sweep = -Math.PI / 2, hover = null;
  let packetCount = 0, lastArrived = 0;
  const curRssi = {}, curSnr = {};
  const packets = [];
  let latencyMs = 0;

  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const jitter = (base, amp) => base + (Math.random() - .5) * 2 * amp;
  const angDiff = (a, b) => { let d = Math.abs(a - b) % (Math.PI * 2); return d > Math.PI ? Math.PI * 2 - d : d; };

  /* ── live status helpers (readings published by script.js) ── */
  const flameHot = l => !!(l && (l.flameOn === true || l.flame === true)); // raw flame sensor value lives in .flame
  const getLive = () => window.__lastReadings || { danger: window.__dangerLevel || 0, motion: 'resting', flameOn: false };
  const isAlarm = l => l.motion === 'freefall' || flameHot(l) || (l.danger || 0) >= 75;
  const statusRGB = l => {
    const d = l.danger || 0;
    if (l.motion === 'freefall' || flameHot(l) || d >= 75) return '255,46,31';
    if (d >= 60) return '255,122,26';
    if (d >= 40) return '255,94,0';
    if (d >= 20) return '255,196,0';
    return '198,255,0';
  };
  const statusLabel = l => {
    const d = l.danger || 0;
    if (l.motion === 'freefall') return 'FREE FALL · ALARM';
    if (flameHot(l)) return 'FIRE DETECTED';
    if (d >= 75) return 'CRITICAL';
    if (d >= 60) return 'DANGER';
    if (d >= 40) return 'WARNING';
    if (d >= 20) return 'CAUTION';
    return 'LINK NOMINAL';
  };

  /* ── side card ───────────────────────────────────────────── */
  const renderCard = id => {
    const i = NODES.findIndex(n => n.id === id);
    const n = NODES[i >= 0 ? i : 0];
    if (!UI.name) return;
    UI.tag.textContent = n.tag;
    UI.name.textContent = n.name;
    UI.desc.textContent = n.desc;
    UI.role.textContent = n.role;
    if (n.id === 'ss01') {
      const l = getLive();
      UI.hops.textContent = `${HOPS} hops · ${statusLabel(l)}`;
      UI.hops.style.color = isAlarm(l) ? '#FF2E1F' : (l.danger || 0) >= 20 ? '#FFC400' : '#C6FF00';
    } else if (n.id === 'gw') {
      UI.hops.textContent = packetCount ? `Ingest · frame #${String(packetCount).padStart(4, '0')}` : 'Listening · 868.1 MHz';
      UI.hops.style.color = '';
    } else {
      const h = HOPS - i;
      UI.hops.textContent = `${h} hop${h === 1 ? '' : 's'} · ${Math.round(curRssi[n.id] ?? n.rssi)} dBm`;
      UI.hops.style.color = '';
    }
  };

  /* ── packet bookkeeping ──────────────────────────────────── */
  const makePacket = (detail, now) => {
    const air = [jitter(61.6, 2.2), jitter(61.9, 2.2), jitter(60.8, 2.2)];
    const dur = air.map(a => .2 + a / 1000 * 1.7);          // ~0.30s per hop on screen
    const cum = [0, dur[0], dur[0] + dur[1], dur[0] + dur[1] + dur[2]];
    return { born: now, air, cum, total: cum[3], reached: [false, false, false], color: statusRGB({ ...getLive(), ...detail }) };
  };

  const onPacket = e => {
    const d = (e && e.detail) || {};
    const now = performance.now();
    packetCount++;
    for (const n of NODES) { curRssi[n.id] = jitter(n.rssi, n.jitter); curSnr[n.id] = jitter(n.snr, 1.3); }
    const pkt = makePacket(d, now);
    packets.push(pkt); if (packets.length > 5) packets.shift();
    const live = getLive();
    latencyMs = Math.round(pkt.air[0] + pkt.air[1] + pkt.air[2] + 3 * 38 + jitter(0, 8));

    const demo = !!d.demo, danger = Math.round(d.danger ?? live.danger ?? 0);
    if (UI.packets) UI.packets.textContent = packetCount;
    if (UI.rssi) UI.rssi.textContent = Math.round(curRssi.gw) + ' dBm';
    if (UI.snr) UI.snr.textContent = curSnr.gw.toFixed(1) + ' dB';
    if (UI.airtime) UI.airtime.textContent = pkt.air[2].toFixed(1) + ' ms';
    if (UI.lastHop) {
      const alarm = isAlarm(live);
      UI.lastHop.textContent = `LAST FRAME · ${HOPS} HOPS · ${latencyMs} ms · ${demo ? 'SIM' : 'LIVE'}`;
      UI.lastHop.style.color = alarm ? '#FF2E1F' : danger >= 25 ? '#FFB300' : '';
    }
    if (UI.log) {
      const empty = UI.log.querySelector('.empty'); if (empty) empty.remove();
      const li = document.createElement('li');
      const level = (d.motion === 'freefall' || flameHot(live)) ? 'crit' : danger >= 60 ? 'crit' : danger >= 25 ? 'warn' : '';
      if (level) li.className = level;
      li.textContent = `#${String(packetCount).padStart(4, '0')} · ${new Date().toLocaleTimeString([], { hour12: false })} · ${HOPS} hops · ${latencyMs} ms · ${demo ? 'SIM' : 'LIVE'} · DNG ${danger}%`;
      UI.log.prepend(li);
      while (UI.log.children.length > 5) UI.log.lastElementChild.remove();
    }
    renderCard(hover ? hover.node.id : 'ss01');
    if (reduced) draw(now);
  };

  /* ── layout ──────────────────────────────────────────────── */
  const layout = () => {
    const r = scope.getBoundingClientRect();
    W = Math.max(2, Math.round(r.width)); H = Math.max(2, Math.round(r.height));
    DPR = Math.min(2, window.devicePixelRatio || 1);
    cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    cx = W / 2; cy = H / 2; R = Math.max(58, Math.min(W, H) * .5 - (W < 560 ? 46 : 58));
    for (const s of states) { s.x = cx + Math.cos(s.ang) * s.r * R; s.y = cy + Math.sin(s.ang) * s.r * R; }
    if (reduced) draw(performance.now());
  };

  /* ── draw ────────────────────────────────────────────────── */
  const draw = now => {
    if (!W || !H) return;
    ctx.clearRect(0, 0, W, H);
    const live = getLive(), rgb = statusRGB(live), alarm = isAlarm(live);
    const t = (now - 0) / 1000;

    /* crosshair + range rings + bearing ticks */
    ctx.save();
    ctx.strokeStyle = 'rgba(250,246,237,.055)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(cx - R, cy); ctx.lineTo(cx + R, cy); ctx.moveTo(cx, cy - R); ctx.lineTo(cx, cy + R); ctx.stroke();
    [.25, .5, .75].forEach(k => { ctx.strokeStyle = 'rgba(250,246,237,.075)'; ctx.beginPath(); ctx.arc(cx, cy, R * k, 0, 6.2832); ctx.stroke(); });
    ctx.strokeStyle = 'rgba(250,246,237,.16)'; ctx.beginPath(); ctx.arc(cx, cy, R, 0, 6.2832); ctx.stroke();
    ctx.strokeStyle = 'rgba(250,246,237,.2)';
    for (let i = 0; i < 36; i++) {
      const a = i * Math.PI / 18, long = i % 9 === 0, r1 = R * (long ? .925 : .96);
      ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1); ctx.lineTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R); ctx.stroke();
    }
    ctx.fillStyle = 'rgba(250,246,237,.32)'; ctx.font = '600 9px "JetBrains Mono", monospace'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillText('200 m', cx + 5, cy - R * .5 - 8); ctx.fillText('400 m', cx + 5, cy - R * .75 - 8);
    ctx.fillText('600 m', cx + 5, cy - R - 11);

    /* expanding sonar echoes from the gateway */
    if (!reduced) {
      for (let k = 0; k < 3; k++) {
        const ph = (t * .32 + k / 3) % 1, rr = R * ph;
        ctx.strokeStyle = `rgba(${rgb},${((1 - ph) * .14).toFixed(3)})`; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.arc(cx, cy, rr, 0, 6.2832); ctx.stroke();
      }
      /* sweep wedge + leading edge */
      const tail = 1.0;
      for (let i = 0; i < 22; i++) {
        const a1 = sweep - tail * (i / 22), a2 = sweep - tail * ((i + 1) / 22);
        ctx.fillStyle = `rgba(${rgb},${(.155 * Math.pow(1 - i / 22, 2.2) + .01).toFixed(3)})`;
        ctx.beginPath(); ctx.moveTo(cx, cy); ctx.arc(cx, cy, R, a2, a1); ctx.closePath(); ctx.fill();
      }
      ctx.strokeStyle = `rgba(${rgb},.55)`; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(sweep) * R, cy + Math.sin(sweep) * R); ctx.stroke();
    }

    /* hop links (dashed, flowing roof-ward) */
    ctx.setLineDash([4, 7]); ctx.lineDashOffset = reduced ? 0 : -t * 22;
    ctx.lineWidth = 1.3; ctx.strokeStyle = alarm ? 'rgba(255,46,31,.38)' : 'rgba(250,246,237,.24)';
    ctx.beginPath();
    for (let i = 0; i < HOPS; i++) { ctx.moveTo(states[i].x, states[i].y); ctx.lineTo(states[i + 1].x, states[i + 1].y); }
    ctx.stroke(); ctx.setLineDash([]); ctx.lineDashOffset = 0;

    /* packets: glowing head + short velocity tail along the polyline */
    if (!reduced) {
      for (const pk of packets) {
        const el = (now - pk.born) / 1000;
        if (el < 0) continue;
        for (let k = 0; k < HOPS; k++) {
          const start = pk.cum[k], u = (el - start) / (pk.cum[k + 1] - start);
          if (u < 0 || u > 1.25) continue;
          const uu = Math.min(1, u), from = states[k], to = states[k + 1];
          const px = from.x + (to.x - from.x) * uu, py = from.y + (to.y - from.y) * uu;
          const tu = Math.max(0, uu - .22);
          ctx.strokeStyle = `rgba(${pk.color},.45)`; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
          ctx.beginPath(); ctx.moveTo(from.x + (to.x - from.x) * tu, from.y + (to.y - from.y) * tu); ctx.lineTo(px, py); ctx.stroke();
          const g = ctx.createRadialGradient(px, py, 0, px, py, 17);
          g.addColorStop(0, `rgba(${pk.color},.95)`); g.addColorStop(.32, `rgba(${pk.color},.5)`); g.addColorStop(1, `rgba(${pk.color},0)`);
          ctx.fillStyle = g; ctx.beginPath(); ctx.arc(px, py, 17, 0, 6.2832); ctx.fill();
          ctx.fillStyle = '#FFFDF7'; ctx.beginPath(); ctx.arc(px, py, 2.4, 0, 6.2832); ctx.fill();
        }
      }
    }

    /* nodes */
    for (let i = 0; i < states.length; i++) {
      const s = states[i], n = s.node, isGw = n.id === 'gw';
      const nRgb = alarm ? '255,46,31' : (i === 0 ? rgb : (i === 3 ? '255,196,0' : '250,246,237'));
      const baseR = isGw ? 13 : 10;
      const hot = hover === s;
      /* sweep blip */
      if (s.blip > .01 && !reduced) {
        const gr = 12 + s.blip * 26, g = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, gr);
        g.addColorStop(0, `rgba(${nRgb},${(.34 * s.blip).toFixed(3)})`); g.addColorStop(1, `rgba(${nRgb},0)`);
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(s.x, s.y, gr, 0, 6.2832); ctx.fill();
      }
      /* packet ping ripple */
      const pa = (now - s.pingAt) / 1000;
      if (!reduced && pa >= 0 && pa < .55) {
        ctx.strokeStyle = `rgba(${nRgb},${((1 - pa / .55) * .8).toFixed(3)})`; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(s.x, s.y, baseR + 4 + pa * 74, 0, 6.2832); ctx.stroke();
      }
      /* alarm pulse around SS-01 (and relays while critical) */
      if (!reduced && alarm) {
        const ph = (t * 1.15 + i * .18) % 1;
        ctx.strokeStyle = `rgba(255,46,31,${((1 - ph) * .75).toFixed(3)})`; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.arc(s.x, s.y, baseR + 5 + ph * 26, 0, 6.2832); ctx.stroke();
      }
      if (hot) { ctx.strokeStyle = 'rgba(255,94,0,.9)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(s.x, s.y, baseR + 7, 0, 6.2832); ctx.stroke(); }
      ctx.fillStyle = '#171310'; ctx.beginPath(); ctx.arc(s.x, s.y, baseR, 0, 6.2832); ctx.fill();
      ctx.strokeStyle = `rgba(${nRgb},${isGw ? .95 : .8})`; ctx.lineWidth = hot ? 2.4 : 1.8;
      ctx.beginPath(); ctx.arc(s.x, s.y, baseR, 0, 6.2832); ctx.stroke();
      ctx.fillStyle = `rgb(${nRgb})`; ctx.beginPath(); ctx.arc(s.x, s.y, isGw ? 5 : 4, 0, 6.2832); ctx.fill();
      if (isGw) { /* tiny dish arcs */
        ctx.strokeStyle = `rgba(${nRgb},.55)`; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.arc(s.x, s.y, baseR + 6, -2.5, -1.2); ctx.stroke();
        ctx.beginPath(); ctx.arc(s.x, s.y, baseR + 11, -2.5, -1.2); ctx.stroke();
      }
      /* label plate */
      ctx.font = '700 10px "JetBrains Mono", monospace'; ctx.textBaseline = 'middle';
      const lw = ctx.measureText(n.short).width + 12, lh = 17;
      let lx, ly;
      if (i === 0) { lx = s.x - lw / 2; ly = s.y + baseR + 8; }
      else if (i === 1) { lx = s.x - baseR - 8 - lw; ly = s.y - lh / 2; }
      else if (i === 2) { lx = s.x - lw / 2; ly = s.y - baseR - 8 - lh; }
      else { lx = s.x - lw / 2 + (W > 520 ? 0 : 0); ly = s.y + baseR + 10; }
      ctx.fillStyle = hot ? 'rgba(255,94,0,.22)' : 'rgba(18,15,12,.72)';
      ctx.fillRect(lx, ly, lw, lh);
      ctx.fillStyle = hot ? '#FF9A4D' : `rgba(${nRgb === '250,246,237' ? '250,246,237' : nRgb},.92)`;
      ctx.textAlign = 'left'; ctx.fillText(n.short, lx + 6, ly + lh / 2 + .5);
    }
    ctx.restore();
  };

  /* ── main loop (only when motion is allowed) ─────────────── */
  const tick = (now, dt) => {
    for (const s of states) {
      const d = angDiff(sweep, s.ang);
      if (d < .075) s.blip = 1; else s.blip *= Math.exp(-dt * 2.4);
    }
    for (const pk of packets) {
      for (let k = 0; k < HOPS; k++) {
        if (!pk.reached[k] && (now - pk.born) / 1000 >= pk.cum[k + 1]) {
          pk.reached[k] = true; states[k + 1].pingAt = now;
          if (k === HOPS - 1) lastArrived = now;
        }
      }
    }
  };
  let last = performance.now(), dt = .016;
  const frame = now => {
    requestAnimationFrame(frame);
    dt = Math.min(.05, (now - last) / 1000) || .016; last = now;
    if (!visible) return;
    sweep += dt * (.78 + clamp((getLive().danger || 0) / 100) * .9);
    tick(now, dt);
    draw(now);
  };

  /* ── pointer → hover node ────────────────────────────────── */
  scope.addEventListener('pointermove', e => {
    const r = scope.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    let found = null, best = 30;
    for (const s of states) { const d = Math.hypot(x - s.x, y - s.y); if (d < best) { best = d; found = s; } }
    cv.style.cursor = found ? 'pointer' : 'default';
    if (found !== hover) {
      hover = found; renderCard(hover ? hover.node.id : 'ss01');
      if (reduced) draw(performance.now());
    }
  });
  scope.addEventListener('pointerleave', () => {
    if (hover) { hover = null; renderCard('ss01'); cv.style.cursor = 'default'; if (reduced) draw(performance.now()); }
  });

  /* ── boot ────────────────────────────────────────────────── */
  renderCard('ss01');
  layout();
  window.addEventListener('resize', layout);
  if ('ResizeObserver' in window) new ResizeObserver(layout).observe(scope);
  new IntersectionObserver(es => { visible = es[0].isIntersecting; }, { rootMargin: '80px' }).observe(scope);
  window.addEventListener('safesphere:packet', onPacket);
  if (!reduced) requestAnimationFrame(frame);
  else draw(performance.now());
})();
