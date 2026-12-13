# Comandante: plan de desarrollo

Versión 2.0 · 14 de noviembre de 2026 · Sustituye a la especificación original ("App de fitness por voz") y a los hitos 0 a 2.

Este documento es la fuente de verdad del proyecto. La sesión de desarrollo lo lee entero antes de empezar y lo actualiza cuando una decisión cambie.

---

## 0. Instrucciones para la sesión de desarrollo

1. Lee el documento completo. Trabaja fase a fase, en el orden de la sección 11.
2. Al terminar cada tarea, verifica (tests en Node y, cuando aplique, prueba en el iPhone del usuario) antes de pasar a la siguiente.
3. **Cada respuesta al usuario termina con dos líneas:**
   - `Avance del proyecto: NN %` (calculado con los pesos de la sección 11).
   - `Modelo recomendado: Sonnet` u `Opus`, según la tabla de la sección 11, y si conviene cambiar.
4. Todo el texto de la interfaz va en español, sin rayas largas, en tono directo.
5. Nunca se escriben claves, tokens ni datos personales en el repositorio: es público. Eso incluye las medidas, el peso y los objetivos numéricos del usuario, y el texto de la personalidad del entrenador. Esos datos los da el usuario en la conversación (o desde su cuestionario privado) y viven en `settings.json` en Drive y en las Propiedades del script.
6. Al cerrar una fase, entrega al usuario: qué se ha hecho, cómo probarlo en el iPhone paso a paso, y qué queda pendiente.

---

## 1. Qué es Comandante

Una app web instalable en el iPhone que hace de **entrenador personal con IA**. El día a día:

1. Al llegar al gimnasio, abre la app y ya le espera la sesión de hoy: grupos musculares, ejercicios, series, repeticiones, carga objetivo y RIR objetivo. La sesión se ha decidido según los días que han pasado, lo último que hizo y las carreras recientes.
2. Durante el entreno pulsa un botón y **dicta lo que hace, en cualquier orden y con lenguaje natural**: "press banca con barra y 20 a cada lado, 8 repeticiones, me quedaban dos", "ahora mancuernas de 15, otra serie de 10".
3. La IA transcribe el audio, interpreta cada serie y construye el diario de la sesión. Al terminar, la consolida, el usuario la revisa y la guarda.
4. Con esos datos el entrenador ajusta las cargas y el plan de las siguientes sesiones.
5. Además registra comidas por voz (macros y micronutrientes), peso y medidas (pantallazo de la báscula), y carreras (pantallazo del reloj).
6. Cada semana recibe por correo el balance y el plan, con la voz del Comandante.

El entrenador tiene una **personalidad marcada que eligió el usuario**. Su descripción es privada: vive en las Propiedades del script (`PERSONA_PROMPT`), no en el repositorio (sección 7.4).

---

## 2. El usuario

Los datos personales (edad, altura, peso, medidas y cifras del objetivo) **no están en este documento**. Se introducen en la pantalla de bienvenida de la app y viven en `settings.json` en Drive.

| Dato | Valor |
|---|---|
| Uso | Una sola persona, privado |
| Objetivo | Recomposición (ganar músculo y perder grasa a la vez) en 6 meses, hasta el 14 de mayo de 2027. Cifras en `settings.json` |
| Experiencia | Años entrenando, buena técnica |
| Referencia de fuerza | Press banca 4 × 10 con 60-70 kg totales (barra incluida) |
| Pesas | 3-4 días por semana, gimnasio completo, 1 o 2 grupos musculares por día, cuerpo completo cada semana |
| Carrera | 1-2 salidas por semana, tiradas largas y continuas |
| Esfuerzo | Registra RIR en cada serie |
| Móvil | iPhone |
| Reloj | Huawei Watch Fit 4 (datos vía pantallazo) |
| Báscula | Huawei con composición corporal (datos vía pantallazo) |
| Nutrición | Comidas por voz; macros imprescindibles, también vitaminas y minerales |
| Avisos | Por correo |
| Historial previo | Ninguno |
| Estilo visual | Cartel revolucionario y militar: papel crema, tinta negra, rojo y verde oliva (sección 9.3) |

---

## 3. Decisiones cerradas

| Tema | Decisión | Motivo |
|---|---|---|
| Tipo de app | Web instalable (PWA) en la pantalla de inicio del iPhone | Sin App Store (evita los 99 € anuales de Apple) |
| Alojamiento web | GitHub Pages, `https://<usuario>.github.io/comandante/` | Gratis, HTTPS, sin dominio ni Cloudflare |
| Código | Repositorio **público** `comandante` en GitHub | Pages gratis exige repo público; la seguridad no depende de ocultar el código (sección 5) |
| Servidor | Google Apps Script, proyecto actual renombrado a "Comandante" | Guarda la clave de la IA y escribe en Drive; gratis |
| Datos | JSON en el Google Drive del propietario, carpeta `ComandanteData` | Decisión del usuario |
| Despliegue | GitHub Actions: tests, publicación de Pages y `clasp push` + `clasp deploy` automáticos | Elimina el despliegue manual que falló con el Hito 2 |
| IA | **Gemini API, plan de pago** | Un solo proveedor para audio, imágenes y texto; el usuario ya tiene cuenta |
| Voz | Grabación con `MediaRecorder` en el navegador y transcripción con Gemini en el servidor | El reconocimiento de voz de Safari no es fiable |
| Procesado | Se admite diferido: los audios se guardan en el móvil y se procesan cuando haya conexión | El usuario lo aceptó |
| Plan | Rotación de sesiones, no días fijos de la semana | Entrena de forma ocasional, 3-4 días |
| Progresión | La app decide (sección 8), dentro de límites deterministas | Entrenador personal real |
| Avisos | Correo semanal con balance y plan, y aviso cuando toca entrenar | Decisión del usuario |
| Interfaz | Español, estilo de cartel revolucionario y militar | Decisión del usuario (15 de noviembre de 2026) |
| Nombre | Comandante | Decisión del usuario |

---

## 4. Arquitectura

```
iPhone (Safari, app instalada)
  PWA estática desde GitHub Pages
  · MediaRecorder: graba clips de voz
  · IndexedDB: cola de clips y borradores sin conexión
  · Service Worker: funciona sin red
        │  POST text/plain (sin preflight) + APP_TOKEN
        ▼
Apps Script Web App "Comandante" (cuenta de Google del propietario)
  · Router por action, autenticación, límites
  · Gemini.gs → API de Gemini (audio, imágenes, texto)
  · Store.gs → JSON en Drive (sharding mensual)
  · Coach.gs / Planner.gs → reglas + IA
  · Mail.gs + disparadores de tiempo → correos
        │
   ┌────┴─────┐
   ▼          ▼
Gemini API   Google Drive /ComandanteData

GitHub (repo público)
  · Actions: tests → Pages → clasp push/deploy (entorno "production" con aprobación)
```

Notas:

- El frontend sigue sin dependencias ni empaquetador: módulos ES nativos.
- Todas las llamadas al servidor son `POST` con `Content-Type: text/plain;charset=utf-8` para evitar el preflight `OPTIONS`, que Apps Script no responde.
- El Web App se despliega como "Ejecutar como: yo" y "Acceso: cualquier persona". La protección está en la sección 5.
- El workflow de Pages sustituye `CACHE_NAME` del Service Worker por el SHA del commit, para que el iPhone reciba cada versión.
- La URL del Web App se mantiene estable porque Actions actualiza siempre el mismo despliegue (`clasp deploy -i <DEPLOYMENT_ID>`).

---

## 5. Seguridad (repositorio público)

El código es visible; la seguridad depende de que **ningún secreto toque el repositorio** y de que el servidor no confíe en nada que llegue de fuera.

### 5.1 Secretos

| Secreto | Dónde vive | Nunca en |
|---|---|---|
| `GEMINI_API_KEY` | Propiedades del script de Apps Script | Repo, frontend, logs |
| `APP_TOKEN` (48+ caracteres aleatorios) | Propiedades del script + localStorage del iPhone | Repo, URL, logs |
| Credenciales de clasp (`CLASPRC_JSON`) | Secreto del entorno `production` de GitHub | Repo, logs de Actions |
| `SCRIPT_ID`, `DEPLOYMENT_ID` | Variables del entorno `production` | (No son secretos, pero tampoco van en el código) |

- `.gitignore` con `.env`, `token.txt`, `.clasp.json`, `.clasprc.json`, `deploy-apps-script/`, `*.zip`.
- Activar en GitHub: *secret scanning* y *push protection*.
- Un job de CI busca patrones de claves (`AIza`, `sk-`, `ya29.`, tokens largos) y falla si los encuentra.
- El `APP_TOKEN` y la clave de DeepSeek de las fases anteriores se **revocan**: se crea un token nuevo y se borra `DEEPSEEK_API_KEY`.

### 5.2 Servidor (Apps Script)

- Comparación del token en tiempo constante (ya existe en `Auth.gs`).
- Límite por token: 60 peticiones por minuto (ya existe).
- **Nuevo: bloqueo global por fallos.** Más de 20 tokens incorrectos en una hora bloquean toda autenticación durante 15 minutos y envían un correo de alerta al propietario. Así un ataque con tokens distintos no esquiva el límite por token.
- **Nuevo: límites de tamaño.** Texto ≤ 2.000 caracteres; audio ≤ 2 MB por clip; imagen ≤ 4 MB; cuerpo total de la petición ≤ 6 MB. Se rechaza antes de llamar a Gemini.
- **Nuevo: lista blanca de tipos MIME** para audio e imagen.
- La salida de Gemini **siempre** se valida con esquema antes de guardarse. Nunca se ejecuta nada que venga del modelo.
- El texto del usuario va solo en el mensaje `user` de Gemini, nunca concatenado a las instrucciones del sistema.
- Los errores devueltos al cliente no incluyen trazas ni contenido de Drive.
- Los logs no registran audio, transcripciones completas ni datos de salud; solo códigos y tiempos.

### 5.3 Frontend

- **Content Security Policy** en `index.html`: `default-src 'self'`; `connect-src` solo para `script.google.com` y `script.googleusercontent.com`; `img-src 'self' blob: data:`; `media-src 'self' blob:`; sin `unsafe-inline` en scripts.
- Todo texto que venga del servidor o de la IA se pinta con `textContent` o escapado. Nunca `innerHTML` con datos sin escapar.
- El token se guarda en localStorage del iPhone (aceptable para uso personal, protegido por la CSP frente a XSS). Ajustes incluye "Cerrar sesión en este dispositivo", que lo borra.

### 5.4 GitHub Actions

- Las acciones se fijan por SHA, no por etiqueta.
- `permissions:` mínimos en cada workflow.
- El job de despliegue a Apps Script corre en el entorno `production`, con **aprobación obligatoria del propietario**. Así, aunque alguien abriera un PR malicioso, no podría leer las credenciales de clasp.
- Las pull requests de forks no ejecutan jobs con secretos.
- Rama `main` protegida: solo el propietario hace merge.

---

## 6. Modelo de datos

Carpeta `ComandanteData` en Drive. JSON con sharding mensual donde el volumen crece.

```
ComandanteData/
├─ meta.json                     { schemaVersion: 2, lastRevision, updatedAt }
├─ settings.json                 perfil, objetivo, material, entrenador, avisos
├─ exercises.json                biblioteca (semilla + ejercicios nuevos)
├─ plan/current.json             bloque y rotación vigentes
├─ plan/history/2026-W46.json    planes y revisiones semanales anteriores
├─ sessions/2026-11.json         sesiones de pesas (planificadas y hechas)
├─ runs/2026-11.json             carreras
├─ meals/2026-11.json            comidas
├─ body.json                     peso, composición y medidas (un registro por día)
├─ media/                        clips de audio (30 días) y pantallazos
└─ backups/2026-11-14.json       copia diaria rotativa (7 últimas)
```

### 6.1 settings.json

```json
{
  "schemaVersion": 2,
  "profile": { "sex": null, "birthYear": null, "heightCm": null, "timezone": "Europe/Madrid" },
  "goal": { "type": "recomp", "startDate": "2026-11-14", "targetDate": "2027-05-14",
            "startWeightKg": null, "targetWeightKg": null, "startWaistCm": null },
  "equipment": { "barbellKg": 20, "ezBarKg": 10, "dumbbellStepKg": 2, "plateMinKg": 1.25, "stackStepKg": 5 },
  "training": { "daysPerWeek": [3, 4], "groupsPerSession": [1, 2], "runsPerWeek": [1, 2],
                "sessionMinutes": 75, "useRir": true },
  "strength": { "experience": "advanced", "referenceExerciseId": "press_banca",
                "referenceReps": 10, "referenceTotalKg": null },
  "nutrition": { "proteinGPerKg": 2.0, "kcalStrategy": "maintenance_minus_10" },
  "coach": { "persona": "comandante", "intensity": "alta" },
  "notifications": { "email": "<del propietario, configurable>", "weekly": true,
                     "weeklyAt": "domingo 19:00", "reminder": true, "reminderAt": "07:30",
                     "reminderAfterRestDays": 2 }
}
```

