/* Análisis: puntuación por movimiento, compensaciones, carga por zona y prioridades. */
(function () {
  const ME = (window.ME = window.ME || {});
  const clamp01 = (x) => Math.max(0, Math.min(1, x));
  const r0 = (x) => Math.round(x);

  const KIN_W = { heel: 0.9, lumbar: 1, lean: 0.6, arms: 1, depth: 0.6 };

  function fmt(j, v) {
    const J = ME.JOINT[j];
    return `${r0(v)}${J ? J.unit : '°'}`;
  }

  /* ---------- Evaluación de un lado ---------- */
  function evalSide(mov, V) {
    const issues = [];
    const kin = {};

    if (mov.squat) {
      const cfg = mov.squat;
      const r = ME.squatTarget(cfg, V);
      kin.squat = r;
      const K = ME.KIN_ISSUES;
      if (r) {
        const lumbarRoots = ['hip_flex'];
        if (V.hip_ir < 25) lumbarRoots.push('hip_ir');
        const ohRoots = [];
        if (V.shoulder_flex < 172) ohRoots.push('shoulder_flex');
        if (V.thoracic_ext < 22) ohRoots.push('thoracic_ext');
        issues.push(
          { key: 'k_heel', ...K.heel, w: KIN_W.heel, sev: r.sev.heel, kind: 'kin',
            detail: `Necesitarías ~${r0(r.s)}° de dorsiflexión; tienes ${r0(V.ankle_df)}°` },
          { key: 'k_lumbar', ...K.lumbar, roots: lumbarRoots, w: KIN_W.lumbar, sev: r.sev.lumbar, kind: 'kin',
            detail: `≈${r0(r.comp.lumbar)}° de flexión lumbar para llegar abajo` },
          { key: 'k_lean', ...K.lean, w: KIN_W.lean, sev: r.sev.lean, kind: 'kin',
            detail: `Tronco a ~${r0(r.lt)}° de la vertical (recomendable ≤ ${cfg.maxLean}°)` },
        );
        if (cfg.load === 'overhead') {
          issues.push({ key: 'k_arms', ...K.arms, roots: ohRoots.length ? ohRoots : K.arms.roots, w: KIN_W.arms, sev: r.sev.arms, kind: 'kin',
            detail: `Brazos ~${r0(r.pose.ua)}° por delante de la vertical` });
        }
        issues.push({ key: 'k_depth', ...K.depth, w: KIN_W.depth, sev: clamp01(r.depthShort / 30), kind: 'kin',
          detail: r.depthShort > 0 ? `Te quedas ~${r.depthShort}° por encima de la profundidad objetivo` : '' });
      } else {
        issues.push({ key: 'k_depth', ...K.depth, w: 1, sev: 1, kind: 'kin', detail: 'No es posible una sentadilla equilibrada con estos rangos' });
      }
    }

    if (mov.hinge) {
      const h = ME.hingeSolve(mov.hinge, V);
      kin.hinge = h;
      const K = ME.KIN_ISSUES.hinge;
      const w = mov.squat ? 0.7 : 1;
      if (h) {
        issues.push({ key: 'k_hinge', ...K, roots: h.hamLimited ? ['hamstrings'] : ['hip_flex'], w, sev: h.sev, kind: 'kin',
          detail: `≈${r0(h.lumbar)}° de flexión lumbar en la salida (${h.hamLimited ? 'limitado por isquios' : 'limitado por flexión de cadera'})` });
      }
    }

    if (mov.overhead) {
      const o = ME.overheadSolve(V, mov.overhead.K);
      kin.overhead = o;
      const K = mov.overhead.inverted ? ME.KIN_ISSUES.overhead_inv : ME.KIN_ISSUES.overhead;
      const roots = [];
      if (V.shoulder_flex < 172) roots.push('shoulder_flex');
      if (V.thoracic_ext < 22) roots.push('thoracic_ext');
      issues.push({ key: 'k_overhead', ...K, roots: roots.length ? roots : K.roots, w: mov.squat ? 0.8 : 1, sev: o.sev, kind: 'kin',
        detail: o.deficit > 0 ? `Te faltan ~${r0(o.deficit)}° de flexión de hombro + extensión torácica` : '' });
    }

    (mov.demands || []).forEach((d, i) => {
      const v = V[d.j];
      const sev = clamp01((d.need - v) / (d.need - d.min));
      issues.push({ key: `d${i}_${d.j}`, text: d.text, regions: d.regions, roots: [d.j], scale: d.scale, w: d.w, sev, kind: 'demand',
        detail: `Necesitas ~${fmt(d.j, d.need)} de ${ME.JOINT[d.j].short.toLowerCase()}; tienes ${fmt(d.j, v)}` });
    });

    return { issues, kin };
  }

  function scoreOf(issues) {
    if (!issues.length) return 100;
    let peak = 0, sum = 0, wsum = 0;
    for (const i of issues) {
      peak = Math.max(peak, i.sev * i.w);
      sum += i.sev * i.w;
      wsum += i.w;
    }
    const penalty = 0.7 * peak + 0.3 * (wsum ? sum / wsum : 0);
    return Math.max(0, Math.round(100 * (1 - penalty)));
  }

  function jointsUsed(mov) {
    const s = new Set((mov.demands || []).map((d) => d.j));
    if (mov.squat) { s.add('ankle_df'); s.add('knee_flex'); s.add('hip_flex'); if (mov.squat.load === 'overhead') s.add('shoulder_flex'); }
    if (mov.hinge) { s.add('hamstrings'); s.add('hip_flex'); }
    if (mov.overhead) s.add('shoulder_flex');
    return [...s];
  }

  function asymIssues(mov, profile) {
    const out = [];
    for (const j of jointsUsed(mov)) {
      const J = ME.JOINT[j];
      if (!J.bilateral) continue;
      const { L, R } = profile.values[j];
      const diff = Math.abs(L - R);
      const thr = Math.max(4, 0.12 * (J.normal - J.min));
      if (diff <= thr) continue;
      const worse = L < R ? 'izquierdo' : 'derecho';
      const upper = ['shoulder', 'scapula', 'elbow', 'wrist'].includes(J.group);
      out.push({
        key: `asym_${j}`, kind: 'asym', side: 'C', w: 0.35, sev: clamp01((diff - thr) / (2 * thr)),
        text: `Asimetría de ${J.short.toLowerCase()} (${r0(diff)}${J.unit} de diferencia)`,
        detail: `El lado ${worse} es el más limitado. El cuerpo tiende a desplazar la carga hacia el otro lado y a rotar pelvis o tronco.`,
        regions: upper ? { upper_back: 0.4, neck: 0.3 } : { low_back: 0.6 },
        roots: [j],
        scale: 'Incluye trabajo unilateral (zancadas, sentadilla búlgara, press a una mano) empezando por el lado limitado.',
      });
    }
    out.sort((a, b) => b.sev - a.sev);
    return out.slice(0, 2);
  }

  /* ---------- Evaluación completa de un movimiento ---------- */
  ME.evaluateMovement = function (mov, profile) {
    const L = evalSide(mov, ME.sideValues(profile, 'L'));
    const R = evalSide(mov, ME.sideValues(profile, 'R'));
    const asym = asymIssues(mov, profile);
    const scoreL = scoreOf([...L.issues, ...asym]);
    const scoreR = scoreOf([...R.issues, ...asym]);

    const merged = [];
    const rByKey = Object.fromEntries(R.issues.map((i) => [i.key, i]));
    const lKeys = new Set(L.issues.map((i) => i.key));
    const lList = [...L.issues, ...R.issues.filter((i) => !lKeys.has(i.key)).map((i) => ({ ...i, sev: 0 }))];
    lList.forEach((li) => {
      const ri = rByKey[li.key];
      const sevL = li.sev, sevR = ri ? ri.sev : 0;
      const sev = Math.max(sevL, sevR);
      let side = 'both';
      if (sevL >= 0.04 && sevR < 0.04) side = 'L';
      else if (sevR >= 0.04 && sevL < 0.04) side = 'R';
      merged.push({ ...li, sevL, sevR, sev, side, detailL: li.detail, detailR: ri ? ri.detail : '',
        roots: [...new Set([...(li.roots || []), ...((ri && ri.roots) || [])])] });
    });
    for (const a of asym) merged.push({ ...a, sevL: a.sev, sevR: a.sev });

    const issues = merged.filter((i) => i.sev >= 0.04).sort((a, b) => b.sev * b.w - a.sev * a.w);
    return { mov, score: Math.min(scoreL, scoreR), scoreL, scoreR, kinL: L.kin, kinR: R.kin, issues, allIssues: merged };
  };

  /* ---------- Carga por zonas ---------- */
  function regionContribs(result) {
    const out = [];
    for (const i of result.issues) {
      for (const [r, rw] of Object.entries(i.regions || {})) {
        const reg = ME.REGIONS[r];
        if (!reg) continue;
        if (reg.axial) {
          out.push({ regionKey: `${r}:C`, value: i.sev * i.w * rw, issue: i });
        } else {
          if (i.kind === 'asym') continue;
          if (i.sevL > 0.02) out.push({ regionKey: `${r}:L`, value: i.sevL * i.w * rw, issue: i });
          if (i.sevR > 0.02) out.push({ regionKey: `${r}:R`, value: i.sevR * i.w * rw, issue: i });
        }
      }
    }
    return out;
  }

  ME.freqWeights = function (freq) {
    const any = ME.MOVEMENTS.some((m) => freq[m.id]);
    const w = {};
    for (const m of ME.MOVEMENTS) w[m.id] = !any ? 1 : freq[m.id] ? 1 : 0.3;
    return w;
  };

  ME.analyzeAll = function (profile, fw) {
    const results = {};
    const stress = {};
    const contributions = [];
    for (const m of ME.MOVEMENTS) {
      const res = ME.evaluateMovement(m, profile);
      results[m.id] = res;
      const f = fw ? fw[m.id] : 1;
      for (const c of regionContribs(res)) {
        const v = c.value * f;
        stress[c.regionKey] = (stress[c.regionKey] || 0) + v;
        contributions.push({ ...c, value: v, movId: m.id });
      }
    }
    return { results, stress, contributions };
  };

  /* ---------- Dolores: posibles causas ---------- */
  ME.painAnalysis = function (analysis, painKey) {
    const list = analysis.contributions.filter((c) => c.regionKey === painKey && c.value > 0.005);
    const byRoot = {};
    const byMov = {};
    for (const c of list) {
      byMov[c.movId] = (byMov[c.movId] || 0) + c.value;
      const roots = c.issue.roots && c.issue.roots.length ? c.issue.roots : ['_'];
      for (const j of roots) {
        const b = (byRoot[j] = byRoot[j] || { joint: j, value: 0, chains: [] });
        b.value += c.value / roots.length;
        b.chains.push(c);
      }
    }
    const roots = Object.values(byRoot).sort((a, b) => b.value - a.value);
    for (const r of roots) r.chains.sort((a, b) => b.value - a.value);
    const movs = Object.entries(byMov).sort((a, b) => b[1] - a[1]);
    const total = list.reduce((s, c) => s + c.value, 0);
    return { roots, movs, total };
  };

  /* ---------- Prioridades ---------- */
  function improved(profile, j, mode) {
    const J = ME.JOINT[j];
    const p = JSON.parse(JSON.stringify(profile));
    const up = (v) => (mode === 'normal' ? Math.max(v, J.normal) : Math.min(J.max, v + J.gain));
    if (J.bilateral) {
      p.values[j].L = up(p.values[j].L);
      p.values[j].R = up(p.values[j].R);
    } else p.values[j] = up(p.values[j]);
    return p;
  }

  ME.priorities = function (profile, freq, pains) {
    const fw = ME.freqWeights(freq);
    const base = ME.analyzeAll(profile, fw);
    const painKeys = Object.keys(pains).filter((k) => pains[k]);
    const totalStress = (a) => Object.values(a.stress).reduce((s, v) => s + v, 0);
    const baseTotal = totalStress(base);
    const out = [];
    for (const J of ME.JOINTS) {
      const vals = J.bilateral ? [profile.values[J.id].L, profile.values[J.id].R] : [profile.values[J.id]];
      const worst = Math.min(...vals);
      const imp = ME.analyzeAll(improved(profile, J.id, 'gain'), fw);
      const full = ME.analyzeAll(improved(profile, J.id, 'normal'), fw);
      let scoreGain = 0, fullGain = 0, wsum = 0;
      const movGains = [];
      for (const m of ME.MOVEMENTS) {
        const d = imp.results[m.id].score - base.results[m.id].score;
        const dFull = full.results[m.id].score - base.results[m.id].score;
        scoreGain += fw[m.id] * d;
        fullGain += fw[m.id] * dFull;
        wsum += fw[m.id];
        if (dFull > 0) movGains.push({ movId: m.id, d, dFull });
      }
      movGains.sort((a, b) => b.dFull - a.dFull);
      let painRelief = 0;
      const painDetail = [];
      for (const k of painKeys) {
        const b = base.stress[k] || 0;
        const a = full.stress[k] || 0;
        if (b > 0) {
          const rel = (b - a) / b;
          painRelief += rel;
          if (rel > 0.04) painDetail.push({ key: k, rel });
        }
      }
      const stressRelief = baseTotal > 0 ? (baseTotal - totalStress(full)) / baseTotal : 0;
      const priority = (scoreGain / wsum) * 4 + (fullGain / wsum) * 1.5 + painRelief * 25 + stressRelief * 30;
      out.push({
        joint: J.id, worst, vals, priority, scoreGain: scoreGain / wsum, fullGain: fullGain / wsum,
        movGains, painRelief, painDetail: painDetail.sort((a, b) => b.rel - a.rel), stressRelief,
        status: ME.jointStatus(J, worst),
      });
    }
    out.sort((a, b) => b.priority - a.priority);
    return { list: out, base };
  };
})();
