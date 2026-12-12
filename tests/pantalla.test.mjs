import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crearPantalla } from '../js/lib/pantalla.js';

function falso() {
  const oyentes = {};
  const doc = { visibilityState: 'visible', addEventListener: (t, f) => { oyentes[t] = f; } };
  const pedidos = [];
  const nav = { wakeLock: { request: async () => {
    const ls = [];
    const l = { released: false, addEventListener: (t, f) => ls.push(f), release() { this.released = true; ls.forEach((f) => f()); } };
    pedidos.push(l); return l;
  } } };
  return { doc, nav, pedidos, cambiar: (v) => { doc.visibilityState = v; if (oyentes.visibilitychange) oyentes.visibilitychange(); } };
}

test('grabar mantiene la pantalla encendida y al parar se suelta', async () => {
  const f = falso(); const p = crearPantalla(f.nav, f.doc);
  await p.mantener('grabar');
  assert.equal(p.activa(), true);
  p.soltar('grabar');
  assert.equal(p.activa(), false);
  assert.equal(f.pedidos[0].released, true);
});

test('con dos motivos, solo se apaga cuando se sueltan los dos', async () => {
  const f = falso(); const p = crearPantalla(f.nav, f.doc);
  await p.mantener('sesion'); await p.mantener('grabar');
  assert.equal(f.pedidos.length, 1, 'un solo bloqueo');
  p.soltar('grabar');
  assert.equal(p.activa(), true);
  p.soltar('sesion');
  assert.equal(p.activa(), false);
});

test('si el sistema lo suelta al salir de la app, se vuelve a pedir al volver', async () => {
  const f = falso(); const p = crearPantalla(f.nav, f.doc);
  await p.mantener('grabar');
  f.pedidos[0].release();
  f.cambiar('hidden');
  assert.equal(p.activa(), false);
  f.cambiar('visible');
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(f.pedidos.length, 2);
  assert.equal(p.activa(), true);
});

test('si se suelta mientras se estaba pidiendo, no se queda encendida', async () => {
  const f = falso(); const p = crearPantalla(f.nav, f.doc);
  const pidiendo = p.mantener('grabar');
  p.soltar('grabar');
  await pidiendo;
  assert.equal(p.activa(), false);
});

test('sin soporte en el navegador no falla', async () => {
  const p = crearPantalla({}, null);
  await p.mantener('grabar');
  p.soltar('grabar');
  assert.equal(p.activa(), false);
});
