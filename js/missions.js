'use strict';
/* ============================================================
   missions.js — mission logic: ring races, landing challenge,
   balloon pop, free flight. Global `MISSIONS`.
   ============================================================ */
const MISSIONS = {};

(function () {
  let scene = null;
  const M = MISSIONS.state = {
    id: 'free', phase: 'idle',      // idle | countdown | running | done
    t: 0, countdown: 0,
    rings: [], nextRing: 0,
    balloons: [], popped: 0,
    landing: null,
    objective: '', result: null,
    apt: null
  };
  MISSIONS.onComplete = null;   // set by main: fn(result)

  const group = new THREE.Group();
  let ringGeo = null, balloonGeo = null, basketGeo = null;

  MISSIONS.init = function (sc) {
    scene = sc;
    scene.add(group);
    ringGeo = new THREE.TorusGeometry(26, 2.6, 10, 28);
    balloonGeo = new THREE.SphereGeometry(9, 12, 10);
    balloonGeo.scale(1, 1.15, 1);
    basketGeo = new THREE.BoxGeometry(3, 2.6, 3);
  };

  function clearObjects() {
    while (group.children.length) {
      const c = group.children.pop();
      group.remove(c);
    }
    M.rings = []; M.balloons = [];
    HUD.navTargets = [];
  }

  /* =============== ring courses =============== */

  function ringMaterial(active) {
    return new THREE.MeshBasicMaterial({
      color: active ? 0xffd24d : 0x6b90aa,
      transparent: true, opacity: active ? 0.95 : 0.4
    });
  }

  function addRing(x, y, z, nx, nz) {
    const mesh = new THREE.Mesh(ringGeo, ringMaterial(false));
    mesh.position.set(x, y, z);
    mesh.lookAt(x + nx, y, z + nz);
    group.add(mesh);
    M.rings.push({ x, y, z, nx, nz, mesh, hit: false });
  }

  function buildRingCourse(apt, style) {
    // course flows from the departure end of the runway
    let hdg = U.rad(apt.hdg);
    let x = apt.x + apt.dirx * (apt.len / 2 + 500);
    let z = apt.z + apt.dirz * (apt.len / 2 + 500);
    let alt = apt.elev + 120;
    const N = 18;
    const rand = U.rng(style === 'canyon' ? 4041 : 2027);

    for (let i = 0; i < N; i++) {
      const dirx = Math.sin(hdg), dirz = -Math.cos(hdg);
      addRing(x, alt, z, dirx, dirz);
      // step forward, then adjust
      const step = 750 + rand() * 450;
      let turn = (rand() - 0.5) * 0.85;
      if (style === 'canyon') turn = (rand() - 0.5) * 1.15;
      hdg += turn;
      x += Math.sin(hdg) * step;
      z += -Math.cos(hdg) * step;
      const ground = TERRAIN.height(x, z);
      if (style === 'canyon') {
        alt = Math.max(ground + 100 + rand() * 120, alt - 120);
        alt = Math.max(alt, ground + 90);
      } else {
        alt = Math.max(ground + 90, apt.elev + 100 + Math.sin(i * 0.7) * 90 + rand() * 60);
      }
    }
    setActiveRing(0);
  }

  function setActiveRing(i) {
    M.nextRing = i;
    M.rings.forEach((r, k) => {
      r.mesh.material.color.setHex(k === i ? 0xffd24d : (r.hit ? 0x59d98c : 0x6b90aa));
      r.mesh.material.opacity = k === i ? 0.95 : (r.hit ? 0.25 : 0.4);
    });
    HUD.navTargets = i < M.rings.length
      ? [{ x: M.rings[i].x, y: M.rings[i].y, z: M.rings[i].z, label: 'RING ' + (i + 1) + '/' + M.rings.length, color: 'rgba(255,210,77,0.95)' }]
      : [];
  }

  /* =============== balloons =============== */

  function buildBalloons(apt) {
    const rand = U.rng(7311);
    const colors = [0xe74c3c, 0xf1c40f, 0x9b59b6, 0x2ecc71, 0x3498db, 0xff7f50];
    for (let i = 0; i < 12; i++) {
      const ang = rand() * Math.PI * 2;
      const dist = 900 + rand() * 3400;
      const x = apt.x + Math.cos(ang) * dist;
      const z = apt.z + Math.sin(ang) * dist;
      const ground = Math.max(TERRAIN.height(x, z), 0);
      const y = ground + 150 + rand() * 450;
      const grp = new THREE.Group();
      const env = new THREE.Mesh(balloonGeo, new THREE.MeshLambertMaterial({ color: U.lin(colors[i % colors.length]) }));
      const basket = new THREE.Mesh(basketGeo, new THREE.MeshLambertMaterial({ color: U.lin(0x7a5a34) }));
      basket.position.y = -13;
      grp.add(env, basket);
      grp.position.set(x, y, z);
      group.add(grp);
      M.balloons.push({ grp, x, y, z, phase: rand() * 10, popped: false });
    }
    syncBalloonTargets();
  }

  function syncBalloonTargets() {
    HUD.navTargets = M.balloons.filter(b => !b.popped).map(b => ({
      x: b.grp.position.x, y: b.grp.position.y, z: b.grp.position.z,
      label: '', color: 'rgba(255,120,120,0.9)'
    }));
  }

  /* =============== start / stop =============== */

  MISSIONS.start = function (id, apt) {
    clearObjects();
    M.id = id; M.apt = apt;
    M.t = 0; M.result = null;
    M.nextRing = 0; M.popped = 0;
    M.landing = null;
    M.phase = 'running';

    if (id === 'rings') {
      buildRingCourse(apt, 'valley');
      M.phase = 'countdown'; M.countdown = 3.5;
      M.objective = 'Fly through all 18 rings — fastest time wins';
    } else if (id === 'canyon') {
      buildRingCourse(apt, 'canyon');
      M.phase = 'countdown'; M.countdown = 3.5;
      M.objective = 'Mountain course — 18 rings through the peaks';
    } else if (id === 'balloon') {
      buildBalloons(apt);
      M.phase = 'countdown'; M.countdown = 3.5;
      M.objective = 'Pop all 12 balloons — 4:00 on the clock';
    } else if (id === 'landing') {
      M.objective = 'Land on runway ' + U.pad2(Math.round(apt.hdg / 10)) + ' — smooth, slow, on the centreline';
      HUD.navTargets = [{
        x: apt.x - apt.dirx * (apt.len / 2 - 200), y: apt.elev + 10, z: apt.z - apt.dirz * (apt.len / 2 - 200),
        label: 'THRESHOLD', color: 'rgba(125,255,138,0.9)'
      }];
    } else {
      M.objective = '';
      // free flight: mark all airports
      HUD.navTargets = CFG.AIRPORTS.filter(a => a !== apt).map(a => ({
        x: a.x, y: a.elev + 30, z: a.z, label: a.name, color: 'rgba(159,232,255,0.75)'
      }));
    }
  };

  MISSIONS.stop = function () {
    clearObjects();
    M.phase = 'idle';
  };

  /* =============== scoring =============== */

  function bestKey() { return 'best_' + M.id + '_' + (M.apt ? M.apt.id : 'x'); }
  MISSIONS.bestFor = (id, aptId) => U.store.get('best_' + id + '_' + aptId, null);

  function finish(stars, headline, detail, score) {
    M.phase = 'done';
    const prevBest = U.store.get(bestKey(), null);
    let newBest = false;
    if (score !== undefined) {
      if (prevBest === null || score < prevBest) { U.store.set(bestKey(), score); newBest = true; }
    }
    M.result = { stars, headline, detail, score, newBest, missionId: M.id };
    if (MISSIONS.onComplete) MISSIONS.onComplete(M.result);
  }

  /* =============== update =============== */

  const PAR = { rings: 150, canyon: 170 };

  MISSIONS.update = function (dt) {
    const S = PHYS.state;
    if (M.phase === 'countdown') {
      const before = Math.ceil(M.countdown);
      M.countdown -= dt;
      const after = Math.ceil(M.countdown);
      if (before !== after && after > 0) AUDIO.countdown();
      if (M.countdown <= 0) { M.phase = 'running'; AUDIO.countGo(); MAIN.flash('GO!'); }
      return;
    }
    if (M.phase !== 'running') return;
    M.t += dt;

    if (M.id === 'rings' || M.id === 'canyon') {
      updateRings(S);
    } else if (M.id === 'balloon') {
      updateBalloons(S, dt);
    } else if (M.id === 'landing') {
      updateLanding(S, dt);
    }
  };

  function updateRings(S) {
    if (M.nextRing >= M.rings.length) return;
    const r = M.rings[M.nextRing];
    const dx = S.pos.x - r.x, dy = S.pos.y - r.y, dz = S.pos.z - r.z;
    const d2 = dx * dx + dy * dy + dz * dz;
    if (d2 < 30 * 30) {
      r.hit = true;
      AUDIO.ring();
      MAIN.flash(M.nextRing + 1 >= M.rings.length ? 'COURSE COMPLETE!' : 'RING ' + (M.nextRing + 1));
      setActiveRing(M.nextRing + 1);
      if (M.nextRing >= M.rings.length) {
        const par = PAR[M.id] || 150;
        const stars = M.t < par * 0.8 ? 3 : (M.t < par ? 2 : 1);
        AUDIO.win();
        finish(stars, U.fmtTime(M.t),
          'Par ' + U.fmtTime(par) + (M.t < par * 0.8 ? ' — blistering pace!' : M.t < par ? ' — under par!' : ' — bring it home faster for more stars'),
          Math.round(M.t * 10) / 10);
      }
    }
    // pulse the active ring
    if (M.nextRing < M.rings.length) {
      const mesh = M.rings[M.nextRing].mesh;
      const s = 1 + Math.sin(performance.now() / 180) * 0.06;
      mesh.scale.setScalar(s);
    }
  }

  let balloonSyncT = 0;

  function updateBalloons(S, dt) {
    const LIMIT = 240;
    const t = performance.now() / 1000;
    balloonSyncT += dt;
    if (balloonSyncT > 1.5) { balloonSyncT = 0; syncBalloonTargets(); }  // markers track wind drift
    for (const b of M.balloons) {
      if (b.popped) continue;
      b.grp.position.y = b.y + Math.sin(t * 0.4 + b.phase) * 6;
      b.grp.position.x += SKY.wind.x * 0.3 * dt;
      b.grp.position.z += SKY.wind.z * 0.3 * dt;
      const dx = S.pos.x - b.grp.position.x, dy = S.pos.y - b.grp.position.y, dz = S.pos.z - b.grp.position.z;
      if (dx * dx + dy * dy + dz * dz < 26 * 26) {
        b.popped = true;
        b.grp.visible = false;
        M.popped++;
        AUDIO.balloonPop();
        MAIN.flash(M.popped + ' / ' + M.balloons.length);
        for (let k = 0; k < 10; k++) {
          PLANES.fx.emitSmoke(b.grp.position, { x: (Math.random() - .5) * 8, y: Math.random() * 6, z: (Math.random() - .5) * 8 }, 3, 1.2);
        }
        syncBalloonTargets();
        if (M.popped >= M.balloons.length) {
          const stars = M.t < LIMIT * 0.55 ? 3 : (M.t < LIMIT * 0.8 ? 2 : 1);
          AUDIO.win();
          finish(stars, 'All ' + M.balloons.length + ' popped in ' + U.fmtTime(M.t), 'Sharp shooting!', Math.round(M.t * 10) / 10);
          return;
        }
      }
    }
    if (M.t > LIMIT) {
      AUDIO.fail();
      finish(0, 'Time up — ' + M.popped + ' / ' + M.balloons.length + ' balloons',
        'Chase the red markers and cut inside the drift.', undefined);
    }
  }

  function updateLanding(S, dt) {
    if (!M.landing && S.lastTouchdown && S.lastTouchdown.rw && S.lastTouchdown.rw.apt === M.apt) {
      M.landing = S.lastTouchdown;
    }
    if (M.landing && S.onGround && PHYS.horizontalSpeed() < 2.5) {
      const td = M.landing;
      const fpm = td.vs * U.MS2FPM;
      const offCl = Math.abs(td.across);
      // touchdown zone: 100–500 m past the threshold
      const fromThresh = td.along + M.apt.len / 2;
      let pts = 0;
      pts += fpm < 120 ? 40 : fpm < 250 ? 32 : fpm < 400 ? 22 : fpm < 600 ? 10 : 0;
      pts += offCl < 2.5 ? 30 : offCl < 6 ? 22 : offCl < 12 ? 10 : 0;
      pts += (fromThresh > 60 && fromThresh < 550) ? 30 : (fromThresh < 900 ? 15 : 5);
      const stars = pts >= 88 ? 3 : pts >= 65 ? 2 : pts >= 40 ? 1 : 0;
      (stars > 0 ? AUDIO.win : AUDIO.fail)();
      finish(stars, stars === 3 ? 'Greased it!' : stars >= 1 ? 'Down and stopped' : 'That was… an arrival',
        'Touchdown ' + Math.round(fpm) + ' fpm  •  ' + offCl.toFixed(1) + ' m off centreline\n' +
        Math.round(fromThresh) + ' m past the threshold  •  score ' + pts + '/100',
        1000 - pts);
    }
    // flying away from the airport fails politely
    if (!M.landing) {
      const d = Math.hypot(S.pos.x - M.apt.x, S.pos.z - M.apt.z);
      if (d > 9000) {
        AUDIO.fail();
        finish(0, 'Missed approach', 'You wandered off — line up with the runway markers and try again.');
      }
    }
  }

  /* topbar text for main */
  MISSIONS.statusText = function () {
    if (M.phase === 'countdown') return '<b>' + Math.ceil(M.countdown) + '</b>';
    if (M.id === 'rings' || M.id === 'canyon')
      return 'Ring <b>' + Math.min(M.nextRing + 1, M.rings.length) + '/' + M.rings.length + '</b> • <b>' + U.fmtTime(M.t) + '</b>';
    if (M.id === 'balloon')
      return '🎈 <b>' + M.popped + '/' + (M.balloons.length || 12) + '</b> • <b>' + U.fmtTime(Math.max(0, 240 - M.t)) + '</b> left';
    if (M.id === 'landing') return M.landing ? 'Rolled out — brake to a stop' : 'On approach';
    return '';
  };
})();
