// Pantalla Cuerpo: peso, medidas con cinta y báscula. Mismo estilo que Comida: resumen plegable, barra flotante para medir,
// y medir dictando con el iPhone (se entiende en el propio móvil al momento, sin esperar a la IA) o a mano.
import { call } from '../api.js';
import { h, cargando } from '../lib/dom.js';
import { formatDateEs, todayIsoLocal, parseNum } from '../lib/format.js';
import { MEASURES, measureLabel, summarize, latestWeight, SCALE_FIELDS, latestScale } from '../lib/measures.js';
import { blobToBase64, shrinkImage } from '../lib/media.js';
import { createRecorder } from '../recorder.js';
import { swr, borrar } from '../lib/cache.js';
import { seriesOf, movingAverage, goalProgress, timeline, lineChart } from '../lib/charts.js';
import { ponerBarra, avisar } from '../lib/barra.js';
import { plegable, recordado, recordar } from '../lib/plegable.js';
import { crearOndas } from '../lib/ondas.js';
import { abrirCamara } from '../lib/camara.js';
import { crearDictado, modoDictado, ERRORES_GRAVES } from '../lib/dictado.js';
import { leerMedidas, aMedidas, sospechosas } from '../lib/medidas-dictado.js';

const vigente = (el) => el.dataset.route === 'cuerpo';
const num = (n) => String(Math.round(n * 10) / 10).replace('.', ',');
const num2 = (n) => String(Math.round(n * 100) / 100).replace('.', ',');   // báscula: conserva dos decimales
const PARTE_ES = { neck: 'cuello', shoulders: 'hombros', chest: 'pecho', waist: 'cintura', hip: 'cadera', arm: 'bíceps', forearm: 'antebrazo', thigh: 'muslo', calf: 'gemelo', weightKg: 'peso' };
const nombre = (k) => (PARTE_ES[k] || (SCALE_FIELDS.find((f) => f.key === k) || {}).label || measureLabel(k)).toLowerCase();
const MOTIVOS = {
  missing_side: (r) => 'Dijiste «' + nombre(r.part) + ' ' + num(r.valueCm) + '» sin lado: indica derecho o izquierdo.',
  out_of_range: (r) => num(r.valueCm) + ' no es posible para ' + nombre(r.part) + (SCALE_FIELDS.some((f) => f.key === r.part) ? ': ¿se ha leído mal la coma decimal?' : ': ¿centímetros o milímetros?')
};
// Grupos de la revisión: tronco de una columna; brazos y piernas con derecho e izquierdo lado a lado.
const TRONCO = ['neck', 'shoulders', 'chest', 'waist', 'hip'];
const PARES = [['arm', 'Bíceps'], ['forearm', 'Antebrazo'], ['thigh', 'Muslo'], ['calf', 'Gemelo']];
const CORTO = { neck: 'Cuello', shoulders: 'Hombros', chest: 'Pecho', waist: 'Cintura', hip: 'Cadera' };

let recorder = null;
let ajustes = null;   // settings.json (objetivo), para el progreso
let pantalla = 'inicio';   // si el usuario está en una subpantalla, un dato nuevo no la pisa

export function render(el) {
  ponerBarra(null);
  pantalla = 'inicio';
  el.replaceChildren(h('section', {}, h('p', { class: 'etiqueta' }, 'Cuerpo'), h('h2', {}, 'Cuerpo'), cargando()));
  cargar(el);
}

async function cargar(el) {
  try {
    const hoy = todayIsoLocal();
    const from = (Number(hoy.slice(0, 4)) - 1) + hoy.slice(4);
    await swr('cuerpo', async () => {
      const [r, s] = await Promise.all([call('query', { entity: 'body', from, to: hoy }, { timeoutMs: 60000 }),
        call('settings.get', {}, { timeoutMs: 60000 }).catch(() => null)]);
      return { items: r.items || [], ajustes: s };
    }, (d) => { ajustes = d.ajustes; if (vigente(el) && pantalla === 'inicio') inicio(el, d.items); });
  } catch (err) {
    console.error(err);
    if (!vigente(el)) return;
    el.replaceChildren(h('section', {}, h('h2', {}, 'Cuerpo'), h('p', { class: 'estado error' }, err.message),
      h('div', { class: 'acciones' }, h('button', { type: 'button', class: 'btn btn-sec', onClick: () => render(el) }, 'Reintentar'),
        h('a', { class: 'btn btn-sec', href: '#guia' }, 'Guía para medirte'))));
  }
}

