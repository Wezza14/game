'use strict';
/* ============================================================
   hud.js — 2D canvas flight HUD + minimap. Global `HUD`.
   ============================================================ */
const HUD = {};

(function () {
  let cv = null, g = null, W = 0, H = 0, dpr = 1;
  let mapCv = null;             // prerendered island map
  const MAP_SPAN = 96000;       // metres covered by the map texture
  HUD.visible = true;
  HUD.navTargets = [];          // [{x,y,z,label,color,done}] set by missions

  const CYAN = 'rgba(159,232,255,0.92)';
  const CYAN_DIM = 'rgba(159,232,255,0.5)';
  const WARN = 'rgba(255,82,82,0.95)';
  const GOLD = 'rgba(255,210,77,0.95)';

  HUD.init = function () {
    cv = document.getElementById('hud');
    g = cv.getContext('2d');
    HUD.resize();
    window.addEventListener('resize', HUD.resize);
  };

  HUD.resize = function () {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth; H = window.innerHeight;
    cv.width = W * dpr; cv.height = H * dpr;
    cv.style.width = W + 'px'; cv.style.height = H + 'px';
  };

  /* ---------- prerender island minimap ---------- */
  HUD.buildMap = function () {
    mapCv = document.createElement('canvas');
    const N = 220;
    mapCv.width = mapCv.height = N;
    const mg = mapCv.getContext('2d');
    const img = mg.createImageData(N, N);
    const col = { r: 0, g: 0, b: 0 };
    for (let j = 0; j < N; j++) {
      for (let i = 0; i < N; i++) {
        const x = (i / (N - 1) - 0.5) * MAP_SPAN;
        const z = (j / (N - 1) - 0.5) * MAP_SPAN;
        const h = TERRAIN.height(x, z);
        const p = (j * N + i) * 4;
        if (h < 0.5) {
          const d = U.sat(-h / 60);
          img.data[p] = 18 + (1 - d) * 30; img.data[p + 1] = 55 + (1 - d) * 40; img.data[p + 2] = 88 + (1 - d) * 40;
        } else {
          const ny = TERRAIN.normal(x, z).y;
          TERRAIN.groundColor(x, z, h, ny, col);   // returns linear — undo for canvas
          const shade = 0.75 + 0.25 * ny;
          img.data[p] = Math.sqrt(col.r) * 255 * shade;
          img.data[p + 1] = Math.sqrt(col.g) * 255 * shade;
          img.data[p + 2] = Math.sqrt(col.b) * 255 * shade;
        }
        img.data[p + 3] = 255;
      }
    }
    mg.putImageData(img, 0, 0);
  };

  /* ---------- helpers ---------- */
  function line(x1, y1, x2, y2) { g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); }
  function text(str, x, y, align) { g.textAlign = align || 'left'; g.fillText(str, x, y); }

  /* ---------- main draw ---------- */
  HUD.draw = function (state, mission, camMode, dtWall) {
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    if (!HUD.visible) return;

    const cx = W / 2, cy = H / 2;
    const compact = W < 760;

    g.font = '12px "Segoe UI", sans-serif';
    g.lineWidth = 1.4;
    g.strokeStyle = CYAN; g.fillStyle = CYAN;

    drawAttitude(state, cx, cy, compact);
    drawSpeedTape(state, cx, cy, compact);
    drawAltTape(state, cx, cy, compact);
    drawHeading(state, cx, compact);
    drawStatus(state, cx, cy, compact);
    drawWarnings(state, cx, cy);
    drawNavMarkers(state);
    drawPapi(state, cx, cy);
    if (!compact) drawMinimap(state);
  };

  /* ---------- PAPI glideslope lights (landing challenge) ---------- */
  function drawPapi(s, cx, cy) {
    const M = typeof MISSIONS !== "undefined" && MISSIONS.state;
    if (!M || M.id !== 'landing' || M.phase !== 'running' || M.landing || s.onGround) return;
    const apt = M.apt;
    if (!apt) return;
    // aim point ~250 m past the threshold
    const ax = apt.x - apt.dirx * (apt.len / 2 - 250);
    const az = apt.z - apt.dirz * (apt.len / 2 - 250);
    const dist = Math.hypot(s.pos.x - ax, s.pos.z - az);
    if (dist < 150 || dist > 8000) return;
    const angle = U.deg(Math.atan2(s.pos.y - apt.elev, dist));
    // 4 lights: white = above each threshold, red = below
    const th = [3.5, 3.2, 2.8, 2.5];
    const px = cx - 150, py = cy + 150;
    g.fillStyle = 'rgba(8,20,30,0.55)';
    g.fillRect(px - 10, py - 10, 96, 20);
    g.strokeStyle = CYAN_DIM; g.strokeRect(px - 10, py - 10, 96, 20);
    for (let i = 0; i < 4; i++) {
      g.beginPath();
      g.arc(px + i * 22, py, 6, 0, Math.PI * 2);
      g.fillStyle = angle > th[i] ? 'rgba(255,255,255,0.95)' : 'rgba(255,60,60,0.95)';
      g.fill();
    }
    g.fillStyle = CYAN_DIM;
    g.font = '10px "Segoe UI", sans-serif';
    text('GLIDESLOPE ' + angle.toFixed(1) + '°', px - 10, py + 24);
  }

  /* ---------- attitude: horizon + pitch ladder + FPV ---------- */
  function drawAttitude(s, cx, cy, compact) {
    const pxPerDeg = H / 70;
    g.save();
    g.translate(cx, cy);
    g.rotate(-s.roll);

    const pitchDeg = U.deg(s.pitch);
    const w1 = compact ? 100 : 150;

    // horizon line
    const hy = pitchDeg * pxPerDeg;
    g.strokeStyle = CYAN;
    g.lineWidth = 1.6;
    g.beginPath(); g.moveTo(-w1 * 2.2, hy); g.lineTo(-w1 * 0.55, hy);
    g.moveTo(w1 * 0.55, hy); g.lineTo(w1 * 2.2, hy); g.stroke();

    // pitch ladder
    g.lineWidth = 1.2;
    g.font = '10px "Segoe UI", sans-serif';
    for (let p = -90; p <= 90; p += 10) {
      if (p === 0) continue;
      const y = (pitchDeg - p) * pxPerDeg;
      if (Math.abs(y) > H * 0.32) continue;
      const w = p % 30 === 0 ? 70 : 46;
      g.strokeStyle = p > 0 ? CYAN : CYAN_DIM;
      g.setLineDash(p < 0 ? [8, 6] : []);
      g.beginPath(); g.moveTo(-w, y); g.lineTo(-16, y); g.moveTo(16, y); g.lineTo(w, y); g.stroke();
      g.setLineDash([]);
      g.fillStyle = CYAN_DIM;
      text('' + Math.abs(p), -w - 6, y + 3, 'right');
      text('' + Math.abs(p), w + 6, y + 3, 'left');
    }
    g.restore();

    // flight-path vector (where the velocity actually points)
    if (s.speed > 12) {
      const fpaPitch = Math.atan2(s.vel.y, PHYS.horizontalSpeed());
      const trackOff = 0; // keep centred laterally (simple)
      const fy = cy + (U.deg(s.pitch) - U.deg(fpaPitch)) * pxPerDeg * Math.cos(s.roll) - 0;
      g.strokeStyle = 'rgba(190,255,190,0.9)';
      g.lineWidth = 1.6;
      g.beginPath(); g.arc(cx + trackOff, fy, 7, 0, Math.PI * 2); g.stroke();
      line(cx - 15 + trackOff, fy, cx - 7 + trackOff, fy);
      line(cx + 7 + trackOff, fy, cx + 15 + trackOff, fy);
      line(cx + trackOff, fy - 12, cx + trackOff, fy - 7);
    }

    // centre reference (waterline)
    g.strokeStyle = GOLD;
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(cx - 28, cy); g.lineTo(cx - 10, cy); g.lineTo(cx - 5, cy + 6);
    g.moveTo(cx + 28, cy); g.lineTo(cx + 10, cy); g.lineTo(cx + 5, cy + 6);
    g.stroke();

    // bank arc
    const R = Math.min(H * 0.30, 230);
    g.strokeStyle = CYAN_DIM; g.lineWidth = 1.2;
    g.beginPath(); g.arc(cx, cy, R, -Math.PI / 2 - 1.05, -Math.PI / 2 + 1.05); g.stroke();
    for (const a of [-60, -45, -30, -20, -10, 0, 10, 20, 30, 45, 60]) {
      const r = U.rad(a);
      const l = (a % 30 === 0) ? 10 : 6;
      g.beginPath();
      g.moveTo(cx + Math.sin(r) * R, cy - Math.cos(r) * R);
      g.lineTo(cx + Math.sin(r) * (R + l), cy - Math.cos(r) * (R + l));
      g.stroke();
    }
    // bank pointer
    g.fillStyle = GOLD;
    g.save();
    g.translate(cx + Math.sin(-s.roll) * R, cy - Math.cos(-s.roll) * R);
    g.rotate(-s.roll);
    g.beginPath(); g.moveTo(0, 0); g.lineTo(-5, 10); g.lineTo(5, 10); g.closePath(); g.fill();
    g.restore();
  }

  /* ---------- speed tape (left) ---------- */
  function drawSpeedTape(s, cx, cy, compact) {
    const x = compact ? 12 : Math.max(30, cx - 330);
    const w = 62, h = compact ? 180 : 260;
    const kts = s.ias * U.MS2KTS;
    g.strokeStyle = CYAN_DIM; g.fillStyle = 'rgba(8,20,30,0.45)';
    g.fillRect(x, cy - h / 2, w, h);
    g.strokeRect(x, cy - h / 2, w, h);

    g.save();
    g.beginPath(); g.rect(x, cy - h / 2, w, h); g.clip();
    const pxPerKt = 2.4;
    g.font = '11px "Segoe UI", sans-serif';
    for (let v = Math.floor((kts - h / 2 / pxPerKt) / 10) * 10; v <= kts + h / 2 / pxPerKt; v += 10) {
      if (v < 0) continue;
      const y = cy + (kts - v) * pxPerKt;
      g.strokeStyle = CYAN_DIM;
      line(x + w - 12, y, x + w, y);
      g.fillStyle = CYAN_DIM;
      text('' + v, x + w - 16, y + 4, 'right');
    }
    // stall / vne bands
    const def = PHYS.state.def;
    if (def) {
      const vs = def.stallSpeedRef * Math.sqrt(1 / (1 + (def.flapMaxCL * PHYS.state.flap) / (def.CL0 + def.CLa * def.alphaStall))) * U.MS2KTS;
      const vne = def.vne * U.MS2KTS;
      g.fillStyle = 'rgba(255,82,82,0.55)';
      const yStall = cy + (kts - vs) * pxPerKt;
      g.fillRect(x + w - 5, yStall, 4, h);
      const yVne = cy + (kts - vne) * pxPerKt;
      g.fillRect(x + w - 5, yVne - h, 4, h);
    }
    g.restore();

    // readout box
    g.fillStyle = 'rgba(8,20,30,0.9)';
    g.fillRect(x - 2, cy - 13, w + 4, 26);
    g.strokeStyle = CYAN; g.strokeRect(x - 2, cy - 13, w + 4, 26);
    g.fillStyle = '#fff';
    g.font = 'bold 16px "Segoe UI", sans-serif';
    text(Math.round(kts) + '', x + w - 14, cy + 6, 'right');
    g.font = '10px "Segoe UI", sans-serif';
    g.fillStyle = CYAN_DIM;
    text('KTS', x + w - 14 + 4, cy + 6, 'left');
    text('IAS', x + 4, cy - h / 2 - 6);
    // ground speed
    g.fillStyle = CYAN_DIM;
    text('GS ' + Math.round(PHYS.horizontalSpeed() * U.MS2KTS), x + 4, cy + h / 2 + 16);
  }

  /* ---------- altitude tape (right) ---------- */
  function drawAltTape(s, cx, cy, compact) {
    const w = 66, h = compact ? 180 : 260;
    const x = compact ? W - w - 12 : Math.min(W - w - 30, cx + 330 - w);
    const ft = s.pos.y * U.M2FT;
    g.strokeStyle = CYAN_DIM; g.fillStyle = 'rgba(8,20,30,0.45)';
    g.fillRect(x, cy - h / 2, w, h);
    g.strokeRect(x, cy - h / 2, w, h);

    g.save();
    g.beginPath(); g.rect(x, cy - h / 2, w, h); g.clip();
    const pxPerFt = 0.35;
    g.font = '11px "Segoe UI", sans-serif';
    for (let v = Math.floor((ft - h / 2 / pxPerFt) / 100) * 100; v <= ft + h / 2 / pxPerFt; v += 100) {
      const y = cy + (ft - v) * pxPerFt;
      g.strokeStyle = CYAN_DIM;
      line(x, y, x + 12, y);
      g.fillStyle = CYAN_DIM;
      text('' + v, x + 16, y + 4, 'left');
    }
    // ground band
    const gndFt = (s.pos.y - s.aglAlt) * U.M2FT;
    const yg = cy + (ft - gndFt) * pxPerFt;
    g.fillStyle = 'rgba(180,120,50,0.4)';
    g.fillRect(x, yg, w, h);
    g.restore();

    g.fillStyle = 'rgba(8,20,30,0.9)';
    g.fillRect(x - 2, cy - 13, w + 4, 26);
    g.strokeStyle = CYAN; g.strokeRect(x - 2, cy - 13, w + 4, 26);
    g.fillStyle = '#fff';
    g.font = 'bold 15px "Segoe UI", sans-serif';
    text(Math.round(ft) + '', x + w - 18, cy + 6, 'right');
    g.font = '10px "Segoe UI", sans-serif';
    g.fillStyle = CYAN_DIM;
    text('FT', x + w - 15, cy + 6, 'left');
    text('ALT', x + 4, cy - h / 2 - 6);
    // AGL + VSI
    text('AGL ' + Math.max(0, Math.round(s.aglAlt * U.M2FT)), x + 4, cy + h / 2 + 16);
    const vsFpm = Math.round(s.vs * U.MS2FPM / 10) * 10;
    g.fillStyle = Math.abs(vsFpm) > 1500 ? GOLD : CYAN_DIM;
    text((vsFpm > 0 ? '+' : '') + vsFpm + ' fpm', x + 4, cy + h / 2 + 32);
  }

  /* ---------- heading tape (top) ---------- */
  function drawHeading(s, cx, compact) {
    const y = compact ? 14 : 24;
    const w = compact ? 220 : 340;
    g.strokeStyle = CYAN_DIM;
    g.fillStyle = 'rgba(8,20,30,0.45)';
    g.fillRect(cx - w / 2, y, w, 26);
    g.strokeRect(cx - w / 2, y, w, 26);
    g.save();
    g.beginPath(); g.rect(cx - w / 2, y, w, 26); g.clip();
    const pxPerDeg = 3.2;
    g.font = '10px "Segoe UI", sans-serif';
    for (let d = -70; d <= 70; d += 5) {
      let hdg = Math.round((s.heading + d) / 5) * 5;
      const off = (hdg - s.heading);
      const xx = cx + (((off + 540) % 360) - 180) * pxPerDeg;
      hdg = ((hdg % 360) + 360) % 360;
      if (hdg % 10 === 0) {
        line(xx, y + 18, xx, y + 26);
        g.fillStyle = CYAN_DIM;
        const lbl = hdg % 90 === 0 ? 'NESW'[hdg / 90] : ('' + hdg / 10);
        text(lbl, xx, y + 13, 'center');
      } else {
        line(xx, y + 22, xx, y + 26);
      }
    }
    g.restore();
    // pointer + readout
    g.fillStyle = GOLD;
    g.beginPath(); g.moveTo(cx, y + 30); g.lineTo(cx - 5, y + 38); g.lineTo(cx + 5, y + 38); g.closePath(); g.fill();
    g.fillStyle = '#fff';
    g.font = 'bold 13px "Segoe UI", sans-serif';
    text(U.pad2(Math.round(s.heading / 1) % 360) + '°', cx, y + 52, 'center');
  }

  /* ---------- status block (bottom left): throttle, flaps, gear, trim, G, wind ---------- */
  function drawStatus(s, cx, cy, compact) {
    const x = 14;
    let y = H - 92;
    g.font = '11px "Segoe UI", sans-serif';

    // throttle bar
    g.fillStyle = 'rgba(8,20,30,0.5)';
    g.fillRect(x, y, 110, 12);
    g.fillStyle = s.throttle > 0.95 ? GOLD : CYAN;
    g.fillRect(x, y, 110 * s.throttle, 12);
    g.strokeStyle = CYAN_DIM; g.strokeRect(x, y, 110, 12);
    g.fillStyle = '#fff';
    text('THR ' + Math.round(s.throttle * 100) + '%', x + 118, y + 10);
    y += 19;

    // flaps / gear
    const def = s.def || PHYS.state.def;
    if (def && def.hasFlaps) {
      g.fillStyle = s.flap > 0.02 ? GOLD : CYAN_DIM;
      text('FLAPS ' + Math.round(s.flap * 100) + '%', x, y + 10);
    }
    if (def && def.retractGear) {
      g.fillStyle = s.gearPos > 0.95 ? 'rgba(125,255,138,0.9)' : (s.gearPos < 0.05 ? CYAN_DIM : WARN);
      text('GEAR ' + (s.gearPos > 0.95 ? 'DOWN' : s.gearPos < 0.05 ? 'UP' : 'MOVING'), x + 90, y + 10);
    }
    y += 18;

    // G + trim
    g.fillStyle = Math.abs(s.gForce) > (def ? def.gLimit.pos * 0.8 : 4) ? WARN : CYAN_DIM;
    text('G ' + s.gForce.toFixed(1), x, y + 10);
    g.fillStyle = CYAN_DIM;
    text('TRIM ' + (s.trim >= 0 ? '+' : '') + Math.round(s.trim * 100), x + 52, y + 10);
    if (s.brakes) { g.fillStyle = WARN; text('BRAKES', x + 128, y + 10); }
    y += 18;

    // wind arrow (relative to heading)
    const wSpd = Math.hypot(SKY.wind.x, SKY.wind.z);
    const wDirTo = Math.atan2(SKY.wind.x, -SKY.wind.z); // direction wind blows TOWARD
    const rel = wDirTo + U.rad(s.heading);
    g.save();
    g.translate(x + 12, y + 12);
    g.rotate(rel);
    g.strokeStyle = CYAN; g.lineWidth = 1.6;
    g.beginPath(); g.moveTo(0, 8); g.lineTo(0, -8); g.moveTo(-4, -3); g.lineTo(0, -8); g.lineTo(4, -3); g.stroke();
    g.restore();
    g.fillStyle = CYAN_DIM;
    text('WIND ' + wSpd.toFixed(0) + ' m/s', x + 30, y + 16);
  }

  /* ---------- warnings ---------- */
  function drawWarnings(s, cx, cy) {
    g.font = 'bold 17px "Segoe UI", sans-serif';
    g.textAlign = 'center';
    const t = performance.now() / 1000;
    const blink = Math.sin(t * 10) > 0;
    let y = cy + 90;
    if (s.stallWarn && blink) { g.fillStyle = WARN; g.fillText('STALL', cx, y); y += 24; }
    if (s.overspeed && blink) { g.fillStyle = WARN; g.fillText('OVERSPEED', cx, y); y += 24; }
    if (s.overG && blink) { g.fillStyle = GOLD; g.fillText('OVER-G', cx, y); y += 24; }
    if (s.def && s.def.retractGear && s.gearPos > 0.5 && s.ias > 110 && blink) {
      g.fillStyle = GOLD; g.fillText('GEAR DOWN', cx, y);
    }
    g.textAlign = 'left';
  }

  /* ---------- 3D nav markers projected to screen ---------- */
  const _pv = new THREE.Vector3();

  function drawNavMarkers(s) {
    const cam = typeof MAIN !== "undefined" && MAIN.camera;
    if (!cam) return;
    for (const t of HUD.navTargets) {
      if (t.done) continue;
      _pv.set(t.x, t.y, t.z).project(cam);
      const dist = Math.hypot(t.x - s.pos.x, t.y - s.pos.y, t.z - s.pos.z);
      const col = t.color || GOLD;
      if (_pv.z < 1 && Math.abs(_pv.x) < 0.98 && Math.abs(_pv.y) < 0.98) {
        const sx = (_pv.x * 0.5 + 0.5) * W, sy = (-_pv.y * 0.5 + 0.5) * H;
        g.strokeStyle = col; g.lineWidth = 1.6;
        g.strokeRect(sx - 14, sy - 14, 28, 28);
        g.fillStyle = col;
        g.font = '11px "Segoe UI", sans-serif';
        text((t.label ? t.label + ' ' : '') + (dist > 1000 ? (dist / 1000).toFixed(1) + ' km' : Math.round(dist) + ' m'), sx, sy + 30, 'center');
      } else {
        // edge arrow toward off-screen target
        let ax = _pv.x, ay = -_pv.y;
        if (_pv.z > 1) { ax = -ax; ay = -ay; }
        const ang = Math.atan2(ay, ax);
        const rx = cx0() + Math.cos(ang) * (Math.min(W, H) * 0.36);
        const ry = cy0() + Math.sin(ang) * (Math.min(W, H) * 0.36);
        g.save();
        g.translate(rx, ry); g.rotate(ang);
        g.fillStyle = col;
        g.beginPath(); g.moveTo(12, 0); g.lineTo(-6, -7); g.lineTo(-6, 7); g.closePath(); g.fill();
        g.restore();
      }
    }
  }
  function cx0() { return W / 2; }
  function cy0() { return H / 2; }

  /* ---------- minimap (bottom right) ---------- */
  function drawMinimap(s) {
    if (!mapCv) return;
    const size = 148, m = 14;
    const x0 = W - size - m, y0 = H - size - m;
    g.save();
    g.beginPath(); g.arc(x0 + size / 2, y0 + size / 2, size / 2, 0, Math.PI * 2); g.clip();
    g.drawImage(mapCv, x0, y0, size, size);

    function toMap(wx, wz) {
      return [
        x0 + (wx / MAP_SPAN + 0.5) * size,
        y0 + (wz / MAP_SPAN + 0.5) * size
      ];
    }
    // airports
    g.fillStyle = '#fff';
    for (const a of CFG.AIRPORTS) {
      const [ax, ay] = toMap(a.x, a.z);
      g.fillRect(ax - 1.5, ay - 1.5, 3, 3);
    }
    // nav targets
    for (const t of HUD.navTargets) {
      if (t.done) continue;
      const [tx, ty] = toMap(t.x, t.z);
      g.fillStyle = t.color || GOLD;
      g.beginPath(); g.arc(tx, ty, 2.5, 0, Math.PI * 2); g.fill();
    }
    // plane arrow
    const [px, py] = toMap(s.pos.x, s.pos.z);
    g.save();
    g.translate(px, py);
    g.rotate(U.rad(s.heading));
    g.fillStyle = '#ffdf6b';
    g.beginPath(); g.moveTo(0, -6); g.lineTo(-4, 5); g.lineTo(0, 2.5); g.lineTo(4, 5); g.closePath(); g.fill();
    g.restore();
    g.restore();
    g.strokeStyle = CYAN_DIM;
    g.beginPath(); g.arc(x0 + size / 2, y0 + size / 2, size / 2, 0, Math.PI * 2); g.stroke();
  }
})();
