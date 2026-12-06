// Servidor de Comandante en Hostinger: la PWA y la API en el mismo dominio (elcomandante.eu).
// La API de datos solo responde con la sesión abierta con Face ID (server/auth.cjs): sin ella nadie puede leer datos
// ni gastar la cuota de Gemini (ver PLAN.md, sección 18).
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const { memoria, mysql } = require('./store.cjs');
const { atender } = require('./api.cjs');
const { crearAcceso } = require('./auth.cjs');
const { importarDocs } = require('./traspaso.cjs');
const { enviar: enviarCorreos, revisarTareas, buzon } = require('./correo.cjs');

const RP_ID = process.env.COMANDANTE_RPID || 'elcomandante.eu';
const ORIGEN = process.env.COMANDANTE_ORIGEN || 'https://elcomandante.eu';
// Ajustes del servidor que antes vivían en las Propiedades del script de Apps Script. Se guardan en la base de datos.
const AJUSTES_SERVIDOR = ['GEMINI_API_KEY', 'GEMINI_MODEL_FAST', 'GEMINI_MODEL_SMART', 'GEMINI_MODEL_CLIP', 'PERSONA_PROMPT',
  'CORREO_DE', 'CORREO_CLAVE', 'CORREO_PARA'];
const propsEntorno = () => Object.fromEntries(AJUSTES_SERVIDOR.filter((k) => process.env[k]).map((k) => [k, process.env[k]]));
/** Ajustes efectivos de un usuario: los del entorno y, por encima, los guardados en la base de datos. */
async function propsDe(user) { return Object.assign(propsEntorno(), (await (await almacen()).cargar(user)).props); }
let acceso = null;
const PUBLICO = path.join(__dirname, 'public');
const VERSION = (() => { try { return fs.readFileSync(path.join(PUBLICO, 'BUILD'), 'utf8').trim(); } catch (_) { return 'dev'; } })();
const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json',
  '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8' };
const SEGURIDAD = { 'Strict-Transport-Security': 'max-age=31536000', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer',
  'Permissions-Policy': 'camera=(self), microphone=(self), geolocation=()' };

let store = null;
async function almacen() {
  if (store) return store;
  if (!process.env.DATABASE_URL) { store = memoria(); store.tipo = 'memoria'; return store; }
  const mysql2 = require('mysql2/promise');
  store = mysql(mysql2.createPool({ uri: process.env.DATABASE_URL, connectionLimit: 5, charset: 'utf8mb4', supportBigNumbers: true }));
  store.tipo = 'mysql';
  await store.preparar();
  return store;
}
async function accesos() {
  if (acceso) return acceso;
  acceso = crearAcceso({ store: await almacen(), rpID: RP_ID, origen: ORIGEN });
  return acceso;
}
const ip = (req) => String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();

function enviar(res, status, cuerpo, cabeceras = {}) {
  res.writeHead(status, Object.assign({}, SEGURIDAD, cabeceras));
  res.end(cuerpo);
}
const json = (res, status, obj) => enviar(res, status, JSON.stringify(obj), { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });

function estatico(req, res) {
  let ruta = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (ruta === '/') ruta = '/index.html';
  const archivo = path.normalize(path.join(PUBLICO, ruta));
  if (!archivo.startsWith(PUBLICO + path.sep)) return enviar(res, 403, 'Prohibido');
  fs.readFile(archivo, (err, datos) => {
    if (err) return enviar(res, 404, 'No encontrado', { 'Content-Type': 'text/plain; charset=utf-8' });
    const ext = path.extname(archivo);
    // La app ya se guarda en el móvil con el service worker: aquí siempre se revalida para no servir versiones viejas.
    const cache = ruta.startsWith('/icons/') ? 'public, max-age=86400' : 'no-cache';
    enviar(res, 200, datos, { 'Content-Type': TIPOS[ext] || 'application/octet-stream', 'Cache-Control': cache });
  });
}

function leerCuerpo(req, max = 7 * 1024 * 1024) {
  return new Promise((ok, mal) => {
    let n = 0; const trozos = [];
    req.on('data', (c) => { n += c.length; if (n > max) { mal(Object.assign(new Error('grande'), { code: 'TOO_LARGE' })); req.destroy(); } else trozos.push(c); });
    req.on('end', () => ok(Buffer.concat(trozos).toString('utf8')));
    req.on('error', mal);
  });
}

