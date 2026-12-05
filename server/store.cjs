// Almacén de documentos: una fila por "archivo" de los que antes estaban en Drive (`sessions/2026-12.json`…).
// Cada escritura comprueba la versión que se leyó: si otra petición la cambió entretanto, falla con CONFLICT y la
// petición se repite desde una instantánea nueva. Eso sustituye al LockService de Apps Script.
'use strict';

class Conflict extends Error { constructor(path) { super('conflict ' + path); this.code = 'CONFLICT'; } }

/** En memoria: para las pruebas y para arrancar sin base de datos. */
function memoria() {
  const filas = new Map();   // `${user}|${path}` → { content, version }
  const caches = new Map();  // user → { clave: { v, exp } }
  const props = new Map();   // user → { clave: valor }
  const sistema = new Map(); // `${kind}|${k}` → { v, exp }
  return {
    async cargar(user) {
      const docs = {}; const versiones = {};
      for (const [k, f] of filas) { const [u, p] = k.split(/\|(.*)/s); if (u === String(user)) { docs[p] = f.content; versiones[p] = f.version; } }
      return { docs, versiones, cache: Object.assign({}, caches.get(user) || {}), props: Object.assign({}, props.get(user) || {}) };
    },
    async guardar(user, escrituras, versiones, extra = {}) {
      for (const p of Object.keys(escrituras)) {
        const f = filas.get(user + '|' + p);
        if ((f ? f.version : 0) !== (versiones[p] || 0)) throw new Conflict(p);
      }
      for (const p of Object.keys(escrituras)) {
        const f = filas.get(user + '|' + p);
        filas.set(user + '|' + p, { content: escrituras[p], version: (f ? f.version : 0) + 1 });
      }
      aplicarExtra(caches, props, user, extra);
    },
    // Valores sueltos del sistema (acceso: llaves, sesiones, retos). `kind` separa tipos; `exp` en ms o null.
    async setProp(user, k, v) { const pr = props.get(user) || {}; pr[k] = v; props.set(user, pr); },
    async kvGet(kind, k) { const v = sistema.get(kind + '|' + k); return v && (!v.exp || v.exp > Date.now()) ? v.v : null; },
    async kvSet(kind, k, v, exp = null) { sistema.set(kind + '|' + k, { v, exp }); },
    async kvDel(kind, k) { sistema.delete(kind + '|' + k); },
    async kvList(kind) { return [...sistema].filter(([key, v]) => key.startsWith(kind + '|') && (!v.exp || v.exp > Date.now())).map(([key, v]) => ({ k: key.slice(kind.length + 1), v: v.v })); },
    _filas: filas
  };
}

function aplicarExtra(caches, props, user, { cacheOps = [], propsOps = {} }) {
  const c = caches.get(user) || {};
  cacheOps.forEach((o) => { if (o.del) delete c[o.k]; else c[o.k] = { v: o.v, exp: o.exp }; });
  caches.set(user, c);
  const pr = props.get(user) || {};
  Object.keys(propsOps).forEach((k) => { if (propsOps[k] === null) delete pr[k]; else pr[k] = propsOps[k]; });
  props.set(user, pr);
}

