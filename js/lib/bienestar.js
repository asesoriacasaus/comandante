// Cómo me siento: energía, hinchazón, dolores, sueño y notas del día, a toques. Solo el pantallazo del sueño usa la IA.
// Lo que se anota alimenta al Comandante: el mensaje del día, las recetas y el correo semanal.
import { call } from '../api.js';
import { h } from './dom.js';
import { abrirHoja } from './hoja.js';
import { todayIsoLocal, formatDateEs, parseNum } from './format.js';
import { blobToBase64, shrinkImage } from './media.js';

export const ENERGIA = ['', 'Agotado', 'Flojo', 'Normal', 'Bien', 'A tope'];
export const HINCHAZON = ['Nada', 'Leve', 'Notable', 'Mucha'];
const NIVEL_DOLOR = ['', 'Leve', 'Molesta', 'Fuerte'];
const ZONAS = ['Rodilla', 'Espalda baja', 'Hombro', 'Codo', 'Muñeca', 'Cuello', 'Cadera', 'Tobillo', 'Cabeza', 'Tripa'];
const CALIDAD = ['', 'Fatal', 'Mal', 'Regular', 'Bien', 'Genial'];
const EXTRA_SUENO = [['deepMin', 'profundo', ' min'], ['remMin', 'REM', ' min'], ['awakenings', 'despertares', ''], ['score', 'puntuación', ''],
  ['restingHr', 'pulso en reposo', ' lpm'], ['hrv', 'VFC', ' ms']];

const coma = (n) => String(n).replace('.', ',');
const poner = (nodo, ...hijos) => nodo.replaceChildren(...hijos.flat().filter(Boolean));

/** Fichas cortas con lo anotado. Pura. */
export function resumenFichas(rec) {
  if (!rec) return [];
  const f = [];
  if (rec.energy) f.push('Energía: ' + ENERGIA[rec.energy].toLowerCase());
  if (rec.bloating !== undefined && rec.bloating !== null) f.push('Hinchazón: ' + HINCHAZON[rec.bloating].toLowerCase());
  if (rec.sleep && rec.sleep.hours !== undefined) f.push('Sueño: ' + coma(rec.sleep.hours) + ' h');
  (rec.pains || []).forEach((p) => f.push(p.zone + (p.level >= 3 ? ' (fuerte)' : '')));
  return f;
}

/** Tarjeta de Hoy: invita a anotar o resume lo anotado. */
export function tarjetaBienestar(rec, onGuardado) {
  const fichas = resumenFichas(rec);
  return h('button', { type: 'button', class: 'card bienestar-tarjeta', onClick: () => abrirBienestar(rec, onGuardado) },
    h('span', { class: 'bienestar-cab' }, h('b', {}, fichas.length ? 'Cómo te sientes hoy' : '¿Cómo te sientes hoy?'), h('span', { class: 'enlace-falso' }, fichas.length ? 'Editar' : 'Anotar')),
    fichas.length ? h('span', { class: 'chips-datos' }, fichas.map((t) => h('span', { class: 'chip' }, t)))
      : h('small', {}, 'Energía, hinchazón, dolores y sueño. Con esto el Comandante ajusta dieta y entreno.'));
}

