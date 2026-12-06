// Traspaso de los archivos de Drive al servidor nuevo: se guardan tal cual, las listas con id se unen, se descartan
// rutas raras y copias, y la app los ve después (misma lógica que en Apps Script).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { memoria } = require('../server/store.cjs');
const { importarDocs } = require('../server/traspaso.cjs');
const { atender } = require('../server/api.cjs');

const PROPS = { GEMINI_API_KEY: 'x', GEMINI_MODEL_FAST: 'a', GEMINI_MODEL_SMART: 'b' };
const llamar = (store, action, payload) => atender({ store, user: 1, envelope: { action, payload }, props: PROPS, reloj: () => Date.parse('2026-12-06T10:00:00Z') });
const comida = (id, nombre) => ({ id, date: '2026-12-05', mealType: 'lunch', time: '14:00', source: 'text',
  items: [{ name: nombre, quantity: 200, unit: 'g', kcal: 260, proteinG: 5, carbsG: 56, fatG: 1 }] });

test('copia los archivos, une las listas con id y la app los ve', async () => {
  const store = memoria();
  await llamar(store, 'commit', { entity: 'meal', record: comida('m_20261205_1400_nuev', 'Lentejas') });
  const docs = {
    'meals/2026-12.json': JSON.stringify([comida('m_20261205_1400_vieja', 'Arroz')]),
    'meals/2026-11.json': JSON.stringify([Object.assign(comida('m_20261105_1400_nov1', 'Pasta'), { date: '2026-11-05' })]),
    'body.json': JSON.stringify([{ date: '2026-11-01', weightKg: 80 }]),
    'backups/2026-12-01.json': '{}', '../fuera.json': '{}', 'roto.json': '{no es json',
  };
  const r = await importarDocs(store, 1, docs);
  assert.deepEqual([r.documentos, r.unidos], [3, 1]);
  const dic = JSON.parse(store._filas.get('1|meals/2026-12.json').content).map((m) => m.id).sort();
  assert.deepEqual(dic, ['m_20261205_1400_nuev', 'm_20261205_1400_vieja']);
  assert.ok(!store._filas.has('1|backups/2026-12-01.json'));
  const exp = (await llamar(store, 'export.all', {})).respuesta;
  assert.equal(exp.ok, true, JSON.stringify(exp.error));
  assert.equal(exp.data.meals['2026-11'].length, 1);
  assert.equal(exp.data.body.length, 1);
});
