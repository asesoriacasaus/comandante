// Ajustes de conexión. El resto (objetivo, material, avisos) llega en la Fase 1.
import { getConfig, saveConfig, clearConfig } from '../state.js';
import { parseNum } from '../lib/format.js';
import { limpiarCache } from '../lib/cache.js';
import { ping, call, getUltimoTiempo } from '../api.js';
import { BUILD } from '../version.js';
import { resumenUso } from '../lib/uso-ia.js';
import { leerAhorroLocal } from '../lib/alimentos.js';
import { h } from '../lib/dom.js';
import { modoDictado, fijarModoDictado, reconocedor } from '../lib/dictado.js';

export function render(el) {
  el.innerHTML = `
    <section>
      <p class="etiqueta">Ajustes</p>
      <h2>Conexión</h2>
      <form id="form-conexion" class="card" novalidate>
        <label>URL del Web App
          <input id="api-url" type="url" inputmode="url" autocomplete="off">
        </label>
        <label>Token de la app
          <input id="api-token" type="password" autocomplete="off">
        </label>
        <div class="acciones">
          <button type="submit" class="btn">Guardar</button>
          <button type="button" id="btn-ping" class="btn btn-sec">Probar servidor</button>
          <button type="button" id="btn-ai" class="btn btn-sec">Probar IA</button>
        </div>
        <p id="estado" class="estado" role="status" aria-live="polite"></p>
      </form>
      <h3 class="seccion">Entrenador</h3>
      <form id="form-coach" class="card" novalidate>
        <label>Intensidad del Comandante
          <select id="c-intensidad">
            <option value="baja">Baja: serena, poca arenga</option>
            <option value="media">Media: firme</option>
            <option value="alta">Alta: enérgica y combativa</option>
          </select>
        </label>
        <label>Segundos por repetición (para calcular tu descanso real entre series)
          <input id="c-segrep" inputmode="decimal" autocomplete="off" placeholder="4">
        </label>
        <label>Mensajes del Comandante
          <select id="c-mensajes">
            <option value="ahorro">Ahorro: frases guardadas y tus datos (casi sin gastar IA)</option>
            <option value="ia">A medida: un mensaje nuevo de la IA en cada sesión</option>
          </select>
        </label>
        <div class="acciones"><button type="submit" class="btn">Guardar</button></div>
        <p id="estado-coach" class="estado" role="status" aria-live="polite"></p>
      </form>
      <h3 class="seccion">Comida</h3>
      <form id="form-comida" class="card" novalidate>
        <label>Lo que no comes, alergias o preferencias (para las recetas)
          <textarea id="c-notas" rows="3" maxlength="300" placeholder="Ej.: no me gusta el pescado azul; sin lactosa; poco tiempo para cocinar entre semana"></textarea>
        </label>
        <div class="acciones"><button type="submit" class="btn">Guardar</button></div>
        <p id="estado-comida" class="estado" role="status" aria-live="polite"></p>
      </form>
      <h3 class="seccion">Dictado de series</h3>
      <div class="card">
        <label>Cómo se dicta en la sesión
          <select id="c-dictado">
            <option value="iphone">Dictado del iPhone (gratis; la IA solo si no se entiende)</option>
            <option value="audio">Grabación de audio (la interpreta siempre la IA)</option>
          </select>
        </label>
        <p class="nota" id="nota-dictado">El dictado del iPhone usa el reconocimiento de voz del sistema (Apple). Si en tu iPhone no funciona dentro de la app, se pasa solo a grabar audio.</p>
      </div>
      <h3 class="seccion">Uso de la IA</h3>
      <div class="card" id="caja-uso">
        <p class="nota">Cargando…</p>
      </div>
      <h3 class="seccion">Velocidad</h3>
      <div class="card">
        <p class="nota">Mide cuánto tarda cada paso: «Total» es lo que esperas tú; «servidor» es el tiempo dentro del servidor. La diferencia es la red y el arranque en frío. Si ves tiempos altos, mándamelos.</p>
        <div class="acciones"><button type="button" id="btn-velocidad" class="btn btn-sec">Medir velocidad</button></div>
        <pre id="vista-velocidad" class="salida" hidden></pre>
      </div>
      <h3 class="seccion">Correo semanal</h3>
      <div class="card">
        <p class="nota">Cada domingo recibes el balance y el plan de la semana siguiente. Aquí puedes ver cómo sería ahora mismo o enviarlo ya.</p>
        <div class="acciones">
          <button type="button" id="btn-prev" class="btn btn-sec">Vista previa</button>
          <button type="button" id="btn-enviar" class="btn btn-sec">Enviar ahora</button>
        </div>
        <p id="estado-semanal" class="estado" role="status" aria-live="polite"></p>
        <pre id="vista-semanal" class="salida" hidden></pre>
      </div>
      <div id="pasar-nuevo" hidden>
        <h3 class="seccion">Pasar a elcomandante.eu</h3>
        <div class="card">
          <p class="nota">Manda al servidor nuevo, directamente desde Google y sin pasar por el móvil, tus claves (clave y modelos de Gemini, personalidad del entrenador) o todos tus datos (entrenos, comidas, carreras, cuerpo, plan y ajustes). Aquí no se borra nada. Usa el código de traspaso que te da elcomandante.eu en Ajustes.</p>
          <label>Código <input id="pasar-codigo" inputmode="numeric" autocomplete="off" placeholder="1234-5678"></label>
          <div class="acciones"><button type="button" id="btn-pasar-datos" class="btn">Pasar mis datos</button><button type="button" id="btn-pasar" class="btn btn-sec">Pasar mis claves</button></div>
          <p id="estado-pasar" class="estado" role="status" aria-live="polite"></p>
        </div>
      </div>
      <h3 class="seccion">Copia de seguridad</h3>
      <div class="card">
        <p class="nota">Descarga todos tus datos en un archivo para guardarlo tú. Para restaurarlos, elige ese archivo: se fusionan con lo que ya tienes y no se borra nada.</p>
        <div class="acciones"><button type="button" id="btn-exportar" class="btn btn-sec">Exportar mis datos</button></div>
        <label>Importar una copia <input id="f-importar" type="file" accept="application/json,.json"></label>
        <p id="estado-copia" class="estado" role="status" aria-live="polite"></p>
      </div>
      <h3 class="seccion">Material</h3>
      <form id="form-material" class="card" novalidate>
        <label>Peso de la barra olímpica (kg)<input id="m-barra" inputmode="decimal" autocomplete="off"></label>
        <label>Peso de la barra Z (kg)<input id="m-z" inputmode="decimal" autocomplete="off"></label>
        <label>Salto entre mancuernas (kg)<input id="m-mancuerna" inputmode="decimal" autocomplete="off"></label>
        <label>Salto de las placas de la pila (kg)<input id="m-pila" inputmode="decimal" autocomplete="off"></label>
        <div class="acciones"><button type="submit" class="btn">Guardar material</button></div>
        <p id="estado-material" class="estado" role="status" aria-live="polite"></p>
      </form>
      <p class="nota">Versión de la app: ${BUILD.slice(0, 8)}</p>
      <p class="nota">El token se guarda solo en este dispositivo. Cambiarlo en el servidor invalida todos los clientes.</p>
      <div class="acciones"><button type="button" id="btn-salir" class="btn btn-sec">Cerrar sesión en este dispositivo</button></div>
    </section>`;

  const cfg = getConfig();
  if (cfg.propio) ajustesServidorPropio(el);
  const urlInput = el.querySelector('#api-url');
  const tokenInput = el.querySelector('#api-token');
  const estado = el.querySelector('#estado');
  urlInput.value = cfg.apiUrl;
  tokenInput.value = cfg.token;
  const mostrar = (msg, tipo = '') => { estado.textContent = msg; estado.className = 'estado ' + tipo; };
  const guardar = () => saveConfig({ apiUrl: urlInput.value, token: tokenInput.value });

  el.querySelector('#form-conexion').addEventListener('submit', (ev) => {
    ev.preventDefault();
    guardar();
    mostrar('Ajustes guardados', 'ok');
  });
  el.querySelector('#btn-ping').addEventListener('click', async () => {
    guardar(); mostrar('Probando servidor…');
    try { const d = await ping(); mostrar('Servidor correcto. Versión ' + d.version, 'ok'); }
    catch (err) { mostrar(err.message, 'error'); }
  });
  el.querySelector('#btn-ai').addEventListener('click', async () => {
    guardar(); mostrar('Probando la IA…');
    try { const d = await call('ping.ai', {}, { timeoutMs: 60000 }); mostrar('IA correcta (' + d.model + ', ' + d.ms + ' ms)', 'ok'); }
    catch (err) { mostrar(err.message, 'error'); }
  });
  const campos = { barbellKg: '#m-barra', ezBarKg: '#m-z', dumbbellStepKg: '#m-mancuerna', stackStepKg: '#m-pila' };
  const estadoM = el.querySelector('#estado-material');
  const mostrarM = (msg, tipo = '') => { estadoM.textContent = msg; estadoM.className = 'estado ' + tipo; };
  if (cfg.apiUrl && cfg.token) {
    call('settings.get', {}, { timeoutMs: 60000 }).then((s) => {
      if (el.dataset.route !== 'ajustes') return;
      for (const [k, sel] of Object.entries(campos)) el.querySelector(sel).value = String(s.equipment[k]).replace('.', ',');
      if (s.coach && s.coach.intensity) el.querySelector('#c-intensidad').value = s.coach.intensity;
      el.querySelector('#c-mensajes').value = (s.coach && s.coach.messages) || 'ahorro';
      el.querySelector('#c-segrep').value = String((s.training && s.training.secPerRep) || 4).replace('.', ',');
      el.querySelector('#c-notas').value = (s.nutrition && s.nutrition.foodNotes) || '';
    }).catch((err) => { console.error(err); mostrarM('No se pudo leer el material: ' + err.message, 'error'); });
  }
  const selDictado = el.querySelector('#c-dictado');
  selDictado.value = modoDictado();
  if (!reconocedor()) { selDictado.value = 'audio'; selDictado.disabled = true; el.querySelector('#nota-dictado').textContent = 'Este navegador no ofrece dictado del sistema: se graba audio.'; }
  selDictado.addEventListener('change', () => fijarModoDictado(selDictado.value));
  // Uso de la IA del mes: llamadas hechas y ahorradas (servidor y este móvil).
  const cajaUso = el.querySelector('#caja-uso');
  const pintarUso = (servidor) => {
    const r = resumenUso(servidor, leerAhorroLocal(localStorage), new Date().toISOString().slice(0, 7));
    const filas = (lista) => h('ul', { class: 'lista-uso' }, lista.map(([n, v]) => h('li', {}, h('span', {}, n), h('b', {}, String(v)))));
    cajaUso.replaceChildren(
      h('div', { class: 'resumen' },
        h('div', { class: 'dato' }, h('span', { class: 'valor' }, String(r.llamadas)), h('span', { class: 'dato-que' }, 'llamadas a la IA')),
        h('div', { class: 'dato' }, h('span', { class: 'valor' }, String(r.ahorradas)), h('span', { class: 'dato-que' }, 'ahorradas')),
        h('div', { class: 'dato' }, h('span', { class: 'valor' }, r.pct + '\u00a0%'), h('span', { class: 'dato-que' }, 'sin gastar'))),
      r.vias.length ? h('div', {}, h('p', { class: 'etiqueta' }, 'Cómo se ha ahorrado'), filas(r.vias)) : null,
      r.modelos.length ? h('div', {}, h('p', { class: 'etiqueta' }, 'Llamadas por modelo'), filas(r.modelos)) : null,
      h('p', { class: 'nota' }, 'Este mes. Las comidas con alimentos que ya conoces, las repetidas, los suplementos comunes y las peticiones repetidas no gastan IA; los audios, las fotos y lo nuevo sí.'));
  };
  pintarUso(null);
  if (cfg.apiUrl && cfg.token) call('ai.usage', {}, { timeoutMs: 30000, silent: true }).then((r) => { if (el.dataset.route === 'ajustes') pintarUso(r.uso); }).catch(() => {});
  el.querySelector('#btn-velocidad').addEventListener('click', async (ev) => {
    const salida = el.querySelector('#vista-velocidad');
    const btn = ev.currentTarget; btn.disabled = true; salida.hidden = false; salida.textContent = 'Midiendo…';
    const lineas = [];
    const pasos = [['ping', 'Servidor despierto (ping)'], ['ping', 'Segundo ping'], ['settings.get', 'Leer ajustes (1.ª vez)'], ['settings.get', 'Leer ajustes (2.ª vez)'], ['plan.state', 'Estado del plan']];
    for (const [accion, nombre] of pasos) {
      try {
        await call(accion, {}, { timeoutMs: 60000 });
        const t = getUltimoTiempo();
        lineas.push(nombre.padEnd(28) + ' total ' + String(t.total).padStart(5) + ' ms · servidor ' + (t.server === null ? '   ?' : String(t.server).padStart(5)) + ' ms');
      } catch (err) { lineas.push(nombre.padEnd(28) + ' error: ' + err.message); }
      salida.textContent = lineas.join('\n');
    }
    btn.disabled = false;
  });

  const estS = el.querySelector('#estado-semanal');
  const salidaS = el.querySelector('#vista-semanal');
  const semanal = async (dryRun) => {
    estS.className = 'estado'; estS.textContent = dryRun ? 'Preparando la vista previa…' : 'Enviando…'; salidaS.hidden = true;
    try {
      const r = await call('weekly.review', { dryRun, force: !dryRun }, { timeoutMs: 170000 });
      estS.className = 'estado ok'; estS.textContent = dryRun ? 'Vista previa de ' + r.subject : 'Enviado: ' + r.subject;
      salidaS.hidden = false; salidaS.textContent = r.text || '';
    } catch (err) { console.error(err); estS.className = 'estado error'; estS.textContent = err.message; }
  };
  el.querySelector('#btn-prev').addEventListener('click', () => semanal(true));
  el.querySelector('#btn-enviar').addEventListener('click', () => { if (confirm('¿Enviar ahora el correo semanal?')) semanal(false); });

  if (!cfg.propio) {
    el.querySelector('#pasar-nuevo').hidden = false;
    const estP = el.querySelector('#estado-pasar');
    el.querySelector('#btn-pasar').addEventListener('click', async () => {
      const codigo = el.querySelector('#pasar-codigo').value.trim();
      if (!codigo) { estP.className = 'estado error'; estP.textContent = 'Escribe el código.'; return; }
      estP.className = 'estado'; estP.textContent = 'Enviando…';
      try {
        const r = await call('servidor.pasarAjustes', { codigo }, { timeoutMs: 60000 });
        estP.className = 'estado ok'; estP.textContent = 'Hecho: ' + (r.guardados.length ? r.guardados.length + ' ajustes guardados en elcomandante.eu' : 'no había ajustes que pasar');
      } catch (err) { console.error(err); estP.className = 'estado error'; estP.textContent = err.message; }
    });
  }

  if (!cfg.propio) {
    const estP = el.querySelector('#estado-pasar');
    el.querySelector('#btn-pasar-datos').addEventListener('click', async () => {
      const codigo = el.querySelector('#pasar-codigo').value.trim();
      if (!codigo) { estP.className = 'estado error'; estP.textContent = 'Escribe el código.'; return; }
      estP.className = 'estado'; estP.textContent = 'Copiando todos tus datos… (puede tardar un minuto)';
      try {
        const r = await call('servidor.pasarDatos', { codigo }, { timeoutMs: 170000 });
        estP.className = 'estado ok'; estP.textContent = 'Hecho: ' + r.documentos + ' archivos copiados a elcomandante.eu. Ábrela y comprueba tu historial.';
      } catch (err) { console.error(err); estP.className = 'estado error'; estP.textContent = err.message; }
    });
  }

  const estC = el.querySelector('#estado-copia');
  const copia = (m, t = '') => { estC.textContent = m; estC.className = 'estado ' + t; };
  el.querySelector('#btn-exportar').addEventListener('click', async () => {
    copia('Preparando la copia…');
    try {
      const data = await call('export.all', {}, { timeoutMs: 170000 });
      const url = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' }));
      const enlace = document.createElement('a');
      enlace.href = url; enlace.download = 'comandante-' + new Date().toISOString().slice(0, 10) + '.json';
      document.body.append(enlace); enlace.click(); enlace.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
      copia('Copia generada.', 'ok');
    } catch (err) { console.error(err); copia(err.message, 'error'); }
  });
  el.querySelector('#f-importar').addEventListener('change', async (ev) => {
    const f = ev.target.files && ev.target.files[0];
    if (!f) return;
    if (f.size > 5.5 * 1024 * 1024) { copia('El archivo es demasiado grande para importarlo de una vez (máximo 5,5 MB).', 'error'); return; }
    let data;
    try { data = JSON.parse(await f.text()); } catch (_) { copia('El archivo no es un JSON válido.', 'error'); return; }
    if (!confirm('¿Importar esta copia? Se fusionará con tus datos actuales.')) { ev.target.value = ''; return; }
    copia('Importando…');
    try {
      const r = await call('import.all', { data }, { timeoutMs: 170000 });
      copia('Importado: ' + r.sessions + ' sesiones, ' + r.runs + ' carreras, ' + r.meals + ' comidas, ' + r.body + ' registros de cuerpo y ' + (r.bienestar || 0) + ' días de cómo te sientes.', 'ok');
    } catch (err) { console.error(err); copia(err.message, 'error'); }
    ev.target.value = '';
  });

  el.querySelector('#form-coach').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const e = el.querySelector('#estado-coach');
    e.textContent = 'Guardando…'; e.className = 'estado';
    const spr = parseNum(el.querySelector('#c-segrep').value);
    if (spr !== null && !(spr >= 1 && spr <= 15)) { e.textContent = 'Los segundos por repetición van de 1 a 15.'; e.className = 'estado error'; return; }
    const patch = { coach: { intensity: el.querySelector('#c-intensidad').value, messages: el.querySelector('#c-mensajes').value } };
    if (spr !== null) patch.training = { secPerRep: spr };
    try { await call('settings.update', { patch }, { timeoutMs: 60000 }); e.textContent = 'Guardado.'; e.className = 'estado ok'; }
    catch (err) { console.error(err); e.textContent = err.message; e.className = 'estado error'; }
  });
  el.querySelector('#form-comida').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const e = el.querySelector('#estado-comida');
    e.textContent = 'Guardando…'; e.className = 'estado';
    try { await call('settings.update', { patch: { nutrition: { foodNotes: el.querySelector('#c-notas').value.trim().slice(0, 300) } } }, { timeoutMs: 60000 }); e.textContent = 'Guardado. Se tendrá en cuenta en las próximas recetas.'; e.className = 'estado ok'; }
    catch (err) { console.error(err); e.textContent = err.message; e.className = 'estado error'; }
  });
  el.querySelector('#form-material').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const equipment = {};
    for (const [k, sel] of Object.entries(campos)) equipment[k] = parseNum(el.querySelector(sel).value);
    if (Object.values(equipment).some((v) => v === null || v <= 0)) { mostrarM('Rellena los cuatro valores con números mayores que cero.', 'error'); return; }
    mostrarM('Guardando…');
    try { await call('settings.update', { patch: { equipment } }, { timeoutMs: 60000 }); mostrarM('Material guardado. Se aplica a las series nuevas.', 'ok'); }
    catch (err) { console.error(err); mostrarM(err.message, 'error'); }
  });

  el.querySelector('#btn-salir').addEventListener('click', async () => {
    if (cfg.propio) { try { const m = await import('../lib/acceso.js'); await m.salir(); } catch (_) { /* nada */ } limpiarCache(); location.reload(); return; }
    clearConfig();
    limpiarCache();
    urlInput.value = ''; tokenInput.value = '';
    mostrar('Sesión cerrada en este dispositivo', 'ok');
  });
}

