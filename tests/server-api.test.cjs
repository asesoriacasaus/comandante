// El servidor Node ejecuta la misma lógica de Apps Script: misma respuesta, datos en el almacén, llamadas a la IA
// "reproducidas" y concurrencia segura. Con el almacén en memoria: no necesita MySQL.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { atender } = require('../server/api.cjs');
const { memoria } = require('../server/store.cjs');
const { formatDate } = require('../server/runtime.cjs');

const PROPS = { GEMINI_API_KEY: 'x', GEMINI_MODEL_FAST: 'modelo-rapido', GEMINI_MODEL_SMART: 'modelo-listo' };
const llamar = (store, action, payload, extra = {}) => atender(Object.assign({ store, user: 1, envelope: { action, payload }, props: PROPS, reloj: () => Date.parse('2026-12-05T10:00:00Z') }, extra));

test('ping responde como en Apps Script', async () => {
  const { respuesta } = await llamar(memoria(), 'ping', {});
  assert.equal(respuesta.ok, true);
  assert.equal(respuesta.action, 'ping');
  assert.ok(respuesta.data.version);
});

test('acción desconocida y errores con la misma forma', async () => {
  const { respuesta } = await llamar(memoria(), 'no.existe', {});
  assert.deepEqual(respuesta.error.code, 'VALIDATION');
});

test('ajustes: se guardan en el almacén y se leen después', async () => {
  const store = memoria();
  const a = (await llamar(store, 'settings.get', {})).respuesta;
  assert.equal(a.ok, true);
  const b = (await llamar(store, 'settings.update', { patch: { training: { secPerRep: 6 } } })).respuesta;
  assert.equal(b.ok, true, JSON.stringify(b.error));
  const c = (await llamar(store, 'settings.get', {})).respuesta;
  assert.equal(c.data.training.secPerRep, 6);
  assert.ok([...store._filas.keys()].includes('1|settings.json'));
});

test('llamada a la IA: se hace de verdad fuera de la lógica y se repite la ejecución con la respuesta grabada', async () => {
  const peticiones = [];
  const fetch = async (url, init) => {
    peticiones.push({ url, body: JSON.parse(init.body) });
    return { status: 200, text: async () => JSON.stringify({ candidates: [{ content: { parts: [{ text: '{"ok":true}' }] } }] }) };
  };
  const { respuesta } = await llamar(memoria(), 'ping.ai', {}, { fetch });
  assert.equal(respuesta.ok, true, JSON.stringify(respuesta.error));
  assert.equal(respuesta.data.model, 'modelo-rapido');
  assert.equal(peticiones.length, 1, 'una sola llamada real');
  assert.match(peticiones[0].url, /modelo-rapido:generateContent/);
});

test('la IA devuelve 429: reintenta una vez como en Apps Script', async () => {
  let n = 0;
  const fetch = async () => { n++; return n === 1 ? { status: 429, text: async () => '' } : { status: 200, text: async () => JSON.stringify({ candidates: [{ content: { parts: [{ text: '{"ok":true}' }] } }] }) }; };
  const { respuesta } = await llamar(memoria(), 'ping.ai', {}, { fetch });
  assert.equal(respuesta.ok, true, JSON.stringify(respuesta.error));
  assert.equal(n, 2);
});

test('dos escrituras a la vez en el mismo archivo: ninguna se pierde (conflicto y repetición)', async () => {
  const store = memoria();
  const comida = (id) => ({ entity: 'meal', record: { id, date: '2026-12-05', mealType: 'lunch', time: '14:00', source: 'text',
    items: [{ name: 'Lentejas', quantity: 300, unit: 'g', kcal: 400, proteinG: 25, carbsG: 50, fatG: 8 }] } });
  const [a, b] = await Promise.all([llamar(store, 'commit', comida('m_20261205_1400_aaaa')), llamar(store, 'commit', comida('m_20261205_1400_bbbb'))]);
  assert.equal(a.respuesta.ok, true, JSON.stringify(a.respuesta.error));
  assert.equal(b.respuesta.ok, true, JSON.stringify(b.respuesta.error));
  const meses = JSON.parse(store._filas.get('1|meals/2026-12.json').content);
  assert.deepEqual(meses.map((m) => m.id).sort(), ['m_20261205_1400_aaaa', 'm_20261205_1400_bbbb']);
});

