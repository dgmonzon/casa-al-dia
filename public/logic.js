// logic.js — reglas de planificación y estadísticas. Sin dependencias: se testea con `node test/logic.test.mjs`.
// Fechas siempre como texto local 'AAAA-MM-DD' (nunca toISOString, que usa UTC).

export const pad = n => String(n).padStart(2, '0');
export const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const hoy = (now = new Date()) => ymd(now);
export const parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const addD = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return ymd(d); };
export const diff = (a, b) => Math.round((parse(b) - parse(a)) / 864e5);

/** Preferencias de avisos por defecto (las usa la app y la función programada). */
export const AVISOS_DEF = { manana: true, horaManana: 8, noche: false, horaNoche: 21, semanal: true };

export const PCTS = [70, 80, 90, 100];
export const LBL = { 70: 'Zafa', 80: 'Bien', 90: 'Muy bien', 100: 'Impecable' };
export const puntos = (valor, pct) => Math.round((Number(valor) || 0) * pct / 100);

/** Error pensado para mostrarse tal cual a la persona. */
export class UxError extends Error { constructor(m) { super(m); this.ux = true; } }
export const STALE = 'Alguien acaba de actualizar esta tarea. Ya ves la versión nueva: revisala y probá otra vez.';

/** Marcar como hecha. Ordinaria: vuelve en `cada` días desde hoy. Extraordinaria: en la fecha elegida, o queda sin programar. */
export function hecha(cur, { h, uid, pct, proxima }) {
  if (!PCTS.includes(pct)) throw new UxError('Elegí qué tan completa quedó (70 a 100 %).');
  if (cur.ultima === h) throw new UxError('Esta tarea ya se hizo hoy: no se repite el mismo día.');
  if (cur.tipo === 'ext' && proxima && proxima <= h) throw new UxError('La próxima vez tiene que ser después de hoy.');
  // Extraordinaria hecha antes de su fecha y sin elegir la próxima: conserva la fecha que ya tenía.
  return { ...cur, ultima: h, ultimaPor: uid, ultimaPct: pct, posp: 0,
    proxima: cur.tipo === 'ord' ? addD(h, cur.cada || 1) : (proxima || (cur.proxima > h ? cur.proxima : null)) };
}

/** Posponer X días desde la fecha planificada (o desde hoy si ya venció). */
export function posponer(cur, { h, dias }) {
  if (!cur.postergable) throw new UxError('Esta tarea no se puede posponer.');
  dias = Math.trunc(Number(dias));
  if (!(dias >= 1 && dias <= 365)) throw new UxError('Elegí entre 1 y 365 días.');
  const base = cur.proxima && cur.proxima > h ? cur.proxima : h;
  return { ...cur, proxima: addD(base, dias), posp: (cur.posp || 0) + 1 };
}

/** Próximo ciclo de una ordinaria: la fecha planificada + `cada`, hasta caer después de hoy. */
export function siguienteCiclo(cur, h) {
  const c = cur.cada || 1;
  let p = addD(cur.proxima || h, c);
  while (p <= h) p = addD(p, c);
  return p;
}

/** Cancelar. Ordinaria: hasta el siguiente ciclo. Extraordinaria: a una nueva fecha obligatoria. */
export function cancelar(cur, { h, fecha }) {
  if (cur.tipo === 'ord') return { ...cur, proxima: siguienteCiclo(cur, h), posp: 0 };
  if (!fecha || fecha <= h) throw new UxError('Elegí una nueva fecha posterior a hoy.');
  return { ...cur, proxima: fecha, posp: 0 };
}

/** Primera fecha del ciclo de una ordinaria (planificada + k·cada) que cae hoy o después. */
export function cicloDesde(cur, h) {
  const c = cur.cada || 1;
  let p = cur.proxima || h;
  while (p < h) p = addD(p, c);
  return p;
}

/**
 * Lo que quedó sin decidir de días anteriores. Devuelve null si no hay nada que hacer.
 * Postergable: pasa solo a hoy ({ tipo: 'auto' }). No postergable: se descarta ({ tipo: 'descartada' }):
 * la ordinaria vuelve en su próximo ciclo (hoy, si le toca) y la extraordinaria queda sin fecha.
 */
export function arrastrar(cur, h) {
  if (!cur.activa || !cur.proxima || cur.proxima >= h) return null;
  if (!cur.postergable) {
    const proxima = cur.tipo === 'ord' ? cicloDesde(cur, h) : null;
    return { tipo: 'descartada', next: { ...cur, proxima }, desde: cur.proxima };
  }
  const dias = diff(cur.proxima, h);
  return { tipo: 'auto', next: { ...cur, proxima: h, posp: (cur.posp || 0) + dias }, dias, desde: cur.proxima };
}

/** Orden de la lista de pendientes: primero las nuevas, después las postergadas (menos postergadas antes). */
export const ordenPendientes = (a, b) => (a.posp || 0) - (b.posp || 0) || a.nombre.localeCompare(b.nombre);

/** Fechas en que aparece una tarea entre `desde` y `hasta`. Las repeticiones futuras de una ordinaria son estimadas. */
export function ocurrencias(t, desde, hasta, h) {
  if (!t.activa || !t.proxima) return [];
  let d = t.proxima < h ? h : t.proxima;
  if (t.tipo === 'ext') return d >= desde && d <= hasta ? [{ fecha: d, estimada: false }] : [];
  const out = []; let est = false;
  while (d <= hasta && out.length < 400) {
    if (d >= desde) out.push({ fecha: d, estimada: est });
    d = addD(d, t.cada || 1); est = true;
  }
  return out;
}

/** Resumen de un conjunto de eventos para el panel. */
export function estadisticas(evs) {
  const k = { hechas: 0, pctSum: 0, posp: 0, auto: 0, canc: 0, desc: 0 };
  const personas = {}, tareas = {};
  const P = id => personas[id] ??= { n: 0, pts: 0, pctSum: 0, pp: 0, c: 0 };
  for (const e of evs) {
    if (!['hecha', 'pospuesta', 'auto', 'cancelada', 'descartada'].includes(e.tipo)) continue;
    const T = tareas[e.tareaId] ??= { id: e.tareaId, nombre: e.nombre, h: 0, pctSum: 0, pp: 0, auto: 0, c: 0, desc: 0, quien: {} };
    if (e.tipo === 'descartada') { k.desc++; T.desc++; continue; }
    if (e.tipo === 'hecha') {
      k.hechas++; k.pctSum += e.pct; T.h++; T.pctSum += e.pct; T.quien[e.por] = (T.quien[e.por] || 0) + 1;
      const p = P(e.por); p.n++; p.pts += e.puntos || 0; p.pctSum += e.pct;
    } else if (e.tipo === 'pospuesta') { k.posp++; T.pp++; P(e.por).pp++; }
    else if (e.tipo === 'auto') { const d = e.dias || 1; k.auto += d; T.auto += d; }
    else { k.canc++; T.c++; P(e.por).c++; }
  }
  k.pctProm = k.hechas ? Math.round(k.pctSum / k.hechas) : 0;
  return { k, personas, tareas };
}
