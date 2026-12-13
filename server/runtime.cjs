// Ejecuta la lógica de Apps Script (los .gs, sin modificarlos) dentro de Node, una petición cada vez.
//
// Cómo: los .gs se compilan una vez y cada ejecución corre en un contexto nuevo de `vm` con sustitutos de lo propio de
// Google (Drive, caché, propiedades, fechas…). Todo es síncrono, como en Apps Script:
//  - Los datos del usuario se cargan antes en memoria (`docs`) y las escrituras se acumulan; quien llama las guarda
//    después en la base de datos de una vez, comprobando versiones (ver api.cjs).
//  - Las llamadas HTTP (Gemini) no se pueden hacer síncronas sin bloquear el servidor. Se "reproducen": si una llamada
//    no tiene respuesta grabada, la ejecución se corta (ReplayNeeded); api.cjs hace la llamada real, la graba y repite
//    la ejecución desde el mismo punto de partida. Reloj y azar congelados hacen que la repetición sea idéntica.
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const crypto = require('crypto');
const zlib = require('zlib');

const DIR = path.join(__dirname, '..', 'apps-script');
// Mismo orden que el banco de pruebas (tests/apps-script.test.cjs), sin Tests.gs.
const ARCHIVOS = ['Validators.gs', 'Exercises.gs', 'Sets.gs', 'Planner.gs', 'PlanGen.gs', 'ClipProcess.gs', 'Review.gs', 'Body.gs', 'Bienestar.gs', 'Estado.gs', 'Nutrition.gs', 'Runs.gs',
  'Weekly.gs', 'WeeklyRun.gs', 'Export.gs', 'Recipes.gs', 'Supplements.gs', 'AiSaver.gs', 'Foods.gs', 'ClipRules.gs', 'Rest.gs', 'Extras.gs', 'Store.gs',
  'Planning.gs', 'Sessions.gs', 'Auth.gs', 'Limits.gs', 'Gemini.gs', 'Code.gs'];

let compilado = null;
function scripts() {
  if (!compilado) {
    compilado = ARCHIVOS.map((f) => new vm.Script(fs.readFileSync(path.join(DIR, f), 'utf8'), { filename: f }))
      .concat([new vm.Script(OVERRIDES, { filename: 'overrides.js' })]);
  }
  return compilado;
}

/** Marca: hace falta una llamada HTTP real antes de seguir. */
class ReplayNeeded extends Error {
  constructor(req) { super('replay'); this.req = req; }
}

const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');
const firmados = (buf) => Array.from(buf, (b) => (b > 127 ? b - 256 : b));   // Apps Script devuelve bytes con signo
const aBuffer = (x) => (Buffer.isBuffer(x) ? x : Array.isArray(x) ? Buffer.from(x.map((b) => b & 255)) : Buffer.from(String(x), 'utf8'));

/** formatDate de Apps Script con los patrones que usa el código: yyyy-MM-dd, HHmm y XXX (desfase, +01:00). */
function formatDate(fecha, tz, patron) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: tz || 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23', timeZoneName: 'longOffset' }).formatToParts(fecha).map((x) => [x.type, x.value]));
  const desfase = (p.timeZoneName || 'GMT').replace('GMT', '') || '+00:00';
  return String(patron).replace(/yyyy|MM|dd|HH|mm|ss|XXX/g, (k) => ({ yyyy: p.year, MM: p.month, dd: p.day, HH: p.hour, mm: p.minute, ss: p.second, XXX: desfase === '' ? 'Z' : desfase }[k]));
}

