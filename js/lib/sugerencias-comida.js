// "¿Lo de siempre?": de las comidas que se repiten, cuál encaja con el día de la semana y la hora en que apuntas.
// Todo en el móvil y sin IA. Ejemplo: la tostada con jamón y el café con leche que desayunas jueves y viernes sobre las 9.

const DIAS = ['domingos', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábados'];
// Sin horas guardadas (comidas antiguas), la hora típica según el tipo de comida.
const HORA_TIPO = { breakfast: 9 * 60, lunch: 14 * 60 + 30, snack: 17 * 60 + 30, dinner: 21 * 60 + 30 };

const mediana = (a) => { if (!a || !a.length) return null; const s = [...a].sort((x, y) => x - y); const m = Math.floor(s.length / 2); return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2); };
const hhmm = (min) => String(Math.floor(min / 60)).padStart(2, '0') + ':' + String(min % 60).padStart(2, '0');
const diaSemana = (iso) => new Date(iso + 'T12:00:00Z').getUTCDay();
const lista = (a) => (a.length > 1 ? a.slice(0, -1).join(', ') + ' y ' + a[a.length - 1] : a[0] || '');

/** Minutos del día de una hora 'HH:MM' (o null). */
export const minutosDe = (t) => { const m = /^(\d{1,2}):(\d{2})$/.exec(t || ''); return m ? Number(m[1]) * 60 + Number(m[2]) : null; };

/**
 * Pura. Ordena `frecuentes` (de foods.list) por lo bien que encajan con `fecha` (YYYY-MM-DD) y `minuto` (o null).
 * `yaApuntados`: tipos de comida ya apuntados ese día (no se propone otro desayuno si ya hay uno).
 * Devuelve [{ comida, encaje, destacada, motivo }]: `destacada` si encaja de verdad con el día o la hora.
 */
export function sugerirComidas(frecuentes, { fecha, minuto = null, yaApuntados = [] } = {}) {
  const wd = fecha ? diaSemana(fecha) : null;
  const hechos = new Set((yaApuntados || []).filter((t) => t && t !== 'snack'));
  return (frecuentes || []).filter((f) => !(f.mealType && hechos.has(f.mealType))).map((f) => {
    const veces = f.veces || 1;
    const dias = Array.isArray(f.dias) ? f.dias : null;
    const hora = mediana(f.minutos) ?? HORA_TIPO[f.mealType] ?? null;
    const delDia = dias && wd !== null ? dias[wd] / veces : 0;
    const lejos = minuto !== null && hora !== null ? Math.abs(minuto - hora) : null;
    const porHora = lejos === null ? 0 : lejos <= 60 ? 5 : lejos <= 120 ? 3 : lejos <= 180 ? 1 : -3;
    const encaje = Math.min(veces, 10) * 0.5 + delDia * 6 + porHora;
    const destacada = (lejos === null || lejos <= 150) && (delDia >= 0.4 || (lejos !== null && lejos <= 90 && veces >= 3));
    // Motivo legible: qué días (los que suman al menos un 30 % de las veces) y a qué hora.
    const diasHab = dias ? dias.map((n, i) => [n, i]).filter(([n]) => n >= 2 && n / veces >= 0.3).map(([, i]) => DIAS[i]) : [];
    const cuando = [];
    if (diasHab.length && diasHab.length < 6) cuando.push('los ' + lista(diasHab));
    if (f.minutos && f.minutos.length) cuando.push('sobre las ' + hhmm(mediana(f.minutos)));
    const texto = cuando.length ? cuando.join(', ') + ' · ' + veces + ' veces' : veces + ' veces';
    return { comida: f, encaje: Math.round(encaje * 100) / 100, destacada, motivo: texto.charAt(0).toUpperCase() + texto.slice(1) };
  }).sort((a, b) => b.encaje - a.encaje);
}