const servidor = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://x');
    if (req.headers.host && /^www\./i.test(req.headers.host)) return enviar(res, 301, '', { Location: ORIGEN + req.url });
    if (url.pathname === '/api/health') {
      let db = 'sin configurar';
      try { const s = await almacen(); db = s.tipo === 'mysql' ? 'ok' : 'memoria'; } catch (err) { db = 'error'; console.error('db', err && err.code); }
      return json(res, 200, { ok: true, version: VERSION, db });
    }
    if (url.pathname === '/api/acceso/datos' && req.method === 'POST') return rutaDatos(req, res);
    if (url.pathname.startsWith('/api/acceso/')) return rutasAcceso(req, res, url.pathname.slice('/api/acceso/'.length));
    if (url.pathname === '/api/servidor') return rutasServidor(req, res);
    if (url.pathname === '/api/servidor/correo-prueba' && req.method === 'POST') {
      const s = await (await accesos()).sesion(req);
      if (!s) return json(res, 401, { ok: false, error: { code: 'AUTH', message: 'Entra primero' } });
      const p = await propsDe(s.user);
      if (!buzon(p)) return json(res, 400, { ok: false, error: { code: 'VALIDATION', message: 'Falta el buzón o su contraseña' } });
      try {
        await enviarCorreos(p, [{ subject: 'Prueba de Comandante', body: 'El correo del servidor funciona. Los domingos desde las 19:00 recibirás aquí el balance semanal.' }]);
        return json(res, 200, { ok: true, para: buzon(p).para });
      } catch (err) {
        console.error('correo', err && (err.code || err.message));
        return json(res, 200, { ok: false, error: { code: 'MAIL', message: 'No se pudo enviar: ' + String((err && (err.response || err.code || err.message)) || 'error').slice(0, 160) } });
      }
    }
    if (url.pathname === '/api/servidor/traspaso' && req.method === 'POST') {
      const s = await (await accesos()).sesion(req);
      if (!s) return json(res, 401, { ok: false, error: { code: 'AUTH', message: 'Entra primero' } });
      return json(res, 200, { ok: true, codigo: await (await accesos()).crearTraspaso() });
    }
    if (url.pathname === '/api') {
      if (req.method !== 'POST') return json(res, 405, { ok: false, error: { code: 'VALIDATION', message: 'Usa POST' } });
      const s = await (await accesos()).sesion(req);
      if (!s) return json(res, 401, { ok: false, error: { code: 'AUTH', message: 'Entra en Comandante' } });
      const sobre = JSON.parse(await leerCuerpo(req));
      const props = propsEntorno();
      const b = buzon(await propsDe(s.user));
      const { respuesta, correos } = await atender({ store: await almacen(), user: s.user, envelope: sobre, props, email: b ? b.para : '' });
      // Correos que pidió la lógica (por ejemplo, "Enviar ahora" del semanal).
      if (correos && correos.length) {
        try { await enviarCorreos(await propsDe(s.user), correos); }
        catch (err) {
          console.error('correo', err && (err.code || err.message));
          return json(res, 200, { ok: false, error: { code: 'MAIL', message: 'Hecho, pero no se pudo enviar el correo. Revisa el buzón en Ajustes.' } });
        }
      }
      return json(res, 200, respuesta);
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') return enviar(res, 405, 'Método no permitido');
    return estatico(req, res);
  } catch (err) {
    console.error('peticion', err && (err.code || err.message));
    if (!res.headersSent) json(res, 500, { ok: false, error: { code: 'INTERNAL', message: 'Error interno' } });
  }
});

