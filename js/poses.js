/* Poses 3D y animaciones de cada movimiento a partir del modelo biomecánico.
 * Una pose usa la convención sagital de kinematics.js (0° = arriba, + = hacia delante) en coordenadas del cuerpo:
 *   lt/ut/hd: inclinación del tronco inferior, tronco superior y cabeza
 *   phi: flexión (+) o extensión (−) lumbar compensatoria, repartida entre L5–S1 … L1–T12
 *   legs[L|R]: t (muslo), s (tibia), a (flexión plantar del pie), toes (ángulo de los dedos, 0 = planos), abd, rotY
 *   arms[L|R]: ua (brazo), fa (antebrazo), ha (mano), abd (separación), pron (pronación)
 *   scap[L|R]: up (rotación superior escapular), elev (elevación / encogimiento)
 *   anchor: qué parte del cuerpo se fija al mundo (pies, manos, cadera…) · ik: manos a un punto */
(function () {
  const ME = (window.ME = window.ME || {});
  const D2R = Math.PI / 180;
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const clamp01 = (x) => clamp(x, 0, 1);
  const ease = (x) => x * x * (3 - 2 * x);
  const angleOf = (a, b) => Math.atan2(b[0] - a[0], b[1] - a[1]) / D2R;
  const wrap = (a) => ((((a + 180) % 360) + 360) % 360) - 180;

  /* ---------------- Reparto segmentario de la columna ---------------- */
  const LUMBAR_W = { L5: 0.29, L4: 0.26, L3: 0.2, L2: 0.14, L1: 0.11 };
  const THOR_IDS = ['T12', 'T11', 'T10', 'T9', 'T8', 'T7', 'T6', 'T5', 'T4', 'T3', 'T2', 'T1'];
  const THOR_W = (() => {
    const w = THOR_IDS.map((_, i) => Math.exp(-((i - 4.5) ** 2) / (2 * 3.2 ** 2)));
    const s = w.reduce((a, b) => a + b, 0);
    return Object.fromEntries(THOR_IDS.map((id, i) => [id, w[i] / s]));
  })();
  const CERV_W = 1 / 8;

  /* ---------------- Aplicar una pose al esqueleto ---------------- */
  const tmp = () => new THREE.Vector3();
  ME.applyPose = function (rig, P) {
    const seg = {};
    const frameAbs = {};
    rig.root.position.set(0, 0, 0);
    rig.root.rotation.set(P.flip ? Math.PI : 0, 0, 0);
    const pelvisAbs = rig.delta + P.lt - (P.phi || 0);
    rig.pelvis.rotation.set(pelvisAbs * D2R, 0, 0);
    let abs = pelvisAbs;
    let prevBase = 0;
    const thExtra = P.ut - P.lt;
    const cExtra = (P.hd ?? P.ut) - P.ut;
    for (const v of ME.SPINE) {
      const base = v.abs - prevBase;
      prevBase = v.abs;
      let extra;
      if (v.region === 'L') extra = LUMBAR_W[v.id] * (P.phi || 0);
      else if (v.region === 'T') extra = THOR_W[v.id] * thExtra;
      else extra = CERV_W * cExtra;
      seg[v.id] = { extra, kind: v.region === 'L' ? 'comp' : 'motion' };
      rig.spine[v.id].rotation.set((base + extra) * D2R, 0, 0);
      abs += base + extra;
      frameAbs[v.id] = abs;
    }
    rig.skull.rotation.set((-prevBase + CERV_W * cExtra) * D2R, 0, 0);

    // piernas
    for (const side of ['L', 'R']) {
      const L = rig.legs[side];
      const g = P.legs[side];
      L.hip.rotation.set((g.t - pelvisAbs) * D2R, L.sx * (g.rotY || 0) * D2R, L.sx * (g.abd || 0) * D2R, 'YXZ');
      L.knee.rotation.set((g.s - g.t) * D2R, 0, 0);
      L.ankle.rotation.set(((g.a || 0) - g.s) * D2R, 0, 0);
      L.toes.rotation.set(g.toes == null ? 0 : (g.toes - (g.a || 0)) * D2R, 0, 0);
    }
    // cintura escapular y brazos
    const shAbs = frameAbs.T3;
    for (const side of ['L', 'R']) {
      const A = rig.arms[side];
      const a = P.arms[side];
      const sc = (P.scap && P.scap[side]) || { up: 0, elev: 0 };
      rig.girdle[side].rotation.set(0, 0, A.sx * (sc.elev || 0) * D2R);
      rig.girdle[side + 'scap'].rotation.set(0, 0, A.sx * (sc.up || 0) * D2R);
      if (!A.base) A.base = A.shoulder.position.clone();
      A.shoulder.position.copy(A.base).add(new THREE.Vector3(0, Math.sin((sc.elev || 0) * D2R) * 0.13, 0));
      A.shoulder.rotation.set((a.ua - 180 - shAbs) * D2R, 0, A.sx * (a.abd || 0) * D2R);
      A.elbow.rotation.set((a.fa - a.ua) * D2R, 0, 0);
      A.wrist.rotation.set(((a.ha ?? a.fa) - a.fa) * D2R, -A.sx * (a.pron ?? 90) * D2R, 0);
    }
    rig.root.updateMatrixWorld(true);

    // anclaje al mundo
    const an = P.anchor || { type: 'feet' };
    const W = (o) => o.getWorldPosition(tmp());
    let ref = null;
    let target = null;
    if (an.type === 'feet') {
      ref = W(rig.legs.L.toes).add(W(rig.legs.R.toes)).multiplyScalar(0.5);
      target = [rig.mtpY0 + (an.y || 0), an.z ?? 0.15];
    } else if (an.type === 'foot') {
      ref = W(rig.legs[an.side].toes);
      target = [rig.mtpY0 + (an.y || 0), an.z ?? 0.15];
    } else if (an.type === 'hands') {
      ref = W(rig.arms.L.grip).add(W(rig.arms.R.grip)).multiplyScalar(0.5);
      target = [an.y, an.z ?? 0];
    } else if (an.type === 'hip') {
      ref = W(rig.pelvis);
      target = [an.y, an.z ?? 0];
    }
    if (ref) rig.root.position.set(0, target[0] - ref.y, target[1] - ref.z);
    rig.root.updateMatrixWorld(true);

    // cinemática inversa de los brazos (sagital)
    if (P.ik && !P.flip) {
      for (const side of ['L', 'R']) {
        const ik = P.ik[side];
        if (!ik) continue;
        const w = ik.w ?? 1;
        if (w <= 0) continue;
        const A = rig.arms[side];
        const a = P.arms[side];
        const S = W(A.shoulder);
        const tz = ik.z != null ? ik.z : S.z + (ik.dz || 0);
        const L1 = rig.SEG.HUMERUS_L, L2 = rig.SEG.FOREARM_L + (ik.to === 'grip' ? 0.07 : 0);
        const dz = tz - S.z, dy = ik.y - S.y;
        let d = Math.hypot(dz, dy);
        d = clamp(d, 0.02, L1 + L2 - 1e-4);
        const base = Math.atan2(dz, dy) / D2R;
        const c = clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1);
        const Aang = Math.acos(c) / D2R;
        const opts = [base + Aang, base - Aang];
        const ez = (u) => S.z + Math.sin(u * D2R) * L1;
        // bend: rama numérica (+1 = base + A, −1 = base − A) que se puede interpolar sin saltos;
        // 'up' = −1, estable aunque la mano pase por encima del hombro
        const bend = ik.bend ?? (ik.elbow === 'up' ? -1 : null);
        let ua = bend != null ? base + bend * Aang : ik.elbow === 'front' ? (ez(opts[0]) > ez(opts[1]) ? opts[0] : opts[1]) : (ez(opts[0]) < ez(opts[1]) ? opts[0] : opts[1]);
        const E = [S.z + Math.sin(ua * D2R) * L1, S.y + Math.cos(ua * D2R) * L1];
        let fa = Math.atan2(tz - E[0], ik.y - E[1]) / D2R;
        const ikWrist = ik.wrist ?? (a.ha ?? fa) - fa;
        const fkWrist = (a.ha ?? a.fa) - a.fa;
        // mezcla con la pose de brazos (w < 1) recorriendo siempre el camino angular corto
        ua = a.ua + wrap(ua - a.ua) * w;
        fa = a.fa + wrap(fa - a.fa) * w;
        A.shoulder.rotation.x = (ua - 180 - shAbs) * D2R;
        A.elbow.rotation.x = (fa - ua) * D2R;
        A.wrist.rotation.x = (fkWrist + (ikWrist - fkWrist) * w) * D2R;
      }
      rig.root.updateMatrixWorld(true);
    }
    rig.state = { P, seg, frameAbs, pelvisAbs };
    return rig.state;
  };

  /* ---------------- Interpolación ---------------- */
  function lerpVal(a, b, k) {
    if (typeof a === 'number' && typeof b === 'number') return a + (b - a) * k;
    if (a && b && typeof a === 'object' && typeof b === 'object' && !Array.isArray(a)) {
      const o = {};
      for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
        o[key] = key in a && key in b ? lerpVal(a[key], b[key], k) : k < 0.5 ? a[key] : b[key];
      }
      return o;
    }
    return k < 0.5 ? a : b;
  }
  ME.lerpPose = lerpVal;

  // Posición dentro de la línea de tiempo (u en [0, 1)) -> pose interpolada
  ME.sampleTimeline = function (tl, u) {
    const n = tl.frames.length;
    if (n === 1) return { ...tl.frames[0] };
    let pos;
    if (tl.loop === 'cycle') pos = (((u % 1) + 1) % 1) * n;
    else { const tri = 1 - Math.abs(1 - 2 * (((u % 1) + 1) % 1)); pos = ease(tri) * (n - 1); }
    const i = Math.floor(pos) % n;
    const j = (i + 1) % n;
    const k = pos - Math.floor(pos);
    const A = tl.frames[i], B = tl.frames[tl.loop === 'cycle' ? j : Math.min(j, n - 1)];
    return { P: lerpVal(A.P, B.P, k), k: A.k + (B.k - A.k) * k, label: k < 0.5 ? A.label : B.label, props: A.props };
  };

  /* ---------------- Piezas de pose ---------------- */
  const both = (o) => ({ L: { ...o }, R: { ...o } });
  const STAND_LEG = { t: 0, s: 0, a: 0, toes: 0, abd: 4, rotY: 8 };
  const HANG_ARM = { ua: 180, fa: 180, abd: 5, pron: 90 };

  function scapFor(V, ua, ut) {
    const elevArm = 180 - Math.abs(wrap(ua - ut));
    const want = elevArm / 3;
    const up = Math.min(want, 58 * clamp01(V.scap_upward / 100));
    return { up, elev: Math.max(0, want - up) * 0.9 + (elevArm > 140 ? 3 : 0) };
  }
  const scapBoth = (VL, VR, ua, ut, extra = {}) => ({ L: { ...scapFor(VL, ua, ut), ...extra }, R: { ...scapFor(VR, ua, ut), ...extra } });

  function stand(extra = {}) {
    return { lt: 0, ut: 0, hd: 0, phi: 0, legs: both(STAND_LEG), arms: both(HANG_ARM), scap: both({ up: 0, elev: 0 }), anchor: { type: 'feet', z: 0.15 }, ...extra };
  }

  function sidesOf(profile) {
    return { VL: ME.sideValues(profile, 'L'), VR: ME.sideValues(profile, 'R') };
  }

  /* ---------------- Sentadillas ---------------- */
  // Rack frontal: codos altos delante, barra sobre los deltoides. ut = inclinación del tronco superior.
  // Con poca extensión de muñeca o flexión de hombro los codos quedan más bajos.
  function frontRack(V, ut) {
    const flex = clamp(95 - Math.max(0, 75 - V.wrist_ext) * 0.5 - Math.max(0, 165 - V.shoulder_flex) * 0.4, 62, 100);
    const ua = ut + 180 - flex;
    const fa = ua - Math.min(150, V.elbow_flex);
    return { ua, fa, ha: fa - Math.min(88, V.wrist_ext + 12), abd: 16, pron: 180 };
  }

  function armsForLoad(load, ua, fa, V) {
    switch (load) {
      case 'back': return { ua, fa, ha: fa - 15, abd: 52, pron: 180 };
      case 'front': return frontRack(V, ua);
      case 'overhead': return { ua, fa, ha: fa, abd: 30, pron: 180 };
      case 'ball': { // balón delante de la barbilla, codos abajo y algo adelantados (ua = inclinación del tronco)
        const b = ua + 180 - 40;
        return { ua: b, fa: b - 128, ha: b - 163, abd: 20, pron: 60 };
      }
      default: return { ua, fa, ha: fa, abd: 7, pron: 180 };
    }
  }

  function squatPose(r, cfg, VL, VR, depthFrac, opt = {}) {
    const p = r.pose;
    const ua = angleOf(p.sh, p.elbow), fa = angleOf(p.elbow, p.hand);
    const legs = {};
    for (const [side, V] of [['L', VL], ['R', VR]]) {
      const heel = clamp(r.s - V.ankle_df, 0, 30);
      const heelSev = clamp01(heel / 15);
      const erSev = clamp01((35 - V.hip_er) / 20);
      const valg = (heelSev * 8 + erSev * 10) * depthFrac;
      legs[side] = { t: r.t, s: r.s, a: heel, toes: 0, abd: 9 - valg, rotY: 15 - valg * 0.7 };
    }
    const front = cfg.load === 'front' || cfg.load === 'ball';
    const arms = { L: armsForLoad(cfg.load, front ? p.ut : ua, fa, VL), R: armsForLoad(cfg.load, front ? p.ut : ua, fa, VR) };
    const P = {
      lt: p.lt, ut: p.ut, hd: p.ut * 0.45, phi: r.comp ? r.comp.lumbar : 0,
      legs,
      arms,
      scap: scapBoth(VL, VR, arms.L.ua, p.ut),
      anchor: { type: 'feet', z: 0.15 },
    };
    if (opt.free) {
      // pistol: la pierna libre se adelanta todo lo que permiten los isquios
      const V = opt.free === 'L' ? VL : VR;
      const pelvis = P.lt - P.phi;
      const t = Math.max(-92, pelvis - (V.hamstrings + 12) - P.phi * 0.5);
      P.legs[opt.free] = { t: t * depthFrac + 0 * (1 - depthFrac), s: t * depthFrac, a: t * depthFrac, toes: null, abd: 6, rotY: 6 };
    }
    return P;
  }

  function worseSquat(cfg, VL, VR) {
    const rL = ME.squatTarget(cfg, VL), rR = ME.squatTarget(cfg, VR);
    if (!rL && !rR) return null;
    if (!rL) return { side: 'L', r: null, V: VL };
    if (!rR) return { side: 'R', r: null, V: VR };
    const bad = (r) => r.cost + (r.depthShort || 0) * 0.02;
    return bad(rL) >= bad(rR) ? { side: 'L', r: rL, V: VL } : { side: 'R', r: rR, V: VR };
  }

  // Frames desde de pie hasta el fondo
  function squatDescent(cfg, profile, n = 12, opt = {}) {
    const { VL, VR } = sidesOf(profile);
    const w = worseSquat(cfg, VL, VR);
    if (!w || !w.r) return null;
    const top = ME.squatAt(cfg, w.V, -2);
    const sTop = top ? top.s : 0;
    const out = [];
    let last = w.r;
    for (let i = n; i >= 0; i--) {
      const f = i / n;
      const tt = Math.min(-2, w.r.t * ease(f));
      const sRef = sTop + (w.r.s - sTop) * ease(f);
      const r = i === n ? w.r : ME.squatAtNear(cfg, w.V, tt, [[last.s, 0.35], [sRef, 0.25]]) || last;
      last = r;
      out.unshift({ P: squatPose(r, cfg, VL, VR, f, opt), k: f, label: f < 0.05 ? 'De pie' : f > 0.95 ? 'Fondo' : 'Descenso' });
    }
    return out;
  }

  /* ---------------- Bisagra desde el suelo ---------------- */
  function hingeFrames(cfg, profile, n = 10, gripAbd = 9) {
    const { VL, VR } = sidesOf(profile);
    const hL = ME.hingeSolve(cfg, VL), hR = ME.hingeSolve(cfg, VR);
    const h = !hL ? hR : !hR ? hL : hL.lumbar >= hR.lumbar ? hL : hR;
    if (!h) return null;
    const out = [];
    for (let i = 0; i <= n; i++) {
      const f = ease(i / n);
      const P = stand({
        lt: h.lt * f, ut: h.lt * f, hd: h.lt * 0.5 * f, phi: h.lumbar * Math.pow(f, 1.6),
        legs: both({ t: h.t * f, s: h.s * f, a: 0, toes: 0, abd: 6, rotY: 8 }),
        arms: both({ ua: 180, fa: 180, abd: gripAbd, pron: 180 }),
        ik: both({ y: 0.82 + (0.225 - 0.82) * f, z: 0.055, to: 'grip', elbow: 'back' }),
      });
      out.push({ P, k: f, label: f > 0.95 ? 'Salida del suelo' : f < 0.05 ? 'Bloqueo arriba' : 'Bisagra' });
    }
    return out;
  }

  /* ---------------- Por encima de la cabeza ---------------- */
  function rackArms(profile) {
    const { VL } = sidesOf(profile);
    const cfg = { load: 'front', mass: 0.4, maxLean: 32, target: -92, teUse: 0.5 };
    const r = ME.squatAt(cfg, VL, -3);
    const ut = r ? r.pose.ut : 0;
    return { L: frontRack(VL, ut), R: frontRack(ME.sideValues(profile, 'R'), ut) };
  }

  function lockoutPose(profile, K = 15, base = {}) {
    const { VL, VR } = sidesOf(profile);
    const oL = ME.overheadSolve(VL, K), oR = ME.overheadSolve(VR, K);
    const d = Math.max(oL.deficit, oR.deficit);
    const ut = -d * 0.7;
    return stand({
      lt: -d * 0.25, ut, hd: ut * 0.3, phi: -d * 0.8,
      arms: both({ ua: 0, fa: 0, ha: 0, abd: 18, pron: 180 }),
      scap: scapBoth(VL, VR, 0, ut),
      ...base,
    });
  }

  function pressFrames(profile, n = 8, K = 15, rack) {
    const A = stand({ arms: rack || rackArms(profile) });
    const B = lockoutPose(profile, K);
    const out = [];
    for (let i = 0; i <= n; i++) {
      const f = ease(i / n);
      out.push({ P: ME.lerpPose(A, B, f), k: f, label: f < 0.05 ? 'Rack' : f > 0.95 ? 'Bloqueo arriba' : 'Empuje' });
    }
    return out;
  }

  /* ---------------- Movimientos de pose clave (dos extremos) ---------------- */
  function between(A, B, n, labels = ['Inicio', 'Final'], kA = 0, kB = 1) {
    const out = [];
    for (let i = 0; i <= n; i++) {
      const f = i / n;
      out.push({ P: ME.lerpPose(A, B, ease(f)), k: kA + (kB - kA) * f, label: f < 0.5 ? labels[0] : labels[1] });
    }
    return out;
  }

  function hangPose(VL, VR, y) {
    const d = Math.max(0, 172 - Math.min(VL.shoulder_flex, VR.shoulder_flex));
    const ut = -4 - d * 0.6;
    return stand({
      lt: -2 - d * 0.25, ut, hd: ut * 0.6, phi: -d * 0.5,
      legs: both({ t: 4, s: 7, a: 28, toes: null, abd: 3, rotY: 4 }),
      arms: both({ ua: 0, fa: 0, ha: 0, abd: 17, pron: 180 }),
      scap: { L: { up: scapFor(VL, 0, ut).up, elev: 16 }, R: { up: scapFor(VR, 0, ut).up, elev: 16 } },
      anchor: { type: 'hands', y, z: 0 },
    });
  }

  const STATIC = {
    pull_up(VL, VR) {
      const A = hangPose(VL, VR, 2.3);
      const dep = Math.min(VL.scap_depression, VR.scap_depression) / 100;
      const B = stand({
        lt: 4, ut: 6, hd: 0, phi: 0,
        legs: both({ t: 4, s: 7, a: 28, toes: null, abd: 3, rotY: 4 }),
        arms: both({ ua: 128, fa: -4, ha: -4, abd: 30, pron: 180 }),
        scap: both({ up: 8, elev: -6 + (1 - dep) * 24 }),
        anchor: { type: 'hands', y: 2.3, z: 0 },
      });
      return { frames: between(A, B, 10, ['Colgado', 'Barbilla sobre la barra']), props: { pullbar: 2.3 }, loop: 'pingpong', dur: 3.2 };
    },
    toes_to_bar(VL, VR) {
      const A = hangPose(VL, VR, 2.3);
      const V = { hip_flex: Math.min(VL.hip_flex, VR.hip_flex), hamstrings: Math.min(VL.hamstrings, VR.hamstrings) };
      const lt = -30;
      const cap = Math.min(V.hip_flex, V.hamstrings + 12) + 15;
      const need = lt + 150;
      const phi = clamp(need - cap, 0, 32) + 6;
      const t = need - phi > cap ? lt - phi - cap : -150;
      const B = stand({
        lt, ut: lt + 8, hd: lt + 18, phi,
        legs: both({ t, s: t, a: 30, toes: null, abd: 4, rotY: 4 }),
        arms: both({ ua: 18, fa: 18, ha: 18, abd: 17, pron: 180 }),
        scap: both({ up: 40, elev: 4 }),
        anchor: { type: 'hands', y: 2.3, z: 0 },
      });
      return { frames: between(A, B, 10, ['Colgado', 'Pies a la barra']), props: { pullbar: 2.3 }, loop: 'pingpong', dur: 2.6 };
    },
    dips(VL, VR, rings = false) {
      const y = rings ? 1.45 : 1.3;
      const dep = Math.min(VL.scap_depression, VR.scap_depression) / 100;
      const A = stand({
        lt: 4, ut: 6, hd: 2,
        legs: both({ t: 10, s: 88, a: 30, toes: null, abd: 3, rotY: 4 }),
        arms: both({ ua: 180, fa: 180, ha: 180, abd: 6, pron: 90 }),
        scap: both({ up: 4, elev: -4 }),
        anchor: { type: 'hands', y, z: 0 },
      });
      const ext = (V) => Math.min(62, V.shoulder_ext + 8);
      const ut = 22;
      const B = stand({
        lt: 18, ut, hd: 12,
        legs: both({ t: 25, s: 108, a: 30, toes: null, abd: 3, rotY: 4 }),
        arms: { L: { ua: 180 + ut + ext(VL), fa: 180, ha: 180, abd: 6, pron: 90 }, R: { ua: 180 + ut + ext(VR), fa: 180, ha: 180, abd: 6, pron: 90 } },
        scap: both({ up: 0, elev: 6 + (1 - dep) * 18 }),
        anchor: { type: 'hands', y, z: 0 },
      });
      return { frames: between(A, B, 10, ['Apoyo arriba', 'Fondo del dip'], 0, 1), props: rings ? { rings: y } : { parallels: y }, loop: 'pingpong', dur: 2.8 };
    },
    muscle_up(VL, VR) {
      const hang = hangPose(VL, VR, 2.25);
      const pull = STATIC.pull_up(VL, VR).frames.slice(-1)[0].P;
      pull.anchor = { type: 'hands', y: 2.25, z: 0 };
      const dip = STATIC.dips(VL, VR, true);
      const fix = (P) => ({ ...P, anchor: { type: 'hands', y: 2.25, z: 0 } });
      const bottom = fix(dip.frames[dip.frames.length - 1].P);
      const top = fix(dip.frames[0].P);
      const frames = [
        ...between(hang, pull, 6, ['Colgado', 'Tirón'], 0, 0.4),
        ...between(pull, bottom, 6, ['Tirón', 'Transición'], 0.4, 1).slice(1),
        ...between(bottom, top, 6, ['Transición', 'Apoyo arriba'], 1, 0.3).slice(1),
      ];
      return { frames, props: { rings: 2.25 }, loop: 'pingpong', dur: 4.5 };
    },
    push_up_burpee(VL, VR) {
      const sag = -Math.max(0, 5 - Math.min(VL.hip_ext, VR.hip_ext)) * 0.8;
      const plank = (b) => stand({
        lt: b, ut: b, hd: b - 8, phi: sag,
        legs: both({ t: b, s: b, a: 82, toes: 0, abd: 3, rotY: 3 }),
        arms: both({ ua: 180, fa: 180, ha: 90, abd: 12, pron: 180 }),
        scap: both({ up: 10, elev: 0 }),
        anchor: { type: 'feet', z: -0.55 },
        ik: both({ y: 0.03, dz: 0.02, to: 'wrist', elbow: 'back' }),
      });
      return { frames: between(plank(68), plank(84), 10, ['Plancha', 'Abajo']), props: {}, loop: 'pingpong', dur: 2.4 };
    },
    lunge(VL, VR) {
      const A = stand({
        legs: { L: { t: -12, s: 6, a: 0, toes: 0, abd: 4, rotY: 4 }, R: { t: 20, s: 20, a: 38, toes: 0, abd: 4, rotY: 4 } },
        anchor: { type: 'foot', side: 'L', z: 0.35 },
      });
      const sF = 32;
      const heel = Math.max(0, sF - VL.ankle_df);
      const ext = Math.min(14, VR.hip_ext + 6);
      const phi = -Math.max(0, 14 - ext);
      const lt = 2;
      const B = stand({
        lt, ut: lt, hd: 0, phi,
        legs: {
          L: { t: -86 + heel * 0.6, s: sF, a: heel, toes: 0, abd: 4, rotY: 4 },
          R: { t: lt - phi + ext, s: 100, a: Math.min(80, VR.big_toe + 5), toes: 0, abd: 4, rotY: 4 },
        },
        anchor: { type: 'foot', side: 'L', z: 0.35 },
      });
      return { frames: between(A, B, 10, ['Zancada arriba', 'Fondo de la zancada']), props: {}, loop: 'pingpong', dur: 2.8 };
    },
    box_jump(VL, VR) {
      const df = Math.min(VL.ankle_df, VR.ankle_df);
      const hf = Math.min(VL.hip_flex, VR.hip_flex);
      const crouch = (y, z, arms) => {
        const s = Math.min(30, df);
        const t = -62;
        const lt = 40;
        return stand({
          lt, ut: lt, hd: 18, phi: Math.max(0, lt - t - (hf + 15)),
          legs: both({ t, s, a: Math.max(0, 30 - df) * 0.8, toes: 0, abd: 8, rotY: 12 }),
          arms, anchor: { type: 'feet', y, z },
        });
      };
      const A = crouch(0, 0.0, both({ ua: 218, fa: 205, abd: 8, pron: 90 }));
      const F = stand({ lt: 10, ut: 10, hd: 5, legs: both({ t: -55, s: 20, a: 25, toes: null, abd: 6, rotY: 10 }), arms: both({ ua: 35, fa: 20, abd: 10, pron: 90 }), anchor: { type: 'feet', y: 0.78, z: 0.32 } });
      const B = crouch(0.6, 0.62, both({ ua: 80, fa: 70, abd: 10, pron: 90 }));
      const frames = [...between(A, F, 5, ['Impulso', 'Vuelo'], 0.6, 0.1), ...between(F, B, 5, ['Vuelo', 'Aterrizaje'], 0.1, 1).slice(1), ...between(B, A, 6, ['Aterrizaje', 'Bajar'], 1, 0.6).slice(1, -1)];
      return { frames, props: { box: { h: 0.6, z: 0.62 } }, loop: 'cycle', dur: 3.2 };
    },
    du_running(VL, VR) {
      const df = Math.min(VL.ankle_df, VR.ankle_df);
      const land = stand({
        lt: 5, ut: 5, hd: 0,
        legs: both({ t: -10, s: Math.min(12, df), a: 0, toes: 0, abd: 3, rotY: 6 }),
        arms: both({ ua: 168, fa: 112, abd: 24, pron: 90 }),
        anchor: { type: 'feet', y: 0, z: 0.15 },
      });
      const air = stand({
        lt: 3, ut: 3, hd: 0,
        legs: both({ t: 0, s: 2, a: 30, toes: 30, abd: 3, rotY: 6 }),
        arms: both({ ua: 168, fa: 112, abd: 24, pron: 90 }),
        anchor: { type: 'feet', y: 0.11, z: 0.15 },
      });
      return { frames: between(land, air, 6, ['Contacto', 'En el aire'], 1, 0.2), props: { rope: true }, loop: 'pingpong', dur: 0.75 };
    },
    rowing(VL, VR) {
      const df = Math.min(VL.ankle_df, VR.ankle_df);
      const hf = Math.min(VL.hip_flex, VR.hip_flex);
      const lt = 18;
      const t = -118;
      const catchP = stand({
        lt, ut: lt + 4, hd: 8, phi: clamp(lt - t - (hf + 15), 0, 30),
        legs: both({ t, s: Math.min(2, df - 40), a: -40, toes: null, abd: 6, rotY: 4 }),
        arms: both({ ua: 95, fa: 95, ha: 95, abd: 10, pron: 180 }),
        anchor: { type: 'hip', y: 0.44, z: 0 },
      });
      const finish = stand({
        lt: -24, ut: -22, hd: -8, phi: 0,
        legs: both({ t: -92, s: -86, a: -60, toes: null, abd: 6, rotY: 4 }),
        arms: both({ ua: 200, fa: 94, ha: 94, abd: 18, pron: 180 }),
        anchor: { type: 'hip', y: 0.44, z: 0.45 },
      });
      return { frames: between(catchP, finish, 10, ['Catch', 'Final'], 1, 0.2), props: { rower: true }, loop: 'pingpong', dur: 2.6 };
    },
    kb_swing(VL, VR) {
      const V = { hip_flex: Math.min(VL.hip_flex, VR.hip_flex), hamstrings: Math.min(VL.hamstrings, VR.hamstrings), hip_ext: Math.min(VL.hip_ext, VR.hip_ext) };
      const s = 10, t = -32, lt = 62;
      const cap = Math.min(V.hip_flex + 15, V.hamstrings + 15 + 0.56 * (s - t));
      const bottom = stand({
        lt, ut: lt, hd: 32, phi: clamp(lt - t - cap, 0, 30),
        legs: both({ t, s, a: 0, toes: 0, abd: 10, rotY: 12 }),
        arms: both({ ua: 198, fa: 198, abd: 3, pron: 90 }),
      });
      const hyper = Math.max(0, 8 - V.hip_ext);
      const top = stand({
        lt: -2 - hyper * 0.4, ut: -2 - hyper * 0.6, hd: 0, phi: -hyper * 1.3,
        legs: both({ t: 0, s: 0, a: 0, toes: 0, abd: 10, rotY: 12 }),
        arms: both({ ua: 92, fa: 92, abd: 3, pron: 90 }),
      });
      return { frames: between(bottom, top, 10, ['Bisagra', 'Arriba'], 1, 0.6), props: { kb: true }, loop: 'pingpong', dur: 1.8 };
    },
    ghd_situp(VL, VR) {
      const d = Math.max(0, 172 - Math.min(VL.shoulder_flex, VR.shoulder_flex));
      const lie = stand({
        lt: -90, ut: -92, hd: -92, phi: -6,
        legs: both({ t: -132, s: -30, a: 0, toes: 0, abd: 34, rotY: 40 }),
        arms: both({ ua: -88 + d, fa: -88 + d, ha: -88 + d, abd: 12, pron: 90 }),
        anchor: { type: 'hip', y: 0.11, z: 0 },
      });
      const sit = stand({
        lt: 14, ut: 22, hd: 28, phi: 16,
        legs: both({ t: -132, s: -30, a: 0, toes: 0, abd: 34, rotY: 40 }),
        arms: both({ ua: 118, fa: 118, ha: 118, abd: 12, pron: 90 }),
        anchor: { type: 'hip', y: 0.11, z: 0 },
      });
      return { frames: between(lie, sit, 10, ['Tumbado', 'Arriba'], 0.4, 1), props: { mat: true }, loop: 'pingpong', dur: 2.6 };
    },
    hspu(VL, VR) {
      const oL = ME.overheadSolve(VL, 15), oR = ME.overheadSolve(VR, 15);
      const d = Math.max(oL.deficit, oR.deficit);
      const ut = -d * 0.7;
      const top = stand({
        flip: true, lt: -d * 0.25, ut, hd: ut + 8, phi: -d * 0.8,
        legs: both({ t: 0, s: 0, a: 35, toes: null, abd: 3, rotY: 3 }),
        arms: both({ ua: 0, fa: 0, ha: -90, abd: 16, pron: 0 }),
        scap: scapBoth(VL, VR, 0, ut),
        anchor: { type: 'hands', y: 0.025, z: 0 },
      });
      const bottom = ME.lerpPose(top, stand({}), 0);
      bottom.arms = both({ ua: 52, fa: -30, ha: -90, abd: 22, pron: 0 });
      return { frames: between(top, bottom, 10, ['Bloqueo invertido', 'Abajo'], 1, 0.6), props: {}, loop: 'pingpong', dur: 3 };
    },
  };

  /* ---------------- Línea de tiempo por movimiento ---------------- */
  const reverse = (fr) => fr.slice().reverse();
  const SQ = (id) => ME.MOVEMENT[id].squat;

  // Evita que un ángulo que cruza ±180° (177° → −174°) se interpole dando la vuelta entera
  function unwrapAngles(frames) {
    const out = frames.map((f) => ({ ...f, P: structuredClone(f.P) }));
    for (let i = 1; i < out.length; i++) {
      for (const side of ['L', 'R']) {
        const a = out[i].P.arms && out[i].P.arms[side], b = out[i - 1].P.arms && out[i - 1].P.arms[side];
        if (!a || !b) continue;
        for (const k of ['ua', 'fa', 'ha']) {
          if (typeof a[k] !== 'number' || typeof b[k] !== 'number') continue;
          while (a[k] - b[k] > 180) a[k] -= 360;
          while (a[k] - b[k] < -180) a[k] += 360;
        }
      }
    }
    return out;
  }

  ME.buildTimeline = function (mov, profile) {
    const { VL, VR } = sidesOf(profile);
    const id = mov.id;
    let tl = null;
    if (['air_squat', 'back_squat', 'front_squat', 'overhead_squat'].includes(id)) {
      const fr = squatDescent(mov.squat, profile);
      if (fr) tl = { frames: fr, loop: 'pingpong', dur: 3.4 };
      if (tl) tl.props = { air_squat: {}, back_squat: { barbell: true }, front_squat: { barbell: true }, overhead_squat: { barbell: true } }[id];
    } else if (id === 'pistol') {
      const free = ME.evaluateMovement(mov, profile).scoreL <= ME.evaluateMovement(mov, profile).scoreR ? 'R' : 'L';
      const fr = squatDescent(mov.squat, profile, 12, { free });
      if (fr) tl = { frames: fr, loop: 'pingpong', dur: 3.6, props: {} };
    } else if (id === 'thruster' || id === 'wall_ball') {
      const fr = squatDescent(mov.squat, profile, 10);
      if (fr) {
        const up = pressFrames(profile, 6, 15, fr[0].P.arms);
        if (id === 'wall_ball') up.forEach((f) => { f.P.arms.L.pron = 60; f.P.arms.R.pron = 60; });
        tl = { frames: [...fr, ...reverse(fr).slice(1), ...up.slice(1), ...reverse(up).slice(1, -1)], loop: 'cycle', dur: 4.4, props: id === 'wall_ball' ? { ball: true } : { barbell: true } };
      }
    } else if (id === 'deadlift') {
      const fr = hingeFrames(mov.hinge, profile);
      if (fr) tl = { frames: reverse(fr), loop: 'pingpong', dur: 3.2, props: { barbell: true } };
    } else if (id === 'clean' || id === 'snatch') {
      const snatch = id === 'snatch';
      const pull = hingeFrames(mov.hinge, profile, 8, snatch ? 30 : 9);
      const catchFr = squatDescent(mov.squat, profile, 10);
      if (pull && catchFr) {
        // misma rama de codo (bend −1) en todo el levantamiento: sin cambios de solución de la IK
        const up = reverse(pull).map((f, i) => ({ ...f, P: { ...f.P, ik: { L: { ...f.P.ik.L, bend: -1 }, R: { ...f.P.ik.R, bend: -1 } } }, label: i === 0 ? 'Salida del suelo' : 'Tirón' }));
        const top = up[up.length - 1].P;
        const grip = (y, z, w = 1, extra = {}) => both({ y, z, to: 'grip', bend: -1, w, ...extra });
        // triple extensión: cadera estirada, de puntillas y encogimiento
        const ext = { ...top, lt: -5, ut: -5, hd: -2, legs: both({ t: 2, s: 4, a: 24, toes: 0, abd: 6, rotY: 8 }),
          scap: both({ up: 0, elev: 10 }), ik: grip(0.95, 0.07) };
        const c0 = catchFr[3].P;
        const dip = ME.lerpPose({ ...ext, ik: null }, c0, 0.5);
        const high = { ...dip, arms: { L: { ...c0.arms.L, abd: 48 }, R: { ...c0.arms.R, abd: 48 } },
          ik: grip(snatch ? 1.3 : 1.22, 0.24, 1, { wrist: -10 }) };
        const mid = [{ P: ext, k: 0.5, label: 'Extensión' }, { P: high, k: 0.6, label: 'Tirón alto' }];
        let lastIk = high.ik;
        if (snatch) {
          // la barra sube pegada a la cara hasta encima de la cabeza
          const turn = { ...ME.lerpPose({ ...high, ik: null }, c0, 0.5), arms: c0.arms, ik: grip(1.78, 0.17, 1, { wrist: 0 }) };
          mid.push({ P: turn, k: 0.7, label: 'Recepción' });
          lastIk = turn.ik;
        }
        // en la recepción la IK se desvanece hacia la pose de brazos del squat (con un frame intermedio
        // para que el giro de codos no sea instantáneo)
        c0.ik = { L: { ...lastIk.L, w: 0 }, R: { ...lastIk.R, w: 0 } };
        const lastMid = mid[mid.length - 1];
        mid.push({ P: ME.lerpPose(lastMid.P, c0, 0.5), k: 0.75, label: 'Recepción' });
        const rec = catchFr.slice(3).map((f) => ({ ...f, label: f.label === 'Fondo' ? 'Fondo' : 'Recepción' }));
        tl = { frames: [...up, ...mid, ...rec], loop: 'pingpong', dur: 5.4, props: { barbell: true } };
      }
    } else if (id === 'shoulder_to_overhead') {
      tl = { frames: pressFrames(profile, 10), loop: 'pingpong', dur: 2.6, props: { barbell: true } };
    } else if (STATIC[id]) {
      tl = STATIC[id](VL, VR);
    }
    if (!tl) tl = { frames: [{ P: stand(), k: 0, label: 'De pie' }], loop: 'pingpong', dur: 2, props: {} };
    tl.props = tl.props || {};
    tl.frames = unwrapAngles(tl.frames);
    return tl;
  };

  ME.standPose = stand;
})();