Los valores `null` del perfil y del objetivo se rellenan en la pantalla de bienvenida con los datos que dé el usuario; nunca se escriben en el repositorio. Los objetivos nutricionales y de volumen son valores de partida editables en Ajustes; el entrenador los revisa cada semana.

### 6.2 Serie de pesas (lo más importante)

El dictado describe la carga de formas distintas; se guarda la forma original y la carga total calculada:

```json
{
  "order": 3,
  "type": "working",
  "reps": 8,
  "rir": 2,
  "load": { "implement": "barbell", "barKg": 20, "perSideKg": 20, "totalKg": 60 },
  "restSec": 120,
  "side": null,
  "clipId": "c_20261114_1832_x7k2",
  "notes": ""
}
```

- `implement` ∈ `barbell | ezbar | dumbbell | kettlebell | machine | cable | bodyweight | smith`.
- Barra: `totalKg = barKg + 2 × perSideKg`. "20 a cada lado más la barra" → 60 kg.
- Mancuernas: se guarda `perHandKg` y `count` (1 o 2). `totalKg = perHandKg × count`.
- Máquina y polea: `stackKg` tal cual lo dice la máquina.
- Peso corporal: `addedKg` (lastre) y el peso corporal del día para el volumen.
- `type` ∈ `warmup | working | drop | failure`.
- Volumen de la serie = `reps × totalKg` (peso corporal: `reps × (pesoCorporal × factor + addedKg)`).

### 6.3 Sesión

```json
{
  "id": "s_20261114_1800_a1b2",
  "date": "2026-11-14",
  "status": "planned | in_progress | review | done",
  "cycleKey": "B",
  "groups": ["back", "biceps"],
  "plannedExercises": [
    { "exerciseId": "remo_barra", "sets": 4, "repsMin": 8, "repsMax": 10,
      "targetLoad": { "implement": "barbell", "perSideKg": 20 }, "targetRir": 2, "restSec": 120 }
  ],
  "clips": [
    { "id": "c_...", "ts": "2026-11-14T18:32:10+01:00", "transcript": "...", "events": [], "status": "processed" }
  ],
  "exercises": [ { "exerciseId": "remo_barra", "name": "Remo con barra", "sets": [ /* 6.2 */ ] } ],
  "coachMessage": "...",
  "metrics": { "totalVolumeKg": 0, "workingSets": 0, "durationMin": 0, "setsByGroup": {} }
}
```

### 6.4 Carrera, cuerpo y comida

- **Carrera:** `date, distanceKm, durationSec, avgPaceSecPerKm, avgHr, maxHr, cadence, kcal, elevationM, trainingEffect, source: "screenshot", imageFileId, notes`.
- **Cuerpo:** `date, weightKg, fatPct, muscleKg, waterPct, visceralFat, boneKg, bmrKcal, measurementsCm, source, imageFileId`. Medidas con cinta (13, en cm): `neck, shoulders, chest, waist, hip` y, por lado, `armL/armR` (bíceps relajado, a medio camino entre hombro y codo), `forearmL/forearmR`, `thighL/thighR` (a medio camino entre la ingle y la rótula), `calfL/calfR`. La cintura se mide siempre por la parte más ancha del abdomen (normalmente a la altura del ombligo o algo por debajo), el mismo criterio de la medida de partida. Un registro por día: las medidas se fusionan clave a clave, de modo que medir otra parte más tarde no borra las anteriores.
- **Comida:** como en la spec v1, más `micros` por ítem y en totales: `fiberG, sugarG, saturatedFatG, sodiumMg, potassiumMg, calciumMg, ironMg, magnesiumMg, zincMg, vitAUg, vitCMg, vitDUg, vitEMg, vitKUg, b1Mg, b2Mg, b3Mg, b6Mg, folateUg, b12Ug, omega3G`, y `confidence` por ítem. Los micronutrientes se muestran siempre como aproximados.

### 6.5 Biblioteca de ejercicios

Semilla de unos 90 ejercicios de gimnasio (nombre, alias, implementos posibles, músculos primarios y secundarios, incremento de carga). Grupos: `chest, back, shoulders, biceps, triceps, quads, hamstrings, glutes, calves, core`. Si el dictado nombra un ejercicio desconocido, se añade a la biblioteca tras confirmarlo el usuario.

---

## 7. IA (Gemini)

### 7.1 Modelos

Los identificadores de modelo **no van en el código**: se leen de Propiedades del script.

- `GEMINI_MODEL_FAST`: el modelo Flash vigente. Transcripción, interpretación de clips, comidas, pantallazos.
- `GEMINI_MODEL_SMART`: el modelo Pro vigente. Plan de la sesión, consolidación de la sesión, revisión semanal.
- `GEMINI_MODEL_CLIP` (opcional): modelo para el dictado de series y el resumen hablado del entreno. Si no existe se usa `GEMINI_MODEL_FAST`. Conviene un modelo mejor con audio ruidoso (por ejemplo, el Flash no "lite" o el Pro) si el dictado falla con música de fondo o acento andaluz.

En la Fase 0 se consultan los identificadores actuales en la documentación oficial y se fijan.

### 7.2 Llamadas

Todas desde Apps Script (`UrlFetchApp`) a `generateContent`, con `responseMimeType: application/json` y `responseSchema`. La respuesta se vuelve a validar en `Validators.gs`; si falla, un reintento con el error y, si vuelve a fallar, error `VALIDATION` y la interfaz ofrece corregir a mano.

| Operación | Modelo | Entrada | Salida |
|---|---|---|---|
| `clip.process` | FAST | Audio del clip + plan de la sesión + últimas series registradas | Transcripción + eventos (series, comentarios, dolor). La IA solo extrae lo dicho; `eventsToSets_` calcula las cargas y manda a `pending` lo que no puede resolver sin inventar (ejercicio desconocido, sin repeticiones, carga imposible). Idempotente por `clipId` |
| `session.review` (sustituye a `session.consolidate`) | FAST (solo el mensaje) | Resumen calculado por el código: plan, última vez y avisos | Mensaje de cierre. La sesión ya se estructura en `clip.process`; la revisión es determinista (`buildReview_`) para que ningún número dependa de la IA. Si la IA falla, texto neutro con datos reales |
| `plan.cycle.propose` | SMART | Preferencias de entrenamiento | Ciclo de sesiones A-D (validado por `validateCycle_`) |
| `session.plan` | SMART | Grupos de hoy, referencia de fuerza y lista de ejercicios permitidos. **Solo la primera vez que toca esa sesión del ciclo**; después el plan es determinista (mismos ejercicios, cargas por progresión) | Ejercicios, series, rangos y una estimación de 10RM por ejercicio. El código calcula las cargas (85 % hacia abajo, RIR 3) y aplica `applyPlanRules_` |
| `coach.message` | FAST | Grupos de hoy, avisos y `PERSONA_PROMPT` | Mensaje breve; si falla o se bloquea, texto neutro |
| `meal.process` | FAST | Cualquier combinación de texto, audio y hasta 3 fotos (21 de noviembre de 2026). Si el texto o el audio dan cantidades, mandan sobre la foto; con foto se estima la cantidad por el plato, los cubiertos o la mano, y se leen las etiquetas nutricionales visibles | Ítems con cantidades, macros, micros y confianza |
| `supplement.analyze` | FAST | Nombre o marca del suplemento (por ejemplo "Sideral Forte, 1 cápsula") | Nombre, dosis y unidad de una toma, lo que aporta (macros y micronutrientes), si conoce el producto (`known`) y una nota prudente. No guarda nada: el usuario lo revisa y lo guarda con `supplement.save` |
| `nutrition.suggest` | SMART | Lo que falta, calculado por el código (`nutritionGaps_`: macros que quedan hoy, proteína media y micronutrientes por debajo del 80 % en la media de 7 días), lo que sobra, los 15 alimentos más repetidos en 14 días y las notas de Ajustes > Comida | 3 recetas (momento, minutos, raciones, qué cubre, por qué, macros por ración, ingredientes con sección del súper y pasos). La lista de la compra la suma el código (`shoppingList_`). Se guarda en `nutrition/suggestions.json`; `nutrition.suggestions` la lee sin llamar a la IA |
| `session.debrief` | CLIP | Audio del usuario al terminar ("cómo ha ido") | `transcript`, resumen de 2-3 frases, energía 1-5, sensación, molestias y qué cambiar la próxima vez. Se guarda en `session.debrief`; las molestias pasan a `painFlags` (con `source: 'debrief'`) y aparecen en la revisión y en el correo semanal |
| `run.extract` | FAST | Pantallazo del reloj | Campos de carrera (6.4) |
| `body.extract` | FAST | Pantallazo de la báscula o dictado de medidas | Campos de cuerpo (6.4) |
| `weekly.review` | SMART | Semana completa (pesas, carreras, comidas, cuerpo) | Balance, ajustes del plan, texto del correo |

### 7.3 Interpretación del dictado

Reglas que van en las instrucciones de `clip.process`:

- **Ruido y acento (18 de noviembre de 2026):** se ignoran música, letras de canciones y voces ajenas; se interpreta el habla andaluza (s aspirada, seseo y ceceo, consonantes finales perdidas: "do" = dos, "die" = diez, "kilô" = kilos); el contexto lleva los objetivos del plan para desempatar números parecidos. Si un dato no se entiende con seguridad, la serie se marca `unclear` y va a pendientes ("No lo oí claro") con lo que sí se entendió, en vez de guardar un número falso. El móvil graba con supresión de ruido, cancelación de eco y control de ganancia si los ofrece.
- Entiende jerga de gimnasio en español: "a cada lado", "la barra sola", "mancuernas de 15", "otra igual", "lo mismo", "me quedaban dos", "al fallo", "bajé a 50", "dropset".
- "Otra igual", "lo mismo": repite la última serie del ejercicio en curso.
- RIR: "me quedaban dos" → 2; "al fallo" → 0; sin mención → `null` (nunca inventarlo).
- Si no se nombra ejercicio, es el ejercicio en curso; si no hay ninguno, el siguiente del plan, con aviso.
- Mancuernas: "de 15" son 15 kg por mano.
- Detecta molestias o dolor ("me molesta el hombro") y los marca para el entrenador.
- No inventa números: lo que falta queda `null` y se señala.

### 7.4 Personalidad del Comandante

El usuario eligió una personalidad concreta y marcada para el entrenador. **La descripción de esa personalidad es privada**: el usuario la da en la conversación (o está en su cuestionario privado) y se guarda en la Propiedad del script `PERSONA_PROMPT`. El código solo lee esa propiedad; nunca contiene el texto.

- Se aplica **solo** a los textos (`coachMessage`, correos, comentarios). Los números (cargas, series, RIR, macros) los deciden las reglas y el modelo sin personaje, y nunca se cambian por el estilo.
- En el gimnasio, mensajes breves (1-2 frases). En el correo semanal, formato largo, como un programa semanal del Comandante.
- Ajuste de intensidad en Ajustes: `baja | media | alta` (por defecto `alta`).
- Las instrucciones piden hablar "al estilo de" la personalidad, no afirmar ser una persona real. Si Gemini bloquea o suaviza la respuesta, se muestra un texto neutro y se registra el código.
- Seguridad física por encima del personaje: ante dolor o lesión, el mensaje recomienda parar o ajustar.
- Si `PERSONA_PROMPT` está vacía, el entrenador habla en tono neutro y directo.
- **Sin voz ni chat:** el 18 de noviembre de 2026 se quitaron el botón "Escuchar" (síntesis de voz) y el chat con el Comandante a petición del usuario, para aligerar la app. La personalidad queda solo en los mensajes escritos de Hoy y de la revisión.

---

### 7.5 Ahorro de IA (21 de noviembre de 2026)

Regla: **la IA solo se usa para lo que no se puede resolver con reglas, con los datos propios o con lo ya calculado.** Cada vía de ahorro se cuenta y se enseña en Ajustes > Uso de la IA (llamadas del mes por modelo y llamadas ahorradas por vía; el contador del servidor vive en la Propiedad `AI_USO` y el del móvil en `localStorage`).

| Llamada | Qué se hace ahora | IA |
|---|---|---|
| Cualquier `callJson_` | Caché de respuestas idénticas 6 h (modelo + instrucciones + datos + adjuntos, con hash SHA-256): un reintento, la misma foto o el mismo texto no repiten | Solo la primera vez |
| Mensaje de inicio y de cierre | Modo **ahorro** por defecto (`coach.messages`): un banco de frases con la personalidad (4 por grupo muscular para empezar, 5 por resultado para cerrar: completa, incompleta, molestia) generado con **una** llamada y guardado en `ai/frases.json` del Drive del usuario (nunca en el repo). Mensaje = frase del banco, rotando sin repetir, + los datos reales que pone el código. Se rehace si cambia la personalidad o la intensidad, o a los 45 días. Modo **a medida** opcional en Ajustes | 1 llamada cada 45 días en vez de 2 por sesión |
| Comidas escritas | **Base de alimentos propia** (`foods.list`): se forma sola con lo comido y revisado en 180 días (por 100 g/ml o por unidad, la vez más reciente manda). El móvil entiende "2 huevos y 200 g de arroz" y lo calcula sin IA; si hay algo desconocido o ambiguo (un número sin unidad en algo que se pesa), pregunta a la IA. En la revisión queda el botón "Calcular con la IA" | Solo con alimentos nuevos |
| Comidas repetidas | **Lo de siempre**: las comidas que se repiten (los mismos alimentos 2 o más veces en 60 días) se apuntan con un toque, como la última vez | Ninguna |
| Suplementos | Catálogo local de genéricos (creatina, whey, colágeno, vitamina D en UI o µg, omega 3, magnesio, zinc, vitamina C, B12, cafeína) que lee la dosis del texto. Marcas, multivitamínicos y combinados van a la IA | Solo marcas |
| Planes de sesión, recetas, correo semanal | Ya eran una llamada por ciclo, por petición explícita o por semana | Igual |
| Dictado de series, fotos, pantallazos, resumen hablado | Necesitan entender audio o imagen | Sí |

