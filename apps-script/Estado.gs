/**
 * Pregúntale al Comandante: un resumen de tu estado con todas las variables (entreno, carreras, cuerpo, comida, cómo te
 * sientes y sueño) o la respuesta a una pregunta tuya sobre ellas. La IA solo ve los datos resumidos y nunca cambia cargas
 * ni calorías. Las preguntas y respuestas se guardan en estado/historial.json (las 20 últimas) y nunca en el registro.
 */

const ESTADO_PATH_ = 'estado/historial.json';
const ESTADO_MAX_HIST_ = 20;
const ESTADO_PREGUNTA_MAX_ = 300;

const ESTADO_SCHEMA_ = { type: 'OBJECT', properties: { respuesta: { type: 'STRING' }, puntos: { type: 'ARRAY', items: { type: 'STRING' } } },
  required: ['respuesta', 'puntos'] };

const ESTADO_TAREA_ = 'Responde a la pregunta del usuario sobre su estado (o, si no hay pregunta, haz un resumen global de cómo está) ' +
  'cruzando todas las variables: entreno, carreras, cuerpo, comida, cómo se siente, sueño y dolores. "respuesta": de 3 a 6 frases. ' +
  '"puntos": de 2 a 4 consejos cortos y concretos para los próximos días (una frase cada uno). ' +
  'Usa solo los datos dados y di qué datos faltan si no alcanzan; no inventes cifras. Relaciona variables solo como posibilidad ' +
  '(por ejemplo, poco sueño y poca energía), nunca como diagnóstico. No des consejo médico: ante un dolor fuerte o que se repite, ' +
  'recomienda que lo vea un profesional. No cambies cargas, series, calorías ni el plan: explica lo que ya está decidido.';

/** Errores de la pregunta. Pura. */
function validatePregunta_(q) {
  if (q === undefined || q === null || q === '') return [];
  if (typeof q !== 'string') return ['La pregunta debe ser texto'];
  if (q.length > ESTADO_PREGUNTA_MAX_) return ['La pregunta tiene como mucho ' + ESTADO_PREGUNTA_MAX_ + ' caracteres'];
  return [];
}

function validateEstadoIa_(o) {
  if (!o || typeof o.respuesta !== 'string' || !o.respuesta.trim()) return ['falta respuesta'];
  if (!Array.isArray(o.puntos) || o.puntos.some((p) => typeof p !== 'string')) return ['puntos debe ser una lista de textos'];
  return [];
}

/** Respuesta recortada y limpia. Pura. */
function sanitizeEstado_(o) {
  return { respuesta: o.respuesta.trim().slice(0, 1500), puntos: o.puntos.map((p) => p.trim()).filter(Boolean).slice(0, 4).map((p) => p.slice(0, 240)) };
}

/** Lo que se le cuenta a la IA, con nombres claros y sin nada que no haga falta. Pura. */
function datosEstado_(facts, hoy, comidaHoy, plan) {
  const t = facts.training; const b = facts.body; const n = facts.nutrition; const bi = facts.bienestar;
  const r1 = (v) => (isNum_(v) ? Math.round(v * 10) / 10 : null);
  return {
    fecha: facts.to,
    ultimos7Dias: {
      entreno: { sesiones: t.sessions, series: t.sets, volumenKg: t.volumeKg, semanaAnterior: { sesiones: t.prevSessions, volumenKg: t.prevVolumeKg },
        gruposPorDebajoDe8Series: groupsEs_(t.belowMin), molestiasAnotadas: t.pain,
        progresos: t.progressions.filter((p) => p.deltaKg).map((p) => p.name + ' ' + (p.deltaKg > 0 ? '+' : '') + p.deltaKg + ' kg') },
      carreras: { salidas: facts.runs.count, km: facts.runs.km, tiradasLargas: facts.runs.longRuns },
      cuerpo: { pesoMedioKg: b.weight.avg, cambioPesoKg: b.weight.delta, cinturaCm: b.waist.now, cinturaAntesCm: b.waist.before, grasaPct: b.fat.avg },
      comida: { diasRegistrados: n.daysLogged, kcalMedia: n.avgKcal === null ? null : Math.round(n.avgKcal), proteinaMediaG: n.avgProteinG === null ? null : Math.round(n.avgProteinG),
        objetivo: n.targets ? { kcal: n.targets.kcal, proteinaG: n.targets.proteinG } : null,
        microsFueraDeRango: (n.micro.alerts || []).map((a) => { const m = MICROS_.find((x) => x.key === a.key); return (a.level === 'low' ? 'poco ' : 'mucho ') + (m ? m.label.toLowerCase() : a.key) + ' (' + a.pct + ' %)'; }) },
      comoSeHaSentido: bi && bi.days ? { diasAnotados: bi.days, energiaMedia1a5: bi.avgEnergy, diasConPocaEnergia: bi.lowEnergyDays, diasConHinchazon: bi.bloatDays,
        horasDeSuenoMedias: bi.avgSleepH, nochesDeMenosDe6h: bi.shortSleepNights, calidadDeSuenoMedia1a5: bi.avgSleepQuality, puntuacionDeSuenoMedia: bi.avgSleepScore,
        dolores: bi.pains.map((p) => ({ zona: p.zone, dias: p.days, fuerte: p.maxLevel >= 3 })), notas: bi.notes || [],
        posibleRelacionHinchazon: (facts.hinchazon || []).map((x) => x.food) } : null
    },
    hoy: {
      comoSeSiente: hoy ? { energia1a5: hoy.energy === undefined ? null : hoy.energy, hinchazon0a3: hoy.bloating === undefined ? null : hoy.bloating,
        horasDeSueno: hoy.sleep && isNum_(hoy.sleep.hours) ? hoy.sleep.hours : null, dolores: (hoy.pains || []).map((p) => p.zone + ' (' + ['', 'leve', 'molesta', 'fuerte'][p.level] + ')'),
        notas: hoy.notes || null } : null,
      comidaHastaAhora: comidaHoy ? { kcal: r1(comidaHoy.kcal), proteinaG: r1(comidaHoy.proteinG) } : null
    },
    plan: { proximaSesion: plan.nextSession ? plan.nextSession.key + ' (' + groupsEs_(plan.nextSession.groups) + ')' : null, ajusteDeCalorias: ADJUST_TEXT_[plan.adjustment.reason] || null }
  };
}

