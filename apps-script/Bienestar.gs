/**
 * Cómo me siento: un registro por día (energía, hinchazón, dolores, sueño y notas) en bienestar/AAAA-MM.json.
 * Se rellena con toques (sin IA); solo el pantallazo del sueño usa la IA. Alimenta el correo semanal, las recetas y el
 * mensaje del día. Son datos de salud: nunca se escriben en el registro del servidor.
 */

const BIENESTAR_DIR_ = 'bienestar';
const SLEEP_FIELDS_ = [
  { key: 'hours', min: 0, max: 16 }, { key: 'quality', min: 1, max: 5, int: true }, { key: 'score', min: 0, max: 100 },
  { key: 'deepMin', min: 0, max: 600 }, { key: 'remMin', min: 0, max: 600 }, { key: 'lightMin', min: 0, max: 900 },
  { key: 'awakeMin', min: 0, max: 600 }, { key: 'awakenings', min: 0, max: 60, int: true }, { key: 'restingHr', min: 25, max: 140 },
  { key: 'hrv', min: 1, max: 300 }
];

function isHhmm_(s) { return typeof s === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(s); }

/** Errores de un registro (lista vacía si vale). Puro. */
function validateBienestar_(r, today) {
  const e = [];
  if (!r || typeof r !== 'object') return ['registro requerido'];
  if (!isIsoDate_(r.date)) e.push('date debe tener formato YYYY-MM-DD');
  else if (today && r.date > today) e.push('La fecha no puede ser futura');
  const rango = (v, min, max, int) => v === null || v === undefined || (isNum_(v) && v >= min && v <= max && (!int || Math.round(v) === v));
  if (!rango(r.energy, 1, 5, true)) e.push('La energía va de 1 a 5');
  if (!rango(r.bloating, 0, 3, true)) e.push('La hinchazón va de 0 a 3');
  if (r.pains !== undefined && r.pains !== null) {
    if (!Array.isArray(r.pains) || r.pains.length > 8) e.push('Como mucho 8 dolores');
    else r.pains.forEach((p, i) => {
      if (!p || typeof p.zone !== 'string' || !p.zone.trim() || p.zone.length > 40) e.push('Dolor ' + (i + 1) + ': zona inválida');
      if (!rango(p && p.level, 1, 3, true) || !p || p.level === null || p.level === undefined) e.push('Dolor ' + (i + 1) + ': intensidad de 1 a 3');
    });
  }
  if (r.sleep !== undefined && r.sleep !== null) {
    if (typeof r.sleep !== 'object') e.push('sleep inválido');
    else {
      SLEEP_FIELDS_.forEach((f) => { if (!rango(r.sleep[f.key], f.min, f.max, f.int)) e.push('Sueño: ' + f.key + ' fuera de rango'); });
      ['bed', 'wake'].forEach((k) => { if (r.sleep[k] !== null && r.sleep[k] !== undefined && !isHhmm_(r.sleep[k])) e.push('Sueño: ' + k + ' debe ser HH:MM'); });
      if (r.sleep.source !== undefined && ['manual', 'pantallazo'].indexOf(r.sleep.source) < 0) e.push('Sueño: origen inválido');
    }
  }
  if (r.notes !== undefined && r.notes !== null && (typeof r.notes !== 'string' || r.notes.length > 300)) e.push('Las notas tienen como mucho 300 caracteres');
  return e;
}

/** Une el registro del día con lo nuevo: lo que llega sustituye (null borra); con unirSueno, el sueño se une campo a campo. Puro. */
function mergeBienestar_(prev, input, unirSueno) {
  const out = Object.assign({}, prev || {}, input);
  if (unirSueno && prev && prev.sleep && input.sleep) out.sleep = Object.assign({}, prev.sleep, input.sleep);
  Object.keys(out).forEach((k) => { if (out[k] === null) delete out[k]; });
  return out;
}

