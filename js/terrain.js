'use strict';
/* ============================================================
   terrain.js — procedural island heightfield, LOD tile grid,
   water, forests, airports, city, wind farm, ships.
   Global `TERRAIN`.
   ============================================================ */
const TERRAIN = {};

(function () {
  const W = CFG.WORLD;

  /* ============ height field ============ */

  function baseHeight(x, z) {
    const r = Math.sqrt(x * x + z * z);
    const falloff = 1 - U.sstep(W.islandRadius * 0.55, W.islandRadius, r);
    if (falloff <= 0) return W.seaFloor;

    // continent shape
    const c = U.fbm(x * 0.00004 + 7.3, z * 0.00004 + 2.9, 5);
    let h = (c - 0.40) * 850;
    // rolling hills
    h += (U.fbm(x * 0.00025 + 3.1, z * 0.00025 + 8.7, 5) - 0.5) * 150;
    // mountains where the mountain mask is strong
    const mMask = U.sstep(0.52, 0.74, U.fbm(x * 0.00006 + 15.7, z * 0.00006 + 4.2, 4));
    if (mMask > 0.001) {
      const ridge = U.ridged(x * 0.00018 + 9.1, z * 0.00018 + 1.7, 5);
      h += mMask * ridge * 1850;
    }
    // gentle shore shelf so coastlines aren't cliffs
    if (h > -40 && h < 30) h = h * 0.6 + (h > 0 ? 4 : -8);
    return h * falloff + W.seaFloor * (1 - falloff);
  }
  TERRAIN.baseHeight = baseHeight;

  // flatten zones: airports + city plaza. Resolved at init().
  const flats = []; // {x,z,elev,R1,R2}

  function height(x, z) {
    let h = baseHeight(x, z);
    for (let i = 0; i < flats.length; i++) {
      const f = flats[i];
      const dx = x - f.x, dz = z - f.z;
      const d2 = dx * dx + dz * dz;
      if (d2 < f.R2 * f.R2) {
        const t = 1 - U.sstep(f.R1, f.R2, Math.sqrt(d2));
        h = U.lerp(h, f.elev, t);
      }
    }
    return h;
  }
  TERRAIN.height = height;

  // approximate surface normal by central differences
  const _nv = new THREE.Vector3();
  TERRAIN.normal = function (x, z, out) {
    const e = 4;
    const hx = height(x + e, z) - height(x - e, z);
    const hz = height(x, z + e) - height(x, z - e);
    out = out || _nv;
    out.set(-hx, 2 * e, -hz).normalize();
    return out;
  };

  /* ============ runway lookup ============ */
  // Returns {apt, along, across} when (x,z) lies on a runway, else null.
  TERRAIN.runwayAt = function (x, z) {
    for (let i = 0; i < CFG.AIRPORTS.length; i++) {
      const a = CFG.AIRPORTS[i];
      const dx = x - a.x, dz = z - a.z;
      if (dx * dx + dz * dz > (a.len * 0.75) * (a.len * 0.75)) continue;
      const along = dx * a.dirx + dz * a.dirz;
      const across = dx * a.perpx + dz * a.perpz;
      if (Math.abs(along) <= a.len / 2 + 30 && Math.abs(across) <= a.wid / 2 + 6)
        return { apt: a, along, across };
    }
    return null;
  };

  /* ============ palette / vertex colours ============ */
  const C_SAND   = { r: 0.78, g: 0.72, b: 0.52 };
  const C_GRASS  = { r: 0.32, g: 0.52, b: 0.24 };
  const C_GRASS2 = { r: 0.42, g: 0.58, b: 0.26 };
  const C_FOREST = { r: 0.16, g: 0.36, b: 0.16 };
  const C_ROCK   = { r: 0.44, g: 0.41, b: 0.38 };
  const C_ROCK2  = { r: 0.35, g: 0.32, b: 0.31 };
  const C_SNOW   = { r: 0.93, g: 0.94, b: 0.97 };
  const C_SEA    = { r: 0.10, g: 0.22, b: 0.28 }; // underwater ground
  const _cc = { r: 0, g: 0, b: 0 }, _c2 = { r: 0, g: 0, b: 0 };

  function groundColor(x, z, h, ny, out) {
    // ny = surface normal Y (1 = flat)
    if (h < 0.5) { out.r = C_SEA.r * C_SEA.r; out.g = C_SEA.g * C_SEA.g; out.b = C_SEA.b * C_SEA.b; return out; }
    const slope = 1 - ny;
    // base grass with patchiness
    const patch = U.fbm(x * 0.0012 + 4.4, z * 0.0012 + 1.2, 3);
    U.mixColor(C_GRASS, C_GRASS2, patch, _cc);
    // forest tint
    const forest = U.sstep(0.55, 0.72, U.fbm(x * 0.0005 + 11.2, z * 0.0005 + 6.6, 4));
    U.mixColor(_cc, C_FOREST, forest * 0.7, _cc);
    // sand near shoreline
    const sand = 1 - U.sstep(1.5, 7.0, h);
    U.mixColor(_cc, C_SAND, sand, _cc);
    // rock on slopes
    U.mixColor(C_ROCK, C_ROCK2, patch, _c2);
    const rocky = U.sstep(0.10, 0.28, slope);
    U.mixColor(_cc, _c2, rocky, _cc);
    // snow high up on gentle slopes
    const snow = U.sstep(1250, 1500, h + patch * 160) * (1 - U.sstep(0.25, 0.5, slope));
    U.mixColor(_cc, C_SNOW, snow, _cc);
    // subtle brightness dither, then sRGB→linear (squared approximation)
    // so the renderer's sRGB output shows the authored tones
    const dith = 0.94 + 0.09 * U.hash2(Math.round(x * 0.6), Math.round(z * 0.6));
    const r = _cc.r * dith, gg = _cc.g * dith, b = _cc.b * dith;
    out.r = r * r; out.g = gg * gg; out.b = b * b;
    return out;
  }
  TERRAIN.groundColor = groundColor;

  /* ============ LOD tile grid ============ */
  const LEVELS = [
    { size: 1500,  radius: 2, res: 40, skirt: 35,  bias: 0.0, trees: true  },
    { size: 4500,  radius: 2, res: 26, skirt: 120, bias: -2.5, trees: false },
    { size: 13500, radius: 1, res: 22, skirt: 400, bias: -8.0, trees: false }
  ];

  let groundMat = null;
  const tiles = new Map();     // key -> {mesh, trees?}
  let terrainGroup = null;

  function tileKey(L, i, j) { return L + ':' + i + ',' + j; }

  function buildTile(L, i, j) {
    const lv = LEVELS[L];
    const size = lv.size, res = lv.res;
    const x0 = i * size, z0 = j * size;
    const n = res + 1;
    const step = size / res;

    // grid + skirt ring vertex counts
    const gridCount = n * n;
    const skirtCount = 4 * n;
    const positions = new Float32Array((gridCount + skirtCount) * 3);
    const colors = new Float32Array((gridCount + skirtCount) * 3);

    for (let jz = 0; jz < n; jz++) {
      for (let ix = 0; ix < n; ix++) {
        const idx = (jz * n + ix) * 3;
        const x = x0 + ix * step, z = z0 + jz * step;
        positions[idx] = x;
        positions[idx + 1] = height(x, z) + lv.bias;
        positions[idx + 2] = z;
      }
    }

    // indices for grid
    const quadIdx = [];
    for (let jz = 0; jz < res; jz++) {
      for (let ix = 0; ix < res; ix++) {
        const a = jz * n + ix, b = a + 1, c = a + n, d = c + 1;
        quadIdx.push(a, c, b, b, c, d);
      }
    }

    // skirts: order N edge (jz=0), S edge (jz=res), W edge (ix=0), E edge (ix=res)
    const skirtStart = gridCount;
    let sv = skirtStart;
    const edgeIdx = new Array(skirtCount);
    let e = 0;
    function addSkirtVert(srcIdx) {
      positions[sv * 3] = positions[srcIdx * 3];
      positions[sv * 3 + 1] = positions[srcIdx * 3 + 1] - lv.skirt;
      positions[sv * 3 + 2] = positions[srcIdx * 3 + 2];
      edgeIdx[e++] = srcIdx;
      return sv++;
    }
    for (let ix = 0; ix < n; ix++) { // N
      const src = ix, sk = addSkirtVert(src);
      if (ix > 0) quadIdx.push(src - 1, sk - 1, src, src, sk - 1, sk);
    }
    for (let ix = 0; ix < n; ix++) { // S
      const src = res * n + ix, sk = addSkirtVert(src);
      if (ix > 0) quadIdx.push(src - 1, src, sk - 1, src, sk, sk - 1);
    }
    for (let jz = 0; jz < n; jz++) { // W
      const src = jz * n, sk = addSkirtVert(src);
      if (jz > 0) quadIdx.push(src - n, src, sk - 1, src, sk, sk - 1);
    }
    for (let jz = 0; jz < n; jz++) { // E
      const src = jz * n + res, sk = addSkirtVert(src);
      if (jz > 0) quadIdx.push(src - n, sk - 1, src, src, sk - 1, sk);
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setIndex(quadIdx);

    // analytic normals from the height field — identical across tile
    // borders at any LOD, so no lighting seams
    const nrm = new Float32Array((gridCount + skirtCount) * 3);
    // interior: central differences on the grid we already sampled;
    // borders: fresh height() samples (world-pos based, so identical
    // from both sides of a tile boundary — no lighting seams)
    for (let jz = 0; jz < n; jz++) {
      for (let ix = 0; ix < n; ix++) {
        const v = jz * n + ix;
        let hx, hz, span;
        if (ix > 0 && ix < res && jz > 0 && jz < res) {
          hx = positions[(v + 1) * 3 + 1] - positions[(v - 1) * 3 + 1];
          hz = positions[(v + n) * 3 + 1] - positions[(v - n) * 3 + 1];
          span = 2 * step;
        } else {
          const vx = positions[v * 3], vz = positions[v * 3 + 2];
          hx = height(vx + step, vz) - height(vx - step, vz);
          hz = height(vx, vz + step) - height(vx, vz - step);
          span = 2 * step;
        }
        const inv = 1 / Math.sqrt(hx * hx + span * span + hz * hz);
        nrm[v * 3] = -hx * inv; nrm[v * 3 + 1] = span * inv; nrm[v * 3 + 2] = -hz * inv;
      }
    }
    for (let k = 0; k < skirtCount; k++) {
      const sk = (skirtStart + k) * 3, src = edgeIdx[k] * 3;
      nrm[sk] = nrm[src]; nrm[sk + 1] = nrm[src + 1]; nrm[sk + 2] = nrm[src + 2];
    }
    geo.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));

    // vertex colours (grid from terrain; skirt = darkened top vertex so
    // exposed skirt walls read as shadowed cliff faces)
    const col = { r: 0, g: 0, b: 0 };
    for (let v = 0; v < gridCount; v++) {
      const vx = positions[v * 3], vy = positions[v * 3 + 1] - lv.bias, vz = positions[v * 3 + 2];
      groundColor(vx, vz, vy, nrm[v * 3 + 1], col);
      colors[v * 3] = col.r; colors[v * 3 + 1] = col.g; colors[v * 3 + 2] = col.b;
    }
    for (let k = 0; k < skirtCount; k++) {
      const sk = (skirtStart + k) * 3, src = edgeIdx[k] * 3;
      colors[sk] = colors[src] * 0.55; colors[sk + 1] = colors[src + 1] * 0.55; colors[sk + 2] = colors[src + 2] * 0.55;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    // world-anchored UVs for the detail texture (~1 repeat / 140 m)
    const uvs = new Float32Array((gridCount + skirtCount) * 2);
    for (let v = 0; v < gridCount + skirtCount; v++) {
      uvs[v * 2] = positions[v * 3] / 140;
      uvs[v * 2 + 1] = positions[v * 3 + 2] / 140;
    }
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));

    const mesh = new THREE.Mesh(geo, groundMat);
    mesh.frustumCulled = true;
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();

    const rec = { mesh, trees: null };
    if (lv.trees) rec.trees = buildTrees(x0, z0, size, i, j);
    return rec;
  }

  /* ============ trees ============ */
  let treeGeoConifer = null, treeGeoBroad = null, treeMat = null;
  const _tmpObj = new THREE.Object3D();

  function initTreeAssets() {
    // conifer: trunk + 2 stacked cones, merged manually into one geometry
    treeMat = new THREE.MeshLambertMaterial({ vertexColors: true });
    treeGeoConifer = mergeSimple([
      tint(new THREE.CylinderGeometry(0.28, 0.4, 2.4, 5), 0.35, 0.25, 0.16, 0, 1.2, 0),
      tint(new THREE.ConeGeometry(2.6, 4.4, 6), 0.10, 0.30, 0.13, 0, 4.2, 0),
      tint(new THREE.ConeGeometry(1.8, 3.4, 6), 0.12, 0.34, 0.14, 0, 6.6, 0)
    ]);
    treeGeoBroad = mergeSimple([
      tint(new THREE.CylinderGeometry(0.3, 0.45, 2.8, 5), 0.38, 0.27, 0.16, 0, 1.4, 0),
      tint(new THREE.IcosahedronGeometry(2.6, 0), 0.20, 0.42, 0.16, 0, 4.6, 0)
    ]);
  }
  function tint(geo, r, g, b, tx, ty, tz) {
    geo.translate(tx, ty, tz);
    r *= r; g *= g; b *= b;    // sRGB → linear (approx)
    const count = geo.attributes.position.count;
    const cols = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) { cols[i * 3] = r; cols[i * 3 + 1] = g; cols[i * 3 + 2] = b; }
    geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    return geo;
  }
  function mergeSimple(geos) {
    // minimal non-indexed merge (position/normal/color)
    let total = 0;
    const parts = geos.map(g => g.toNonIndexed());
    parts.forEach(g => total += g.attributes.position.count);
    const pos = new Float32Array(total * 3), nor = new Float32Array(total * 3), col = new Float32Array(total * 3);
    let off = 0;
    parts.forEach(g => {
      pos.set(g.attributes.position.array, off * 3);
      nor.set(g.attributes.normal.array, off * 3);
      col.set(g.attributes.color.array, off * 3);
      off += g.attributes.position.count;
      g.dispose();
    });
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    out.setAttribute('color', new THREE.BufferAttribute(col, 3));
    return out;
  }

  function nearFlat(x, z, margin) {
    for (let i = 0; i < flats.length; i++) {
      const f = flats[i];
      const dx = x - f.x, dz = z - f.z;
      if (dx * dx + dz * dz < (f.R2 + margin) * (f.R2 + margin)) return true;
    }
    return false;
  }

  function buildTrees(x0, z0, size, ti, tj) {
    const rand = U.rng((ti * 7349 + tj * 4801 + 991) >>> 0);
    const spots = [];
    const tries = 130;
    for (let k = 0; k < tries; k++) {
      const x = x0 + rand() * size, z = z0 + rand() * size;
      const forest = U.fbm(x * 0.0005 + 11.2, z * 0.0005 + 6.6, 4);
      if (forest < 0.56) continue;                       // only forested zones
      if (rand() > (forest - 0.5) * 2.4) continue;       // density ∝ forest noise
      const h = height(x, z);
      if (h < 4 || h > 1150) continue;                   // no beach / alpine trees
      const nyv = TERRAIN.normal(x, z);
      if (nyv.y < 0.86) continue;                        // too steep
      if (nearFlat(x, z, -350)) continue;                // keep airports clear
      spots.push({ x, z, h, s: 0.7 + rand() * 0.9, r: rand() * Math.PI * 2, broad: rand() < 0.35 });
    }
    if (!spots.length) return null;

    const group = new THREE.Group();
    for (const broad of [false, true]) {
      const list = spots.filter(s => s.broad === broad);
      if (!list.length) continue;
      const im = new THREE.InstancedMesh(broad ? treeGeoBroad : treeGeoConifer, treeMat, list.length);
      list.forEach((s, idx) => {
        _tmpObj.position.set(s.x, s.h - 0.3, s.z);
        _tmpObj.rotation.set(0, s.r, 0);
        _tmpObj.scale.setScalar(s.s * 1.9);
        _tmpObj.updateMatrix();
        im.setMatrixAt(idx, _tmpObj.matrix);
      });
      im.instanceMatrix.needsUpdate = true;
      im.frustumCulled = true;
      group.add(im);
    }
    return group;
  }

  /* ============ water ============ */
  let waterMesh = null, waterUniforms = null;

  function initWater(scene) {
    const geo = new THREE.CircleGeometry(W.viewFar * 1.25, 48);
    geo.rotateX(-Math.PI / 2);
    waterUniforms = {
      uTime:    { value: 0 },
      uSunDir:  { value: new THREE.Vector3(0, 1, 0) },
      uSunCol:  { value: new THREE.Color(1, 0.95, 0.85) },
      uDeep:    { value: new THREE.Color(0x0d3a52) },
      uShallow: { value: new THREE.Color(0x1d6a80) },
      uNight:   { value: 0 },
      uFogColor:{ value: new THREE.Color(0x88aacc) },
      uFogNear: { value: 100 }, uFogFar: { value: W.viewFar }
    };
    const mat = new THREE.ShaderMaterial({
      uniforms: waterUniforms,
      vertexShader: `
        varying vec3 vWorld;
        void main(){
          vec4 wp = modelMatrix * vec4(position,1.0);
          vWorld = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }`,
      fragmentShader: `
        uniform float uTime, uNight, uFogNear, uFogFar;
        uniform vec3 uSunDir, uSunCol, uDeep, uShallow, uFogColor;
        varying vec3 vWorld;
        float wnoise(vec2 p){
          return sin(p.x*0.08+uTime*0.9)*sin(p.y*0.061+uTime*0.7)
               + 0.5*sin(p.x*0.023-uTime*0.5)*sin(p.y*0.031+uTime*0.4);
        }
        void main(){
          vec2 p = vWorld.xz;
          float w  = wnoise(p);
          float w2 = wnoise(p*3.1+13.0)*0.5;
          vec3 nrm = normalize(vec3((w+w2)*0.06, 1.0, (w-w2)*0.06));
          vec3 viewDir = normalize(cameraPosition - vWorld);
          float fres = pow(1.0 - max(dot(viewDir, nrm), 0.0), 3.0);
          vec3 base = mix(uDeep, uShallow, 0.35 + 0.3*w2);
          // sun glint
          vec3 hv = normalize(viewDir + normalize(uSunDir));
          float spec = pow(max(dot(nrm, hv), 0.0), 220.0) * max(uSunDir.y,0.0);
          vec3 col = base * (0.35 + 0.65*max(uSunDir.y,0.05));
          col = mix(col, uFogColor*0.9, fres*0.55);
          col += uSunCol * spec * 2.2;
          col *= (1.0 - uNight*0.72);
          float d = distance(cameraPosition, vWorld);
          float f = smoothstep(uFogNear, uFogFar, d);
          col = mix(col, uFogColor, f);
          gl_FragColor = vec4(col, 1.0);
        }`
    });
    waterMesh = new THREE.Mesh(geo, mat);
    waterMesh.renderOrder = -1;
    scene.add(waterMesh);
  }

  /* ============ airports (visuals) ============ */
  const nightMats = [];  // materials whose emissive tracks night factor
  let windsocks = [];

  function makeRunwayTexture(a) {
    const cv = document.createElement('canvas');
    const LPX = 1024, WPX = 64;
    cv.width = LPX; cv.height = WPX;
    const g = cv.getContext('2d');
    g.fillStyle = '#333336'; g.fillRect(0, 0, LPX, WPX);
    // weathering streaks
    for (let i = 0; i < 260; i++) {
      const x = Math.random() * LPX;
      g.fillStyle = 'rgba(0,0,0,' + (Math.random() * 0.12) + ')';
      g.fillRect(x, 0, 1 + Math.random() * 3, WPX);
    }
    // centreline dashes
    g.fillStyle = '#e8e8e8';
    for (let x = 40; x < LPX - 40; x += 56) g.fillRect(x, WPX / 2 - 1.5, 30, 3);
    // thresholds
    for (const xs of [6, LPX - 22]) {
      for (let k = 0; k < 6; k++) {
        g.fillRect(xs, 5 + k * 9.6, 16, 5);
      }
    }
    // touchdown markers
    for (const xs of [90, LPX - 106]) {
      g.fillRect(xs, 10, 26, 5); g.fillRect(xs, WPX - 15, 26, 5);
    }
    // runway numbers (heading based)
    const n1 = Math.round(a.hdg / 10), n2 = Math.round((((a.hdg + 180) % 360)) / 10);
    g.save();
    g.translate(58, WPX / 2); g.rotate(Math.PI / 2);
    g.fillStyle = '#ddd'; g.font = 'bold 20px sans-serif'; g.textAlign = 'center';
    g.fillText(U.pad2(n1 === 0 ? 36 : n1), 0, 7);
    g.restore();
    g.save();
    g.translate(LPX - 58, WPX / 2); g.rotate(-Math.PI / 2);
    g.fillStyle = '#ddd'; g.font = 'bold 20px sans-serif'; g.textAlign = 'center';
    g.fillText(U.pad2(n2 === 0 ? 36 : n2), 0, 7);
    g.restore();
    const tex = new THREE.CanvasTexture(cv);
    tex.anisotropy = 4;
    tex.encoding = THREE.sRGBEncoding;
    return tex;
  }

  function buildAirport(scene, a) {
    const g = new THREE.Group();
    const hdg = U.rad(a.hdg);

    // runway strip
    const rw = new THREE.Mesh(
      new THREE.PlaneGeometry(a.len, a.wid),
      new THREE.MeshLambertMaterial({ map: makeRunwayTexture(a) })
    );
    rw.rotation.x = -Math.PI / 2;
    rw.rotation.z = -hdg + Math.PI / 2;
    rw.position.set(a.x, a.elev + 0.25, a.z);
    g.add(rw);

    // apron beside the runway
    const apron = new THREE.Mesh(
      new THREE.PlaneGeometry(220, 160),
      new THREE.MeshLambertMaterial({ color: U.lin(0x45464a) })
    );
    apron.rotation.x = -Math.PI / 2;
    const apx = a.x + a.perpx * (a.wid / 2 + 110), apz = a.z + a.perpz * (a.wid / 2 + 110);
    apron.position.set(apx, a.elev + 0.22, apz);
    g.add(apron);

    // tower
    const towerMat = new THREE.MeshLambertMaterial({ color: U.lin(0xcfd4da) });
    const cabMat = new THREE.MeshLambertMaterial({ color: U.lin(0x2b3d4d), emissive: 0x1a2a3a, emissiveIntensity: 0 });
    nightMats.push({ m: cabMat, e: 0x86c8ff, i: 0.9 });
    const tower = new THREE.Group();
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 3.2, 24, 8), towerMat);
    shaft.position.y = 12;
    const cab = new THREE.Mesh(new THREE.CylinderGeometry(5.4, 4.4, 5, 8), cabMat);
    cab.position.y = 26;
    tower.add(shaft, cab);
    tower.position.set(apx + a.perpx * 100, a.elev, apz + a.perpz * 100);
    g.add(tower);

    // hangars
    const hangMat = new THREE.MeshLambertMaterial({ color: U.lin(0x8f9aa5) });
    const roofMat = new THREE.MeshLambertMaterial({ color: U.lin(0x64707c) });
    for (let k = 0; k < 2; k++) {
      const hg = new THREE.Group();
      const body = new THREE.Mesh(new THREE.BoxGeometry(30, 9, 22), hangMat);
      body.position.y = 4.5;
      const roof = new THREE.Mesh(new THREE.CylinderGeometry(11, 11, 30, 12, 1, false, 0, Math.PI), roofMat);
      roof.rotation.z = Math.PI / 2;
      roof.position.y = 9;
      hg.add(body, roof);
      hg.rotation.y = -hdg;
      hg.position.set(
        apx + a.dirx * (k * 46 - 23) + a.perpx * 60,
        a.elev,
        apz + a.dirz * (k * 46 - 23) + a.perpz * 60
      );
      g.add(hg);
    }

    // windsock
    const sock = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 7, 5),
      new THREE.MeshLambertMaterial({ color: U.lin(0xdddddd) }));
    pole.position.y = 3.5;
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.8, 3.4, 8, 1, true),
      new THREE.MeshLambertMaterial({ color: U.lin(0xff7722), side: THREE.DoubleSide }));
    cone.rotation.z = Math.PI / 2;      // horizontal, pointing +x before yaw
    cone.position.y = 6.8;
    sock.add(pole, cone);
    sock.position.set(a.x + a.perpx * (a.wid / 2 + 26) + a.dirx * (a.len * 0.32),
      a.elev, a.z + a.perpz * (a.wid / 2 + 26) + a.dirz * (a.len * 0.32));
    g.add(sock);
    windsocks.push({ group: sock, cone });

    // runway edge + threshold lights (instanced)
    const nSide = Math.floor(a.len / 60);
    const total = nSide * 2 + 12;
    const lightGeo = new THREE.SphereGeometry(0.55, 6, 5);
    const lightMat = new THREE.MeshBasicMaterial({ color: U.lin(0xffdd88) });
    nightMats.push({ m: lightMat, basic: true });
    const lights = new THREE.InstancedMesh(lightGeo, lightMat, total);
    let li = 0;
    for (let s = -1; s <= 1; s += 2) {
      for (let k = 0; k < nSide; k++) {
        const t = -a.len / 2 + 30 + k * 60;
        _tmpObj.position.set(
          a.x + a.dirx * t + a.perpx * s * (a.wid / 2 + 2),
          a.elev + 0.6,
          a.z + a.dirz * t + a.perpz * s * (a.wid / 2 + 2));
        _tmpObj.rotation.set(0, 0, 0); _tmpObj.scale.setScalar(1);
        _tmpObj.updateMatrix();
        lights.setMatrixAt(li++, _tmpObj.matrix);
      }
    }
    // green/red thresholds approximated with 6 lights each end (kept same colour for simplicity)
    for (let end = -1; end <= 1; end += 2) {
      for (let k = 0; k < 6; k++) {
        const s = (k / 5 - 0.5) * a.wid;
        _tmpObj.position.set(
          a.x + a.dirx * end * (a.len / 2 + 4) + a.perpx * s,
          a.elev + 0.6,
          a.z + a.dirz * end * (a.len / 2 + 4) + a.perpz * s);
        _tmpObj.updateMatrix();
        lights.setMatrixAt(li++, _tmpObj.matrix);
      }
    }
    lights.instanceMatrix.needsUpdate = true;
    g.add(lights);

    scene.add(g);
  }

  /* ============ city ============ */
  let cityCenter = null;

  function buildCity(scene) {
    const bay = CFG.AIRPORTS[2];
    const cx = bay.x + 2400, cz = bay.z + 1700;
    const elev = Math.max(baseHeight(cx, cz), 6);
    flats.push({ x: cx, z: cz, elev, R1: 850, R2: 1900 });
    cityCenter = { x: cx, z: cz, elev };

    const rand = U.rng(20177);
    const geo = new THREE.BoxGeometry(1, 1, 1);
    geo.translate(0, 0.5, 0);
    const mat = new THREE.MeshLambertMaterial({ color: U.lin(0xffffff), emissive: 0x223344, emissiveIntensity: 0 });
    nightMats.push({ m: mat, e: 0xffcf7a, i: 0.55 });
    const count = 150;
    const im = new THREE.InstancedMesh(geo, mat, count);
    const shade = new THREE.Color();
    let placed = 0;
    for (let k = 0; k < 400 && placed < count; k++) {
      // grid streets with jitter
      const gx = (Math.floor(rand() * 12) - 6) * 110 + (rand() - 0.5) * 30;
      const gz = (Math.floor(rand() * 12) - 6) * 110 + (rand() - 0.5) * 30;
      const d = Math.hypot(gx, gz);
      if (d > 750) continue;
      const hgt = 12 + rand() * rand() * 80 * (1 - d / 900);
      _tmpObj.position.set(cx + gx, elev, cz + gz);
      _tmpObj.rotation.set(0, rand() < 0.5 ? 0 : Math.PI / 2, 0);
      _tmpObj.scale.set(24 + rand() * 34, hgt, 24 + rand() * 34);
      _tmpObj.updateMatrix();
      im.setMatrixAt(placed, _tmpObj.matrix);
      const tone = 0.55 + rand() * 0.4;
      shade.setRGB(tone * 0.9, tone * 0.93, tone).convertSRGBToLinear();
      im.setColorAt(placed, shade);
      placed++;
    }
    im.count = placed;
    im.instanceMatrix.needsUpdate = true;
    if (im.instanceColor) im.instanceColor.needsUpdate = true;
    scene.add(im);
  }

  /* ============ wind farm ============ */
  const turbines = [];

  function buildWindFarm(scene) {
    const spots = [];
    const rand = U.rng(5150);
    // hunt for a ridge near Highridge airport
    for (let k = 0; k < 200 && spots.length < 8; k++) {
      const x = 9000 + rand() * 6000, z = -4000 - rand() * 5000;
      const h = baseHeight(x, z);
      if (h > 550 && h < 1250 && TERRAIN.normal(x, z).y > 0.92 && !nearFlat(x, z, 200)) {
        if (spots.every(s => Math.hypot(s.x - x, s.z - z) > 360)) spots.push({ x, z, h });
      }
    }
    const poleMat = new THREE.MeshLambertMaterial({ color: U.lin(0xe8ecf0) });
    for (const s of spots) {
      const grp = new THREE.Group();
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 2.0, 48, 7), poleMat);
      pole.position.y = 24;
      const hub = new THREE.Mesh(new THREE.SphereGeometry(1.6, 8, 6), poleMat);
      hub.position.set(0, 48, -2);
      const rotor = new THREE.Group();
      for (let b = 0; b < 3; b++) {
        const blade = new THREE.Mesh(new THREE.BoxGeometry(1.4, 20, 0.35), poleMat);
        blade.position.y = 10;
        const arm = new THREE.Group();
        arm.add(blade);
        arm.rotation.z = b * Math.PI * 2 / 3;
        rotor.add(arm);
      }
      rotor.position.set(0, 48, -2.6);
      grp.add(pole, hub, rotor);
      grp.position.set(s.x, s.h, s.z);
      grp.rotation.y = rand() * Math.PI * 2;
      scene.add(grp);
      turbines.push({ rotor, speed: 0.5 + rand() * 0.6 });
    }
  }

  /* ============ ships ============ */
  const ships = [];

  function buildShips(scene) {
    const rand = U.rng(9021);
    const hullMat = new THREE.MeshLambertMaterial({ color: U.lin(0x8a2f2f) });
    const topMat = new THREE.MeshLambertMaterial({ color: U.lin(0xe8e8e8) });
    for (let k = 0; k < 4; k++) {
      // pick a sea spot
      let x = 0, z = 0, ok = false;
      for (let t = 0; t < 60 && !ok; t++) {
        const ang = rand() * Math.PI * 2, r = 20000 + rand() * 16000;
        x = Math.cos(ang) * r; z = Math.sin(ang) * r;
        ok = baseHeight(x, z) < -12;
      }
      if (!ok) continue;
      const grp = new THREE.Group();
      const hull = new THREE.Mesh(new THREE.BoxGeometry(62, 8, 12), hullMat);
      hull.position.y = 2.5;
      const sup = new THREE.Mesh(new THREE.BoxGeometry(12, 12, 10), topMat);
      sup.position.set(-18, 12, 0);
      const stack = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 2, 7, 6),
        new THREE.MeshLambertMaterial({ color: U.lin(0xcc4444) }));
      stack.position.set(-18, 21, 0);
      grp.add(hull, sup, stack);
      grp.position.set(x, 0, z);
      scene.add(grp);
      ships.push({ grp, cx: x, cz: z, r: 900 + rand() * 1500, a: rand() * Math.PI * 2, w: 0.004 + rand() * 0.004 });
    }
  }

  /* ============ radio tower ============ */
  let beaconLight = null, radioTop = null;

  function buildRadioTower(scene) {
    // find the island's highest sampled point
    let best = { h: -1, x: 0, z: 0 };
    for (let i = 0; i < 4000; i++) {
      const x = (U.hash2(i, 77) - 0.5) * 60000, z = (U.hash2(i, 913) - 0.5) * 60000;
      const h = baseHeight(x, z);
      if (h > best.h) best = { h, x, z };
    }
    TERRAIN.peak = best;
    const grp = new THREE.Group();
    const mat = new THREE.MeshLambertMaterial({ color: U.lin(0xcc3333) });
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 2.6, 60, 6), mat);
    mast.position.y = 30;
    grp.add(mast);
    beaconLight = new THREE.Mesh(new THREE.SphereGeometry(2.2, 8, 6),
      new THREE.MeshBasicMaterial({ color: U.lin(0xff2222) }));
    beaconLight.position.y = 62;
    grp.add(beaconLight);
    radioTop = { x: best.x, y: best.h + 62, z: best.z };
    grp.position.set(best.x, best.h, best.z);
    scene.add(grp);
  }

  /* ============ public API ============ */

  function makeDetailTexture() {
    const cv = document.createElement('canvas');
    const N = 256;
    cv.width = cv.height = N;
    const c = cv.getContext('2d');
    const img = c.createImageData(N, N);
    for (let j = 0; j < N; j++) {
      for (let i = 0; i < N; i++) {
        // tileable-ish multi-scale noise around mid grey
        let v = 0;
        v += (U.hash2(i & 255, j & 255) - 0.5) * 0.16;
        v += (U.vnoise(i * 0.11, j * 0.11) - 0.5) * 0.30;
        v += (U.vnoise(i * 0.031 + 40, j * 0.031 + 9) - 0.5) * 0.22;
        const g8 = U.clamp(0.72 + v, 0, 1) * 255;
        const p = (j * N + i) * 4;
        img.data[p] = img.data[p + 1] = img.data[p + 2] = g8;
        img.data[p + 3] = 255;
      }
    }
    c.putImageData(img, 0, 0);
    const tex = new THREE.CanvasTexture(cv);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = 4;
    return tex;
  }

  TERRAIN.init = function (scene) {
    groundMat = new THREE.MeshLambertMaterial({ vertexColors: true, map: makeDetailTexture() });
    initTreeAssets();

    // resolve airport frames + flatten zones
    for (const a of CFG.AIRPORTS) {
      const h = U.rad(a.hdg);
      a.dirx = Math.sin(h); a.dirz = -Math.cos(h);
      a.perpx = Math.cos(h); a.perpz = Math.sin(h);
      a.elev = U.clamp(baseHeight(a.x, a.z), 8, 950);
      flats.push({ x: a.x, z: a.z, elev: a.elev, R1: Math.max(a.len * 0.62, 950), R2: Math.max(a.len * 0.62, 950) + 1650 });
    }

    buildCity(scene);           // adds its own flatten zone (before tiles are built)
    initWater(scene);
    for (const a of CFG.AIRPORTS) buildAirport(scene, a);
    buildWindFarm(scene);
    buildShips(scene);
    buildRadioTower(scene);

    terrainGroup = new THREE.Group();
    scene.add(terrainGroup);
  };

  // create/evict tiles around the given position; budget = max builds this call
  TERRAIN.update = function (px, pz, budget) {
    budget = budget === undefined ? 2 : budget;
    const wanted = new Set();
    for (let L = 0; L < LEVELS.length; L++) {
      const lv = LEVELS[L];
      const ci = Math.floor(px / lv.size), cj = Math.floor(pz / lv.size);
      for (let dj = -lv.radius; dj <= lv.radius; dj++) {
        for (let di = -lv.radius; di <= lv.radius; di++) {
          wanted.add(tileKey(L, ci + di, cj + dj));
        }
      }
    }
    // evict
    for (const [key, rec] of tiles) {
      if (!wanted.has(key)) {
        terrainGroup.remove(rec.mesh);
        rec.mesh.geometry.dispose();
        if (rec.trees) { terrainGroup.remove(rec.trees); rec.trees.children.forEach(c => c.dispose && c.dispose()); }
        tiles.delete(key);
      }
    }
    // build missing (nearest level first)
    let built = 0;
    for (const key of wanted) {
      if (tiles.has(key)) continue;
      if (built >= budget) break;
      const m = key.match(/^(\d+):(-?\d+),(-?\d+)$/);
      const rec = buildTile(+m[1], +m[2], +m[3]);
      terrainGroup.add(rec.mesh);
      if (rec.trees) terrainGroup.add(rec.trees);
      tiles.set(key, rec);
      built++;
    }
    return built;
  };

  // synchronous full build (loading screen)
  TERRAIN.buildAll = function (px, pz) {
    while (TERRAIN.update(px, pz, 8) > 0) { /* keep building */ }
  };

  // per-frame animation of world objects
  const _wsq = new THREE.Quaternion();
  TERRAIN.animate = function (dt, t, camPos, windVec, nightFactor) {
    if (waterMesh) {
      waterMesh.position.set(camPos.x, 0, camPos.z);
      waterUniforms.uTime.value = t;
      waterUniforms.uNight.value = nightFactor;
    }
    for (const tb of turbines) tb.rotor.rotation.z += dt * tb.speed;
    for (const sh of ships) {
      sh.a += sh.w * dt;
      const nx = sh.cx + Math.cos(sh.a) * sh.r, nz = sh.cz + Math.sin(sh.a) * sh.r;
      sh.grp.rotation.y = -sh.a - Math.PI / 2;
      sh.grp.position.set(nx, 0, nz);
    }
    // windsocks point downwind, cone lifts with wind speed
    const wspd = Math.hypot(windVec.x, windVec.z);
    for (const ws of windsocks) {
      ws.group.rotation.y = Math.atan2(windVec.x, windVec.z) - Math.PI / 2;
      ws.cone.rotation.z = Math.PI / 2 + U.clamp(1 - wspd / 8, 0, 1) * 0.9;
    }
    if (beaconLight) beaconLight.visible = (Math.floor(t * 0.8) % 2 === 0) || nightFactor < 0.4;
  };

  // set emissive materials for night
  TERRAIN.setNight = function (f) {
    for (const rec of nightMats) {
      if (rec.basic) { rec.m.color.setHex(f > 0.35 ? 0xffdd88 : 0x555544); continue; }
      rec.m.emissive.setHex(rec.e || 0x000000);
      rec.m.emissiveIntensity = (rec.i || 0.6) * U.sstep(0.25, 0.7, f);
    }
  };

  TERRAIN.cityCenter = () => cityCenter;
  TERRAIN.waterUniforms = () => waterUniforms;
  TERRAIN.tileCount = () => tiles.size;
})();