const diasDesde = (iso) => Math.round((Date.parse(todayIsoLocal()) - Date.parse(iso)) / 86400000);
const haceTexto = (iso) => { const d = diasDesde(iso); return d <= 0 ? 'hoy' : d === 1 ? 'ayer' : 'hace ' + d + ' días'; };

function inicio(el, records) {
  pantalla = 'inicio';
  const sum = summarize(records);
  const peso = latestWeight(records);
  const ultima = records.filter((r) => r.measurementsCm && Object.keys(r.measurementsCm).length).map((r) => r.date).sort().pop() || null;

  const filas = MEASURES.filter((m) => sum[m.key]).map((m) => {
    const s = sum[m.key];
    const delta = s.prev !== null ? Math.round((s.value - s.prev) * 10) / 10 : null;
    return h('li', { class: 'fila medida' }, h('span', {}, m.label),
      h('span', { class: 'valor-medida' }, num(s.value) + ' cm', delta !== null && delta !== 0 ? h('small', { class: delta < 0 ? 'baja' : 'sube' }, ' ' + (delta > 0 ? '+' : '−') + num(Math.abs(delta))) : null));
  });
  const medidas = filas.length
    ? plegable({ clase: 'medidas-plegable', abierto: recordado('comandante.cuerpo.medidas', true), onCambio: (a) => recordar('comandante.cuerpo.medidas', a),
        cabecera: h('span', { class: 'micros-cab' }, h('b', {}, 'Medidas con cinta'), h('small', {}, filas.length + ' partes · las últimas ' + haceTexto(ultima))),
        cuerpo: [h('ul', { class: 'lista' }, filas), h('div', { class: 'acciones compactas' }, h('a', { class: 'btn btn-sec btn-mini', href: '#guia' }, 'Guía para medirte'))] })
    : h('div', { class: 'vacio-comidas' }, h('p', { class: 'vacio' }, 'Aún no hay medidas con cinta.'),
        h('p', { class: 'pista' }, 'Pulsa «+ Medir» abajo y dicta: «cintura 99,5, bíceps derecho 38». '), h('a', { class: 'btn btn-sec btn-mini', href: '#guia' }, 'Dónde colocar la cinta'));

  const y = window.scrollY;
  el.replaceChildren(h('section', { class: 'cuerpo-inicio' }, h('h2', {}, 'Cuerpo'),
    resumenCuerpo(records, sum, peso), medidas, bascula(records)));
  window.scrollTo(0, y);

  ponerBarra(h('div', { class: 'barra-contenido' },
    h('div', { class: 'barra-estado' },
      h('b', {}, peso ? 'Peso ' + num(peso.value) + ' kg' : 'Sin peso aún'),
      h('span', {}, ultima ? 'Medidas ' + haceTexto(ultima) : 'Mídete para ver tu evolución')),
    h('div', { class: 'barra-acciones' },
      h('button', { type: 'button', class: 'btn btn-sec', onClick: () => pantallaBascula(el, records) }, 'Báscula'),
      h('button', { type: 'button', class: 'btn', onClick: () => pantallaMedir(el, records) }, '+ Medir'))));
}