test('fecha de Madrid cerca de la medianoche: el 5 a las 23:30 UTC ya es día 6 en Madrid', () => {
  const d = new Date('2026-12-05T23:30:00Z');
  assert.equal(formatDate(d, 'Europe/Madrid', 'yyyy-MM-dd'), '2026-12-06');
  assert.equal(formatDate(d, 'Europe/Madrid', 'HHmm'), '0030');
  assert.equal(formatDate(d, 'Europe/Madrid', 'XXX'), '+01:00');
  assert.equal(formatDate(new Date('2026-07-01T12:00:00Z'), 'Europe/Madrid', 'XXX'), '+02:00');
  assert.equal(formatDate(d, 'UTC', 'yyyy-MM-dd'), '2026-12-05');
});

test('exportar e importar: los datos de Drive se pueden copiar al servidor nuevo', async () => {
  const origen = memoria();
  await llamar(origen, 'commit', { entity: 'meal', record: { id: 'm_20261205_1400_cccc', date: '2026-12-05', mealType: 'lunch', time: '14:00', source: 'text',
    items: [{ name: 'Arroz', quantity: 200, unit: 'g', kcal: 260, proteinG: 5, carbsG: 56, fatG: 1 }] } });
  const exp = (await llamar(origen, 'export.all', {})).respuesta;
  assert.equal(exp.ok, true, JSON.stringify(exp.error));
  const destino = memoria();
  const imp = (await llamar(destino, 'import.all', { data: exp.data })).respuesta;
  assert.equal(imp.ok, true, JSON.stringify(imp.error));
  assert.equal(JSON.parse(destino._filas.get('1|meals/2026-12.json').content)[0].id, 'm_20261205_1400_cccc');
});

test('tope diario de IA: al llegar al límite no se llama a Gemini', async () => {
  const { LIMITE_IA_DIA } = require('../server/api.cjs');
  const store = memoria();
  await store.kvSet('ia', '2026-12-05', String(LIMITE_IA_DIA));
  let n = 0;
  const fetch = async () => { n++; return { status: 200, text: async () => '{}' }; };
  const { respuesta } = await llamar(store, 'ping.ai', {}, { fetch });
  assert.equal(respuesta.error.code, 'AI_LIMIT');
  assert.equal(n, 0);
});

test('cómo me siento: se guarda por día, se une, se lista y entra en la exportación', async () => {
  const store = memoria();
  const r1 = (await llamar(store, 'bienestar.save', { record: { date: '2026-12-05', energy: 2, sleep: { hours: 5.5, source: 'manual' }, pains: [{ zone: 'Rodilla', level: 1 }] } })).respuesta;
  assert.equal(r1.ok, true, JSON.stringify(r1.error));
  assert.ok(r1.data.aviso && r1.data.aviso.includes('dormido poco'));
  const r2 = (await llamar(store, 'bienestar.save', { record: { date: '2026-12-05', bloating: 2 } })).respuesta;
  assert.equal(r2.data.record.energy, 2);
  assert.equal(r2.data.record.bloating, 2);
  const mal = (await llamar(store, 'bienestar.save', { record: { date: '2026-12-09', energy: 3 } })).respuesta;
  assert.equal(mal.error.code, 'VALIDATION');
  const l = (await llamar(store, 'bienestar.list', {})).respuesta;
  assert.equal(l.data.records.length, 1);
  assert.equal(l.data.today.bloating, 2);
  assert.equal(l.data.resumen.bloatDays, 1);
  assert.ok([...store._filas.keys()].includes('1|bienestar/2026-12.json'));
  const e = (await llamar(store, 'export.all', {})).respuesta;
  assert.equal(e.data.bienestar['2026-12'].length, 1);
  const store2 = memoria();
  const i = (await llamar(store2, 'import.all', { data: e.data })).respuesta;
  assert.equal(i.ok, true, JSON.stringify(i.error));
  assert.equal(i.data.bienestar, 1);
});

