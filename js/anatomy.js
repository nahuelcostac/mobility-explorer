/* Esqueleto anatómico procedural con Three.js.
 * Unidades: metros. La persona mira hacia +Z, +Y es arriba y +X es su lado IZQUIERDO.
 * Convención de ángulos sagitales (igual que kinematics.js): 0° = hacia arriba, + = hacia delante.
 * Cada hueso es una malla propia (para resaltarlo, señalarlo con el ratón o colorearlo). */
(function () {
  const ME = (window.ME = window.ME || {});
  const T = window.THREE;
  const D2R = Math.PI / 180;
  const V = (x, y, z) => new T.Vector3(x, y, z);
  const UP = V(0, 1, 0);

  /* ------------------------------------------------------------------
   * Utilidades de geometría
   * ------------------------------------------------------------------ */
  function prep(g) {
    let out = g.index ? g.toNonIndexed() : g;
    if (out !== g) g.dispose();
    for (const k of Object.keys(out.attributes)) if (!['position', 'normal', 'uv'].includes(k)) out.deleteAttribute(k);
    if (!out.attributes.normal) out.computeVertexNormals();
    if (!out.attributes.uv) out.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array((out.attributes.position.count) * 2), 2));
    return out;
  }
  function merge(list) {
    const g = T.BufferGeometryUtils.mergeBufferGeometries(list.filter(Boolean).map(prep), false);
    g.computeBoundingSphere();
    return g;
  }
  // Esfera (elipsoide) en un punto
  function sph(c, r, s = [1, 1, 1], seg = 14) {
    const g = new T.SphereGeometry(r, seg, Math.max(8, Math.round(seg * 0.7)));
    g.scale(s[0], s[1], s[2]);
    g.translate(c.x, c.y, c.z);
    return g;
  }
  // Cilindro (cono truncado) entre dos puntos
  function cyl(a, b, ra, rb = ra, seg = 10) {
    const d = new T.Vector3().subVectors(b, a);
    const len = d.length();
    const g = new T.CylinderGeometry(rb, ra, len, seg, 1, false);
    g.translate(0, len / 2, 0);
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(UP, d.normalize()));
    g.translate(a.x, a.y, a.z);
    return g;
  }
  // Tubo con sección elíptica variable a lo largo de una curva suave
  function loft(points, rx, rz, opt = {}) {
    const curve = new T.CatmullRomCurve3(points, false, 'centripetal');
    const segs = opt.segs || Math.max(8, points.length * 6);
    const radial = opt.radial || 10;
    const ref = opt.ref || V(1, 0, 0);
    const rAt = (arr, u) => {
      if (typeof arr === 'number') return arr;
      const f = u * (arr.length - 1);
      const i = Math.min(arr.length - 2, Math.floor(f));
      const k = f - i;
      return arr[i] * (1 - k) + arr[i + 1] * k;
    };
    const pos = [];
    const idx = [];
    const centers = [];
    for (let i = 0; i <= segs; i++) {
      const u = i / segs;
      const p = curve.getPointAt(u);
      const t = curve.getTangentAt(u).normalize();
      let b = ref.clone().sub(t.clone().multiplyScalar(ref.dot(t)));
      if (b.lengthSq() < 1e-6) b = V(0, 0, 1).sub(t.clone().multiplyScalar(t.z));
      b.normalize();
      const n = new T.Vector3().crossVectors(t, b).normalize();
      const ax = rAt(rx, u), az = rAt(rz, u);
      centers.push(p);
      for (let j = 0; j < radial; j++) {
        const a = (j / radial) * Math.PI * 2;
        const q = p.clone().addScaledVector(b, Math.cos(a) * ax).addScaledVector(n, Math.sin(a) * az);
        pos.push(q.x, q.y, q.z);
      }
    }
    for (let i = 0; i < segs; i++) {
      for (let j = 0; j < radial; j++) {
        const a = i * radial + j, b2 = i * radial + ((j + 1) % radial);
        const c = a + radial, d = b2 + radial;
        idx.push(a, c, b2, b2, c, d);
      }
    }
    if (opt.caps !== false) {
      const c0 = pos.length / 3; pos.push(centers[0].x, centers[0].y, centers[0].z);
      const c1 = pos.length / 3; const e = centers[centers.length - 1]; pos.push(e.x, e.y, e.z);
      for (let j = 0; j < radial; j++) {
        idx.push(c0, j, (j + 1) % radial);
        const base = segs * radial;
        idx.push(c1, base + ((j + 1) % radial), base + j);
      }
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }
  // Superficie (parche) a partir de una función (u, v) -> Vector3, con grosor
  function patch(fn, nu, nv, thick = 0.004) {
    const pos = [], idx = [];
    const grid = [];
    for (let i = 0; i <= nu; i++) {
      grid.push([]);
      for (let j = 0; j <= nv; j++) grid[i].push(fn(i / nu, j / nv));
    }
    const normalAt = (i, j) => {
      const a = grid[Math.min(nu, i + 1)][j].clone().sub(grid[Math.max(0, i - 1)][j]);
      const b = grid[i][Math.min(nv, j + 1)].clone().sub(grid[i][Math.max(0, j - 1)]);
      return new T.Vector3().crossVectors(a, b).normalize();
    };
    for (const side of [1, -1]) {
      for (let i = 0; i <= nu; i++) {
        for (let j = 0; j <= nv; j++) {
          const p = grid[i][j].clone().addScaledVector(normalAt(i, j), (side * thick) / 2);
          pos.push(p.x, p.y, p.z);
        }
      }
    }
    const W = nv + 1, off = (nu + 1) * W;
    for (let i = 0; i < nu; i++) {
      for (let j = 0; j < nv; j++) {
        const a = i * W + j, b = a + 1, c = a + W, d = c + 1;
        idx.push(a, c, b, b, c, d);
        idx.push(off + a, off + b, off + c, off + b, off + d, off + c);
      }
    }
    // bordes
    const edge = (ia, ib) => { idx.push(ia, ib, off + ia, ib, off + ib, off + ia); };
    for (let i = 0; i < nu; i++) { edge(i * W, (i + 1) * W); edge((i + 1) * W + nv, i * W + nv); }
    for (let j = 0; j < nv; j++) { edge(j + 1, j); edge(nu * W + j, nu * W + j + 1); }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }
  // Espejo en X: invierte también el orden de los vértices de cada triángulo para conservar las normales
  const mirrorX = (g) => {
    g.scale(-1, 1, 1);
    if (g.index) {
      const idx = g.index;
      for (let i = 0; i < idx.count; i += 3) { const a = idx.getX(i + 1); idx.setX(i + 1, idx.getX(i + 2)); idx.setX(i + 2, a); }
    } else {
      for (const name of Object.keys(g.attributes)) {
        const at = g.attributes[name];
        for (let i = 0; i < at.count; i += 3) {
          for (let c = 0; c < at.itemSize; c++) {
            const a = at.array[(i + 1) * at.itemSize + c];
            at.array[(i + 1) * at.itemSize + c] = at.array[(i + 2) * at.itemSize + c];
            at.array[(i + 2) * at.itemSize + c] = a;
          }
        }
        at.needsUpdate = true;
      }
    }
    g.computeVertexNormals();
    return g;
  };

  /* ------------------------------------------------------------------
   * Columna: tabla de vértebras (de abajo arriba)
   * h = altura del cuerpo vertebral, disc = disco por debajo, rx/rz = semiejes del cuerpo,
   * abs = orientación sagital del eje en bipedestación (lordosis / cifosis)
   * ------------------------------------------------------------------ */
  const SPINE = [
    ['L5', 'L', 0.027, 0.011, 0.025, 0.018, 26], ['L4', 'L', 0.028, 0.011, 0.025, 0.018, 15],
    ['L3', 'L', 0.027, 0.010, 0.024, 0.017, 5], ['L2', 'L', 0.026, 0.009, 0.023, 0.017, -3],
    ['L1', 'L', 0.025, 0.008, 0.022, 0.016, -9],
    ['T12', 'T', 0.024, 0.006, 0.019, 0.015, -11], ['T11', 'T', 0.023, 0.006, 0.018, 0.0145, -11],
    ['T10', 'T', 0.022, 0.0055, 0.017, 0.014, -9], ['T9', 'T', 0.021, 0.005, 0.016, 0.0135, -6],
    ['T8', 'T', 0.020, 0.005, 0.0155, 0.013, -3], ['T7', 'T', 0.019, 0.005, 0.015, 0.0125, 0],
    ['T6', 'T', 0.018, 0.0045, 0.0145, 0.012, 3], ['T5', 'T', 0.018, 0.0045, 0.014, 0.0115, 6],
    ['T4', 'T', 0.017, 0.0045, 0.0135, 0.011, 9], ['T3', 'T', 0.017, 0.0045, 0.013, 0.0105, 12],
    ['T2', 'T', 0.016, 0.0045, 0.013, 0.010, 14], ['T1', 'T', 0.016, 0.0045, 0.0125, 0.0095, 15],
    ['C7', 'C', 0.014, 0.0045, 0.011, 0.0085, 11], ['C6', 'C', 0.013, 0.0045, 0.0105, 0.008, 6],
    ['C5', 'C', 0.013, 0.0045, 0.010, 0.0078, 1], ['C4', 'C', 0.013, 0.0045, 0.010, 0.0078, -3],
    ['C3', 'C', 0.013, 0.0045, 0.0098, 0.0076, -6], ['C2', 'C', 0.016, 0.0045, 0.0095, 0.0075, -8],
    ['C1', 'C', 0.010, 0.004, 0.0095, 0.0075, -9],
  ].map(([id, region, h, disc, rx, rz, abs], i) => ({ id, region, h, disc, rx, rz, abs, i }));
  ME.SPINE = SPINE;
  ME.SPINE_INDEX = Object.fromEntries(SPINE.map((s) => [s.id, s.i]));
  const REGION_NAME = { L: 'lumbar', T: 'torácica', C: 'cervical' };

  function vertebraGeo(v) {
    const { rx, rz, h, region, id } = v;
    const parts = [];
    const canalR = region === 'L' ? 0.0095 : region === 'T' ? 0.0075 : 0.0075;
    const th = region === 'L' ? 0.0062 : region === 'T' ? 0.0047 : 0.0036;
    const y0 = v.disc / 2; // el cuerpo empieza encima de la mitad superior del disco inferior
    const cy = y0 + h * 0.5;
    const cz = -(rz + canalR * 0.85);
    if (id !== 'C1') {
      // cuerpo vertebral con "cintura"
      const prof = [[0, 0], [1, 0], [1.04, 0.07], [0.9, 0.5], [1.04, 0.93], [1, 1], [0, 1]].map(([r, y]) => new T.Vector2(r * rx, y * h));
      const body = new T.LatheGeometry(prof, 20);
      body.scale(1, 1, rz / rx);
      body.translate(0, y0, 0);
      parts.push(body);
      // arco vertebral (pedículos + láminas)
      const ring = new T.TorusGeometry(canalR + th * 0.5, th * 0.55, 8, 22);
      ring.rotateX(Math.PI / 2);
      ring.scale(1, region === 'L' ? 2.2 : 1.8, 1);
      ring.translate(0, cy, cz);
      parts.push(ring);
    } else {
      // atlas: anillo sin cuerpo con masas laterales
      const ring = new T.TorusGeometry(0.019, 0.0035, 8, 26);
      ring.rotateX(Math.PI / 2);
      ring.scale(1.05, 1.4, 1);
      ring.translate(0, cy, -0.006);
      parts.push(ring);
      for (const sx of [-1, 1]) parts.push(sph(V(sx * 0.016, cy, 0.0), 0.0075, [1, 1, 1.4]));
      for (const sx of [-1, 1]) parts.push(cyl(V(sx * 0.02, cy, -0.002), V(sx * 0.037, cy + 0.001, -0.004), 0.004, 0.0035, 8));
      parts.push(sph(V(0, cy, -0.026), 0.0045, [1.2, 1, 1]));
    }
    if (id === 'C2') parts.push(cyl(V(0, y0 + h, -0.002), V(0, y0 + h + 0.015, -0.002), 0.0045, 0.0035, 10), sph(V(0, y0 + h + 0.015, -0.002), 0.0036));
    if (id !== 'C1') {
      // apófisis espinosa
      const back = V(0, cy, cz - canalR - th * 0.4);
      if (region === 'L') {
        const g = new T.BoxGeometry(0.008, h * 0.75, 0.03);
        g.translate(back.x, back.y - 0.002, back.z - 0.013);
        parts.push(g, sph(V(0, back.y - 0.002, back.z - 0.029), 0.0055, [0.8, 1.8, 0.8]));
      } else if (region === 'T') {
        const a = 52 + (v.i - 5) * -1.2; // más inclinadas en la zona media
        const len = 0.036;
        const tip = V(0, back.y - Math.sin(a * D2R) * len, back.z - Math.cos(a * D2R) * len);
        parts.push(cyl(back, tip, 0.0045, 0.0025, 8), sph(tip, 0.004));
      } else {
        const len = id === 'C7' ? 0.03 : id === 'C2' ? 0.02 : 0.016;
        const tip = V(0, back.y - len * 0.25, back.z - len);
        parts.push(cyl(back, tip, 0.0035, 0.0022, 8));
        if (id === 'C7') parts.push(sph(tip, 0.0045));
        else for (const sx of [-1, 1]) parts.push(sph(V(sx * 0.003, tip.y, tip.z), 0.0028)); // bífida
      }
      // apófisis transversas
      for (const sx of [-1, 1]) {
        const base = V(sx * (canalR + th * 0.6), cy + (region === 'L' ? 0.001 : 0.002), cz + 0.002);
        if (region === 'L') {
          parts.push(cyl(base, V(sx * (canalR + 0.032), cy + 0.002, cz - 0.004), 0.0042, 0.0028, 8));
        } else if (region === 'T') {
          const tip = V(sx * (canalR + 0.022), cy + 0.004, cz - 0.012);
          parts.push(cyl(base, tip, 0.0042, 0.0034, 8), sph(tip, 0.0042));
        } else {
          parts.push(cyl(base, V(sx * (canalR + 0.013), cy, cz + 0.006), 0.0034, 0.003, 8));
        }
        // carillas articulares superiores e inferiores
        const fx = sx * (canalR + th * 0.2);
        parts.push(cyl(V(fx, cy + h * 0.15, cz + 0.0015), V(fx, y0 + h + v.disc * 0.9, cz - 0.001), 0.0032, 0.0026, 7));
        parts.push(cyl(V(fx, cy - h * 0.15, cz - 0.003), V(fx, y0 - v.disc * 0.4, cz - 0.0045), 0.003, 0.0026, 7));
      }
    }
    return merge(parts);
  }

  function discGeo(v, below) {
    const rx = (v.rx + (below ? below.rx : v.rx)) / 2 * 0.97;
    const rz = (v.rz + (below ? below.rz : v.rz)) / 2 * 0.97;
    const g = new T.CylinderGeometry(rx, rx, v.disc * 0.98, 20, 1);
    g.scale(1, 1, rz / rx);
    return g;
  }

  /* ------------------------------------------------------------------
   * Pelvis (en el marco de la pelvis: origen = punto medio entre caderas)
   * ------------------------------------------------------------------ */
  const HIP_W = 0.088;
  const S1 = V(0, 0.1, -0.047);

  function iliumGeo(sx) {
    const crest = new T.CatmullRomCurve3([V(0.04, 0.1, -0.085), V(0.09, 0.15, -0.06), V(0.14, 0.158, -0.012), V(0.15, 0.135, 0.028), V(0.118, 0.086, 0.062)]);
    const base = new T.CatmullRomCurve3([V(0.044, 0.064, -0.07), V(0.062, 0.018, -0.05), V(0.085, 0.028, -0.014), V(0.096, 0.032, 0.03), V(0.104, 0.048, 0.054)]);
    const g = patch((u, v) => {
      const a = crest.getPoint(u), b = base.getPoint(u);
      const p = a.clone().lerp(b, v);
      // fosa ilíaca cóncava hacia dentro y hacia delante
      const bulge = Math.sin(Math.PI * u) * Math.sin(Math.PI * v) * 0.016;
      p.x -= bulge; p.z += bulge * 0.4;
      return p;
    }, 18, 8, 0.0055);
    const rim = loft(crest.getPoints(14), 0.0055, 0.0075, { ref: UP });
    const parts = [g, rim];
    // acetábulo
    const cup = new T.SphereGeometry(0.03, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.5);
    cup.rotateZ(Math.PI / 2);
    cup.translate(HIP_W, 0, 0);
    parts.push(cup);
    const rimA = new T.TorusGeometry(0.03, 0.006, 8, 24);
    rimA.rotateY(Math.PI / 2);
    rimA.translate(HIP_W - 0.002, 0, 0);
    parts.push(rimA);
    // pubis e isquion alrededor del agujero obturador
    parts.push(loft([V(0.085, -0.008, 0.032), V(0.05, -0.022, 0.064), V(0.022, -0.036, 0.074), V(0.006, -0.038, 0.072)], 0.0085, 0.0085));
    parts.push(loft([V(0.006, -0.036, 0.071), V(0.007, -0.052, 0.068), V(0.006, -0.068, 0.062)], 0.008, 0.009));
    parts.push(loft([V(0.006, -0.066, 0.062), V(0.03, -0.083, 0.04), V(0.06, -0.093, -0.012), V(0.067, -0.088, -0.032)], [0.007, 0.0075, 0.012, 0.014], [0.007, 0.0075, 0.012, 0.012]));
    parts.push(loft([V(0.067, -0.086, -0.032), V(0.074, -0.05, -0.045), V(0.084, -0.02, -0.03), V(0.088, -0.01, -0.012)], [0.013, 0.012, 0.014, 0.014], 0.012));
    parts.push(sph(V(0.062, -0.03, -0.052), 0.005, [1, 1, 1.3])); // espina ciática
    const g2 = merge(parts);
    if (sx < 0) mirrorX(g2);
    return g2;
  }

  function sacrumGeo() {
    const pts = [S1.clone(), V(0, 0.067, -0.073), V(0, 0.028, -0.088), V(0, -0.008, -0.088), V(0, -0.033, -0.074)];
    const parts = [loft(pts, [0.054, 0.05, 0.036, 0.022, 0.012], [0.019, 0.017, 0.012, 0.009, 0.006], { ref: V(1, 0, 0), radial: 16 })];
    // alas sacras hacia las articulaciones sacroilíacas
    for (const sx of [-1, 1]) parts.push(loft([V(sx * 0.02, 0.088, -0.058), V(sx * 0.045, 0.078, -0.066), V(sx * 0.05, 0.05, -0.072)], 0.009, 0.012));
    return merge(parts);
  }
  function coccyxGeo() {
    return merge([sph(V(0, -0.046, -0.063), 0.0065, [1.2, 0.8, 1]), sph(V(0, -0.056, -0.053), 0.0052, [1.1, 0.8, 1]), sph(V(0, -0.063, -0.044), 0.0042)]);
  }

  /* ------------------------------------------------------------------
   * Miembro inferior (marcos locales: hueso apuntando a -Y)
   * ------------------------------------------------------------------ */
  const FEMUR_L = 0.43, TIBIA_L = 0.43;
  function femurGeo(sx) {
    const p = [];
    p.push(sph(V(0, 0, 0), 0.0245, [1, 1, 1], 20));
    p.push(cyl(V(0, -0.002, 0), V(sx * 0.047, -0.036, -0.004), 0.0145, 0.017, 12));
    p.push(sph(V(sx * 0.058, -0.03, -0.008), 0.018, [1, 1.35, 1.1]));
    p.push(sph(V(sx * 0.018, -0.077, -0.013), 0.009));
    p.push(loft([V(sx * 0.05, -0.035, -0.004), V(sx * 0.04, -0.1, 0.004), V(sx * 0.026, -0.24, 0.009), V(sx * 0.012, -0.35, 0.005), V(0, -0.405, -0.002)],
      [0.019, 0.0155, 0.0135, 0.015, 0.024], [0.017, 0.0145, 0.0135, 0.015, 0.019], { radial: 14 }));
    for (const s of [-1, 1]) p.push(sph(V(s * 0.023, -FEMUR_L + 0.012, -0.007), 0.021, [0.95, 1, 1.25], 18));
    p.push(sph(V(0, -FEMUR_L + 0.018, 0.016), 0.014, [1.4, 1, 0.6])); // tróclea
    return merge(p);
  }
  function patellaGeo() { return sph(V(0, 0.015, 0.046), 0.021, [1, 1.15, 0.45], 16); }
  function tibiaGeo(sx) {
    const p = [];
    p.push(loft([V(0, -0.006, -0.004), V(0, -0.034, 0), V(0, -0.085, 0.004), V(0, -0.2, 0.005), V(0, -0.36, 0), V(0, -0.41, 0)],
      [0.041, 0.034, 0.02, 0.0145, 0.0165, 0.024], [0.028, 0.026, 0.019, 0.0155, 0.016, 0.02], { radial: 16 }));
    p.push(sph(V(0, -0.062, 0.024), 0.009, [1, 1.4, 0.8]));
    p.push(sph(V(-sx * 0.021, -0.417, 0.003), 0.009, [1, 1.6, 1.1]));
    return merge(p);
  }
  function fibulaGeo(sx) {
    return merge([
      sph(V(sx * 0.033, -0.046, -0.016), 0.0095),
      loft([V(sx * 0.033, -0.05, -0.016), V(sx * 0.031, -0.2, -0.012), V(sx * 0.03, -0.33, -0.009), V(sx * 0.031, -0.415, -0.008)], [0.0065, 0.0055, 0.0055, 0.0085], [0.0065, 0.0055, 0.0055, 0.008]),
      sph(V(sx * 0.032, -0.428, -0.009), 0.0085, [1, 1.7, 1.2]),
    ]);
  }
  const MTP = V(0, -0.068, 0.15);
  const MET = [0, 1, 2, 3, 4].map((i) => ({
    base: [-0.021 + i * 0.012, -0.043 - i * 0.002, 0.077 - i * 0.004],
    head: [-0.03 + i * 0.016, -0.068 + i * 0.001, [0.152, 0.156, 0.148, 0.14, 0.128][i]],
    r: [0.0085, 0.0058, 0.0055, 0.0055, 0.0058][i],
  }));
  function footGeo(sx) {
    const p = [];
    const L = (x, y, z) => V(sx * x, y, z); // x>0 = lateral
    p.push(sph(L(0, -0.012, 0.008), 0.018, [1, 0.8, 1.35]));                                   // astrágalo
    p.push(loft([L(0.004, -0.028, 0.012), L(0.006, -0.045, -0.03), L(0.005, -0.061, -0.064)], [0.015, 0.017, 0.016], [0.016, 0.019, 0.016])); // calcáneo
    p.push(sph(L(-0.009, -0.028, 0.04), 0.014, [1.1, 0.75, 0.6]));                             // navicular
    p.push(sph(L(0.02, -0.048, 0.043), 0.012, [1, 1, 1.2]));                                    // cuboides
    for (const x of [-0.021, -0.008, 0.005]) p.push(sph(L(x, -0.037, 0.064), 0.0075, [0.85, 1.4, 1.2])); // cuñas
    for (const m of MET) {
      const b = L(m.base[0], m.base[1], m.base[2]);
      const h = L(m.head[0], m.head[1], m.head[2]);
      p.push(cyl(b, h, m.r * 1.15, m.r * 0.75, 8), sph(h, m.r * 1.05));
    }
    return merge(p);
  }
  function toesGeo(sx) {
    // en el marco de la articulación metatarsofalángica
    const p = [];
    MET.forEach((m, i) => {
      let q = V(sx * m.head[0], m.head[1], m.head[2]).sub(MTP);
      q.z += m.r * 0.6;
      const lens = i === 0 ? [0.03, 0.024] : [0.022, 0.012, 0.009].map((l) => l * (1 - (i - 1) * 0.07));
      const r = i === 0 ? 0.0072 : 0.0042;
      lens.forEach((l, k) => {
        const drop = k === lens.length - 1 ? -0.004 : -0.0015;
        const e = q.clone().add(V(sx * (i - 2) * 0.0015, drop, l));
        p.push(cyl(q, e, r, r * 0.85, 7), sph(e, r * 0.9, [1, 1, 1], 8));
        q = e;
      });
    });
    return merge(p);
  }

  /* ------------------------------------------------------------------
   * Miembro superior
   * ------------------------------------------------------------------ */
  const HUMERUS_L = 0.3, FOREARM_L = 0.25;
  function humerusGeo(sx) {
    return merge([
      sph(V(-sx * 0.004, 0.003, -0.004), 0.0235, [1, 1, 1], 18),
      sph(V(sx * 0.013, -0.008, 0.009), 0.012),
      loft([V(0, -0.018, 0), V(0, -0.1, 0.002), V(0, -0.22, 0.001), V(0, -0.278, -0.004)], [0.016, 0.0115, 0.0125, 0.024], [0.015, 0.011, 0.0105, 0.012], { radial: 12 }),
      sph(V(-sx * 0.031, -0.288, -0.004), 0.0085),
      sph(V(sx * 0.027, -0.287, -0.002), 0.0068),
      cyl(V(-sx * 0.024, -0.296, 0.003), V(sx * 0.022, -0.296, 0.003), 0.0115, 0.0105, 14),
    ]);
  }
  function ulnaGeo(sx) {
    return merge([
      sph(V(-sx * 0.008, 0.006, -0.016), 0.0105, [1, 1.6, 1.1]),
      loft([V(-sx * 0.008, -0.004, -0.008), V(-sx * 0.011, -0.1, -0.004), V(-sx * 0.015, -0.243, -0.001)], [0.0115, 0.0072, 0.006], [0.012, 0.0075, 0.006]),
      sph(V(-sx * 0.017, -0.248, -0.002), 0.0055),
    ]);
  }
  function radiusGeo(sx) {
    return merge([
      cyl(V(sx * 0.014, -0.004, 0.004), V(sx * 0.014, -0.016, 0.004), 0.0105, 0.0105, 14),
      loft([V(sx * 0.014, -0.016, 0.004), V(sx * 0.017, -0.13, 0.007), V(sx * 0.013, -0.243, 0.004)], [0.006, 0.0075, 0.0145], [0.006, 0.0072, 0.01]),
      sph(V(sx * 0.024, -0.247, 0.003), 0.0048),
    ]);
  }
  // Mano: palma hacia +Z, dedos hacia -Y, pulgar hacia el lado lateral (sx). Dedos semiflexionados (agarre)
  function handGeo(sx, curl = 0.55) {
    const p = [];
    for (let row = 0; row < 2; row++) for (let k = 0; k < 4; k++) p.push(sph(V(sx * (-0.018 + k * 0.012), -0.007 - row * 0.013, 0.002), 0.0062, [1, 0.85, 0.85], 10));
    const fingers = [[0.017, 1, 0.068], [0.005, 1.06, 0.066], [-0.007, 1, 0.062], [-0.018, 0.82, 0.056]];
    for (const [x, sc, mlen] of fingers) {
      const b = V(sx * x, -0.027, 0.002);
      let q = V(sx * x * 1.1, -0.027 - mlen, 0.004);
      p.push(cyl(b, q, 0.0055, 0.0045, 8), sph(q, 0.0052, [1, 1, 1], 8));
      let ang = 0;
      for (const l of [0.042 * sc, 0.026 * sc, 0.019 * sc]) {
        ang += curl;
        const e = q.clone().add(V(0, -Math.cos(ang) * l, Math.sin(ang) * l));
        p.push(cyl(q, e, 0.0047, 0.0039, 7), sph(e, 0.0041, [1, 1, 1], 8));
        q = e;
      }
    }
    // pulgar
    let q = V(sx * 0.023, -0.018, 0.006);
    const m = V(sx * 0.04, -0.05, 0.022);
    p.push(cyl(q, m, 0.0062, 0.0052, 8), sph(m, 0.0055, [1, 1, 1], 8));
    q = m;
    let dir = V(sx * 0.25, -0.75, 0.62).normalize();
    for (const l of [0.032, 0.026]) {
      const e = q.clone().addScaledVector(dir, l);
      p.push(cyl(q, e, 0.0055, 0.0045, 7), sph(e, 0.0045, [1, 1, 1], 8));
      q = e;
      dir = V(-sx * 0.35, -0.55, 0.75).normalize();
    }
    return merge(p);
  }

  /* ------------------------------------------------------------------
   * Cráneo (marco del atlas, C1)
   * ------------------------------------------------------------------ */
  function craniumGeo() {
    return merge([
      sph(V(0, 0.082, 0.004), 0.074, [1, 1.08, 1.27], 30),                 // bóveda craneal
      sph(V(0, 0.038, 0.066), 0.048, [1.08, 0.95, 0.85], 22),              // macizo facial
      sph(V(0, 0.07, 0.088), 0.03, [1.6, 0.55, 0.6], 16),                  // arcos superciliares
      ...[-1, 1].map((sx) => sph(V(sx * 0.052, 0.046, 0.07), 0.014, [1, 0.8, 1])),               // pómulos
      ...[-1, 1].map((sx) => loft([V(sx * 0.055, 0.045, 0.07), V(sx * 0.067, 0.046, 0.04), V(sx * 0.066, 0.042, 0.012)], 0.0045, 0.006, { ref: UP })),
      ...[-1, 1].map((sx) => sph(V(sx * 0.05, 0.018, -0.01), 0.011, [0.8, 1.3, 1])),             // mastoides
      loft([V(-0.03, 0.017, 0.071), V(-0.018, 0.015, 0.09), V(0, 0.014, 0.097), V(0.018, 0.015, 0.09), V(0.03, 0.017, 0.071)], 0.0055, 0.004, { ref: UP }), // dientes superiores
    ]);
  }
  function mandibleGeo() {
    const pts = [V(0.05, 0.035, 0.002), V(0.049, 0.003, 0.012), V(0.038, -0.008, 0.052), V(0.016, -0.011, 0.084), V(0, -0.012, 0.091),
      V(-0.016, -0.011, 0.084), V(-0.038, -0.008, 0.052), V(-0.049, 0.003, 0.012), V(-0.05, 0.035, 0.002)];
    return merge([
      loft(pts, [0.006, 0.012, 0.011, 0.012, 0.013, 0.012, 0.011, 0.012, 0.006], 0.0055, { ref: UP, segs: 60 }),
      loft([V(-0.028, 0.006, 0.066), V(-0.015, 0.007, 0.084), V(0, 0.007, 0.089), V(0.015, 0.007, 0.084), V(0.028, 0.006, 0.066)], 0.005, 0.0038, { ref: UP }),
      ...[-1, 1].map((sx) => sph(V(sx * 0.05, 0.037, 0.0), 0.006, [1.4, 1, 1])),
    ]);
  }
  function cavitiesGeo() {
    return merge([
      ...[-1, 1].map((sx) => sph(V(sx * 0.031, 0.06, 0.094), 0.0175, [1, 0.9, 0.55])),
      sph(V(0, 0.036, 0.106), 0.009, [0.75, 1.3, 0.5]),
    ]);
  }

  /* ------------------------------------------------------------------
   * Construcción del esqueleto
   * ------------------------------------------------------------------ */
  const BONE_NAMES = {
    pelvis_L: 'Coxal izquierdo (ilion, isquion y pubis)', pelvis_R: 'Coxal derecho (ilion, isquion y pubis)', sacrum: 'Sacro', coccyx: 'Cóccix',
    femur: 'Fémur', patella: 'Rótula', tibia: 'Tibia', fibula: 'Peroné', foot: 'Tarso y metatarsianos', toes: 'Falanges del pie',
    humerus: 'Húmero', ulna: 'Cúbito', radius: 'Radio', hand: 'Mano (carpo, metacarpo y falanges)', scapula: 'Escápula', clavicle: 'Clavícula',
    sternum: 'Esternón', cranium: 'Cráneo', mandible: 'Mandíbula', rib: 'Costilla', cartilage: 'Cartílago costal',
  };
  const SIDE_TXT = { L: 'izquierdo', R: 'derecho' };

  ME.buildSkeleton = function (opts = {}) {
    const mats = opts.materials;
    const rig = { root: new T.Group(), parts: {}, meshes: [], spine: {}, legs: {}, arms: {}, girdle: {}, envelope: [] };
    const add = (parent, geo, id, info, matKey = 'bone', cast = true) => {
      const mesh = new T.Mesh(geo, opts.ghost ? mats.ghost : mats.make(matKey));
      if (opts.ghost && matKey === 'cavity') mesh.visible = false;
      mesh.castShadow = cast && !opts.ghost;
      mesh.receiveShadow = !opts.ghost;
      mesh.userData = { id, ...info };
      parent.add(mesh);
      rig.parts[id] = mesh;
      rig.meshes.push(mesh);
      return mesh;
    };

    const pelvis = new T.Group();
    rig.root.add(pelvis);
    rig.pelvis = pelvis;
    add(pelvis, iliumGeo(1), 'pelvis_L', { name: BONE_NAMES.pelvis_L, group: 'pelvis', side: 'L' });
    add(pelvis, iliumGeo(-1), 'pelvis_R', { name: BONE_NAMES.pelvis_R, group: 'pelvis', side: 'R' });
    add(pelvis, sacrumGeo(), 'sacrum', { name: BONE_NAMES.sacrum, group: 'spine' });
    add(pelvis, coccyxGeo(), 'coccyx', { name: BONE_NAMES.coccyx, group: 'spine' });

    // --- columna ---
    let parent = pelvis;
    let prev = null;
    const frames = [];
    for (const v of SPINE) {
      const g = new T.Group();
      if (!prev) g.position.copy(S1).add(V(0, v.disc / 2, 0));
      else g.position.set(0, prev.disc / 2 + prev.h + v.disc / 2, 0);
      parent.add(g);
      add(g, vertebraGeo(v), v.id, { name: `Vértebra ${v.id}`, group: 'spine', vertebra: v.id, region: REGION_NAME[v.region] });
      const discId = `disc_${v.id}`;
      const lower = prev ? prev.id : 'S1';
      add(g, discGeo(v, prev), discId, { name: `Disco intervertebral ${v.id}–${lower}`, group: 'disc', vertebra: v.id, disc: true }, 'disc', false);
      rig.spine[v.id] = g;
      frames.push(g);
      parent = g;
      prev = v;
    }
    const top = SPINE[SPINE.length - 1];
    const skull = new T.Group();
    skull.position.set(0, top.disc / 2 + top.h, 0);
    rig.spine.C1.add(skull);
    rig.skull = skull;
    add(skull, craniumGeo(), 'cranium', { name: BONE_NAMES.cranium, group: 'skull' });
    add(skull, mandibleGeo(), 'mandible', { name: BONE_NAMES.mandible, group: 'skull' });
    add(skull, cavitiesGeo(), 'cavities', { name: 'Órbitas y cavidad nasal', group: 'skull' }, 'cavity', false);

    // postura neutra: pelvis corregida para que la cabeza quede sobre las caderas
    const setNeutral = (delta) => {
      pelvis.rotation.set(delta * D2R, 0, 0);
      let prevAbs = 0;
      for (const v of SPINE) { rig.spine[v.id].rotation.set((v.abs - prevAbs) * D2R, 0, 0); prevAbs = v.abs; }
      skull.rotation.set((0 - prevAbs) * D2R, 0, 0);
      rig.root.updateMatrixWorld(true);
    };
    let delta = 0;
    for (let it = 0; it < 4; it++) {
      setNeutral(delta);
      const c1 = rig.spine.C1.getWorldPosition(V(0, 0, 0));
      delta += Math.atan2(-c1.z + 0.005, c1.y) / D2R;
    }
    setNeutral(delta);
    rig.delta = delta;
    const wp = (obj) => obj.getWorldPosition(V(0, 0, 0));
    const C = Object.fromEntries(SPINE.map((v) => [v.id, rig.spine[v.id].localToWorld(V(0, v.disc / 2 + v.h / 2, 0))]));
    const toLocal = (frame, p) => frame.worldToLocal(p.clone());

    // --- esternón ---
    const stTop = C.T2.clone().add(V(0, -0.012, 0.112));
    const stMid = C.T6.clone().add(V(0, 0, 0.142));
    const stLow = C.T9.clone().add(V(0, 0.012, 0.152));
    const stTip = C.T10.clone().add(V(0, 0.01, 0.15));
    const sFrame = rig.spine.T5;
    add(sFrame, merge([
      loft([stTop, stMid, stLow].map((p) => toLocal(sFrame, p)), [0.026, 0.016, 0.014], [0.006, 0.0055, 0.005], { ref: V(1, 0, 0), radial: 14 }),
      loft([stLow, stTip].map((p) => toLocal(sFrame, p)), [0.009, 0.004], [0.004, 0.003], { ref: V(1, 0, 0) }),
    ]), 'sternum', { name: BONE_NAMES.sternum, group: 'thorax' });

    // --- costillas ---
    const HALF_W = [0.058, 0.086, 0.102, 0.115, 0.124, 0.131, 0.135, 0.136, 0.133, 0.126, 0.112, 0.096];
    const DROP = [0.03, 0.048, 0.06, 0.07, 0.078, 0.085, 0.09, 0.092, 0.092, 0.085, 0.06, 0.045];
    for (let k = 1; k <= 12; k++) {
      const vid = `T${k}`;
      const frame = rig.spine[vid];
      const c = C[vid];
      const w = HALF_W[k - 1], dr = DROP[k - 1];
      const sv = SPINE[ME.SPINE_INDEX[vid]];
      const stAttach = k <= 7 ? new T.CatmullRomCurve3([stTop, stMid, stLow]).getPoint(Math.min(1, (k - 1) / 6.2)) : stLow.clone().add(V(0, -0.012 * (k - 7), -0.004 * (k - 7)));
      for (const sx of [1, -1]) {
        const side = sx > 0 ? 'L' : 'R';
        const P = (x, y, z) => toLocal(frame, c.clone().add(V(sx * x, y, z)));
        const zFront = k <= 10 ? 0.105 + k * 0.004 : 0.03 - (k - 11) * 0.03;
        const endX = k <= 10 ? Math.max(0.03, w * (k <= 7 ? 0.42 : 0.55 + (k - 8) * 0.08)) : w * 0.75;
        const pts = [
          P(sv.rx + 0.003, 0.004, -0.006),
          P(sv.rx + 0.02, 0.006, -0.03),
          P(w * 0.6, -dr * 0.08, -0.05),
          P(w * 0.96, -dr * 0.35, -0.012),
          P(w * 0.92, -dr * 0.62, zFront * 0.55),
          P(endX, -dr, zFront),
        ];
        if (k >= 11) pts.splice(5, 1, P(w * 0.8, -dr * 0.85, zFront));
        const hgt = 0.0055 + (k > 2 && k < 11 ? 0.0025 : 0);
        add(frame, merge([loft(pts, hgt, 0.0032, { ref: V(0, 1, 0), segs: 40, radial: 8 }), sph(pts[0], 0.0045), sph(pts[1], 0.0042)]),
          `rib${k}_${side}`, { name: `${BONE_NAMES.rib} ${k} (${SIDE_TXT[side]})`, group: 'thorax', side });
        if (k <= 10) {
          const end = toLocal(frame, c.clone().add(V(sx * endX, -dr, zFront)));
          const target = toLocal(frame, stAttach.clone().add(V(sx * (k <= 7 ? 0.014 + k * 0.001 : 0.03 + (k - 8) * 0.012), 0, -0.004)));
          const mid = end.clone().lerp(target, 0.5).add(V(0, k > 6 ? 0.012 : 0.004, 0.004));
          add(frame, loft([end, mid, target], 0.0045, 0.003, { ref: V(0, 1, 0), radial: 8 }),
            `cart${k}_${side}`, { name: `${BONE_NAMES.cartilage} ${k} (${SIDE_TXT[side]})`, group: 'thorax', side }, 'cartilage', false);
        }
      }
    }

    // --- cintura escapular y brazos (colgados del marco de T3) ---
    const shFrame = rig.spine.T3;
    rig.shoulderFrame = shFrame;
    for (const sx of [1, -1]) {
      const side = sx > 0 ? 'L' : 'R';
      const sc = stTop.clone().add(V(sx * 0.022, 0.006, -0.006));
      const ac = C.T2.clone().add(V(sx * 0.168, 0.022, 0.012));
      const girdle = new T.Group();
      girdle.position.copy(toLocal(shFrame, sc));
      shFrame.add(girdle);
      rig.girdle[side] = girdle;
      const gl = (p) => girdle.worldToLocal(p.clone());
      girdle.updateMatrixWorld(true);
      add(girdle, loft([sc, sc.clone().add(V(sx * 0.05, 0.008, 0.004)), sc.clone().add(V(sx * 0.1, 0.014, -0.03)), ac].map(gl), [0.0075, 0.0058, 0.006, 0.0085], [0.0075, 0.0055, 0.0055, 0.0045], { ref: UP }),
        `clavicle_${side}`, { name: `${BONE_NAMES.clavicle} ${SIDE_TXT[side].replace('o', 'a').replace('izquierda', 'izquierda')}`, group: 'shoulder', side });
      // escápula
      const scapG = new T.Group();
      const scapCenter = C.T5.clone().add(V(sx * 0.098, 0.004, -0.07));
      scapG.position.copy(gl(scapCenter));
      girdle.add(scapG);
      scapG.updateMatrixWorld(true);
      const sl = (p) => scapG.worldToLocal(p.clone());
      const sup = C.T2.clone().add(V(sx * 0.072, 0.0, -0.062));
      const inf = C.T7.clone().add(V(sx * 0.088, -0.008, -0.07));
      const glen = C.T3.clone().add(V(sx * 0.158, -0.004, -0.002));
      const scapPatch = patch((u, v) => {
        // triángulo: medial (sup→inf) a lateral (glenoide)
        const med = sup.clone().lerp(inf, u);
        const p = med.lerp(glen.clone().add(V(0, (0.5 - u) * 0.02, 0)), v * (1 - u * 0.75));
        p.z += Math.sin(Math.PI * v) * 0.01 * (1 - u); // curvatura sobre la parrilla costal
        return sl(p);
      }, 14, 8, 0.004);
      const spineRoot = sup.clone().lerp(inf, 0.28);
      const acromion = ac.clone().add(V(sx * 0.004, -0.006, 0.004));
      add(scapG, merge([
        scapPatch,
        loft([spineRoot, spineRoot.clone().lerp(acromion, 0.5).add(V(0, 0.006, -0.012)), acromion].map(sl), [0.004, 0.007, 0.011], [0.006, 0.01, 0.006], { ref: V(0, 0, 1) }),
        loft([sup.clone().lerp(glen, 0.72).add(V(0, 0.012, 0.004)), glen.clone().add(V(-sx * 0.012, 0.02, 0.03)), glen.clone().add(V(-sx * 0.005, 0.012, 0.045))].map(sl), 0.0045, 0.0045),
        sph(sl(glen), 0.016, [0.5, 1.3, 1]),
        loft([sup, inf].map(sl), 0.0035, 0.0035),
        loft([inf, glen.clone().add(V(0, -0.02, -0.01))].map(sl), 0.005, 0.004),
      ]), `scapula_${side}`, { name: `${BONE_NAMES.scapula} ${SIDE_TXT[side].replace('o', 'a')}`, group: 'shoulder', side });
      rig.girdle[side + 'scap'] = scapG;

      // húmero
      const shoulder = new T.Group();
      shoulder.position.copy(toLocal(shFrame, glen.clone().add(V(sx * 0.024, -0.002, 0.004))));
      shFrame.add(shoulder);
      add(shoulder, humerusGeo(sx), `humerus_${side}`, { name: `${BONE_NAMES.humerus} ${SIDE_TXT[side]}`, group: 'arm', side });
      const elbow = new T.Group();
      elbow.position.set(0, -HUMERUS_L, 0);
      shoulder.add(elbow);
      add(elbow, ulnaGeo(sx), `ulna_${side}`, { name: `${BONE_NAMES.ulna} ${SIDE_TXT[side]}`, group: 'arm', side });
      add(elbow, radiusGeo(sx), `radius_${side}`, { name: `${BONE_NAMES.radius} ${SIDE_TXT[side]}`, group: 'arm', side });
      const wrist = new T.Group();
      wrist.position.set(0, -FOREARM_L, 0);
      elbow.add(wrist);
      add(wrist, handGeo(sx), `hand_${side}`, { name: `${BONE_NAMES.hand} ${SIDE_TXT[side].replace('o', 'a')}`, group: 'arm', side });
      const grip = new T.Object3D();
      grip.position.set(0, -0.072, 0.018);
      wrist.add(grip);
      rig.arms[side] = { shoulder, elbow, wrist, grip, sx };
    }

    // --- piernas ---
    for (const sx of [1, -1]) {
      const side = sx > 0 ? 'L' : 'R';
      const hip = new T.Group();
      hip.position.set(sx * HIP_W, 0, 0);
      hip.rotation.order = 'YXZ';
      pelvis.add(hip);
      add(hip, femurGeo(sx), `femur_${side}`, { name: `${BONE_NAMES.femur} ${SIDE_TXT[side]}`, group: 'leg', side });
      const knee = new T.Group();
      knee.position.set(0, -FEMUR_L, 0);
      hip.add(knee);
      add(knee, tibiaGeo(sx), `tibia_${side}`, { name: `${BONE_NAMES.tibia} ${SIDE_TXT[side].replace('o', 'a')}`, group: 'leg', side });
      add(knee, fibulaGeo(sx), `fibula_${side}`, { name: `${BONE_NAMES.fibula} ${SIDE_TXT[side]}`, group: 'leg', side });
      add(knee, patellaGeo(), `patella_${side}`, { name: `${BONE_NAMES.patella} ${SIDE_TXT[side].replace('o', 'a')}`, group: 'leg', side });
      const ankle = new T.Group();
      ankle.position.set(0, -TIBIA_L, 0);
      knee.add(ankle);
      add(ankle, footGeo(sx), `foot_${side}`, { name: `${BONE_NAMES.foot} (${SIDE_TXT[side]})`, group: 'foot', side });
      const toes = new T.Group();
      toes.position.copy(MTP);
      ankle.add(toes);
      add(toes, toesGeo(sx), `toes_${side}`, { name: `${BONE_NAMES.toes} (${SIDE_TXT[side]})`, group: 'foot', side });
      rig.legs[side] = { hip, knee, ankle, toes, sx };
    }
    rig.root.updateMatrixWorld(true);
    rig.mtpY0 = 0.079 - 0.068;
    rig.SEG = { FEMUR_L, TIBIA_L, HUMERUS_L, FOREARM_L, HIP_W };
    void wp;
    return rig;
  };

  /* ------------------------------------------------------------------
   * Silueta translúcida ("rayos X") que sigue al esqueleto
   * ------------------------------------------------------------------ */
  ME.buildEnvelope = function (rig, material) {
    const out = [];
    const capsule = (parent, a, b, r, sx = [1, 1]) => {
      const len = a.distanceTo(b);
      const g = new T.CapsuleGeometry(r, Math.max(0.001, len), 8, 18);
      g.scale(sx[0], 1, sx[1]);
      const m = new T.Mesh(g, material);
      m.position.copy(a).add(b).multiplyScalar(0.5);
      m.quaternion.setFromUnitVectors(UP, b.clone().sub(a).normalize());
      m.renderOrder = 10;
      parent.add(m);
      out.push(m);
    };
    const ell = (parent, c, r, s) => {
      const m = new T.Mesh(new T.SphereGeometry(r, 32, 22), material);
      m.scale.set(s[0], s[1], s[2]);
      m.position.copy(c);
      m.renderOrder = 10;
      parent.add(m);
      out.push(m);
    };
    for (const side of ['L', 'R']) {
      const L = rig.legs[side];
      capsule(L.hip, V(L.sx * 0.012, -0.02, 0.004), V(0, -0.4, 0), 0.075, [0.95, 1.05]);
      capsule(L.knee, V(0, -0.02, 0.0), V(0, -0.37, -0.01), 0.052, [0.95, 1.1]);
      capsule(L.ankle, V(0, -0.045, -0.04), V(0, -0.05, 0.13), 0.042, [1.0, 0.75]);
      const A = rig.arms[side];
      capsule(A.shoulder, V(0, 0.0, 0.0), V(0, -0.27, 0), 0.048, [1, 1]);
      capsule(A.elbow, V(0, -0.01, 0), V(0, -0.23, 0), 0.037, [1.05, 0.85]);
      capsule(A.wrist, V(0, -0.02, 0.01), V(0, -0.08, 0.015), 0.03, [1.2, 0.55]);
    }
    ell(rig.pelvis, V(0, 0.05, -0.005), 0.12, [1.42, 1.0, 1.0]);
    ell(rig.spine.L3, V(0, 0.01, 0.04), 0.13, [1.18, 0.95, 0.95]);
    ell(rig.spine.T7, V(0, 0.02, 0.055), 0.14, [1.22, 1.35, 0.98]);
    capsule(rig.spine.C5, V(0, -0.02, 0.01), V(0, 0.04, 0.012), 0.05, [1, 1]);
    ell(rig.skull, V(0, 0.07, 0.03), 0.1, [0.82, 1.1, 1.05]);
    return out;
  };
})();
