'use strict';
/* ============================================================
   main.js — renderer, menus, cameras, game loop. Global `MAIN`.
   ============================================================ */
const MAIN = {};

(function () {
  let renderer = null, scene = null, camera = null;
  let plane = null;            // {group, anim}
  let planeDef = null;
  let mode = 'menu';           // menu | flying | paused | crashed | result
  let camMode = 0;             // 0 chase, 1 cockpit, 2 orbit, 3 flyby, 4 tower
  const CAM_NAMES = ['CHASE', 'COCKPIT', 'ORBIT', 'FLYBY', 'TOWER'];
  let orbitYaw = 0.6, orbitPitch = 0.25, orbitDist = 28;
  let chaseDist = 1;
  const flybyPos = new THREE.Vector3();
  let flybyValid = false;
  let selPlane = 0, selMission = 0;
  let crashTimer = 0;
  let fps = 60, fpsAcc = 0, fpsN = 0;

  const camPos = new THREE.Vector3(0, 200, 200);
  const camTgt = new THREE.Vector3();
  const _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3();
  const _q1 = new THREE.Quaternion();

  MAIN.camera = null;

  /* ================= boot ================= */

  function boot() {
    const canvas = document.getElementById('gl');
    try {
      renderer = new THREE.WebGLRenderer({ canvas, antialias: true, logarithmicDepthBuffer: true });
    } catch (e) {
      document.getElementById('loading').innerHTML =
        '<div style="color:#ff8080;max-width:400px;text-align:center">WebGL isn\'t available in this browser — the simulator needs it to render the world.</div>';
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.outputEncoding = THREE.sRGBEncoding;

    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.3, CFG.WORLD.viewFar * 1.6);
    MAIN.camera = camera;

    TERRAIN.init(scene);
    SKY.init(scene);
    PLANES.fx.init(scene);
    MISSIONS.init(scene);
    HUD.init();
    HUD.buildMap();

    window.addEventListener('resize', () => {
      renderer.setSize(window.innerWidth, window.innerHeight);
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
    });

    buildMenus();
    wireInputActions();
    INPUT.initTouch();
    MISSIONS.onComplete = onMissionComplete;

    // prebuild terrain around the default airport, then show menu
    TERRAIN.buildAll(CFG.AIRPORTS[0].x, CFG.AIRPORTS[0].z);
    document.getElementById('loading').classList.add('hidden');

    // menu backdrop: slow orbit over the first airport
    camPos.set(CFG.AIRPORTS[0].x + 600, CFG.AIRPORTS[0].elev + 260, CFG.AIRPORTS[0].z + 600);

    requestAnimationFrame(loop);
  }

  /* ================= menu UI ================= */

  function el(id) { return document.getElementById(id); }

  function buildMenus() {
    // aircraft cards
    const pc = el('planeCards');
    CFG.AIRCRAFT.forEach((d, i) => {
      const card = document.createElement('div');
      card.className = 'plane-card' + (i === selPlane ? ' sel' : '');
      card.innerHTML =
        '<div class="icon">' + d.icon + '</div><h3>' + d.name + '</h3>' +
        '<div class="tag">' + d.tag + '</div>' +
        stat('SPEED', d.stats.speed) + stat('AGILITY', d.stats.agility) + stat('POWER', d.stats.power) +
        '<div style="font-size:10.5px;color:#7fa0b8;margin-top:8px;line-height:1.45">' + d.desc + '</div>';
      card.onclick = () => { selPlane = i; refreshCards(); AUDIO.click(); };
      pc.appendChild(card);
    });
    function stat(name, v) {
      return '<div class="stat"><span style="width:44px;text-align:left">' + name + '</span>' +
        '<span class="bar"><i style="width:' + Math.round(v * 100) + '%"></i></span></div>';
    }

    // mission cards
    const mc = el('missionCards');
    CFG.MISSIONS.forEach((m, i) => {
      const card = document.createElement('div');
      card.className = 'mission-card' + (i === selMission ? ' sel' : '');
      card.innerHTML = '<div class="icon">' + m.icon + '</div><h4>' + m.name + '</h4>' +
        '<div>' + m.desc + '</div><div class="best" data-mid="' + m.id + '"></div>';
      card.onclick = () => { selMission = i; refreshCards(); AUDIO.click(); };
      mc.appendChild(card);
    });

    // airports
    const sa = el('selAirport');
    CFG.AIRPORTS.forEach((a, i) => {
      const o = document.createElement('option');
      o.value = i; o.textContent = a.name;
      sa.appendChild(o);
    });

    el('segHandling').addEventListener('click', e => {
      if (e.target.tagName !== 'BUTTON') return;
      el('segHandling').querySelectorAll('button').forEach(b => b.classList.remove('on'));
      e.target.classList.add('on');
      PHYS.simMode = e.target.dataset.v === 'sim';
      AUDIO.click();
    });
    el('rngWind').addEventListener('input', () => {
      el('windLabel').textContent = el('rngWind').value + ' m/s';
    });
    el('chkSound').addEventListener('change', () => AUDIO.setEnabled(el('chkSound').checked));

    el('btnFly').onclick = () => { AUDIO.init(); AUDIO.resume(); AUDIO.click(); startFlight(); };
    el('btnHelpMenu').onclick = () => { AUDIO.click(); showHelp(true); };
    el('btnCloseHelp').onclick = () => { AUDIO.click(); showHelp(false); };
    el('btnResume').onclick = () => { AUDIO.click(); setPaused(false); };
    el('btnRestart').onclick = () => { AUDIO.click(); startFlight(); };
    el('btnHelpPause').onclick = () => { AUDIO.click(); showHelp(true); };
    el('btnQuit').onclick = () => { AUDIO.click(); toMenu(); };
    el('btnAgain').onclick = () => { AUDIO.click(); startFlight(); };
    el('btnToMenu').onclick = () => { AUDIO.click(); toMenu(); };

    refreshCards();
  }

  function refreshCards() {
    document.querySelectorAll('#planeCards .plane-card').forEach((c, i) =>
      c.classList.toggle('sel', i === selPlane));
    document.querySelectorAll('#missionCards .mission-card').forEach((c, i) =>
      c.classList.toggle('sel', i === selMission));
    // best times
    const aptId = CFG.AIRPORTS[+el('selAirport').value || 0].id;
    document.querySelectorAll('#missionCards .best').forEach(b => {
      const mid = b.dataset.mid;
      const best = MISSIONS.bestFor(mid, mid === 'canyon' ? 'HRG' : aptId);
      if (best === null || best === undefined) { b.textContent = ''; return; }
      if (mid === 'landing') b.textContent = '★ best score ' + (1000 - best) + '/100';
      else b.textContent = '★ best ' + U.fmtTime(best);
    });
  }

  function showHelp(on) { el('helpPanel').classList.toggle('hidden', !on); }

  /* ================= flight lifecycle ================= */

  function buildPlane() {
    if (plane) {
      scene.remove(plane.group);
      plane.group.traverse(o => { if (o.geometry) o.geometry.dispose(); });
    }
    planeDef = CFG.AIRCRAFT[selPlane];
    plane = PLANES.build(planeDef);
    planeDef.anim = plane.anim;      // physics needs gearHeight
    scene.add(plane.group);
  }

  function startFlight() {
    const missionId = CFG.MISSIONS[selMission].id;
    let apt = CFG.AIRPORTS[+el('selAirport').value || 0];
    if (missionId === 'canyon') apt = CFG.AIRPORTS[1];   // mountain course lives at Highridge

    buildPlane();
    PHYS.reset(planeDef);

    SKY.timeOfDay = parseFloat(el('selTime').value);
    SKY.timeScale = 1;
    SKY.setWeather(el('selWeather').value, parseFloat(el('rngWind').value));

    const startMode = missionId === 'landing' ? 'final'
      : missionId === 'balloon' ? 'air'
      : el('selStart').value;
    if (startMode === 'runway') PHYS.spawnRunway(apt);
    else if (startMode === 'final') PHYS.spawnFinal(apt);
    else PHYS.spawnAir(apt, 500);

    TERRAIN.buildAll(PHYS.state.pos.x, PHYS.state.pos.z);
    MISSIONS.start(missionId, apt);

    el('menuScreen').classList.add('hidden');
    el('pauseScreen').classList.add('hidden');
    el('resultScreen').classList.add('hidden');
    el('topbar').classList.remove('hidden');
    const obj = el('objective');
    obj.textContent = MISSIONS.state.objective;
    obj.classList.toggle('hidden', !MISSIONS.state.objective);
    setTimeout(() => obj.classList.add('hidden'), 6500);

    camMode = 0; chaseDist = 1;
    flybyValid = false;
    crashTimer = 0;
    mode = 'flying';
    updateCamHint();
    if (startMode === 'runway') MAIN.flash('Throttle up [W] — rotate at ' + Math.round(planeDef.stallSpeedRef * 0.82 * U.MS2KTS) + ' kts');
  }

  function toMenu() {
    mode = 'menu';
    MISSIONS.stop();
    el('menuScreen').classList.remove('hidden');
    el('pauseScreen').classList.add('hidden');
    el('resultScreen').classList.add('hidden');
    el('topbar').classList.add('hidden');
    el('objective').classList.add('hidden');
    el('alertbox').style.opacity = 0;
    if (plane) plane.group.visible = false;
    refreshCards();
  }

  function setPaused(p) {
    if (mode !== 'flying' && mode !== 'paused') return;
    mode = p ? 'paused' : 'flying';
    el('pauseScreen').classList.toggle('hidden', !p);
  }

  function onMissionComplete(result) {
    setTimeout(() => showResult(result), 1200);
  }

  function showResult(result) {
    if (mode === 'menu') return;
    mode = 'result';
    el('resultTitle').textContent = result.headline;
    el('resultStars').textContent = result.stars > 0
      ? '★'.repeat(result.stars) + '☆'.repeat(3 - result.stars)
      : '—';
    el('resultBody').textContent = result.detail + (result.newBest ? '\n🏆 New personal best!' : '');
    el('resultScreen').classList.remove('hidden');
  }

  /* ================= crash ================= */

  function handleCrash(dt) {
    if (!PHYS.state.crashed) return;
    if (crashTimer === 0) {
      const water = TERRAIN.height(PHYS.state.pos.x, PHYS.state.pos.z) < 0.5;
      PLANES.fx.explode(PHYS.state.pos, water);
      (water ? AUDIO.splash : AUDIO.crash)();
      plane.group.visible = false;
      const ab = el('alertbox');
      ab.textContent = 'CRASHED';
      ab.style.opacity = 1;
    }
    crashTimer += dt;
    if (crashTimer > 2.2 && mode === 'flying') {
      el('alertbox').style.opacity = 0;
      showResult({
        stars: 0,
        headline: 'Crashed',
        detail: PHYS.state.crashReason + '\nPress “Fly again” or R to respawn.',
        newBest: false
      });
    }
  }

  /* ================= input actions ================= */

  function wireInputActions() {
    INPUT.on.anyKey = () => { AUDIO.init(); AUDIO.resume(); };
    INPUT.on.camera = () => {
      if (mode !== 'flying') return;
      camMode = (camMode + 1) % CAM_NAMES.length;
      flybyValid = false;
      updateCamHint();
    };
    INPUT.on.gear = () => {
      if (mode !== 'flying' || !planeDef || !planeDef.retractGear) return;
      PHYS.state.gearDown = !PHYS.state.gearDown;
      AUDIO.gearMove();
      MAIN.flash(PHYS.state.gearDown ? 'GEAR DOWN' : 'GEAR UP');
    };
    INPUT.on.flapDown = () => {
      if (mode !== 'flying' || !planeDef || !planeDef.hasFlaps) return;
      PHYS.state.flapTarget = U.clamp(PHYS.state.flapTarget + 0.34, 0, 1);
      AUDIO.flapMove();
      MAIN.flash('FLAPS ' + Math.round(PHYS.state.flapTarget * 100) + '%');
    };
    INPUT.on.flapUp = () => {
      if (mode !== 'flying' || !planeDef || !planeDef.hasFlaps) return;
      PHYS.state.flapTarget = U.clamp(PHYS.state.flapTarget - 0.34, 0, 1);
      AUDIO.flapMove();
      MAIN.flash('FLAPS ' + Math.round(PHYS.state.flapTarget * 100) + '%');
    };
    INPUT.on.pause = () => {
      if (!el('helpPanel').classList.contains('hidden')) { showHelp(false); return; }
      if (mode === 'flying') setPaused(true);
      else if (mode === 'paused') setPaused(false);
      else if (mode === 'result') { el('resultScreen').classList.add('hidden'); toMenu(); }
    };
    INPUT.on.reset = () => {
      if (mode === 'flying' || mode === 'result') startFlight();
    };
    INPUT.on.help = () => showHelp(el('helpPanel').classList.contains('hidden'));
    INPUT.on.smoke = () => {
      if (mode !== 'flying') return;
      PHYS.state.smokeOn = !PHYS.state.smokeOn;
      MAIN.flash(PHYS.state.smokeOn ? 'SMOKE ON' : 'SMOKE OFF');
    };
    INPUT.on.timeSpeed = () => {
      SKY.timeScale = SKY.timeScale === 1 ? 60 : (SKY.timeScale === 60 ? 600 : 1);
      MAIN.flash('TIME ×' + SKY.timeScale);
    };
    INPUT.on.orbitDrag = (dx, dy) => {
      if (camMode === 2 || mode === 'menu') {
        orbitYaw -= dx * 0.006;
        orbitPitch = U.clamp(orbitPitch + dy * 0.005, -0.5, 1.2);
      }
    };
    INPUT.on.zoom = dir => {
      if (camMode === 2) orbitDist = U.clamp(orbitDist * (dir > 0 ? 1.15 : 0.87), 8, 220);
      else chaseDist = U.clamp(chaseDist * (dir > 0 ? 1.12 : 0.9), 0.5, 3);
    };
  }

  function updateCamHint() {
    el('camHint').textContent = 'C — camera: ' + CAM_NAMES[camMode];
  }

  /* ================= flash messages ================= */

  let flashTimer = null;
  MAIN.flash = function (msg) {
    const f = el('msgflash');
    f.textContent = msg;
    f.style.opacity = 1;
    clearTimeout(flashTimer);
    flashTimer = setTimeout(() => { f.style.opacity = 0; }, 1400);
  };

  /* ================= plane visual animation ================= */

  function animatePlane(dt, inp) {
    const S = PHYS.state, a = plane.anim;
    plane.group.position.copy(S.pos);
    plane.group.quaternion.copy(S.quat);

    if (a.elevator) a.elevator.rotation.x = -inp.pitch * 0.45 - S.trim * 0.15;
    if (a.aileronL) a.aileronL.rotation.x = inp.roll * 0.5;
    if (a.aileronR) a.aileronR.rotation.x = -inp.roll * 0.5;
    if (a.rudder) a.rudder.rotation.y = -inp.yaw * 0.5;

    if (a.prop) {
      a.prop.rotation.z += dt * (4 + S.rpm * 110);
      a.prop.visible = S.rpm < 0.45;
      if (a.propDisc) {
        a.propDisc.visible = S.rpm >= 0.3;
        a.propDisc.material.opacity = 0.1 + S.rpm * 0.12;
      }
    }
    if (a.gearGroup && planeDef.retractGear) {
      a.gearGroup.scale.y = Math.max(0.06, S.gearPos);
      a.gearGroup.visible = S.gearPos > 0.07;
    }
    if (a.burnerL) {
      const ab = S.throttle > 0.88;
      const flick = 0.85 + Math.random() * 0.3;
      a.burnerL.visible = a.burnerR.visible = ab;
      if (ab) { a.burnerL.scale.set(flick, 1 + Math.random() * 0.3, flick); a.burnerR.scale.copy(a.burnerL.scale); }
    }

    // lights: strobe double-flash, beacon slow blink
    const t = performance.now() / 1000;
    const st = t % 1.4;
    if (a.strobe) a.strobe.visible = (st < 0.05) || (st > 0.12 && st < 0.17);
    if (a.beacon) a.beacon.visible = (t % 0.9) < 0.12;

    PLANES.fx.update(dt, plane, S);
  }

  /* ================= cameras ================= */

  function updateCamera(dt) {
    const S = PHYS.state;
    const shake = (SKY.turbulence * 0.4 + (S.stallWarn ? 0.5 : 0) + (S.overspeed ? 0.4 : 0)) *
      (camMode === 1 ? 1.3 : 1) * (mode === 'flying' && !S.crashed ? 1 : 0);

    if (mode === 'menu') {
      // gentle aerial orbit of the airport
      const t = performance.now() / 1000;
      const a = CFG.AIRPORTS[0];
      camPos.set(a.x + Math.cos(t * 0.05) * 900, a.elev + 330, a.z + Math.sin(t * 0.05) * 900);
      camera.position.copy(camPos);
      camera.lookAt(a.x, a.elev + 40, a.z);
      camera.fov = 60;
      camera.updateProjectionMatrix();
      return;
    }

    if (camMode === 0) {           // chase
      const back = (12 + planeDef.wingSpan * 0.9) * chaseDist;
      const yq = yawOnly(S.quat);            // NOTE: clobbers _v1/_v3 scratch
      _v1.set(0, back * 0.32, back).applyQuaternion(yq);
      _v2.copy(S.pos).add(_v1);
      const lag = S.crashed ? 1.5 : 5.5;
      camPos.x = U.damp(camPos.x, _v2.x, lag, dt);
      camPos.y = U.damp(camPos.y, _v2.y, lag, dt);
      camPos.z = U.damp(camPos.z, _v2.z, lag, dt);
      keepAboveGround(camPos, 2.5);
      camera.position.copy(camPos);
      camTgt.copy(S.pos).addScaledVector(S.vel, 0.06);
      camera.lookAt(camTgt);
      camera.fov = 62 + U.clamp(S.speed / 8, 0, 16);
    } else if (camMode === 1) {    // cockpit (just ahead of the canopy)
      const cc = planeDef.id === 'vulcan' ? _v1.set(0, 1.0, -5.0)
        : planeDef.id === 'falcon' ? _v1.set(0, 0.95, -1.6)
        : _v1.set(0, 1.08, -2.4);
      cc.applyQuaternion(S.quat);
      camera.position.copy(S.pos).add(_v1);
      _v2.set(0, 0.6, -60).applyQuaternion(S.quat).add(camera.position);
      camera.up.set(0, 1, 0).applyQuaternion(S.quat);
      camera.lookAt(_v2);
      camera.fov = 68;
    } else if (camMode === 2) {    // orbit
      const cp = Math.cos(orbitPitch), sp = Math.sin(orbitPitch);
      _v1.set(Math.sin(orbitYaw) * cp, sp, Math.cos(orbitYaw) * cp).multiplyScalar(orbitDist);
      camera.position.copy(S.pos).add(_v1);
      keepAboveGround(camera.position, 1.5);
      camera.lookAt(S.pos);
      camera.fov = 58;
    } else if (camMode === 3) {    // flyby
      const d = flybyValid ? flybyPos.distanceTo(S.pos) : 1e9;
      if (!flybyValid || d > 850) {
        _v1.copy(S.vel).normalize().multiplyScalar(420);
        flybyPos.copy(S.pos).add(_v1);
        flybyPos.x += (Math.random() - 0.5) * 160;
        flybyPos.y += 25 + Math.random() * 60;
        flybyPos.z += (Math.random() - 0.5) * 160;
        keepAboveGround(flybyPos, 6);
        flybyValid = true;
      }
      camera.position.copy(flybyPos);
      camera.lookAt(S.pos);
      camera.fov = U.clamp(1800 / Math.max(flybyPos.distanceTo(S.pos), 30), 20, 70);
    } else {                        // tower
      let bestApt = CFG.AIRPORTS[0], bd = 1e18;
      for (const a of CFG.AIRPORTS) {
        const dd = (a.x - S.pos.x) ** 2 + (a.z - S.pos.z) ** 2;
        if (dd < bd) { bd = dd; bestApt = a; }
      }
      _v1.set(bestApt.x + bestApt.perpx * 220, bestApt.elev + 32, bestApt.z + bestApt.perpz * 220);
      camera.position.copy(_v1);
      camera.lookAt(S.pos);
      camera.fov = U.clamp(2600 / Math.max(Math.sqrt(bd), 50), 8, 65);
    }

    camera.up.set(0, 1, 0);
    if (camMode === 1) camera.up.copy(_v3.set(0, 1, 0).applyQuaternion(S.quat));

    // shake
    if (shake > 0.02) {
      const t = performance.now() / 1000;
      camera.position.x += U.tnoise(t * 13, 3) * shake * 0.35;
      camera.position.y += U.tnoise(t * 15, 9) * shake * 0.35;
      camera.position.z += U.tnoise(t * 14, 27) * shake * 0.35;
    }
    camera.updateProjectionMatrix();
  }

  function yawOnly(q) {
    _v1.set(0, 0, -1).applyQuaternion(q);
    const yaw = Math.atan2(-_v1.x, -_v1.z);
    return _q1.setFromAxisAngle(_v3.set(0, 1, 0), yaw);
  }

  function keepAboveGround(v, min) {
    const g = TERRAIN.height(v.x, v.z);
    if (v.y < Math.max(g, 0) + min) v.y = Math.max(g, 0) + min;
  }

  /* ================= overlays (G effects, clouds) ================= */

  function updateOverlays() {
    const S = PHYS.state;
    const gf = S.gForce;
    const black = U.sstep(planeDef ? planeDef.gLimit.pos * 0.75 : 5, planeDef ? planeDef.gLimit.pos * 1.15 : 8, gf);
    const red = U.sstep(1.2, 2.8, -gf);
    el('vignette').style.opacity = mode === 'flying' ? black * 0.92 : 0;
    el('redout').style.opacity = mode === 'flying' ? red * 0.85 : 0;
    const wo = (mode === 'flying') ? SKY.cloudDensityAt(S.pos) * 0.88 : 0;
    el('whiteout').style.opacity = wo;
  }

  /* ================= top bar ================= */

  let topbarAcc = 0;

  function updateTopbar(dt) {
    topbarAcc += dt;
    if (topbarAcc < 0.25) return;
    topbarAcc = 0;
    const h = Math.floor(SKY.timeOfDay), m = Math.floor((SKY.timeOfDay - h) * 60);
    const ms = MISSIONS.statusText();
    el('topbar').innerHTML =
      '<span>' + planeDef.icon + ' <b>' + planeDef.name + '</b></span>' +
      (ms ? '<span>•</span><span>' + ms + '</span>' : '') +
      '<span>•</span><span>🕐 ' + U.pad2(h) + ':' + U.pad2(m) + '</span>' +
      '<span>•</span><span>' + Math.round(fps) + ' fps</span>' +
      (PHYS.simMode ? '<span>•</span><span style="color:#ffd24d">SIM</span>' : '');
  }

  /* ================= main loop ================= */

  let lastT = 0, physAcc = 0;
  const dbgOverride = {};        // SIM debug control override

  function loop(tms) {
    requestAnimationFrame(loop);
    const t = tms / 1000;
    let dt = Math.min(t - lastT, 0.25);
    if (lastT === 0) dt = 1 / 60;
    lastT = t;

    fpsAcc += dt; fpsN++;
    if (fpsAcc > 0.5) { fps = fpsN / fpsAcc; fpsAcc = 0; fpsN = 0; }

    const flying = mode === 'flying' || mode === 'result' || mode === 'crashed';

    if (mode === 'flying') {
      const inp = INPUT.get(dt);
      for (const k in dbgOverride) inp[k] = dbgOverride[k];

      if (!PHYS.state.crashed) {
        physAcc += dt;
        let steps = 0;
        while (physAcc >= CFG.PHYS_DT && steps < 32) {
          PHYS.step(CFG.PHYS_DT, inp);
          physAcc -= CFG.PHYS_DT;
          steps++;
        }
        // never let unsimulated time pile up (would cause slow motion)
        if (physAcc > CFG.PHYS_DT * 2) physAcc = CFG.PHYS_DT * 2;
        MISSIONS.update(dt);
      }
      animatePlane(dt, inp);
      handleCrash(dt);
      AUDIO.update(dt, PHYS.state, planeDef.jet);
      updateTopbar(dt);
    } else if (mode === 'result' || mode === 'paused') {
      // world stays alive visually; physics frozen
      if (plane && !PHYS.state.crashed) animatePlane(0, INPUT.get(dt));
      handleCrash(mode === 'result' ? dt : 0);
    }

    updateCamera(dt);
    SKY.update(mode === 'paused' ? 0 : dt, camera.position, flying ? PHYS.state.pos : null);
    if (flying || mode === 'menu') {
      TERRAIN.update(
        flying ? PHYS.state.pos.x : camera.position.x,
        flying ? PHYS.state.pos.z : camera.position.z, 2);
    }
    updateOverlays();

    renderer.render(scene, camera);
    HUD.visible = mode === 'flying' && !PHYS.state.crashed;
    HUD.draw(PHYS.state, MISSIONS.state, camMode, dt);
  }

  /* ================= debug API (used by automated tests) ================= */

  window.SIM = {
    state: PHYS.state,
    startFlight,
    toMenu,
    setPlane: i => { selPlane = i; refreshCards(); },
    setMission: i => { selMission = i; refreshCards(); },
    setCamera: i => { camMode = i; updateCamHint(); },
    override: dbgOverride,
    mode: () => mode,
    missions: MISSIONS.state,
    teleport: (x, y, z) => { PHYS.state.pos.set(x, y, z); },
    fps: () => fps
  };

  /* boot when DOM ready (scripts are at end of body, so go now) */
  boot();
})();