/** MySQL (la base de datos del alojamiento). `pool` es de mysql2/promise. */
function mysql(pool) {
  let listo = null;
  const preparar = () => (listo = listo || (async () => {
    await pool.query(`CREATE TABLE IF NOT EXISTS docs (
      user_id INT NOT NULL, path VARCHAR(191) NOT NULL, content LONGTEXT NOT NULL, version INT NOT NULL DEFAULT 1,
      updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP, PRIMARY KEY (user_id, path)) CHARACTER SET utf8mb4`);
    await pool.query(`CREATE TABLE IF NOT EXISTS kv (
      user_id INT NOT NULL, kind VARCHAR(8) NOT NULL, k VARCHAR(191) NOT NULL, v LONGTEXT NULL, exp BIGINT NULL,
      PRIMARY KEY (user_id, kind, k)) CHARACTER SET utf8mb4`);
  })());
  return {
    preparar,
    async cargar(user) {
      await preparar();
      const [d] = await pool.query('SELECT path, content, version FROM docs WHERE user_id = ?', [user]);
      const [kv] = await pool.query('SELECT kind, k, v, exp FROM kv WHERE user_id = ?', [user]);
      const docs = {}; const versiones = {}; const cache = {}; const props = {};
      d.forEach((r) => { docs[r.path] = r.content; versiones[r.path] = r.version; });
      kv.forEach((r) => { if (r.kind === 'cache') cache[r.k] = { v: r.v, exp: r.exp === null ? null : Number(r.exp) }; else props[r.k] = r.v; });
      return { docs, versiones, cache, props };
    },
    async guardar(user, escrituras, versiones, { cacheOps = [], propsOps = {} } = {}) {
      await preparar();
      const c = await pool.getConnection();
      try {
        await c.beginTransaction();
        for (const p of Object.keys(escrituras)) {
          const v = versiones[p] || 0;
          if (v === 0) {
            try { await c.query('INSERT INTO docs (user_id, path, content, version) VALUES (?, ?, ?, 1)', [user, p, escrituras[p]]); }
            catch (err) { if (err && err.code === 'ER_DUP_ENTRY') throw new Conflict(p); throw err; }
          } else {
            const [r] = await c.query('UPDATE docs SET content = ?, version = version + 1 WHERE user_id = ? AND path = ? AND version = ?', [escrituras[p], user, p, v]);
            if (r.affectedRows !== 1) throw new Conflict(p);
          }
        }
        for (const o of cacheOps) {
          if (o.del) await c.query("DELETE FROM kv WHERE user_id = ? AND kind = 'cache' AND k = ?", [user, o.k]);
          else await c.query("INSERT INTO kv (user_id, kind, k, v, exp) VALUES (?, 'cache', ?, ?, ?) ON DUPLICATE KEY UPDATE v = VALUES(v), exp = VALUES(exp)", [user, o.k, o.v, o.exp]);
        }
        for (const k of Object.keys(propsOps)) {
          if (propsOps[k] === null) await c.query("DELETE FROM kv WHERE user_id = ? AND kind = 'prop' AND k = ?", [user, k]);
          else await c.query("INSERT INTO kv (user_id, kind, k, v) VALUES (?, 'prop', ?, ?) ON DUPLICATE KEY UPDATE v = VALUES(v)", [user, k, propsOps[k]]);
        }
        await c.commit();
      } catch (err) { await c.rollback().catch(() => {}); throw err; }
      finally { c.release(); }
    },
    async kvGet(kind, k) {
      await preparar();
      const [r] = await pool.query("SELECT v, exp FROM kv WHERE user_id = 0 AND kind = ? AND k = ?", [kind, k]);
      return r.length && (r[0].exp === null || Number(r[0].exp) > Date.now()) ? r[0].v : null;
    },
    async kvSet(kind, k, v, exp = null) {
      await preparar();
      await pool.query("INSERT INTO kv (user_id, kind, k, v, exp) VALUES (0, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE v = VALUES(v), exp = VALUES(exp)", [kind, k, v, exp]);
    },
    async kvDel(kind, k) { await preparar(); await pool.query("DELETE FROM kv WHERE user_id = 0 AND kind = ? AND k = ?", [kind, k]); },
    async kvList(kind) {
      await preparar();
      const [r] = await pool.query("SELECT k, v FROM kv WHERE user_id = 0 AND kind = ? AND (exp IS NULL OR exp > ?)", [kind, Date.now()]);
      return r.map((x) => ({ k: x.k, v: x.v }));
    },
    async setProp(user, k, v) { await preparar(); await pool.query("INSERT INTO kv (user_id, kind, k, v) VALUES (?, 'prop', ?, ?) ON DUPLICATE KEY UPDATE v = VALUES(v)", [user, k, v]); },
    async limpiarCache() { await preparar(); await pool.query("DELETE FROM kv WHERE kind = 'cache' AND exp IS NOT NULL AND exp < ?", [Date.now()]); }
  };
}

module.exports = { memoria, mysql, Conflict };