// Resumen plegado: peso, cintura y objetivo con su barrita; desplegado, el progreso y las gráficas.
function resumenCuerpo(records, sum, peso) {
  const g = ajustes && ajustes.goal;
  const media = movingAverage(seriesOf(records, (r) => r.weightKg), 7);
  const actual = media.length ? media[media.length - 1].value : (peso ? peso.value : null);
  const gp = g && g.startWeightKg != null && g.targetWeightKg != null && actual !== null ? goalProgress(g.startWeightKg, actual, g.targetWeightKg) : null;
  const cintura = sum.waist || null;
  const mini = (nombreMini, cifra, sub, pctBarra, clase) => {
    const barra = h('i', { class: 'mini-relleno' });
    barra.style.width = Math.max(0, Math.min(100, pctBarra || 0)) + '%';
    return h('span', { class: 'mini ' + clase }, h('span', { class: 'mini-nombre' }, nombreMini), h('span', { class: 'mini-cifra' }, cifra, h('small', {}, sub)),
      h('span', { class: 'mini-barra', 'aria-hidden': 'true' }, barra));
  };
  const dCint = cintura && cintura.prev !== null ? Math.round((cintura.value - cintura.prev) * 10) / 10 : null;
  const cab = h('span', { class: 'minis minis-3' },
    mini('Peso', actual !== null ? num(actual) : '—', actual !== null ? (media.length > 1 ? 'kg · media 7 días' : 'kg') : 'sin datos', gp ? gp.pct : 0, 'kcal'),
    mini('Cintura', cintura ? num(cintura.value) : '—', cintura ? 'cm' + (dCint ? ' · ' + (dCint > 0 ? '+' : '−') + num(Math.abs(dCint)) : '') : 'sin datos', 0, 'prot'),
    mini('Objetivo', gp ? gp.pct + ' %' : '—', g && g.targetWeightKg != null ? 'hacia ' + num(g.targetWeightKg) + ' kg' : 'sin objetivo', gp ? gp.pct : 0, 'hidr'));
  const detalle = progreso(records);
  return plegable({ clase: 'resumen-dia', abierto: recordado('comandante.cuerpo.resumen', false), onCambio: (a) => recordar('comandante.cuerpo.resumen', a),
    etiqueta: 'Resumen del cuerpo. Toca para ver el progreso y las gráficas.', cabecera: cab,
    cuerpo: detalle || h('p', { class: 'nota' }, 'Cuando tengas varios pesos y medidas, aquí verás tu evolución.') });
}

function progreso(records) {
  const g = ajustes && ajustes.goal;
  const nodos = [];
  if (g && g.startWeightKg != null && g.targetWeightKg != null) {
    const t = timeline(g.startDate, g.targetDate, todayIsoLocal());
    if (t) nodos.push(h('div', { class: 'progreso' }, h('p', {}, 'Día ' + t.elapsed + ' de ' + t.total + ' · faltan ' + t.left + ' días'), h('progress', { max: 100, value: Math.min(100, t.pct), 'aria-label': 'Tiempo transcurrido' })));
  }
  const peso = seriesOf(records, (r) => r.weightKg);
  const media = movingAverage(peso, 7);
  const cintura = seriesOf(records, (r) => (r.measurementsCm || {}).waist);
  if (cintura.length && g && g.startWaistCm != null) {
    const d = Math.round((cintura[cintura.length - 1].value - g.startWaistCm) * 10) / 10;
    nodos.push(h('p', { class: 'nota' }, 'Cintura: de ' + num(g.startWaistCm) + ' cm a ' + num(cintura[cintura.length - 1].value) + ' cm (' + (d === 0 ? 'sin cambio' : (d > 0 ? '+' : '−') + num(Math.abs(d)) + ' cm') + ')'));
  }
  if (peso.length) nodos.push(h('p', { class: 'etiqueta' }, 'Peso (puntos) y media de 7 días (línea)'), lineChart(peso, media, { label: 'Gráfica de peso' }));
  if (cintura.length) nodos.push(h('p', { class: 'etiqueta' }, 'Cintura (cm)'), lineChart(cintura, null, { label: 'Gráfica de cintura' }));
  return nodos.length ? nodos : null;
}

