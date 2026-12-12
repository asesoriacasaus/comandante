// Mantener la pantalla encendida mientras haga falta (grabar, dictar, una sesión en marcha). Cada parte pide con su motivo
// y suelta el suyo; la pantalla se apaga sola cuando no queda ninguno. El sistema suelta el bloqueo al salir de la app:
// al volver se pide de nuevo si sigue habiendo motivos. Si el navegador no lo admite, no pasa nada.

/** Crea el gestor. `nav` y `doc` se pasan en las pruebas. */
export function crearPantalla(nav = globalThis.navigator, doc = globalThis.document) {
  const motivos = new Set();
  let lock = null; let pidiendo = null;

  const visible = () => !doc || doc.visibilityState === 'visible';
  function liberar() {
    const l = lock; lock = null;
    try { if (l && !l.released) l.release(); } catch (_) { /* opcional */ }
  }
  function pedir() {
    if (!nav || !nav.wakeLock || !visible() || (lock && !lock.released) || pidiendo) return pidiendo || Promise.resolve();
    let peticion;
    try { peticion = Promise.resolve(nav.wakeLock.request('screen')); } catch (err) { peticion = Promise.reject(err); }   // dentro del toque (iOS)
    pidiendo = peticion.then((l) => {
      lock = l;
      if (l && l.addEventListener) l.addEventListener('release', () => { if (lock === l) lock = null; });
      if (!motivos.size) liberar();   // se soltó todo mientras se pedía
    }).catch(() => { /* sin permiso o sin soporte */ }).finally(() => { pidiendo = null; });
    return pidiendo;
  }
  if (doc && doc.addEventListener) doc.addEventListener('visibilitychange', () => { if (visible() && motivos.size) pedir(); });

  return {
    mantener(motivo) { motivos.add(motivo); return pedir(); },
    soltar(motivo) { motivos.delete(motivo); if (!motivos.size) liberar(); },
    activa: () => !!(lock && !lock.released),
    motivos: () => [...motivos]
  };
}

const porDefecto = crearPantalla();
export const mantenerEncendida = (motivo) => porDefecto.mantener(motivo);
export const soltarPantalla = (motivo) => porDefecto.soltar(motivo);
export const pantallaActiva = () => porDefecto.activa();