// Hostinger arranca este archivo directamente y exige que llame a listen() sin condiciones.
async function rutasAcceso(req, res, ruta) {
  const a = await accesos();
  try {
    if (ruta === 'estado' && req.method === 'GET') return json(res, 200, Object.assign({ ok: true }, await a.estado(req)));
    if (req.method !== 'POST') return json(res, 405, { ok: false, error: { code: 'VALIDATION', message: 'Usa POST' } });
    const cuerpo = JSON.parse((await leerCuerpo(req, 64 * 1024)) || '{}');
    if (ruta === 'registro/opciones') return json(res, 200, { ok: true, opciones: await a.opcionesRegistro(req, cuerpo, ip(req)) });
    if (ruta === 'registro/verificar') return json(res, 200, await a.verificarRegistro(req, res, cuerpo));
    if (ruta === 'entrada/opciones') return json(res, 200, { ok: true, opciones: await a.opcionesEntrada() });
    if (ruta === 'entrada/verificar') return json(res, 200, await a.verificarEntrada(req, res, cuerpo));
    if (ruta === 'salir') return json(res, 200, await a.salir(req, res));
    if (ruta === 'codigo') return json(res, 200, await a.entrarConCodigo(req, res, cuerpo, ip(req)));
    // La app antigua (Apps Script) manda aquí sus claves con el código de activación o el de traspaso. No se devuelven.
    if (ruta === 'ajustes') {
      await a.comprobarCodigo(cuerpo.codigo, ip(req), { traspaso: true });
      const guardados = await guardarAjustes(1, cuerpo.ajustes);
      return json(res, 200, { ok: true, guardados });
    }
    return json(res, 404, { ok: false, error: { code: 'VALIDATION', message: 'Ruta desconocida' } });
  } catch (err) {
    if (err && err.status) return json(res, err.status, { ok: false, error: { code: err.code, message: err.message } });
    throw err;
  }
}

/** La app antigua manda aquí todos sus datos de Drive con el código de traspaso (o el de activación). */
async function rutaDatos(req, res) {
  try {
    const cuerpo = JSON.parse((await leerCuerpo(req, 40 * 1024 * 1024)) || '{}');
    await (await accesos()).comprobarCodigo(cuerpo.codigo, ip(req), { traspaso: true });
    return json(res, 200, await importarDocs(await almacen(), 1, cuerpo.docs));
  } catch (err) {
    if (err && err.status) return json(res, err.status, { ok: false, error: { code: err.code, message: err.message } });
    if (err && err.code === 'TOO_LARGE') return json(res, 413, { ok: false, error: { code: 'TOO_LARGE', message: 'Demasiados datos de una vez' } });
    throw err;
  }
}

/** Guarda solo los ajustes conocidos y no vacíos. Devuelve sus nombres (nunca los valores). */
async function guardarAjustes(user, cambios) {
  const store = await almacen();
  const hechos = [];
  for (const k of AJUSTES_SERVIDOR) {
    if (cambios && typeof cambios[k] === 'string' && cambios[k].trim()) { await store.setProp(user, k, cambios[k].trim().slice(0, 20000)); hechos.push(k); }
  }
  return hechos;
}

/** Ajustes del servidor (clave y modelos de Gemini, persona). Con sesión. La clave nunca se devuelve. */
async function rutasServidor(req, res) {
  const s = await (await accesos()).sesion(req);
  if (!s) return json(res, 401, { ok: false, error: { code: 'AUTH', message: 'Entra en Comandante' } });
  const store = await almacen();
  if (req.method === 'POST') {
    await guardarAjustes(s.user, JSON.parse((await leerCuerpo(req, 64 * 1024)) || '{}'));
  }
  const p = (await store.cargar(s.user)).props;
  const valor = (k) => p[k] || process.env[k] || '';
  return json(res, 200, { ok: true, claveGemini: !!valor('GEMINI_API_KEY'), GEMINI_MODEL_FAST: valor('GEMINI_MODEL_FAST'),
    GEMINI_MODEL_SMART: valor('GEMINI_MODEL_SMART'), GEMINI_MODEL_CLIP: valor('GEMINI_MODEL_CLIP'), PERSONA_PROMPT: valor('PERSONA_PROMPT'),
    claveCorreo: !!valor('CORREO_CLAVE'), CORREO_DE: valor('CORREO_DE'), CORREO_PARA: valor('CORREO_PARA') });
}

const PUERTO = Number(process.env.PORT) || 3000;
servidor.listen(PUERTO, () => {
  console.log('Comandante escuchando en ' + PUERTO + ' · ' + VERSION);
  // Primera vez (sin ninguna llave): código de activación de un solo uso en el registro del servidor.
  accesos().then((a) => a.prepararCodigo()).catch((err) => console.error('acceso', err && (err.code || err.message)));
  // Correos programados (semanal y aviso): se mira cada 10 minutos; el cron de Hostinger mantiene vivo el proceso.
  const tareas = () => almacen().then((st) => revisarTareas({ store: st, atender, propsDe: () => propsDe(1) }))
    .then((h) => { if (h.length) console.log('tareas: ' + h.join(', ')); })
    .catch((err) => console.error('tareas', err && (err.code || err.message)));
  setTimeout(tareas, 30 * 1000).unref();
  setInterval(tareas, 10 * 60 * 1000).unref();
});
module.exports = { servidor };