**Dictado del iPhone (21 de noviembre de 2026, en prueba):** en la sesión, "Grabar" usa por defecto el reconocimiento de voz del sistema (Web Speech API de Safari, `es-ES`), que transcribe gratis; se ve en directo lo que va oyendo y, como iOS corta la escucha en los silencios, se reanuda sola hasta pulsar Parar. Se manda **solo el texto** (`clip.process` con `text`), que entra en la misma cola sin conexión que los audios. En el servidor, `reglasSerie_` (ClipRules.gs) interpreta la serie sin IA: ejercicio de la biblioteca, "15 a cada lado", "mancuernas de 12", "35 de pila", "lastre de 10", "barra sola", "10 repeticiones", "me quedaban 2", "al fallo", "calentamiento", "otra igual", números con letras y "do", "tre", "die" del andaluz, y varias series separadas por punto o "luego". Solo acepta si TODO el texto encaja: un número suelto, unos kilos a secas en barra (¿por lado o total?), una palabra que no es un ejercicio, una molestia, un dropset o un lado van a la IA **con el texto** (modelo rápido, mucho más barato que el audio), con instrucciones para corregir errores típicos del reconocimiento. Cada clip guarda por dónde se entendió (`via`: reglas, ia-texto o ia-audio). Si el iPhone no deja usar el dictado en la app (algunas versiones de iOS lo bloquean en las apps de la pantalla de inicio), se pasa en el momento a grabar audio como antes. Se elige en Ajustes > Dictado de series (preferencia del móvil). Falta medir con uso real si el reconocimiento de iOS acierta con el ruido del gimnasio y el habla andaluza; si no, se vuelve a "Grabación de audio" en Ajustes.

## 8. Motor del entrenador

Híbrido: **reglas deterministas** fijan los límites y la estructura; **Gemini** elige ejercicios, ajusta matices y redacta. Las reglas viven en `Planner.gs` como funciones puras con tests.

### 8.1 Rotación semanal

- Al empezar (y cada 4-6 semanas), Gemini propone un **ciclo** de 4 sesiones (A, B, C, D) con 1-2 grupos cada una que cubra todos los grupos. Ejemplo orientativo: A pecho + tríceps, B espalda + bíceps, C pierna completa, D hombro + core. El usuario puede aceptar o pedir otro.
- La siguiente sesión es la primera del ciclo que no se ha hecho desde la última vuelta completa.
- **Regla de carrera:** si la siguiente es pierna y hubo tirada larga (≥ 60 min o ≥ 10 km) hace menos de 36 h, se adelanta la siguiente sesión sin pierna.
- **Regla de vuelta:** si han pasado más de 7 días sin entrenar, la sesión baja la carga un 10 % y una serie por ejercicio.

### 8.2 Volumen

- Objetivo de partida: 10-16 series efectivas por grupo y semana (primario cuenta 1, secundario 0,5).
- Si un grupo queda por debajo de 8 series en la semana, la revisión semanal lo prioriza.

### 8.3 Progresión de cargas (doble progresión con RIR)

- Cada ejercicio tiene rango de repeticiones (por ejemplo 8-10) y RIR objetivo (por defecto 2).
- Si todas las series de trabajo llegaron al máximo del rango con RIR ≥ objetivo: subir carga. Barra: +2,5 kg (1,25 por lado). Mancuernas: siguiente par disponible (+2 kg). Máquina: siguiente placa.
- Si una o más series quedaron por debajo del mínimo, o RIR menor que objetivo − 1: mantener la carga.
- Si eso ocurre en 2 sesiones seguidas del mismo ejercicio: bajar un 5-10 % o cambiar a una variante.
- **Descarga** cada 5-6 semanas, o antes si se estancan 2 o más ejercicios principales: volumen −40 %, carga −10 % durante una semana.
- Límite duro: Gemini no puede proponer un cambio de carga mayor del ±10 % respecto a la última vez, o de un escalón de carga si este es mayor (así las cargas ligeras pueden progresar; por ejemplo, de mancuernas de 8 a 10 kg). Se exceptúan la descarga, la regla de vuelta y la primera sesión. Si lo supera, se recorta.
- Si el RIR de una serie no se registró (`null`), no bloquea la subida de carga, pero se marca para que la revisión lo señale.
- El escalón de las mancuernas se mide desde la carga actual (de 15 kg se sube a 17 kg).

### 8.4 Primera semana (sin historial)

- Cargas iniciales conservadoras a partir de la referencia (press banca 4 × 10 con 60-70 kg) y de la experiencia, con RIR objetivo 3.
- La app pide al usuario que confirme o corrija las cargas al ver el plan.

### 8.5 Nutrición y cuerpo

- Proteína: 2,0 g por kg de peso corporal al día (editable).
- Calorías: mantenimiento estimado (Mifflin-St Jeor × factor de actividad) menos un 10 %, revisado cada semana según la tendencia de peso y cintura.
- Cada semana se comprueba que el peso medio no baje más de 0,5 kg por semana (riesgo de perder músculo) y que la cintura tienda a bajar. Si no, se ajustan las calorías en ±150 kcal.
- Micronutrientes: referencia de los valores de referencia de nutrientes (VRN) de la UE para un adulto. Avisos solo si la media de 7 días está claramente por debajo.

### 8.6 Revisión semanal (domingo)

Disparador de tiempo en Apps Script: `weekly.review` → actualiza `plan/current.json`, guarda la revisión en `plan/history/`, envía el correo.

---

### 8.7 Cómo se ejecuta la revisión semanal

- `weeklyTrigger` (domingo, 19:00) calcula los hechos de los últimos 7 días (`weeklyFacts_`), aplica las reglas (`calorieAdjustment_`: ±150 kcal según tendencia de peso y cintura, acumulado y acotado a ±450; grupos con menos de 8 series reciben una serie más; ejercicios principales estancados cuentan para adelantar la descarga) y guarda `plan/history/AAAA-Www.json`.
- La IA solo redacta el comentario de apertura del correo (modelo SMART, con el rápido y un texto neutro de respaldo). Los números y los ajustes salen del código y no dependen del estilo.
- `reminderTrigger` (a diario, hacia las 7:00) avisa solo si llevas `reminderAfterRestDays` días sin entrenar y hoy no has empezado una sesión.
- `installTriggers` crea ambos disparadores; se ejecuta una vez desde el editor. En Ajustes hay "Vista previa" y "Enviar ahora" para probar sin esperar al domingo.

## 9. Interfaz

### 9.1 Pantallas

| Pantalla | Contenido |
|---|---|
| **Hoy** | Sesión de hoy (grupos, ejercicios, cargas, RIR), mensaje del Comandante, botón grande "Empezar sesión". Si es día de descanso: próxima sesión y resumen de la semana |
| **Sesión** | Botón de grabar enorme (pulsar para empezar, pulsar para parar). Lista viva de series reconocidas, editable con un toque. Ejercicio en curso destacado. Temporizador de descanso que arranca al registrar una serie. Indicador de clips pendientes. "Terminar sesión" |
| **Revisión** | Sesión consolidada por la IA, editable, con comparación frente al plan y frente a la última vez. "Guardar" |
| **Diario** | Historial de sesiones por fecha; detalle con series, volumen y mensaje |
| **Cuerpo** | Peso con media de 7 días, grasa, músculo, cintura y medidas; botón "Subir pantallazo de la báscula" y "Medir por voz" (con revisión antes de guardar y aviso si una medida cambia más del 10 %), "Anotar a mano"; progreso hacia el objetivo |
| **Guía** | Cómo medirse con cinta de sastre: figura con la cinta colocada, dónde y cómo para cada parte, consejos y frase de ejemplo para dictar. Cuelga de Cuerpo |
| **Comida** | Comidas del día por voz; totales de macros frente al objetivo; micronutrientes aproximados; semana |
| **Carreras** | Lista de carreras; "Subir pantallazo del reloj" |
| **Progreso** | Cargas por ejercicio, 1RM estimado, volumen por grupo y semana, tendencia de peso y cintura |
| **Ajustes** | Conexión (URL y token), objetivo, material, intensidad del Comandante, correo y avisos, exportar datos, cerrar sesión en el dispositivo |

Navegación inferior con 5 entradas (Hoy, Diario, Cuerpo, Comida, Más). Carreras, Progreso y Ajustes van en "Más".

### 9.2 Grabación

- `getUserMedia` + `MediaRecorder` (en iPhone produce `audio/mp4`). Mono y clips cortos.
- La cola procesa los clips en orden, con reintentos y espera creciente; un error permanente (validación, tamaño) se marca y se conserva. Un clip solo se borra del móvil cuando el servidor confirma que lo procesó. El corte automático es a los 75 s.
- Cada clip se guarda primero en IndexedDB con su marca de tiempo y después se sube. Sin conexión, se encolan y se procesan en orden al volver la red.
- Feedback táctil y visual claro al empezar y parar. Nunca se pierde un clip: si la subida falla, sigue en la cola.

### 9.2 Fluidez y rendimiento

Regla general: **nada que dependa de la IA puede bloquear una pantalla**, y el usuario siempre debe saber si la app está trabajando y poder moverse mientras tanto.