/** Solo los campos conocidos (lo demás se descarta). Puro. */
function limpiarBienestar_(r) {
  const out = { date: r.date };
  if (isNum_(r.energy)) out.energy = r.energy;
  if (isNum_(r.bloating)) out.bloating = r.bloating;
  if (Array.isArray(r.pains)) out.pains = r.pains.map((p) => ({ zone: String(p.zone).trim().slice(0, 40), level: p.level }));
  if (r.sleep && typeof r.sleep === 'object') {
    const s = {};
    SLEEP_FIELDS_.forEach((f) => { if (isNum_(r.sleep[f.key])) s[f.key] = Math.round(r.sleep[f.key] * 100) / 100; });
    ['bed', 'wake'].forEach((k) => { if (isHhmm_(r.sleep[k])) s[k] = r.sleep[k]; });
    if (r.sleep.source) s.source = r.sleep.source;
    out.sleep = s;
  }
  if (typeof r.notes === 'string') out.notes = r.notes.trim().slice(0, 300);
  ['energy', 'bloating', 'pains', 'sleep', 'notes'].forEach((k) => { if (r[k] === null) out[k] = null; });
  return out;
}

function bienestarSave(p) {
  const rec = p && p.record;
  const today = todayIso_(getSettings().profile.timezone);
  const errors = validateBienestar_(rec, today);
  if (errors.length) throw { code: 'VALIDATION', message: errors.join('; ') };
  const input = limpiarBienestar_(rec);
  const path = BIENESTAR_DIR_ + '/' + input.date.slice(0, 7) + '.json';
  return withLock_(() => {
    const arr = readJson_(path, []);
    const idx = arr.findIndex((x) => x.date === input.date);
    const merged = mergeBienestar_(idx >= 0 ? arr[idx] : null, input, !!p.unirSueno);
    merged.updatedAt = new Date().toISOString();
    if (idx >= 0) arr[idx] = merged; else arr.push(merged);
    arr.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
    writeFile_(path, arr);
    return { record: merged, aviso: input.date === today ? avisoBienestarHoy_(merged) : null, revision: bumpRevision_() };
  });
}

/** Registros entre dos fechas (incluidas). */
function loadBienestar_(from, to) {
  const out = [];
  monthsBetween_(from, to).forEach((ym) => readJson_(BIENESTAR_DIR_ + '/' + ym + '.json', []).forEach((r) => { if (r.date >= from && r.date <= to) out.push(r); }));
  return out;
}

function bienestarList(p) {
  const today = todayIso_(getSettings().profile.timezone);
  const to = p && isIsoDate_(p.to) ? p.to : today;
  const from = p && isIsoDate_(p.from) ? p.from : addDays_(to, -13);
  const records = loadBienestar_(from, to);
  return { records: records, today: records.find((r) => r.date === today) || null, resumen: resumenBienestar_(records) };
}

// ---------- Resumen para el Comandante ----------

/** Medias y recuentos de un periodo. Puro. */
function resumenBienestar_(records) {
  const rs = records || [];
  const nums = (f) => rs.map(f).filter(isNum_);
  const zonas = {};
  rs.forEach((r) => (r.pains || []).forEach((p) => {
    const k = String(p.zone).toLowerCase();
    const z = zonas[k] || (zonas[k] = { zone: p.zone, days: 0, maxLevel: 0 });
    z.days++; z.maxLevel = Math.max(z.maxLevel, p.level);
  }));
  const horas = nums((r) => r.sleep && r.sleep.hours);
  return {
    days: rs.length,
    avgEnergy: avg_(nums((r) => r.energy)),
    lowEnergyDays: rs.filter((r) => isNum_(r.energy) && r.energy <= 2).length,
    bloatDays: rs.filter((r) => isNum_(r.bloating) && r.bloating >= 2).length,
    avgSleepH: avg_(horas),
    shortSleepNights: horas.filter((h) => h < 6).length,
    avgSleepQuality: avg_(nums((r) => r.sleep && r.sleep.quality)),
    avgSleepScore: avg_(nums((r) => r.sleep && r.sleep.score)),
    pains: Object.keys(zonas).map((k) => zonas[k]).sort((a, b) => b.days - a.days || b.maxLevel - a.maxLevel).slice(0, 6),
    notes: rs.filter((r) => typeof r.notes === 'string' && r.notes.trim()).slice(-5).map((r) => r.date + ': ' + r.notes.trim().slice(0, 200))
  };
}