function bascula(records) {
  const sc = latestScale(records);
  const filas = SCALE_FIELDS.filter((f) => f.key !== 'weightKg' && sc[f.key]).map((f) => {
    const s = sc[f.key];
    const d = s.prev !== null ? Math.round((s.value - s.prev) * 100) / 100 : null;
    return h('li', { class: 'fila medida' }, h('span', {}, f.label),
      h('span', { class: 'valor-medida' }, num2(s.value) + (f.unit ? ' ' + f.unit : ''), d !== null && d !== 0 ? h('small', {}, ' ' + (d > 0 ? '+' : '−') + num2(Math.abs(d))) : null));
  });
  if (!filas.length) return null;
  const grasa = sc.bodyFatPct ? 'Grasa ' + num2(sc.bodyFatPct.value) + ' %' : filas.length + ' datos';
  return plegable({ clase: 'bascula-plegable', abierto: recordado('comandante.cuerpo.bascula', false), onCambio: (a) => recordar('comandante.cuerpo.bascula', a),
    cabecera: h('span', { class: 'micros-cab' }, h('b', {}, 'Última lectura de la báscula'), h('small', {}, grasa)), cuerpo: h('ul', { class: 'lista' }, filas) });
}

// ---------- Báscula: pantallazo de su app o foto a la pantalla ----------

function pantallaBascula(el, records) {
  ponerBarra(null);
  pantalla = 'otra';
  const estado = h('p', { class: 'estado', role: 'status', 'aria-live': 'polite' });
  const input = h('input', { type: 'file', accept: 'image/*', hidden: true, 'aria-label': 'Captura de la báscula' });
  const leer = async (fichero) => {
    estado.className = 'estado'; estado.textContent = 'Leyendo los números…';
    el.querySelectorAll('.captura').forEach((b) => { b.disabled = true; });
    try {
      const blob = await shrinkImage(fichero);
      const data = await blobToBase64(blob);
      const r = await call('body.extract', { kind: 'image', mime: 'image/jpeg', data }, { timeoutMs: 150000 });
      if (vigente(el)) pantallaRevision(el, records, { source: 'scale', measurements: {}, scale: r.fields, rejected: r.rejected, date: r.date });
    } catch (err) { console.error(err); estado.className = 'estado error'; estado.textContent = err.message; el.querySelectorAll('.captura').forEach((b) => { b.disabled = false; }); }
  };
  input.addEventListener('change', () => { const f = input.files && input.files[0]; input.value = ''; if (f) leer(f); });
  el.replaceChildren(h('section', { class: 'anadir-comida' },
    h('div', { class: 'cab-volver' }, h('button', { type: 'button', class: 'volver', 'aria-label': 'Volver a Cuerpo', onClick: () => inicio(el, records) }, '‹ Cuerpo')),
    h('h2', {}, 'Báscula'),
    h('div', { class: 'capturas' },
      h('button', { type: 'button', class: 'captura', onClick: () => input.click() }, h('b', {}, 'Pantallazo'), h('small', {}, 'de la app de tu báscula')),
      h('button', { type: 'button', class: 'captura', onClick: () => abrirCamara({ max: 1, titulo: 'Foto a la báscula', subtitulo: 'Que se lean bien los números de la pantalla', pista: 'Acércate a la pantalla de la báscula y pulsa el botón.', guia: false,
        onGaleria: () => input.click(), onFoto: (blob) => leer(blob) }) }, h('b', {}, 'Foto'), h('small', {}, 'a la pantalla de la báscula'))),
    input, estado,
    h('p', { class: 'nota' }, 'Leo peso, grasa, músculo, agua y el resto de datos. Antes de guardar podrás revisarlos.')));
}

// ---------- Medir: dictado (con las medidas apareciendo al momento) o a mano ----------

