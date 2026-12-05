/* Interfaz: estado, panel de movilidad, visor 3D y panel de análisis. */
(function () {
  const ME = window.ME;
  const STORE = 'mobility-explorer:v2';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const r0 = Math.round;
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const STATUS_TEXT = { ok: 'Bien', warn: 'Algo limitado', bad: 'Limitado' };
  const scoreCls = (s) => (s >= 85 ? 'ok' : s >= 60 ? 'warn' : 'bad');
  const sevCls = (s) => (s > 0.6 ? 'bad' : s > 0.25 ? 'warn' : 'ok');
  const fmtV = (J, v) => `${r0(v)}${J.unit}`;
  const SIDE = { L: 'izq.', R: 'der.' };

  /* ---------------- Estado ---------------- */
  function sanitizeProfile(p) {
    const base = ME.normalProfile();
    if (!p || typeof p !== 'object' || !p.values) return base;
    const ok = (n) => typeof n === 'number' && isFinite(n);
    for (const J of ME.JOINTS) {
      const v = p.values[J.id];
      if (J.bilateral) {
        if (v && ok(v.L) && ok(v.R)) {
          base.values[J.id] = { L: clamp(v.L, J.min, J.max), R: clamp(v.R, J.min, J.max) };
          base.linked[J.id] = p.linked ? !!p.linked[J.id] : v.L === v.R;
        } else if (ok(v)) base.values[J.id] = { L: clamp(v, J.min, J.max), R: clamp(v, J.min, J.max) };
      } else if (ok(v)) base.values[J.id] = clamp(v, J.min, J.max);
    }
    return base;
  }
  function load() {
    try {
      const s = JSON.parse(localStorage.getItem(STORE) || localStorage.getItem('mobility-explorer:v1'));
      if (s && s.profile) return { profile: sanitizeProfile(s.profile), freq: s.freq || {}, pains: s.pains || {}, mov: ME.MOVEMENT[s.mov] ? s.mov : 'overhead_squat', tab: s.tab || 'analysis' };
    } catch (e) { /* sin almacenamiento */ }
    return null;
  }
  const state = Object.assign(
    { profile: ME.normalProfile(), freq: {}, pains: {}, mov: 'overhead_squat', tab: 'analysis' },
    load() || {},
    { focus: null, active: null, open: new Set(['foot', 'hip']) },
  );
  function save() {
    try { localStorage.setItem(STORE, JSON.stringify({ profile: state.profile, freq: state.freq, pains: state.pains, mov: state.mov, tab: state.tab })); } catch (e) { /* ignorar */ }
  }

  let analysis = null, prioCache = null;
  const getAnalysis = () => (analysis = analysis || ME.analyzeAll(state.profile, ME.freqWeights(state.freq)));
  const invalidate = () => { analysis = null; prioCache = null; };
  const currentResult = () => getAnalysis().results[state.mov];

  /* ---------------- Visor ---------------- */
  let viewer = null;
  const ghostCache = {};
  try {
    viewer = new ME.Viewer($('#viewer'), { onHover, onPick, onFrame });
  } catch (e) {
    $('#loading').textContent = 'No se pudo iniciar el visor 3D (WebGL no disponible en este navegador).';
    console.error(e);
  }

  function rebuild3D() {
    if (!viewer) return;
    const mov = ME.MOVEMENT[state.mov];
    const tl = ME.buildTimeline(mov, state.profile);
    const ghost = ghostCache[mov.id] || (ghostCache[mov.id] = ME.buildTimeline(mov, ME.normalProfile()));
    viewer.setTimelines(tl, ghost);
    $('#loading').hidden = true;
    updateHighlights();
  }
  let rebuildTimer = null;
  const scheduleRebuild = () => { clearTimeout(rebuildTimer); rebuildTimer = setTimeout(() => { rebuild3D(); renderHud(); renderTab(); renderMobilityDots(); }, 90); };

  /* Huesos que se resaltan para cada articulación */
  const JOINT_BONES = {
    ankle_df: ['tibia', 'fibula', 'foot'], big_toe: ['toes', 'foot'], knee_flex: ['femur', 'tibia', 'patella'],
    hip_flex: ['pelvis', 'femur'], hip_ext: ['pelvis', 'femur'], hip_ir: ['pelvis', 'femur'], hip_er: ['pelvis', 'femur'], hamstrings: ['femur', 'tibia', 'pelvis'],
    shoulder_flex: ['humerus', 'scapula'], shoulder_er: ['humerus', 'scapula'], shoulder_ir: ['humerus', 'scapula'], shoulder_ext: ['humerus', 'clavicle'],
    scap_upward: ['scapula', 'clavicle'], scap_depression: ['scapula', 'clavicle'], elbow_flex: ['humerus', 'ulna', 'radius'], wrist_ext: ['hand', 'radius', 'ulna'],
  };
  function bonesFor(joint, sides = ['L', 'R']) {
    if (joint === 'thoracic_ext') return ['T1', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'T8', 'T9', 'T10', 'T11', 'T12'];
    return (JOINT_BONES[joint] || []).flatMap((b) => sides.map((s) => `${b}_${s}`));
  }

  function worstSide(J) {
    if (!J.bilateral) return 'L';
    const v = state.profile.values[J.id];
    return v.L <= v.R ? 'L' : 'R';
  }
  function valueOf(J, side) { const v = state.profile.values[J.id]; return J.bilateral ? v[side] : v; }

  function updateHighlights() {
    if (!viewer) return;
    const a = getAnalysis();
    let regions = [];
    if (state.tab === 'pain') {
      // mapa de carga global (todos los movimientos, ponderado por frecuencia)
      const max = Math.max(1, ...Object.values(a.stress));
      for (const [key, v] of Object.entries(a.stress)) {
        const [region, side] = key.split(':');
        regions.push({ region, side, sev: clamp(Math.pow(v / max, 0.7), 0, 1) * 0.9, focus: !!state.pains[key] });
      }
    } else {
      const res = currentResult();
      const issues = state.focus ? res.issues.filter((i) => i.key === state.focus) : res.issues;
      for (const i of issues) {
        for (const [r, w] of Object.entries(i.regions || {})) {
          const reg = ME.REGIONS[r];
          if (!reg) continue;
          const f = !!state.focus;
          if (reg.axial) regions.push({ region: r, side: 'C', sev: clamp(i.sev * w * i.w * 1.3, 0, 1), focus: f });
          else {
            if (i.kind === 'asym') continue;
            if (i.sevL > 0.04) regions.push({ region: r, side: 'L', sev: clamp(i.sevL * w * i.w * 1.3, 0, 1), focus: f });
            if (i.sevR > 0.04) regions.push({ region: r, side: 'R', sev: clamp(i.sevR * w * i.w * 1.3, 0, 1), focus: f });
          }
        }
      }
      // fusionar duplicados (máximo por zona)
      const m = {};
      for (const g of regions) { const k = `${g.region}:${g.side}`; if (!m[k] || m[k].sev < g.sev) m[k] = g; }
      regions = Object.values(m);
    }
    viewer.setHighlights({ regions });

    // arco de rango + huesos enfocados
    let arc = null, bones = [];
    const act = state.active || (state.focus && (() => {
      const i = currentResult().allIssues.find((x) => x.key === state.focus);
      const j = i && (i.roots || []).find((r) => ME.JOINT[r]);
      return j ? { joint: j, side: i.side === 'R' ? 'R' : i.side === 'L' ? 'L' : worstSide(ME.JOINT[j]) } : null;
    })());
    if (act) {
      const J = ME.JOINT[act.joint];
      const side = J.bilateral ? act.side : 'L';
      arc = { joint: J.id, side, value: valueOf(J, side), normal: J.normal, status: ME.jointStatus(J, valueOf(J, side)) };
      bones = bonesFor(J.id, J.bilateral ? [side] : ['L', 'R']);
    }
    viewer.setArc(arc);
    viewer.setFocus(bones);
  }

  /* ---------------- HUD ---------------- */
  function renderHud() {
    const mov = ME.MOVEMENT[state.mov];
    const res = currentResult();
    const top = res.issues[0];
    const asym = res.scoreL !== res.scoreR;
    $('#hud-score').innerHTML = `
      <div class="score-card">
        <h2>${esc(mov.name)}</h2>
        <div class="score-row">
          <span class="big ${scoreCls(res.score)}">${res.score}</span>
          <span class="small muted">/ 100${asym ? ` · izq. <b class="${scoreCls(res.scoreL)}">${res.scoreL}</b> · der. <b class="${scoreCls(res.scoreR)}">${res.scoreR}</b>` : ''}</span>
        </div>
        <div class="top-issue">${top && top.sev > 0.1 ? esc(top.text) : 'Sin compensaciones relevantes con tu movilidad'}</div>
      </div>`;
    $('#mov-select').value = state.mov;
  }

  const SPINE_ROWS = ['C1', 'C2', 'C3', 'C4', 'C5', 'C6', 'C7', '|', 'T1', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'T8', 'T9', 'T10', 'T11', 'T12', '|', 'L1', 'L2', 'L3', 'L4', 'L5'];
  function initSpineChart() {
    $('#spine-chart').innerHTML = `<h4>Ángulo extra por vértebra</h4>${SPINE_ROWS.map((id) => (id === '|' ? '<div class="sp-row gap"></div>' : `<div class="sp-row" title="${id}"><b>${id}</b><div class="sp-bar"><span id="sp-${id}"></span></div></div>`)).join('')}
      <div class="sp-legend"><span>← ext.</span><span>flex. →</span></div>`;
  }
  let lastHud = 0;
  function onFrame(f, st) {
    const now = performance.now();
    if (now - lastHud < 90) return;
    lastHud = now;
    $('#phase-label').textContent = f.label || '';
    if (viewer && viewer.playing) $('#scrub').value = r0(viewer.u * 1000);
    for (const v of ME.SPINE) {
      const el = document.getElementById(`sp-${v.id}`);
      if (!el) continue;
      const s = st.seg[v.id];
      const x = clamp(s.extra / 10, -1, 1);
      const comp = s.kind === 'comp' && Math.abs(s.extra) > 1.2;
      el.style.left = x >= 0 ? '50%' : `${50 + x * 50}%`;
      el.style.width = `${Math.abs(x) * 50}%`;
      el.style.background = comp ? (Math.abs(s.extra) > 4 ? '#ff4d6d' : '#ff9f43') : '#38bdf8';
    }
  }

  /* ---------------- Tooltip y selección en 3D ---------------- */
  function regionOfBone(ud) {
    const side = ud.side || 'C';
    const id = ud.id || '';
    let region = null;
    if (ud.vertebra) region = ud.vertebra[0] === 'L' ? 'low_back' : ud.vertebra[0] === 'T' ? 'upper_back' : 'neck';
    else if (/^(sacrum|coccyx)/.test(id)) region = 'low_back';
    else if (/^(rib|cart|sternum)/.test(id)) region = 'upper_back';
    else if (/^(cranium|mandible)/.test(id)) region = 'neck';
    else if (/^(scapula|clavicle|humerus)/.test(id)) region = 'shoulder';
    else if (/^(ulna|radius)/.test(id)) region = 'elbow';
    else if (/^hand/.test(id)) region = 'wrist';
    else if (/^pelvis/.test(id)) region = 'hip_front';
    else if (/^femur/.test(id)) region = 'hamstring';
    else if (/^(patella|tibia|fibula)/.test(id)) region = 'knee';
    else if (/^foot/.test(id)) region = 'ankle';
    else if (/^toes/.test(id)) region = 'foot';
    if (!region) return null;
    const axial = ME.REGIONS[region].axial;
    return `${region}:${axial ? 'C' : side === 'C' ? 'L' : side}`;
  }

  function onHover(ud, x, y) {
    const tip = $('#tooltip');
    if (!ud) { tip.hidden = true; return; }
    let extra = '';
    if (ud.vertebra && viewer.rig.state) {
      const s = viewer.rig.state.seg[ud.vertebra];
      const deg = s.extra;
      const kind = deg > 0.3 ? 'flexión' : deg < -0.3 ? 'extensión' : 'neutro';
      extra = ud.disc
        ? `<div>${s.kind === 'comp' && Math.abs(deg) > 1.2 ? `Disco sometido a ${kind} compensatoria: <b style="display:inline;color:#ff9f43">${deg > 0 ? '+' : ''}${deg.toFixed(1)}°</b>` : 'Sin carga compensatoria en este instante'}</div>`
        : `<div>Columna ${esc(ud.region)} · ${s.kind === 'comp' ? 'compensación' : 'movimiento'} segmentario: ${deg > 0 ? '+' : ''}${deg.toFixed(1)}° (${kind})</div>`;
    }
    const reg = regionOfBone(ud);
    tip.innerHTML = `<b>${esc(ud.name)}</b>${extra}${reg ? `<div class="muted small">Clic: marcar dolor en «${esc(ME.regionKeyLabel(reg))}»</div>` : ''}`;
    tip.hidden = false;
    const stage = $('#stage').getBoundingClientRect();
    tip.style.left = `${Math.min(x + 16, stage.width - 270)}px`;
    tip.style.top = `${Math.min(y + 14, stage.height - 90)}px`;
  }

  function onPick(ud) {
    const key = regionOfBone(ud);
    if (!key) return;
    state.pains[key] = !state.pains[key];
    if (!state.pains[key]) delete state.pains[key];
    prioCache = null;
    save();
    setTab('pain');
  }

  /* ---------------- Panel de movilidad ---------------- */
  function jointWorst(J) { const v = state.profile.values[J.id]; return J.bilateral ? Math.min(v.L, v.R) : v; }

  function sliderRow(J, side, value, label) {
    return `
      <div class="srow">
        <span class="sd">${label}</span>
        <input type="range" min="${J.min}" max="${J.max}" step="1" value="${value}" data-joint="${J.id}" data-side="${side}" aria-label="${esc(J.name)} ${label}">
        <output data-out="${J.id}:${side}">${fmtV(J, value)}</output>
      </div>${J.extra ? `<div class="j-extra" data-extra="${J.id}:${side}">${esc(J.extra(value))}</div>` : ''}`;
  }
  function jointHTML(J) {
    const v = state.profile.values[J.id];
    const st = ME.jointStatus(J, jointWorst(J));
    let rows;
    if (!J.bilateral) rows = sliderRow(J, 'C', v, '');
    else if (state.profile.linked[J.id]) rows = sliderRow(J, 'B', v.L, 'Ambos');
    else rows = sliderRow(J, 'L', v.L, 'Izq.') + sliderRow(J, 'R', v.R, 'Der.');
    const act = state.active && state.active.joint === J.id;
    return `
      <div class="joint ${act ? 'active' : ''}" data-joint-row="${J.id}" tabindex="-1">
        <div class="j-head"><h4>${esc(J.short)}</h4><span class="badge ${st}" data-badge="${J.id}">${STATUS_TEXT[st]}</span></div>
        <div class="j-ref">Referencia ≈ ${fmtV(J, J.normal)}</div>
        ${rows}
        <div class="j-tools">
          ${J.bilateral ? `<label><input type="checkbox" data-link="${J.id}" ${state.profile.linked[J.id] ? 'checked' : ''}> mismo valor ambos lados</label>` : ''}
          <button data-test="${J.id}">¿Cómo medirlo?</button>
        </div>
        <div class="j-test" data-test-box="${J.id}" hidden>${esc(J.test)}</div>
      </div>`;
  }
  function groupDots(g) {
    return ME.JOINTS.filter((j) => j.group === g.id).map((J) => `<span class="dot ${ME.jointStatus(J, jointWorst(J))}" title="${esc(J.short)}"></span>`).join('');
  }
  function renderMobility() {
    $('#mobility').innerHTML = `
      <div class="panel-head"><h2>Tu movilidad</h2></div>
      ${ME.GROUPS.map((g) => `
        <details class="group" data-group="${g.id}" ${state.open.has(g.id) ? 'open' : ''}>
          <summary>${esc(g.name)}<span class="dots" data-dots="${g.id}">${groupDots(g)}</span></summary>
          ${ME.JOINTS.filter((j) => j.group === g.id).map(jointHTML).join('')}
        </details>`).join('')}`;
  }
  function renderMobilityDots() {
    for (const g of ME.GROUPS) { const el = $(`[data-dots="${g.id}"]`); if (el) el.innerHTML = groupDots(g); }
    for (const J of ME.JOINTS) {
      const b = $(`[data-badge="${J.id}"]`);
      if (b) { const st = ME.jointStatus(J, jointWorst(J)); b.className = `badge ${st}`; b.textContent = STATUS_TEXT[st]; }
    }
  }
  function setActive(joint, side) {
    const J = ME.JOINT[joint];
    const next = joint ? { joint, side: side && side !== 'B' && side !== 'C' ? side : worstSide(J) } : null;
    if (JSON.stringify(next) === JSON.stringify(state.active)) return;
    state.active = next;
    $$('.joint.active').forEach((e) => e.classList.remove('active'));
    if (joint) { const row = $(`[data-joint-row="${joint}"]`); if (row) row.classList.add('active'); }
    updateHighlights();
  }
  function revealJoint(joint) {
    const J = ME.JOINT[joint];
    state.open.add(J.group);
    const d = $(`details[data-group="${J.group}"]`);
    if (d) d.open = true;
    const row = $(`[data-joint-row="${joint}"]`);
    if (row) row.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setActive(joint);
  }

  /* ---------------- Panel derecho ---------------- */
  function setTab(tab) {
    state.tab = tab;
    $$('.tabs [data-tab]').forEach((b) => b.setAttribute('aria-selected', b.dataset.tab === tab));
    save();
    renderTab();
    updateHighlights();
  }
  function renderTab() {
    const body = $('#tab-body');
    if (state.tab === 'analysis') body.innerHTML = analysisHTML();
    else if (state.tab === 'movs') body.innerHTML = movsHTML();
    else if (state.tab === 'pain') body.innerHTML = painHTML();
    else body.innerHTML = prioHTML();
  }

  function analysisHTML() {
    const mov = ME.MOVEMENT[state.mov];
    const res = currentResult();
    const issues = res.issues.filter((i) => i.sev >= 0.08);
    if (!issues.length) return '<div class="ok-note">Con tus rangos actuales este movimiento no necesita compensaciones relevantes.</div>';
    return issues.map((i) => {
      let detail = i.detail || '';
      if (i.kind !== 'asym') {
        if (i.side === 'L') detail = i.detailL;
        else if (i.side === 'R') detail = i.detailR;
        else if (i.detailL && i.detailR && i.detailL !== i.detailR) detail = `Izq.: ${i.detailL} · Der.: ${i.detailR}`;
        else detail = i.detailL || i.detailR || '';
      }
      return `
        <div class="card issue ${state.focus === i.key ? 'focus' : ''}" data-issue="${esc(i.key)}" role="button" tabindex="0">
          <div class="issue-head"><h4>${esc(i.text)}</h4><div class="bar ${sevCls(i.sev)}"><span style="width:${Math.max(6, i.sev * 100)}%"></span></div></div>
          ${detail ? `<p class="det">${esc(detail)}</p>` : ''}
          <div class="tags">
            ${i.side === 'L' || i.side === 'R' ? `<span class="tag">Solo lado ${i.side === 'L' ? 'izquierdo' : 'derecho'}</span>` : ''}
            ${(i.roots || []).filter((j) => ME.JOINT[j]).map((j) => `<button class="tag cause" data-goto="${j}">Causa: ${esc(ME.JOINT[j].short)}</button>`).join('')}
            ${Object.keys(i.regions || {}).map((r) => `<span class="tag">Carga: ${esc(ME.REGIONS[r].name)}</span>`).join('')}
          </div>
          ${i.scale ? `<p class="scale"><b>Cómo escalar:</b> ${esc(i.scale)}</p>` : ''}
        </div>`;
    }).join('') + (mov.scaleNote ? `<div class="card small"><b>Variante mientras mejoras:</b> ${esc(mov.scaleNote)}</div>` : '');
  }

  function movsHTML() {
    const a = getAnalysis();
    return `<div class="card small muted">Marca con ★ los movimientos que haces a menudo. Cuentan más en Dolores y Prioridades.</div>` +
      ME.CATEGORIES.filter((c) => c.id !== 'all').map((c) => `
        <div class="mov-cat">${esc(c.name)}</div>
        <div class="mov-grid">${ME.MOVEMENTS.filter((m) => m.cat === c.id).map((m) => {
          const r = a.results[m.id];
          return `<div class="mrow ${m.id === state.mov ? 'on' : ''}" data-mov="${m.id}" role="button" tabindex="0">
            <button class="star" data-freq="${m.id}" aria-pressed="${!!state.freq[m.id]}" aria-label="Lo hago a menudo">★</button>
            <span class="nm">${esc(m.name)}</span><span class="sc ${scoreCls(r.score)}">${r.score}</span></div>`;
        }).join('')}</div>`).join('');
  }

  function painKeys() {
    const out = [];
    for (const [r, reg] of Object.entries(ME.REGIONS)) {
      if (reg.axial) out.push(`${r}:C`); else out.push(`${r}:L`, `${r}:R`);
    }
    return out;
  }
  function painHTML() {
    const a = getAnalysis();
    const max = Math.max(1, ...Object.values(a.stress));
    const chips = painKeys().map((k) => {
      const h = clamp((a.stress[k] || 0) / max, 0, 1);
      return `<button class="chip" data-pain="${k}" aria-pressed="${!!state.pains[k]}"><span class="heat" style="opacity:${(0.15 + 0.85 * h).toFixed(2)}"></span>${esc(ME.regionKeyLabel(k))}</button>`;
    }).join('');
    const sel = Object.keys(state.pains).filter((k) => state.pains[k]);
    const cards = sel.map((k) => {
      const pa = ME.painAnalysis(a, k);
      if (!pa.roots.length) {
        return `<div class="card"><h3>${esc(ME.regionKeyLabel(k))}</h3><p class="small muted">El modelo no relaciona esta zona con tu movilidad actual. Puede venir de la carga, la técnica, la fuerza o el volumen. Coméntalo con un profesional.</p></div>`;
      }
      const top = pa.roots[0].value;
      const causes = pa.roots.filter((r) => ME.JOINT[r.joint]).slice(0, 4).map((r) => {
        const J = ME.JOINT[r.joint];
        const vals = J.bilateral ? `izq. ${fmtV(J, state.profile.values[J.id].L)} · der. ${fmtV(J, state.profile.values[J.id].R)}` : fmtV(J, state.profile.values[J.id]);
        const seen = new Set();
        const chains = [];
        for (const c of r.chains) {
          const key = `${c.movId}|${c.issue.text}`;
          if (seen.has(key)) continue;
          seen.add(key);
          chains.push(`<li>${esc(ME.MOVEMENT[c.movId].name)}: ${esc(c.issue.text.toLowerCase())}</li>`);
          if (chains.length >= 3) break;
        }
        return `<div class="cause-row"><div><button class="tag cause" data-goto="${J.id}">${esc(J.name)}</button><div class="small muted">${vals} · ref. ${fmtV(J, J.normal)}</div></div>
          <div class="bar accent"><span style="width:${r0((r.value / top) * 100)}%"></span></div><ul>${chains.join('')}</ul></div>`;
      }).join('');
      const movs = pa.movs.slice(0, 5).map(([id]) => `<button class="tag" data-open-mov="${id}">${esc(ME.MOVEMENT[id].name)}</button>`).join('');
      return `<div class="card"><h3>${esc(ME.regionKeyLabel(k))}</h3><p class="small muted" style="margin-top:8px">Posibles causas de movilidad</p>${causes}
        <p class="small muted" style="margin-top:8px">Movimientos que más la cargan</p><div class="tags">${movs}</div></div>`;
    }).join('');
    return `<div class="card"><h3>¿Dónde te duele?</h3>
        <p class="small muted">Marca las zonas aquí o haz clic en un hueso. El esqueleto muestra la carga acumulada de todos los movimientos.</p>
        <div class="chips" style="margin-top:8px">${chips}</div></div>${cards}`;
  }

  function prioHTML() {
    if (!prioCache) {
      setTimeout(() => { if (state.tab === 'prio') { prioCache = ME.priorities(state.profile, state.freq, state.pains); renderTab(); } }, 30);
      return '<div class="card muted">Calculando qué te conviene trabajar primero…</div>';
    }
    const list = prioCache.list.filter((p) => p.priority > 1.5).slice(0, 8);
    if (!list.length) return '<div class="ok-note">Con tus rangos actuales ninguna limitación tiene un impacto relevante.</div>';
    return `<div class="card small muted">Simula que mejoras cada articulación (≈6–8 semanas de trabajo) y mide cuánto suben tus movimientos${Object.values(state.freq).some(Boolean) ? ' frecuentes' : ''} y cuánto baja la carga${Object.keys(state.pains).length ? ' en tus dolores' : ''}.</div>` +
      list.map((p, i) => {
        const J = ME.JOINT[p.joint];
        const vals = J.bilateral ? `izq. ${fmtV(J, p.vals[0])} · der. ${fmtV(J, p.vals[1])}` : fmtV(J, p.vals[0]);
        return `<div class="card prio"><div class="rank">${i + 1}</div><div>
          <div class="j-head"><button class="tag cause" data-goto="${J.id}" style="font-size:.86rem;font-weight:700">${esc(J.name)}</button><span class="badge ${p.status}">${STATUS_TEXT[p.status]}</span></div>
          <div class="small muted">Tú: ${vals} · ref. ${fmtV(J, J.normal)}</div>
          <div class="gains"><span>+${J.gain}${J.unit} → <b>+${p.scoreGain.toFixed(1)}</b> pts</span><span>a la ref. → <b>+${p.fullGain.toFixed(1)}</b></span>${p.stressRelief > 0.01 ? `<span>carga total <b>−${r0(p.stressRelief * 100)}%</b></span>` : ''}</div>
          <div class="tags">${p.movGains.slice(0, 4).map((g) => `<button class="tag" data-open-mov="${g.movId}">${esc(ME.MOVEMENT[g.movId].name)} +${r0(g.dFull)}</button>`).join('')}
            ${p.painDetail.map((d) => `<span class="tag" style="color:#ffd0d8">${esc(ME.regionKeyLabel(d.key))} −${r0(d.rel * 100)}%</span>`).join('')}</div>
          <details><summary>Qué hacer</summary><ul class="drills">${J.drills.map((d) => `<li>${esc(d)}</li>`).join('')}</ul></details>
        </div></div>`;
      }).join('');
  }

  /* ---------------- Selección de movimiento ---------------- */
  function initMovSelect() {
    $('#mov-select').innerHTML = ME.CATEGORIES.filter((c) => c.id !== 'all').map((c) => `<optgroup label="${esc(c.name)}">${ME.MOVEMENTS.filter((m) => m.cat === c.id).map((m) => `<option value="${m.id}">${esc(m.name)}</option>`).join('')}</optgroup>`).join('');
    $('#preset').innerHTML = '<option value="">Perfil…</option>' + ME.PRESETS.map((p) => `<option value="${p.id}">${esc(p.name)}</option>`).join('');
  }
  function selectMov(id) {
    if (!ME.MOVEMENT[id]) return;
    state.mov = id;
    state.focus = null;
    save();
    rebuild3D();
    renderHud();
    if (state.tab === 'pain' || state.tab === 'prio') setTab('analysis'); else renderTab();
  }
  function stepMov(d) {
    const ids = ME.CATEGORIES.filter((c) => c.id !== 'all').flatMap((c) => ME.MOVEMENTS.filter((m) => m.cat === c.id).map((m) => m.id));
    const i = ids.indexOf(state.mov);
    selectMov(ids[(i + d + ids.length) % ids.length]);
  }

  /* ---------------- Exportar / importar ---------------- */
  function exportData() {
    const blob = new Blob([JSON.stringify({ app: 'mobility-explorer', version: 2, profile: state.profile, freq: state.freq, pains: state.pains }, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'mi-movilidad.json';
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 0);
  }
  function importData(file) {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const d = JSON.parse(reader.result);
        state.profile = sanitizeProfile(d.profile);
        state.freq = d.freq && typeof d.freq === 'object' ? d.freq : {};
        state.pains = d.pains && typeof d.pains === 'object' ? d.pains : {};
        invalidate(); save(); renderMobility(); rebuild3D(); renderHud(); renderTab();
      } catch (e) { alert('No se pudo leer el archivo. Importa un JSON exportado desde esta aplicación.'); }
    };
    reader.readAsText(file);
  }

  /* ---------------- Eventos ---------------- */
  document.addEventListener('input', (ev) => {
    const t = ev.target;
    if (t.matches('input[type="range"][data-joint]')) {
      const J = ME.JOINT[t.dataset.joint];
      const side = t.dataset.side;
      const val = Number(t.value);
      const vals = state.profile.values;
      if (side === 'C') vals[J.id] = val;
      else if (side === 'B') vals[J.id] = { L: val, R: val };
      else vals[J.id][side] = val;
      const out = $(`[data-out="${J.id}:${side}"]`);
      if (out) out.textContent = fmtV(J, val);
      const ex = $(`[data-extra="${J.id}:${side}"]`);
      if (ex && J.extra) ex.textContent = J.extra(val);
      invalidate(); save();
      setActive(J.id, side);
      updateHighlights();
      scheduleRebuild();
    } else if (t.id === 'scrub' && viewer) {
      viewer.setPlaying(false);
      viewer.setProgress(Number(t.value) / 1000);
      $('#play-btn').textContent = '▶';
    }
  });

  document.addEventListener('change', (ev) => {
    const t = ev.target;
    if (t.id === 'mov-select') selectMov(t.value);
    else if (t.id === 'preset' && t.value) {
      const p = ME.PRESETS.find((x) => x.id === t.value);
      if (p && confirm(`¿Sustituir tus valores por «${p.name}»? Si quieres conservarlos, expórtalos antes.`)) {
        state.profile = p.make(); invalidate(); save(); renderMobility(); rebuild3D(); renderHud(); renderTab();
      }
      t.value = '';
    } else if (t.id === 'import-file' && t.files && t.files[0]) { importData(t.files[0]); t.value = ''; }
    else if (t.dataset.link) {
      const J = ME.JOINT[t.dataset.link];
      state.profile.linked[J.id] = t.checked;
      if (t.checked) { const v = state.profile.values[J.id]; const m = Math.min(v.L, v.R); state.profile.values[J.id] = { L: m, R: m }; invalidate(); scheduleRebuild(); }
      save();
      $(`[data-joint-row="${J.id}"]`).outerHTML = jointHTML(J);
    } else if (t.id === 't-ghost' && viewer) viewer.setGhost(t.checked);
    else if (t.id === 't-skin' && viewer) viewer.setSkin(t.checked);
    else if (t.id === 't-rotate' && viewer) viewer.setAutoRotate(t.checked);
  });

  document.addEventListener('toggle', (ev) => {
    const d = ev.target;
    if (d.matches && d.matches('details.group')) { if (d.open) state.open.add(d.dataset.group); else state.open.delete(d.dataset.group); }
  }, true);

  document.addEventListener('click', (ev) => {
    const t = ev.target;
    const c = (sel) => t.closest(sel);
    let el;
    if ((el = c('[data-tab]'))) return setTab(el.dataset.tab);
    if ((el = c('[data-view]'))) { viewer && viewer.setView(el.dataset.view); $$('[data-view]').forEach((b) => b.classList.toggle('on', b === el)); return; }
    if ((el = c('[data-speed]'))) { viewer && viewer.setSpeed(Number(el.dataset.speed)); $$('[data-speed]').forEach((b) => b.classList.toggle('on', b === el)); return; }
    if ((el = c('[data-action="play"]'))) { if (!viewer) return; viewer.setPlaying(!viewer.playing); el.textContent = viewer.playing ? '❚❚' : '▶'; return; }
    if ((el = c('[data-action="prev-mov"]'))) return stepMov(-1);
    if ((el = c('[data-action="next-mov"]'))) return stepMov(1);
    if ((el = c('[data-action="export"]'))) return exportData();
    if ((el = c('[data-action="import"]'))) return $('#import-file').click();
    if ((el = c('[data-freq]'))) { state.freq[el.dataset.freq] = !state.freq[el.dataset.freq]; invalidate(); save(); renderTab(); return; }
    if ((el = c('[data-goto]'))) { ev.stopPropagation(); return revealJoint(el.dataset.goto); }
    if ((el = c('[data-open-mov]'))) return selectMov(el.dataset.openMov);
    if ((el = c('[data-mov]'))) return selectMov(el.dataset.mov);
    if ((el = c('[data-pain]'))) { const k = el.dataset.pain; if (state.pains[k]) delete state.pains[k]; else state.pains[k] = true; prioCache = null; save(); renderTab(); updateHighlights(); return; }
    if ((el = c('[data-issue]'))) { state.focus = state.focus === el.dataset.issue ? null : el.dataset.issue; state.active = null; $$('.joint.active').forEach((e) => e.classList.remove('active')); renderTab(); updateHighlights(); return; }
    if ((el = c('[data-test]'))) { const b = $(`[data-test-box="${el.dataset.test}"]`); b.hidden = !b.hidden; return; }
    if ((el = c('[data-joint-row]')) && !c('input')) { setActive(el.dataset.jointRow); }
  });

  // pasar el ratón sobre una articulación muestra su arco de rango en el 3D
  document.addEventListener('pointerover', (ev) => {
    const row = ev.target.closest && ev.target.closest('[data-joint-row]');
    if (row) {
      const inp = ev.target.closest('input[type="range"]');
      setActive(row.dataset.jointRow, inp ? inp.dataset.side : undefined);
    }
  });
  document.addEventListener('focusin', (ev) => {
    const inp = ev.target.closest && ev.target.closest('input[type="range"][data-joint]');
    if (inp) setActive(inp.dataset.joint, inp.dataset.side);
  });

  document.addEventListener('keydown', (ev) => {
    const t = ev.target;
    if ((ev.key === 'Enter' || ev.key === ' ') && t.matches('[role="button"]:not(button)')) { ev.preventDefault(); t.click(); return; }
    if (ev.key === ' ' && !t.closest('input, select, textarea, button') && viewer) {
      ev.preventDefault();
      viewer.setPlaying(!viewer.playing);
      $('#play-btn').textContent = viewer.playing ? '❚❚' : '▶';
    }
  });

  /* ---------------- Inicio ---------------- */
  initMovSelect();
  initSpineChart();
  renderMobility();
  $$('.tabs [data-tab]').forEach((b) => b.setAttribute('aria-selected', b.dataset.tab === state.tab));
  renderHud();
  renderTab();
  rebuild3D();
})();
