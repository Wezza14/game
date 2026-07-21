'use strict';
/* ============================================================
   planes.js — aircraft meshes (animated control surfaces,
   prop, gear, lights) + trails / smoke / explosion effects.
   Global `PLANES`.
   ============================================================ */
const PLANES = {};

(function () {

  function lam(color) { return new THREE.MeshLambertMaterial({ color: U.lin(color) }); }
  function pho(color, shin) { return new THREE.MeshPhongMaterial({ color: U.lin(color), shininess: shin || 60 }); }

  /* =========================================================
     Aircraft builders. Convention: nose points -Z, +Y up,
     +X = right wing. Origin at centre of mass.
     Each returns { group, anim } — anim parts are driven by main loop:
       prop, aileronL, aileronR, elevator, rudder, gearGroup,
       burnerL/R, navL, navR, navT, strobe, beacon
     ========================================================= */

  function buildSparrow(def) {
    const g = new THREE.Group();
    const anim = {};
    const body = pho(def.liveryA, 30);
    const accent = pho(def.liveryB, 40);
    const dark = lam(0x22262b);
    const glass = new THREE.MeshPhongMaterial({ color: U.lin(0x9fd4ef), shininess: 120, transparent: true, opacity: 0.75 });

    // fuselage
    const fus = new THREE.Mesh(new THREE.BoxGeometry(1.15, 1.25, 6.6), body);
    fus.position.set(0, 0, 0.2);
    g.add(fus);
    // nose cowl
    const nose = new THREE.Mesh(new THREE.BoxGeometry(1.0, 1.05, 1.2), accent);
    nose.position.set(0, -0.05, -3.4);
    g.add(nose);
    // tail cone
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.7, 2.2), body);
    tail.position.set(0, 0.15, 4.4);
    g.add(tail);
    // cabin / canopy
    const cab = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.72, 2.1), glass);
    cab.position.set(0, 0.85, -0.7);
    g.add(cab);

    // high wing
    const wing = new THREE.Mesh(new THREE.BoxGeometry(def.wingSpan, 0.16, 1.55), body);
    wing.position.set(0, 1.22, -0.55);
    g.add(wing);
    // struts
    for (const s of [-1, 1]) {
      const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 2.1, 5), dark);
      strut.position.set(s * 2.4, 0.45, -0.4);
      strut.rotation.z = s * 0.9;
      g.add(strut);
    }
    // ailerons
    for (const s of [-1, 1]) {
      const p = new THREE.Group();
      const ail = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.1, 0.42), accent);
      ail.position.set(0, 0, 0.21);
      p.add(ail);
      p.position.set(s * (def.wingSpan / 2 - 1.25), 1.22, 0.25);
      g.add(p);
      if (s < 0) anim.aileronL = p; else anim.aileronR = p;
    }
    // horizontal stab + elevator
    const hstab = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.12, 0.9), body);
    hstab.position.set(0, 0.35, 5.15);
    g.add(hstab);
    const elevP = new THREE.Group();
    const elev = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.09, 0.5), accent);
    elev.position.set(0, 0, 0.25);
    elevP.add(elev);
    elevP.position.set(0, 0.35, 5.6);
    g.add(elevP);
    anim.elevator = elevP;
    // vertical stab + rudder
    const vstab = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.5, 1.15), body);
    vstab.position.set(0, 1.15, 5.0);
    g.add(vstab);
    const rudP = new THREE.Group();
    const rud = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.35, 0.6), accent);
    rud.position.set(0, 0, 0.3);
    rudP.add(rud);
    rudP.position.set(0, 1.2, 5.55);
    g.add(rudP);
    anim.rudder = rudP;

    // prop
    const propG = new THREE.Group();
    const spinner = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.55, 8), accent);
    spinner.rotation.x = -Math.PI / 2;
    propG.add(spinner);
    const blades = new THREE.Group();
    for (const r of [0, Math.PI / 2]) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.16, def.propDiam, 0.05), dark);
      b.rotation.z = r;
      blades.add(b);
    }
    // blur disc shown at speed
    const disc = new THREE.Mesh(new THREE.CircleGeometry(def.propDiam / 2, 20),
      new THREE.MeshBasicMaterial({ color: 0x666666, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false }));
    propG.add(blades, disc);
    propG.position.set(0, -0.05, -4.1);
    g.add(propG);
    anim.prop = blades; anim.propDisc = disc;

    // fixed tricycle gear
    const gear = new THREE.Group();
    const wheelG = new THREE.CylinderGeometry(0.3, 0.3, 0.2, 8);
    wheelG.rotateZ(Math.PI / 2);
    const wheelM = lam(0x1a1d20);
    function leg(x, z) {
      const l = new THREE.Group();
      const st = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.0, 5), dark);
      st.position.y = -0.5;
      const w = new THREE.Mesh(wheelG, wheelM);
      w.position.y = -1.0;
      l.add(st, w);
      l.position.set(x, -0.6, z);
      return l;
    }
    gear.add(leg(0, -2.8), leg(-1.1, 0.4), leg(1.1, 0.4));
    g.add(gear);
    anim.gearGroup = gear;
    anim.gearHeight = 2.2;   // CoM height above ground when parked

    addLights(g, anim, def.wingSpan / 2, 1.22, 0.0, 1.95, 5.2);
    return { group: g, anim };
  }

  function buildFalcon(def) {
    const g = new THREE.Group();
    const anim = {};
    const body = pho(def.liveryA, 80);
    const accent = pho(def.liveryB, 80);
    const dark = lam(0x22262b);
    const glass = new THREE.MeshPhongMaterial({ color: U.lin(0xaee2f5), shininess: 140, transparent: true, opacity: 0.7 });

    const fus = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.0, 6.2), body);
    g.add(fus);
    const nose = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.85, 1.4), accent);
    nose.position.set(0, -0.03, -3.4);
    g.add(nose);
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.55, 1.7), glass);
    canopy.position.set(0, 0.7, -0.5);
    g.add(canopy);

    // low wing, slight taper illusion via two boxes
    const wing = new THREE.Mesh(new THREE.BoxGeometry(def.wingSpan, 0.15, 1.5), accent);
    wing.position.set(0, -0.35, -0.3);
    g.add(wing);
    const wtip = new THREE.Mesh(new THREE.BoxGeometry(def.wingSpan + 0.5, 0.08, 0.55), body);
    wtip.position.set(0, -0.35, -0.75);
    g.add(wtip);

    for (const s of [-1, 1]) {
      const p = new THREE.Group();
      const ail = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.09, 0.42), body);
      ail.position.set(0, 0, 0.21);
      p.add(ail);
      p.position.set(s * (def.wingSpan / 2 - 1.1), -0.35, 0.45);
      g.add(p);
      if (s < 0) anim.aileronL = p; else anim.aileronR = p;
    }

    const hstab = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.1, 0.8), body);
    hstab.position.set(0, 0.1, 4.6);
    g.add(hstab);
    const elevP = new THREE.Group();
    const elev = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.08, 0.45), accent);
    elev.position.set(0, 0, 0.22);
    elevP.add(elev);
    elevP.position.set(0, 0.1, 5.0);
    g.add(elevP);
    anim.elevator = elevP;

    const vstab = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.25, 1.0), accent);
    vstab.position.set(0, 0.85, 4.5);
    g.add(vstab);
    const rudP = new THREE.Group();
    const rud = new THREE.Mesh(new THREE.BoxGeometry(0.09, 1.1, 0.55), body);
    rud.position.set(0, 0, 0.27);
    rudP.add(rud);
    rudP.position.set(0, 0.9, 5.0);
    g.add(rudP);
    anim.rudder = rudP;

    const propG = new THREE.Group();
    const spinner = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.5, 8), body);
    spinner.rotation.x = -Math.PI / 2;
    propG.add(spinner);
    const blades = new THREE.Group();
    for (const r of [0, Math.PI / 3, 2 * Math.PI / 3]) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.14, def.propDiam, 0.05), dark);
      b.rotation.z = r;
      blades.add(b);
    }
    const disc = new THREE.Mesh(new THREE.CircleGeometry(def.propDiam / 2, 20),
      new THREE.MeshBasicMaterial({ color: 0x666666, transparent: true, opacity: 0.18, side: THREE.DoubleSide, depthWrite: false }));
    propG.add(blades, disc);
    propG.position.set(0, -0.03, -4.15);
    g.add(propG);
    anim.prop = blades; anim.propDisc = disc;

    // taildragger gear
    const gear = new THREE.Group();
    const wheelG = new THREE.CylinderGeometry(0.28, 0.28, 0.18, 8);
    wheelG.rotateZ(Math.PI / 2);
    const wheelM = lam(0x1a1d20);
    for (const s of [-1, 1]) {
      const l = new THREE.Group();
      const st = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 1.1, 5), dark);
      st.position.y = -0.55;
      const w = new THREE.Mesh(wheelG, wheelM);
      w.position.y = -1.05;
      const spat = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.34, 0.75), accent);
      spat.position.y = -0.95;
      l.add(st, w, spat);
      l.position.set(s * 0.95, -0.4, -1.1);
      gear.add(l);
    }
    const tw = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.1, 6), wheelM);
    tw.rotation.z = Math.PI / 2;
    tw.position.set(0, -0.5, 4.9);
    gear.add(tw);
    g.add(gear);
    anim.gearGroup = gear;
    anim.gearHeight = 1.9;

    addLights(g, anim, def.wingSpan / 2 + 0.2, -0.35, -0.6, 1.5, 4.9);
    return { group: g, anim };
  }

  function buildVulcan(def) {
    const g = new THREE.Group();
    const anim = {};
    const body = pho(def.liveryA, 90);
    const accent = pho(def.liveryB, 90);
    const dark = lam(0x191d22);
    const glass = new THREE.MeshPhongMaterial({ color: U.lin(0x86c8e8), shininess: 160, transparent: true, opacity: 0.65 });

    const fus = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.5, 10.5), body);
    g.add(fus);
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.85, 2.6, 4), accent);
    nose.rotation.x = -Math.PI / 2;
    nose.rotation.y = Math.PI / 4;
    nose.position.set(0, 0, -6.4);
    g.add(nose);
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.6, 2.6), glass);
    canopy.position.set(0, 0.9, -3.4);
    g.add(canopy);

    // swept main wing built from two angled boxes
    for (const s of [-1, 1]) {
      const w = new THREE.Mesh(new THREE.BoxGeometry(def.wingSpan / 2 + 0.8, 0.18, 2.6), body);
      w.position.set(s * (def.wingSpan / 4 + 0.4), -0.2, 0.9);
      w.rotation.y = -s * 0.42;
      g.add(w);
      const p = new THREE.Group();
      const ail = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.1, 0.5), accent);
      ail.position.set(0, 0, 0.25);
      p.add(ail);
      p.position.set(s * (def.wingSpan / 2 - 0.9), -0.2, 2.2);
      p.rotation.y = -s * 0.42;
      g.add(p);
      if (s < 0) anim.aileronL = p; else anim.aileronR = p;
    }

    // engines under tail
    for (const s of [-1, 1]) {
      const eng = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.62, 3.2, 10), dark);
      eng.rotation.x = Math.PI / 2;
      eng.position.set(s * 1.25, 0.25, 3.6);
      g.add(eng);
      // afterburner glow cone
      const burn = new THREE.Mesh(new THREE.ConeGeometry(0.45, 2.6, 10, 1, true),
        new THREE.MeshBasicMaterial({ color: 0xff8a3c, transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide }));
      burn.rotation.x = -Math.PI / 2;
      burn.position.set(s * 1.25, 0.25, 6.2);
      burn.visible = false;
      g.add(burn);
      if (s < 0) anim.burnerL = burn; else anim.burnerR = burn;
    }

    // T-tail
    const vstab = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.4, 1.6), body);
    vstab.position.set(0, 1.6, 4.9);
    g.add(vstab);
    const rudP = new THREE.Group();
    const rud = new THREE.Mesh(new THREE.BoxGeometry(0.13, 2.0, 0.7), accent);
    rud.position.set(0, 0, 0.35);
    rudP.add(rud);
    rudP.position.set(0, 1.7, 5.6);
    g.add(rudP);
    anim.rudder = rudP;
    const hstab = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.12, 1.1), body);
    hstab.position.set(0, 2.85, 5.0);
    g.add(hstab);
    const elevP = new THREE.Group();
    const elev = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.1, 0.5), accent);
    elev.position.set(0, 0, 0.25);
    elevP.add(elev);
    elevP.position.set(0, 2.85, 5.55);
    g.add(elevP);
    anim.elevator = elevP;

    // retractable tricycle gear
    const gear = new THREE.Group();
    const wheelG = new THREE.CylinderGeometry(0.38, 0.38, 0.26, 8);
    wheelG.rotateZ(Math.PI / 2);
    const wheelM = lam(0x14171a);
    function leg(x, z, len) {
      const l = new THREE.Group();
      const st = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, len, 6), dark);
      st.position.y = -len / 2;
      const w = new THREE.Mesh(wheelG, wheelM);
      w.position.y = -len;
      l.add(st, w);
      l.position.set(x, -0.7, z);
      return l;
    }
    gear.add(leg(0, -4.6, 1.5), leg(-1.5, 0.9, 1.6), leg(1.5, 0.9, 1.6));
    g.add(gear);
    anim.gearGroup = gear;
    anim.gearHeight = 2.5;

    addLights(g, anim, def.wingSpan / 2 + 0.2, -0.2, 2.4, 3.9, 5.5);
    return { group: g, anim };
  }

  // nav lights: red left, green right, white tail, strobe + beacon
  function addLights(g, anim, spanX, wingY, wingZ, topY, tailZ) {
    function bulb(color, size) {
      return new THREE.Mesh(new THREE.SphereGeometry(size || 0.09, 6, 5),
        new THREE.MeshBasicMaterial({ color }));
    }
    anim.navL = bulb(0xff3333); anim.navL.position.set(-spanX, wingY, wingZ);
    anim.navR = bulb(0x33ff44); anim.navR.position.set(spanX, wingY, wingZ);
    anim.navT = bulb(0xffffff); anim.navT.position.set(0, wingY + 0.15, tailZ + 0.3);
    anim.strobe = bulb(0xffffff, 0.13); anim.strobe.position.set(0, topY, tailZ - 0.6);
    anim.beacon = bulb(0xff2222, 0.11); anim.beacon.position.set(0, topY + 0.12, 0.5);
    g.add(anim.navL, anim.navR, anim.navT, anim.strobe, anim.beacon);
    // wingtip trail anchor points (local space)
    anim.tipL = new THREE.Vector3(-spanX, wingY, wingZ + 0.4);
    anim.tipR = new THREE.Vector3(spanX, wingY, wingZ + 0.4);
    anim.tailPoint = new THREE.Vector3(0, wingY, tailZ);
  }

  PLANES.build = function (def) {
    let r;
    if (def.id === 'sparrow') r = buildSparrow(def);
    else if (def.id === 'falcon') r = buildFalcon(def);
    else r = buildVulcan(def);
    r.group.traverse(o => { o.frustumCulled = false; });
    return r;
  };

  /* =========================================================
     Effects: wingtip vortex trails, smoke, explosion, splash
     ========================================================= */
  const FX = PLANES.fx = {};
  let scene = null;

  // --- ribbon trail ---
  function makeTrail(n, color, width) {
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(n * 3);
    const alp = new Float32Array(n);
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('alpha', new THREE.BufferAttribute(alp, 1));
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { uColor: { value: new THREE.Color(color) } },
      vertexShader: `
        attribute float alpha; varying float vA;
        void main(){ vA = alpha;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: `
        uniform vec3 uColor; varying float vA;
        void main(){ gl_FragColor = vec4(uColor, vA); }`
    });
    const line = new THREE.Line(geo, mat);
    line.frustumCulled = false;
    return { line, pos, alp, n, head: 0, count: 0 };
  }

  function pushTrail(tr, p, alpha) {
    // shift buffer (cheap enough at trail sizes used)
    tr.pos.copyWithin(3, 0, (tr.n - 1) * 3);
    tr.alp.copyWithin(1, 0, tr.n - 1);
    tr.pos[0] = p.x; tr.pos[1] = p.y; tr.pos[2] = p.z;
    tr.alp[0] = alpha;
    for (let i = 1; i < tr.n; i++) tr.alp[i] *= 0.965;
    tr.line.geometry.attributes.position.needsUpdate = true;
    tr.line.geometry.attributes.alpha.needsUpdate = true;
  }

  let tipTrailL, tipTrailR, smokeTrail;

  // --- smoke particles (for aerobatic smoke + crash fire) ---
  const SMOKE_N = 500;
  let smokePts, smokeGeo, smokeLife, smokeVel, smokeIdx = 0;

  function initSmoke() {
    smokeGeo = new THREE.BufferGeometry();
    const pos = new Float32Array(SMOKE_N * 3);
    smokeLife = new Float32Array(SMOKE_N);
    smokeVel = new Float32Array(SMOKE_N * 3);
    smokeGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const cv = document.createElement('canvas'); cv.width = cv.height = 64;
    const c = cv.getContext('2d');
    const gr = c.createRadialGradient(32, 32, 2, 32, 32, 30);
    gr.addColorStop(0, 'rgba(255,255,255,0.9)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = gr; c.fillRect(0, 0, 64, 64);
    smokePts = new THREE.Points(smokeGeo, new THREE.PointsMaterial({
      map: new THREE.CanvasTexture(cv), size: 6, transparent: true, opacity: 0.5,
      depthWrite: false, color: 0xeeeeee, sizeAttenuation: true
    }));
    smokePts.frustumCulled = false;
    scene.add(smokePts);
  }

  FX.emitSmoke = function (p, v, spread, life) {
    const i = smokeIdx = (smokeIdx + 1) % SMOKE_N;
    const arr = smokeGeo.attributes.position.array;
    arr[i * 3] = p.x; arr[i * 3 + 1] = p.y; arr[i * 3 + 2] = p.z;
    smokeVel[i * 3] = v.x + (Math.random() - 0.5) * spread;
    smokeVel[i * 3 + 1] = v.y + (Math.random() - 0.5) * spread + 1;
    smokeVel[i * 3 + 2] = v.z + (Math.random() - 0.5) * spread;
    smokeLife[i] = life || 2.5;
  };

  function updateSmoke(dt) {
    const arr = smokeGeo.attributes.position.array;
    for (let i = 0; i < SMOKE_N; i++) {
      if (smokeLife[i] <= 0) continue;
      smokeLife[i] -= dt;
      if (smokeLife[i] <= 0) { arr[i * 3 + 1] = -9999; continue; }
      arr[i * 3] += smokeVel[i * 3] * dt;
      arr[i * 3 + 1] += smokeVel[i * 3 + 1] * dt;
      arr[i * 3 + 2] += smokeVel[i * 3 + 2] * dt;
    }
    smokeGeo.attributes.position.needsUpdate = true;
  }

  // --- explosion debris ---
  const DEBRIS_N = 120;
  let debrisPts, debrisGeo, debrisVel, debrisLife = 0;

  function initDebris() {
    debrisGeo = new THREE.BufferGeometry();
    debrisGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(DEBRIS_N * 3), 3));
    debrisVel = new Float32Array(DEBRIS_N * 3);
    debrisPts = new THREE.Points(debrisGeo, new THREE.PointsMaterial({
      color: 0xff8844, size: 1.3, transparent: true, opacity: 1, depthWrite: false
    }));
    debrisPts.visible = false;
    debrisPts.frustumCulled = false;
    scene.add(debrisPts);
  }

  FX.explode = function (p, water) {
    const arr = debrisGeo.attributes.position.array;
    for (let i = 0; i < DEBRIS_N; i++) {
      arr[i * 3] = p.x; arr[i * 3 + 1] = p.y; arr[i * 3 + 2] = p.z;
      const a = Math.random() * Math.PI * 2, e = Math.random() * Math.PI / 2;
      const sp = 8 + Math.random() * 30;
      debrisVel[i * 3] = Math.cos(a) * Math.cos(e) * sp;
      debrisVel[i * 3 + 1] = Math.sin(e) * sp * (water ? 1.6 : 1);
      debrisVel[i * 3 + 2] = Math.sin(a) * Math.cos(e) * sp;
    }
    debrisPts.material.color.setHex(water ? 0xcfe8f2 : 0xff8844);
    debrisGeo.attributes.position.needsUpdate = true;
    debrisPts.visible = true;
    debrisLife = 2.2;
    // burst of smoke
    for (let k = 0; k < 40; k++) {
      FX.emitSmoke(p, { x: (Math.random() - 0.5) * 12, y: Math.random() * 14, z: (Math.random() - 0.5) * 12 }, 4, 3.5);
    }
  };

  function updateDebris(dt) {
    if (debrisLife <= 0) { debrisPts.visible = false; return; }
    debrisLife -= dt;
    const arr = debrisGeo.attributes.position.array;
    for (let i = 0; i < DEBRIS_N; i++) {
      debrisVel[i * 3 + 1] -= 22 * dt;
      arr[i * 3] += debrisVel[i * 3] * dt;
      arr[i * 3 + 1] += debrisVel[i * 3 + 1] * dt;
      arr[i * 3 + 2] += debrisVel[i * 3 + 2] * dt;
    }
    debrisPts.material.opacity = U.clamp(debrisLife / 2.2, 0, 1);
    debrisGeo.attributes.position.needsUpdate = true;
  }

  // --- soft blob shadow under the plane ---
  let shadowMesh = null;

  function initShadow() {
    const cv = document.createElement('canvas'); cv.width = cv.height = 128;
    const c = cv.getContext('2d');
    const gr = c.createRadialGradient(64, 64, 6, 64, 64, 62);
    gr.addColorStop(0, 'rgba(0,0,0,0.55)');
    gr.addColorStop(0.6, 'rgba(0,0,0,0.28)');
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = gr; c.fillRect(0, 0, 128, 128);
    const tex = new THREE.CanvasTexture(cv);
    shadowMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false })
    );
    shadowMesh.rotation.x = -Math.PI / 2;
    shadowMesh.renderOrder = 1;
    scene.add(shadowMesh);
  }

  function updateShadow(plane, state) {
    if (!shadowMesh) return;
    const agl = Math.max(state.aglAlt, 0);
    const vis = agl < 150 && !state.crashed && plane.group.visible;
    shadowMesh.visible = vis;
    if (!vis) return;
    const sun = SKY.sunDir();
    const lean = U.clamp(1 / Math.max(sun.y, 0.25), 1, 3.2);
    const sx = state.pos.x - sun.x * lean * agl * 0.4;
    const sz = state.pos.z - sun.z * lean * agl * 0.4;
    const gy = Math.max(TERRAIN.height(sx, sz), 0);
    shadowMesh.position.set(sx, gy + 0.4, sz);
    const span = (state.def ? state.def.wingSpan : 10) * 1.25;
    shadowMesh.scale.setScalar(span * (1 + agl / 90));
    shadowMesh.material.opacity = U.clamp(1 - agl / 150, 0, 1) * U.clamp(sun.y * 3, 0.15, 1);
  }

  FX.init = function (sc) {
    scene = sc;
    tipTrailL = makeTrail(90, 0xdfeaf2, 1);
    tipTrailR = makeTrail(90, 0xdfeaf2, 1);
    smokeTrail = makeTrail(160, 0xffffff, 1);
    scene.add(tipTrailL.line, tipTrailR.line, smokeTrail.line);
    initSmoke();
    initDebris();
    initShadow();
  };

  const _wp = new THREE.Vector3();

  // called each frame with plane state
  FX.update = function (dt, plane, state) {
    // wingtip vortices when pulling G or near stall
    const gAmt = U.sstep(2.6, 5, Math.abs(state.gForce)) + U.sstep(0.7, 0.95, state.alphaFrac || 0);
    const a = U.clamp(gAmt, 0, 1) * U.sstep(30, 60, state.speed);
    _wp.copy(plane.anim.tipL).applyMatrix4(plane.group.matrixWorld);
    pushTrail(tipTrailL, _wp, a * 0.55);
    _wp.copy(plane.anim.tipR).applyMatrix4(plane.group.matrixWorld);
    pushTrail(tipTrailR, _wp, a * 0.55);

    // smoke system trail
    _wp.copy(plane.anim.tailPoint).applyMatrix4(plane.group.matrixWorld);
    pushTrail(smokeTrail, _wp, state.smokeOn ? 0.85 : 0);
    if (state.smokeOn && state.speed > 5) {
      FX.emitSmoke(_wp, { x: 0, y: 0.5, z: 0 }, 1.5, 2.2);
    }

    updateSmoke(dt);
    updateDebris(dt);
    updateShadow(plane, state);
  };
})();
