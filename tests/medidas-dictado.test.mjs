import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { leerMedidas, aMedidas, sospechosas, RANGOS } from '../js/lib/medidas-dictado.js';

test('cifras del dictado del iPhone, con lados y peso', () => {
  const r = leerMedidas('Cintura 99,5, bíceps derecho 38, izquierdo 37.5, muslo izquierdo 62. Peso 84,2 kilos');
  assert.equal(r.completo, true);
  assert.deepEqual(r.items, [{ part: 'waist', side: null, valueCm: 99.5 }, { part: 'arm', side: 'right', valueCm: 38 }, { part: 'arm', side: 'left', valueCm: 37.5 }, { part: 'thigh', side: 'left', valueCm: 62 }]);
  assert.equal(r.weightKg, 84.2);
  assert.deepEqual(aMedidas(r).measurements, { waist: 99.5, armR: 38, armL: 37.5, thighL: 62 });
});

test('números en palabras', () => {
  const r = leerMedidas('cintura noventa y nueve coma cinco, gemelo derecho treinta y ocho, cuello cuarenta y uno, cadera ciento dos');
  assert.deepEqual(r.items.map((x) => x.valueCm), [99.5, 38, 41, 102]);
  assert.equal(leerMedidas('pecho ciento cinco coma veinticinco').items[0].valueCm, 105.3);
});

test('los dos lados, sin lado y fuera de rango', () => {
  const a = aMedidas(leerMedidas('antebrazo los dos 30'));
  assert.deepEqual(a.measurements, { forearmL: 30, forearmR: 30 });
  const b = aMedidas(leerMedidas('bíceps 38, cintura 9,5'));
  assert.deepEqual(b.rejected.map((x) => x.reason), ['missing_side', 'out_of_range']);
});

test('lo que no entiende queda en sobrantes y no se da por completo', () => {
  const r = leerMedidas('cintura 99 y la muñeca 17');
  assert.equal(r.completo, false);
  assert.deepEqual(r.sobrantes, ['muneca 17']);
  assert.equal(leerMedidas('hola que tal').completo, false);
  assert.equal(leerMedidas('').completo, false);
});

test('sospechosas: cambios de más del 10 %', () => {
  assert.deepEqual(sospechosas({ waist: { value: 100 } }, { waist: 85, armR: 38 }), [{ key: 'waist', pct: -15 }]);
});

test('los rangos coinciden con el servidor', () => {
  const ctx = vm.createContext({});
  vm.runInContext(fs.readFileSync(new URL('../apps-script/Body.gs', import.meta.url), 'utf8') + ';this.M = MEASURES_;', ctx);
  const servidor = Object.fromEntries(ctx.M.map((m) => [m.key, [m.min, m.max]]));
  assert.deepEqual(RANGOS, servidor);
});
