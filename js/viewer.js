/* Visor 3D: escena, esqueletos (tú + referencia), material, zonas de carga, arcos de movilidad y selección. */
(function () {
  const ME = (window.ME = window.ME || {});
  const T = window.THREE;
  const D2R = Math.PI / 180;
  const V = (x, y, z) => new T.Vector3(x, y, z);
  const clamp01 = (x) => Math.max(0, Math.min(1, x));
  if (T.ColorManagement) T.ColorManagement.legacyMode = false; // colores hex en sRGB

  /* ---------------- Materiales ---------------- */
  function fresnelMaterial(color, { power = 2.2, intensity = 1.1, base = 0.04, side = T.FrontSide } = {}) {
    return new T.ShaderMaterial({
      uniforms: { color: { value: new T.Color(color) }, power: { value: power }, intensity: { value: intensity }, base: { value: base } },
      vertexShader: `varying vec3 vN; varying vec3 vV;
        void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform vec3 color; uniform float power; uniform float intensity; uniform float base; varying vec3 vN; varying vec3 vV;
        void main(){ float f = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), power); float a = base + f * intensity; gl_FragColor = vec4(color * a, a); }`,
      transparent: true, depthWrite: false, blending: T.AdditiveBlending, side,
    });
  }

  const BONE = 0xe2d3b4;
  function makeMaterials() {
    const proto = {
      bone: new T.MeshPhysicalMaterial({ color: BONE, roughness: 0.56, metalness: 0, clearcoat: 0.25, clearcoatRoughness: 0.5, envMapIntensity: 0.32 }),
      disc: new T.MeshPhysicalMaterial({ color: 0x6fb2d6, roughness: 0.25, metalness: 0, clearcoat: 0.8, clearcoatRoughness: 0.2, transparent: true, opacity: 0.92 }),
      cartilage: new T.MeshPhysicalMaterial({ color: 0xbfdde2, roughness: 0.3, clearcoat: 0.6, transparent: true, opacity: 0.85 }),
      cavity: new T.MeshStandardMaterial({ color: 0x120d0a, roughness: 1 }),
    };
    return {
      make: (k) => {
        const m = proto[k].clone();
        m.userData.baseColor = m.color.clone();
        return m;
      },
      ghost: fresnelMaterial(0x4fb3ff, { power: 1.6, intensity: 0.9, base: 0.025, side: T.DoubleSide }),
      cavity: proto.cavity,
    };
  }

  function glowTexture() {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d');
    const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    grd.addColorStop(0, 'rgba(255,255,255,1)');
    grd.addColorStop(0.25, 'rgba(255,255,255,0.65)');
    grd.addColorStop(0.6, 'rgba(255,255,255,0.15)');
    grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, 128, 128);
    const t = new T.CanvasTexture(c);
    t.encoding = T.sRGBEncoding;
    return t;
  }

  const SEV_COLORS = [new T.Color(0xffc247), new T.Color(0xff7a2f), new T.Color(0xff2d55)];
  function sevColor(s) {
    const c = new T.Color();
    if (s < 0.5) return c.copy(SEV_COLORS[0]).lerp(SEV_COLORS[1], s * 2);
    return c.copy(SEV_COLORS[1]).lerp(SEV_COLORS[2], (s - 0.5) * 2);
  }

  /* ---------------- Material deportivo ---------------- */
  function buildProps(scene) {
    const steel = new T.MeshStandardMaterial({ color: 0xb9c2cc, metalness: 0.95, roughness: 0.28 });
    const dark = new T.MeshStandardMaterial({ color: 0x23272e, metalness: 0.4, roughness: 0.55 });
    const rubber = new T.MeshStandardMaterial({ color: 0x15171b, metalness: 0, roughness: 0.85 });
    const red = new T.MeshStandardMaterial({ color: 0xc8283a, metalness: 0, roughness: 0.6 });
    for (const m of [rubber, red]) { m.transparent = true; m.userData.plate = true; }
    const wood = new T.MeshStandardMaterial({ color: 0x8a6a4a, roughness: 0.8 });
    const cyl = (r, l, m, seg = 24) => new T.Mesh(new T.CylinderGeometry(r, r, l, seg), m);
    const shadow = (o) => { o.traverse((c) => { if (c.isMesh) { c.castShadow = true; c.receiveShadow = true; } }); return o; };
    const P = { plateMats: [rubber, red] };

    // barra olímpica
    const bar = new T.Group();
    const shaft = cyl(0.014, 2.2, steel, 16); shaft.rotation.z = Math.PI / 2; bar.add(shaft);
    for (const sx of [-1, 1]) {
      const sleeve = cyl(0.025, 0.42, steel, 18); sleeve.rotation.z = Math.PI / 2; sleeve.position.x = sx * 0.88; bar.add(sleeve);
      const collar = cyl(0.04, 0.03, steel, 18); collar.rotation.z = Math.PI / 2; collar.position.x = sx * 0.66; bar.add(collar);
      const p1 = cyl(0.225, 0.065, red, 40); p1.rotation.z = Math.PI / 2; p1.position.x = sx * 0.72; bar.add(p1);
      const p2 = cyl(0.225, 0.05, rubber, 40); p2.rotation.z = Math.PI / 2; p2.position.x = sx * 0.78; bar.add(p2);
      const hub = cyl(0.06, 0.12, steel, 18); hub.rotation.z = Math.PI / 2; hub.position.x = sx * 0.75; bar.add(hub);
    }
    P.barbell = shadow(bar);

    // kettlebell
    const kb = new T.Group();
    const kbBody = new T.Mesh(new T.SphereGeometry(0.1, 28, 20), dark); kbBody.scale.set(1, 0.92, 1); kbBody.position.y = -0.13; kb.add(kbBody);
    const handle = new T.Mesh(new T.TorusGeometry(0.06, 0.012, 12, 24, Math.PI), dark); handle.position.y = -0.05; handle.rotation.x = Math.PI; kb.add(handle);
    P.kb = shadow(kb);

    // balón medicinal
    const ball = new T.Mesh(new T.SphereGeometry(0.17, 32, 24), new T.MeshStandardMaterial({ color: 0x2c3a4a, roughness: 0.7 }));
    P.ball = shadow(ball);

    // barra de dominadas
    const rig = new T.Group();
    const pb = cyl(0.016, 2.0, steel, 16); pb.rotation.z = Math.PI / 2; rig.add(pb);
    // anclada a la pared por detrás: los soportes no tapan el cuerpo en la vista lateral
    for (const sx of [-1, 1]) {
      const arm = cyl(0.03, 0.75, dark, 12); arm.rotation.x = Math.PI / 2; arm.position.set(sx * 0.98, 0, -0.375); rig.add(arm);
      const post = cyl(0.045, 3, dark, 12); post.position.set(sx * 0.98, -1.5 + 0.2, -0.75); rig.add(post);
    }
    P.pullbar = shadow(rig);

    // anillas
    const rings = new T.Group();
    for (const sx of [-1, 1]) {
      const r = new T.Mesh(new T.TorusGeometry(0.09, 0.014, 12, 36), wood); r.name = 'ring'; r.userData.sx = sx; rings.add(r);
      const strap = new T.Mesh(new T.BoxGeometry(0.035, 1.2, 0.006), new T.MeshStandardMaterial({ color: 0x1d2a3a, roughness: 0.9 })); strap.name = 'strap'; strap.userData.sx = sx; rings.add(strap);
    }
    P.rings = shadow(rings);

    // paralelas
    const par = new T.Group();
    for (const sx of [-1, 1]) {
      const b = cyl(0.022, 1.2, steel, 16); b.rotation.x = Math.PI / 2; b.name = 'bar'; b.userData.sx = sx; par.add(b);
      for (const sz of [-1, 1]) { const post = cyl(0.025, 1, dark, 10); post.name = 'post'; post.userData = { sx, sz }; par.add(post); }
    }
    P.parallels = shadow(par);

    // cajón
    P.box = shadow(new T.Mesh(new T.BoxGeometry(0.75, 1, 0.55), wood));

    // remo
    const rower = new T.Group();
    const rail = new T.Mesh(new T.BoxGeometry(0.09, 0.05, 1.9), dark); rail.position.set(0, 0.3, 0.35); rower.add(rail);
    const fly = new T.Mesh(new T.CylinderGeometry(0.27, 0.27, 0.18, 32), dark); fly.rotation.z = Math.PI / 2; fly.position.set(0, 0.52, 1.45); rower.add(fly);
    const seat = new T.Mesh(new T.BoxGeometry(0.28, 0.05, 0.3), rubber); seat.name = 'seat'; rower.add(seat);
    const plate = new T.Mesh(new T.BoxGeometry(0.34, 0.3, 0.02), rubber); plate.name = 'plate'; rower.add(plate);
    const hndl = cyl(0.014, 0.5, steel, 10); hndl.rotation.z = Math.PI / 2; hndl.name = 'handle'; rower.add(hndl);
    P.rower = shadow(rower);

    // comba
    const ropeCurve = new T.CatmullRomCurve3([V(0.3, 0, 0.02), V(0.3, 0.45, 0), V(0.18, 0.86, 0), V(0, 0.97, 0), V(-0.18, 0.86, 0), V(-0.3, 0.45, 0), V(-0.3, 0, 0.02)]);
    P.rope = new T.Mesh(new T.TubeGeometry(ropeCurve, 80, 0.006, 6, false), new T.MeshStandardMaterial({ color: 0x3cc8ff, emissive: 0x0b4a66, roughness: 0.4 }));

    // colchoneta (abmat)
    P.mat = shadow(new T.Mesh(new T.BoxGeometry(0.34, 0.06, 0.3), new T.MeshStandardMaterial({ color: 0x22303d, roughness: 0.9 })));

    for (const [k, o] of Object.entries(P)) { if (k === 'plateMats') continue; o.visible = false; scene.add(o); }
    return P;
  }

  /* ---------------- Puntos de cada zona de carga ---------------- */
  function regionPoint(rig, region, side) {
    const sx = side === 'R' ? -1 : 1;
    const L = rig.legs[side === 'R' ? 'R' : 'L'];
    const A = rig.arms[side === 'R' ? 'R' : 'L'];
    const w = (o, x, y, z) => o.localToWorld(V(x, y, z));
    switch (region) {
      case 'neck': return w(rig.spine.C4, 0, 0.01, -0.02);
      case 'upper_back': return w(rig.spine.T6, 0, 0.01, -0.06);
      case 'low_back': return w(rig.spine.L3, 0, 0.02, -0.05);
      case 'shoulder': return w(A.shoulder, 0, 0, 0);
      case 'elbow': return w(A.elbow, 0, 0, 0);
      case 'wrist': return w(A.wrist, 0, -0.02, 0);
      case 'hip_front': return w(rig.pelvis, sx * 0.085, 0.0, 0.05);
      case 'glute': return w(rig.pelvis, sx * 0.1, 0.02, -0.08);
      case 'hamstring': return w(L.hip, 0, -0.22, -0.045);
      case 'knee': return w(L.knee, 0, 0, 0.03);
      case 'ankle': return w(L.ankle, 0, -0.01, -0.05);
      case 'foot': return w(L.ankle, 0, -0.06, 0.09);
      default: return null;
    }
  }
  ME.regionPoint = regionPoint;

  /* ---------------- Arcos de rango articular ---------------- */
  function arcSpec(rig, joint, side) {
    const st = rig.state;
    if (!st) return null;
    const P = st.P;
    const L = rig.legs[side], A = rig.arms[side];
    const pelvisBody = st.pelvisAbs - rig.delta;
    switch (joint) {
      case 'ankle_df': return { pivot: L.ankle, ref: P.legs[side].a || 0, sign: 1 };
      case 'knee_flex': return { pivot: L.knee, ref: P.legs[side].t + 180, sign: 1 };
      case 'hip_flex': case 'hamstrings': return { pivot: L.hip, ref: pelvisBody + 180, sign: -1 };
      case 'hip_ext': return { pivot: L.hip, ref: pelvisBody + 180, sign: 1 };
      case 'thoracic_ext': return { pivot: rig.spine.T12, ref: P.lt, sign: -1, center: true };
      case 'shoulder_flex': return { pivot: A.shoulder, ref: P.ut + 180, sign: -1 };
      case 'shoulder_ext': return { pivot: A.shoulder, ref: P.ut + 180, sign: 1 };
      case 'elbow_flex': return { pivot: A.elbow, ref: P.arms[side].ua, sign: -1, r: 0.09 };
      case 'wrist_ext': return { pivot: A.wrist, ref: P.arms[side].fa, sign: -1, r: 0.07 };
      case 'big_toe': return { pivot: L.toes, ref: 90 + (P.legs[side].a || 0), sign: -1, r: 0.06 };
      default: return null;
    }
  }

  /* ================================================================== */
  ME.Viewer = class Viewer {
    constructor(container, cb = {}) {
      this.container = container;
      this.cb = cb;
      const r = (this.renderer = new T.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' }));
      r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      r.outputEncoding = T.sRGBEncoding;
      r.toneMapping = T.ACESFilmicToneMapping;
      r.toneMappingExposure = 0.92;
      r.shadowMap.enabled = true;
      r.shadowMap.type = T.PCFSoftShadowMap;
      r.setClearColor(0x000000, 0);
      container.appendChild(r.domElement);

      const scene = (this.scene = new T.Scene());
      scene.fog = new T.Fog(0x0b1017, 7, 16);
      const pm = new T.PMREMGenerator(r);
      scene.environment = pm.fromScene(new T.RoomEnvironment(), 0.04).texture;

      this.camera = new T.PerspectiveCamera(30, 1, 0.05, 60);
      this.camera.position.set(-2.6, 1.5, 2.6);
      const c = (this.controls = new T.OrbitControls(this.camera, r.domElement));
      c.enableDamping = true;
      c.dampingFactor = 0.08;
      c.minDistance = 0.4;
      c.maxDistance = 9;
      c.maxPolarAngle = Math.PI * 0.53;
      c.target.set(0, 0.95, 0.1);
      c.autoRotateSpeed = 0.8;

      // luces
      scene.add(new T.HemisphereLight(0xcfe2ff, 0x201812, 0.22));
      const key = (this.key = new T.DirectionalLight(0xfff1de, 1.55));
      key.position.set(-2.4, 4.2, 2.8);
      key.castShadow = true;
      key.shadow.mapSize.set(2048, 2048);
      key.shadow.camera.left = -2; key.shadow.camera.right = 2; key.shadow.camera.top = 2.6; key.shadow.camera.bottom = -1;
      key.shadow.camera.near = 0.5; key.shadow.camera.far = 12;
      key.shadow.bias = -0.0004;
      key.shadow.normalBias = 0.02;
      scene.add(key, key.target);
      const rim = new T.DirectionalLight(0x6fb8ff, 1.05);
      rim.position.set(2.5, 2.6, -3);
      scene.add(rim);
      const fill = new T.DirectionalLight(0xffd7b0, 0.22);
      fill.position.set(3, 1.2, 2);
      scene.add(fill);

      // suelo / plataforma
      const floor = new T.Mesh(new T.CircleGeometry(2.6, 96), new T.MeshStandardMaterial({ color: 0x0c1118, roughness: 0.95, metalness: 0, envMapIntensity: 0.08 }));
      floor.rotation.x = -Math.PI / 2;
      floor.receiveShadow = true;
      scene.add(floor);
      const grid = new T.PolarGridHelper(2.6, 16, 8, 96, 0x2a3a4c, 0x1c2734);
      grid.position.y = 0.001;
      scene.add(grid);
      const ringGeo = new T.RingGeometry(2.58, 2.62, 128);
      const ring = new T.Mesh(ringGeo, new T.MeshBasicMaterial({ color: 0x2f9bff, transparent: true, opacity: 0.35 }));
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.002;
      scene.add(ring);

      // esqueletos
      this.materials = makeMaterials();
      this.rig = ME.buildSkeleton({ materials: this.materials });
      scene.add(this.rig.root);
      this.ghost = ME.buildSkeleton({ materials: this.materials, ghost: true });
      this.ghost.meshes.forEach((m) => { m.renderOrder = 5; });
      scene.add(this.ghost.root);
      this.skinMat = fresnelMaterial(0x7fd1ff, { power: 2.6, intensity: 0.55, base: 0.012 });
      this.skin = ME.buildEnvelope(this.rig, this.skinMat);
      this.setSkin(false);

      this.props = buildProps(scene);
      this.glowTex = glowTexture();
      this.glows = [];
      this.arcGroup = new T.Group();
      scene.add(this.arcGroup);

      // estado
      this.tl = null; this.tlGhost = null;
      this.u = 0; this.playing = true; this.speed = 1;
      this.highlights = { regions: [], joints: [] };
      this.arc = null;
      this.hovered = null;
      this.showGhost = true;
      this.clock = new T.Clock();
      this.camAnim = null;

      // interacción
      this.ray = new T.Raycaster();
      this.mouse = new T.Vector2();
      this.pointer = null;
      r.domElement.addEventListener('pointermove', (e) => { this.pointer = e; });
      r.domElement.addEventListener('pointerleave', () => { this.pointer = null; this.setHover(null); this.cb.onHover && this.cb.onHover(null); });
      r.domElement.addEventListener('click', () => { if (this.hovered && this.cb.onPick) this.cb.onPick(this.hovered.userData); });

      new ResizeObserver(() => this.resize()).observe(container);
      this.resize();
      this.loop = this.loop.bind(this);
      requestAnimationFrame(this.loop);
    }

    resize() {
      const w = this.container.clientWidth || 1, h = this.container.clientHeight || 1;
      this.renderer.setSize(w, h, false);
      this.renderer.domElement.style.width = '100%';
      this.renderer.domElement.style.height = '100%';
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
    }

    /* ---------- configuración ---------- */
    setTimelines(main, ghost) {
      const first = !this.tl;
      this.tl = main;
      this.tlGhost = ghost;
      for (const [k, o] of Object.entries(this.props)) if (k !== 'plateMats') o.visible = !!(main.props && main.props[k] != null && main.props[k] !== false);
      this.computeCenter();
      if (first) this.setView('threeq', true);
      this.renderFrame();
    }
    setGhost(on) { this.showGhost = on; this.ghost.root.visible = on; }
    setSkin(on) { this.skin.forEach((m) => { m.visible = on; }); }
    setPlaying(on) { this.playing = on; }
    setProgress(u) { this.u = u; this.renderFrame(); }
    setSpeed(s) { this.speed = s; }
    setAutoRotate(on) { this.controls.autoRotate = on; }
    setHighlights(h) { this.highlights = h || { regions: [], joints: [] }; }
    setArc(a) { this.arc = a; }

    computeCenter() {
      // Encuadre: caja vertical que contiene cabeza, manos, pelvis y pies a lo largo del movimiento
      let y0 = Infinity, y1 = -Infinity, zs = 0, n = 0;
      const w = V(0, 0, 0);
      for (const u of [0, 0.2, 0.4, 0.6, 0.8]) {
        const f = ME.sampleTimeline(this.tl, u);
        ME.applyPose(this.rig, f.P);
        this.rig.root.updateMatrixWorld(true);
        const pts = [this.rig.skull, this.rig.pelvis, this.rig.arms.L.grip, this.rig.arms.R.grip, this.rig.legs.L.toes, this.rig.legs.R.toes];
        for (const o of pts) {
          o.getWorldPosition(w);
          y0 = Math.min(y0, w.y); y1 = Math.max(y1, w.y);
        }
        this.rig.skull.getWorldPosition(w); zs += w.z; this.rig.pelvis.getWorldPosition(w); zs += w.z; n += 2;
      }
      y1 += 0.14; y0 -= 0.06; // cráneo y suelo
      const p = this.tl.props || {};
      if (p.pullbar != null) y1 = Math.max(y1, p.pullbar + 0.05);
      if (p.rings != null) y1 = Math.max(y1, p.rings + 0.1);
      this.center = V(0, (y0 + y1) / 2, zs / n);
      this.extent = Math.max(1.2, y1 - y0);
    }

    setView(name, instant = false) {
      const c0 = this.center || V(0, 0.95, 0.1);
      // Bajamos un poco el objetivo (la barra de reproducción tapa la parte baja) y
      // alejamos la cámara en visores estrechos para que quepan cuerpo y material.
      const c = V(c0.x, c0.y - 0.08, c0.z);
      // distancia para que quepa la altura del movimiento (fov vertical 30°) y, en visores estrechos, el ancho
      const fit = ((this.extent || 1.8) / 2 + 0.45) / Math.tan((15 * Math.PI) / 180);
      const k = Math.max(fit / 3.55, 1.0) * Math.max(1, 1.15 / Math.max(0.4, this.camera.aspect));
      const at = (dx, dy, dz, tgt = c, kk = k) => [V(tgt.x + dx * kk, tgt.y + dy * kk, tgt.z + dz * kk), tgt];
      const views = {
        side: at(-3.4, 0.1, 0),
        threeq: at(-2.5, 0.55, 2.5),
        front: at(0, 0.2, 3.6),
        back: at(0.4, 0.35, -3.5),
        spine: at(-1.05, 0.3, -1.05, V(0, c0.y + 0.15, c0.z - 0.05), 1),
        top: at(-0.6, 3.2, 0.9),
      };
      const v = views[name] || views.threeq;
      if (instant) {
        this.camera.position.copy(v[0]);
        this.controls.target.copy(v[1]);
        this.controls.update();
        return;
      }
      this.camAnim = { t: 0, p0: this.camera.position.clone(), t0: this.controls.target.clone(), p1: v[0], t1: v[1] };
    }

    /* ---------- bucle ---------- */
    loop() {
      requestAnimationFrame(this.loop);
      const dt = Math.min(0.05, this.clock.getDelta());
      if (this.tl && this.playing) {
        this.u = (this.u + (dt * this.speed) / (this.tl.dur || 3)) % 1;
        if (this.cb.onProgress) this.cb.onProgress(this.u);
      }
      if (this.camAnim) {
        const a = this.camAnim;
        a.t = Math.min(1, a.t + dt / 0.7);
        const k = a.t * a.t * (3 - 2 * a.t);
        this.camera.position.lerpVectors(a.p0, a.p1, k);
        this.controls.target.lerpVectors(a.t0, a.t1, k);
        if (a.t >= 1) this.camAnim = null;
      }
      this.controls.update();
      this.renderFrame(dt);
    }

    renderFrame(dt = 0) {
      if (!this.tl) return;
      const f = ME.sampleTimeline(this.tl, this.u);
      ME.applyPose(this.rig, f.P);
      this.frame = f;
      if (this.tlGhost && this.showGhost) ME.applyPose(this.ghost, ME.sampleTimeline(this.tlGhost, this.u).P);
      this.updateProps(f, dt);
      this.updateSpineColors();
      this.updateGlows(f);
      this.updateArc();
      this.updateHover();
      this.key.target.position.copy(this.center || V(0, 1, 0));
      this.renderer.render(this.scene, this.camera);
      if (this.cb.onFrame) this.cb.onFrame(f, this.rig.state);
    }

    /* ---------- material ---------- */
    updateProps(f, dt) {
      const rig = this.rig;
      const W = (o) => o.getWorldPosition(V(0, 0, 0));
      const gl = W(rig.arms.L.grip), gr = W(rig.arms.R.grip);
      const mid = gl.clone().add(gr).multiplyScalar(0.5);
      const pr = this.props;
      const tp = this.tl.props || {};
      if (pr.barbell.visible) {
        pr.barbell.position.set(0, Math.max(0.225, mid.y), mid.z);
        // en vistas laterales los discos tapan el cuerpo: se vuelven translúcidos
        const d = this.camera.position.clone().sub(this.controls.target).normalize();
        const lat = Math.abs(d.x);
        const op = 1 - 0.8 * clamp01((lat - 0.55) / 0.3);
        for (const m of pr.plateMats) { m.opacity = op; m.depthWrite = op > 0.95; }
      }
      if (pr.kb.visible) pr.kb.position.set(0, mid.y, mid.z);
      if (pr.ball.visible) {
        const fwd = rig.spine.T6.localToWorld(V(0, 0, 0.3)).sub(W(rig.spine.T6)).normalize();
        pr.ball.position.copy(mid).addScaledVector(fwd, 0.12).setX(0);
      }
      if (pr.pullbar.visible) pr.pullbar.position.set(0, tp.pullbar, mid.z);
      if (pr.rings.visible) {
        for (const o of pr.rings.children) {
          const g = o.userData.sx > 0 ? gl : gr;
          if (o.name === 'ring') { o.position.set(g.x, g.y, g.z); o.rotation.set(0, Math.PI / 2, 0); }
          else { o.position.set(g.x, g.y + 0.69, g.z); }
        }
      }
      if (pr.parallels.visible) {
        for (const o of pr.parallels.children) {
          const g = o.userData.sx > 0 ? gl : gr;
          if (o.name === 'bar') o.position.set(g.x, tp.parallels - 0.02, g.z);
          else o.position.set(g.x, (tp.parallels - 0.02) / 2, g.z + o.userData.sz * 0.5);
          if (o.name === 'post') o.scale.y = tp.parallels - 0.02;
        }
      }
      if (pr.box.visible) { const b = tp.box; pr.box.scale.y = b.h; pr.box.position.set(0, b.h / 2, b.z + 0.08); }
      if (pr.rower.visible) {
        const hip = W(rig.pelvis);
        const ankle = W(rig.legs.L.ankle).add(W(rig.legs.R.ankle)).multiplyScalar(0.5);
        for (const o of pr.rower.children) {
          if (o.name === 'seat') o.position.set(0, hip.y - 0.11, hip.z - 0.02);
          if (o.name === 'plate') { o.position.set(0, ankle.y - 0.02, ankle.z + 0.06); o.rotation.x = -0.75; }
          if (o.name === 'handle') o.position.set(0, mid.y, mid.z);
        }
      }
      if (pr.rope.visible) {
        // la comba gira alrededor del eje que une las dos manos
        this.ropeAng = ((this.ropeAng || 0) + dt * Math.PI * 2 * 1.35) % (Math.PI * 2);
        pr.rope.position.set(0, mid.y, mid.z - 0.04);
        pr.rope.rotation.set(this.ropeAng, 0, 0);
      }
      if (pr.mat.visible) { const p = W(rig.spine.L3); pr.mat.position.set(0, 0.03, p.z); }
    }

    /* ---------- columna coloreada por compensación ---------- */
    updateSpineColors() {
      const st = this.rig.state;
      const focus = this.focusIds;
      for (const v of ME.SPINE) {
        const s = st.seg[v.id];
        const strain = s.kind === 'comp' ? clamp01((Math.abs(s.extra) - 1.2) / 6) : 0;
        const body = this.rig.parts[v.id];
        const disc = this.rig.parts[`disc_${v.id}`];
        const col = sevColor(strain);
        body.material.emissive.copy(col).multiplyScalar(strain * 0.9);
        disc.material.color.copy(disc.material.userData.baseColor).lerp(col, strain);
        disc.material.emissive.copy(col).multiplyScalar(strain * 1.1);
      }
      // resto de huesos: realce por foco o hover
      for (const m of this.rig.meshes) {
        if (m.userData.vertebra || !m.material.emissive) continue;
        const f = focus && focus.has(m.userData.id) ? 0.5 + 0.25 * Math.sin(performance.now() / 220) : 0;
        m.material.emissive.setRGB(0.25 * f, 0.55 * f, 1.0 * f);
      }
      if (this.hovered && this.hovered.material.emissive) this.hovered.material.emissive.add(new T.Color(0x1d3a55));
    }

    /* ---------- focos de carga ---------- */
    updateGlows(f) {
      const list = [];
      const k = 0.3 + 0.7 * Math.pow(f.k, 1.3);
      for (const h of this.highlights.regions) {
        const sides = h.side === 'C' ? ['C'] : [h.side];
        for (const s of sides) {
          const p = regionPoint(this.rig, h.region, s);
          if (p) list.push({ p, sev: h.sev * k, focus: h.focus });
        }
      }
      while (this.glows.length < list.length) {
        const sp = new T.Sprite(new T.SpriteMaterial({ map: this.glowTex, blending: T.AdditiveBlending, depthTest: false, depthWrite: false, transparent: true }));
        sp.renderOrder = 20;
        this.scene.add(sp);
        this.glows.push(sp);
      }
      const t = performance.now() / 1000;
      this.glows.forEach((g, i) => {
        const it = list[i];
        g.visible = !!it && it.sev > 0.03;
        if (!g.visible) return;
        const pulse = 0.82 + 0.18 * Math.sin(t * 4 + i);
        g.position.copy(it.p);
        const s = (0.07 + 0.16 * it.sev) * (it.focus ? 1.35 : 1) * pulse;
        g.scale.set(s, s, s);
        g.material.color.copy(sevColor(it.sev));
        g.material.opacity = Math.min(1, 0.35 + it.sev * 0.9);
      });
    }

    /* ---------- arco de movilidad ---------- */
    updateArc() {
      const grp = this.arcGroup;
      while (grp.children.length) { const c = grp.children.pop(); c.geometry.dispose(); }
      if (!this.arc) return;
      const { joint, side, value, normal, status } = this.arc;
      const spec = arcSpec(this.rig, joint, side);
      if (!spec) return;
      const p = spec.pivot.getWorldPosition(V(0, 0, 0));
      const flip = this.rig.state.P.flip ? 180 : 0;
      const off = spec.center ? -0.16 : side === 'L' ? 0.09 : -0.09;
      const R = spec.r || 0.14;
      const pt = (a, r) => V(p.x + off, p.y + Math.cos((a + flip) * D2R) * r, p.z + Math.sin((a + flip) * D2R) * r);
      const sector = (a0, a1, r0, r1, color, opacity) => {
        const n = Math.max(6, Math.ceil(Math.abs(a1 - a0) / 3));
        const pos = [];
        for (let i = 0; i < n; i++) {
          const x0 = a0 + ((a1 - a0) * i) / n, x1 = a0 + ((a1 - a0) * (i + 1)) / n;
          const A = pt(x0, r0), B = pt(x0, r1), C = pt(x1, r1), D = pt(x1, r0);
          pos.push(...A.toArray(), ...B.toArray(), ...C.toArray(), ...A.toArray(), ...C.toArray(), ...D.toArray());
        }
        const g = new T.BufferGeometry();
        g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
        const m = new T.Mesh(g, new T.MeshBasicMaterial({ color, transparent: true, opacity, side: T.DoubleSide, depthTest: false, depthWrite: false }));
        m.renderOrder = 30;
        grp.add(m);
      };
      const line = (a0, a1, r, color) => {
        const n = Math.max(8, Math.ceil(Math.abs(a1 - a0) / 2));
        const pts = [];
        for (let i = 0; i <= n; i++) pts.push(pt(a0 + ((a1 - a0) * i) / n, r));
        const g = new T.BufferGeometry().setFromPoints(pts);
        const l = new T.Line(g, new T.LineBasicMaterial({ color, transparent: true, opacity: 0.95, depthTest: false }));
        l.renderOrder = 31;
        grp.add(l);
      };
      const ray = (a, r, color) => {
        const g = new T.BufferGeometry().setFromPoints([pt(a, 0), pt(a, r)]);
        const l = new T.Line(g, new T.LineBasicMaterial({ color, depthTest: false }));
        l.renderOrder = 32;
        grp.add(l);
      };
      const colors = { ok: 0x34d399, warn: 0xfbbf24, bad: 0xff4d6d };
      const c = colors[status] || 0x38bdf8;
      const a0 = spec.ref;
      sector(a0, a0 + spec.sign * value, 0, R, c, 0.32);
      line(a0, a0 + spec.sign * normal, R * 1.12, 0x9fd8ff);
      ray(a0, R * 1.2, 0xffffff);
      ray(a0 + spec.sign * value, R * 1.05, c);
      ray(a0 + spec.sign * normal, R * 1.18, 0x9fd8ff);
    }

    /* ---------- selección con el ratón ---------- */
    setHover(mesh) { this.hovered = mesh; }
    updateHover() {
      if (!this.pointer) return;
      const rect = this.renderer.domElement.getBoundingClientRect();
      this.mouse.set(((this.pointer.clientX - rect.left) / rect.width) * 2 - 1, -((this.pointer.clientY - rect.top) / rect.height) * 2 + 1);
      this.ray.setFromCamera(this.mouse, this.camera);
      const hit = this.ray.intersectObjects(this.rig.meshes, false).find((h) => h.object.visible && h.object.userData.id !== 'cavities');
      const m = hit ? hit.object : null;
      this.setHover(m);
      if (this.cb.onHover) this.cb.onHover(m ? m.userData : null, this.pointer.clientX - rect.left, this.pointer.clientY - rect.top);
    }

    setFocus(ids) { this.focusIds = ids && ids.length ? new Set(ids) : null; }
  };
})();
