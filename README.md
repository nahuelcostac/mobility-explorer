<img src="assets/icon.svg" width="64" height="64" alt="">

# Explorador de movilidad

Aplicación web para configurar tus rangos de movimiento articulares (tobillo, cadera, columna torácica, hombro, escápula, codo, muñeca…) y ver, sobre un esqueleto anatómico 3D, cómo afectan a los movimientos principales de CrossFit.

- **Esqueleto 3D completo**: las 24 vértebras (con discos, apófisis y facetas; atlas y axis incluidos), sacro, coxis, pelvis, costillas con sus cartílagos, esternón, clavículas, escápulas, cráneo y mandíbula, y los huesos de manos y pies. Se anima con tu movilidad y, superpuesto, un esqueleto holográfico con movilidad de referencia.
- **Columna vértebra a vértebra**: la compensación lumbar, torácica y cervical se reparte por segmentos y se colorea en cada vértebra y disco. Un gráfico en vivo muestra el ángulo extra de C1 a L5.
- **Mi movilidad**: controles por articulación (izquierda/derecha por separado si quieres) y tests caseros para medir cada rango. Al pasar el ratón por una articulación, el 3D dibuja tu arco de movimiento frente al de referencia.
- **Análisis**: puntuación del movimiento, compensaciones, zonas que se cargan (brillan en el esqueleto) y cómo escalar. Pulsa una compensación para aislarla.
- **Movimientos**: puntuación de los 23 movimientos; marca con ★ los que haces a menudo.
- **Dolores**: marca dónde te duele (también haciendo clic en un hueso) y el modelo propone qué limitaciones y qué movimientos pueden estar detrás. El esqueleto muestra la carga acumulada.
- **Prioridades**: ranking de qué movilidad trabajar primero según tus movimientos frecuentes y tus dolores, con ejercicios.
- **Cámara**: lateral, 3/4, frente, espalda y primer plano de la columna. Arrastra para girar y usa la rueda para acercar. Incluye modo rayos X y giro automático.

Es un modelo educativo y simplificado (cinemática principalmente en el plano sagital, valores orientativos); no sustituye la valoración de un profesional.

## Uso

**Pruébala online:** https://nahuelcostac.github.io/mobility-explorer/

O en local, sin compilación ni servidor: abre `index.html` en el navegador (necesita WebGL). Three.js va incluido en `vendor/`, así que funciona sin conexión. Los datos se guardan en el propio navegador y se pueden exportar/importar como JSON.

## Estructura

| Archivo | Contenido |
| --- | --- |
| `js/data.js` | Articulaciones, rangos de referencia, tests, ejercicios, zonas de dolor y perfiles |
| `js/kinematics.js` | Modelo biomecánico 2D (sentadilla con equilibrio del centro de masas, bisagra, overhead) |
| `js/movements.js` | Catálogo de movimientos con sus demandas articulares y compensaciones |
| `js/analysis.js` | Puntuaciones, carga por zonas, análisis de dolores y prioridades |
| `js/anatomy.js` | Geometría procedural de cada hueso y jerarquía del esqueleto (rig) |
| `js/poses.js` | Traduce el modelo cinemático a rotaciones de cada hueso y vértebra; líneas de tiempo de cada movimiento |
| `js/viewer.js` | Escena Three.js: materiales, iluminación, material deportivo, resaltados, arcos de rango y cámara |
| `js/app.js` | Interfaz y estado |
| `vendor/` | Three.js r147 (licencia MIT) con OrbitControls, BufferGeometryUtils y RoomEnvironment |
