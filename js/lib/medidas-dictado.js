// Medidas dictadas → números, en el propio móvil y al momento (sin IA). El dictado del iPhone suele escribir cifras
// ("cintura 99,5, bíceps derecho 38"), pero también se entienden en palabras ("noventa y nueve coma cinco").
// Lo que no se entienda con seguridad se queda en `sobrantes` y entonces se pide ayuda a la IA (solo con el texto).

// Rangos válidos: los mismos que MEASURES_ en apps-script/Body.gs (un test lo comprueba).
export const RANGOS = { neck: [25, 60], shoulders: [80, 170], chest: [60, 170], waist: [50, 170], hip: [60, 180],
  armL: [15, 70], armR: [15, 70], forearmL: [15, 50], forearmR: [15, 50], thighL: [30, 100], thighR: [30, 100], calfL: [20, 65], calfR: [20, 65] };
export const PAREADAS = ['arm', 'forearm', 'thigh', 'calf'];

const PARTES = [
  ['peso corporal', 'weight'], ['peso', 'weight'], ['cuello', 'neck'], ['hombros', 'shoulders'], ['hombro', 'shoulders'],
  ['pecho', 'chest'], ['torax', 'chest'], ['torso', 'chest'], ['cintura', 'waist'], ['abdomen', 'waist'], ['barriga', 'waist'],
  ['cadera', 'hip'], ['caderas', 'hip'], ['gluteos', 'hip'], ['gluteo', 'hip'], ['antebrazos', 'forearm'], ['antebrazo', 'forearm'],
  ['biceps', 'arm'], ['brazos', 'arm'], ['brazo', 'arm'], ['muslos', 'thigh'], ['muslo', 'thigh'], ['pierna', 'thigh'],
  ['gemelos', 'calf'], ['gemelo', 'calf'], ['pantorrillas', 'calf'], ['pantorrilla', 'calf']];
const LADOS = [['los dos', 'both'], ['ambos', 'both'], ['ambas', 'both'], ['derecho', 'right'], ['derecha', 'right'], ['izquierdo', 'left'], ['izquierda', 'left']];
const RELLENO = new Set(['y', 'e', 'el', 'la', 'los', 'las', 'de', 'del', 'mi', 'en', 'con', 'es', 'son', 'mide', 'tengo', 'centimetros', 'centimetro', 'cm',
  'kilos', 'kilo', 'kg', 'kilogramos', 'lado', 'medida', 'medidas', 'vale', 'ok', 'luego', 'despues', 'ahora', 'tambien', 'que', 'pues', 'a', 'al', 'un', 'una']);

const UNI = { cero: 0, un: 1, uno: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9 };
const ESP = { diez: 10, once: 11, doce: 12, trece: 13, catorce: 14, quince: 15, dieciseis: 16, diecisiete: 17, dieciocho: 18, diecinueve: 19,
  veinte: 20, veintiuno: 21, veintiun: 21, veintidos: 22, veintitres: 23, veinticuatro: 24, veinticinco: 25, veintiseis: 26, veintisiete: 27, veintiocho: 28, veintinueve: 29 };
const DEC = { treinta: 30, cuarenta: 40, cincuenta: 50, sesenta: 60, setenta: 70, ochenta: 80, noventa: 90 };
const CEN = { cien: 100, ciento: 100, doscientos: 200 };
const esPalabraNum = (w) => w in UNI || w in ESP || w in DEC || w in CEN;