- **Causa real de la lentitud (medida leyendo el código, no adivinada):** Apps Script tarda unos 0,2 s por operación de Drive, y cada lectura de un archivo hacía de 3 a 5 (buscar la carpeta raíz por nombre en todo Drive, la subcarpeta, el archivo y leerlo). Abrir Hoy leía unos 12 archivos y, cada día nuevo, esperaba además a una llamada a Gemini para el mensaje de arenga. El audio, la voz y el chat **no** influyen: solo se ejecutan al pulsarlos.
- **Servidor:** caché de identificadores de carpetas y archivos y del contenido de los JSON pequeños en `CacheService` (invalidada en cada escritura de la propia app; `clearDataCache()` e `invalidatePath_()` si se edita un archivo a mano en Drive). `hoy.load` devuelve el estado y la sesión en **una** llamada. Los mensajes con la personalidad (inicio de sesión y cierre) se generan **después**, con `session.message` y `session.reviewMessage`; la pantalla se pinta con un texto neutro al instante.
- **Cliente:** indicador global de actividad (barra superior; a los 3 s avisa de que se puede seguir navegando); las pantallas de lectura se abren al instante con lo último visto y se actualizan en silencio (`stale-while-revalidate`, sin repintar si nada cambió ni pisar lo que el usuario esté tecleando); las pantallas se cargan solo al abrirlas; la app "despierta" al servidor al arrancar; Ajustes > Velocidad mide cuánto tarda cada paso (total y dentro del servidor).
- **Caché comprimida:** lo que no cabe en una entrada de `CacheService` (100 KB; un mes de sesiones lo supera en unas dos semanas) se guarda comprimido con gzip, en base64 y en trozos (hasta unos 1 MB comprimido). Si falta un trozo o llega corrupto, se lee de Drive y se recompone.
- **Diario y Progreso ligeros:** `sessions.summary` devuelve por sesión solo fecha, grupos, métricas, nº de molestias y por ejercicio el nº de series y el mejor 1RM estimado (unos cientos de bytes en vez de 10-15 KB; sin clips ni series). Las dos pantallas comparten la misma petición y caché local. El detalle de una sesión se pide con `session.get` al abrirla y queda guardado en el dispositivo.
- **Sesión en el gimnasio:** "Empezar sesión" entra al instante (el servidor la marca como empezada en segundo plano). Cada ejercicio enseña su objetivo ("Serie 3 de 4 · objetivo 8-10 rep · RIR 2 · 15 kg por lado"). Cada serie guarda su hora (`at`, la del clip o la del móvil si es razonable): el descanso cuenta también tras las series a mano, avisa con "Listo" al cumplir el objetivo y deja de contar pasados 15 min. Mientras hay clips en cola se ve "Procesando…" arriba, junto al botón de grabar. La sesión en curso se guarda en el móvil y se abre desde esa copia aunque no haya red.
- **Sin conexión en el gimnasio:** las series a mano, "Otra serie igual", las correcciones y los descartes se guardan en el móvil si no hay red, se ven al momento (marcados "Sin enviar todavía", con el total aproximado) y se envían solos y en orden al volver la conexión. Cada edición lleva un `opId` y el servidor la aplica una sola vez (`appliedOps`, últimas 200), así un reintento no duplica series. Si el servidor rechaza una, se quita y se explica. No se puede terminar la sesión con cambios sin enviar. La lista de ejercicios se descarga al abrir la app para que el formulario funcione sin red.
- **Vitaminas y minerales (Comida):** bloque visible (no plegado) con vista "Media 7 días" u "Hoy"; contadores de "a reforzar", "a vigilar" y "bien"; por nutriente, una barra hasta el 150 % con marca en la referencia, el porcentaje, el valor y, si va bajo, alimentos que lo aportan. Un nutriente "a llegar" va bajo por debajo del 80 %; uno "a no pasar" va alto por encima del 110 %. Lleva a "Recetas para cubrirlo". Primera versión: se mejorará con las capturas de otras apps que mande el usuario.
- **Recetas y lista de la compra (Comida):** 3 recetas para lo que falta; lista sumada y agrupada por sección del súper, con casillas (guardadas en el móvil) y "Compartir o copiar" solo lo que falta. Ajustes > Comida guarda lo que no se come o sienta mal (`nutrition.foodNotes`, 300 caracteres).
- **Resumen hablado del entreno:** en la revisión y en el detalle del Diario, "Grabar resumen" (hasta 75 s). Si el envío falla, la grabación se conserva para reintentar.
- **Fluidez al tacto (18 de noviembre de 2026):** los botones se hunden al pulsarlos (también en el iPhone, que necesita un oyente de toques para `:active`), sin retraso de doble toque (`touch-action: manipulation`) ni resaltado gris; transiciones cortas de color y presión; entrada suave de cada pantalla solo al cambiar de sección (nunca en los repintados); cada pestaña recuerda dónde se quedó el desplazamiento y al tocar la pestaña activa se sube arriba; esqueletos de carga en lugar de "Cargando…" para que nada salte; los desplegables se abren con animación; todo respeta "reducir movimiento" de iOS.
- **Comida en cualquier día (21 de noviembre de 2026):** la pantalla abre con la semana (lunes a domingo) y un punto en los días con comidas; tocar un día lo abre. Si ayer o los dos días anteriores no tienen nada, un aviso lleva directo a ese día. "Añadir comida" permite elegir el día (con atajos Hoy, Ayer y Anteayer) y mezclar foto, voz y texto en una sola comida. El día elegido se recuerda mientras usas Comida y vuelve a hoy pasados 10 minutos.
- **Plato compartido:** al subir una foto se indica cuánto te has comido tú: todo, compartido entre 2 y 20 personas o una parte (25, 33, 50, 75 % o el que escribas). La IA estima el plato **entero** de la foto (`shared: true` → `repartoAparte`) y la app aplica tu parte con una cuenta exacta (`repartir`), así se puede cambiar en la revisión sin volver a calcular. La comida guardada lleva `portion: { share, text }`.
- **Suplementos:** se añaden una vez en Comida > Suplementos (la IA estima lo que aporta cada toma a partir del nombre o la marca; si no conoce el producto, avisa para compararlo con la etiqueta) y se guardan en `settings.nutrition.supplements` (como mucho 20). Cada día se marcan con un toque; la toma se guarda como una comida de tipo `supplement` con id fijo por día y suplemento (`p_AAAAMMDD_<id>`), así suma a las vitaminas y minerales sin duplicarse y se puede desmarcar. Un día con solo suplementos no cuenta para la media de 7 días. Las recetas tienen en cuenta los suplementos que ya tomas.
- **Revisión al instante:** se enseña la última revisión vista de esa sesión y el servidor la confirma en segundo plano; el mensaje de cierre con la personalidad (`session.reviewMessage`) llega después, sin bloquear. La copia se borra al guardar, descartar o seguir grabando.
- **Series a mano:** durante la sesión y en la revisión se puede añadir una serie pulsando el ejercicio, completar un pendiente con lo que la IA entendió, o añadir un ejercicio de la biblioteca. El formulario conserva lo escrito aunque la pantalla se repinte.
- **Cargas dictadas:** el mismo número se acepta dicho como "por lado", "por mano", "total" o "de la pila" según el implemento; "barra con 15 kilos" con una barra de 20 se entiende como barra de 15 y se avisa en la revisión.

### 9.3 Dirección visual (moderna, con la marca del Comandante)

Rehecha el 18 de noviembre de 2026: la dirección de "cartel" (bordes negros de 2 px, sombras duras, todo en mayúsculas condensadas, botones rectangulares sobre papel crema) resultaba de los años 80 y 90. Se sustituye por el lenguaje de las apps de fitness actuales (Apple Fitness, Huawei Salud, Strava, Gentler Streak), conservando la identidad: rojo revolucionario, verde oliva, negro y la estrella.

- **Claro y oscuro:** sigue el modo del iPhone (`color-scheme: light dark`, tokens en `:root` y en `prefers-color-scheme: dark`). Fondo neutro cálido, tarjetas blancas (o grafito) elevadas con sombra suave.
- **Forma:** tarjetas con esquinas de 22 px, campos y botones en píldora o con esquinas de 14 px, sin bordes gruesos. Tarjetas heroicas oscuras con un resplandor rojo para lo importante: la sesión de hoy con el botón de empezar y los músculos, "¡Misión cumplida!" al terminar, y los anillos de Comida.
- **Tipografía:** la del sistema (SF), títulos grandes en minúscula y sin etiquetas repetidas, números muy grandes para las cifras, texto en minúscula en botones y pestañas. Nada de mayúsculas forzadas.
- **Navegación:** barra inferior de cristal esmerilado flotante con iconos y la pestaña activa en píldora tintada. "Más" es una lista de ajustes con subtítulos, como la de iOS.
- **Controles:** control segmentado en píldora, casillas redondeadas, botón de grabar circular con latido mientras graba, escalas de micronutrientes por tramos con marcador.
- **Accesibilidad:** contraste AA medido en todas las pantallas en claro y en oscuro (el relleno de los botones es `--boton`, un rojo más profundo, para que el texto blanco cumpla), objetivos táctiles de al menos 44 px, y se respeta "reducir movimiento".
- **Lo tomado de otras apps (18 de noviembre de 2026):** barra inferior flotante con iconos y la pestaña activa como brazalete rojo (Apple Fitness, Huawei Salud); cabecera de victoria al terminar ("¡Misión cumplida!", cifras grandes de duración, series y volumen y figura de frente y espalda con los músculos trabajados en rojo, también en Hoy) (Fitness Park); anillos de calorías y proteína con cifras grandes "1.450/2.400 KCAL" (Apple); escala por tramos con un triángulo que marca dónde estás en cada micronutriente (Huawei); en Progreso, "Tu progreso de un vistazo" con el cambio frente a las 4 semanas anteriores y medallas de oro, plata y bronce con las mejores marcas por ejercicio (Strava), y la matriz de semanas con un punto por día cuyo tamaño es el volumen y el cambio frente a la semana anterior (Gentler Streak; la semana en curso no se compara). El rojo sobre negro usa `--rojo-noche` para tener contraste suficiente.

---

## 10. Qué se aprovecha del código actual

| Pieza | Qué pasa |
|---|---|
| `apps-script/Store.gs` (sharding, upsert, locks, copias) | Se reutiliza; se añaden `runs/`, `plan/` y `media/`; la carpeta raíz pasa a `ComandanteData` |
| `apps-script/Auth.gs` | Se reutiliza y se amplía con el bloqueo global (5.2) |
| `apps-script/Validators.gs` | Se reutiliza; se adapta a la nueva serie (6.2) y se añaden validadores nuevos |
| `apps-script/Code.gs` | Se reutiliza el router; cambian las acciones |
| `apps-script/Tests.gs` + harness de Node | Se reutilizan; el harness pasa a `tests/` del repo y corre en CI |
| `DeepSeek.gs`, `Prompts.gs`, `Nlp.gs` | Se sustituyen por `Gemini.gs` y las nuevas instrucciones |
| `js/voice.js` (Web Speech) | Se sustituye por `js/recorder.js` (MediaRecorder + IndexedDB) |
| Esqueleto de la PWA, `api.js`, `state.js`, `sw.js`, iconos | Se reutilizan; se rehace el estilo |
| `js/lib/records.js`, `dates.js` | Se adaptan al nuevo modelo |
| Vistas de los hitos 0 a 2 | Se sustituyen por las de la sección 9 |

---

## 11. Fases

Cada fase termina con una entrega probada en el iPhone. Los pesos suman el 100 % del proyecto.

| Fase | Peso | Acumulado | Modelo |
|---|---|---|---|
| Planificación (este documento) | 10 % | 10 % | Opus |
| 0. Base: repo, despliegue automático, seguridad, prueba de audio y pantallazo | 10 % | 20 % | Sonnet |
| 1. Plan del día, sesión por voz y diario | 30 % | 50 % | Sonnet (Opus para revisar el motor de la sección 8 si se atasca) |
| 2. Cuerpo: peso, medidas, pantallazo de báscula | 10 % | 60 % | Sonnet |
| 3. Comidas por voz con macros y micronutrientes | 15 % | 75 % | Sonnet |
| 4. Carreras con pantallazo e integración en el plan | 8 % | 83 % | Sonnet |
| 5. Revisión semanal, correos, progreso y pulido | 17 % | 100 % | Opus para diseñar la revisión semanal; Sonnet para construir |

Dentro de una fase, el avance se reparte por sus tareas a partes iguales.

### Fase 0. Base (10 %). Cerrada el 15 de noviembre de 2026

1. Crear la estructura del repo, mover el código reutilizable y borrar lo sustituido.
2. Workflow `ci.yml`: tests de Node (frontend y funciones puras de Apps Script) y búsqueda de secretos.
3. Workflow `deploy.yml`: publicar Pages y, en el entorno `production` con aprobación, `clasp push` + `clasp deploy -i $DEPLOYMENT_ID`.
4. Seguridad: CSP, bloqueo global, límites de tamaño, nuevo `APP_TOKEN`, borrar la clave de DeepSeek.
5. `Gemini.gs` con modelos en Propiedades del script; acciones `ping.ai` (comprueba clave y modelo), `ai.models` (lista los modelos de la clave, para elegir los identificadores) y `ai.probe` (clip o pantallazo de prueba; si `audio/mp4` da error 400, reintenta como `audio/aac`). Pantalla de prueba en Más > Prueba de voz y pantallazo.
6. **Prueba de riesgo:** en el iPhone, con la app instalada, grabar un clip, subirlo y recibir la transcripción e interpretación. Medir tiempos. Probar también un pantallazo real del reloj y otro de la báscula.
7. Renombrar el proyecto de Apps Script y la carpeta de datos.

Criterio de aceptación: un push a `main` despliega frontend y servidor sin intervención salvo la aprobación; desde el iPhone instalado, un clip dictado vuelve transcrito e interpretado; ningún secreto aparece en el repo.

### Fase 1. Entrenar (30 %). En curso: tareas 1, 2, 3, 4, 5, 6, 7 y 9 hechas (cada tarea pesa 3,3 puntos)

1. Biblioteca de ejercicios (6.5) y modelo de serie (6.2) con tests.
2. `Planner.gs`: rotación, reglas de carrera y vuelta, volumen y progresión (8.1-8.4), con tests de funciones puras.
3. `session.plan` y pantalla **Hoy**; primer ciclo propuesto y aceptado por el usuario.
4. `js/recorder.js` con cola en IndexedDB; pantalla **Sesión** con lista viva y temporizador de descanso.
5. `clip.process` con las reglas de 7.3.
6. `session.consolidate`, pantalla **Revisión** y guardado.
7. Pantalla **Diario**.
8. Personalidad del Comandante (7.4) en los mensajes: redactar `PERSONA_PROMPT` con el usuario y leerla desde Propiedades.
9. Pantalla de bienvenida que pide perfil y objetivo y los guarda en `settings.json`.

Criterio de aceptación: el usuario hace una sesión real en el gimnasio dictando en desorden; la revisión refleja bien ejercicios, cargas (incluidas "20 a cada lado" y mancuernas), repeticiones y RIR; la siguiente sesión propuesta aplica la progresión.

### Fase 2. Cuerpo (10 %)

`body.extract` (pantallazo y dictado), pantalla **Cuerpo** con gráficas y progreso al objetivo. **Hecho (15 de noviembre):** dictado de medidas por voz, entrada a mano, guía visual y resumen de la última medida. **Falta:** pantallazo de la báscula, gráficas y progreso al objetivo.

Criterio: un pantallazo real de la báscula Huawei rellena bien todos los campos; la cintura se dicta y queda registrada.

### Fase 3. Comida (15 %). Código completo el 15 de noviembre; falta la prueba en el iPhone

`meal.process`, pantalla **Comida**, objetivos de 8.5, micronutrientes marcados como aproximados. Detalles: las calorías de cada alimento se comprueban contra sus macros (4-4-9) y se corrigen si difieren más de un 25 %; al cambiar la cantidad en la revisión, todos los nutrientes se reescalan; la media de 7 días avisa de micronutrientes por debajo del 60 % de la referencia (o de sodio, azúcares y grasa saturada por encima del 130 % del máximo) cuando hay al menos 3 días con datos. Objetivos: Mifflin-St Jeor × 1,55 menos un 10 %, proteína 2 g/kg y grasa 0,9 g/kg; el resto, hidratos.

