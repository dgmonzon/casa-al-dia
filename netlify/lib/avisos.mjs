// Arma los avisos que tocan en una hora dada. Lógica pura (sin Firebase): se testea con node.
import { addD, AVISOS_DEF, ordenPendientes } from '../../public/logic.js';
export { AVISOS_DEF };

/** Fecha 'AAAA-MM-DD', hora (0-23) y día de la semana (0 = domingo) en la zona horaria del hogar. */
export function ahoraEn(tz, now = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', hourCycle: 'h23', weekday: 'short' }).formatToParts(now).map(x => [x.type, x.value]));
  return { hoy: `${p.year}-${p.month}-${p.day}`, hora: Number(p.hour) % 24, dia: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(p.weekday) };
}

const lista = (ts, max = 4) => {
  const n = ts.map(t => t.nombre);
  return n.length <= max ? n.join(', ') : `${n.slice(0, max).join(', ')} y ${n.length - max} más`;
};

/**
 * @param usuarios [{id, nombre, avisos}]   tareas [{nombre, activa, proxima, ultima, resp, posp}]
 * @param eventos  eventos de los últimos 7 días (solo hace falta para el resumen semanal)
 * @returns [{uid, title, body, tag}]
 */
export function armarAvisos({ usuarios, tareas, eventos = [], hoy, hora, dia }) {
  const activas = tareas.filter(t => t.activa && t.proxima);
  const deHoy = activas.filter(t => t.proxima <= hoy).sort(ordenPendientes);
  const sinDecidir = deHoy.filter(t => t.ultima !== hoy);
  const out = [];
  let semana = null;
  for (const u of usuarios) {
    const a = { ...AVISOS_DEF, ...(u.avisos || {}) };
    if (a.manana && hora === a.horaManana && deHoy.length) {
      const mias = deHoy.filter(t => t.resp === u.id).length;
      out.push({ uid: u.id, tag: 'manana', title: deHoy.length === 1 ? 'Hoy hay 1 tarea' : `Hoy hay ${deHoy.length} tareas`,
        body: lista(deHoy) + (mias ? ` · ${mias === 1 ? '1 te toca' : mias + ' te tocan'} a vos` : '') });
    }
    if (a.noche && hora === a.horaNoche && sinDecidir.length) {
      out.push({ uid: u.id, tag: 'noche', title: sinDecidir.length === 1 ? 'Queda 1 tarea sin decidir' : `Quedan ${sinDecidir.length} tareas sin decidir`,
        body: `Si nadie hace nada, las postergables pasan a mañana y el resto se descarta: ${lista(sinDecidir, 3)}` });
    }
    if (a.semanal && dia === 0 && hora === a.horaNoche) {
      semana ??= resumenSemana(usuarios, eventos, hoy);
      if (semana) out.push({ uid: u.id, tag: 'semanal', ...semana });
    }
  }
  return out;
}

function resumenSemana(usuarios, eventos, hoy) {
  const desde = addD(hoy, -6), ev = eventos.filter(e => e.fecha >= desde && e.fecha <= hoy);
  const hechas = ev.filter(e => e.tipo === 'hecha');
  if (!hechas.length) return null;
  const n = {};
  for (const e of hechas) n[e.por] = (n[e.por] || 0) + 1;
  const [top, c] = Object.entries(n).sort((a, b) => b[1] - a[1])[0];
  const nom = usuarios.find(u => u.id === top)?.nombre || 'Alguien';
  const posp = ev.filter(e => e.tipo === 'pospuesta').length + ev.filter(e => e.tipo === 'auto').reduce((s, e) => s + (e.dias || 1), 0);
  return { title: `Resumen de la semana: ${hechas.length === 1 ? '1 tarea hecha' : hechas.length + ' tareas hechas'}`,
    body: `Más activa: ${nom} (${c}) · ${posp === 1 ? '1 postergación' : posp + ' postergaciones'}` };
}