function pantallaMedir(el, records) {
  ponerBarra(null);
  pantalla = 'otra';
  const modo = modoDictado();
  const estado = h('p', { class: 'estado', role: 'status', 'aria-live': 'polite' });
  const vivas = h('div', { class: 'medidas-vivas', 'aria-live': 'polite' });
  const boton = h('button', { type: 'button', class: 'captura captura-ancha' }, h('b', {}, 'Dictar medidas'), h('small', {}, modo === 'iphone' ? 'con el dictado del iPhone · sin esperas' : 'grabando audio'));
  const texto = (t, s) => boton.replaceChildren(h('b', {}, t), h('small', {}, s));
  let grabando = false; let dictado = null; let vistas = new Set();
  recorder = recorder || createRecorder({ onTick: () => {}, onAutoStop: () => { if (grabando) boton.click(); } });
  const ondas = crearOndas(() => (modo === 'iphone' ? null : recorder.niveles()), { clase: 'ondas-comida' });
  ondas.nodo.hidden = true;

  // Cada medida entendida aparece como una ficha mientras hablas.
  const pintarVivas = (t) => {
    const a = aMedidas(leerMedidas(t));
    const fichas = Object.keys(a.measurements).map((k) => [k, measureLabel(k) + ' ' + num(a.measurements[k])]);
    if (a.weightKg) fichas.unshift(['peso', 'Peso ' + num(a.weightKg) + ' kg']);
    vivas.replaceChildren(...fichas.map(([k, txt]) => h('span', { class: 'ficha' + (vistas.has(k) ? '' : ' nueva') }, txt)));
    fichas.forEach(([k]) => vistas.add(k));
  };
  const fecha = h('input', { type: 'date', value: todayIsoLocal(), max: todayIsoLocal(), 'aria-label': 'Fecha de las medidas' });

  const terminar = async (t, extra = {}) => {
    const local = leerMedidas(t);
    if (local.completo) {   // todo entendido en el móvil: a revisar sin esperar a nadie
      const a = aMedidas(local);
      pantallaRevision(el, records, Object.assign({ source: 'voice', transcript: t, date: fecha.value, suspicious: sospechosas(summarize(records), a.measurements) }, a, extra));
      return;
    }
    estado.className = 'estado'; estado.textContent = 'Interpretando lo que dijiste…';
    try {
      const r = await call('body.extract', { text: t }, { timeoutMs: 60000 });
      if (vigente(el)) pantallaRevision(el, records, Object.assign({ source: 'voice', date: fecha.value }, r));
    } catch (err) { console.error(err); estado.className = 'estado error'; estado.textContent = err.message; texto('Dictar otra vez', 'o anótalas a mano'); boton.disabled = false; }
  };

  boton.addEventListener('click', async () => {
    if (!grabando) {
      vistas = new Set(); vivas.replaceChildren(); estado.textContent = '';
      try {
        if (modo === 'iphone') {
          dictado = dictado || crearDictado({ onParcial: (t) => { if (grabando) { pintarVivas(t); estado.className = 'estado'; estado.textContent = 'Oigo: ' + t; } },
            onError: (e) => { if (grabando) { estado.className = 'estado error'; estado.textContent = 'El dictado del iPhone no está disponible (' + e + '). Cambia en Ajustes a grabación de audio.'; } } });
          if (!dictado) throw new Error('sin dictado');
          dictado.start();
        } else await recorder.start();
        grabando = true; boton.classList.add('grabando'); texto('Parar', 'di la parte, el lado y los centímetros');
        ondas.nodo.hidden = false; ondas.iniciar();
      } catch (err) { console.error(err); estado.className = 'estado error'; estado.textContent = 'Sin acceso al micrófono. Actívalo en Ajustes de iOS para este sitio.'; }
      return;
    }
    grabando = false; boton.classList.remove('grabando'); ondas.parar(); ondas.nodo.hidden = true; boton.disabled = true; texto('Un momento…', '');
    if (modo === 'iphone') {
      const r = await dictado.stop();
      if (r.error && ERRORES_GRAVES.has(r.error) && !r.texto) { estado.className = 'estado error'; estado.textContent = 'El dictado del iPhone no funcionó aquí. Cambia en Ajustes a grabación de audio.'; boton.disabled = false; texto('Dictar medidas', ''); return; }
      if (!r.texto) { estado.className = 'estado error'; estado.textContent = 'No he oído nada. Vuelve a intentarlo.'; boton.disabled = false; texto('Dictar medidas', ''); return; }
      terminar(r.texto);
      return;
    }
    let clip;
    try { clip = await recorder.stop(); } catch (err) { console.error(err); boton.disabled = false; texto('Dictar medidas', ''); return; }
    recorder.releaseMic();
    estado.className = 'estado'; estado.textContent = 'Interpretando lo que dijiste…';
    try {
      const data = await blobToBase64(clip.blob);
      const r = await call('body.extract', { mime: clip.mime, data }, { timeoutMs: 150000 });
      if (vigente(el)) pantallaRevision(el, records, Object.assign({ source: 'voice', date: fecha.value }, r));
    } catch (err) { console.error(err); estado.className = 'estado error'; estado.textContent = err.message; boton.disabled = false; texto('Dictar otra vez', ''); }
  });

  const salir = () => { if (grabando) { grabando = false; if (dictado) dictado.stop(); else recorder.stop().catch(() => {}); } if (recorder) recorder.releaseMic(); inicio(el, records); };
  el.replaceChildren(h('section', { class: 'anadir-comida' },
    h('div', { class: 'cab-volver' }, h('button', { type: 'button', class: 'volver', 'aria-label': 'Volver a Cuerpo', onClick: salir }, '‹ Cuerpo')),
    h('h2', {}, 'Medir'),
    plegable({ clase: 'cuando', abierto: false, cabecera: h('span', { class: 'cuando-cab' }, h('span', { class: 'etiqueta' }, 'Fecha'), h('span', { class: 'cuando-texto' }, 'Hoy')),
      cuerpo: h('label', {}, 'Día', fecha) }),
    boton, ondas.nodo, vivas, estado,
    h('p', { class: 'nota' }, 'Di cada medida seguida: «cintura 99,5, bíceps derecho 38, izquierdo 37,5, muslo izquierdo 62». También el peso: «peso 84,2».'),
    h('div', { class: 'acciones' },
      h('button', { type: 'button', class: 'btn btn-sec', onClick: () => pantallaRevision(el, records, { measurements: {}, source: 'manual', date: fecha.value }) }, 'Anotar a mano'),
      h('a', { class: 'btn btn-sec', href: '#guia' }, 'Guía para medirte'))));
  fecha.addEventListener('change', () => { el.querySelector('.cuando-texto').textContent = fecha.value === todayIsoLocal() ? 'Hoy' : formatDateEs(fecha.value); });
}