Criterio: una comida dictada genera ítems coherentes con macros y micronutrientes y suma bien los totales del día.

### Fase 4. Carreras (8 %). Código completo el 15 de noviembre; falta la prueba con un pantallazo real del reloj

`run.extract`, pantalla **Carreras**, regla de carrera del planificador conectada a datos reales. El modelo solo transcribe los textos del reloj ("00:14:51", "7'35\""); el código convierte y comprueba que ritmo, distancia y duración sean coherentes. La hora de inicio de la carrera alimenta la regla de las 36 horas.

Criterio: un pantallazo real del Huawei Watch Fit 4 rellena los campos; una tirada larga reciente adelanta la sesión sin pierna.

### Fase 5. Semana y pulido (17 %). Código completo el 15 de noviembre (revisión semanal, correos, disparadores, Progreso, exportar e importar); falta la prueba real y la personalidad del Comandante

`weekly.review`, disparadores de tiempo, correos (semanal y aviso), pantalla **Progreso**, exportar e importar, accesibilidad, estados vacíos y textos.

Criterio: el domingo llega el correo con balance y plan; el plan de la semana siguiente refleja los ajustes.

### Resultados de la prueba de riesgo (Fase 0, 14-15 de noviembre de 2026)

| Comprobación | Resultado |
|---|---|
| Formato de grabación en iPhone | `audio/mp4; codecs=mp4a.40.2`. Gemini lo acepta tal cual como `audio/mp4`, sin reintento como `audio/aac` |
| Clip de 26 s | 0,6 MB. Gemini: 1,6 s. Total desde el iPhone: 5,1 s. Transcripción correcta |
| Pantallazo (PNG de 246 KB, reducido a JPEG de 158 KB) | Gemini: 1,1 s. Total: 3,4 s. Extrae todos los campos de la carrera |
| Permiso de micrófono | La app instalada **vuelve a pedirlo en cada apertura**. Mitigación de diseño: pedir el micrófono una sola vez al pulsar "Empezar sesión" y reutilizar el mismo flujo de audio para todos los clips de la sesión. Alternativa: abrir desde Safari con el micrófono en "Permitir" para el sitio |
| Modelos | `gemini-2.5-flash` no sirve: está deprecado y da 404 en cuentas nuevas. `gemini-3.8-flash` se colgó 360 s en una prueba. Fijado `GEMINI_MODEL_FAST` = `gemini-3.5-flash-lite` y `GEMINI_MODEL_SMART` = `gemini-pro-latest`. Se reevalúa con clips reales en la Fase 1 |
| Aritmética | En la prueba, el modelo sumó mal la carga de la barra. Confirma la regla: la IA solo extrae lo dicho; los kilos totales los calcula el código (6.2) |
| Pendiente | Pantallazo real de la báscula Huawei (criterio de la Fase 2) |

---

## 12. Riesgos y comprobaciones

| Riesgo | Cómo se comprueba o mitiga |
|---|---|
| Permiso de micrófono en la app instalada en iPhone (puede volver a pedirlo en cada arranque) | Prueba de la Fase 0; si molesta, se documenta y se ofrece abrir desde Safari |
| Formato `audio/mp4` de Safari aceptado por Gemini | Prueba de la Fase 0; plan B: declarar `audio/aac` o convertir en el cliente |
| Tamaño máximo de la petición a Apps Script | Prueba de la Fase 0 con clips de 30 s y pantallazos reales |
| Ruido del gimnasio | Clips cortos; edición con un toque; el plan del día como contexto |
| Gemini suaviza o bloquea la personalidad | Texto neutro de respaldo (7.4) |
| Estimación de micronutrientes poco precisa | Mostrar como aproximado; confianza por ítem |
| Formatos de los pantallazos de Huawei | El usuario aporta ejemplos reales en la Fase 0 |
| Caducidad de las credenciales de clasp en Actions | Instrucciones para renovarlas; el workflow avisa si fallan |
| Coste de Gemini | Flash para lo frecuente, Pro solo para planificar y revisar; registro de uso en `meta.json` |
| Latencia de Apps Script y Drive (0,2 s por operación, arranque en frío) | Caché del servidor, una sola llamada por pantalla, IA fuera del camino crítico y diagnóstico en Ajustes > Velocidad (sección 9.2) |
| Límite de 6 minutos de Apps Script | Operaciones cortas; la revisión semanal trocea si hace falta |

---

## 13. Lo que tiene que hacer el usuario (una vez)

1. Crear en GitHub un repositorio **público y vacío** llamado `comandante`.
2. En la cuenta de Google de la asesoría, activar la API de Apps Script en `https://script.google.com/home/usersettings` (era la causa del error `Insufficient Permission`).
3. En el Mac, `npx @google/clasp@2.4.2 login` (la misma versión que usa el workflow) con esa cuenta y copiar el contenido de `~/.clasprc.json` a un secreto `CLASPRC_JSON` del entorno `production` del repo. La sesión de desarrollo guiará el paso.
4. En el repo: activar Pages con origen "GitHub Actions", crear el entorno `production` con aprobación obligatoria, activar secret scanning y push protection.
5. En las Propiedades del script: `GEMINI_API_KEY`, un `APP_TOKEN` nuevo, `GEMINI_MODEL_FAST`, `GEMINI_MODEL_SMART` y `PERSONA_PROMPT` (la sesión de desarrollo redacta su texto con el usuario en la Fase 1). Borrar `DEEPSEEK_API_KEY`.
6. Añadir saldo a la cuenta de Gemini.
7. Aportar pantallazos reales: una carrera del Huawei Watch Fit 4 y una medición de la báscula Huawei.

---

## 14. Arranque de la sesión de desarrollo

Mensaje sugerido para abrir la conversación nueva con Sonnet, con el repo `comandante` conectado:

> Vamos a construir Comandante siguiendo `PLAN.md` del repositorio. Léelo entero. Mis datos personales y la personalidad del entrenador están en mi cuestionario privado: [enlace que te paso aparte]. No los escribas nunca en el repo. Empieza por la Fase 0 y guíame en los pasos de la sección 13 que me tocan. Termina cada respuesta con el porcentaje de avance del proyecto y el modelo recomendado.

---

## 15. Estado y pruebas pendientes en el iPhone (15 de noviembre de 2026)

Todo el código de las fases 0 a 5 está escrito y probado en Node y en Chromium con servidores simulados. Lo que **no** se ha podido probar es lo que depende de Gemini, de Drive y del correo con datos reales. Orden sugerido de pruebas, de menor a mayor riesgo:

1. **Despliegue:** fusionar la rama, aprobar `production` y comprobar en Más > Ajustes que la "Versión de la app" cambia. Ejecutar `setup` e `installTriggers` desde el editor de Apps Script y aceptar los permisos nuevos.
2. **Cuerpo:** guía de medidas; medir por voz (lados y decimales); pantallazo de la báscula (los 10 campos); gráficas tras 2 o más registros.
3. **Entrenar:** sesión corta con dictado en desorden; revisar los pendientes y "Lo que oí"; guardar; Diario; Progreso.
4. **Comida:** dictar una comida con cantidades; comprobar el reescalado y los totales frente a objetivos.
5. **Carreras:** pantallazo real del reloj; comprobar que una tirada larga reciente adelanta la sesión sin pierna.
6. **Semana:** Ajustes > Correo semanal > Vista previa y Enviar ahora; revisar el correo; al día siguiente, el recordatorio.
7. **Personalidad:** pegar `PERSONA_PROMPT` en las Propiedades del script y comprobar el tono en Hoy y en la revisión.

8. **Auditoría de fluidez (16 de noviembre):** empezar sesión sin esperar; registrar una serie con el móvil en modo avión y comprobar que se envía sola al volver la red; ver "Listo" en el descanso; abrir Diario y Progreso (deben ir mucho más rápido) y abrir una sesión del Diario.

9. **Novedades del 18 de noviembre:** dictar series con música de fondo (deben salir bien o como "No lo oí claro", nunca con números inventados); grabar el resumen hablado al terminar; en Comida, ver el bloque de vitaminas y minerales, pedir recetas y compartir la lista de la compra.

Decisiones abiertas que tendrá que confirmar el usuario: bíceps relajado (no contraído), punto de la cintura por la parte más ancha, modelos `GEMINI_MODEL_FAST` y `GEMINI_MODEL_SMART` tras probar con audio real, y qué hacer con las sesiones de prueba.

## 16. Ideas para una versión profesional (no desarrolladas)

Anotadas el 21 de noviembre de 2026 a petición del usuario, para más adelante. **No hay código de esto.**

- **Base de datos propia de alimentos y suplementos** con su composición en micronutrientes (en lugar de las estimaciones de la IA), con fuente y fecha de cada dato, y lectura de códigos de barras.
- **Recomendaciones ligadas a un comercio electrónico:** convertir las carencias detectadas (por ejemplo, hierro bajo de forma sostenida) en sugerencias de productos. Antes habría que resolver: que la recomendación la valide un profesional sanitario cuando sea un suplemento, avisos de interacciones y de dosis máximas, transparencia sobre que es publicidad o afiliación, protección de datos de salud (categoría especial en el RGPD: consentimiento explícito y finalidad separada) y que la app no haga diagnósticos.
- **Multiusuario:** hoy la app es de una sola persona (datos en su Drive y un token). Una versión profesional necesitaría cuentas, servidor propio y base de datos, no Apps Script.


## 17. Mejoras pendientes anotadas por el usuario (sin desarrollar)

Se irán añadiendo aquí. Se desarrollan juntas cuando el usuario lo pida. **El 23 de noviembre de 2026 el usuario pidió desarrollarlas todas (1 a 8).** Estado de cada una abajo.

1. **Descanso real calculado entre series (23 de noviembre de 2026). DESARROLLADO.**
   - Hecho en `apps-script/Rest.gs` (`applyRestSecs_`): se recalcula entero en cada cambio de la sesión (dentro de `mutateSession_`), con `restSec = (hora de registro − repeticiones × segundos por repetición) − hora de registro de la serie anterior`, ordenando todas las series de la sesión por hora. Da `null` (sin descanso) en la primera serie, en una serie sin hora, con un hueco de más de 15 minutos o con resultado negativo (por ejemplo, dos series dictadas en el mismo clip comparten hora). Segundos por repetición: `settings.training.secPerRep`, por defecto 4 (rango 1 a 15). Se ve en cada serie, como media por ejercicio (sesión y revisión) y en el Diario (`metrics.avgRestSec`).
   - El usuario registra cada serie justo al terminarla, así que la hora de registro (`at`) marca el final de una serie.
   - El descanso real de una serie es el tiempo entre el final de la anterior y el **inicio** de la siguiente. El inicio no se registra, así que hay que estimarlo:
     - **Opción A:** hora de registro de la serie actual menos una duración estimada de la serie (repeticiones × segundos por repetición, por ejemplo 3 a 4 s, configurable).
     - **Opción B:** guardar como descanso el tiempo completo entre registros y mostrarlo como "tiempo entre series".
     - **Decidido por el usuario (23 de noviembre de 2026): opción A.**
   - Guardarlo en `restSec` de cada serie (el campo ya existe y hoy va vacío).
   - Enseñarlo en la sesión, en la revisión y en el Diario (por ejemplo, "Descanso medio 1:52").
   - Una serie registrada mucho después (por ejemplo, más de 15 minutos) o el primer ejercicio no cuentan como descanso.
2. **Contador de descanso dentro del recuadro del ejercicio en curso (23 de noviembre de 2026). DESARROLLADO.**
   - Hecho: un solo reloj (`#descanso`) dentro del recuadro del ejercicio activo; arriba solo mientras no hay ninguna serie. El ejercicio "en curso" es ahora el de la serie registrada más recientemente (`ejercicioActivo`), no el último de la lista.
   - El reloj "Descanso 0:40 de 1:30 min" o "Listo" se muestra **dentro de la tarjeta del ejercicio en curso**, junto a sus series, para no tener que subir a mirarlo.
   - Arriba se puede quitar o dejar solo como resumen.
3. **Cursor al final en los campos del formulario a mano (23 de noviembre de 2026). DESARROLLADO.**
   - Hecho en toda la app (`cursorAlFinal` en `js/lib/barra.js`): al enfocar un campo de texto el cursor va al final (se aplica a los 0 y a los 60 ms, porque iOS coloca el cursor después del foco). Un toque posterior dentro del campo es libre. Solo en la primera vez que se enfoca. **No probado en un iPhone real.**
   - Al tocar un campo de texto o de número del formulario de series a mano (y, por coherencia, de los demás formularios), el cursor se coloca al **final** del contenido.
   - Así, al borrar se borra de atrás hacia delante. Hoy a veces se queda en medio o al principio.
   - **Decidido por el usuario (23 de noviembre de 2026): solo cursor al final**, sin seleccionar el número entero.
