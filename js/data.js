/* Datos base: articulaciones, zonas de dolor y valores de referencia.
 * Los valores "normales" son aproximaciones orientativas de la literatura
 * (goniometría en adultos sanos) — no son un diagnóstico. */
(function () {
  const ME = (window.ME = window.ME || {});

  ME.GROUPS = [
    { id: 'foot', name: 'Tobillo y pie' },
    { id: 'knee', name: 'Rodilla' },
    { id: 'hip', name: 'Cadera' },
    { id: 'spine', name: 'Columna torácica' },
    { id: 'shoulder', name: 'Hombro' },
    { id: 'scapula', name: 'Escápula' },
    { id: 'elbow', name: 'Codo' },
    { id: 'wrist', name: 'Muñeca' },
  ];

  ME.JOINTS = [
    {
      id: 'ankle_df', group: 'foot', name: 'Dorsiflexión de tobillo', short: 'Tobillo (dorsiflexión)',
      min: 0, max: 55, normal: 40, unit: '°', bilateral: true, quick: [15, 28, 40, 48], gain: 6,
      extra: (v) => `≈ ${(v / 3.6).toFixed(1)} cm en el test rodilla-pared`,
      test: 'Test rodilla-pared: descalzo frente a una pared, lleva la rodilla a tocarla sin levantar el talón. Aleja el pie todo lo que puedas manteniendo el contacto. Cada cm entre el dedo gordo y la pared ≈ 3,6°. 10 cm o más ≈ bueno; menos de 7 cm ≈ limitado.',
      drills: [
        'Rodilla a la pared con pausa de 2 s al final, 2×15 por lado',
        'Estiramiento de sóleo con rodilla flexionada en un escalón, 3×45 s',
        'Movilización con banda tirando del tobillo hacia atrás, 2×10 por lado',
      ],
    },
    {
      id: 'big_toe', group: 'foot', name: 'Extensión del dedo gordo', short: 'Dedo gordo',
      min: 0, max: 90, normal: 65, unit: '°', bilateral: true, quick: [25, 45, 65, 80], gain: 10,
      test: 'De pie, levanta solo el dedo gordo manteniendo el resto del pie apoyado (o empújalo con la mano). Unos 65° o más es normal. La zancada, correr y saltar a la comba dependen mucho de él.',
      drills: [
        'Sentarse sobre los talones con los dedos extendidos (toe sit), 3×30 s',
        'Movilización manual del dedo gordo hacia arriba, 2×20',
        'Elevaciones de talón lentas cargando sobre el dedo gordo, 3×12',
      ],
    },
    {
      id: 'knee_flex', group: 'knee', name: 'Flexión de rodilla', short: 'Rodilla (flexión)',
      min: 60, max: 160, normal: 140, unit: '°', bilateral: true, quick: [95, 120, 140, 150], gain: 8,
      test: 'Boca abajo, lleva el talón hacia el glúteo (con ayuda de una toalla si hace falta). Si queda a 1–2 dedos ≈ 140°. Poder sentarte sobre los talones sin dolor ≈ 150°.',
      drills: [
        'Sentarse sobre los talones con un cojín entre glúteo y talones, bajándolo con el tiempo, 3×45 s',
        'Estiramiento de cuádriceps tumbado de lado, 3×40 s',
        'Sentadilla profunda asistida agarrado a un poste, 3×30 s',
      ],
    },
    {
      id: 'hip_flex', group: 'hip', name: 'Flexión de cadera', short: 'Cadera (flexión)',
      min: 60, max: 140, normal: 120, unit: '°', bilateral: true, quick: [85, 105, 120, 130], gain: 8,
      test: 'Boca arriba, lleva una rodilla al pecho sin que la otra pierna se levante y sin que la pelvis se redondee (pon una mano bajo la lumbar). Muslo a ~30° del tronco ≈ 120°.',
      drills: [
        'Balanceo en cuadrupedia hacia atrás manteniendo la lumbar neutra, 2×12',
        'Sentadilla goblet con pausa abajo de 5 s, 3×5',
        'Movilización de cadera con banda en cuadrupedia (tracción lateral), 2×10',
      ],
    },
    {
      id: 'hamstrings', group: 'hip', name: 'Isquiotibiales (pierna recta)', short: 'Isquios',
      min: 20, max: 110, normal: 80, unit: '°', bilateral: true, quick: [45, 62, 80, 95], gain: 10,
      test: 'Elevación de pierna recta: boca arriba, sube una pierna sin doblar la rodilla, con la otra pegada al suelo. Mide el ángulo con el suelo. 80° o más ≈ bueno; menos de 60° ≈ limitado.',
      drills: [
        'Peso muerto rumano ligero con bajada lenta (3–4 s), 3×8',
        'Estiramiento activo de isquios con banda (contraer-relajar), 3×30 s',
        'Bisagra de cadera con palo en la espalda, 2×10',
      ],
    },
    {
      id: 'hip_ext', group: 'hip', name: 'Extensión de cadera', short: 'Cadera (extensión)',
      min: -15, max: 30, normal: 15, unit: '°', bilateral: true, quick: [-5, 5, 15, 22], gain: 6,
      test: 'Test de Thomas: tumbado al borde de una cama, lleva una rodilla al pecho. La otra pierna debería quedar colgando por debajo de la horizontal (≈10–15°). Si el muslo queda por encima de la horizontal, el valor es negativo.',
      drills: [
        'Estiramiento de flexores en semi-arrodillado apretando el glúteo, 3×45 s',
        'Puente de glúteo con pausa arriba, 3×10',
        'Couch stretch progresivo (con apoyo de manos), 3×40 s',
      ],
    },
    {
      id: 'hip_ir', group: 'hip', name: 'Rotación interna de cadera', short: 'Cadera (rot. interna)',
      min: 0, max: 50, normal: 35, unit: '°', bilateral: true, quick: [10, 22, 35, 45], gain: 6,
      test: 'Sentado al borde de una silla con rodillas a 90°, deja que el pie se vaya hacia fuera sin mover la rodilla. Ángulo de la espinilla respecto a la vertical. ~35° es normal.',
      drills: [
        'Transiciones 90/90 de cadera, 2×8 por lado',
        'Rotación interna activa en posición 90/90 (levantar el pie de atrás), 3×8',
        'Estiramiento de cadera en 90/90 inclinándote sobre la pierna trasera, 3×30 s',
      ],
    },
    {
      id: 'hip_er', group: 'hip', name: 'Rotación externa de cadera', short: 'Cadera (rot. externa)',
      min: 0, max: 60, normal: 45, unit: '°', bilateral: true, quick: [15, 30, 45, 55], gain: 7,
      test: 'Sentado con la rodilla a 90°, deja caer el pie hacia dentro sin mover la rodilla. ~45° es normal. También: posición de mariposa o "figura 4" tumbado.',
      drills: [
        'Estiramiento en figura 4 (piriforme), 3×40 s',
        'Paloma modificada sobre una mesa o cama, 3×40 s',
        'Sentadilla cossack lenta con apoyo, 2×6 por lado',
      ],
    },
    {
      id: 'thoracic_ext', group: 'spine', name: 'Extensión torácica', short: 'Torácica (extensión)',
      min: 0, max: 40, normal: 25, unit: '°', bilateral: false, quick: [5, 15, 25, 32], gain: 6,
      test: 'Sentado con la espalda y la cabeza contra la pared, sube los brazos estirados. Si los pulgares tocan la pared sin arquear la zona lumbar ni separar la cabeza ≈ bueno. Si la espalda alta está muy curvada y no se endereza ≈ muy rígida. Usa los botones rápidos si no tienes forma de medirlo.',
      drills: [
        'Extensiones sobre foam roller, vértebra a vértebra, 2×10',
        'Libro abierto (rotación torácica de lado), 2×10 por lado',
        'Estiramiento en banco con codos apoyados (prayer stretch), 3×30 s',
      ],
    },
    {
      id: 'shoulder_flex', group: 'shoulder', name: 'Flexión de hombro (brazos arriba)', short: 'Hombro (flexión)',
      min: 60, max: 190, normal: 175, unit: '°', bilateral: true, quick: [130, 155, 175, 185], gain: 10,
      test: 'Boca arriba con rodillas dobladas y la lumbar pegada al suelo, sube los brazos estirados por encima de la cabeza. Si llegan al suelo sin arquear la espalda ≈ 180°. A un palmo del suelo ≈ 160°.',
      drills: [
        'Estiramiento de dorsal con codos en banco (rodillas en el suelo), 3×40 s',
        'Deslizamientos en pared (wall slides) con la espalda pegada, 2×10',
        'Colgarse de la barra con pies apoyados, 3×20–30 s (si lo toleras)',
      ],
    },
    {
      id: 'shoulder_er', group: 'shoulder', name: 'Rotación externa de hombro', short: 'Hombro (rot. externa)',
      min: 0, max: 120, normal: 90, unit: '°', bilateral: true, quick: [40, 65, 90, 105], gain: 10,
      test: 'Boca arriba, brazo separado a 90° y codo a 90°. Deja caer la mano hacia atrás (hacia la cabeza) sin que el hombro se despegue. Antebrazo paralelo al suelo ≈ 90°.',
      drills: [
        'Rotación externa pasiva con palo, 3×30 s',
        'Rotación externa con banda en posición 90/90, 3×12',
        'Estiramiento de pectoral en el marco de una puerta, 3×30 s',
      ],
    },
    {
      id: 'shoulder_ir', group: 'shoulder', name: 'Rotación interna de hombro', short: 'Hombro (rot. interna)',
      min: 0, max: 90, normal: 65, unit: '°', bilateral: true, quick: [25, 45, 65, 80], gain: 8,
      test: 'Igual que la rotación externa, pero llevando la mano hacia la cadera sin que el hombro se despegue de la superficie. 60–70° es normal.',
      drills: [
        'Sleeper stretch suave tumbado de lado, 3×30 s',
        'Toalla por detrás de la espalda, subiendo la mano de abajo, 2×10',
        'Rotación interna con banda, 3×12',
      ],
    },
    {
      id: 'shoulder_ext', group: 'shoulder', name: 'Extensión de hombro', short: 'Hombro (extensión)',
      min: 0, max: 70, normal: 50, unit: '°', bilateral: true, quick: [15, 30, 50, 60], gain: 8,
      test: 'De pie, lleva los brazos estirados hacia atrás sin inclinar el tronco hacia delante. ~50° es normal. Si apenas pasan de la línea del cuerpo, está limitada.',
      drills: [
        'Estiramiento de pectoral y bíceps con manos atrás apoyadas en un banco, 3×30 s',
        'Fondos en banco asistidos con rango corto que aumentas poco a poco',
        'Palo por detrás de la espalda subiéndolo lentamente, 2×10',
      ],
    },
    {
      id: 'scap_upward', group: 'scapula', name: 'Rotación superior escapular', short: 'Escápula (rot. superior)',
      min: 0, max: 120, normal: 100, unit: '%', bilateral: true, quick: [40, 70, 100, 110], gain: 15,
      test: 'Difícil de medir a solas: estima un % de lo normal. Señales de limitación: al subir los brazos los hombros "se encogen" hacia las orejas, dolor o chasquido entre 70° y 120° de elevación, o el omóplato sobresale. Si alguien te mira: el borde inferior del omóplato debería girar hacia la axila.',
      drills: [
        'Deslizamientos en pared con foam roller y encogimiento final, 2×10',
        'Elevaciones en "Y" boca abajo, 3×10',
        'Encogimientos con brazos arriba (overhead shrugs) con palo, 3×10',
      ],
    },
    {
      id: 'scap_depression', group: 'scapula', name: 'Depresión y retracción escapular', short: 'Escápula (depresión)',
      min: 0, max: 120, normal: 100, unit: '%', bilateral: true, quick: [40, 70, 100, 110], gain: 15,
      test: 'Colgado de la barra (con pies apoyados si hace falta), intenta subir unos cm solo bajando los hombros, sin doblar codos. Si lo haces 3–5 cm controlado ≈ 100%. Si los hombros se quedan pegados a las orejas, estima un % menor.',
      drills: [
        'Dominadas escapulares (scap pull-ups) con pies apoyados, 3×8',
        'Fondos escapulares en paralelas o entre dos sillas, 3×8',
        'Remo con pausa de 2 s juntando omóplatos, 3×10',
      ],
    },
    {
      id: 'elbow_flex', group: 'elbow', name: 'Flexión de codo', short: 'Codo (flexión)',
      min: 60, max: 160, normal: 145, unit: '°', bilateral: true, quick: [100, 125, 145, 152], gain: 6,
      test: 'Dobla el codo al máximo: si los dedos tocan el hombro ≈ 145°. Es clave para el front rack.',
      drills: [
        'Estiramiento de tríceps por encima de la cabeza, 3×30 s',
        'Front rack con correas/banda sujetando la barra, 3×30 s',
        'Automasaje de tríceps con pelota, 1–2 min',
      ],
    },
    {
      id: 'wrist_ext', group: 'wrist', name: 'Extensión de muñeca', short: 'Muñeca (extensión)',
      min: 0, max: 100, normal: 70, unit: '°', bilateral: true, quick: [30, 50, 70, 85], gain: 8,
      test: 'Palma apoyada en una mesa con el antebrazo vertical = 90°. Lo normal pasivo es ~70°. Si al apoyar las palmas en el suelo con los brazos verticales duele o no llegas, está limitada.',
      drills: [
        'Balanceos de muñeca en cuadrupedia (adelante-atrás), 2×15',
        'Estiramiento de flexores de antebrazo, 3×30 s',
        'Apoyos sobre puños o paralelas mientras mejoras (adaptación)',
      ],
    },
  ];

  ME.JOINT = Object.fromEntries(ME.JOINTS.map((j) => [j.id, j]));

  ME.REGIONS = {
    neck: { name: 'Cuello / trapecio', axial: true },
    shoulder: { name: 'Hombro', axial: false },
    elbow: { name: 'Codo', axial: false },
    wrist: { name: 'Muñeca', axial: false },
    upper_back: { name: 'Espalda alta (dorsal)', axial: true },
    low_back: { name: 'Zona lumbar', axial: true },
    hip_front: { name: 'Cadera anterior / ingle', axial: false },
    glute: { name: 'Glúteo / cadera lateral', axial: false },
    hamstring: { name: 'Isquiotibiales', axial: false },
    knee: { name: 'Rodilla', axial: false },
    ankle: { name: 'Tobillo / Aquiles', axial: false },
    foot: { name: 'Pie / fascia plantar', axial: false },
  };

  ME.SIDE_NAME = { L: 'izquierdo', R: 'derecho', C: '', both: 'ambos lados' };

  ME.regionKeyLabel = function (key) {
    const [r, s] = key.split(':');
    const reg = ME.REGIONS[r];
    if (!reg) return key;
    if (s === 'C') return reg.name;
    return `${reg.name} (${s === 'L' ? 'izq.' : 'der.'})`;
  };

  /* ---------- Perfiles ---------- */
  ME.makeProfile = function (valuesFn) {
    const values = {};
    const linked = {};
    for (const j of ME.JOINTS) {
      const v = valuesFn(j);
      if (j.bilateral) {
        values[j.id] = typeof v === 'object' ? { L: v.L, R: v.R } : { L: v, R: v };
        linked[j.id] = typeof v !== 'object' || v.L === v.R;
      } else {
        values[j.id] = typeof v === 'object' ? v.L : v;
      }
    }
    return { values, linked };
  };

  ME.normalProfile = () => ME.makeProfile((j) => j.normal);

  const STIFF = {
    ankle_df: { L: 30, R: 24 }, big_toe: 50, knee_flex: 135, hip_flex: 105, hamstrings: 60,
    hip_ext: 3, hip_ir: 22, hip_er: 35, thoracic_ext: 12, shoulder_flex: 158, shoulder_er: 70,
    shoulder_ir: 50, shoulder_ext: 38, scap_upward: 75, scap_depression: 80, elbow_flex: 140, wrist_ext: 58,
  };
  ME.PRESETS = [
    { id: 'normal', name: 'Valores de referencia', make: () => ME.normalProfile() },
    { id: 'stiff', name: 'Ejemplo: rigidez típica', make: () => ME.makeProfile((j) => STIFF[j.id] ?? j.normal) },
  ];

  /* Valores de un lado ("L" | "R") como objeto plano jointId -> número */
  ME.sideValues = function (profile, side) {
    const out = {};
    for (const j of ME.JOINTS) {
      const v = profile.values[j.id];
      out[j.id] = j.bilateral ? v[side] : v;
    }
    return out;
  };

  ME.jointStatus = function (joint, value) {
    const span = joint.normal - joint.min;
    const r = span > 0 ? (value - joint.min) / span : 1;
    if (r >= 0.9) return 'ok';
    if (r >= 0.65) return 'warn';
    return 'bad';
  };
})();