/**
 * Alimentos que aparecen más en las 24 h previas a los días con hinchazón (2 o más) que en el resto de días registrados.
 * Es una pista para observar, no un diagnóstico. Puro.
 */
function hinchazonAlimentos_(records, meals) {
  const conDato = (records || []).filter((r) => isNum_(r.bloating));
  const malos = conDato.filter((r) => r.bloating >= 2).map((r) => r.date);
  const buenos = conDato.filter((r) => r.bloating <= 1).map((r) => r.date);
  if (malos.length < 2) return [];
  const porDia = {};
  (meals || []).forEach((m) => (m.items || []).forEach((it) => {
    const k = String(it.name || '').trim().toLowerCase();
    if (k) (porDia[m.date] = porDia[m.date] || {})[k] = true;
  }));
  const comidoAntes = (d) => Object.assign({}, porDia[addDays_(d, -1)] || {}, porDia[d] || {});
  const cuenta = (dias) => { const c = {}; dias.forEach((d) => Object.keys(comidoAntes(d)).forEach((k) => { c[k] = (c[k] || 0) + 1; })); return c; };
  const cm = cuenta(malos); const cb = cuenta(buenos);
  return Object.keys(cm)
    .map((k) => ({ food: k, bloatDays: cm[k], rateBloat: cm[k] / malos.length, rateOther: buenos.length ? (cb[k] || 0) / buenos.length : 0 }))
    .filter((x) => x.bloatDays >= 2 && x.rateBloat - x.rateOther >= 0.3)
    .sort((a, b) => (b.rateBloat - b.rateOther) - (a.rateBloat - a.rateOther) || b.bloatDays - a.bloatDays)
    .slice(0, 5)
    .map((x) => ({ food: x.food, diasConHinchazon: x.bloatDays, de: malos.length, enOtrosDiasPct: Math.round(x.rateOther * 100) }));
}

/** Una frase para el mensaje del día si dormiste poco, tienes poca energía o un dolor fuerte. Puro; null si no hace falta. */
function avisoBienestarHoy_(rec) {
  if (!rec) return null;
  const fuerte = (rec.pains || []).filter((p) => p.level >= 3).map((p) => p.zone);
  if (fuerte.length) return 'Hoy anotas dolor fuerte en ' + fuerte.join(' y ') + ': no cargues esa zona y, si sigue así, consúltalo con un profesional.';
  const poco = rec.sleep && isNum_(rec.sleep.hours) && rec.sleep.hours < 6;
  const flojo = isNum_(rec.energy) && rec.energy <= 2;
  if (poco && flojo) return 'Has dormido poco y vas con poca energía: calienta más, cuida la técnica y, si las primeras series pesan, quita una serie.';
  if (poco) return 'Has dormido menos de 6 horas: prioriza la técnica y no busques récords hoy.';
  if (flojo) return 'Vas con poca energía: empieza suave y decide con las primeras series.';
  return null;
}

/** Líneas del correo semanal. Puro. */
function lineasBienestar_(b) {
  if (!b || !b.days) return ['No has anotado cómo te sientes esta semana. Hazlo cada mañana: son 10 segundos y el Comandante afina la dieta y el entreno.'];
  const l = [];
  const partes = [];
  if (b.avgEnergy !== null) partes.push('energía media ' + String(b.avgEnergy).replace('.', ',') + ' de 5' + (b.lowEnergyDays ? ' (' + b.lowEnergyDays + ' día(s) floja)' : ''));
  if (b.avgSleepH !== null) partes.push('sueño medio ' + fmtKg_(b.avgSleepH) + ' h' + (b.shortSleepNights ? ' (' + b.shortSleepNights + ' noche(s) por debajo de 6 h)' : ''));
  l.push('Anotaste ' + b.days + ' día(s)' + (partes.length ? ': ' + partes.join('; ') : '') + '.');
  if (b.bloatDays) l.push('Hinchazón notable ' + b.bloatDays + ' día(s).');
  b.pains.forEach((p) => l.push('Dolor en ' + p.zone + ': ' + p.days + ' día(s)' + (p.maxLevel >= 3 ? ', alguno fuerte' : '') + '.'));
  if (b.pains.some((p) => p.days >= 3 || p.maxLevel >= 3)) l.push('Un dolor que se repite o es fuerte merece que lo vea un profesional.');
  return l;
}