4. **Vitamina D: contar el sol y no solo la comida (23 de noviembre de 2026). DESARROLLADO.**
   - Hecho en `apps-script/Extras.gs` y en la pantalla Comida > "Sol y agua" (`js/views/habitos.js`). El perfil se guarda en `settings.nutrition.sun` = `{ minutes, skin, midday, spf, lat }` (minutos de sol directo en un día normal, piel al descubierto, si es hacia el mediodía, protector y zona de España: norte 43°, centro 40°, sur 37°, Canarias 28°). Sin geolocalización ni servicios externos. La estimación (`sunVitDUg_`) usa el índice UV de mediodía con cielo despejado según la latitud y la fecha (cae por debajo de UVI 3 → casi nulo de noviembre a febrero), 0,6 µg por minuto en condiciones de referencia, tope de 20 µg al día; el protector la reduce un 80 % y fuera del mediodía a la mitad. **El sol tras un cristal no cuenta** y la pantalla lo explica. En noviembre en España el resultado es ≈ 0 y la app lo dice ("tu valor bajo puede ser real"), con el aviso fijo del análisis de sangre. Sin perfil, la vitamina D solo cuenta comida y suplementos y se invita a contar el sol. Es una estimación muy gruesa; los coeficientes (0,6 µg/min, curva UVI) están pendientes de contrastar con el dietista.
   - Hoy la vitamina D sale solo de los alimentos y de los suplementos registrados. Así parece baja aunque no lo sea, porque la mayor parte de la vitamina D se fabrica en la piel con la radiación UVB del sol.
   - **Preguntar la exposición solar:**
     - minutos al aire libre al día (o en la semana), con cara, brazos o piernas al descubierto;
     - si fue en las horas centrales;
     - si llevaba protector solar.
     - Mejor con respuestas rápidas tipo "nada / poco / bastante", y al pasear o en la terraza a la hora de comer.
   - **El sol a través de un cristal (coche, oficina) no cuenta:** el vidrio bloquea casi toda la UVB. Explicarlo en la pregunta, porque es un error muy común.
   - **La estación y la latitud importan mucho:** en España, de noviembre a febrero el sol produce poca vitamina D incluso a mediodía. Estimar con la fecha, la ubicación aproximada (o la ciudad indicada) y el índice UV del día, si se puede consultar sin enviar datos personales.
   - **Resultado:** la tarjeta de vitamina D muestra "comida + suplementos + sol estimado", con el sol marcado como estimación gruesa. Si el sol es una parte importante, no se marca como "A reforzar" solo por la dieta.
   - **Aviso fijo en la vitamina D:** la única forma de saber el nivel real es un análisis de sangre (25-hidroxivitamina D). Antes de tomar un suplemento de vitamina D de forma continuada, consúltalo con tu médico, sobre todo a dosis altas.
   - Aplica también al Proyecto N: la vitamina D no debería ir en el motor automático de complementos sin tener en cuenta el sol. Anotado en su plan.
5. **Tras registrar una serie, la pantalla va al ejercicio en curso (23 de noviembre de 2026). DESARROLLADO.**
   - Hecho: se conserva el desplazamiento en cada repintado (Sesión y Revisión) y, si han subido las series, se va con suavidad al ejercicio activo, salvo que el usuario esté escribiendo en un campo o tocando la pantalla (menos de 1 segundo). Respeta "reducir movimiento".
   - **Causa del salto sin confirmar:** en Chromium (con y sin anclaje de scroll) la versión anterior NO saltaba al principio, así que no se ha podido reproducir el fallo del iPhone. Lo hecho es defensivo y hace el comportamiento determinista: la vista se queda donde estaba y va al ejercicio activo. Si en el iPhone sigue volviendo arriba, anotar exactamente qué se hizo (dictado, "Otra serie igual" o a mano) para buscar la causa real.
   - Al guardar una serie (por voz, "Otra serie igual" o a mano), la sesión se repinta y hoy vuelve al principio, al ejercicio 1.
   - Debe **desplazarse al recuadro del ejercicio activo** (el que tiene la serie recién añadida), con un desplazamiento suave y sin saltos.
   - Mientras el usuario esté desplazándose o escribiendo en un formulario, no se le mueve la pantalla.
   - Va junto con la mejora 2 (contador de descanso dentro del recuadro): al registrar, la vista queda en el ejercicio con su contador a la vista.
6. **Botón flotante para terminar y guardar la sesión (23 de noviembre de 2026). DESARROLLADO.**
   - Hecho: barra de acción flotante (`js/lib/barra.js`, fuera de `#view`), encima de las pestañas. Sesión: "Terminar sesión" con el número de series. Revisión: "Sin guardar" + "Guardar sesión" y un menú "⋯" con "Seguir grabando" y "Descartar sesión". Revisión de una comida: "Guardar comida". Se esconde solo con el teclado realmente abierto (área visible un 20 % menor), para no quedarse escondida. Avisos: "Sesión guardada ✓"; al salir de la revisión sin guardar, un aviso; y en Hoy, un recordatorio arriba de la sesión sin guardar.
   - Hoy "Terminar sesión" (en la Sesión) y "Guardar sesión" (en la Revisión) están al final de la página. Es tedioso bajar, y es fácil creer que ya se guardó sin haberlo hecho.
   - **Barra de acción flotante,** fija justo encima de la barra de pestañas, visible en cualquier punto del desplazamiento:
     - en la Sesión: "Terminar sesión";
     - en la Revisión: "Guardar sesión", más "Seguir grabando" y "Descartar" en un menú secundario para no pulsarlos sin querer.
   - **Estado siempre visible** en la propia barra: "Sin guardar" o "Guardada ✓". Al salir de la app o de la pantalla con una sesión en revisión sin guardar, aviso claro.
   - En Hoy, si queda una sesión en revisión sin guardar, un recordatorio arriba con acceso directo ("Tienes una sesión sin guardar · Revisar y guardar").
   - Cuidar que la barra no tape contenido (margen inferior), que tenga objetivos táctiles de 44 px y contraste AA.
   - Valorar el mismo patrón en otras pantallas largas (por ejemplo, "Guardar comida" en la revisión de una comida).
7. **Niacina (vitamina B3) desde la proteína (23 de noviembre de 2026). DESARROLLADO.**
   - Hecho (`niacinFromProtein_`): 12 mg de triptófano por gramo de proteína ÷ 60 = niacina fabricada. **Los prompts de comidas y suplementos ahora piden `b3Mg` solo como niacina ya formada**, para no contar dos veces si una tabla ya da equivalentes de niacina. La tarjeta muestra "alimentos X mg + fabricada con la proteína (estimada) Y mg". El 12 es una media de dieta mixta, pendiente de contrastar.
   - El cuerpo fabrica niacina a partir del triptófano de la proteína: 60 mg de triptófano dan 1 mg de niacina (equivalentes de niacina).
   - Hoy solo se cuenta la niacina de los alimentos, lo que la infravalora, sobre todo con una ingesta alta de proteína.
   - Sumar la niacina estimada desde el triptófano. Usar el triptófano del alimento si la tabla lo trae; si no, una aproximación a partir de la proteína (del orden de 10 a 13 mg de triptófano por gramo de proteína, a fijar con una fuente).
   - Mostrar en la tarjeta: "niacina de los alimentos + fabricada a partir de la proteína (estimada)".
8. **Calcio y magnesio del agua (23 de noviembre de 2026). DESARROLLADO.**
   - Hecho: perfil en `settings.nutrition.water` = `{ calciumMgL, magnesiumMgL, litersPerDay }`, con aproximaciones (mineral débil, blanda, media, dura) o los mg/l de la etiqueta o del análisis del ayuntamiento; no se consulta ningún dato municipal. El aporte se suma al calcio y al magnesio y se muestra como "agua". El sodio lleva el aviso de que no incluye la sal añadida al cocinar.
   - **Un solo punto de combinación:** `nutritionState` suma los aportes extra al total del día y a la media de 7 días antes de valorar los avisos (`weekNutrition_(..., extraFn)`), devuelve el desglose aparte (`extras`) y el correo semanal usa la misma función; `sumMeals_` y los totales guardados de cada comida no se tocan. Test de extremo a extremo en `tests/nutrition-state.test.cjs`. Las cachés antiguas del móvil sin `extras` se toleran.
   - El agua del grifo o embotellada puede aportar mucho calcio y bastante magnesio, según la zona y la marca.
   - Preguntar una vez qué agua se bebe: grifo, con el municipio, o embotellada, con la marca. Tomar los miligramos por litro de la etiqueta o de los datos públicos del agua del municipio, o pedírselos al usuario. Preguntar también cuánta se bebe al día (o registrarla).
   - Sumar el aporte diario al calcio y al magnesio, marcado como "del agua".
   - Al hilo: avisar de que el **sodio** sale más bajo de lo real si no se apunta la sal añadida al cocinar.
9. **Cambiar el ejercicio desde su propio recuadro (24 de noviembre de 2026). DESARROLLADO (25 de noviembre de 2026).**
   - Hecho: botón "⇄ Cambiar" en cada ejercicio de la sesión (hecho, en curso o pendiente del plan). Abre una hoja inferior al estilo iOS con tarjetas que entran escalonadas, agrupadas y **ordenadas de más a menos material y espacio**, como pidió el usuario: máquina o polea, banco o rack, barra corta, poco espacio, sin material. Cada tarjeta lleva una barra de nivel de material, los implementos, los músculos y por qué es equivalente. Se calculan en el móvil sin IA (`js/lib/alternativas.js`; la biblioteca ya trae músculos y tipo, caché `ejercicios2`). Si ya hay series, pregunta si se quedan con el original o eran del nuevo (corregir el registro).
   - Servidor: operación de edición `swap` (`swapExercise_` en `ClipProcess.gs`, igual que `aplicarOpLocal` en el móvil, también sin conexión). Hereda series, repeticiones, RIR y descanso; la carga del plan solo si el implemento coincide. Lo hecho se queda salvo `moveSets`. Queda en `session.swaps` y el plan muestra "en lugar de…".
   - Pendiente: recordar la alternativa favorita y proponerla en el plan.
   - Motivo: la máquina de cruce de poleas está casi siempre ocupada. Hace falta sustituir un ejercicio en el momento por otro equivalente que necesite menos material o menos espacio.
   - **Botón "Cambiar ejercicio"** dentro del recuadro de cada ejercicio (en curso, con series hechas o pendiente del plan), usable antes, durante o después de sus series.
   - **Tarjetas de alternativas** (3 a 5, deslizables), calculadas en el móvil sin IA con la biblioteca de ejercicios (`apps-script/Exercises.gs`, ya trae implementos, grupo principal y secundario, y tipo compuesto o aislamiento):
     - mismo grupo muscular principal y, a ser posible, mismo tipo (aislamiento por aislamiento);
     - excluye el implemento ocupado (si se cambia un ejercicio de polea, no ofrece otra polea salvo que no haya nada más);
     - ordena por menos material y espacio: peso corporal y mancuernas antes que barra y máquinas;
     - da prioridad a los ejercicios que el usuario ya ha hecho, con su última carga como sugerencia.
     - Cada tarjeta muestra nombre, material ("Mancuernas y banco"), músculos que trabaja, una frase de por qué es equivalente y la carga sugerida.
     - Ejemplo para el cruce en poleas: aperturas con mancuernas, flexiones, pec deck, press inclinado con mancuernas.
   - **Al elegir:**
     - antes de empezar: el ejercicio del plan se sustituye y hereda sus series y repeticiones objetivo;
     - a mitad: las series ya hechas se quedan con el ejercicio original y las que faltan pasan al nuevo;
     - después: opción "Las series ya hechas también eran de este ejercicio", para corregir un registro.
   - Queda anotado en la sesión que hubo un cambio (para el Diario y para que el plan de la próxima semana no cuente el ejercicio original como "no hecho").
   - Recordar los cambios frecuentes: si el cruce en poleas se cambia a menudo, sugerir la alternativa favorita en primer lugar, y valorar proponerla en el plan.
10. **Descanso mínimo de 1 minuto con el descanso habitual (24 de noviembre de 2026). DESARROLLADO.**
   - Petición: si el descanso calculado es materialmente imposible (menos de 1 minuto), ponerlo a la fuerza con el descanso medio del histórico.
   - Hecho en `apps-script/Rest.gs`: si el cálculo da menos de 60 s o negativo (series metidas a mano de golpe, dos series del mismo clip), la serie recibe el descanso medio real de ese ejercicio (mínimo 2 series en este mes y el anterior), si no el medio general (mínimo 3), si no el `restSec` del plan. Se marca `restImputed: true`, se muestra con "≈" y no cuenta para el histórico. La primera serie y los huecos de más de 15 minutos siguen sin descanso.
   - Consecuencia aceptada: un descanso real de menos de 1 minuto (por ejemplo, una serie apuntada tarde) también se sustituye.

