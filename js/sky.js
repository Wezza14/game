'use strict';
/* ============================================================
   sky.js — sky dome, sun/moon/stars, time of day, clouds,
   weather, wind & turbulence. Global `SKY`.
   ============================================================ */
const SKY = {};

(function () {
  let scene = null, sunLight = null, hemiLight = null, ambient = null;
  let domeMesh = null, domeUniforms = null;
  let stars = null, moon = null;
  let cloudGroup = null, cloudSprites = [];
  let rainPts = null, rainGeo = null, rainOn = false;
  const sunDir = new THREE.Vector3(0, 1, 0);

  SKY.timeOfDay = 10;        // hours 0..24
  SKY.timeScale = 1;         // 1, 8, 60
  SKY.weather = 'clear';
  SKY.windBase = new THREE.Vector3(3, 0, 2);
  SKY.wind = new THREE.Vector3();       // instantaneous incl. gusts
  SKY.turbulence = 0;                    // 0..1 shake magnitude
  SKY.nightFactor = 0;
  SKY.fogColor = new THREE.Color();
  SKY.cloudCoverage = 0.3;

  const PRESET = {
    clear:     { coverage: 0.12, fogMul: 1.0, turb: 0.06, gust: 0.15, light: 1.0 },
    scattered: { coverage: 0.45, fogMul: 0.92, turb: 0.16, gust: 0.35, light: 0.94 },
    overcast:  { coverage: 0.95, fogMul: 0.62, turb: 0.28, gust: 0.5,  light: 0.72 },
    storm:     { coverage: 1.0,  fogMul: 0.38, turb: 0.75, gust: 1.0,  light: 0.45 }
  };

  /* ---------- sky dome ---------- */
  function initDome() {
    domeUniforms = {
      uSunDir:   { value: sunDir },
      uZenith:   { value: new THREE.Color() },
      uHorizon:  { value: new THREE.Color() },
      uSunCol:   { value: new THREE.Color() },
      uSunI:     { value: 1 },
      uOvercast: { value: 0 }
    };
    const mat = new THREE.ShaderMaterial({
      uniforms: domeUniforms,
      side: THREE.BackSide,
      depthWrite: false,
      vertexShader: `
        varying vec3 vDir;
        void main(){
          vDir = normalize(position);
          vec4 p = projectionMatrix * modelViewMatrix * vec4(position,1.0);
          gl_Position = p.xyww;   // push to far plane
        }`,
      fragmentShader: `
        uniform vec3 uSunDir, uZenith, uHorizon, uSunCol;
        uniform float uSunI, uOvercast;
        varying vec3 vDir;
        void main(){
          vec3 d = normalize(vDir);
          float y = clamp(d.y, -0.08, 1.0);
          float t = pow(1.0 - max(y, 0.0), 1.6);
          vec3 col = mix(uZenith, uHorizon, t);
          float sunAmt = max(dot(d, normalize(uSunDir)), 0.0);
          // sun disc + halo
          col += uSunCol * pow(sunAmt, 900.0) * 18.0 * uSunI;
          col += uSunCol * pow(sunAmt, 18.0) * 0.35 * uSunI;
          col += uSunCol * pow(sunAmt, 3.0) * 0.12 * uSunI;
          // overcast flattens everything
          col = mix(col, mix(uHorizon, uZenith, 0.4) * 0.85, uOvercast * 0.75);
          gl_FragColor = vec4(col, 1.0);
        }`
    });
    domeMesh = new THREE.Mesh(new THREE.SphereGeometry(CFG.WORLD.viewFar * 1.15, 32, 18), mat);
    domeMesh.frustumCulled = false;
    domeMesh.renderOrder = -10;
    scene.add(domeMesh);
  }

  /* ---------- stars & moon ---------- */
  function initStars() {
    const N = 900;
    const pos = new Float32Array(N * 3);
    const rand = U.rng(4242);
    const R = CFG.WORLD.viewFar * 1.05;
    for (let i = 0; i < N; i++) {
      // uniform-ish on upper hemisphere
      const t = rand() * Math.PI * 2, p = Math.acos(1 - rand());
      pos[i * 3]     = R * Math.sin(p) * Math.cos(t);
      pos[i * 3 + 1] = Math.abs(R * Math.cos(p)) * 0.98 + 40;
      pos[i * 3 + 2] = R * Math.sin(p) * Math.sin(t);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    stars = new THREE.Points(g, new THREE.PointsMaterial({
      color: 0xcfe0ff, size: 55, sizeAttenuation: true,
      transparent: true, opacity: 0, depthWrite: false, fog: false
    }));
    stars.frustumCulled = false;
    stars.renderOrder = -9;
    scene.add(stars);

    // moon: soft-glow sprite
    const cv = document.createElement('canvas'); cv.width = cv.height = 128;
    const c = cv.getContext('2d');
    const gr = c.createRadialGradient(64, 64, 8, 64, 64, 60);
    gr.addColorStop(0, 'rgba(240,244,255,1)');
    gr.addColorStop(0.35, 'rgba(220,228,250,0.95)');
    gr.addColorStop(0.55, 'rgba(180,195,235,0.25)');
    gr.addColorStop(1, 'rgba(160,180,230,0)');
    c.fillStyle = gr; c.fillRect(0, 0, 128, 128);
    moon = new THREE.Sprite(new THREE.SpriteMaterial({
      map: new THREE.CanvasTexture(cv), transparent: true, opacity: 0, depthWrite: false, fog: false
    }));
    moon.scale.setScalar(2600);
    scene.add(moon);
  }

  /* ---------- clouds ---------- */
  let cloudTex = null;

  function makeCloudTexture() {
    const cv = document.createElement('canvas'); cv.width = cv.height = 256;
    const c = cv.getContext('2d');
    c.clearRect(0, 0, 256, 256);
    const rand = U.rng(808);
    for (let i = 0; i < 26; i++) {
      const x = 60 + rand() * 136, y = 90 + rand() * 90;
      const r = 26 + rand() * 46;
      const g = c.createRadialGradient(x, y, r * 0.1, x, y, r);
      g.addColorStop(0, 'rgba(255,255,255,0.55)');
      g.addColorStop(0.7, 'rgba(250,252,255,0.22)');
      g.addColorStop(1, 'rgba(250,252,255,0)');
      c.fillStyle = g;
      c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill();
    }
    cloudTex = new THREE.CanvasTexture(cv);
  }

  function initClouds() {
    makeCloudTexture();
    cloudGroup = new THREE.Group();
    scene.add(cloudGroup);
    const rand = U.rng(66613);
    const N = 170;
    for (let i = 0; i < N; i++) {
      const mat = new THREE.SpriteMaterial({
        map: cloudTex, transparent: true, depthWrite: false,
        opacity: 0.85, rotation: (rand() - 0.5) * 0.35, fog: true
      });
      const s = new THREE.Sprite(mat);
      const sc = 700 + rand() * 1500;
      s.scale.set(sc * (1.4 + rand() * 0.8), sc * 0.55, 1);
      s.userData.phase = rand() * 1000;
      s.userData.alt = U.lerp(CFG.WORLD.cloudBase, CFG.WORLD.cloudTop, rand());
      s.userData.rank = rand();     // decides visibility vs coverage
      s.position.set((rand() - 0.5) * 30000, s.userData.alt, (rand() - 0.5) * 30000);
      cloudSprites.push(s);
      cloudGroup.add(s);
    }
  }

  const CLOUD_SPAN = 30000; // clouds wrap around the camera inside this box

  function updateClouds(camPos, dt, sunElev) {
    const cover = SKY.cloudCoverage;
    const windX = SKY.wind.x * 6 * dt, windZ = SKY.wind.z * 6 * dt;
    // cloud brightness follows the sun
    const bright = U.clamp(0.28 + 0.8 * Math.max(sunElev, 0), 0.12, 1);
    const grey = SKY.weather === 'storm' ? 0.55 : (SKY.weather === 'overcast' ? 0.8 : 1);
    for (const s of cloudSprites) {
      s.position.x += windX; s.position.z += windZ;
      // wrap around camera
      let dx = s.position.x - camPos.x, dz = s.position.z - camPos.z;
      if (dx > CLOUD_SPAN / 2) s.position.x -= CLOUD_SPAN; else if (dx < -CLOUD_SPAN / 2) s.position.x += CLOUD_SPAN;
      if (dz > CLOUD_SPAN / 2) s.position.z -= CLOUD_SPAN; else if (dz < -CLOUD_SPAN / 2) s.position.z += CLOUD_SPAN;
      const vis = s.userData.rank < cover;
      s.visible = vis;
      if (vis) {
        const v = bright * grey;
        s.material.color.setRGB(v, v, v * 1.04);
        s.material.opacity = 0.5 + 0.45 * U.sstep(0, 0.25, cover - s.userData.rank);
      }
    }
  }

  // how deep inside cloud layer (for white-out when flying through)
  SKY.cloudDensityAt = function (pos) {
    const W = CFG.WORLD;
    const inLayer = U.sstep(W.cloudBase - 120, W.cloudBase + 150, pos.y) *
                    (1 - U.sstep(W.cloudTop - 150, W.cloudTop + 120, pos.y));
    if (inLayer <= 0) return 0;
    const local = U.fbm(pos.x * 0.0004 + 3.3, pos.z * 0.0004 + 9.9, 3);
    const th = 1 - SKY.cloudCoverage;
    return inLayer * U.sstep(th, th + 0.25, local) * U.sstep(0.05, 0.5, SKY.cloudCoverage);
  };

  /* ---------- rain ---------- */
  function initRain() {
    const N = 1400;
    rainGeo = new THREE.BufferGeometry();
    const pos = new Float32Array(N * 3);
    const rand = U.rng(31007);
    for (let i = 0; i < N; i++) {
      pos[i * 3] = (rand() - 0.5) * 700;
      pos[i * 3 + 1] = (rand() - 0.5) * 500;
      pos[i * 3 + 2] = (rand() - 0.5) * 700;
    }
    rainGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    rainPts = new THREE.Points(rainGeo, new THREE.PointsMaterial({
      color: 0x9ab8d0, size: 1.6, transparent: true, opacity: 0.55, depthWrite: false
    }));
    rainPts.visible = false;
    scene.add(rainPts);
  }

  function updateRain(camPos, dt) {
    if (!rainOn) { rainPts.visible = false; return; }
    rainPts.visible = true;
    const arr = rainGeo.attributes.position.array;
    const fall = 60 * dt;
    for (let i = 0; i < arr.length; i += 3) {
      arr[i + 1] -= fall;
      if (arr[i + 1] < -250) arr[i + 1] += 500;
    }
    rainGeo.attributes.position.needsUpdate = true;
    rainPts.position.copy(camPos);
  }

  /* ---------- lightning ---------- */
  let lightningT = 0;

  function updateLightning(dt) {
    if (SKY.weather !== 'storm') return;
    lightningT -= dt;
    if (lightningT <= 0) {
      lightningT = 4 + Math.random() * 12;
      const fx = document.getElementById('flashfx');
      fx.style.transition = 'none'; fx.style.opacity = 0.55;
      setTimeout(() => { fx.style.transition = 'opacity .35s'; fx.style.opacity = 0; }, 60);
      if (typeof AUDIO !== "undefined") AUDIO.thunder();
    }
  }

  /* ---------- palette by sun elevation ---------- */
  const _zen = new THREE.Color(), _hor = new THREE.Color(), _sunC = new THREE.Color();
  const _moonCol = new THREE.Color(0.55, 0.65, 0.95);

  function skyPalette(elev) {
    // elev: sun elevation, -1..1 (sin of angle)
    const day = U.sstep(-0.06, 0.22, elev);
    const dusk = U.sstep(-0.14, 0.0, elev) * (1 - U.sstep(0.06, 0.3, elev));
    // zenith
    _zen.setRGB(
      U.lerp(0.012, 0.13, day) + dusk * 0.05,
      U.lerp(0.015, 0.32, day) + dusk * 0.03,
      U.lerp(0.05, 0.65, day) + dusk * 0.05
    );
    // horizon
    _hor.setRGB(
      U.lerp(0.02, 0.62, day) + dusk * 0.55,
      U.lerp(0.025, 0.72, day) + dusk * 0.18,
      U.lerp(0.06, 0.82, day) - dusk * 0.1
    );
    _hor.r = Math.max(_hor.r, 0.02); _hor.g = Math.max(_hor.g, 0.025); _hor.b = Math.max(_hor.b, 0.05);
    // sun colour
    _sunC.setRGB(1.0, U.lerp(0.35, 0.92, U.sstep(-0.05, 0.35, elev)), U.lerp(0.1, 0.78, U.sstep(-0.05, 0.4, elev)));
  }

  /* ---------- public ---------- */

  SKY.init = function (sc) {
    scene = sc;
    sunLight = new THREE.DirectionalLight(0xffffff, 1);
    hemiLight = new THREE.HemisphereLight(0xbadfff, 0x4a5a3a, 0.6);
    ambient = new THREE.AmbientLight(0x223344, 0.4);
    scene.add(sunLight, hemiLight, ambient);
    scene.fog = new THREE.Fog(0x88aacc, 300, CFG.WORLD.viewFar);
    initDome();
    initStars();
    initClouds();
    initRain();
  };

  SKY.setWeather = function (w, windSpeed) {
    SKY.weather = w;
    const p = PRESET[w] || PRESET.clear;
    SKY.cloudCoverage = p.coverage;
    rainOn = (w === 'storm');
    if (windSpeed !== undefined) {
      const dir = U.rad(200 + (U.hash2(3, 5) - 0.5) * 120);
      SKY.windBase.set(Math.sin(dir), 0, -Math.cos(dir)).multiplyScalar(windSpeed);
    }
  };

  const _gv = new THREE.Vector3();

  SKY.update = function (dt, camPos, planePos) {
    SKY.timeOfDay = (SKY.timeOfDay + dt * SKY.timeScale / 3600) % 24;
    const hourAng = (SKY.timeOfDay - 6) / 24 * Math.PI * 2; // sunrise ~6am
    // sun path tilted for nicer angles
    sunDir.set(Math.cos(hourAng) * 0.85, Math.sin(hourAng), Math.cos(hourAng) * 0.4 + 0.25).normalize();
    const elev = sunDir.y;
    const p = PRESET[SKY.weather] || PRESET.clear;

    skyPalette(elev);
    domeUniforms.uZenith.value.copy(_zen);
    domeUniforms.uHorizon.value.copy(_hor);
    domeUniforms.uSunCol.value.copy(_sunC);
    domeUniforms.uSunI.value = U.sstep(-0.12, -0.02, elev);
    domeUniforms.uOvercast.value = U.sstep(0.55, 0.95, SKY.cloudCoverage);
    domeMesh.position.copy(camPos);

    // lights: by day the sun, by night a faint cool "moon"
    const dayI = U.sstep(-0.04, 0.25, elev);
    SKY.nightFactor = 1 - dayI;
    const moonAmt = U.sstep(0.35, 0.85, SKY.nightFactor);
    if (moonAmt > 0.5) {
      // moonlight from roughly opposite the sun
      sunLight.position.copy(sunDir).multiplyScalar(-10000).add(camPos);
      sunLight.position.y = Math.abs(sunLight.position.y - camPos.y) * 0.6 + camPos.y + 3000;
    } else {
      sunLight.position.copy(sunDir).multiplyScalar(10000).add(camPos);
    }
    sunLight.target.position.copy(camPos);
    sunLight.target.updateMatrixWorld();
    sunLight.intensity = (0.06 + dayI * 1.1) * p.light;
    sunLight.color.copy(_sunC).lerp(_moonCol, moonAmt);
    hemiLight.intensity = 0.045 + dayI * 0.55 * p.light;
    ambient.intensity = 0.05 + dayI * 0.3;

    // stars + moon
    stars.material.opacity = U.sstep(0.35, 0.9, SKY.nightFactor) * (1 - domeUniforms.uOvercast.value * 0.9);
    stars.position.copy(camPos);
    moon.material.opacity = U.sstep(0.3, 0.8, SKY.nightFactor);
    moon.position.set(camPos.x - sunDir.x * 20000, Math.max(2000, camPos.y - sunDir.y * 20000), camPos.z - sunDir.z * 20000);

    // fog follows horizon colour; night darkens it. SKY.fogColor stays in
    // authored (sRGB) space for the custom shaders; the scene fog needs the
    // linear version so it matches the sky after output encoding.
    SKY.fogColor.copy(_hor).multiplyScalar(U.lerp(1, 0.25, U.sstep(0.4, 0.9, SKY.nightFactor)));
    scene.fog.color.copy(SKY.fogColor).convertSRGBToLinear();
    scene.fog.far = CFG.WORLD.viewFar * p.fogMul;
    scene.fog.near = 300;

    // water uniforms
    const wu = TERRAIN.waterUniforms();
    if (wu) {
      wu.uSunDir.value.copy(sunDir);
      wu.uSunCol.value.copy(_sunC);
      wu.uFogColor.value.copy(SKY.fogColor);
      wu.uFogFar.value = scene.fog.far;
      wu.uFogNear.value = scene.fog.near;
    }

    // wind: base + slow gust noise
    const t = performance.now() / 1000;
    const gust = p.gust;
    _gv.set(
      U.tnoise(t * 0.11, 17) * gust * 3.0,
      U.tnoise(t * 0.09, 51) * gust * 1.1,
      U.tnoise(t * 0.13, 33) * gust * 3.0
    );
    SKY.wind.copy(SKY.windBase).addScaledVector(_gv, Math.max(1, SKY.windBase.length() * 0.5));
    SKY.turbulence = p.turb * (0.65 + 0.35 * Math.abs(U.tnoise(t * 0.23, 99)));
    // extra turbulence inside clouds
    if (planePos) SKY.turbulence += SKY.cloudDensityAt(planePos) * 0.35;

    updateClouds(camPos, dt, elev);
    updateRain(camPos, dt);
    updateLightning(dt);

    TERRAIN.setNight(SKY.nightFactor);
    TERRAIN.animate(dt, t, camPos, SKY.wind, SKY.nightFactor);
  };

  SKY.sunDir = () => sunDir;
})();
