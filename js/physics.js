'use strict';
/* ============================================================
   physics.js — 6-DOF-ish flight model: aerodynamic forces from
   angle of attack & sideslip, stability/damping moments,
   stall & spin tendencies, ground roll, crashes. Global `PHYS`.

   Body frame: +X right wing, +Y up, +Z tail (nose = -Z).
   Angular velocity (body): x = pitch (+ nose up),
   y = yaw (+ nose left), z = roll (+ left wing down... i.e.
   positive rotation about +Z rolls LEFT; aileron sign handles it).
   ============================================================ */
const PHYS = {};

(function () {
  const G = 9.81;

  const S = PHYS.state = {
    def: null,               // aircraft def from CFG
    pos: new THREE.Vector3(),
    vel: new THREE.Vector3(),
    quat: new THREE.Quaternion(),
    angVel: new THREE.Vector3(),
    throttle: 0,
    flapTarget: 0, flap: 0,      // 0..1
    gearDown: true, gearPos: 1,  // 1 = extended
    brakes: false,
    trim: 0,
    smokeOn: false,
    onGround: true,
    crashed: false, crashReason: '',
    // derived / for HUD
    speed: 0, ias: 0, alpha: 0, beta: 0, gForce: 1, vs: 0,
    heading: 0, pitch: 0, roll: 0,
    stallWarn: false, overspeed: false, overG: false,
    alphaFrac: 0, aglAlt: 0, rpm: 0,
    thrustN: 0, onRunway: null,
    // touchdown stats (for landing scoring)
    lastTouchdown: null
  };

  PHYS.simMode = false;   // realistic handling (fewer assists, real damage)

  // scratch vectors
  const _fwd = new THREE.Vector3(), _up = new THREE.Vector3(), _right = new THREE.Vector3();
  const _airVel = new THREE.Vector3(), _vB = new THREE.Vector3(), _qInv = new THREE.Quaternion();
  const _F = new THREE.Vector3(), _tmp = new THREE.Vector3(), _tmp2 = new THREE.Vector3();
  const _liftDir = new THREE.Vector3(), _dragDir = new THREE.Vector3();
  const _dq = new THREE.Quaternion(), _eul = new THREE.Euler();

  /* ---------------- spawning ---------------- */

  PHYS.reset = function (def) {
    S.def = def;
    S.vel.set(0, 0, 0);
    S.angVel.set(0, 0, 0);
    S.throttle = 0;
    S.flap = S.flapTarget = 0;
    S.gearDown = true; S.gearPos = 1;
    S.brakes = false; S.trim = 0;
    S.smokeOn = false;
    S.crashed = false; S.crashReason = '';
    S.onGround = false;
    S.gForce = 1;
    S.lastTouchdown = null;
  };

  PHYS.spawnRunway = function (apt) {
    const h = U.rad(apt.hdg);
    S.pos.set(
      apt.x - apt.dirx * (apt.len / 2 - 60),
      apt.elev + S.def.anim.gearHeight,
      apt.z - apt.dirz * (apt.len / 2 - 60));
    S.quat.setFromEuler(new THREE.Euler(0, -h, 0, 'YXZ'));
    S.vel.set(0, 0, 0);
    S.onGround = true;
    S.throttle = 0;
  };

  PHYS.spawnAir = function (apt, altAGL, speed) {
    const h = U.rad(apt.hdg);
    S.pos.set(apt.x, apt.elev + (altAGL || 600), apt.z);
    S.quat.setFromEuler(new THREE.Euler(0, -h, 0, 'YXZ'));
    _fwd.set(0, 0, -1).applyQuaternion(S.quat);
    S.vel.copy(_fwd).multiplyScalar(speed || S.def.trimSpeed * 1.15);
    S.onGround = false;
    S.throttle = 0.7;
    if (S.def.retractGear) { S.gearDown = false; S.gearPos = 0; }
  };

  PHYS.spawnFinal = function (apt) {
    const h = U.rad(apt.hdg);
    const dist = 3200, altAGL = 170;
    const sx = apt.x - apt.dirx * (apt.len / 2 + dist);
    const sz = apt.z - apt.dirz * (apt.len / 2 + dist);
    // clear any terrain between the spawn point and the runway
    let y = apt.elev + altAGL;
    for (let f = 0; f <= 1; f += 0.1) {
      const tx = U.lerp(sx, apt.x, f), tz = U.lerp(sz, apt.z, f);
      y = Math.max(y, TERRAIN.height(tx, tz) + 130 * (1 - f * 0.7));
    }
    S.pos.set(sx, y, sz);
    S.quat.setFromEuler(new THREE.Euler(U.rad(-3), -h, 0, 'YXZ'));
    _fwd.set(0, 0, -1).applyQuaternion(S.quat);
    const spd = S.def.stallSpeedRef * 1.35;
    S.vel.copy(_fwd).multiplyScalar(spd);
    S.onGround = false;
    S.throttle = 0.35;
    S.gearDown = true; S.gearPos = 1;
    if (S.def.hasFlaps) { S.flapTarget = S.flap = 1; }
  };

  /* ---------------- aero model ---------------- */

  function airDensity(y) { return 1.225 * Math.exp(-Math.max(y, 0) / 8500); }

  // lift coefficient with post-stall falloff; returns {cl, stallFrac}
  function liftCoef(def, alpha, flap) {
    const cl0 = def.CL0 + flap * def.flapMaxCL;
    const aStall = def.alphaStall + flap * U.rad(1.5);
    const lin = cl0 + def.CLa * alpha;
    const mag = Math.abs(alpha);
    const sFrac = U.sstep(aStall * 0.98, aStall + U.rad(7), mag);
    // flat-plate-ish post stall
    const post = Math.sin(2 * alpha) * 1.05 + cl0 * 0.3;
    return { cl: U.lerp(lin, post, sFrac), stallFrac: sFrac, aStall };
  }

  /* ---------------- main step ---------------- */

  PHYS.step = function (dt, inp) {
    if (S.crashed) return;
    const def = S.def;

    /* --- systems: throttle, flaps, gear --- */
    S.throttle = U.clamp(S.throttle + inp.throttleDelta * dt * 0.55, 0, 1);
    if (inp.throttleSet >= 0) S.throttle = inp.throttleSet;
    S.flap = U.approach(S.flap, S.flapTarget, dt * 0.35);
    S.gearPos = U.approach(S.gearPos, S.gearDown ? 1 : 0, dt * 0.6);
    S.brakes = inp.brakes;
    S.trim = U.clamp(S.trim + inp.trimDelta * dt * 0.35, -1, 1);

    /* --- frames --- */
    _fwd.set(0, 0, -1).applyQuaternion(S.quat);
    _up.set(0, 1, 0).applyQuaternion(S.quat);
    _right.set(1, 0, 0).applyQuaternion(S.quat);
    _qInv.copy(S.quat).invert();

    /* --- relative wind --- */
    _airVel.copy(S.vel).sub(SKY.wind);
    const V = _airVel.length();
    S.speed = V;
    _vB.copy(_airVel).applyQuaternion(_qInv);

    let alpha = 0, beta = 0;
    if (V > 1) {
      alpha = Math.atan2(-_vB.y, -_vB.z);
      beta = Math.asin(U.clamp(_vB.x / V, -1, 1));
      // behind-the-power-curve guard: at silly attitudes atan2 flips; clamp
      alpha = U.clamp(alpha, -Math.PI / 2, Math.PI / 2);
    }
    S.alpha = alpha; S.beta = beta;

    const rho = airDensity(S.pos.y);
    const q = 0.5 * rho * V * V;
    S.ias = V * Math.sqrt(rho / 1.225);

    /* --- aero coefficients --- */
    const L = liftCoef(def, alpha, S.flap);
    S.alphaFrac = Math.abs(alpha) / L.aStall;
    const cd = def.CD0 + def.kInduced * L.cl * L.cl +
               S.flap * def.flapCD + S.gearPos * def.gearCD +
               Math.abs(beta) * 0.28 + L.stallFrac * 0.06;

    /* --- forces --- */
    _F.set(0, -G * def.mass, 0);                       // gravity

    if (V > 0.8) {
      _dragDir.copy(_airVel).multiplyScalar(-1 / V);   // opposite airflow
      // lift ⟂ airflow, in plane of symmetry
      _liftDir.copy(_up).addScaledVector(_dragDir, -_up.dot(_dragDir)).normalize();
      const lift = q * def.wingArea * L.cl;
      const drag = q * def.wingArea * cd;
      _F.addScaledVector(_liftDir, lift);
      _F.addScaledVector(_dragDir, drag);
      // sideforce from sideslip
      _F.addScaledVector(_right, -q * def.wingArea * 0.55 * beta);
    }

    // thrust
    let thrust;
    if (def.jet) {
      thrust = def.maxThrust * S.throttle * Math.pow(rho / 1.225, 0.7);
    } else {
      thrust = def.maxThrust * S.throttle * U.clamp(1 - 0.62 * (V / def.thrustVref), 0.22, 1);
    }
    S.thrustN = thrust;
    _F.addScaledVector(_fwd, thrust);

    // turbulence bump forces
    const turb = SKY.turbulence;
    if (turb > 0.01 && !S.onGround) {
      const t = performance.now() / 1000;
      _tmp.set(U.tnoise(t * 1.7, 7), U.tnoise(t * 2.1, 21), U.tnoise(t * 1.9, 35))
        .multiplyScalar(turb * def.mass * 2.4);
      _F.add(_tmp);
    }

    /* --- linear integration --- */
    _tmp.copy(_F).multiplyScalar(1 / def.mass);
    // G-force = felt acceleration along body up
    _tmp2.copy(_tmp); _tmp2.y += G;
    S.gForce = U.damp(S.gForce, _tmp2.dot(_up) / G, 8, dt);
    S.vel.addScaledVector(_tmp, dt);
    S.pos.addScaledVector(S.vel, dt);

    /* --- control moments --- */
    const ca = U.clamp(q / def.qRef, 0, 1.7);   // control authority vs dyn pressure
    let elev = inp.pitch;    // trim acts through alphaRef below
    let ail = inp.roll;
    let rud = inp.yaw;

    // assists (casual mode)
    if (!PHYS.simMode) {
      rud += U.clamp(beta * 2.2, -0.5, 0.5) * (1 - Math.abs(inp.yaw));   // auto-coordination
      if (S.alphaFrac > 0.85 && elev > 0) elev *= U.clamp(1.25 - S.alphaFrac * 0.55, 0.15, 1); // stall protect
      // gentle auto-level with hands off
      if (Math.abs(inp.roll) < 0.05 && !S.onGround) {
        const bank = S.roll;
        if (Math.abs(bank) < U.rad(45)) ail += U.clamp(-bank * 0.55, -0.18, 0.18);
      }
    }

    // pitch trim reference: base alpha + trim; in casual mode add the
    // back-pressure a pilot would hold in a bank (keeps turns level & brisk)
    // casual mode: alphaRef slowly follows the flown alpha ("auto-trim"),
    // so the plane holds its trajectory hands-off instead of hunting its
    // fixed trim speed. Sim mode keeps honest speed stability + manual trim.
    if (!PHYS.simMode && !S.onGround && Math.abs(inp.pitch) < 0.4) {
      S.autoTrim = U.damp(S.autoTrim || 0, U.clamp(alpha, U.rad(-3), U.rad(9)), 0.25, dt);
    }
    const alphaRef = (PHYS.simMode ? U.rad(1.5) : U.rad(1.5) * 0.3 + (S.autoTrim || 0) * 0.85)
      + S.trim * U.rad(6);
    if (!PHYS.simMode && !S.onGround && q > 100 && Math.abs(S.roll) > U.rad(8)) {
      // turn assist: feed elevator to hold the load factor of a level turn
      const gReq = Math.min(1 / Math.max(Math.abs(Math.cos(S.roll)), 0.35), 2.6);
      elev += U.clamp((gReq - S.gForce) * 0.55, 0, 0.55) * (1 - Math.abs(inp.pitch));
    }
    const w = S.angVel;
    let wdx = def.rate.pitch * elev * ca
            - def.stiff.pitch * ca * (alpha - alphaRef)
            - def.damp.pitch * w.x;
    let wdy = -def.rate.yaw * rud * ca           // +rud = right pedal = nose right (-y)
            - def.stiff.yaw * ca * beta          // weathervane: beta>0 (wind from right) yaws nose right (-y)
            - def.damp.yaw * w.y
            + ail * def.rate.roll * ca * 0.045;  // adverse yaw: nose swings away from the roll
    let wdz = -def.rate.roll * ail * ca
            + def.dihedral * beta * ca
            - def.damp.roll * w.z;

    // stall: nose drop + wing rock
    if (L.stallFrac > 0.02 && !S.onGround) {
      const t = performance.now() / 1000;
      wdx -= L.stallFrac * 2.6 * Math.sign(alpha);
      wdz += L.stallFrac * (U.tnoise(t * 2.7, 55) * 3.2);
      wdy += L.stallFrac * (U.tnoise(t * 2.2, 66) * 1.1);
    }
    // turbulence rotational buffet
    if (turb > 0.01 && !S.onGround) {
      const t = performance.now() / 1000;
      wdx += U.tnoise(t * 3.1, 11) * turb * 1.7;
      wdz += U.tnoise(t * 2.8, 29) * turb * 2.4;
    }

    w.x += wdx * dt; w.y += wdy * dt; w.z += wdz * dt;

    /* --- attitude integration --- */
    const hx = w.x * dt * 0.5, hy = w.y * dt * 0.5, hz = w.z * dt * 0.5;
    _dq.set(hx, hy, hz, 1).normalize();
    S.quat.multiply(_dq).normalize();

    /* --- ground --- */
    handleGround(dt, inp, thrust, q, L);

    /* --- derived attitude for HUD --- */
    _eul.setFromQuaternion(S.quat, 'YXZ');
    S.heading = (U.deg(-_eul.y) + 360) % 360;
    S.pitch = _eul.x;
    S.roll = -_eul.z;
    S.vs = S.vel.y;
    const groundY = TERRAIN.height(S.pos.x, S.pos.z);
    S.aglAlt = S.pos.y - Math.max(groundY, 0) - (S.onGround ? S.def.anim.gearHeight : 0);

    /* --- warnings & structural limits --- */
    S.stallWarn = !S.onGround && S.alphaFrac > 0.88 && V > 8;
    S.overspeed = S.ias > def.vne;
    S.overG = S.gForce > def.gLimit.pos || S.gForce < def.gLimit.neg;
    if (PHYS.simMode) {
      if (S.ias > def.vne * 1.13) crash('AIRFRAME OVERSPEED — structural failure');
      if (S.gForce > def.gLimit.pos * 1.35 || S.gForce < def.gLimit.neg * 1.35)
        crash('WINGS OVERSTRESSED — structural failure');
    }

    // engine rpm (visual/audio)
    const tgt = 0.12 + S.throttle * 0.88;
    S.rpm = U.damp(S.rpm, tgt, def.jet ? 0.9 : 3.2, dt);

    S.onRunway = TERRAIN.runwayAt(S.pos.x, S.pos.z);
  };

  /* ---------------- ground handling ---------------- */

  function crash(reason) {
    if (S.crashed) return;
    S.crashed = true;
    S.crashReason = reason;
  }
  PHYS.forceCrash = crash;

  function handleGround(dt, inp, thrust, q, L) {
    const def = S.def;
    const gh = def.anim.gearHeight;
    const groundY = TERRAIN.height(S.pos.x, S.pos.z);
    const isWater = groundY < 0.5 && S.pos.y - gh < 2;
    const restY = Math.max(groundY, isWater ? 0 : groundY) + gh;

    if (!S.onGround) {
      if (S.pos.y <= restY) {
        // touching down (or hitting the ground)
        const desc = -S.vel.y;
        const rollDeg = Math.abs(U.deg(S.roll));
        const pitchDeg = U.deg(S.pitch);
        const rw = TERRAIN.runwayAt(S.pos.x, S.pos.z);
        const nrm = TERRAIN.normal(S.pos.x, S.pos.z);

        if (isWater) { crash('DITCHED — the ' + def.name + ' is swimming now'); S.pos.y = gh * 0.4; return; }

        const maxDesc = rw ? (PHYS.simMode ? 4.2 : 6.5) : (PHYS.simMode ? 2.6 : 4.2);
        const gearOK = S.gearPos > 0.85;
        let reason = null;
        if (!gearOK) reason = 'BELLY LANDING — gear was up';
        else if (desc > maxDesc) reason = 'HARD IMPACT — ' + Math.round(desc * U.MS2FPM) + ' fpm descent';
        else if (rollDeg > 24) reason = 'WING STRIKE — banked ' + Math.round(rollDeg) + '°';
        else if (pitchDeg < -6) reason = 'NOSE-FIRST IMPACT';
        else if (pitchDeg > 22) reason = 'TAIL STRIKE';
        else if (!rw && nrm.y < 0.94) reason = 'ROUGH TERRAIN — too steep to land on';
        else if (!rw && S.speed > 62) reason = 'CRASHED INTO TERRAIN at ' + Math.round(S.ias * U.MS2KTS) + ' kts';

        if (reason) { crash(reason); S.pos.y = restY; return; }

        // successful touchdown
        S.onGround = true;
        S.pos.y = restY;
        S.lastTouchdown = {
          vs: desc, speed: S.ias, rw,
          along: rw ? rw.along : 0, across: rw ? rw.across : 0,
          t: performance.now() / 1000
        };
        S.vel.y = 0;
        S.angVel.multiplyScalar(0.3);
        if (typeof AUDIO !== "undefined") AUDIO.touchdown(desc);
      }
      return;
    }

    /* rolling on the ground */
    S.pos.y = restY;
    if (S.vel.y < 0) S.vel.y = 0;

    const rw = TERRAIN.runwayAt(S.pos.x, S.pos.z);
    const onPavement = !!rw;
    const spd = Math.hypot(S.vel.x, S.vel.z);

    // friction + brakes
    let mu = onPavement ? 0.018 : 0.05;
    if (S.brakes) mu += onPavement ? 0.38 : 0.28;
    if (spd > 0.05) {
      const dec = Math.min(mu * G, spd / dt);
      _tmp.set(S.vel.x, 0, S.vel.z).normalize();
      S.vel.addScaledVector(_tmp, -dec * dt);
    } else if (S.throttle < 0.05) {
      S.vel.x = 0; S.vel.z = 0;
    }
    // grass is draggy at speed — bleeds energy fast
    if (!onPavement && spd > 26) {
      S.vel.multiplyScalar(1 - 0.28 * dt);
      if (spd > 46) crash('GROUND ROLL TOO FAST — hit rough ground');
    }

    // steering: nosewheel + rudder blended, strongest at taxi speed.
    // Wheels give strong directional stability, so the commanded yaw rate
    // fully replaces whatever the aero moments accumulated this step.
    const steer = -inp.yaw * U.clamp(1 - spd / 75, 0.15, 1) * 1.35;
    S.angVel.y = steer * U.clamp(spd / 6, 0, 1);

    // keep attitude sane on the ground: level roll, pitch follows rotation
    _eul.setFromQuaternion(S.quat, 'YXZ');
    const rotSpd = def.stallSpeedRef * 0.82;
    let pitchTgt = 0;
    if (S.speed > rotSpd && inp.pitch > 0.08) {
      pitchTgt = U.rad(15) * inp.pitch;           // rotation for takeoff
    }
    _eul.x = U.damp(_eul.x, pitchTgt, 5, dt);
    _eul.z = U.damp(_eul.z, 0, 8, dt);
    S.quat.setFromEuler(_eul);
    S.angVel.x = 0; S.angVel.z = 0;

    // velocity follows nose (wheels don't slide sideways much)
    _fwd.set(0, 0, -1).applyQuaternion(S.quat);
    _fwd.y = 0; _fwd.normalize();
    const fSpd = S.vel.x * _fwd.x + S.vel.z * _fwd.z;
    S.vel.x = U.damp(S.vel.x, _fwd.x * fSpd, 9, dt);
    S.vel.z = U.damp(S.vel.z, _fwd.z * fSpd, 9, dt);

    // lift-off?
    if (S.vel.y > 0.35 && S.speed > rotSpd) {
      S.onGround = false;
    }

    // going off a cliff edge etc.
    if (S.pos.y > restY + 0.5) S.onGround = false;
  }

  /* helpers for missions/HUD */
  PHYS.horizontalSpeed = () => Math.hypot(S.vel.x, S.vel.z);
})();
