// Configuración del cliente en localStorage. Solo URL del Web App y token.
const KEYS = { apiUrl: 'comandante.apiUrl', token: 'comandante.token' };

function read(key) {
  try {
    return localStorage.getItem(key) || '';
  } catch (err) {
    console.error('localStorage no disponible', err);
    return '';
  }
}

function write(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch (err) {
    console.error('No se pudo guardar en localStorage', err);
  }
}

/**
 * ¿La app se sirve desde su propio servidor (elcomandante.eu)? Entonces habla con /api del mismo dominio y entra con
 * Face ID: no hay URL ni token que configurar. `comandante.servidorPropio` = '1' lo fuerza (pruebas en local).
 */
export function servidorPropio(loc = globalThis.location) {
  const host = (loc && loc.hostname) || '';
  return host === 'elcomandante.eu' || host === 'www.elcomandante.eu' || read('comandante.servidorPropio') === '1';
}

export function getConfig() {
  if (servidorPropio()) return { apiUrl: '/api', token: 'sesion', propio: true };
  return { apiUrl: read(KEYS.apiUrl), token: read(KEYS.token) };
}

export function saveConfig({ apiUrl, token }) {
  write(KEYS.apiUrl, String(apiUrl || '').trim());
  write(KEYS.token, String(token || '').trim());
}

/** "Cerrar sesión en este dispositivo": borra URL y token. */
export function clearConfig() {
  try {
    localStorage.removeItem(KEYS.apiUrl);
    localStorage.removeItem(KEYS.token);
  } catch (err) {
    console.error('No se pudo borrar la configuración', err);
  }
}
