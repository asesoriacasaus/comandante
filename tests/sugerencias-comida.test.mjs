import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sugerirComidas, minutosDe } from '../js/lib/sugerencias-comida.js';

// 2026-12-03 es jueves y 2026-12-04 viernes; 2026-12-01 martes.
const desayuno = { mealType: 'breakfast', veces: 8, items: [{ name: 'Tostada con jamón y aceite' }, { name: 'Café con leche' }],
  minutos: [545, 550, 540, 555, 548, 552, 541, 560], dias: [0, 0, 0, 0, 4, 4, 0] };
const lentejas = { mealType: 'lunch', veces: 4, items: [{ name: 'Lentejas' }], minutos: [870, 880, 860, 875], dias: [0, 2, 0, 2, 0, 0, 0] };
const cena = { mealType: 'dinner', veces: 3, items: [{ name: 'Tortilla' }], minutos: [], dias: [1, 0, 1, 0, 0, 0, 1] };

test('jueves por la mañana: el desayuno de siempre, destacado y con su motivo', () => {
  const r = sugerirComidas([lentejas, desayuno, cena], { fecha: '2026-12-03', minuto: minutosDe('09:20') });
  assert.equal(r[0].comida, desayuno);
  assert.equal(r[0].destacada, true);
  assert.equal(r[0].motivo, 'Los jueves y viernes, sobre las 09:09 · 8 veces');
  assert.equal(r.find((x) => x.comida === lentejas).destacada, false, 'las lentejas no tocan a esa hora');
});

test('martes a las 9: el desayuno no es de martes, pero la hora encaja mucho y se repite', () => {
  const r = sugerirComidas([lentejas, desayuno], { fecha: '2026-12-01', minuto: minutosDe('09:05') });
  assert.equal(r[0].comida, desayuno);
  assert.equal(r[0].destacada, true);
});

test('si ya apuntaste el desayuno, no se vuelve a proponer', () => {
  const r = sugerirComidas([desayuno, lentejas], { fecha: '2026-12-03', minuto: minutosDe('09:20'), yaApuntados: ['breakfast'] });
  assert.ok(!r.some((x) => x.comida === desayuno));
});

test('comidas antiguas sin hora: se usa la hora típica del tipo; un día pasado sin hora mira solo el día', () => {
  const r = sugerirComidas([cena], { fecha: '2026-12-05', minuto: minutosDe('21:40') });
  assert.equal(r[0].destacada, true);
  const sinHora = sugerirComidas([desayuno, lentejas], { fecha: '2026-12-04', minuto: null });
  assert.equal(sinHora[0].comida, desayuno);
  assert.deepEqual(sugerirComidas(null, {}), []);
});