/** Generador pseudoaleatorio con semilla (mulberry32): la repetición de una ejecución da los mismos ids. */
function azar(semilla) {
  let a = semilla >>> 0;
  return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/**
 * Una ejecución de doPost.
 * @param {object} e
 * @param {string} e.cuerpo        el JSON de la petición, como lo manda el móvil
 * @param {object} e.docs          { ruta: texto JSON } del usuario (instantánea)
 * @param {object} e.props         propiedades (GEMINI_API_KEY, APP_TOKEN interno…)
 * @param {object} e.cache         { clave: { v, exp } } caché del usuario (solo lectura aquí)
 * @param {Array}  e.grabadas      respuestas HTTP grabadas: [{ clave, status, body }]
 * @param {number} e.ahora         reloj congelado (ms)
 * @param {number} e.semilla
 * @param {string} e.email         del usuario (correos del servidor)
 * @returns {{ respuesta, escrituras, cacheOps, propsOps, correos }} o lanza ReplayNeeded
 */
function ejecutar(e) {
  const docs = Object.assign({}, e.docs);
  const escrituras = {};
  const cacheOps = [];
  const propsOps = {};
  const correos = [];
  const usadas = {};
  let pendiente = null;
  const ahora = e.ahora;
  const rnd = azar(e.semilla || 1);
  const cacheLeer = (k) => {
    const op = [...cacheOps].reverse().find((o) => o.k === k);
    if (op) return op.del ? null : op.v;
    const c = e.cache[k];
    return c && (!c.exp || c.exp > ahora) ? c.v : null;
  };
  const cacheGuardar = (k, v, ttl) => cacheOps.push({ k, v: String(v), exp: ahora + (Math.min(ttl || 600, 21600)) * 1000 });

  const FechaFija = class extends Date {
    constructor(...a) { if (a.length === 0) super(ahora); else super(...a); }
    static now() { return ahora; }
  };
  const MathFijo = Object.create(Math);
  MathFijo.random = rnd;

  const ctx = {
    console: { log: () => {}, info: () => {}, warn: (...a) => console.warn('[gs]', ...a.map((x) => String(x).slice(0, 200))), error: (...a) => console.error('[gs]', ...a.map((x) => String(x).slice(0, 200))) },
    Date: FechaFija, Math: MathFijo, JSON, Intl,
    Logger: { log: () => {} },
    __docs: docs, __escrituras: escrituras,
    LockService: { getScriptLock: () => ({ tryLock: () => true, waitLock: () => {}, releaseLock: () => {} }) },
    CacheService: { getScriptCache: () => ({
      get: cacheLeer,
      getAll: (ks) => Object.fromEntries(ks.map((k) => [k, cacheLeer(k)]).filter(([, v]) => v !== null)),
      put: cacheGuardar,
      putAll: (o, ttl) => Object.keys(o).forEach((k) => cacheGuardar(k, o[k], ttl)),
      remove: (k) => cacheOps.push({ k, del: true }),
      removeAll: (ks) => ks.forEach((k) => cacheOps.push({ k, del: true }))
    }) },
    PropertiesService: { getScriptProperties: () => ({
      getProperty: (k) => (k in propsOps ? propsOps[k] : (e.props[k] !== undefined ? e.props[k] : null)),
      setProperty: (k, v) => { propsOps[k] = String(v); },
      deleteProperty: (k) => { propsOps[k] = null; },
      getProperties: () => Object.assign({}, e.props, propsOps)
    }) },
    UrlFetchApp: { fetch: (url, opts = {}) => {
      const req = { url, method: (opts.method || 'get').toUpperCase(), headers: opts.headers || {}, contentType: opts.contentType || null, payload: opts.payload || null };
      const clave = sha(JSON.stringify([req.url, req.method, req.payload]));
      const n = (usadas[clave] = (usadas[clave] || 0) + 1);
      const r = (e.grabadas || []).filter((g) => g.clave === clave)[n - 1];
      // doPost captura cualquier excepción: se anota aquí para relanzarla al terminar, aunque la lógica la haya tragado.
      if (!r) { pendiente = pendiente || new ReplayNeeded(Object.assign({ clave }, req)); throw pendiente; }
      return { getResponseCode: () => r.status, getContentText: () => r.body, getHeaders: () => ({}) };
    } },
    Utilities: {
      formatDate, sleep: () => {}, getUuid: () => crypto.createHash('md5').update(String(rnd())).digest('hex').replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5'),
      DigestAlgorithm: { SHA_256: 'sha256', MD5: 'md5', SHA_1: 'sha1' }, Charset: { UTF_8: 'utf8' },
      computeDigest: (alg, valor) => firmados(crypto.createHash(alg).update(aBuffer(valor)).digest()),
      base64Encode: (x) => aBuffer(x).toString('base64'),
      base64EncodeWebSafe: (x) => aBuffer(x).toString('base64').replace(/\+/g, '-').replace(/\//g, '_'),
      base64Decode: (s) => firmados(Buffer.from(String(s), 'base64')),
      newBlob: (datos, tipo) => { const b = aBuffer(datos); return { getBytes: () => firmados(b), getDataAsString: () => b.toString('utf8'), getContentType: () => tipo || null }; },
      gzip: (blob) => { const b = zlib.gzipSync(aBuffer(blob.getBytes())); return { getBytes: () => firmados(b) }; },
      ungzip: (blob) => { const b = zlib.gunzipSync(aBuffer(blob.getBytes())); return { getBytes: () => firmados(b), getDataAsString: () => b.toString('utf8') }; }
    },
    MailApp: { sendEmail: (a, b, c) => { correos.push(typeof a === 'object' ? a : { to: a, subject: b, body: c }); } },
    Session: { getEffectiveUser: () => ({ getEmail: () => e.email || '' }) },
    ScriptApp: { getProjectTriggers: () => [], newTrigger: () => ({ timeBased: () => ({ onWeekDay: () => ({ atHour: () => ({ create: () => {} }) }), everyDays: () => ({ atHour: () => ({ create: () => {} }) }) }) }), deleteTrigger: () => {}, WeekDay: {} },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: (s) => ({ texto: s, setMimeType() { return this; } }) },
    DriveApp: new Proxy({}, { get: () => () => { throw new Error('DriveApp no está disponible en el servidor'); } })
  };
  vm.createContext(ctx);
  for (const s of scripts()) s.runInContext(ctx);
  const salida = vm.runInContext('doPost', ctx)({ postData: { contents: e.cuerpo } });
  if (pendiente) throw pendiente;
  return { respuesta: JSON.parse(salida.texto), escrituras, cacheOps, propsOps, correos };
}

// Sustitutos de la capa de Drive (Store.gs): leen de la instantánea y acumulan las escrituras. Se cargan después de los .gs.
const OVERRIDES = `
readJson_ = function (path, fallback) {
  const t = Object.prototype.hasOwnProperty.call(__escrituras, path) ? __escrituras[path] : __docs[path];
  if (t === undefined || t === null) return fallback;
  try { return JSON.parse(t); } catch (_) { throw { code: 'STORAGE', message: 'Archivo corrupto: ' + path }; }
};
writeFile_ = function (path, obj) {
  const payload = JSON.stringify(obj);
  if (payload === undefined) throw { code: 'INTERNAL', message: 'No se puede serializar ' + path };
  __escrituras[path] = payload;
};
fileExists_ = function (path) { return Object.prototype.hasOwnProperty.call(__escrituras, path) ? __escrituras[path] !== null : __docs[path] !== undefined && __docs[path] !== null; };
findFile_ = function () { return null; };
invalidatePath_ = function () {};
withLock_ = function (fn) { return fn(); };
maybeBackup_ = function () { return null; };
listShards_ = function (dir) {
  const re = new RegExp('^' + dir + '/([0-9]{4}-[0-9]{2})[.]json$');
  const s = new Set();
  Object.keys(__docs).concat(Object.keys(__escrituras)).forEach((k) => { const m = re.exec(k); if (m && fileExists_(k)) s.add(m[1]); });
  return Array.from(s).sort();
};
`;

module.exports = { ejecutar, ReplayNeeded, formatDate, ARCHIVOS };
