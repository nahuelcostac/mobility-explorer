/* Modelo biomecánico 2D (plano sagital).
 * Unidades: longitudes en fracción de la altura corporal (H = 1), ángulos en grados.
 * Convención de ángulos absolutos: 0° = segmento apuntando hacia arriba,
 * positivo = hacia delante (hacia donde mira la persona), 180° = hacia abajo.
 *
 * Es un modelo simplificado y educativo: busca explicar tendencias
 * (qué limita, qué se compensa y dónde se carga), no predecir con exactitud. */
(function () {
  const ME = (window.ME = window.ME || {});
  const D2R = Math.PI / 180;

  const SEG = {
    shank: 0.246, thigh: 0.245, low: 0.14, up: 0.16, neck: 0.055, headR: 0.06,
    ua: 0.186, fa: 0.19, toeLen: 0.119, toeAng: 112, heelLen: 0.064, heelAng: 225,
  };
  const MASS = { shank: 0.093, thigh: 0.2, low: 0.25, up: 0.25, head: 0.08, ua: 0.054, fa: 0.044 };
  const ANKLE_Y = 0.045;
  const MIDFOOT_X = 0.03;
  const HIP_ALLOW = 15; // rotación pélvica "sana" que se suma a la flexión de cadera pasiva
  const HAM_K = 0.56; // cuánto se relajan los isquios por cada grado de flexión de rodilla

  const clamp01 = (x) => Math.max(0, Math.min(1, x));
  const dir = (a) => [Math.sin(a * D2R), Math.cos(a * D2R)];
  const add = (p, a, L) => { const d = dir(a); return [p[0] + d[0] * L, p[1] + d[1] * L]; };
  const angleOf = (a, b) => Math.atan2(b[0] - a[0], b[1] - a[1]) / D2R;
  const dist = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);

  function ik(S, H, l1, l2, pick) {
    let d = dist(S, H);
    d = Math.min(Math.max(d, 1e-4), l1 + l2 - 1e-4);
    const base = angleOf(S, H);
    const c = (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d);
    const A = Math.acos(Math.max(-1, Math.min(1, c))) / D2R;
    const e1 = add(S, base + A, l1);
    const e2 = add(S, base - A, l1);
    return pick(e1, e2);
  }

  function circleIntersect(c1, r1, c2, r2) {
    const d = dist(c1, c2);
    if (d > r1 + r2 || d < Math.abs(r1 - r2) || d === 0) return null;
    const a = (r1 * r1 - r2 * r2 + d * d) / (2 * d);
    const h = Math.sqrt(Math.max(0, r1 * r1 - a * a));
    const mx = c1[0] + (a * (c2[0] - c1[0])) / d;
    const my = c1[1] + (a * (c2[1] - c1[1])) / d;
    const ox = (h * (c2[1] - c1[1])) / d;
    const oy = (h * (c2[0] - c1[0])) / d;
    return [[mx + ox, my - oy], [mx - ox, my + oy]];
  }

  /* ---------------- Sentadilla ---------------- */
  // cfg: { load: 'arms'|'back'|'front'|'ball'|'overhead', mass, maxLean, target, teUse }
  function squatPose(s, t, lt, cfg, P) {
    const ankle = [0, ANKLE_Y];
    const knee = add(ankle, s, SEG.shank);
    const hip = add(knee, t, SEG.thigh);
    const te = (cfg.teUse ?? 0) * P.thoracic_ext;
    const ut = lt - Math.min(te, Math.max(0, lt));
    const mid = add(hip, lt, SEG.low);
    const sh = add(mid, ut, SEG.up);
    const head = add(sh, ut * 0.5, SEG.neck + SEG.headR);
    let elbow, hand, bar = null, ua = 180;
    const armLen = SEG.ua + SEG.fa;
    switch (cfg.load) {
      case 'back':
        bar = add(add(sh, ut - 90, 0.05), ut, 0.01);
        hand = add(bar, ut + 90, 0.0);
        elbow = ik(sh, hand, SEG.ua, SEG.fa, (a, b) => (a[1] < b[1] ? a : b));
        break;
      case 'front':
        bar = add(add(sh, ut + 90, 0.065), ut, 0.005);
        hand = bar;
        elbow = ik(sh, hand, SEG.ua, SEG.fa, (a, b) => (a[0] > b[0] ? a : b));
        break;
      case 'ball':
        bar = add(add(sh, ut + 90, 0.1), ut + 180, 0.1);
        hand = add(bar, ut + 180, 0.03);
        elbow = ik(sh, hand, SEG.ua, SEG.fa, (a, b) => (a[1] < b[1] ? a : b));
        break;
      case 'overhead': {
        ua = Math.max(0, 180 + ut - P.shoulder_flex);
        elbow = add(sh, ua, SEG.ua);
        hand = add(sh, ua, armLen);
        bar = hand;
        break;
      }
      default: // brazos al frente
        ua = 90;
        elbow = add(sh, 90, SEG.ua);
        hand = add(sh, 90, armLen);
    }
    return { ankle, knee, hip, mid, sh, head, elbow, hand, bar, s, t, lt, ut, ua };
  }

  function comX(p, cfg) {
    let m = 0, x = 0;
    const seg = (a, b, mass) => { x += (mass * (a[0] + b[0])) / 2; m += mass; };
    seg(p.ankle, p.knee, MASS.shank);
    seg(p.knee, p.hip, MASS.thigh);
    seg(p.hip, p.mid, MASS.low);
    seg(p.mid, p.sh, MASS.up);
    x += MASS.head * p.head[0]; m += MASS.head;
    seg(p.sh, p.elbow, MASS.ua);
    seg(p.elbow, p.hand, MASS.fa);
    if (cfg.mass && p.bar) { x += cfg.mass * p.bar[0]; m += cfg.mass; }
    return x / m;
  }

  // Inclinación del tronco que deja el centro de masas sobre el mediopié
  function balance(s, t, cfg, P) {
    const f = (lt) => comX(squatPose(s, t, lt, cfg, P), cfg) - MIDFOOT_X;
    let lo = -20, hi = 85;
    if (f(lo) > 0 || f(hi) < 0) return null;
    for (let i = 0; i < 18; i++) {
      const m = (lo + hi) / 2;
      if (f(m) > 0) hi = m; else lo = m;
    }
    return (lo + hi) / 2;
  }

  function squatEval(s, t, cfg, P) {
    const knee = s - t;
    if (knee > P.knee_flex) return null;
    const lt = balance(s, t, cfg, P);
    if (lt == null) return null;
    const pose = squatPose(s, t, lt, cfg, P);
    const hipF = lt - t;
    const comp = {
      heel: Math.max(0, s - P.ankle_df),
      lumbar: Math.max(0, hipF - (P.hip_flex + HIP_ALLOW)),
      lean: Math.max(0, lt - cfg.maxLean),
      arms: cfg.load === 'overhead' ? Math.max(0, 180 + pose.ut - P.shoulder_flex - 10) : 0,
    };
    const sev = {
      heel: clamp01(comp.heel / 15),
      lumbar: clamp01((comp.lumbar - 2) / 20),
      lean: clamp01(comp.lean / 20),
      arms: clamp01(comp.arms / 20),
    };
    const cost = sev.heel ** 2 + 1.3 * sev.lumbar ** 2 + 0.8 * sev.lean ** 2 + 1.2 * sev.arms ** 2 + s * 1e-5;
    return { s, t, lt, knee, hipF, pose, comp, sev, cost };
  }

  // Mejor posición (menor coste de compensación) a una inclinación de muslo t concreta
  ME.squatAt = function (cfg, P, t) {
    let best = null;
    for (let s = 0; s <= 60; s += 1) {
      const r = squatEval(s, t, cfg, P);
      if (r && (!best || r.cost < best.cost)) best = r;
    }
    return best;
  };

  // Igual que squatAt pero penalizando alejarse de una tibia de referencia: evita que la
  // animación salte entre soluciones casi equivalentes (p. ej. talón levantado ↔ tronco inclinado)
  ME.squatAtNear = function (cfg, P, t, refs) {
    let best = null, bestJ = Infinity;
    for (let s = 0; s <= 60; s += 1) {
      const r = squatEval(s, t, cfg, P);
      if (!r) continue;
      let J = r.cost;
      for (const [sRef, lam] of refs) J += lam * ((s - sRef) / 10) ** 2;
      if (J < bestJ) { bestJ = J; best = r; }
    }
    return best;
  };

  // Posición en la profundidad objetivo con el menor coste de compensación
  ME.squatTarget = function (cfg, P) {
    for (let target = cfg.target; target <= -30; target += 3) {
      const best = ME.squatAt(cfg, P, target);
      if (best) {
        best.depthShort = target - cfg.target;
        return best;
      }
    }
    return null;
  };

  // Profundidad máxima SIN compensar (talón apoyado, lumbar neutra, inclinación razonable)
  function cleanFeasible(t, cfg, P) {
    const sMax = Math.min(P.ankle_df, 60);
    for (let s = 0; s <= sMax + 1e-9; s += 1) {
      const r = squatEval(s, t, cfg, P);
      if (r && r.comp.lumbar <= 4 && r.comp.lean <= 3 && r.comp.arms <= 6) return r;
    }
    return null;
  }

  ME.squatCleanDepth = function (cfg, P) {
    let lo = -140, hi = 0; // hi factible (de pie), lo quizá no
    if (cleanFeasible(lo, cfg, P)) return { t: lo, r: cleanFeasible(lo, cfg, P) };
    if (!cleanFeasible(hi, cfg, P)) return { t: 0, r: null };
    while (hi - lo > 1.5) {
      const m = (lo + hi) / 2;
      if (cleanFeasible(m, cfg, P)) hi = m; else lo = m;
    }
    return { t: hi, r: cleanFeasible(hi, cfg, P) };
  };

  // ¿Qué articulación, si mejorase, permitiría bajar más sin compensar?
  ME.squatLimiters = function (cfg, P) {
    const base = ME.squatCleanDepth(cfg, P).t;
    const tests = [
      ['ankle_df', 10], ['hip_flex', 10], ['knee_flex', 12],
    ];
    if (cfg.load === 'overhead') tests.push(['shoulder_flex', 12], ['thoracic_ext', 10]);
    if (cfg.teUse) tests.push(['thoracic_ext', 10]);
    const seen = new Set();
    const out = [];
    for (const [j, g] of tests) {
      if (seen.has(j)) continue;
      seen.add(j);
      const P2 = { ...P, [j]: P[j] + g };
      const t2 = ME.squatCleanDepth(cfg, P2).t;
      const gain = base - t2;
      if (gain > 2) out.push({ joint: j, gain: Math.round(gain), step: g });
    }
    out.sort((a, b) => b.gain - a.gain);
    return { depthT: base, limiters: out };
  };

  /* ---------------- Bisagra (peso muerto / primer tirón) ---------------- */
  ME.hingeSolve = function (cfg, P) {
    const bar = [MIDFOOT_X, 0.13];
    const off = 0.035;
    const sh = [bar[0] + off, bar[1] + Math.sqrt(cfg.arm * cfg.arm - off * off)];
    const torso = SEG.low + SEG.up;
    let best = null;
    for (let s = 0; s <= (cfg.sMax ?? 9); s += 0.5) {
      const ankle = [0, ANKLE_Y];
      const knee = add(ankle, s, SEG.shank);
      const sol = circleIntersect(knee, SEG.thigh, sh, torso);
      if (!sol) continue;
      const hip = sol[0][0] < sol[1][0] ? sol[0] : sol[1];
      const t = angleOf(knee, hip);
      const lt = angleOf(hip, sh);
      const kneeF = s - t;
      const hipF = lt - t;
      const cap = Math.min(P.hip_flex + HIP_ALLOW, P.hamstrings + HIP_ALLOW + HAM_K * kneeF);
      const lumbar = Math.max(0, hipF - cap);
      const heel = Math.max(0, s - P.ankle_df);
      const cost = lumbar + heel * 2 + s * 0.01;
      if (!best || cost < best.cost) {
        best = { s, t, lt, kneeF, hipF, cap, lumbar, heel, cost, bar, sh, hip, knee, ankle,
          hamLimited: P.hamstrings + HAM_K * kneeF < P.hip_flex };
      }
    }
    if (best) best.sev = clamp01((best.lumbar - 2) / 20);
    return best;
  };

  /* ---------------- Por encima de la cabeza (de pie / invertido) ---------------- */
  ME.overheadSolve = function (P, K = 15) {
    const need = 180 + K - P.thoracic_ext;
    const deficit = Math.max(0, need - P.shoulder_flex);
    return { need, deficit, sev: clamp01((deficit - 3) / 20) };
  };

  /* ---------------- Cinemática directa genérica para dibujar ---------------- */
  // a: { s, t, lt, ut, hd, ua, fa, ua2, fa2, foot, leg2:{t,s,foot}, curve, root, rootPos, elbow, hand }
  ME.buildPose = function (a) {
    const P = {};
    P.ankle = [0, 0];
    P.knee = add(P.ankle, a.s, SEG.shank);
    P.hip = add(P.knee, a.t, SEG.thigh);
    P.mid = add(P.hip, a.lt, SEG.low);
    P.sh = add(P.mid, a.ut, SEG.up);
    P.head = add(P.sh, a.hd ?? a.ut * 0.5, SEG.neck + SEG.headR);
    P.neckTop = add(P.sh, a.hd ?? a.ut * 0.5, SEG.neck);
    P.elbow = a.elbowRel ? [P.sh[0] + a.elbowRel[0], P.sh[1] + a.elbowRel[1]] : add(P.sh, a.ua, SEG.ua);
    P.hand = a.handRel ? [P.sh[0] + a.handRel[0], P.sh[1] + a.handRel[1]] : add(P.elbow, a.fa ?? a.ua, SEG.fa);
    const fr = a.foot ?? 0;
    P.toe = add(P.ankle, SEG.toeAng + fr, SEG.toeLen);
    P.heel = add(P.ankle, SEG.heelAng + fr, SEG.heelLen);
    if (a.leg2) {
      P.knee2 = add(P.hip, a.leg2.t, SEG.thigh);
      P.ankle2 = add(P.knee2, a.leg2.s, SEG.shank);
      const f2 = a.leg2.foot ?? 0;
      P.toe2 = add(P.ankle2, SEG.toeAng + f2, SEG.toeLen);
      P.heel2 = add(P.ankle2, SEG.heelAng + f2, SEG.heelLen);
    }
    if (a.barRel) P.bar = [P.sh[0] + a.barRel[0], P.sh[1] + a.barRel[1]];
    const root = a.root || 'toe';
    const rp = a.rootPos || [SEG.toeLen * Math.sin(SEG.toeAng * D2R), 0];
    const dx = rp[0] - P[root][0];
    const dy = rp[1] - P[root][1];
    for (const k of Object.keys(P)) P[k] = [P[k][0] + dx, P[k][1] + dy];
    P.lt = a.lt; P.ut = a.ut; P.curve = a.curve || 0;
    return P;
  };

  // Convierte un resultado de sentadilla en una pose dibujable (con talón levantado si toca)
  ME.squatToPose = function (r, cfg, P) {
    const p = r.pose;
    const heelLift = Math.min(28, r.comp ? r.comp.heel * 1.2 : 0);
    const rel = (pt) => [pt[0] - p.sh[0], pt[1] - p.sh[1]];
    const pose = ME.buildPose({
      s: p.s, t: p.t, lt: p.lt, ut: p.ut, hd: p.ut * 0.5,
      elbowRel: rel(p.elbow), handRel: rel(p.hand), barRel: p.bar ? rel(p.bar) : null,
      foot: heelLift, root: 'toe', curve: r.comp ? r.comp.lumbar : 0,
    });
    pose.prop = cfg.load;
    return pose;
  };

  ME.hingeToPose = function (h) {
    const sh = h.sh;
    const bar = h.bar;
    const pose = ME.buildPose({
      s: h.s, t: h.t, lt: h.lt, ut: h.lt, hd: h.lt * 0.75,
      handRel: [bar[0] - sh[0], bar[1] - sh[1] + 0.01],
      elbowRel: [(bar[0] - sh[0]) / 2, (bar[1] - sh[1]) / 2],
      barRel: [bar[0] - sh[0], bar[1] - sh[1]],
      root: 'toe', curve: h.lumbar,
    });
    pose.prop = 'floor';
    return pose;
  };

  ME.overheadToPose = function (o, inverted) {
    const arch = o.deficit;
    const ut = -arch * 0.7;
    const pose = ME.buildPose({
      s: 0, t: 0, lt: -arch * 0.25, ut, hd: ut * 0.5 + 0, ua: 0, fa: 0,
      root: 'toe', curve: -arch,
    });
    pose.prop = inverted ? 'none' : 'overhead';
    pose.bar = pose.hand;
    if (inverted) {
      // rotar 180° alrededor de la mano: manos al suelo
      const h = pose.hand;
      for (const k of Object.keys(pose)) {
        const v = pose[k];
        if (Array.isArray(v) && v.length === 2 && typeof v[0] === 'number') {
          pose[k] = [h[0] - (v[0] - h[0]), -(v[1] - h[1])];
        }
      }
      pose.inverted = true;
    }
    return pose;
  };

  ME.KIN = { SEG, MIDFOOT_X, ANKLE_Y, HIP_ALLOW, HAM_K };
})();
