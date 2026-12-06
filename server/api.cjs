// Una petición de la app: instantánea de los datos → lógica (runtime.cjs) → llamadas HTTP reales si hacen falta → guardado
// con comprobación de versiones. Si otra petición escribió lo mismo entretanto, se repite desde una instantánea nueva.
'use strict';
const crypto = require('crypto');
const { ejecutar, ReplayNeeded } = require('./runtime.cjs');

const MAX_LLAMADAS = 8;     // llamadas HTTP reales por petición (Gemini reintenta una vez; con margen)
const MAX_CONFLICTOS = 4;
// Tope de llamadas reales a Gemini por día: aunque alguien robara una sesión, no podría gastar más que esto.
const LIMITE_IA_DIA = Number(process.env.COMANDANTE_LIMITE_IA) || 400;

/** Cuenta una llamada a la IA del día; false si ya se llegó al tope. */
async function cuentaIa(store, ahora) {
  if (!store.kvGet) return true;
  const dia = new Date(ahora).toISOString().slice(0, 10);
  const n = Number(await store.kvGet('ia', dia)) || 0;
  if (n >= LIMITE_IA_DIA) return false;
  await store.kvSet('ia', dia, String(n + 1), ahora + 3 * 24 * 3600 * 1000);
  return true;
}

/** Llamada HTTP real a partir de lo que pidió UrlFetchApp. */
async function llamar(req, fetchImpl) {
  const headers = Object.assign({}, req.headers);
  if (req.contentType) headers['content-type'] = req.contentType;
  const r = await fetchImpl(req.url, { method: req.method, headers, body: req.method === 'GET' ? undefined : (req.payload === null ? undefined : String(req.payload)) });
  return { clave: req.clave, status: r.status, body: await r.text() };
}

/**
 * @param {object} o
 * @param {object} o.store       memoria() o mysql()
 * @param {number} o.user
 * @param {object} o.envelope    { action, payload } tal cual lo manda el móvil
 * @param {object} o.props       variables del servidor (GEMINI_API_KEY…)
 * @param {Function} [o.fetch]
 * @param {Function} [o.reloj]   () => ms
 * @param {string} [o.email]
 * @returns {Promise<{respuesta: object, correos: Array}>} la respuesta { ok, data | error } (la misma forma que Apps Script) y los correos que la lógica quiso enviar
 */
async function atender({ store, user, envelope, props, fetch: fetchImpl = globalThis.fetch, reloj = Date.now, email = '' }) {
  // El token interno solo vive en este proceso: la autenticación de verdad la hace el servidor antes de llegar aquí.
  const tokenInterno = crypto.randomBytes(24).toString('hex');
  const cuerpo = JSON.stringify({ action: envelope.action, payload: envelope.payload || {}, token: tokenInterno });
  for (let intento = 0; intento < MAX_CONFLICTOS; intento++) {
    const snap = await store.cargar(user);
    const ahora = reloj();
    const semilla = crypto.randomInt(1, 2 ** 31);
    const grabadas = [];
    let r = null;
    for (let n = 0; n <= MAX_LLAMADAS; n++) {
      try {
        r = ejecutar({ cuerpo, docs: snap.docs, cache: snap.cache, props: Object.assign({}, props, snap.props, { APP_TOKEN: tokenInterno }), grabadas, ahora, semilla, email });
        break;
      } catch (err) {
        if (!(err instanceof ReplayNeeded)) throw err;
        if (n === MAX_LLAMADAS) return { respuesta: { ok: false, error: { code: 'INTERNAL', message: 'Demasiadas llamadas externas' } }, correos: [] };
        if (/generativelanguage\.googleapis\.com/.test(err.req.url) && !(await cuentaIa(store, reloj()))) {
          console.error('Tope diario de IA alcanzado');
          return { respuesta: { ok: false, error: { code: 'AI_LIMIT', message: 'Tope diario de IA alcanzado (' + LIMITE_IA_DIA + ' llamadas). Vuelve mañana.' } }, correos: [] };
        }
        try { grabadas.push(await llamar(err.req, fetchImpl)); }
        catch (e) { grabadas.push({ clave: err.req.clave, status: 599, body: '' }); }
      }
    }
    // Las propiedades de servidor (APP_TOKEN…) no se guardan nunca; solo las que la lógica escribió (AI_USO…).
    const propsOps = Object.assign({}, r.propsOps); delete propsOps.APP_TOKEN;
    try {
      await store.guardar(user, r.escrituras, snap.versiones, { cacheOps: r.cacheOps, propsOps });
      return { respuesta: r.respuesta, correos: r.correos };
    } catch (err) {
      if (err && err.code === 'CONFLICT' && intento < MAX_CONFLICTOS - 1) continue;
      if (err && err.code === 'CONFLICT') return { respuesta: { ok: false, error: { code: 'STORAGE', message: 'Almacenamiento ocupado, reintenta' } }, correos: [] };
      throw err;
    }
  }
  return { respuesta: { ok: false, error: { code: 'STORAGE', message: 'Almacenamiento ocupado, reintenta' } }, correos: [] };
}

module.exports = { atender, LIMITE_IA_DIA };
