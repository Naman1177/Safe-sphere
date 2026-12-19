/* Procedural articulated miner — built from ~70 primitives with
   shoulder/elbow/hip/knee/head pivots so poses (sit · walk · run ·
   freefall) are blended, never swapped. Replaces the GLB path:
   Untitled1.glb needs KHR_draco decoding (unavailable in r128
   starter loader) and is a single rigid mesh with no skeleton. */
window.buildMiner = function (THREE) {
  const M = (c, r = .6, m = .08, e = 0x000000, ei = 0) => new THREE.MeshStandardMaterial(
    { color: c, roughness: r, metalness: m, emissive: e, emissiveIntensity: ei });
  const mesh = (geo, mat, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); return o; };

  const MAT = {
    skin: M(0xE8B48C, .75), pants: M(0x2B3444, .8), shirt: M(0xFF5E00, .65),
    vest: M(0xFF7A1A, .55), reflective: M(0xD9F99D, .3, .4, 0xC6FF00, .35),
    helmet: M(0xFFB300, .28, .15), dark: M(0x1C1917, .5, .3), boot: M(0x292019, .7),
    metal: M(0x9AA3AD, .35, .7), tank: M(0xC7CDD4, .3, .8), wood: M(0x8A5A33, .85),
    woodDark: M(0x6E4525, .85), glass: new THREE.MeshStandardMaterial({ color: 0x7DD3FC, roughness: .1, metalness: .1, transparent: true, opacity: .45 }),
    lens: M(0xFFF3C4, .2, 0, 0xFFDF8A, 2.4),
    ledG: M(0x223300, .4, 0, 0xC6FF00, 2), ledR: M(0x330000, .4, 0, 0xFF2E1F, .4),
  };

  const world = new THREE.Group();

  /* ── Stage: turntable disc, hazard ring, crates, barrel ── */
  const stageGroup = new THREE.Group(); world.add(stageGroup);
  const disc = mesh(new THREE.CylinderGeometry(1.75, 1.9, .14, 48), M(0x26201A, .6, .3), 0, -.07, 0);
  disc.receiveShadow = true; stageGroup.add(disc);
  const ring1 = mesh(new THREE.TorusGeometry(1.55, .018, 8, 64), MAT.ledG, 0, .012, 0); ring1.rotation.x = Math.PI / 2;
  const ring2 = mesh(new THREE.TorusGeometry(1.9, .014, 8, 64), M(0xFF5E00, .4, .2, 0xFF5E00, .8), 0, .012, 0); ring2.rotation.x = Math.PI / 2;
  stageGroup.add(ring1, ring2);
  const hazard = mesh(new THREE.CylinderGeometry(1.92, 1.92, .05, 48, 1, true), M(0xFF5E00, .5), 0, -.1, 0);
  hazard.material.side = THREE.DoubleSide; stageGroup.add(hazard);

  function crate(w, h, d, x, y, z, ry) {
    const g = new THREE.Group();
    g.add(mesh(new THREE.BoxGeometry(w, h, d), MAT.wood));
    [[0, h / 2 - .02, d / 2 + .005], [0, -h / 2 + .02, d / 2 + .005]].forEach(p =>
      g.add(mesh(new THREE.BoxGeometry(w + .02, .07, .02), MAT.woodDark, p[0], p[1], p[2])));
    [-w / 2 + .03, w / 2 - .03].forEach(x =>
      g.add(mesh(new THREE.BoxGeometry(.06, h, .02), MAT.dark, x, 0, d / 2 + .006)));
    g.position.set(x, y, z); g.rotation.y = ry; return g;
  }
  stageGroup.add(crate(.72, .52, .55, 0, .26, -.38, .06));            // the sitting crate
  stageGroup.add(crate(.46, .38, .4, .78, .19, -.62, -.4));           // side stack
  const barrel = mesh(new THREE.CylinderGeometry(.21, .21, .56, 20), M(0xB45309, .55, .35), -1.02, .28, -.55);
  const barrelRing = mesh(new THREE.TorusGeometry(.215, .015, 8, 24), MAT.dark, -1.02, .4, -.55); barrelRing.rotation.x = Math.PI / 2;
  stageGroup.add(barrel, barrelRing);

  /* ── Mine tunnel treadmill: ribs, sleepers, lamps stream past ── */
  const tunnelParts = [];
  const tunnelGroup = new THREE.Group(); world.add(tunnelGroup);
  const floor = mesh(new THREE.BoxGeometry(4.8, .06, 30), M(0x1D1712, .9), 0, -.03, 0);
  floor.receiveShadow = true; tunnelGroup.add(floor);
  [-0.38, 0.38].forEach(x => { // rails (continuous, no motion needed)
    const rail = mesh(new THREE.BoxGeometry(.07, .05, 30), MAT.metal, x, .045, 0); tunnelGroup.add(rail);
  });
  const rockLow = M(0x2A2018, .95), ribMat = M(0x3A2B1C, .9);
  const glowTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 2, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,190,90,.95)'); gr.addColorStop(1, 'rgba(255,140,40,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c); })();
  for (let i = 0; i < 15; i++) { // arch ribs
    const rib = new THREE.Group();
    const arch = mesh(new THREE.TorusGeometry(2.15, .09, 8, 22, Math.PI), ribMat, 0, .95, 0); rib.add(arch);
    [-2.15, 2.15].forEach(x => rib.add(mesh(new THREE.CylinderGeometry(.07, .09, .95, 8), ribMat, x, .47, 0)));
    rib.position.z = -14 + i * 2; tunnelGroup.add(rib); tunnelParts.push(rib);
  }
  for (let i = 0; i < 36; i++) { // sleepers
    const s = mesh(new THREE.BoxGeometry(1.15, .05, .22), MAT.woodDark, 0, .025, -14 + i * .8);
    tunnelGroup.add(s); tunnelParts.push(s);
  }
  for (let i = 0; i < 7; i++) { // hanging cable lamps
    const lamp = new THREE.Group();
    lamp.add(mesh(new THREE.CylinderGeometry(.015, .015, .55, 6), MAT.dark, 0, -.27, 0));
    lamp.add(mesh(new THREE.SphereGeometry(.07, 10, 8), MAT.lens, 0, -.58, 0));
    const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    spr.scale.set(1.15, 1.15, 1); spr.position.y = -.58; lamp.add(spr);
    lamp.position.set(0, 3.05, -13 + i * 4); tunnelGroup.add(lamp); tunnelParts.push(lamp);
  }
  for (let i = 0; i < 8; i++) { // low rock chunks at the walls
    [-2.05, 2.05].forEach(x => {
      const rock = mesh(new THREE.DodecahedronGeometry(.34 + (i % 3) * .08), rockLow, x, .22, -13 + i * 3.4 + (x > 0 ? 1.4 : 0));
      rock.rotation.set(i, i * 1.7, 0); tunnelGroup.add(rock); tunnelParts.push(rock);
    });
  }

  /* ── Miner rig ──────────────────────────────────────────── */
  const root = new THREE.Group(); world.add(root);
  const tumble = new THREE.Group(); root.add(tumble);
  const pelvis = new THREE.Group(); pelvis.position.y = .58; tumble.add(pelvis);
  pelvis.add(mesh(new THREE.BoxGeometry(.36, .2, .24), MAT.pants, 0, .02, 0));           // hips / belt block
  pelvis.add(mesh(new THREE.BoxGeometry(.38, .06, .26), MAT.dark, 0, .13, 0));            // belt

  const torso = new THREE.Group(); torso.position.y = .12; pelvis.add(torso);
  const chest = mesh(new THREE.CylinderGeometry(.21, .27, .56, 14), MAT.vest, 0, .3, 0); torso.add(chest);
  const stripe = mesh(new THREE.CylinderGeometry(.245, .26, .07, 14), MAT.reflective, 0, .3, 0); torso.add(stripe);
  const stripe2 = mesh(new THREE.CylinderGeometry(.232, .238, .05, 14), MAT.reflective, 0, .46, 0); torso.add(stripe2);
  torso.add(mesh(new THREE.BoxGeometry(.2, .24, .07), MAT.dark, 0, .38, .21));            // chest radio pack
  const chestLed = mesh(new THREE.SphereGeometry(.018, 8, 8), MAT.ledG, -.05, .44, .255); torso.add(chestLed);
  const chestLed2 = mesh(new THREE.SphereGeometry(.018, 8, 8), MAT.ledR, .05, .44, .255); torso.add(chestLed2);
  const antenna = mesh(new THREE.CylinderGeometry(.006, .008, .34, 6), MAT.dark, -.09, .66, .19); antenna.rotation.z = .12; torso.add(antenna);
  const antTip = mesh(new THREE.SphereGeometry(.02, 8, 8), MAT.ledR.clone(), -.11, .83, .19); torso.add(antTip);
  const tank = mesh(new THREE.CylinderGeometry(.09, .09, .42, 12), MAT.tank, 0, .32, -.26); torso.add(tank);
  torso.add(mesh(new THREE.SphereGeometry(.09, 12, 8), MAT.tank, 0, .53, -.26));
  const tube = mesh(new THREE.TorusGeometry(.16, .02, 8, 20, Math.PI), MAT.dark, .14, .52, -.14); tube.rotation.set(.4, .5, 2.4); torso.add(tube);

  /* head + helmet + lamp */
  const headG = new THREE.Group(); headG.position.y = .6; torso.add(headG);
  headG.add(mesh(new THREE.CylinderGeometry(.07, .08, .1, 10), MAT.skin, 0, .02, 0));    // neck
  headG.add(mesh(new THREE.SphereGeometry(.165, 20, 16), MAT.skin, 0, .2, 0));           // head
  headG.add(mesh(new THREE.BoxGeometry(.24, .07, .05), MAT.glass, 0, .22, .145));        // safety glasses
  headG.add(mesh(new THREE.SphereGeometry(.018, 8, 8), MAT.dark, -.055, .2, .155));      // eyes hint
  headG.add(mesh(new THREE.SphereGeometry(.018, 8, 8), MAT.dark, .055, .2, .155));
  const dome = new THREE.Mesh(new THREE.SphereGeometry(.185, 20, 12, 0, Math.PI * 2, 0, Math.PI * .55), MAT.helmet);
  dome.position.y = .245; dome.scale.y = .92; headG.add(dome);
  const brim = mesh(new THREE.CylinderGeometry(.235, .245, .025, 24), MAT.helmet, 0, .255, 0); headG.add(brim);
  [-.07, 0, .07].forEach(x => headG.add(mesh(new THREE.BoxGeometry(.035, .045, .3), MAT.helmet, x, .4, 0))); // crown ridges
  headG.add(mesh(new THREE.BoxGeometry(.2, .06, .04), MAT.dark, 0, .3, .17));            // lamp bracket
  const lampBody = mesh(new THREE.CylinderGeometry(.045, .055, .09, 12), MAT.dark, 0, .315, .2); lampBody.rotation.x = Math.PI / 2 - .18; headG.add(lampBody);
  headG.add(mesh(new THREE.CircleGeometry(.04, 16), MAT.lens, 0, .327, .247)).children;
  const lens = headG.children[headG.children.length - 1]; lens.rotation.x = -.18;
  headG.add(mesh(new THREE.BoxGeometry(.16, .12, .06), MAT.dark, 0, .3, -.17));          // rear battery box

  const spot = new THREE.SpotLight(0xFFDF9E, 1.5, 9, .42, .55, 1);
  spot.position.set(0, .33, .25); headG.add(spot);
  const spotTarget = new THREE.Object3D(); spotTarget.position.set(0, -.35, 2.4); headG.add(spotTarget); spot.target = spotTarget;
  const beamGeo = new THREE.ConeGeometry(.55, 2.6, 24, 1, true); beamGeo.translate(0, -1.3, 0);
  const beam = new THREE.Mesh(beamGeo, new THREE.MeshBasicMaterial({ color: 0xFFD9A0, transparent: true, opacity: .1, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  beam.position.set(0, .33, .26); beam.rotation.x = -Math.PI / 2 + .16; beam.renderOrder = 5; headG.add(beam);

  /* arms: shoulder pivot → upper → elbow pivot → forearm + glove */
  function arm(side) { // side: -1 left, +1 right (miner faces +Z)
    const sh = new THREE.Group(); sh.position.set(.27 * side, .5, 0); torso.add(sh);
    sh.add(mesh(new THREE.SphereGeometry(.085, 12, 10), MAT.vest));
    sh.add(mesh(new THREE.CylinderGeometry(.062, .055, .3, 10), MAT.shirt, 0, -.16, 0));
    const el = new THREE.Group(); el.position.y = -.31; sh.add(el);
    el.add(mesh(new THREE.SphereGeometry(.055, 10, 8), MAT.shirt));
    el.add(mesh(new THREE.CylinderGeometry(.05, .045, .27, 10), MAT.skin, 0, -.14, 0));
    el.add(mesh(new THREE.SphereGeometry(.06, 10, 8), MAT.boot, 0, -.3, .01));
    return { sh, el };
  }
  const armL = arm(-1), armR = arm(1);

  /* legs: hip pivot → thigh → knee pivot → shin + boot */
  function leg(side) {
    const hip = new THREE.Group(); hip.position.set(.12 * side, -.03, 0); pelvis.add(hip);
    hip.add(mesh(new THREE.CylinderGeometry(.085, .07, .4, 10), MAT.pants, 0, -.2, 0));
    const knee = new THREE.Group(); knee.position.y = -.4; hip.add(knee);
    knee.add(mesh(new THREE.SphereGeometry(.065, 10, 8), MAT.pants));
    knee.add(mesh(new THREE.CylinderGeometry(.06, .05, .36, 10), MAT.pants, 0, -.18, 0));
    const boot = mesh(new THREE.BoxGeometry(.11, .09, .24), MAT.boot, 0, -.38, .045); knee.add(boot);
    knee.add(mesh(new THREE.BoxGeometry(.115, .035, .25), MAT.dark, 0, -.425, .045));
    return { hip, knee };
  }
  const legL = leg(-1), legR = leg(1);

  world.traverse(o => { if (o.isMesh && o !== beam) { o.castShadow = true; } });
  disc.castShadow = false;

  /* dust motes drifting in the lamp light */
  const N = 160, pos = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) { pos[i * 3] = (Math.random() - .5) * 3.4; pos[i * 3 + 1] = Math.random() * 2.4; pos[i * 3 + 2] = (Math.random() - .5) * 3.4; }
  const dustGeo = new THREE.BufferGeometry(); dustGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({ color: 0xFFD9A0, size: .02, transparent: true, opacity: .55, depthWrite: false }));
  world.add(dust);

  /* emergency beacon — orbiting red light + additive glow, driven by danger/freefall/flame */
  const beacon = new THREE.Group(); world.add(beacon);
  const beaconLight = new THREE.PointLight(0xFF2E1F, 0, 11, 1.6); beacon.add(beaconLight);
  const glowRedTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 1, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,150,120,1)'); gr.addColorStop(.35, 'rgba(255,46,31,.6)'); gr.addColorStop(1, 'rgba(255,46,31,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
  const beaconSpr = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowRedTex, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
  beaconSpr.scale.setScalar(1.1); beacon.add(beaconSpr);

  return { world, root, tumble, pelvis, torso, headG, armL, armR, legL, legR, spot, beam, antTip, chestLed, chestLed2, dust, phase: 0,
           tunnelParts, tunnelSpeed: 0, tunnelGroup, stageGroup, beacon, beaconLight, beaconSpr, beaconOn: 0 };
};