/** Si la IA falla: lo esencial de los datos, sin interpretar. Pura. */
function estadoNeutro_(facts, plan) {
  const sec = weeklySections_(facts, plan);
  return { respuesta: 'Ahora no puedo darte la lectura del Comandante. Esto es lo que dicen tus datos de los últimos 7 días.',
    puntos: sec.filter((s) => s.lines.length).slice(0, 5).map((s) => s.title + ': ' + s.lines[0]) };
}

function estadoPreguntar(p) {
  const pregunta = p && typeof p.pregunta === 'string' ? p.pregunta.trim() : '';
  const errores = validatePregunta_(pregunta);
  if (errores.length) throw { code: 'VALIDATION', message: errores.join('; ') };
  const settings = getSettings();
  const today = todayIso_(settings.profile.timezone);
  const plan = readPlan_();
  const library = exerciseSeed_();
  const sessions = loadSessionsSince_(addDays_(today, -90), today);
  const runs = loadRunsSince_(addDays_(today, -28), today);
  const meals = loadMeals_(addDays_(today, -13), today);
  const body = readJson_('body.json', []).filter((r) => r.date >= addDays_(today, -120));
  const bienestar = loadBienestar_(addDays_(today, -13), today);
  const targets = nutritionTargets_(settings, latestBodyweight_(settings), Number(today.slice(0, 4)));
  const facts = weeklyFacts_({ today: today, sessions: sessions, runs: runs, meals: meals, body: body, bienestar: bienestar, targets: targets, library: library, settings: settings });
  const planInfo = { adjustment: calorieAdjustment_(facts), priorityGroups: facts.training.belowMin, stalled: [],
    nextSession: plan && plan.cycle ? (function () { const k = pickNextSession_(plan.cycle, sessions, runs, new Date().toISOString()); return { key: k.key, groups: k.groups }; })() : null };
  const hoy = bienestar.find((r) => r.date === today) || null;
  const comidaHoy = sumMeals_(meals.filter((m) => m.date === today));

  const persona = PropertiesService.getScriptProperties().getProperty('PERSONA_PROMPT') || '';
  const system = buildCoachSystem_(persona, settings.coach.intensity).replace('en 1 o 2 frases', 'en pocas frases claras');
  const user = { tarea: ESTADO_TAREA_, pregunta: pregunta || 'Hazme un resumen global de cómo estoy.', datos: datosEstado_(facts, hoy, comidaHoy, planInfo) };
  let res; let fuente = 'ia';
  try {
    res = sanitizeEstado_(callJson_('SMART', system, user, ESTADO_SCHEMA_, validateEstadoIa_));
  } catch (err) {
    if (err && (err.code === 'CONFIG' || err.code === 'AUTH')) throw err;
    console.error('estadoPreguntar ' + (err && err.code ? err.code : 'error'));   // solo el código: nunca datos de salud
    res = estadoNeutro_(facts, planInfo); fuente = 'neutral';
  }
  const entrada = { at: new Date().toISOString(), pregunta: pregunta || null, respuesta: res.respuesta, puntos: res.puntos, fuente: fuente };
  if (fuente === 'ia') withLock_(() => { writeFile_(ESTADO_PATH_, [entrada].concat(readJson_(ESTADO_PATH_, [])).slice(0, ESTADO_MAX_HIST_)); });
  return entrada;
}

function estadoHistorial() {
  return { historial: readJson_(ESTADO_PATH_, []).slice(0, ESTADO_MAX_HIST_) };
}
