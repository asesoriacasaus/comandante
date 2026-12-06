// Correo del servidor: el semanal (domingo desde las 19:00) y el aviso de entreno (cada día desde las 7:00), hora de
// Madrid, con la misma lógica de Apps Script. Se envía por SMTP con un buzón de Hostinger del dueño; la contraseña
// vive en la base de datos (Ajustes) y nunca se devuelve.
'use strict';
const nodemailer = require('nodemailer');
const { formatDate } = require('./runtime.cjs');

const SMTP = { host: process.env.COMANDANTE_SMTP_HOST || 'smtp.hostinger.com', port: 465, secure: true };

/** Datos del buzón guardados en Ajustes; null si falta algo. */
function buzon(props) {
  const de = (props.CORREO_DE || '').trim();
  const clave = props.CORREO_CLAVE || '';
  if (!de || !clave) return null;
  return { de, clave, para: (props.CORREO_PARA || '').trim() || de };
}

/** Envía los correos que pidió la lógica (MailApp.sendEmail). `transporte` se puede sustituir en las pruebas. */
async function enviar(props, correos, transporte = null) {
  const b = buzon(props);
  if (!correos || !correos.length) return 0;
  if (!b) { console.error('correo: falta configurar el buzón en Ajustes'); return 0; }
  const t = transporte || nodemailer.createTransport(Object.assign({}, SMTP, { auth: { user: b.de, pass: b.clave } }));
  let n = 0;
  for (const c of correos) {
    await t.sendMail({ from: { name: 'Comandante', address: b.de }, to: c.to || b.para, subject: c.subject, text: c.body, html: c.htmlBody || undefined });
    n++;
  }
  return n;
}

/**
 * Comprueba si toca algún correo programado y lo lanza una sola vez (marca en kv). `atender` y `props` vienen de index.
 * Devuelve qué se hizo, para el registro y las pruebas.
 */
async function revisarTareas({ store, atender, propsDe, ahora = Date.now(), transporte = null }) {
  const d = new Date(ahora);
  const dia = formatDate(d, 'Europe/Madrid', 'yyyy-MM-dd');
  const hora = Number(formatDate(d, 'Europe/Madrid', 'HH'));
  const semana = new Date(dia + 'T12:00:00Z').getUTCDay();   // 0 = domingo
  const hechas = [];
  const pendientes = [];
  if (hora >= 7) pendientes.push(['aviso-' + dia, 'tarea.aviso']);
  if (semana === 0 && hora >= 19) pendientes.push(['semanal-' + dia, 'weekly.review']);
  const toca = [];
  for (const t of pendientes) if (!(await store.kvGet('tarea', t[0]))) toca.push(t);
  if (!toca.length) return hechas;
  const props = await propsDe();
  if (!buzon(props)) return hechas;
  for (const [marca, action] of toca) {
    await store.kvSet('tarea', marca, '1', ahora + 8 * 24 * 3600 * 1000);
    const { respuesta, correos } = await atender({ store, user: 1, envelope: { action, payload: {} }, props, email: buzon(props).para });
    if (!respuesta.ok) console.error('tarea ' + action + ': ' + (respuesta.error && respuesta.error.code));
    const n = await enviar(props, correos, transporte);
    hechas.push(action + ':' + n);
  }
  return hechas;
}

module.exports = { enviar, revisarTareas, buzon };
