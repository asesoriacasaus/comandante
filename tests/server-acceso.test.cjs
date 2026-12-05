// Acceso con Face ID: código de activación de un solo uso, límite de intentos, sesión y salida. La verificación de
// Face ID (WebAuthn) la hace la librería; se prueba de principio a fin con un autenticador virtual fuera de CI.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { crearAcceso } = require('../server/auth.cjs');
const { memoria } = require('../server/store.cjs');

const req = (cookie = '') => ({ headers: { cookie } });
const res = () => { const r = { h: {} }; r.setHeader = (k, v) => { r.h[k] = v; }; return r; };

test('primera vez: crea un código, solo lo escribe en el registro y una sola vez', async () => {
  const lineas = [];
  const a = crearAcceso({ store: memoria(), rpID: 'localhost', origen: 'http://localhost', log: (l) => lineas.push(l) });
  const codigo = await a.prepararCodigo();
  assert.match(codigo, /^\d{4}-\d{4}$/);
  assert.equal(await a.prepararCodigo(), null, 'no se regenera mientras siga vigente');
  assert.equal(lineas.length, 1);
  assert.deepEqual(await a.estado(req()), { registrado: false, sesion: false });
});

test('código incorrecto: rechazado; a los 5 intentos, bloqueado 15 minutos', async () => {
  const a = crearAcceso({ store: memoria(), rpID: 'localhost', origen: 'http://localhost', log: () => {} });
  const bueno = await a.prepararCodigo();
  for (let i = 0; i < 4; i++) await assert.rejects(a.opcionesRegistro(req(), { codigo: '0000-0000' }, '1.2.3.4'), { message: /incorrecto/ });
  await assert.rejects(a.opcionesRegistro(req(), { codigo: '0000-0000' }, '1.2.3.4'), { message: /incorrecto/ });
  await assert.rejects(a.opcionesRegistro(req(), { codigo: bueno }, '1.2.3.4'), { message: /Demasiados intentos/ });
  const op = await a.opcionesRegistro(req(), { codigo: bueno }, '5.6.7.8');
  assert.ok(op.challenge && op.rp.id === 'localhost');
});

test('sin código ni sesión no se puede añadir una llave; sin sesión no hay acceso', async () => {
  const a = crearAcceso({ store: memoria(), rpID: 'localhost', origen: 'http://localhost', log: () => {} });
  await a.prepararCodigo();
  await assert.rejects(a.opcionesRegistro(req(), {}, '9.9.9.9'), { message: /incorrecto/ });
  assert.equal(await a.sesion(req('cmd_s=inventada_inventada_inventada')), null);
  const r = res(); await a.salir(req(), r);
  assert.match(r.h['Set-Cookie'], /Max-Age=0/);
});
