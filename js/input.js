'use strict';
/* ============================================================
   input.js — keyboard / mouse yoke / gamepad / touch.
   Global `INPUT`. Produces smoothed control values each frame;
   discrete actions fire INPUT.on.* callbacks (set by main).
   ============================================================ */
const INPUT = {};

(function () {
  const keys = {};
  const ax = { pitch: 0, roll: 0, yaw: 0 };       // smoothed -1..1
  INPUT.mouseYoke = false;
  INPUT.isTouch = false;
  let mouseX = 0, mouseY = 0;

  // discrete action callbacks (assigned by main)
  INPUT.on = {
    camera: null, gear: null, flapDown: null, flapUp: null, pause: null,
    reset: null, help: null, smoke: null, timeSpeed: null, orbitDrag: null,
    zoom: null, lights: null, map: null, anyKey: null
  };

  const touch = { stick: { x: 0, y: 0, active: false }, throttle: -1, rudder: 0, brake: false };

  /* ---------------- keyboard ---------------- */

  window.addEventListener('keydown', e => {
    if (e.repeat) { e.preventDefault(); return; }
    keys[e.code] = true;
    if (INPUT.on.anyKey) INPUT.on.anyKey();
    switch (e.code) {
      case 'KeyC': fire('camera'); break;
      case 'KeyG': fire('gear'); break;
      case 'KeyF': fire('flapDown'); break;
      case 'KeyV': fire('flapUp'); break;
      case 'Escape': case 'KeyP': fire('pause'); break;
      case 'KeyR': fire('reset'); break;
      case 'KeyH': fire('help'); break;
      case 'KeyN': fire('smoke'); break;
      case 'KeyT': fire('timeSpeed'); break;
      case 'KeyY':
        INPUT.mouseYoke = !INPUT.mouseYoke;
        mouseX = 0; mouseY = 0;
        if (typeof MAIN !== 'undefined') MAIN.flash(INPUT.mouseYoke ? 'MOUSE YOKE ON' : 'MOUSE YOKE OFF');
        break;
    }
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  });
  window.addEventListener('keyup', e => { keys[e.code] = false; });
  window.addEventListener('blur', () => { for (const k in keys) keys[k] = false; });

  function fire(name) { if (INPUT.on[name]) INPUT.on[name](); }

  /* ---------------- mouse ---------------- */

  let dragging = false, lastMX = 0, lastMY = 0;

  window.addEventListener('mousemove', e => {
    if (INPUT.mouseYoke) {
      mouseX = U.clamp((e.clientX / window.innerWidth) * 2 - 1, -1, 1);
      mouseY = U.clamp((e.clientY / window.innerHeight) * 2 - 1, -1, 1);
    }
    if (dragging && INPUT.on.orbitDrag) {
      INPUT.on.orbitDrag(e.clientX - lastMX, e.clientY - lastMY);
      lastMX = e.clientX; lastMY = e.clientY;
    }
  });
  window.addEventListener('mousedown', e => {
    if (e.target.closest && e.target.closest('.screen, .card, button, select, #touchUI')) return;
    dragging = true; lastMX = e.clientX; lastMY = e.clientY;
  });
  window.addEventListener('mouseup', () => { dragging = false; });
  window.addEventListener('wheel', e => {
    if (e.target.closest && e.target.closest('.screen, .card')) return;
    if (INPUT.on.zoom) INPUT.on.zoom(Math.sign(e.deltaY));
  }, { passive: true });

  /* ---------------- gamepad ---------------- */

  function pollGamepad(out) {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    for (const p of pads) {
      if (!p || !p.connected) continue;
      const dz = v => Math.abs(v) < 0.12 ? 0 : v;
      out.roll += dz(p.axes[0] || 0);
      out.pitch += -dz(p.axes[1] || 0);          // stick forward = nose down
      out.yaw += dz(p.axes[2] || 0);
      // triggers as rudder alternative + bumpers throttle
      if (p.buttons[6] && p.buttons[6].value > 0.05) out.yaw -= p.buttons[6].value;
      if (p.buttons[7] && p.buttons[7].value > 0.05) out.yaw += p.buttons[7].value;
      if (p.buttons[5] && p.buttons[5].pressed) out.thrD += 1;
      if (p.buttons[4] && p.buttons[4].pressed) out.thrD -= 1;
      if (p.buttons[0] && p.buttons[0].pressed) out.brakes = true;
      break;
    }
  }

  /* ---------------- touch UI ---------------- */

  INPUT.initTouch = function () {
    const hasTouch = 'ontouchstart' in window && navigator.maxTouchPoints > 0;
    if (!hasTouch) return;
    INPUT.isTouch = true;
    document.getElementById('touchUI').classList.add('on');

    const zone = document.getElementById('stickZone');
    const nub = document.getElementById('stickNub');
    zone.addEventListener('touchstart', stickMove, { passive: false });
    zone.addEventListener('touchmove', stickMove, { passive: false });
    zone.addEventListener('touchend', () => {
      touch.stick.active = false; touch.stick.x = 0; touch.stick.y = 0;
      nub.style.left = '50%'; nub.style.top = '50%';
    });
    function stickMove(e) {
      e.preventDefault();
      const r = zone.getBoundingClientRect();
      const t = e.targetTouches[0];
      const nx = U.clamp(((t.clientX - r.left) / r.width) * 2 - 1, -1, 1);
      const ny = U.clamp(((t.clientY - r.top) / r.height) * 2 - 1, -1, 1);
      touch.stick.active = true; touch.stick.x = nx; touch.stick.y = ny;
      nub.style.left = (50 + nx * 34) + '%';
      nub.style.top = (50 + ny * 34) + '%';
    }

    const thr = document.getElementById('thrZone');
    const fill = document.getElementById('thrFill');
    function thrMove(e) {
      e.preventDefault();
      const r = thr.getBoundingClientRect();
      const t = e.targetTouches[0];
      const v = U.clamp(1 - (t.clientY - r.top) / r.height, 0, 1);
      touch.throttle = v;
      fill.style.height = (v * 100) + '%';
    }
    thr.addEventListener('touchstart', thrMove, { passive: false });
    thr.addEventListener('touchmove', thrMove, { passive: false });

    bindHold('tRudL', v => touch.rudder = v ? -1 : (touch.rudder < 0 ? 0 : touch.rudder));
    bindHold('tRudR', v => touch.rudder = v ? 1 : (touch.rudder > 0 ? 0 : touch.rudder));
    bindHold('tBrake', v => touch.brake = v);
    bindTap('tCam', () => fire('camera'));
    bindTap('tGear', () => fire('gear'));
    bindTap('tFlap', () => fire('flapDown'));
  };

  function bindHold(id, fn) {
    const el = document.getElementById(id);
    el.addEventListener('touchstart', e => { e.preventDefault(); fn(true); }, { passive: false });
    el.addEventListener('touchend', () => fn(false));
  }
  function bindTap(id, fn) {
    const el = document.getElementById(id);
    el.addEventListener('touchstart', e => { e.preventDefault(); fn(); }, { passive: false });
  }

  /* ---------------- per-frame read ---------------- */

  const out = { pitch: 0, roll: 0, yaw: 0, throttleDelta: 0, throttleSet: -1, brakes: false, trimDelta: 0 };

  INPUT.get = function (dt) {
    let tp = 0, tr = 0, ty = 0, thrD = 0;

    if (keys['ArrowUp']) tp -= 1;      // push = nose down
    if (keys['ArrowDown']) tp += 1;    // pull = nose up
    if (keys['ArrowLeft']) tr -= 1;
    if (keys['ArrowRight']) tr += 1;
    if (keys['KeyA']) ty -= 1;
    if (keys['KeyD']) ty += 1;
    if (keys['KeyW']) thrD += 1;
    if (keys['KeyS']) thrD -= 1;

    if (INPUT.mouseYoke) { tr += mouseX * 1.2; tp += mouseY * 1.2; }

    if (touch.stick.active) { tr += touch.stick.x; tp += touch.stick.y; }
    ty += touch.rudder;

    const gp = { pitch: 0, roll: 0, yaw: 0, thrD: 0, brakes: false };
    pollGamepad(gp);
    tp += -gp.pitch; tr += gp.roll; ty += gp.yaw; thrD += gp.thrD;

    tp = U.clamp(tp, -1, 1); tr = U.clamp(tr, -1, 1); ty = U.clamp(ty, -1, 1);

    // smoothing: fast attack, faster release
    const atk = 6.5, rel = 9;
    ax.pitch = U.damp(ax.pitch, tp, tp !== 0 ? atk : rel, dt);
    ax.roll = U.damp(ax.roll, tr, tr !== 0 ? atk : rel, dt);
    ax.yaw = U.damp(ax.yaw, ty, ty !== 0 ? atk : rel, dt);

    // pitch convention: tp=+1 means "pull" (ArrowDown / stick back) = nose up,
    // which matches what physics expects for + pitch input.
    out.pitch = ax.pitch;
    out.roll = ax.roll;
    out.yaw = ax.yaw;
    out.throttleDelta = thrD;
    out.throttleSet = -1;
    if (keys['ShiftLeft'] || keys['ShiftRight']) out.throttleSet = 1;
    if (keys['KeyX']) out.throttleSet = 0;
    if (touch.throttle >= 0) out.throttleSet = touch.throttle;
    out.brakes = !!keys['KeyB'] || touch.brake || gp.brakes;
    out.trimDelta = (keys['BracketRight'] ? 1 : 0) - (keys['BracketLeft'] ? 1 : 0);
    return out;
  };
})();