/** Hoja para anotar el día. onGuardado(record, aviso) al guardar. */
export function abrirBienestar(rec, onGuardado) {
  const fecha = (rec && rec.date) || todayIsoLocal();
  const st = {
    energy: rec && rec.energy ? rec.energy : null,
    bloating: rec && rec.bloating !== undefined ? rec.bloating : null,
    pains: rec && rec.pains ? rec.pains.map((p) => Object.assign({}, p)) : [],
    sleep: rec && rec.sleep ? Object.assign({}, rec.sleep) : {},
    notes: (rec && rec.notes) || ''
  };
  let suenoOtroDia = null;   // { date, sleep } si el pantallazo es de otra noche
  const estado = h('p', { class: 'estado', role: 'status', 'aria-live': 'polite' });

  const grupoChips = (valores, actual, alElegir, desde = 0) => h('div', { class: 'porcentajes' }, valores.map((t, i) => (i < desde ? null
    : h('button', { type: 'button', class: 'chip chip-boton' + (actual === i ? ' activo' : ''), 'aria-pressed': String(actual === i),
      onClick: () => { alElegir(actual === i ? null : i); pintar(); } }, t))));

  const energia = h('div'); const hinchazon = h('div'); const dolores = h('div'); const sueno = h('div');
  const horas = h('input', { type: 'text', inputmode: 'decimal', placeholder: 'Ej.: 7,5', 'aria-label': 'Horas dormidas', class: 'bienestar-horas' });
  horas.value = st.sleep.hours !== undefined ? coma(st.sleep.hours) : '';
  const otra = h('input', { type: 'text', maxlength: '40', placeholder: 'Otra zona', 'aria-label': 'Otra zona con dolor' });
  const notas = h('textarea', { rows: '2', maxlength: '300', placeholder: 'Algo más: digestión, estrés, cómo has comido…', 'aria-label': 'Notas' });
  notas.value = st.notes;
  const fichero = h('input', { type: 'file', accept: 'image/*', hidden: true, 'aria-label': 'Pantallazo del sueño' });
  const botonPantallazo = h('button', { type: 'button', class: 'captura captura-ancha', onClick: () => fichero.click() },
    h('b', {}, 'Pantallazo del sueño'), h('small', {}, 'de Salud, tu reloj, Garmin, Oura…'));

  const anadirZona = (z) => {
    const zona = String(z || '').trim().slice(0, 40);
    if (!zona || st.pains.length >= 8 || st.pains.some((p) => p.zone.toLowerCase() === zona.toLowerCase())) return;
    st.pains.push({ zone: zona, level: 1 }); pintar();
  };
  otra.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); anadirZona(otra.value); otra.value = ''; } });

  function pintar() {
    poner(energia, h('p', { class: 'etiqueta' }, 'Energía'), grupoChips(ENERGIA, st.energy, (v) => { st.energy = v; }, 1));
    poner(hinchazon, h('p', { class: 'etiqueta' }, 'Hinchazón'), grupoChips(HINCHAZON, st.bloating, (v) => { st.bloating = v; }));
    const usadas = st.pains.map((p) => p.zone.toLowerCase());
    poner(dolores, h('p', { class: 'etiqueta' }, 'Dolores o molestias'),
      st.pains.map((p, i) => h('div', { class: 'bienestar-dolor' },
        h('b', {}, p.zone),
        grupoChips(NIVEL_DOLOR, p.level, (v) => { p.level = v || 1; }, 1),
        h('button', { type: 'button', class: 'enlace', 'aria-label': 'Quitar ' + p.zone, onClick: () => { st.pains.splice(i, 1); pintar(); } }, 'Quitar'))),
      h('div', { class: 'porcentajes' }, ZONAS.filter((z) => !usadas.includes(z.toLowerCase())).map((z) =>
        h('button', { type: 'button', class: 'chip chip-boton', onClick: () => anadirZona(z) }, '+ ' + z))),
      h('div', { class: 'bienestar-otra' }, otra, h('button', { type: 'button', class: 'btn btn-sec', onClick: () => { anadirZona(otra.value); otra.value = ''; } }, 'Añadir')),
      st.pains.some((p) => p.level >= 3) ? h('p', { class: 'aviso' }, 'Un dolor fuerte o que se repite merece que lo vea un profesional. Mientras, no cargues esa zona.') : null);
    const extra = EXTRA_SUENO.filter(([k]) => st.sleep[k] !== undefined).map(([k, t, u]) => h('span', { class: 'chip' }, t + ' ' + coma(st.sleep[k]) + u));
    if (st.sleep.bed && st.sleep.wake) extra.unshift(h('span', { class: 'chip' }, st.sleep.bed + ' a ' + st.sleep.wake));
    poner(sueno, h('p', { class: 'etiqueta' }, 'Sueño de anoche'), botonPantallazo, fichero,
      h('label', { class: 'bienestar-fila' }, h('span', {}, 'Horas dormidas'), horas),
      h('p', { class: 'nota' }, '¿Qué tal has dormido?'), grupoChips(CALIDAD, st.sleep.quality || null, (v) => { if (v) st.sleep.quality = v; else delete st.sleep.quality; }, 1),
      extra.length ? h('div', { class: 'chips-datos' }, extra) : null,
      suenoOtroDia ? h('p', { class: 'aviso' }, 'El pantallazo es de la noche que terminó el ' + formatDateEs(suenoOtroDia.date) + ': se guardará en ese día.') : null);
  }

  fichero.addEventListener('change', async () => {
    const f = fichero.files && fichero.files[0]; fichero.value = '';
    if (!f) return;
    botonPantallazo.disabled = true; estado.className = 'estado'; estado.textContent = 'Leyendo el pantallazo…';
    try {
      const data = await blobToBase64(await shrinkImage(f));
      const r = await call('bienestar.sleepImage', { mime: 'image/jpeg', data }, { timeoutMs: 150000 });
      const leido = Object.assign({}, r.sleep);
      if (r.date && r.date !== fecha) {
        suenoOtroDia = { date: r.date, sleep: leido };
        estado.textContent = 'Leído. Revisa los datos y guarda.';
      } else {
        suenoOtroDia = null;
        st.sleep = Object.assign({}, st.sleep, leido);
        if (leido.hours !== undefined) horas.value = coma(leido.hours);
        estado.textContent = (r.rejected || []).length ? 'Leído. He descartado algún dato que no cuadraba: revísalo.' : 'Leído. Revisa los datos y guarda.';
      }
      estado.className = 'estado ok';
      pintar();
    } catch (err) { estado.className = 'estado error'; estado.textContent = err.message; }
    botonPantallazo.disabled = false;
  });

  const guardarBtn = h('button', { type: 'button', class: 'btn btn-ancho' }, 'Guardar');
  const hoja = abrirHoja({ titulo: 'Cómo te sientes', subtitulo: formatDateEs(fecha), clase: 'bienestar-hoja', alta: true,
    contenido: [energia, hinchazon, sueno, dolores, h('div', {}, h('p', { class: 'etiqueta' }, 'Notas'), notas),
      h('div', { class: 'acciones' }, guardarBtn), estado,
      h('p', { class: 'nota' }, 'Es orientativo: el Comandante no diagnostica. Ante un dolor fuerte o que no se va, consulta a un profesional.')] });
  pintar();

  guardarBtn.addEventListener('click', async () => {
    const txt = horas.value.trim();
    const n = txt ? parseNum(txt) : null;
    if (txt && (n === null || Number.isNaN(n) || n < 0 || n > 16)) { estado.className = 'estado error'; estado.textContent = 'Las horas de sueño van de 0 a 16.'; return; }
    const sleep = Object.assign({}, st.sleep);
    if (n === null) delete sleep.hours; else sleep.hours = n;
    if (!sleep.source && Object.keys(sleep).length) sleep.source = 'manual';
    const record = { date: fecha, energy: st.energy, bloating: st.bloating, pains: st.pains, sleep: Object.keys(sleep).length ? sleep : null,
      notes: notas.value.trim() || null };
    guardarBtn.disabled = true; estado.className = 'estado'; estado.textContent = 'Guardando…';
    try {
      if (suenoOtroDia) await call('bienestar.save', { record: { date: suenoOtroDia.date, sleep: suenoOtroDia.sleep }, unirSueno: true }, { timeoutMs: 60000 });
      const r = await call('bienestar.save', { record }, { timeoutMs: 60000 });
      await hoja.cerrar();
      if (onGuardado) onGuardado(r.record, r.aviso || null);
    } catch (err) { guardarBtn.disabled = false; estado.className = 'estado error'; estado.textContent = err.message; }
  });
}
