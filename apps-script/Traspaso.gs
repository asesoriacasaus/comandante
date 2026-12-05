/**
 * Traspaso a elcomandante.eu: manda las claves y modelos de Gemini y la persona desde las Propiedades del script al
 * servidor nuevo, sin pasar por el móvil. El destino es fijo y el servidor solo las acepta con un código de un solo
 * uso (de activación o de traspaso). La respuesta nunca incluye los valores.
 */
const TRASPASO_DESTINO_ = 'https://elcomandante.eu/api/acceso/ajustes';
const TRASPASO_CLAVES_ = ['GEMINI_API_KEY', 'GEMINI_MODEL_FAST', 'GEMINI_MODEL_SMART', 'GEMINI_MODEL_CLIP', 'PERSONA_PROMPT'];

function pasarAjustes(p) {
  const codigo = String((p && p.codigo) || '').trim();
  if (!/^\d{4}-?\d{4}$/.test(codigo)) throw { code: 'VALIDATION', message: 'Escribe el código de 8 cifras que te da elcomandante.eu' };
  const props = PropertiesService.getScriptProperties();
  const ajustes = {};
  TRASPASO_CLAVES_.forEach((k) => { const v = props.getProperty(k); if (v) ajustes[k] = v; });
  const res = UrlFetchApp.fetch(TRASPASO_DESTINO_, {
    method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    payload: JSON.stringify({ codigo: codigo.replace(/^(\d{4})(\d{4})$/, '$1-$2'), ajustes: ajustes })
  });
  let body = null;
  try { body = JSON.parse(res.getContentText()); } catch (_) { /* respuesta no JSON */ }
  if (res.getResponseCode() !== 200 || !body || !body.ok) {
    throw { code: 'AUTH', message: (body && body.error && body.error.message) || ('elcomandante.eu ha respondido ' + res.getResponseCode()) };
  }
  return { ok: true, guardados: body.guardados || [] };
}