11. **Comida más dinámica y con la hora rellenada (24 de noviembre de 2026). DESARROLLADO.**
   - Petición: la comida se registra con la hora a la que se apunta (editable, nunca en blanco), y el módulo, que era estático, gana dinamismo: botón flotante, resumen plegable y desplegable.
   - **Hora:** `horaComida` (`js/lib/format.js`) da la hora con que se guarda. Manda la cambiada a mano en "Cuándo"; si no, la que dijo el usuario ("a las 14:00", la trae la IA); si no, la del reloj al abrir Añadir. Se aplica también a "Lo de siempre" y a lo calculado sin IA. La hora es la local del móvil, no la UTC.
   - **iPhone:** el campo de fecha se salía de la tarjeta (ancho mínimo propio de iOS) y los chips Hoy/Ayer salían en azul del sistema. Arreglado en CSS. **No probado en un iPhone real.**
   - **Inicio de Comida:**
     - Barra flotante con lo que falta del día ("Faltan 1.450 kcal · Proteína 43/160 g"), "Foto" (abre la cámara en el mismo toque) y "+ Añadir".
     - Resumen del día plegable (`js/lib/plegable.js`): plegado, cuatro cifras con barrita (kcal, proteína, hidratos, grasa) que se queda pegado arriba al desplazarse; desplegado, los anillos.
     - Comidas en filas ordenadas por hora (hora · tipo · alimentos · kcal) que se despliegan con el detalle y "Borrar".
     - Vitaminas y minerales plegado, con el número a reforzar, a vigilar y bien, y cuáles reforzar.
     - Suplementos sin añadir: una fila compacta.
     - Lo desplegado se recuerda (resumen y micros en el móvil; comidas mientras la app está abierta) y la vista no salta al repintar.
   - **Añadir:** "‹ Comida" arriba, "Cuándo" plegado ("Hoy · 20:45"), Foto y Voz como dos botones grandes, el texto debajo y "Calcular" en la página (la barra flotante se esconde con el teclado). "Lo de siempre" al final.
   - Animaciones cortas (despliegue, barras que se llenan, entrada de filas) y respeta "Reducir movimiento".

12. **Ondas de audio al grabar (25 de noviembre de 2026). DESARROLLADO.**
   - `js/lib/ondas.js` dibuja barras en un `<canvas>` en espejo desde el centro: los graves, donde está la voz, en medio. La grabadora (`js/recorder.js`) expone `niveles()` con un `AnalyserNode` sobre el mismo micrófono. El `AudioContext` se crea dentro del toque del usuario, como exige iOS, y si falla se graba igual, sin ondas.
   - Se ven en la Sesión (bajo el botón Grabar), en Comida > Voz y en el resumen hablado. Con el dictado del iPhone no se puede leer el micrófono: las barras se mueven solas para indicar que se escucha.
   - Con "Reducir movimiento", pocas actualizaciones. **No probado en un iPhone real.**
13. **Dos entrenamientos el mismo día, a petición (25 de noviembre de 2026). DESARROLLADO.**
   - Con la sesión de hoy guardada, Hoy muestra "Hacer otra sesión hoy" (pide confirmación). `plan.extra` genera la siguiente de la rotación con la nota `second_today` ("Segunda sesión de hoy… si ya vas cansado, baja la carga").
   - Nunca hay dos sesiones abiertas: si la de hoy no está guardada, se devuelve esa. La comprobación va dentro del lock: dos toques seguidos crean una sola. Entre varias del día, Hoy muestra la abierta o, si todas están hechas, la última empezada.

14. **Cámara dentro de la app (25 de noviembre de 2026). DESARROLLADO.**
   - "Foto" (en la barra flotante y en Añadir) abre la cámara en vivo dentro de una hoja de la app (`js/lib/camara.js`, `getUserMedia` con la cámara trasera), con disparador, destello y hasta 3 fotos; "Listo" vuelve. Si no hay permiso o el navegador no deja, se ofrece "Galería". La cámara se apaga al cerrar. **No probado en un iPhone real.**
15. **Dinamismo al estilo de Apple en toda la app (25 de noviembre de 2026). DESARROLLADO.**
   - Hojas inferiores con efecto muelle, fondo difuminado y cierre arrastrando hacia abajo (`js/lib/hoja.js`), para cambiar ejercicio, la cámara y el menú "⋯" de la revisión (ahora hoja de acciones, con confirmación de descarte en otra hoja). Se suman a los plegables de Comida, la entrada de cada pantalla, el detalle del Diario que se despliega y la respuesta de las pestañas al tocar. Todo respeta "Reducir movimiento".
   - El formulario de serie a mano sigue en la página: dentro de una hoja chocaría con el teclado del iPhone. Valorarlo aparte.

16. **Cuerpo con el mismo estilo que el resto y medir más rápido (28 de noviembre de 2026). DESARROLLADO.**
   - Petición: el módulo de medidas estaba anticuado y tardaba mucho en procesar lo dictado.
   - **Rápido:** con el dictado del iPhone, el texto se entiende en el propio móvil (`js/lib/medidas-dictado.js`: partes, lados, cifras o números en palabras como «noventa y nueve coma cinco», peso). Cada medida aparece como una ficha mientras se habla y, al parar, se pasa a revisar al instante, sin llamar a la IA. Solo si queda algo sin entender se manda **el texto** (no el audio) a `body.extract`, con el modelo rápido. Con "grabación de audio" en Ajustes se sigue mandando el audio como antes. Los rangos válidos coinciden con el servidor (test).
   - **Inicio:**
     - resumen plegable con peso (media de 7 días), cintura y avance hacia el objetivo; desplegado, el progreso y las gráficas;
     - medidas con cinta en una tarjeta plegable con los cambios;
     - báscula plegable;
     - barra flotante con el último peso, "Báscula" y "+ Medir".
   - **Medir:** "‹ Cuerpo", fecha plegada, un botón grande "Dictar medidas" con ondas, fichas en vivo, "Anotar a mano" y la guía.
   - **Báscula:** pantallazo de su app o foto a la pantalla con la cámara de la app (`abrirCamara` ahora admite título, pista y sin guía redonda).
   - **Revisión:** tronco en dos columnas; brazos y piernas con derecho e izquierdo lado a lado; lo entendido resaltado; la última medida como texto gris; cambios de más del 10 % marcados; "Guardar" en la barra flotante con cuántos datos se entendieron.
17. **Recomendaciones en los correos a partir de todos los módulos (28 de noviembre de 2026). PROPUESTO, sin desarrollar.**
   - **Hoy:**
     - El balance del domingo (19:00) resume entrenamiento, carreras, cuerpo y comida. Avisa de los micronutrientes bajos ("Poco hierro") y del plan de la semana: ajuste de calorías, grupos con prioridad y ejercicios estancados.
     - El aviso diario de las 7:00 solo dice qué sesión toca tras N días sin entrenar.
     - **Ninguno recomienda alimentos ni ejercicios concretos.**
   - **Propuesta:** una sección "Recomendaciones" con reglas locales (sin gastar IA), cruzando todos los módulos:
     - **Comida:**
       - por cada micronutriente bajo de la semana, 2 o 3 alimentos que lo aportan, con la receta propuesta si la hay;
       - si la proteína media queda corta, alimentos y cantidades para llegar;
       - días sin apuntar.
     - **Ejercicio:**
       - grupos por debajo del volumen mínimo, con un ejercicio sugerido;
       - ejercicios estancados, con una variante de las alternativas;
       - si un ejercicio se ha cambiado varias veces, proponer dejar el sustituto en el plan;
       - molestias repetidas.
     - **Cuerpo:**
       - si hace más de dos semanas que no te mides, recordarlo;
       - peso y cintura frente al objetivo y el ritmo.
     - **Aviso diario:** una línea con el foco del día (por ejemplo, "hoy prioriza proteína en la cena").
     - Todo con el aviso de que no sustituye a un profesional.

18. **"¿Lo de siempre?" según el día y la hora (30 de noviembre de 2026). DESARROLLADO.**
   - Petición: si una comida se repite a ciertas horas o días (por ejemplo, tostada con jamón y aceite y café con leche los jueves y viernes por la mañana), proponerla al ir a apuntar, para elegirla con un toque o meter otra, sin gastar IA.
   - **Servidor:** `frequentMeals_` (`Foods.gs`) guarda de cada comida repetida (mismos alimentos, últimos 60 días, al menos 2 veces) las horas (`minutos`) y cuántas veces cayó en cada día de la semana (`dias`). Hasta 12 comidas.
   - **Móvil:** `sugerirComidas` (`js/lib/sugerencias-comida.js`) puntúa cada una por las veces, el día de la semana y la cercanía a su hora habitual. Las comidas antiguas sin hora usan la hora típica de su tipo. No propone un tipo ya apuntado ese día, salvo el snack.
   - **Pantalla:** si alguna encaja de verdad, arriba de "Añadir comida" sale una tarjeta "¿Lo de siempre? · Desayuno", con los alimentos, el motivo ("Los jueves y viernes, sobre las 09:09 · 8 veces"), las kcal, "Apuntar" y "Es otra cosa". "Apuntar" va a revisar sin IA, con su tipo y la hora de ahora. El resto de "Lo de siempre" se ordena por lo que mejor encaja y muestra su motivo. Se recalcula al cambiar el día o la hora.

19. **Cambiar o quitar un alimento de una comida ya guardada (4 de diciembre de 2026). DESARROLLADO.**
   - Petición: entrar en un alimento de una comida registrada y cambiar la cantidad o quitar solo ese, sin borrar la comida entera.
   - Cada alimento de la comida desplegada es tocable y abre una hoja con:
     - la cantidad con "−" y "+", con un paso según la unidad;
     - atajos "Mitad", "¾" y "Doble";
     - las kcal y los macros recalculados al momento;
     - "Guardar cantidad" y "Quitar este alimento".
   - `editarAlimento` (`js/lib/nutrition.js`, pura) reescala los nutrientes con `scaleItem` o quita el alimento. Devuelve la comida sin totales: el servidor los recalcula al guardarla con el mismo id (`commit`, que hace upsert). Si era el único alimento, se borra la comida.

### Fallo del 24 de noviembre de 2026: sesión duplicada y progreso "perdido"
- **Qué pasó:** al abrir Hoy, dos cargas a la vez (`hoy.load`) generaron dos sesiones del mismo día en el mismo minuto. Se empezó una y se registraron las series. Al volver a Hoy, el servidor devolvió la otra, vacía: `planToday` cogía la primera del archivo y una planificada sin hora de inicio se ordena antes que la empezada. Al pulsar "Empezar sesión", la app pasó a la vacía. Las series no se borraron: siguieron en la primera sesión, que después se descartó desde la revisión. Descartar solo la marca (`status: 'discarded'`); los datos siguen en Drive.
- **Arreglo:**
  - `pickTodaySession_` elige por estado (en curso, revisión, planificada, hecha) y, a igualdad, la que tiene series o clips.
  - `commitTodaySession_` vuelve a comprobar dentro del lock antes de escribir (`upsertShard_` acepta un `guard`), así que nunca hay dos sesiones activas del mismo día.
  - En el móvil, "Empezar" no cambia a otra sesión si este móvil tiene una de hoy con series sin guardar (`otraSesionConTrabajo`).
  - Pruebas en `tests/sesion-hoy.test.cjs` y `test_pure_sesion_de_hoy`.
- **Recuperación (Diario > "Revisar y recuperar"):** `sessions.recoverable` lista las sesiones descartadas con series de los últimos 14 días, con la guardada ese día y una propuesta (`suggestRecovery_`: por ejercicio, las series de la guardada que sobran respecto a la descartada, las últimas). `session.recover` (bajo un solo lock) devuelve la descartada a "hecha" con todas sus series más las marcadas (`recovered: true`), recalcula descansos y métricas, y pasa la guardada a descartada (`replacedBy`). No se borra nada. El aviso se puede ocultar (solo en ese móvil). Para el 24 de noviembre el usuario confirmó: 5 series de press inclinado (la 5.ª solo estaba en la metida a mano), y después del fallo solo 1 serie de press francés y las 4 de extensión en polea; es justo la propuesta automática.
- **Riesgo latente anotado (sin arreglar):** `readJson_`, al no encontrar algo en la caché, lee Drive y rellena la caché fuera del lock. Un lector lento podría volver a poner contenido antiguo justo después de una escritura, y la siguiente escritura con lock lo guardaría. No es la causa de este fallo. Revisar.

## 18. Migración a Hostinger con dominio propio (decidido el 5 de diciembre de 2026)

**Decisión del usuario:** "hacerlo bien, de la forma más profesional", **priorizando usabilidad y velocidad** antes que la carga de trabajo, y que Claude configure Hostinger por su API. Se migra el servidor de Apps Script + Drive a **su plan Business de Hostinger** (ya pagado), con la app en **elcomandante.eu**. Primero se planteó Supabase; se descartó al ver que el plan ya incluye aplicaciones Node.js, MySQL en el mismo servidor y despliegue automático desde GitHub: un solo proveedor, un solo dominio, sin cuentas ni costes nuevos y sin la pausa por inactividad del plan gratuito de Supabase.

**Motivo:** cada petición a Apps Script tarda de 2 a 10 s (arranque en frío y lecturas de Drive). Un servidor Node.js con la base de datos en la misma máquina responde en milisegundos.