test('pantallazo del sueño: la IA lee los datos, se descarta lo imposible y no se guarda nada', async () => {
  const respuesta = (texto) => async (url, init) => {
    const body = JSON.parse(init.body);
    assert.ok(JSON.stringify(body.contents).includes('inlineData'));
    return { status: 200, text: async () => JSON.stringify({ candidates: [{ content: { parts: [{ text: texto }] } }] }) };
  };
  const store = memoria();
  const img = Buffer.from('imagen de prueba del sueño').toString('base64');
  const r = (await llamar(store, 'bienestar.sleepImage', { mime: 'image/jpeg', data: img },
    { fetch: respuesta('{"kind":"sleep","hours":7.5,"deepMin":80,"awakeMin":9999,"date":null}') })).respuesta;
  assert.equal(r.ok, true, JSON.stringify(r.error));
  assert.equal(r.data.sleep.source, 'pantallazo');
  assert.equal(r.data.sleep.hours, 7.5);
  assert.deepEqual(r.data.rejected, ['awakeMin']);
  assert.ok(![...store._filas.keys()].some((k) => k.includes('bienestar')));
  const img2 = Buffer.from('otra imagen que no es de sueño').toString('base64');
  const otra = (await llamar(store, 'bienestar.sleepImage', { mime: 'image/jpeg', data: img2 }, { fetch: respuesta('{"kind":"other"}') })).respuesta;
  assert.equal(otra.error.code, 'VALIDATION');
});

test('pregúntale al Comandante: cruza todos los datos, guarda el historial y sin IA da los datos', async () => {
  const store = memoria();
  await llamar(store, 'bienestar.save', { record: { date: '2026-12-05', energy: 2, sleep: { hours: 5 } } });
  let enviado = null;
  const fetch = async (url, init) => {
    enviado = JSON.parse(init.body);
    return { status: 200, text: async () => JSON.stringify({ candidates: [{ content: { parts: [{ text: '{"respuesta":"Vas cansado.","puntos":["Acuéstate antes"]}' }] } }] }) };
  };
  const r = (await llamar(store, 'estado.preguntar', { pregunta: '¿Por qué estoy cansado?' }, { fetch })).respuesta;
  assert.equal(r.ok, true, JSON.stringify(r.error));
  assert.equal(r.data.respuesta, 'Vas cansado.');
  assert.equal(r.data.fuente, 'ia');
  const texto = JSON.stringify(enviado.contents);
  assert.ok(texto.includes('Por qué estoy cansado') && texto.includes('horasDeSuenoMedias') && texto.includes('comidaHastaAhora'));
  const h = (await llamar(store, 'estado.historial', {})).respuesta;
  assert.equal(h.data.historial.length, 1);
  assert.equal(h.data.historial[0].pregunta, '¿Por qué estoy cansado?');
  const fallo = async () => ({ status: 500, text: async () => '' });
  const n = (await llamar(store, 'estado.preguntar', {}, { fetch: fallo })).respuesta;
  assert.equal(n.ok, true, JSON.stringify(n.error));
  assert.equal(n.data.fuente, 'neutral');
  assert.ok(n.data.puntos.length >= 3);
  assert.equal((await llamar(store, 'estado.historial', {})).respuesta.data.historial.length, 1, 'lo neutro no se guarda');
  const larga = (await llamar(store, 'estado.preguntar', { pregunta: 'x'.repeat(301) })).respuesta;
  assert.equal(larga.error.code, 'VALIDATION');
});
