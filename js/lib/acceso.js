// Entrada con Face ID (passkeys) cuando la app se sirve desde elcomandante.eu. La primera vez se crea la llave con un
// código de activación de un solo uso; después basta con mirar al móvil. Sin contraseñas ni tokens.
import { h } from './dom.js';

const b64aBuf = (s) => { const b = atob(String(s).replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(String(s).length / 4) * 4, '=')); return Uint8Array.from(b, (c) => c.charCodeAt(0)).buffer; };
const bufAb64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

async function post(ruta, cuerpo) {
  const r = await fetch('/api/acceso/' + ruta, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo || {}), credentials: 'same-origin' });
  const d = await r.json().catch(() => ({ ok: false, error: { message: 'Respuesta no válida' } }));
  if (!d.ok) throw new Error((d.error && d.error.message) || 'Error');
  return d;
}

export async function estadoAcceso() {
  const r = await fetch('/api/acceso/estado', { credentials: 'same-origin', cache: 'no-store' });
  return r.json();
}

/** Crea una llave de Face ID. Con `codigo` (primera vez) o con la sesión abierta (otro dispositivo). */
export async function registrar(codigo = null, nombre = 'iPhone') {
  const { opciones: o } = await post('registro/opciones', codigo ? { codigo } : {});
  const cred = await navigator.credentials.create({ publicKey: Object.assign({}, o, {
    challenge: b64aBuf(o.challenge), user: Object.assign({}, o.user, { id: b64aBuf(o.user.id) }),
    excludeCredentials: (o.excludeCredentials || []).map((c) => Object.assign({}, c, { id: b64aBuf(c.id) })) }) });
  const respuesta = { id: cred.id, rawId: bufAb64(cred.rawId), type: cred.type, authenticatorAttachment: cred.authenticatorAttachment || undefined,
    clientExtensionResults: cred.getClientExtensionResults ? cred.getClientExtensionResults() : {},
    response: { clientDataJSON: bufAb64(cred.response.clientDataJSON), attestationObject: bufAb64(cred.response.attestationObject),
      transports: cred.response.getTransports ? cred.response.getTransports() : [] } };
  return post('registro/verificar', { respuesta, nombre });
}

export async function entrar() {
  const { opciones: o } = await post('entrada/opciones');
  const cred = await navigator.credentials.get({ publicKey: Object.assign({}, o, {
    challenge: b64aBuf(o.challenge), allowCredentials: (o.allowCredentials || []).map((c) => Object.assign({}, c, { id: b64aBuf(c.id) })) }) });
  const r = cred.response;
  const respuesta = { id: cred.id, rawId: bufAb64(cred.rawId), type: cred.type, clientExtensionResults: cred.getClientExtensionResults ? cred.getClientExtensionResults() : {},
    response: { clientDataJSON: bufAb64(r.clientDataJSON), authenticatorData: bufAb64(r.authenticatorData), signature: bufAb64(r.signature),
      userHandle: r.userHandle ? bufAb64(r.userHandle) : undefined } };
  return post('entrada/verificar', { respuesta });
}

export const salir = () => post('salir');

let abierta = null;
let pidiendo = null;
/** Pantalla de entrada a pantalla completa (una sola aunque la pidan varios a la vez). Al entrar, recarga. */
export function mostrarAcceso() {
  if (abierta) return Promise.resolve();
  pidiendo = pidiendo || abrirAcceso().finally(() => { pidiendo = null; });
  return pidiendo;
}
async function abrirAcceso() {
  let st = { registrado: true };
  try { st = await estadoAcceso(); } catch (_) { /* sin red: se ofrece entrar igualmente */ }
  if (st.sesion) return;
  const estado = h('p', { class: 'estado', role: 'status', 'aria-live': 'polite' });
  const fallo = (err) => { estado.className = 'estado error'; estado.textContent = err && err.name === 'NotAllowedError' ? 'Cancelado. Vuelve a intentarlo.' : (err && err.message) || 'No se pudo'; };
  const listo = () => { estado.className = 'estado ok'; estado.textContent = 'Dentro ✓'; setTimeout(() => location.reload(), 300); };
  let cuerpo;
  if (st.registrado) {
    const btn = h('button', { type: 'button', class: 'btn btn-ancho' }, 'Entrar con Face ID');
    let auto = false;
    const intentar = async () => {
      btn.disabled = true; estado.className = 'estado'; estado.textContent = 'Mira al iPhone…';
      try { await entrar(); listo(); }
      catch (err) { btn.disabled = false; if (auto) { estado.textContent = ''; } else fallo(err); }
      auto = false;
    };
    btn.addEventListener('click', () => { auto = false; intentar(); });
    cuerpo = [btn];
    // Como las apps nativas: se ofrece Face ID al abrir. Si el iPhone exige tocar antes, no se muestra error: queda el botón.
    setTimeout(() => { auto = true; intentar(); }, 400);
  } else {
    const campo = h('input', { inputmode: 'numeric', autocomplete: 'one-time-code', placeholder: '1234-5678', 'aria-label': 'Código de activación' });
    const btn = h('button', { type: 'button', class: 'btn btn-ancho' }, 'Crear acceso con Face ID');
    btn.addEventListener('click', async () => {
      if (!campo.value.trim()) { estado.className = 'estado error'; estado.textContent = 'Escribe el código de activación.'; return; }
      btn.disabled = true; estado.className = 'estado'; estado.textContent = 'Mira al iPhone…';
      try { await registrar(campo.value.trim()); listo(); } catch (err) { fallo(err); btn.disabled = false; }
    });
    cuerpo = [h('p', {}, 'Primera vez en este dispositivo. Escribe el código de activación y crea tu acceso: después entrarás solo con Face ID.'),
      h('label', {}, 'Código de activación', campo), btn];
  }
  abierta = h('div', { class: 'acceso', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Entrar en Comandante' },
    h('div', { class: 'acceso-caja' }, h('img', { src: 'icons/192.png', alt: '', class: 'acceso-logo' }), h('h1', {}, 'Comandante'), ...cuerpo, estado));
  document.body.append(abierta);
}