/* ── Pose blender: damp every joint toward the state's target ── */
window.poseMiner = function (rig, state, dt, t) {
  const d = (cur, tgt, l = 7) => cur + (tgt - cur) * (1 - Math.exp(-l * dt));
  const P = rig.phase;
  let hipY = .88, rootZ = .3, lean = .06, headX = .05, headY = Math.sin(t * .45) * .12;
  let hipL = 0, kneeL = .06, hipR = 0, kneeR = .06, shL = .08, shR = .08, elL = -.25, elR = -.25, shLz = .14, shRz = -.14;
  let tumbleX = 0, tumbleZ = 0, rootY = 0;

  if (state === 'resting') {                       // sitting on the crate, catching breath
    hipY = .6; rootZ = -.14; lean = .14; headX = .22 + Math.sin(t * 1.3) * .03; headY = Math.sin(t * .35) * .3;
    hipL = hipR = -1.48; kneeL = kneeR = 1.42;
    shL = shR = -.5; elL = elR = -.18;
    rig.torso.scale.setScalar(1 + Math.sin(t * 1.3) * .015);
  } else if (state === 'walking' || state === 'running') {
    const run = state === 'running';
    rig.phase += dt * (run ? 10.5 : 5.6);
    const a = run ? .9 : .55, ph = rig.phase;
    hipY = .88 + Math.abs(Math.sin(ph)) * (run ? .075 : .035); lean = run ? .32 : .12;
    headX = run ? -.12 : .02;
    hipL = Math.sin(ph) * a; hipR = Math.sin(ph + Math.PI) * a;
    kneeL = .15 + Math.max(0, -Math.sin(ph - .7)) * (run ? 1.15 : .7);
    kneeR = .15 + Math.max(0, -Math.sin(ph + Math.PI - .7)) * (run ? 1.15 : .7);
    shL = Math.sin(ph + Math.PI) * a * .8; shR = Math.sin(ph) * a * .8;
    elL = elR = run ? -.95 : -.45; headY = Math.sin(ph * .5) * .06;
    rig.torso.scale.setScalar(1);
  } else if (state === 'freefall') {               // upright, plunging down the shaft, arms windmilling
    rig.phase += dt * 7;
    tumbleX = -.38 + Math.sin(t * 1.3) * .16; tumbleZ = Math.sin(t * .9) * .28;
    rootY = 0; rootZ = .1; hipY = .86;
    hipL = -.35 + Math.sin(rig.phase) * .5; hipR = -.25 + Math.cos(rig.phase * 1.3) * .5;
    kneeL = .6 + Math.sin(rig.phase * 1.7) * .4; kneeR = .6 + Math.cos(rig.phase) * .4;
    shL = -2.7 + Math.sin(rig.phase * 1.4) * .7; shR = -2.5 + Math.cos(rig.phase * 1.8) * .7;
    shLz = -.95; shRz = .95;
    elL = -.5 + Math.sin(rig.phase * 2.2) * .45; elR = -.5 + Math.cos(rig.phase * 1.9) * .45;
    headX = .35; headY = Math.sin(t * 2.1) * .3;
    rig.torso.scale.setScalar(1);
  }
  if (state !== 'resting') rig.torso.scale.setScalar(1);

  rig.pelvis.position.y = d(rig.pelvis.position.y, hipY);
  rig.root.position.z = d(rig.root.position.z, rootZ);
  rig.root.position.y = d(rig.root.position.y, rootY);
  rig.tumble.rotation.x = d(rig.tumble.rotation.x, tumbleX, 4);
  rig.tumble.rotation.z = d(rig.tumble.rotation.z, tumbleZ, 4);
  rig.torso.rotation.x = d(rig.torso.rotation.x, lean);
  const look = window.__headLook || { x: 0, y: 0 }; // cursor-look offset from script.js
  rig.headG.rotation.x = d(rig.headG.rotation.x, headX + look.y * .34, 5);
  rig.headG.rotation.y = d(rig.headG.rotation.y, headY + look.x * .85, 4);
  rig.legL.hip.rotation.x = d(rig.legL.hip.rotation.x, hipL); rig.legL.knee.rotation.x = d(rig.legL.knee.rotation.x, kneeL);
  rig.legR.hip.rotation.x = d(rig.legR.hip.rotation.x, hipR); rig.legR.knee.rotation.x = d(rig.legR.knee.rotation.x, kneeR);
  rig.armL.sh.rotation.x = d(rig.armL.sh.rotation.x, shL); rig.armL.sh.rotation.z = d(rig.armL.sh.rotation.z, shLz);
  rig.armR.sh.rotation.x = d(rig.armR.sh.rotation.x, shR); rig.armR.sh.rotation.z = d(rig.armR.sh.rotation.z, shRz);
  rig.armL.el.rotation.x = d(rig.armL.el.rotation.x, elL); rig.armR.el.rotation.x = d(rig.armR.el.rotation.x, elR);

  rig.spot.intensity = state === 'freefall' ? 1.4 + Math.sin(t * 31) * .5 : 1.55 + Math.sin(t * 23) * .07;
  rig.beam.material.opacity = state === 'freefall' ? .07 + Math.abs(Math.sin(t * 9)) * .06 : .1;
  rig.antTip.material.emissiveIntensity = Math.sin(t * 4.2) > 0 ? 2.2 : .15;
  rig.chestLed.material.emissiveIntensity = Math.sin(t * 2.4) > 0 ? 2 : .6;

  /* treadmill: tunnel streams backward at gait speed; in freefall the whole
     tunnel rotates 90° into a vertical shaft and parts rush UP past the miner */
  const shaft = state === 'freefall';
  const speedTarget = state === 'running' ? 3.4 : state === 'walking' ? 1.35 : shaft ? 4.4 : 0;
  rig.tunnelSpeed = d(rig.tunnelSpeed, speedTarget, 3);
  if (rig.tunnelGroup) {
    rig.tunnelGroup.rotation.x = d(rig.tunnelGroup.rotation.x, shaft ? -Math.PI / 2 : 0, 2.2);
    rig.tunnelGroup.position.z = d(rig.tunnelGroup.position.z, shaft ? -1.2 : 0, 2.2); // rotated floor becomes the back wall, parts stream in front of it
  }
  if (rig.stageGroup) rig.stageGroup.position.y = d(rig.stageGroup.position.y, shaft ? -3.6 : 0, 2.5);
  if (rig.tunnelParts) for (const o of rig.tunnelParts) {
    if (shaft) { o.position.z += rig.tunnelSpeed * dt; if (o.position.z > 14) o.position.z -= 28; }
    else { o.position.z -= rig.tunnelSpeed * dt; if (o.position.z < -14) o.position.z += 28; }
  }
  if (rig.fog) {
    const danger = Math.min(1, ((window.__dangerLevel || 0) + (state === 'freefall' ? 35 : 0)) / 100);
    rig.fog.color.copy(new THREE.Color(0x171310)).lerp(new THREE.Color(0x4A1206), danger * .85);
    rig.fog.density = .045 + danger * .05;
  }

  /* emergency beacon: orbiting red light + glow once danger is high, flame trips, or he is falling */
  if (rig.beacon) {
    const flameOn = !!(window.__lastReadings && window.__lastReadings.flameOn);
    const dngr = Math.max((window.__dangerLevel || 0) / 100, state === 'freefall' ? .95 : 0, flameOn ? .9 : 0);
    const onT = Math.max(0, Math.min(1, (dngr - .42) / .22));
    rig.beaconOn = d(rig.beaconOn || 0, onT, 3.2);
    const ba = t * (3.4 + dngr * 3.2);
    rig.beacon.position.set(Math.cos(ba) * 2.05, 2.15 + Math.sin(ba * 2) * .14, Math.sin(ba) * 1.45 - .1);
    const pulse = .72 + Math.sin(t * 17) * .28;
    rig.beaconLight.intensity = rig.beaconOn * 3.1 * pulse;
    rig.beaconSpr.material.opacity = rig.beaconOn * .62 * pulse;
    rig.beaconSpr.scale.setScalar(.55 + rig.beaconOn * (.85 + Math.sin(t * 17) * .16));
  }

  const p = rig.dust.geometry.attributes.position;
  for (let i = 0; i < p.count; i++) {
    // freefall: dust streaks upward (he is plunging down); otherwise gentle drift
    let y = p.getY(i) + dt * (shaft ? rig.tunnelSpeed * 1.35 : .06); if (y > 2.5) y = 0; p.setY(i, y);
    let z = p.getZ(i) - (shaft ? 0 : rig.tunnelSpeed * dt * .55); if (z < -1.8) z += 3.6; p.setZ(i, z);
  }
  p.needsUpdate = true;
};
