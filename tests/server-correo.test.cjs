// Correos del servidor: el semanal el domingo desde las 19:00 (Madrid) y el aviso cada mañana, una sola vez cada uno,
// solo con el buzón configurado; la lógica es la de Apps Script.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { memoria } = require('../server/store.cjs');
const { atender } = require('../server/api.cjs');
const { revisarTareas, enviar } = require('../server/correo.cjs');

const PROPS = { GEMINI_API_KEY: 'x', GEMINI_MODEL_FAST: 'a', GEMINI_MODEL_SMART: 'b', CORREO_DE: 'buzon@ejemplo.test', CORREO_CLAVE: 'secreta' };
const transporte = () => { const t = { enviados: [] }; t.sendMail = async (m) => { t.enviados.push(m); }; return t; };
// Sin IA: el mensaje semanal cae al texto neutro si la llamada falla.
const sinIa = (o) => atender(Object.assign({}, o, { fetch: async () => ({ status: 500, text: async () => '' }) }));

test('domingo 19:30 en Madrid: se manda el semanal una sola vez; sin buzón, nada', async () => {
  const store = memoria();
  const ahora = Date.parse('2026-12-06T18:30:00Z');   // domingo 19:30 en Madrid
  const t = transporte();
  const h1 = await revisarTareas({ store, atender: sinIa, propsDe: async () => PROPS, ahora, transporte: t });
  assert.ok(h1.includes('weekly.review:1'), JSON.stringify(h1));
  assert.match(t.enviados[0].subject, /./);
  assert.equal(t.enviados[0].to, 'buzon@ejemplo.test');
  assert.equal(t.enviados[0].from.address, 'buzon@ejemplo.test');
  const h2 = await revisarTareas({ store, atender: sinIa, propsDe: async () => PROPS, ahora: ahora + 600000, transporte: t });
  assert.deepEqual(h2, []);
  const otro = memoria();
  assert.deepEqual(await revisarTareas({ store: otro, atender: sinIa, propsDe: async () => ({}), ahora, transporte: t }), []);
});

test('sábado por la tarde: no toca el semanal', async () => {
  const h = await revisarTareas({ store: memoria(), atender: sinIa, propsDe: async () => PROPS, ahora: Date.parse('2026-12-05T18:30:00Z'), transporte: transporte() });
  assert.ok(!h.some((x) => x.startsWith('weekly.review')));
});

test('enviar: destino por defecto el propio buzón, o CORREO_PARA', async () => {
  const t = transporte();
  await enviar(Object.assign({}, PROPS, { CORREO_PARA: 'yo@ejemplo.test' }), [{ subject: 'Hola', body: 'x' }], t);
  assert.equal(t.enviados[0].to, 'yo@ejemplo.test');
});