const normalizar = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
  .replace(/(\d)[,.'](\d)/g, '$1.$2').replace(/[^a-z0-9.ñ\s]/g, ' ').replace(/\.(?!\d)|(?<!\d)\./g, ' ').replace(/\s+/g, ' ').trim();

/** Lee un número en palabras desde `i`. Devuelve { valor, fin } o null. */
function leerPalabras(w, i) {
  let total = 0; let j = i; let algo = false;
  const entero = () => {
    let v = 0; let ok = false;
    if (w[j] in CEN) { v += CEN[w[j]]; j++; ok = true; }
    if (w[j] in DEC) { v += DEC[w[j]]; j++; ok = true; if (w[j] === 'y' && w[j + 1] in UNI) { v += UNI[w[j + 1]]; j += 2; } }
    else if (w[j] in ESP) { v += ESP[w[j]]; j++; ok = true; }
    else if (w[j] in UNI) { v += UNI[w[j]]; j++; ok = true; }
    return ok ? v : null;
  };
  const e = entero();
  if (e === null) return null;
  total = e; algo = true;
  if ((w[j] === 'coma' || w[j] === 'punto') && j + 1 < w.length) {
    const k = j; j++;
    if (/^\d+$/.test(w[j])) { total = Number(total + '.' + w[j]); j++; }
    else { const d = entero(); if (d === null) j = k; else total = Number(total + '.' + String(d)); }
  }
  return algo ? { valor: total, fin: j } : null;
}

/**
 * Pura. Texto dictado → { items: [{ part, side, valueCm }], weightKg, sobrantes, completo }.
 * `completo` es true si se entendió todo lo que tenía números.
 */
export function leerMedidas(texto) {
  const w = normalizar(texto).split(' ').filter(Boolean);
  const items = []; const sobrantes = []; let weightKg = null;
  let parte = null; let lado = null; let desconocida = null;
  for (let i = 0; i < w.length;) {
    const dos = w[i] + ' ' + (w[i + 1] || '');
    const p2 = PARTES.find(([k]) => k === dos); const l2 = LADOS.find(([k]) => k === dos);
    if (p2 || l2) { if (p2) { parte = p2[1]; lado = null; desconocida = null; } else lado = l2[1]; i += 2; continue; }
    const p1 = PARTES.find(([k]) => k === w[i]); const l1 = LADOS.find(([k]) => k === w[i]);
    if (p1) { parte = p1[1]; lado = null; desconocida = null; i++; continue; }
    if (l1) { lado = l1[1]; i++; continue; }
    let num = null;
    if (/^\d+(\.\d+)?$/.test(w[i])) num = { valor: Number(w[i]), fin: i + 1 };
    else if (esPalabraNum(w[i])) num = leerPalabras(w, i);
    if (num) {
      const v = Math.round(num.valor * 10) / 10;
      if (!parte || desconocida) sobrantes.push((desconocida ? desconocida + ' ' : '') + String(v).replace('.', ','));
      else if (parte === 'weight') weightKg = v;
      else items.push({ part: parte, side: PAREADAS.includes(parte) ? lado : null, valueCm: v });
      lado = null; i = num.fin; continue;
    }
    if (!RELLENO.has(w[i])) desconocida = w[i];   // una palabra que no conozco antes de un número: mejor que lo mire la IA
    i++;
  }
  return { items, weightKg, sobrantes, completo: sobrantes.length === 0 && (items.length > 0 || weightKg !== null) };
}

/** Pura. Igual que sanitizeExtraction_ del servidor: { measurements, weightKg, rejected }. */
export function aMedidas({ items = [], weightKg = null }) {
  const measurements = {}; const rejected = [];
  items.forEach((it) => {
    const value = Math.round(it.valueCm * 10) / 10;
    let keys;
    if (PAREADAS.includes(it.part)) {
      if (it.side === 'left') keys = [it.part + 'L']; else if (it.side === 'right') keys = [it.part + 'R'];
      else if (it.side === 'both') keys = [it.part + 'L', it.part + 'R'];
      else { rejected.push({ part: it.part, valueCm: value, reason: 'missing_side' }); return; }
    } else keys = [it.part];
    keys.forEach((k) => {
      const r = RANGOS[k];
      if (!r || value < r[0] || value > r[1]) rejected.push({ part: k, valueCm: value, reason: 'out_of_range' });
      else measurements[k] = value;
    });
  });
  let peso = null;
  if (typeof weightKg === 'number') { if (weightKg >= 20 && weightKg <= 400) peso = weightKg; else rejected.push({ part: 'weightKg', valueCm: weightKg, reason: 'out_of_range' }); }
  return { measurements, weightKg: peso, rejected };
}

/** Pura. Cambios de más de un 10 % frente a la última medida (`previas` = { clave: { value } }). */
export function sospechosas(previas, medidas) {
  return Object.keys(medidas || {}).filter((k) => previas[k] && previas[k].value)
    .map((k) => ({ key: k, pct: Math.round((medidas[k] - previas[k].value) / previas[k].value * 1000) / 10 }))
    .filter((s) => Math.abs(s.pct) > 10);
}
