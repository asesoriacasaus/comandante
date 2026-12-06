// Traspaso de datos desde la app antigua: Apps Script manda todos sus archivos JSON de Drive ({ ruta: texto }) y aquí
// se guardan como documentos del usuario. Si un documento ya existe y los dos son listas con `id`, se unen (gana lo que
// ya hay aquí, que es más reciente); si no, manda lo de Drive. Después se vacía la caché derivada.
'use strict';
const { Conflict } = require('./store.cjs');

const RUTA = /^[A-Za-z0-9_][A-Za-z0-9_./-]{0,180}\.json$/;
const FUERA = /^(backups|media)\//;

function unir(aqui, alla) {
  if (!Array.isArray(aqui) || !Array.isArray(alla) || !aqui.every((x) => x && x.id) || !alla.every((x) => x && x.id)) return null;
  const ids = new Set(aqui.map((x) => x.id));
  return alla.filter((x) => !ids.has(x.id)).concat(aqui);
}

async function importarDocs(store, user, docs) {
  if (!docs || typeof docs !== 'object') throw { status: 400, code: 'VALIDATION', message: 'Sin datos' };
  const rutas = Object.keys(docs).filter((p) => RUTA.test(p) && !p.includes('..') && !FUERA.test(p) && typeof docs[p] === 'string');
  for (let intento = 0; intento < 4; intento++) {
    const snap = await store.cargar(user);
    const escrituras = {};
    let unidos = 0;
    for (const p of rutas) {
      let alla;
      try { alla = JSON.parse(docs[p]); } catch (_) { continue; }
      let final = alla;
      if (snap.docs[p] !== undefined) {
        let aqui = null; try { aqui = JSON.parse(snap.docs[p]); } catch (_) { /* se sustituye */ }
        const u = unir(aqui, alla);
        if (u) { final = u; unidos++; }
      }
      escrituras[p] = JSON.stringify(final);
    }
    // La caché se vacía (son datos derivados) salvo el contador de revisión, que sube para que el móvil recargue.
    const cacheOps = [];
    for (const k of Object.keys(snap.cache)) {
      if (/(^|:)rev$/.test(k)) cacheOps.push({ k, v: String((Number(snap.cache[k].v) || 0) + 1000), exp: null });
      else cacheOps.push({ k, del: true });
    }
    if (!cacheOps.some((o) => o.v)) cacheOps.push({ k: 'rev', v: '1000', exp: null });
    try {
      await store.guardar(user, escrituras, snap.versiones, { cacheOps });
      return { ok: true, documentos: Object.keys(escrituras).length, unidos };
    } catch (err) { if (!(err instanceof Conflict)) throw err; }
  }
  throw { status: 409, code: 'CONFLICT', message: 'Se estaban guardando datos a la vez. Vuelve a probar.' };
}

module.exports = { importarDocs };
