// Servidor de Comandante en Hostinger: la PWA y la API en el mismo dominio (elcomandante.eu).
// Fase 1: sirve la app y /api/health. La API de datos queda cerrada hasta que exista la entrada con código por correo:
// así nadie puede usar la cuota de Gemini ni leer datos mientras tanto (ver PLAN.md, sección 18).
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const { memoria, mysql } = require('./store.cjs');
const { atender } = require('./api.cjs');

const API_ACTIVA = false;   // se activa en la fase de la entrada con código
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
    // El service worker y el HTML nunca de caché: así el iPhone recibe siempre la versión nueva.
    const cache = ext === '.html' || ruta === '/sw.js' ? 'no-cache' : 'public, max-age=3600';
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
    if (url.pathname === '/api/health') {
      let db = 'sin configurar';
      try { const s = await almacen(); db = s.tipo === 'mysql' ? 'ok' : 'memoria'; } catch (err) { db = 'error'; console.error('db', err && err.code); }
      return json(res, 200, { ok: true, version: VERSION, db, api: API_ACTIVA ? 'activa' : 'pendiente de la entrada con código' });
    }
    if (url.pathname === '/api') {
      if (req.method !== 'POST') return json(res, 405, { ok: false, error: { code: 'VALIDATION', message: 'Usa POST' } });
      if (!API_ACTIVA) return json(res, 503, { ok: false, error: { code: 'NOT_READY', message: 'El servidor nuevo aún no está activado' } });
      const sobre = JSON.parse(await leerCuerpo(req));
      const { respuesta } = await atender({ store: await almacen(), user: 1, envelope: sobre, props: process.env });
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
const PUERTO = Number(process.env.PORT) || 3000;
servidor.listen(PUERTO, () => console.log('Comandante escuchando en ' + PUERTO + ' · ' + VERSION));
module.exports = { servidor };