// ---------- Revisar y guardar ----------

function pantallaRevision(el, records, ext) {
  pantalla = 'otra';
  const prev = summarize(records);
  const sospechosasPor = Object.fromEntries((ext.suspicious || []).map((s) => [s.key, s]));
  const inputs = {};
  const campo = (key, etiqueta) => {
    const v = ext.measurements[key];
    const input = h('input', { inputmode: 'decimal', autocomplete: 'off', 'aria-label': measureLabel(key) + ' en centímetros', value: v === undefined ? '' : num(v),
      placeholder: prev[key] ? 'antes ' + num(prev[key].value) : '' });
    inputs[key] = input;
    const s = sospechosasPor[key];
    return h('label', { class: 'campo-medida' + (v !== undefined ? ' relleno' : '') + (s ? ' sospechosa' : '') }, etiqueta, input,
      s ? h('small', { class: 'aviso-medida' }, (s.pct > 0 ? '+' : '−') + String(Math.abs(s.pct)).replace('.', ',') + ' % frente a la última vez: revísalo.') : null);
  };
  const tronco = h('div', { class: 'rejilla-medidas' }, ...TRONCO.map((k) => campo(k, CORTO[k])));
  const pares = PARES.map(([p, et]) => h('div', { class: 'par-medida' }, h('p', { class: 'par-nombre' }, et),
    h('div', { class: 'rejilla' }, campo(p + 'R', 'Derecho'), campo(p + 'L', 'Izquierdo'))));

  const scale = Object.assign({}, ext.scale || {});
  if (ext.weightKg) scale.weightKg = ext.weightKg;
  const camposBascula = ext.source === 'scale' ? SCALE_FIELDS : SCALE_FIELDS.filter((f) => f.key === 'weightKg');
  const scaleInputs = {};
  const filasBascula = camposBascula.map((f) => {
    const input = h('input', { inputmode: 'decimal', autocomplete: 'off', 'aria-label': f.label, value: scale[f.key] === undefined ? '' : num2(scale[f.key]) });
    scaleInputs[f.key] = input;
    return h('label', { class: 'campo-medida' + (scale[f.key] !== undefined ? ' relleno' : '') }, f.label + (f.unit ? ' (' + f.unit + ')' : ''), input);
  });
  const fecha = h('input', { type: 'date', value: ext.date || todayIsoLocal(), max: todayIsoLocal(), 'aria-label': 'Fecha' });
  const estado = h('p', { class: 'estado', role: 'status', 'aria-live': 'polite' });
  const rechazadas = (ext.rejected || []).map((r) => MOTIVOS[r.reason] ? h('p', { class: 'aviso peligro' }, MOTIVOS[r.reason](r)) : null);
  const entendidas = Object.keys(ext.measurements || {}).length + (ext.weightKg ? 1 : 0) + (ext.scale ? Object.keys(ext.scale).length : 0);

  const guardar = async (btn) => {
    const measurementsCm = {};
    for (const m of MEASURES) { const n = parseNum(inputs[m.key].value); if (n !== null) measurementsCm[m.key] = n; }
    const record = { date: fecha.value, source: ext.source };
    let hayBascula = false;
    for (const f of camposBascula) { const n = parseNum(scaleInputs[f.key].value); if (n !== null) { record[f.key] = n; hayBascula = true; } }
    if (!Object.keys(measurementsCm).length && !hayBascula) { estado.className = 'estado error'; estado.textContent = 'Anota al menos una medida o un dato de la báscula.'; return; }
    if (Object.keys(measurementsCm).length) record.measurementsCm = measurementsCm;
    btn.disabled = true; estado.className = 'estado'; estado.textContent = 'Guardando…';
    try { await call('commit', { entity: 'body', record }, { timeoutMs: 60000 }); borrar('cuerpo'); avisar('Medidas guardadas ✓'); if (vigente(el)) { ponerBarra(null); render(el); } }
    catch (err) { console.error(err); btn.disabled = false; estado.className = 'estado error'; estado.textContent = err.message; }
  };

  el.replaceChildren(h('section', { class: 'revision-medidas' },
    h('div', { class: 'cab-volver' }, h('button', { type: 'button', class: 'volver', 'aria-label': 'Volver a Cuerpo', onClick: () => inicio(el, records) }, '‹ Cuerpo')),
    h('h2', {}, ext.source === 'scale' ? 'Revisa la báscula' : ext.source === 'manual' ? 'Anota tus medidas' : 'Revisa las medidas'),
    ext.transcript ? h('p', { class: 'nota' }, 'Oí: «' + ext.transcript + '»') : null,
    ...rechazadas,
    h('div', { class: 'bloque' }, h('label', {}, 'Fecha', fecha), ...filasBascula),
    ext.source === 'scale' ? null : h('div', { class: 'bloque' }, h('p', { class: 'etiqueta' }, 'Tronco (cm)'), tronco),
    ext.source === 'scale' ? null : h('div', { class: 'bloque' }, h('p', { class: 'etiqueta' }, 'Brazos y piernas (cm)'), ...pares),
    h('p', { class: 'nota' }, ext.source === 'scale' ? 'Corrige lo que se haya leído mal. Deja en blanco lo que no quieras guardar.' : 'Deja en blanco lo que no hayas medido. En gris, tu última medida.'),
    estado));
  window.scrollTo(0, 0);
  ponerBarra(h('div', { class: 'barra-contenido' },
    h('div', { class: 'barra-estado' }, h('b', { class: 'sin-guardar' }, 'Sin guardar'), h('span', {}, entendidas ? entendidas + (entendidas === 1 ? ' dato entendido' : ' datos entendidos') : 'Revisa y guarda')),
    h('div', { class: 'barra-acciones' }, h('button', { type: 'button', class: 'btn', onClick: (e) => guardar(e.currentTarget) }, 'Guardar'))));
}
