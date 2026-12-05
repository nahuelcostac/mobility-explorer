/* Movimientos de CrossFit: qué exige cada uno y qué pasa cuando no llegas.
 * Cada "demanda": articulación, valor necesario para la posición ideal (need),
 * valor por debajo del cual la compensación es máxima (min), importancia (w),
 * compensación típica, zonas que se sobrecargan y cómo escalar mientras mejoras. */
(function () {
  const ME = (window.ME = window.ME || {});

  const D = (j, need, min, w, text, regions, scale) => ({ j, need, min, w, text, regions, scale });

  const SQUAT_HIP = [
    D('hip_ir', 25, 8, 0.4, 'Pinzamiento anterior de cadera en el fondo', { hip_front: 0.9, low_back: 0.3 },
      'Postura algo más ancha con pies más abiertos; no fuerces la profundidad si notas pinchazo en la ingle.'),
    D('hip_er', 35, 15, 0.5, 'Las rodillas colapsan hacia dentro (valgo)', { knee: 0.8, glute: 0.4, hip_front: 0.2 },
      'Banda elástica sobre las rodillas como recordatorio y trabajo de glúteo medio.'),
  ];

  const FRONT_RACK = (k = 1) => [
    D('shoulder_er', 80, 40, 0.7 * k, 'Codos bajos en el front rack', { wrist: 0.7, elbow: 0.5, shoulder: 0.4 },
      'Agarre más ancho y solo 2–3 dedos bajo la barra, o brazos cruzados con poco peso.'),
    D('wrist_ext', 70, 35, 0.6 * k, 'Muñeca sobrecargada en el rack', { wrist: 1 },
      'Agarra con las yemas de los dedos o usa correas enganchadas a la barra.'),
    D('elbow_flex', 140, 110, 0.4 * k, 'El codo no cierra lo suficiente en el rack', { elbow: 0.6, wrist: 0.5 },
      'Agarre más ancho; con kettlebells/mancuernas el rack es más cómodo.'),
    D('shoulder_flex', 160, 120, 0.5 * k, 'Dorsales cortos: los codos caen en el rack', { wrist: 0.5, elbow: 0.4, upper_back: 0.4 },
      'Estira dorsal antes de entrenar; mancuernas en lugar de barra mientras mejoras.'),
  ];

  const OVERHEAD_EXTRA = (k = 1) => [
    D('scap_upward', 90, 45, 0.6 * k, 'Poca rotación escapular: compresión en el hombro', { shoulder: 0.9, neck: 0.6 },
      'Activa "encoger hacia arriba" en el bloqueo; agarre algo más ancho; landmine press como alternativa.'),
    D('wrist_ext', 60, 30, 0.3 * k, 'Muñeca hiperextendida bajo la barra', { wrist: 0.8 },
      'Barra en la base de la palma (no en los dedos), muñequeras.'),
  ];

  const LUMBAR = 'low_back';

  ME.CATEGORIES = [
    { id: 'all', name: 'Todos' },
    { id: 'lift', name: 'Halterofilia y fuerza' },
    { id: 'gym', name: 'Gimnásticos' },
    { id: 'mono', name: 'Metcon / otros' },
  ];

  ME.MOVEMENTS = [
    {
      id: 'air_squat', name: 'Air squat', cat: 'gym',
      squat: { load: 'arms', mass: 0, maxLean: 50, target: -95 },
      demands: [...SQUAT_HIP],
    },
    {
      id: 'back_squat', name: 'Back squat', cat: 'lift',
      squat: { load: 'back', mass: 0.6, maxLean: 50, target: -92 },
      demands: [
        ...SQUAT_HIP,
        D('shoulder_er', 60, 25, 0.4, 'Hombro y codo forzados al sujetar la barra', { shoulder: 0.7, elbow: 0.6 },
          'Agarre más ancho, pulgares por encima de la barra; safety squat bar si la hay.'),
        D('thoracic_ext', 15, 0, 0.3, 'La espalda alta se redondea bajo la barra', { upper_back: 0.7, [LUMBAR]: 0.3 },
          'Barra alta (high bar) y menos carga; trabaja la extensión torácica.'),
      ],
    },
    {
      id: 'front_squat', name: 'Front squat', cat: 'lift',
      squat: { load: 'front', mass: 0.5, maxLean: 30, target: -95, teUse: 0.5 },
      demands: [
        ...SQUAT_HIP, ...FRONT_RACK(1),
        D('thoracic_ext', 20, 5, 0.4, 'La espalda alta se redondea y la barra cae', { upper_back: 0.8, wrist: 0.3 },
          'Pausa abajo con poco peso; goblet squat como alternativa.'),
      ],
    },
    {
      id: 'overhead_squat', name: 'Overhead squat', cat: 'lift',
      squat: { load: 'overhead', mass: 0.3, maxLean: 40, target: -95, teUse: 1 },
      demands: [...SQUAT_HIP, ...OVERHEAD_EXTRA(1)],
    },
    {
      id: 'thruster', name: 'Thruster', cat: 'lift',
      squat: { load: 'front', mass: 0.4, maxLean: 32, target: -92, teUse: 0.5 },
      overhead: { K: 15 },
      demands: [...SQUAT_HIP, ...FRONT_RACK(0.8), ...OVERHEAD_EXTRA(0.7).slice(0, 1)],
    },
    {
      id: 'wall_ball', name: 'Wall ball', cat: 'mono',
      squat: { load: 'ball', mass: 0.06, maxLean: 42, target: -95, teUse: 0.5 },
      demands: [
        ...SQUAT_HIP,
        D('shoulder_flex', 160, 120, 0.4, 'Arqueas la zona lumbar al lanzar', { [LUMBAR]: 0.7, shoulder: 0.4 },
          'Lanza a una diana más baja y mantén las costillas "cerradas".'),
        D('wrist_ext', 55, 25, 0.25, 'Muñecas forzadas al recibir el balón', { wrist: 0.7 }, 'Recibe con las palmas más por debajo del balón.'),
      ],
    },
    {
      id: 'deadlift', name: 'Deadlift', cat: 'lift',
      hinge: { arm: 0.37 },
      demands: [
        D('scap_depression', 80, 40, 0.5, 'La barra se separa y la espalda alta se redondea', { upper_back: 0.7, [LUMBAR]: 0.5 },
          'Piensa en "meter los hombros en los bolsillos"; menos carga y pausa a la altura de la rodilla.'),
        D('hip_ext', 0, -15, 0.3, 'Hiperextiendes la lumbar al bloquear arriba', { [LUMBAR]: 0.8, hip_front: 0.3 },
          'Termina apretando glúteos, no echando el tronco hacia atrás.'),
      ],
    },
    {
      id: 'clean', name: 'Clean (cargada)', cat: 'lift',
      hinge: { arm: 0.37 },
      squat: { load: 'front', mass: 0.5, maxLean: 30, target: -95, teUse: 0.5 },
      demands: [...SQUAT_HIP, ...FRONT_RACK(1)],
      scaleNote: 'Power clean (recepción alta) o hang clean mientras mejoras.',
    },
    {
      id: 'snatch', name: 'Snatch (arrancada)', cat: 'lift',
      hinge: { arm: 0.35 },
      squat: { load: 'overhead', mass: 0.35, maxLean: 40, target: -95, teUse: 1 },
      demands: [
        ...SQUAT_HIP, ...OVERHEAD_EXTRA(1),
        D('shoulder_ir', 50, 25, 0.3, 'Giro de codos forzado en el turnover', { shoulder: 0.6 },
          'Trabaja el tirón alto (high pull) con PVC; power snatch desde colgado.'),
      ],
      scaleNote: 'Power snatch o hang power snatch con mancuerna.',
    },
    {
      id: 'shoulder_to_overhead', name: 'Press / Push press / Jerk', cat: 'lift',
      overhead: { K: 15 },
      demands: [
        ...FRONT_RACK(0.7), ...OVERHEAD_EXTRA(1),
        D('hip_ext', 10, -5, 0.4, 'Pierna trasera del split: arqueas la lumbar', { [LUMBAR]: 0.7, hip_front: 0.5 },
          'Push jerk (sin split) o split más corto.'),
        D('ankle_df', 25, 10, 0.2, 'Rodilla delantera del split bloqueada', { knee: 0.5, ankle: 0.3 }, 'Split más corto.'),
      ],
    },
    {
      id: 'hspu', name: 'Handstand push-up', cat: 'gym',
      overhead: { K: 15, inverted: true },
      demands: [
        D('wrist_ext', 78, 50, 0.7, 'Muñecas muy cargadas en vertical', { wrist: 1 },
          'Paralelas o discos inclinados bajo las manos; pike push-up en cajón.'),
        D('scap_upward', 95, 50, 0.6, 'Hombros "hundidos": cuello y hombro sufren', { shoulder: 0.8, neck: 0.6 },
          'Empuja el suelo y encoge hacia arriba; pike push-up con pies elevados.'),
      ],
    },
    {
      id: 'pull_up', name: 'Pull-up (dominada)', cat: 'gym',
      pose: 'hang',
      demands: [
        D('shoulder_flex', 170, 130, 0.6, 'En el colgado arqueas la lumbar (costillas abiertas)', { [LUMBAR]: 0.6, shoulder: 0.6 },
          'Dominadas con banda o en anillas bajas; trabaja la posición hollow.'),
        D('scap_depression', 80, 35, 0.7, 'Colgado pasivo: el hombro aguanta la carga', { shoulder: 1, elbow: 0.4 },
          'Empieza cada repetición con una dominada escapular; evita el kipping de momento.'),
        D('scap_upward', 80, 40, 0.4, 'Hombros encogidos hacia las orejas', { neck: 0.7, shoulder: 0.5 },
          'Rango más corto y control escapular.'),
      ],
    },
    {
      id: 'toes_to_bar', name: 'Toes-to-bar', cat: 'gym',
      pose: 't2b',
      demands: [
        D('hamstrings', 75, 40, 0.7, 'La lumbar se redondea para subir los pies', { [LUMBAR]: 0.8, hamstring: 0.4 },
          'Knees-to-elbows o elevaciones de rodillas.'),
        D('hip_flex', 120, 90, 0.4, 'Compensas con el tronco en lugar de la cadera', { [LUMBAR]: 0.6, hip_front: 0.5 },
          'Elevaciones de rodilla en colgado con control.'),
        D('shoulder_flex', 170, 130, 0.4, 'Colgado con lumbar arqueada en el kip', { [LUMBAR]: 0.5, shoulder: 0.5 }, 'Menos balanceo.'),
        D('scap_depression', 80, 35, 0.4, 'Hombro pasivo en el balanceo', { shoulder: 0.8 }, 'Mantén los dorsales activos.'),
      ],
    },
    {
      id: 'muscle_up', name: 'Muscle-up', cat: 'gym',
      pose: 'dip',
      demands: [
        D('shoulder_ext', 52, 25, 0.7, 'Transición: estrés en la parte delantera del hombro', { shoulder: 1, elbow: 0.3 },
          'Transiciones en anillas bajas con pies en el suelo; fondos en paralelas con rango controlado.'),
        D('shoulder_ir', 55, 25, 0.4, 'El hombro rota hacia delante en la transición', { shoulder: 0.6 }, 'Trabajo de rotación interna y fondos lentos.'),
        D('scap_depression', 85, 40, 0.6, 'Hombros elevados al pasar por encima', { shoulder: 0.8, neck: 0.4 },
          'Fondos escapulares y apoyo estable en anillas.'),
        D('shoulder_flex', 170, 130, 0.4, 'Kip con arqueo lumbar', { [LUMBAR]: 0.5, shoulder: 0.4 }, 'Muscle-up en barra baja / con banda.'),
      ],
    },
    {
      id: 'dips', name: 'Dips (fondos)', cat: 'gym',
      pose: 'dip',
      demands: [
        D('shoulder_ext', 50, 25, 0.8, 'Estrés en la parte delantera del hombro abajo', { shoulder: 1 },
          'Baja solo hasta donde no notes tirón delante; fondos con banda o en banco.'),
        D('shoulder_ir', 45, 20, 0.3, 'El hombro se adelanta abajo', { shoulder: 0.6 }, 'Tronco algo inclinado hacia delante.'),
        D('scap_depression', 80, 40, 0.6, 'Hombros hacia las orejas', { shoulder: 0.8, neck: 0.4 }, 'Fondos escapulares primero.'),
      ],
    },
    {
      id: 'push_up_burpee', name: 'Push-up / Burpee', cat: 'gym',
      pose: 'pushup',
      demands: [
        D('wrist_ext', 72, 45, 0.8, 'Sobrecarga de muñeca en el apoyo', { wrist: 1, elbow: 0.3 },
          'Apoyo sobre puños, paralelas o mancuernas.'),
        D('shoulder_ext', 40, 20, 0.4, 'Hombro forzado abajo', { shoulder: 0.7 }, 'Push-up con manos elevadas.'),
        D('hip_flex', 110, 80, 0.4, 'Al saltar los pies hacia delante redondeas la lumbar', { [LUMBAR]: 0.7 },
          'Burpee paso a paso (sin salto de pies).'),
        D('ankle_df', 30, 15, 0.3, 'Recepción del salto con talones arriba', { knee: 0.4, ankle: 0.5 }, 'Pies más anchos al levantarte.'),
        D('hip_ext', 5, -10, 0.2, 'Lumbar hundida en la plancha', { [LUMBAR]: 0.6 }, 'Glúteos y abdomen activos.'),
      ],
    },
    {
      id: 'lunge', name: 'Lunge (zancada)', cat: 'mono',
      pose: 'lunge',
      demands: [
        D('ankle_df', 30, 12, 0.6, 'La rodilla delantera no avanza: el talón se levanta', { knee: 0.6, ankle: 0.5 },
          'Paso algo más largo; zancada inversa en lugar de hacia delante.'),
        D('hip_ext', 10, -8, 0.6, 'Pierna trasera: arqueas la lumbar', { [LUMBAR]: 0.7, hip_front: 0.6 },
          'Aprieta el glúteo de la pierna de atrás; paso más corto.'),
        D('big_toe', 50, 25, 0.5, 'El pie trasero no flexiona los dedos', { foot: 1, knee: 0.2 },
          'Zancada inversa con el pie trasero sobre un cojín.'),
        D('knee_flex', 110, 90, 0.3, 'La rodilla trasera no llega al suelo', { knee: 0.5 }, 'Cojín bajo la rodilla trasera.'),
      ],
    },
    {
      id: 'pistol', name: 'Pistol squat', cat: 'gym',
      squat: { load: 'arms', mass: 0, maxLean: 65, target: -105 },
      demands: [
        D('hamstrings', 75, 45, 0.6, 'La pierna libre cae y la lumbar se redondea', { [LUMBAR]: 0.6, hamstring: 0.5 },
          'Pistol a cajón o agarrado a un poste/anillas.'),
        D('hip_er', 30, 12, 0.3, 'Valgo de rodilla en apoyo unipodal', { knee: 0.7, glute: 0.4 }, 'Rango corto controlado.'),
      ],
    },
    {
      id: 'box_jump', name: 'Box jump', cat: 'mono',
      pose: 'box',
      demands: [
        D('ankle_df', 30, 15, 0.5, 'Aterrizaje rígido: rodilla y Aquiles absorben el impacto', { knee: 0.7, ankle: 0.6 },
          'Step-ups o cajón más bajo; baja siempre andando.'),
        D('hip_flex', 105, 80, 0.4, 'Aterrizaje con la espalda redondeada', { [LUMBAR]: 0.6 }, 'Cajón más bajo.'),
        D('knee_flex', 120, 95, 0.3, 'Recepción con rodillas muy cargadas', { knee: 0.5 }, 'Cajón más bajo.'),
      ],
    },
    {
      id: 'du_running', name: 'Double unders / Carrera', cat: 'mono',
      pose: 'du',
      demands: [
        D('ankle_df', 20, 8, 0.6, 'Rebote rígido: Aquiles y gemelos sobrecargados', { ankle: 1, knee: 0.3 },
          'Single unders, saltos más bajos; carrera en superficie blanda.'),
        D('big_toe', 60, 30, 0.6, 'El despegue no usa el dedo gordo', { foot: 1, knee: 0.2 }, 'Calzado con más flexibilidad delantera; menos volumen.'),
        D('hip_ext', 10, -5, 0.5, 'Zancada corta y arqueo lumbar al correr', { [LUMBAR]: 0.6, hip_front: 0.5, hamstring: 0.3 },
          'Remo o bici como sustituto de la carrera.'),
      ],
    },
    {
      id: 'rowing', name: 'Remo (ergómetro)', cat: 'mono',
      pose: 'row',
      demands: [
        D('ankle_df', 28, 12, 0.6, 'No llegas al catch con las tibias verticales', { [LUMBAR]: 0.7, knee: 0.3 },
          'Afloja un poco las cintas para que el talón pueda levantarse.'),
        D('hip_flex', 115, 85, 0.7, 'Catch con la lumbar redondeada', { [LUMBAR]: 1 }, 'Catch más corto (no llegues tan adelante).'),
        D('hamstrings', 60, 35, 0.4, 'Isquios limitan la inclinación del tronco', { [LUMBAR]: 0.5, hamstring: 0.5 }, 'Inclínate menos.'),
      ],
    },
    {
      id: 'kb_swing', name: 'Kettlebell swing', cat: 'mono',
      pose: 'swing',
      demands: [
        D('hamstrings', 65, 35, 0.7, 'Bisagra con la lumbar redondeada', { [LUMBAR]: 1, hamstring: 0.5 },
          'Swing ruso (a la altura de los ojos) y bisagra con menos recorrido.'),
        D('hip_ext', 5, -10, 0.6, 'Hiperextensión lumbar al bloquear', { [LUMBAR]: 0.9, hip_front: 0.4 },
          'Termina apretando glúteos y abdomen, tronco vertical.'),
        D('shoulder_flex', 170, 130, 0.5, 'Swing americano: arqueas para llegar arriba', { [LUMBAR]: 0.6, shoulder: 0.6 },
          'Haz swing ruso hasta mejorar la flexión de hombro.'),
        D('thoracic_ext', 20, 5, 0.3, 'Espalda alta rígida arriba', { [LUMBAR]: 0.4, neck: 0.3 }, 'Swing ruso.'),
      ],
    },
    {
      id: 'ghd_situp', name: 'GHD / Sit-up', cat: 'mono',
      pose: 'situp',
      demands: [
        D('hip_ext', 10, -5, 0.5, 'Flexores de cadera cortos tiran de la lumbar', { [LUMBAR]: 0.8, hip_front: 0.7 },
          'Abmat sit-up con recorrido controlado; GHD solo hasta la horizontal.'),
        D('thoracic_ext', 15, 0, 0.2, 'La extensión sale solo de la lumbar', { [LUMBAR]: 0.5 }, 'Rango reducido.'),
      ],
    },
  ];

  ME.MOVEMENT = Object.fromEntries(ME.MOVEMENTS.map((m) => [m.id, m]));

  /* Compensaciones que salen del modelo biomecánico */
  ME.KIN_ISSUES = {
    heel: {
      text: 'Talones se levantan / la rodilla busca hacia dentro', regions: { knee: 0.8, ankle: 0.6, foot: 0.3 }, roots: ['ankle_df'],
      scale: 'Calzado de halterofilia o un disco fino bajo los talones; postura ligeramente más abierta.',
    },
    lumbar: {
      text: 'Flexión lumbar en el fondo (butt wink)', regions: { low_back: 1, hip_front: 0.3 }, roots: ['hip_flex', 'hip_ir'],
      scale: 'Sentadilla a cajón a la altura donde mantienes la espalda neutra; bájalo poco a poco.',
    },
    lean: {
      text: 'Inclinación excesiva del tronco', regions: { low_back: 0.8, upper_back: 0.4 }, roots: ['ankle_df'],
      scale: 'Talón elevado, menos carga y tempo lento (3 s de bajada).',
    },
    arms: {
      text: 'La barra se va hacia delante (brazos no verticales)', regions: { shoulder: 0.9, low_back: 0.6, neck: 0.3 }, roots: ['shoulder_flex', 'thoracic_ext'],
      scale: 'Agarre más ancho, PVC o barra vacía; overhead squat a cajón con pausa.',
    },
    depth: {
      text: 'No llegas a la profundidad objetivo', regions: { knee: 0.5 }, roots: ['knee_flex'],
      scale: 'Trabaja el rango que tienes (sentadilla a cajón) y gana flexión de rodilla.',
    },
    hinge: {
      text: 'Espalda redondeada al despegar la barra del suelo', regions: { low_back: 1, hamstring: 0.5 }, roots: ['hamstrings', 'hip_flex'],
      scale: 'Eleva la barra sobre discos o bloques hasta la altura en la que mantienes la espalda neutra.',
    },
    overhead: {
      text: 'Arqueas la zona lumbar para bloquear arriba', regions: { low_back: 1, shoulder: 0.5 }, roots: ['shoulder_flex', 'thoracic_ext'],
      scale: 'Press en semi-arrodillado o landmine press; costillas abajo y glúteos apretados.',
    },
    overhead_inv: {
      text: 'Espalda en "banana": arqueo lumbar en vertical', regions: { low_back: 1, shoulder: 0.6 }, roots: ['shoulder_flex', 'thoracic_ext'],
      scale: 'Pike push-up en cajón; wall walk con abdomen activo.',
    },
  };
})();