/**
 * Servidor propio (elcomandante.eu): en lugar de URL y token, el acceso con Face ID y los ajustes del servidor que antes
 * estaban en las Propiedades del script de Apps Script (clave y modelos de Gemini, persona). La clave nunca se muestra.
 */
function ajustesServidorPropio(el) {
  const form = el.querySelector('#form-conexion');
  el.querySelector('h2').textContent = 'Acceso y servidor';
  const nota = [...el.querySelectorAll('.nota')].find((n) => /token se guarda/.test(n.textContent));
  if (nota) nota.textContent = 'Entras con Face ID. Tus datos y la clave de Gemini se guardan en tu servidor (elcomandante.eu), nunca en el móvil.';
  const estado = h('p', { class: 'estado', role: 'status', 'aria-live': 'polite' });
  const ok = (m) => { estado.className = 'estado ok'; estado.textContent = m; };
  const mal = (m) => { estado.className = 'estado error'; estado.textContent = m; };
  const clave = h('input', { type: 'password', autocomplete: 'off', placeholder: 'Pega aquí la clave de Gemini' });
  const campos = { GEMINI_MODEL_FAST: h('input', { autocomplete: 'off' }), GEMINI_MODEL_SMART: h('input', { autocomplete: 'off' }), GEMINI_MODEL_CLIP: h('input', { autocomplete: 'off', placeholder: 'Opcional' }) };
  const persona = h('textarea', { rows: 4, placeholder: 'Opcional: la personalidad del entrenador' });
  const correoDe = h('input', { type: 'email', autocomplete: 'off', placeholder: 'buzón de Hostinger que envía' });
  const correoClave = h('input', { type: 'password', autocomplete: 'off', placeholder: 'Contraseña de ese buzón' });
  const correoPara = h('input', { type: 'email', autocomplete: 'off', placeholder: 'Vacío: al mismo buzón' });
  const estadoCorreo = h('p', { class: 'nota' }, '');
  const estadoClave = h('p', { class: 'nota' }, 'Comprobando…');
  const pintar = (d) => {
    estadoClave.textContent = d.claveGemini ? 'Clave de Gemini guardada en el servidor ✓' : 'Falta la clave de Gemini: sin ella la IA no funciona.';
    Object.keys(campos).forEach((k) => { campos[k].value = d[k] || ''; });
    persona.value = d.PERSONA_PROMPT || '';
    correoDe.value = d.CORREO_DE || ''; correoPara.value = d.CORREO_PARA || '';
    estadoCorreo.textContent = d.claveCorreo ? 'Contraseña del buzón guardada en el servidor ✓' : 'Sin buzón no llegan el correo semanal ni los avisos.';
  };
  const pedir = (cuerpo) => fetch('/api/servidor', cuerpo ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo), credentials: 'same-origin' } : { credentials: 'same-origin', cache: 'no-store' })
    .then((r) => r.json()).then((d) => { if (!d.ok) throw new Error((d.error && d.error.message) || 'Error'); return d; });
  pedir().then(pintar).catch((e) => { estadoClave.textContent = e.message; });
  const guardar = h('button', { type: 'submit', class: 'btn' }, 'Guardar');
  const probar = h('button', { type: 'button', class: 'btn btn-sec' }, 'Probar IA');
  const otro = h('button', { type: 'button', class: 'btn btn-sec' }, 'Añadir este dispositivo con Face ID');
  const traer = h('button', { type: 'button', class: 'btn btn-sec' }, 'Traer datos o claves de la app antigua');
  const probarCorreo = h('button', { type: 'button', class: 'btn btn-sec' }, 'Probar correo');
  // Los campos de URL y token quedan ocultos (el resto de Ajustes sigue contando con ellos).
  [...form.children].forEach((n) => { n.hidden = true; });
  form.append(
    h('label', {}, 'Clave de Gemini', clave), estadoClave,
    h('label', {}, 'Modelo rápido', campos.GEMINI_MODEL_FAST), h('label', {}, 'Modelo potente', campos.GEMINI_MODEL_SMART), h('label', {}, 'Modelo para el dictado', campos.GEMINI_MODEL_CLIP),
    h('label', {}, 'Personalidad del entrenador', persona),
    h('p', { class: 'etiqueta' }, 'Correo semanal y avisos'),
    h('label', {}, 'Enviar desde', correoDe), h('label', {}, 'Contraseña del buzón', correoClave), estadoCorreo, h('label', {}, 'Enviar a', correoPara),
    h('div', { class: 'acciones' }, guardar, probar, probarCorreo, traer, otro), estado);
  probarCorreo.addEventListener('click', async () => {
    estado.className = 'estado'; estado.textContent = 'Enviando un correo de prueba…';
    try {
      const r = await fetch('/api/servidor/correo-prueba', { method: 'POST', credentials: 'same-origin' }).then((x) => x.json());
      if (!r.ok) throw new Error((r.error && r.error.message) || 'Error');
      ok('Correo de prueba enviado a ' + r.para + '. Mira tu bandeja (y el spam).');
    } catch (e) { mal(e.message); }
  });
  traer.addEventListener('click', async () => {
    try {
      const r = await fetch('/api/servidor/traspaso', { method: 'POST', credentials: 'same-origin' }).then((x) => x.json());
      if (!r.ok) throw new Error((r.error && r.error.message) || 'Error');
      ok('Código de traspaso: ' + r.codigo + ' (vale 30 minutos). En la app antigua: Ajustes, Pasar a elcomandante.eu, y pulsa Pasar mis datos o Pasar mis claves.');
    } catch (e) { mal(e.message); }
  });
  form.addEventListener('submit', async (ev) => {
    ev.preventDefault(); ev.stopImmediatePropagation();
    const cuerpo = { PERSONA_PROMPT: persona.value };
    Object.keys(campos).forEach((k) => { cuerpo[k] = campos[k].value; });
    if (clave.value.trim()) cuerpo.GEMINI_API_KEY = clave.value.trim();
    cuerpo.CORREO_DE = correoDe.value.trim(); cuerpo.CORREO_PARA = correoPara.value.trim();
    if (correoClave.value) cuerpo.CORREO_CLAVE = correoClave.value;
    try { pintar(await pedir(cuerpo)); clave.value = ''; correoClave.value = ''; ok('Guardado en el servidor'); } catch (e) { mal(e.message); }
  }, true);
  probar.addEventListener('click', async () => { estado.className = 'estado'; estado.textContent = 'Probando la IA…';
    try { const d = await call('ping.ai', {}, { timeoutMs: 60000 }); ok('IA correcta (' + d.model + ', ' + d.ms + ' ms)'); } catch (e) { mal(e.message); } });
  otro.addEventListener('click', async () => { estado.className = 'estado'; estado.textContent = 'Mira al dispositivo…';
    try { const m = await import('../lib/acceso.js'); await m.registrar(null, 'Otro dispositivo'); ok('Dispositivo añadido'); } catch (e) { mal(e.message); } });
}
