// Pregúntale al Comandante: un resumen de tu estado con todas las variables o la respuesta a una pregunta tuya.
import { call } from '../api.js';
import { h, cargando } from '../lib/dom.js';
import { swr, guardar, leer } from '../lib/cache.js';
import { formatDateEs } from '../lib/format.js';

const CLAVE = 'estado-historial';
const SUGERENCIAS = ['¿Cómo voy esta semana?', '¿Por qué me noto sin energía?', '¿Qué puede estar hinchándome?', '¿Cómo estoy durmiendo?', '¿Qué debería mejorar?'];
const vigente = (el) => el.dataset.route === 'estado';

export function render(el) {
  el.replaceChildren(h('section', {}, h('p', { class: 'etiqueta' }, 'Comandante'), h('h2', {}, '¿Cómo estoy?'), cargando()));
  swr(CLAVE, async () => (await call('estado.historial', {}, { timeoutMs: 60000 })).historial,
    (hist) => { if (vigente(el)) pintar(el, hist || []); },
    { onSinRed: () => {} }).catch(() => { if (vigente(el)) pintar(el, (leer(CLAVE) || {}).data || []); });
}

function respuestaNodo(e, destacada) {
  return h('div', { class: 'estado-respuesta' + (destacada ? ' destacada' : '') },
    e.pregunta ? h('p', { class: 'estado-pregunta' }, e.pregunta) : h('p', { class: 'estado-pregunta' }, 'Resumen de mi estado'),
    h('blockquote', { class: 'mensaje' }, e.respuesta),
    (e.puntos || []).length ? h('ul', { class: 'estado-puntos' }, e.puntos.map((p) => h('li', {}, p))) : null,
    h('small', { class: 'nota' }, (e.at ? formatDateEs(e.at.slice(0, 10)) : '') + (e.fuente === 'neutral' ? ' · sin la lectura del Comandante (la IA no respondió)' : '')));
}

function pintar(el, historial) {
  let hist = historial.slice();
  const campo = h('textarea', { rows: '3', maxlength: '300', placeholder: 'Pregúntale lo que quieras sobre tu estado, o déjalo vacío para un resumen global.', 'aria-label': 'Tu pregunta' });
  const estado = h('p', { class: 'estado', role: 'status', 'aria-live': 'polite' });
  const ultima = h('div');
  const anteriores = h('div');
  const boton = h('button', { type: 'button', class: 'btn btn-ancho' }, 'Preguntar al Comandante');

  const pintarHist = () => {
    ultima.replaceChildren(...(hist[0] ? [respuestaNodo(hist[0], true)] : []));
    anteriores.replaceChildren(...(hist.length > 1 ? [h('p', { class: 'etiqueta' }, 'Antes'), ...hist.slice(1, 6).map((e) => respuestaNodo(e, false))] : []));
  };

  boton.addEventListener('click', async () => {
    boton.disabled = true; estado.className = 'estado'; estado.textContent = 'El Comandante está repasando tus datos… puede tardar hasta un minuto.';
    try {
      const r = await call('estado.preguntar', { pregunta: campo.value.trim() }, { timeoutMs: 170000 });
      if (r.fuente === 'ia') { hist = [r].concat(hist).slice(0, 20); guardar(CLAVE, hist); }
      if (!vigente(el)) return;
      estado.textContent = '';
      campo.value = '';
      if (r.fuente === 'ia') pintarHist(); else ultima.replaceChildren(respuestaNodo(r, true));
      ultima.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch (err) { console.error(err); estado.className = 'estado error'; estado.textContent = err.message; }
    boton.disabled = false;
  });

  el.replaceChildren(h('section', {},
    h('p', { class: 'etiqueta' }, 'Comandante'), h('h2', {}, '¿Cómo estoy?'),
    h('p', { class: 'nota' }, 'Cruza tu entreno, carreras, peso y medidas, comida, energía, hinchazón, dolores y sueño de los últimos días.'),
    h('div', { class: 'porcentajes' }, SUGERENCIAS.map((s) => h('button', { type: 'button', class: 'chip chip-boton', onClick: () => { campo.value = s; campo.focus(); } }, s))),
    campo, h('div', { class: 'acciones' }, boton), estado, ultima, anteriores,
    h('p', { class: 'nota' }, 'Es orientativo: el Comandante no diagnostica. Ante un dolor fuerte o que no se va, consulta a un profesional.')));
  pintarHist();
}
