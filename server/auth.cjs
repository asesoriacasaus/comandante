// Acceso con Face ID (passkeys / WebAuthn) para un solo dueño. Sin contraseñas, sin correo.
//  - Primera vez: un código de activación de un solo uso (lo genera el servidor y lo escribe en su registro, que solo ve el
//    dueño en Hostinger) permite crear la primera llave. Con sesión abierta se pueden añadir más dispositivos.
//  - Después: Face ID → sesión con cookie HttpOnly de 180 días.
'use strict';
const crypto = require('crypto');
const wa = require('@simplewebauthn/server');

const SESION_MS = 180 * 24 * 3600 * 1000;
const RETO_MS = 5 * 60 * 1000;
const CODIGO_MS = 48 * 3600 * 1000;
const MAX_FALLOS = 20;
const COOKIE = 'cmd_s';
const hash = (s) => crypto.createHash('sha256').update(String(s)).digest('hex');
const ahora = () => Date.now();

function crearAcceso({ store, rpID, origen, rpName = 'Comandante', log = console.log }) {
  const intentos = new Map();   // ip → { n, hasta }: límite de intentos del código de activación

  async function llaves() { return (await store.kvList('llave')).map((x) => JSON.parse(x.v)); }

  /** Si no hay código vigente, crea uno y lo escribe en el registro del servidor (lo ve solo el dueño en Hostinger). */
  async function prepararCodigo() {
    if (await store.kvGet('auth', 'codigo')) return null;
    const codigo = crypto.randomInt(0, 1e8).toString().padStart(8, '0').replace(/^(\d{4})(\d{4})$/, '$1-$2');
    await store.kvSet('auth', 'codigo', hash(codigo), ahora() + CODIGO_MS);
    log('Código de activación de Comandante (un solo uso, 48 h): ' + codigo);
    return codigo;
  }

  async function sesion(req) {
    const m = /(?:^|;\s*)cmd_s=([A-Za-z0-9_-]{20,})/.exec(req.headers.cookie || '');
    if (!m) return null;
    const v = await store.kvGet('sesion', hash(m[1]));
    return v ? JSON.parse(v) : null;
  }

  async function abrirSesion(res) {
    const token = crypto.randomBytes(32).toString('base64url');
    await store.kvSet('sesion', hash(token), JSON.stringify({ user: 1, desde: ahora() }), ahora() + SESION_MS);
    res.setHeader('Set-Cookie', COOKIE + '=' + token + '; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=' + Math.floor(SESION_MS / 1000));
  }

  function limitar(ip) {
    const r = intentos.get(ip) || { n: 0, hasta: 0 };
    if (r.hasta > ahora()) return false;
    r.n++; if (r.n >= 5) { r.hasta = ahora() + 15 * 60 * 1000; r.n = 0; }
    intentos.set(ip, r);
    return true;
  }

  /** ¿Es el código de activación (o el de traspaso, si `traspaso`)? Con límite de intentos por IP. */
  async function comprobarCodigo(codigo, ip, { traspaso = false } = {}) {
    if (!limitar(ip)) throw { status: 429, code: 'LOCKED', message: 'Demasiados intentos. Espera 15 minutos.' };
    const h = codigo ? hash(String(codigo).trim()) : '';
    const validos = [await store.kvGet('auth', 'codigo')];
    if (traspaso) validos.push(await store.kvGet('auth', 'traspaso'));
    if (!h || !validos.filter(Boolean).includes(h)) { await fallo(); throw { status: 401, code: 'AUTH', message: 'Código incorrecto o caducado' }; }
  }

  /** Fallos de código desde cualquier IP: al llegar a MAX_FALLOS se anulan los códigos vigentes (adivinar 1 de 100 millones
   *  en 20 intentos es imposible en la práctica). Un código nuevo solo aparece al reiniciar el servidor. */
  async function fallo() {
    const n = (Number(await store.kvGet('auth', 'fallos')) || 0) + 1;
    await store.kvSet('auth', 'fallos', String(n), ahora() + 24 * 3600 * 1000);
    if (n >= MAX_FALLOS) {
      await store.kvDel('auth', 'codigo'); await store.kvDel('auth', 'traspaso'); await store.kvDel('auth', 'fallos');
      log('Códigos anulados: ' + n + ' intentos fallidos. Se creará otro al reiniciar el servidor.');
    }
  }

  /** Entrada sin Face ID: el código de activación abre la sesión y deja de servir. */
  async function entrarConCodigo(req, res, { codigo } = {}, ip = '') {
    await comprobarCodigo(codigo, ip);
    await store.kvDel('auth', 'codigo');
    await abrirSesion(res);
    return { ok: true };
  }

  /** Código de traspaso (30 min) para que la app antigua mande aquí las claves. Solo con sesión abierta. */
  async function crearTraspaso() {
    const codigo = crypto.randomInt(0, 1e8).toString().padStart(8, '0').replace(/^(\d{4})(\d{4})$/, '$1-$2');
    await store.kvSet('auth', 'traspaso', hash(codigo), ahora() + 30 * 60 * 1000);
    return codigo;
  }

  async function estado(req) {
    return { registrado: (await llaves()).length > 0, sesion: !!(await sesion(req)) };
  }

  /** Opciones para crear una llave: con el código de activación (primera vez) o con la sesión abierta (otro dispositivo). */
  async function opcionesRegistro(req, { codigo } = {}, ip = '') {
    const s = await sesion(req);
    if (!s) {
      if (!limitar(ip)) throw { status: 429, code: 'LOCKED', message: 'Demasiados intentos. Espera 15 minutos.' };
      const guardado = await store.kvGet('auth', 'codigo');
      if (!guardado || !codigo || hash(String(codigo).trim()) !== guardado) { await fallo(); throw { status: 401, code: 'AUTH', message: 'Código de activación incorrecto o caducado' }; }
    }
    const existentes = await llaves();
    const op = await wa.generateRegistrationOptions({ rpName, rpID, userName: 'comandante', userDisplayName: 'Comandante',
      userID: Buffer.from('comandante-1'), attestationType: 'none',
      authenticatorSelection: { residentKey: 'required', userVerification: 'required' },
      excludeCredentials: existentes.map((c) => ({ id: c.id, transports: c.transports })) });
    await store.kvSet('reto', 'registro', JSON.stringify({ reto: op.challenge, conCodigo: !s }), ahora() + RETO_MS);
    return op;
  }

  async function verificarRegistro(req, res, { respuesta, nombre } = {}) {
    const r = JSON.parse((await store.kvGet('reto', 'registro')) || 'null');
    if (!r) throw { status: 400, code: 'AUTH', message: 'El intento ha caducado. Vuelve a empezar.' };
    if (!r.conCodigo && !(await sesion(req))) throw { status: 401, code: 'AUTH', message: 'Sesión caducada' };
    let v;
    try { v = await wa.verifyRegistrationResponse({ response: respuesta, expectedChallenge: r.reto, expectedOrigin: origen, expectedRPID: rpID, requireUserVerification: true }); }
    catch (err) { throw { status: 400, code: 'AUTH', message: 'No se pudo verificar Face ID: ' + (err && err.message) }; }
    if (!v.verified) throw { status: 400, code: 'AUTH', message: 'No se pudo verificar Face ID' };
    const c = v.registrationInfo.credential;
    await store.kvSet('llave', c.id, JSON.stringify({ id: c.id, clave: Buffer.from(c.publicKey).toString('base64url'), contador: c.counter,
      transports: c.transports || [], nombre: String(nombre || 'iPhone').slice(0, 40), creada: new Date().toISOString() }));
    await store.kvDel('reto', 'registro');
    if (r.conCodigo) await store.kvDel('auth', 'codigo');   // el código solo sirve una vez
    await abrirSesion(res);
    return { ok: true };
  }

  async function opcionesEntrada() {
    const op = await wa.generateAuthenticationOptions({ rpID, userVerification: 'required',
      allowCredentials: (await llaves()).map((c) => ({ id: c.id, transports: c.transports })) });
    await store.kvSet('reto', 'entrada', op.challenge, ahora() + RETO_MS);
    return op;
  }

  async function verificarEntrada(req, res, { respuesta } = {}) {
    const reto = await store.kvGet('reto', 'entrada');
    if (!reto) throw { status: 400, code: 'AUTH', message: 'El intento ha caducado. Vuelve a probar.' };
    const guardada = await store.kvGet('llave', respuesta && respuesta.id);
    if (!guardada) throw { status: 401, code: 'AUTH', message: 'Este dispositivo no tiene acceso' };
    const c = JSON.parse(guardada);
    let v;
    try {
      v = await wa.verifyAuthenticationResponse({ response: respuesta, expectedChallenge: reto, expectedOrigin: origen, expectedRPID: rpID, requireUserVerification: true,
        credential: { id: c.id, publicKey: Buffer.from(c.clave, 'base64url'), counter: c.contador, transports: c.transports } });
    } catch (err) { throw { status: 401, code: 'AUTH', message: 'No se pudo verificar Face ID: ' + (err && err.message) }; }
    if (!v.verified) throw { status: 401, code: 'AUTH', message: 'No se pudo verificar Face ID' };
    c.contador = v.authenticationInfo.newCounter;
    c.usada = new Date().toISOString();
    await store.kvSet('llave', c.id, JSON.stringify(c));
    await store.kvDel('reto', 'entrada');
    await abrirSesion(res);
    return { ok: true };
  }

  async function salir(req, res) {
    const m = /(?:^|;\s*)cmd_s=([A-Za-z0-9_-]{20,})/.exec(req.headers.cookie || '');
    if (m) await store.kvDel('sesion', hash(m[1]));
    res.setHeader('Set-Cookie', COOKIE + '=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0');
    return { ok: true };
  }

  return { prepararCodigo, comprobarCodigo, entrarConCodigo, crearTraspaso, sesion, estado, opcionesRegistro, verificarRegistro, opcionesEntrada, verificarEntrada, salir, llaves };
}

module.exports = { crearAcceso };