### 18.1 Estado en Hostinger (configurado por la API el 5 de diciembre de 2026)
- Dominio `elcomandante.eu` en la cuenta, activo hasta el 5 de diciembre de 2027. Su DNS ya apunta a la CDN de Hostinger.
- Web `elcomandante.eu` de tipo *headless* (vacía) en el plan `hostinger_business_v3`, usuario de alojamiento `u931461025`.
- **Base de datos MySQL creada:** `u931461025_comandante` (usuario `u931461025_comandante`, `localhost:3306`). La contraseña la generó Hostinger y está **solo** en las variables de entorno de la app (`DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `DATABASE_URL`). No está en el repositorio ni la ha visto nadie.
- La API de Hostinger se usa con un token guardado como secreto de red del entorno de Claude (host `developers.hostinger.com`).

### 18.1 bis Avance (5 de diciembre de 2026)
- **Fase 1 hecha** (PR #31): servidor Node en `server/`. La lógica de los `.gs` corre sin cambios; las llamadas a Gemini se resuelven por reproducción y los datos van en MySQL con control de versiones. 256 pruebas en verde.
- **Fase 2 hecha:** desplegado en `elcomandante.eu` desde `main` con el Git de Hostinger (Node 22, `express`, entrada `server/index.cjs`, script `build`):
  - `/api/health` responde `{"ok":true,"db":"ok"}`: MySQL conectada y tablas `docs` y `kv` creadas;
  - la web carga en unos 0,3 s;
  - `/api` responde 503 hasta que exista la entrada con código.
- **Lecciones:**
  - Hostinger exige que el archivo de entrada llame a `listen()` sin condiciones (PR #32).
  - Tras la fusión de la PR #32 el despliegue automático no se lanzó solo: se lanzó con `hosting_deploy`. Si vuelve a pasar, desplegar así.
  - Tras desplegar, la app tarda unos segundos en reiniciarse: un 404 justo después no es un fallo.
- **Fase 3 hecha** (PR #34): entrada con Face ID (passkeys, WebAuthn) en lugar de correo.
  - El servidor escribe en sus registros un código de activación de un solo uso (48 h); con él se crea la primera llave y después se entra solo con Face ID.
  - Sesión en cookie HttpOnly de 180 días; `/api` responde 401 sin sesión, así nadie gasta la cuota de Gemini.
  - En Ajustes se guardan la clave de Gemini, los modelos y la persona en la base de datos; la clave nunca se devuelve.
  - La CI instala dependencias (`npm ci`) antes de las pruebas. El despliegue automático tampoco se lanzó esta vez: se lanzó con `hosting_deploy`.
- **Plan B sin Face ID** (PR #36): entrar con el código de activación (un solo uso; tras usarse, el siguiente arranque escribe otro en el registro) y traspaso de claves desde la app antigua: Ajustes de elcomandante.eu da un código de 30 minutos y la app antigua manda desde Apps Script la clave, los modelos y la persona (`servidor.pasarAjustes`, `apps-script/Traspaso.gs`).
- **Incidente:** el 5 de diciembre la app Node se paró por inactividad (`lsnode: no request in 300 seconds`) y no volvió a arrancar: `/api` daba 404 hasta redesplegar. Se añadió un cron de Hostinger que llama a `/api/health` cada 4 minutos.
- **Fase 4 hecha** (PR #38, 6 de diciembre): la app antigua copia todos sus .json de Drive (sin `backups/` ni `media/`) a `/api/acceso/datos` con el código de traspaso; las listas con id se unen. El dueño confirma que todos sus datos están y son correctos.
- **Seguridad** (PR #39): tope de 400 llamadas reales a Gemini al día (`COMANDANTE_LIMITE_IA`) y anulación de los códigos vigentes tras 20 fallos desde cualquier IP.
- **Caché** (PR #40): el iPhone se quedó con una versión "dev" (archivos crudos servidos mientras la app Node estaba caída). El service worker precarga con `cache: 'reload'` y el servidor manda `no-cache`.
- **Cómo desplegar ahora:** fusionar en `main` → `hosting_nodejs_start-build` (git, `main`) → comprobar `/api/health` → `hosting_git_delete-auto-deployment-settings` (el build vuelve a activar el despliegue automático, que rompe la app) → `hosting_cache_clear`. Cron de Hostinger cada 4 minutos a `/api/health`.
- **Fase 5 hecha** (PR #42, 6 de diciembre): el correo semanal y el aviso de entreno salen del servidor por SMTP de Hostinger (`server/correo.cjs`, revisión cada 10 minutos). El buzón y su clave se guardan en Ajustes; nunca en el repo. El dueño confirma que llega bien.
- **Cómo me siento** (PR #43, 6 de diciembre): energía (1 a 5), hinchazón (0 a 3), dolores por zona (1 a 3), sueño y notas, un registro por día en `bienestar/AAAA-MM.json` (`apps-script/Bienestar.gs`).
  - Se anota a toques desde una tarjeta en Hoy; solo el pantallazo del sueño usa la IA (modelo rápido, nunca inventa, se revisa antes de guardar y la imagen no se guarda).
  - Alimenta al Comandante: frase del día si dormiste poco, vas sin energía o anotas un dolor fuerte (no cambia cargas); mensaje de inicio de sesión; recetas (hinchazón, energía y sueño, con una pista local de alimentos que se repiten antes de los días con hinchazón, presentada como observación y no como diagnóstico); sección "Cómo te has sentido" en el correo semanal.
  - Entra en exportar e importar. Son datos de salud: nunca se escriben en el registro del servidor.
- **Pantalla encendida al grabar** (12 de diciembre): `js/lib/pantalla.js` pide el bloqueo de pantalla (Wake Lock) mientras se graba audio, se dicta o hay una sesión en marcha, y lo vuelve a pedir al volver a la app. Antes solo lo hacía la sesión, y no lo recuperaba tras salir y volver. En el iPhone necesita iOS 18.4 o posterior con la app en la pantalla de inicio (antes, Apple lo ignoraba en ese modo).
- **¿Cómo estoy?** (13 de diciembre): pantalla nueva (`#estado`, desde Hoy y Más) para preguntarle al Comandante por tu estado o pedir un resumen global (`apps-script/Estado.gs`, `estado.preguntar` y `estado.historial`).
  - Cruza los últimos 7 días (entreno, carreras, peso y medidas, comida y micronutrientes, energía, hinchazón, sueño, dolores y notas), lo de hoy y el plan; responde con la personalidad, en 3 a 6 frases y de 2 a 4 consejos.
  - Nunca cambia cargas ni calorías, no diagnostica y deriva al profesional ante dolor fuerte o repetido. Si la IA falla, enseña los datos sin interpretar.
  - Guarda las 20 últimas respuestas en `estado/historial.json`; nada se escribe en el registro del servidor.
- **Pendiente del dueño:** cerrar la app antigua (borrar `APP_TOKEN` de las Propiedades del script), revocar el token de la API de Hostinger de este entorno, restringir la clave de Gemini a la Generative Language API y ponerle presupuesto con aviso.

### 18.2 Arquitectura de destino
| Pieza | Hoy | Después |
|---|---|---|
| Web (PWA) y API | GitHub Pages + Apps Script (otro dominio) | **Una sola app Node.js en `elcomandante.eu`**: sirve los archivos de la PWA y la API en `/api` en el mismo origen (sin CORS y con una CSP más sencilla) |
| API | `doPost` y router `handlers` | El **mismo router, las mismas acciones y la misma forma de las peticiones** dentro del servidor Node (Express o Hono) |
| Datos | JSON en Drive por meses | MySQL en el mismo servidor. Fase 1: tabla `docs` (`user_id`, `path`, `content` JSON), una fila por "archivo" de hoy |
| Acceso | URL + `APP_TOKEN` en Ajustes | **Entrar con el correo y un código de 6 cifras**, escrito en la propia app (no un enlace, que abriría Safari y no la app del icono). Sesión con cookie `HttpOnly` del mismo dominio |
| Correos (código de entrada, balance del domingo, recordatorio) | `MailApp` | Buzón de Hostinger del dominio, por ejemplo `hola@elcomandante.eu`, enviado por SMTP. Con SPF, DKIM y DMARC en el DNS para que no acaben en spam |
| Tareas programadas | Activadores de Apps Script | Tareas cron de Hostinger que llaman a `/api/cron/...` con un secreto |
| IA | Gemini desde Apps Script | Gemini desde el servidor Node (`fetch`). La clave, en las variables de entorno de Hostinger |
| Despliegue | Actions → Pages + clasp | **Git de Hostinger:** cada push a una rama de producción construye y publica sola (`hosting_deploy`, `type: nodejs`). Las pruebas siguen en GitHub Actions antes de fusionar |
| Proyecto N | — | Proyecto aparte (otra sociedad); no comparte base de datos |

### 18.3 Principio: cambiar dónde corre y dónde guarda, no la lógica
- Los `.gs` siguen siendo la única fuente de la lógica. Un paso de construcción los junta en un módulo para Node, igual que hoy los carga `tests/apps-script.test.cjs`, y las pruebas actuales siguen cubriendo la lógica.
- El móvil solo cambia el transporte (`/api` del mismo dominio en lugar de la URL de Apps Script). Volver atrás es apuntar otra vez a Apps Script.
- Las tablas normalizadas, después.

### 18.4 Sustitutos de lo propio de Apps Script
| Apps Script | Sustituto | Nota |
|---|---|---|
| `DriveApp`, `readJson_` / `writeFile_` | `select` / `insert … on duplicate key update` en `docs` por `(user_id, path)` | Se conservan las rutas de hoy como clave |
| `LockService` (`withLock_`) | **Transacción de MySQL con `select … for update`** o `GET_LOCK('u:<id>')` | Imprescindible para `mutateSession_` y para "una sola sesión de hoy" |
| `CacheService` | Se elimina (MySQL local ya es rápido); se mantiene la caché del móvil | — |
| `PropertiesService` | Variables de entorno de la app Node (`GEMINI_API_KEY`, `GEMINI_MODEL_*`, `PERSONA_PROMPT`) y una fila de `docs` para `AI_USO` | `APP_TOKEN` desaparece |
| `UrlFetchApp` | `fetch` | — |
| `Utilities.formatDate` con zona | `Intl.DateTimeFormat` con `Europe/Madrid` | Prueba nueva cerca de la medianoche de Madrid |
| `Utilities` gzip/base64/digest | `zlib`, `Buffer`, `crypto` | — |
| `ScriptApp` (activadores) | Cron de Hostinger | — |
| `MailApp` | SMTP del buzón de Hostinger (`nodemailer`) | — |

### 18.5 El móvil
- Pantalla de entrada: correo → código de 6 cifras → dentro. Sustituye a "URL y token".
- CSP: `connect-src 'self'` (mismo dominio).
- Al pasar a `elcomandante.eu`, el iPhone lo trata como **otra app**: se pierden el almacenamiento local, las colas sin enviar, la caché y el icono. El cambio se hace **una sola vez**, con la entrada por correo y después de comprobar que no queda nada pendiente de enviar. Ya comprobado: no hay rutas fijas a `/comandante/`.
- GitHub Pages sigue publicando la versión actual hasta el cambio. Después redirige o se retira.

### 18.6 Fases
| Fase | Qué | Quién | Reversible |
|---|---|---|---|
| 0 | Dominio comprado, token de la API, base de datos creada | Hecho | — |
| 1 | Servidor Node: estáticos, `/api` con el router, capa `docs` en MySQL con bloqueo, entrada con código, envío de correo; construcción de los `.gs` para Node; pruebas (las actuales + medianoche + concurrencia) | Claude | Sí |
| 2 | Primer despliegue en `elcomandante.eu` desde una rama de producción (Git de Hostinger) y comprobación de `/api/health`, sin datos reales | Claude (el usuario conecta GitHub en hPanel una vez) | Sí |
| 3 | **Copia de datos:** una función de un solo uso en Apps Script lee cada JSON de `ComandanteData` y lo envía a `/api/import` con un secreto. Se comparan recuentos. Durante la copia no se registra nada | Claude prepara; el usuario la ejecuta | Sí: Drive no se toca |
| 4 | **Cambio:** el usuario instala el icono de `elcomandante.eu` y entra con su correo | Usuario | Sí: Apps Script sigue |
| 5 | Correos y cron en Hostinger (buzón, SPF, DKIM y DMARC) | Claude | Sí |
| 6 | Dos semanas sin incidencias: se retiran Apps Script y GitHub Pages. Drive queda como copia | Usuario decide | — |

### 18.7 Comprobaciones antes de la fase 4
- **Límites del plan Business para Node.js** (memoria, procesos, tamaño de la petición): comprobarlos con `meal.process` con 3 fotos y un clip de 75 s.
- **Copias de seguridad:** las automáticas de Hostinger más una exportación semanal de `docs` a un archivo.
- **Seguridad:** límite de intentos del código de entrada, cookies `Secure` y `SameSite=Strict`, y cabeceras de seguridad.

### 18.8 Lo que hace falta del usuario
- **Conectar GitHub en hPanel** (Git), para el despliegue automático. Una vez.
- **Poner `GEMINI_API_KEY`** en las variables de entorno de la app en hPanel (o en un formulario seguro). Nunca en el chat.
- **Crear el buzón** `hola@elcomandante.eu` (o el nombre que elija) cuando lleguemos a los correos.