// ---------- Pantallazo del sueño ----------

const SLEEP_SCHEMA_ = { type: 'OBJECT', properties: Object.assign({ kind: { type: 'STRING' }, date: { type: 'STRING', nullable: true },
  bed: { type: 'STRING', nullable: true }, wake: { type: 'STRING', nullable: true } },
  SLEEP_FIELDS_.reduce((o, f) => { o[f.key] = { type: 'NUMBER', nullable: true }; return o; }, {})), required: ['kind'] };

const SLEEP_SYSTEM_ = 'Recibes un pantallazo de una app de sueño (Salud de Apple, un reloj, Garmin, Oura, Fitbit, Samsung, Xiaomi u otra). ' +
  'Si muestra datos de una noche de sueño, "kind" es "sleep"; si es otra cosa, "other" y el resto null. Extrae solo lo que aparezca escrito: ' +
  'hours (tiempo total dormido en horas, con decimales: 7 h 30 min = 7.5), bed y wake (hora de acostarse y de levantarse, HH:MM en 24 h), ' +
  'deepMin, remMin, lightMin y awakeMin (minutos en sueño profundo, REM, ligero y despierto), awakenings (número de despertares), ' +
  'score (puntuación de sueño de 0 a 100 si la app la da), restingHr (pulso en reposo, lpm) y hrv (variabilidad, ms). ' +
  'quality siempre null. "date" es el día en que se despertó, solo si se ve la fecha completa, en formato YYYY-MM-DD. ' +
  'Lo que no se vea va a null: nunca inventes ni calcules valores. Responde solo con el JSON pedido.';

function validateSleepExtraction_(o) {
  const e = [];
  if (!o || ['sleep', 'other'].indexOf(o.kind) < 0) return ['kind inválido'];
  SLEEP_FIELDS_.forEach((f) => { const v = o[f.key]; if (v !== null && v !== undefined && !isNum_(v)) e.push(f.key + ' debe ser un número o null'); });
  return e;
}

/** Campos válidos del sueño; lo imposible se descarta. Lanza VALIDATION si no es una pantalla de sueño. Puro. */
function sanitizeSleep_(ai, today) {
  if (ai.kind !== 'sleep') throw { code: 'VALIDATION', message: 'La imagen no parece una pantalla de sueño' };
  const sleep = { source: 'pantallazo' };
  const rejected = [];
  SLEEP_FIELDS_.forEach((f) => {
    const v = ai[f.key];
    if (v === null || v === undefined || f.key === 'quality') return;
    if (v < f.min || v > f.max) rejected.push(f.key); else sleep[f.key] = Math.round(v * 100) / 100;
  });
  ['bed', 'wake'].forEach((k) => { if (isHhmm_(ai[k])) sleep[k] = ai[k]; });
  let date = null;
  if (typeof ai.date === 'string' && isIsoDate_(ai.date) && validateDate_(ai.date, today).length === 0) date = ai.date;
  return { sleep: sleep, rejected: rejected, date: date };
}

function bienestarSleepImage(p) {
  const mime = validateMedia_('image', p.mime, p.data);
  const ai = callJson_('FAST', SLEEP_SYSTEM_, { tarea: 'Extrae los datos de la noche de sueño del pantallazo' }, SLEEP_SCHEMA_, validateSleepExtraction_,
    [{ inlineData: { mimeType: mime, data: p.data } }]);
  const res = sanitizeSleep_(ai, todayIsoLocalServer_());
  return { sleep: res.sleep, rejected: res.rejected, date: res.date };
}
