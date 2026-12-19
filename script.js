
        // Three.js Setup
        const scene = new THREE.Scene();
        const camera = new THREE.PerspectiveCamera(75, window.innerWidth / 500, 0.1, 1000);
        const renderer = new THREE.WebGLRenderer({ 
            canvas: document.getElementById('threeCanvas'),
            antialias: true,
            alpha: true
        });
        
        const container = document.getElementById('viewer-container');
        renderer.setSize(container.clientWidth, container.clientHeight);
        renderer.setClearColor(0x000000, 0); // transparent — coal mesh stage shows through

        // Lighting — warm key w/ shadows + lime rim from behind
        renderer.shadowMap.enabled = true;
        renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        scene.add(new THREE.AmbientLight(0xFFE8CC, 0.38));
        const keyLight = new THREE.DirectionalLight(0xFFF1DC, 1.15);
        keyLight.position.set(4, 6, 4); keyLight.castShadow = true;
        keyLight.shadow.mapSize.set(2048, 2048);
        keyLight.shadow.camera.left = keyLight.shadow.camera.bottom = -4;
        keyLight.shadow.camera.right = keyLight.shadow.camera.top = 4;
        scene.add(keyLight);
        const rimLight = new THREE.DirectionalLight(0xC6FF00, 0.55);
        rimLight.position.set(-4, 3, -5); scene.add(rimLight);
        const pointLight = new THREE.PointLight(0xFF5E00, 0.9, 12);
        pointLight.position.set(-3, 2, 3); scene.add(pointLight);

        let currentMotionState = 'resting';
        let animationTime = 0;
        const accTiltTarget = { x: 0, z: 0 };

        // Articulated miner (miner.js) — poses from motionState, no GLB cube.
        // Untitled1.glb needs KHR_draco decoding + EXT_texture_webp and is one
        // rigid mesh; it cannot sit/walk. Rig overrides it entirely.
        const rig = window.buildMiner(THREE);
        scene.add(rig.world);
        scene.fog = new THREE.FogExp2(0x171310, 0.045); // tunnel depth fade (renderer is alpha)
        rig.fog = scene.fog;

        // Orbit camera: auto-rotate, drag to orbit, wheel to zoom
        let yaw = 0.65, pitch = 0.26, radius = 4.6, dragging = false, px = 0, py = 0, zoomF = 1;
        const placeCamera = () => {
            const r = radius * zoomF;
            camera.position.set(
                Math.sin(yaw) * Math.cos(pitch) * r,
                1.05 + Math.sin(pitch) * r,
                Math.cos(yaw) * Math.cos(pitch) * r);
            camera.lookAt(0, 1.0, 0);
        };
        container.addEventListener('pointerdown', e => { dragging = true; px = e.clientX; py = e.clientY; container.setPointerCapture(e.pointerId); });
        container.addEventListener('pointermove', e => { if (!dragging) return;
            yaw -= (e.clientX - px) * .006; pitch = Math.max(.04, Math.min(1.15, pitch + (e.clientY - py) * .004));
            if (currentMotionState === 'freefall') yaw = Math.max(-1.35, Math.min(1.35, yaw)); // stay in front of the shaft wall
            px = e.clientX; py = e.clientY; });
        ['pointerup', 'pointercancel'].forEach(ev => container.addEventListener(ev, () => dragging = false));
        // Cursor-look: the miner's head + helmet lamp follow the pointer over the stage
        let lookTX = 0, lookTY = 0, lookX = 0, lookY = 0;
        container.addEventListener('pointermove', e => {
            const r = container.getBoundingClientRect();
            lookTX = Math.max(-1, Math.min(1, ((e.clientX - r.left) / r.width - .5) * 2));
            lookTY = Math.max(-1, Math.min(1, ((e.clientY - r.top) / r.height - .5) * 2));
        });
        container.addEventListener('pointerleave', () => { lookTX = 0; lookTY = 0; });
        container.addEventListener('wheel', e => { e.preventDefault();
            radius = Math.max(2.6, Math.min(7, radius + e.deltaY * .004)); }, { passive: false });
        placeCamera();

        // ── One chart at a time ──────────────────────────────
        // All five gas series are banked every poll; the single
        // canvas renders whichever sensor the tab strip selects.
        const SERIES = {
            ch4:    { label: 'Methane',         formula: 'CH₄', color: '#FF5E00', unit: 'ppm', hi: 1000 },
            co:     { label: 'Carbon Monoxide', formula: 'CO',  color: '#FF2E1F', unit: 'ppm', hi: 500 },
            nh3:    { label: 'Ammonia',         formula: 'NH₃', color: '#C6FF00', unit: 'ppm', hi: 25 },
            smoke:  { label: 'Smoke / LPG',     formula: 'LPG', color: '#FFC400', unit: 'ppm', hi: 800 },
            oxygen: { label: 'Oxygen',          formula: 'O₂',  color: '#2DD4BF', unit: '%',   lo: 19.5 }
        };
        const bank = {};
        Object.keys(SERIES).forEach(k => bank[k] = { labels: [], data: [] });
        window.__seriesBank = bank; // consumed by the incident-report export (fx.js)
        const maxDataPoints = 60;
        let activeSensor = 'ch4', viewWindow = 40;
        window.getActiveSensor = () => activeSensor;

        const chartCtx = document.getElementById('mainChart').getContext('2d');
        function chartGradient(color) {
            const g = chartCtx.createLinearGradient(0, 0, 0, 380);
            g.addColorStop(0, color + 'B3'); g.addColorStop(.55, color + '40'); g.addColorStop(1, color + '00');
            return g;
        }
        const mainChart = new Chart(chartCtx, {
            type: 'line',
            data: { labels: [], datasets: [
                { label: '', data: [], borderColor: SERIES.ch4.color,
                  backgroundColor: chartGradient(SERIES.ch4.color), tension: .45, fill: true,
                  borderWidth: 3, pointRadius: 2.5, pointHoverRadius: 6, pointBackgroundColor: '#FAF6ED' },
                { label: 'Watch level', data: [], borderColor: 'rgba(250,246,237,.75)', borderDash: [7, 6],
                  borderWidth: 2, pointRadius: 0, pointHoverRadius: 0, fill: false, tension: 0 }] },
            options: {
                responsive: true, maintainAspectRatio: false,
                animation: { duration: 750, easing: 'easeOutQuart' },
                interaction: { mode: 'index', intersect: false },
                plugins: {
                    legend: { display: false },
                    tooltip: { backgroundColor: '#171310', borderColor: 'rgba(250,246,237,.25)', borderWidth: 1,
                        titleFont: { family: 'JetBrains Mono', size: 11 }, bodyFont: { family: 'JetBrains Mono', size: 12 },
                        padding: 12, displayColors: false, filter: item => item.datasetIndex === 0,
                        callbacks: { label: c => ' ' + c.parsed.y.toFixed(1) + ' ' + SERIES[activeSensor].unit } }
                },
                scales: {
                    y: { beginAtZero: true, grid: { color: 'rgba(250,246,237,.08)' },
                         ticks: { color: 'rgba(250,246,237,.55)', font: { family: 'JetBrains Mono', size: 10 } } },
                    x: { grid: { color: 'rgba(250,246,237,.04)' },
                         ticks: { color: 'rgba(250,246,237,.45)', font: { family: 'JetBrains Mono', size: 10 }, maxTicksLimit: 8 } }
                }
            }
        });

        const $ = id => document.getElementById(id);
        const fmt = (s, v) => v == null ? '--' : (s.unit === '%' ? v.toFixed(1) : Math.round(v));
        const watchLevel = s => s.lo != null ? s.lo : s.hi * .6; // matches ELEVATED pill logic

        function renderActive(animate) {
            const s = SERIES[activeSensor], b = bank[activeSensor];
            mainChart.data.labels = b.labels.slice(-viewWindow);
            const ds = mainChart.data.datasets[0];
            ds.data = b.data.slice(-viewWindow);
            ds.label = s.label; ds.borderColor = s.color; ds.backgroundColor = chartGradient(s.color);
            const th = mainChart.data.datasets[1];
            th.data = mainChart.data.labels.map(() => watchLevel(s));
            th.borderColor = s.color;
            mainChart.update(animate ? undefined : 'none');
        }
        function updateChartStats() {
            const s = SERIES[activeSensor], d = bank[activeSensor].data.slice(-viewWindow);
            if (!d.length) return;
            const last = d[d.length - 1], prev = d[d.length - 2];
            $('chartActiveValue').textContent = fmt(s, last);
            $('chartActiveUnit').textContent = s.unit;
            $('chartPeak').textContent = fmt(s, Math.max(...d)) + ' ' + s.unit;
            $('chartMin').textContent = fmt(s, Math.min(...d)) + ' ' + s.unit;
            $('chartAvg').textContent = fmt(s, d.reduce((a, x) => a + x, 0) / d.length) + ' ' + s.unit;
            $('chartSamples').textContent = d.length;
            const trend = $('chartTrend');
            trend.textContent = prev == null || last === prev ? '→ steady' : last > prev ? '▲ rising' : '▼ falling';
            trend.style.color = last > prev ? '#FF7A1A' : last < prev ? '#C6FF00' : 'rgba(250,246,237,.6)';
            $('chartThresholdLabel').textContent = `Watch level · ${fmt(s, watchLevel(s))} ${s.unit}`;
            const pill = $('chartStatus');
            const elevated = s.lo != null ? last < s.lo : last >= s.hi * .6;
            pill.textContent = elevated ? '⚠ ELEVATED' : 'STABLE';
            pill.className = 'chart-status ' + (elevated ? 'elevated' : 'safe');
        }
        window.setActiveSensor = key => {
            if (!SERIES[key]) return;
            activeSensor = key;
            const s = SERIES[key];
            $('chartStage').style.setProperty('--chart-color', s.color);
            $('chartSensorName').innerHTML = `${s.label} <span>${s.formula}</span>`;
            $('chartThresholdLabel').textContent = `Watch level · ${fmt(s, watchLevel(s))} ${s.unit}`;
            renderActive(true); updateChartStats();
        };
        window.setChartWindow = n => { viewWindow = n; renderActive(true); updateChartStats(); };

        function pushSeries(key, value) {
            if (isNaN(value)) return;
            const b = bank[key], time = new Date().toLocaleTimeString();
            if (b.data.length >= maxDataPoints) { b.data.shift(); b.labels.shift(); }
            b.data.push(value); b.labels.push(time);
            const tab = $('tabVal-' + key);
            if (tab) tab.textContent = fmt(SERIES[key], value);
            if (key === activeSensor) { renderActive(false); updateChartStats(); }
        }

        // Danger Level Calculation
        function calculateDangerLevel(ch4, co, smoke) {
            // Normalize values (adjust thresholds based on your sensors)
            const ch4Danger = Math.min((ch4 / 1000) * 100, 100);
            const coDanger = Math.min((co / 500) * 100, 100);
            const smokeDanger = Math.min((smoke / 800) * 100, 100);
            
            // Weighted average (CO is most dangerous)
            const dangerLevel = (ch4Danger * 0.3 + coDanger * 0.4 + smokeDanger * 0.3);
            return Math.min(dangerLevel, 100);
        }

        function updateDangerMeter(dangerLevel, isFalling) {
            const meterFill = document.getElementById('dangerMeterFill');
            const dangerText = document.getElementById('dangerLevelText');
            const dangerOverlay = document.getElementById('dangerOverlay');
            const dangerSign = document.getElementById('dangerSign');
            
            meterFill.style.width = dangerLevel + '%';
            window.__dangerLevel = dangerLevel; // tunnel fog reacts in poseMiner
            
            let levelText = 'SAFE';
            let levelClass = 'danger-level-safe';
            let showDanger = false;
            
            if (isFalling || dangerLevel >= 75) {
                levelText = 'CRITICAL';
                levelClass = 'danger-level-critical';
                meterFill.classList.add('critical');
                showDanger = true;
            } else if (dangerLevel >= 60) {
                levelText = 'DANGER';
                levelClass = 'danger-level-danger';
                meterFill.classList.remove('critical');
                showDanger = true;
            } else if (dangerLevel >= 40) {
                levelText = 'WARNING';
                levelClass = 'danger-level-warning';
                meterFill.classList.remove('critical');
            } else if (dangerLevel >= 20) {
                levelText = 'CAUTION';
                levelClass = 'danger-level-caution';
                meterFill.classList.remove('critical');
            } else {
                levelText = 'SAFE';
                levelClass = 'danger-level-safe';
                meterFill.classList.remove('critical');
            }
            
            dangerText.textContent = levelText;
            dangerText.className = 'danger-level-text ' + levelClass;
            
            // Show/hide danger overlay
            if (showDanger) {
                dangerOverlay.classList.add('active');
                dangerSign.classList.add('active');
            } else {
                dangerOverlay.classList.remove('active');
                dangerSign.classList.remove('active');
            }
        }

        // Animation Loop — pose the rig from live motion state
        let lastT = performance.now();
        function animate(now) {
            requestAnimationFrame(animate);
            const dt = Math.min(.05, ((now || lastT) - lastT) / 1000 || .016); lastT = now || lastT;
            animationTime += dt;
            if (!dragging) {
                if (currentMotionState === 'freefall') {
                    // front-hemisphere sway only — a full 360° orbit would swing
                    // the camera behind the shaft wall and hide the miner
                    while (yaw > Math.PI) yaw -= Math.PI * 2;
                    while (yaw < -Math.PI) yaw += Math.PI * 2;
                    const targetYaw = Math.sin(animationTime * .45) * 1.1;
                    yaw += (targetYaw - yaw) * Math.min(1, dt * 2.2);
                } else yaw += dt * .28;
            }
            window.poseMiner(rig, currentMotionState, dt, animationTime);
            // cursor-look offset (camera-relative so it stays correct while the camera orbits)
            lookX += (lookTX - lookX) * Math.min(1, dt * 6); lookY += (lookTY - lookY) * Math.min(1, dt * 6);
            const aimX = lookX * Math.cos(yaw), aimZ = .9 - lookX * Math.sin(yaw);
            window.__headLook = { x: Math.max(-.85, Math.min(.85, Math.atan2(aimX, aimZ))), y: lookY };
            rig.pelvis.rotation.z += (accTiltTarget.z - rig.pelvis.rotation.z) * .06;
            rig.pelvis.rotation.x += (accTiltTarget.x - rig.pelvis.rotation.x) * .06;
            // freefall: dolly in close + impact shake; high gas danger: tighter frame + tremor
            const dangerNow = window.__dangerLevel || 0;
            const zoomTarget = currentMotionState === 'freefall' ? .72 : dangerNow >= 60 ? .9 : 1;
            zoomF += (zoomTarget - zoomF) * Math.min(1, dt * 2.4);
            placeCamera();
            const shakeAmp = currentMotionState === 'freefall' ? 1 : dangerNow >= 75 ? .45 : 0;
            if (shakeAmp) {
                camera.position.x += (Math.random() - .5) * .055 * shakeAmp;
                camera.position.y += (Math.random() - .5) * .07 * shakeAmp;
                camera.lookAt(0, 1.0, 0);
            }
            renderer.render(scene, camera);
        }
        requestAnimationFrame(animate);

        // Fetch and Update Data
        let lastMotionState = 'resting';
        window.__safeSphereDemo = window.__safeSphereDemo || false;

        // Demo telemetry: same 15-field CSV shape as latest.txt, so the
        // whole pipeline (charts, danger meter, twin) runs hardware-free.
        let demoT = 0;
        function demoTelemetry() {
            demoT += 0.9;
            const w = (a, f, p) => Math.sin(demoT * f + p);
            const ctl = window.__demoControl || {}; // present-mode overrides (null = auto)
            const cycle = Math.floor(demoT / 40) % 4; // resting → walking → caution → running…
            const motion = window.__demoMotion || ['resting', 'walking', 'walking', 'running'][cycle];
            const gust = cycle === 2 ? 1.9 : 1;       // third phase: gases creep up
            const ch4 = ctl.ch4 != null ? ctl.ch4 : 210 + w(90, .5, 0) * gust;
            const co = ctl.co != null ? ctl.co : 120 + w(70, .4, 2) * gust;
            const nh3 = ctl.nh3 != null ? ctl.nh3 : 40 + w(25, .3, 4);
            const smoke = ctl.smoke != null ? ctl.smoke : 180 + w(120, .45, 1) * gust;
            const oxygen = ctl.oxygen != null ? ctl.oxygen : 20.6 + w(.5, .25, 3);
            const flame = window.__demoFlame ? 300 : 900;
            const worn = window.__demoWorn === false ? 'false' : 'true';
            const f = (n, d = 1) => n.toFixed(d);
            return [f(ch4, 0), f(co, 0), f(nh3, 0), f(smoke, 0), f(27 + w(2.4, .2, 0)), f(58 + w(6, .15, 1)),
                flame, worn, motion, f(w(600, 1.1, 0), 0), f(w(600, .9, 2), 0), f(9800 + w(300, 1.3, 1), 0),
                f(1012.4 + w(1.8, .1, 0)), f(310 + w(8, .12, 2)), f(oxygen, 1)].join(',');
        }

        async function fetchData() {
            try {
                let text;
                if (window.__safeSphereDemo) { text = demoTelemetry(); }
                else {
                    const response = await fetch('latest.txt?' + new Date().getTime());
                    // no hardware gateway on this host (404/HTML) → treat as "feed unavailable"
                    if (!response.ok) throw new Error('No hardware feed (HTTP ' + response.status + ')');
                    text = await response.text();
                    if (!/^[\d.\s,+-]+$/.test(text.trim())) throw new Error('Hardware feed returned non-telemetry payload');
                }
                const data = text.trim().split(',');
                
                if (data.length >= 14) {
                    const [ch4, co, nh3, smoke, temp, hum, flame, worn, motion_state, accX, accY, accZ, pressure, height, oxygen] = data;
                    
                    // Parse gas values
                    const ch4Val = parseFloat(ch4);
                    const coVal = parseFloat(co);
                    const smokeVal = parseFloat(smoke);
                    
                    // Update charts
                    pushSeries('ch4', ch4Val);
                    pushSeries('co', coVal);
                    pushSeries('nh3', parseFloat(nh3));
                    pushSeries('smoke', smokeVal);
                    pushSeries('oxygen', parseFloat(oxygen || 0));
                    
                    // Update gas readings
                    document.getElementById('ch4Reading').textContent = ch4Val.toFixed(0);
                    document.getElementById('coReading').textContent = coVal.toFixed(0);
                    document.getElementById('smokeReading').textContent = smokeVal.toFixed(0);
                    
                    // Update environmental display
                    document.getElementById('tempValue').textContent = parseFloat(temp).toFixed(1) + '°C';
                    document.getElementById('humValue').textContent = parseFloat(hum).toFixed(1) + '%';
                    
                    // Update pressure and height
                    document.getElementById('pressureValue').textContent = parseFloat(pressure || 0).toFixed(1) + ' hPa';
                    document.getElementById('heightValue').textContent = parseFloat(height || 0).toFixed(1) + ' m';
                    
                    // Update flame sensor
                    const flameValue = parseInt(flame);
                    document.getElementById('flameValue').textContent = flameValue;
                    const fireAlarm = document.getElementById('fireAlarm');
                    
                    if (flameValue < 500) {
                        fireAlarm.classList.add('active');
                        document.getElementById('flameIcon').style.display = 'block';
                        document.getElementById('dangerText').style.display = 'block';
                    } else {
                        fireAlarm.classList.remove('active');
                        document.getElementById('flameIcon').style.display = 'none';
                        document.getElementById('dangerText').style.display = 'none';
                    }
                    
                    // Update helmet status
                    const isWorn = worn.trim().toLowerCase() === 'true' || worn.trim() === '1';
                    const statusBadge = document.getElementById('helmetStatus');
                    
                    if (isWorn) {
                        statusBadge.textContent = '✓ Helmet Weared';
                        statusBadge.className = 'status-badge status-worn';
                    } else {
                        statusBadge.textContent = '✗ Helmet Removed';
                        statusBadge.className = 'status-badge status-removed';
                    }
                    
                    // Update motion state and load appropriate model
                    const motionState = motion_state.trim().toLowerCase();
                    currentMotionState = motionState;
                    const motionIcon = document.getElementById('motionIcon');
                    const motionText = document.getElementById('motionText');
                    const freefallAlert = document.getElementById('freefallAlert');
                    
                    
                    if (motionState === 'freefall') {
                        motionIcon.textContent = '⚠️';
                        motionText.textContent = 'FREE FALL!!!';
                        motionText.style.color = '#ef4444';
                        freefallAlert.classList.add('active');
                    } else {
                        motionText.style.color = '#FAF6ED';
                        freefallAlert.classList.remove('active');
                        
                        if (motionState === 'walking') {
                            motionIcon.textContent = '🚶';
                            motionText.textContent = 'WALKING';
                        } else if (motionState === 'running') {
                            motionIcon.textContent = '🏃';
                            motionText.textContent = 'RUNNING';
                        } else {
                            motionIcon.textContent = '🧍';
                            motionText.textContent = 'RESTING';
                        }
                    }
                    
                    // Load appropriate model
                    
                    // Calculate and update danger level
                    const dangerLevel = calculateDangerLevel(ch4Val, coVal, smokeVal);
                    const isFalling = motionState === 'freefall';
                    updateDangerMeter(dangerLevel, isFalling);
                    
                    lastMotionState = motionState;
                    
                    // Accelerometer tilt feeds the rig pelvis (smoothed in animate)
                    accTiltTarget.z = parseFloat(accX || 0) / 10000 * 0.3;
                    accTiltTarget.x = parseFloat(accY || 0) / 10000 * 0.3;

                    // Publish the decoded frame for plume.js (atmosphere field), radar.js and the 3D beacon
                    const o2Val = parseFloat(oxygen), flameOn = flameValue < 500;
                    const oxy = isNaN(o2Val) ? 20.6 : o2Val; // 14-column legacy frames omit oxygen
                    window.__lastReadings = {
                        ch4: ch4Val, co: coVal, nh3: parseFloat(nh3) || 0, smoke: smokeVal,
                        temp: parseFloat(temp) || 0, hum: parseFloat(hum) || 0, flame: flameValue, flameOn,
                        oxygen: oxy, pressure: parseFloat(pressure) || 0, height: parseFloat(height) || 0,
                        danger: dangerLevel, motion: motionState, worn: isWorn
                    };
                    window.dispatchEvent(new CustomEvent('safesphere:packet', {
                        detail: { demo: !!window.__safeSphereDemo, danger: dangerLevel, motion: motionState,
                                  flame: flameOn, ch4: ch4Val, co: coVal, smoke: smokeVal, oxygen: oxy, worn: isWorn }
                    }));
                    
                    // Update connection status
                    document.getElementById('statusDot').className = 'status-dot';
                    document.getElementById('statusText').textContent = window.__safeSphereDemo ? 'Simulated feed' : 'Live · hardware';
                    window.__lastPacketAt = Date.now();
                }
            } catch (error) {
                // No gateway/latest.txt reachable → fall back to simulated feed
                // so the dashboard is never dead on arrival. Toggle in hero.
                if (!window.__safeSphereDemo) console.info('SafeSphere: live feed unavailable, switching to simulated feed —', error.message);
                window.__safeSphereDemo = true;
                document.getElementById('statusDot').className = 'status-dot';
                document.getElementById('statusText').textContent = 'Simulated feed';
            }
        }

        // Start fetching data
        fetchData();
        setInterval(fetchData, 1000);

        // Handle window resize
        window.addEventListener('resize', () => {
            const container = document.getElementById('viewer-container');
            camera.aspect = container.clientWidth / container.clientHeight;
            camera.updateProjectionMatrix();
            renderer.setSize(container.clientWidth, container.clientHeight);
        });
  
