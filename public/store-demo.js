// Modo demo: misma interfaz que store-firebase.js, con datos de ejemplo en memoria (y en localStorage si se puede).
// Permite cambiar de "persona" para probar puntajes y el registro de quién hizo qué.
import { hoy, addD, parse, PCTS, puntos, hecha, posponer, cancelar, arrastrar, UxError, STALE } from './logic.js';

const KEY = 'casa-al-dia-demo-v2';
const USERS = [
  { uid: 'u-ana', email: 'ana@ejemplo.com', nombre: 'Ana', color: '#1f4fd1' },
  { uid: 'u-beto', email: 'beto@ejemplo.com', nombre: 'Beto', color: '#e2562f' },
  { uid: 'u-caro', email: 'caro@ejemplo.com', nombre: 'Caro', color: '#1e8a5a' },
];
const nid = () => Math.random().toString(36).slice(2, 12);

function prng(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

function semilla() {
  const r = prng(11), h0 = hoy(), tareas = {}, eventos = [];
  const base = [
    ['Tender la cama', 'ord', 1, 5, false], ['Lavar los platos', 'ord', 1, 10, false], ['Barrer toda la casa', 'ord', 2, 15, true],
    ['Poner ropa a lavar', 'ord', 3, 10, true], ['Regar las plantas', 'ord', 3, 5, false], ['Limpiar el baño', 'ord', 7, 25, true],
    ['Cambiar las sábanas', 'ord', 14, 15, true], ['Limpiar la heladera', 'ext', null, 30, true], ['Limpiar los vidrios', 'ext', null, 40, false],
  ];
  base.forEach(([nombre, tipo, cada, valor, postergable], i) => {
    const id = 't' + i;
    tareas[id] = { id, nombre, tipo, cada, valor, proxima: addD(h0, tipo === 'ext' ? (i === 7 ? -6 : 5) : -14 + (i % 3)),
      ultima: null, ultimaPor: null, posp: 0, postergable, activa: true, resp: null, nota: '', rev: 0, creadoPor: 'u-ana', creadoTs: Date.now() };
  });
  const ev = (t, d, x) => eventos.push({ id: nid(), tareaId: t.id, nombre: t.nombre, fecha: d, ts: +parse(d) + (8 + r() * 13) * 36e5, ...x });
  for (let k = -14; k < 0; k++) {
    const d = addD(h0, k);
    for (const t of Object.values(tareas)) {
      const a = arrastrar(t, d);
      if (a) { Object.assign(t, a.next); ev(t, d, a.tipo === 'auto' ? { tipo: 'auto', por: 'sistema', desde: a.desde, hasta: d, dias: a.dias } : { tipo: 'descartada', por: 'sistema', desde: a.desde, hasta: a.next.proxima }); }
      if (t.proxima !== d) continue;
      const u = USERS[Math.floor(r() * 3)].uid, x = r();
      if (x < 0.72) {
        const pct = PCTS[Math.floor(r() * 4)];
        Object.assign(t, hecha(t, { h: d, uid: u, pct, proxima: t.tipo === 'ext' ? addD(d, 25) : null }));
        ev(t, d, { tipo: 'hecha', por: u, pct, puntos: puntos(t.valor, pct), hasta: t.proxima });
      } else if (x < 0.85 && t.postergable) {
        const dias = 1 + Math.floor(r() * 2), desde = t.proxima;
        Object.assign(t, posponer(t, { h: d, dias }));
        ev(t, d, { tipo: 'pospuesta', por: u, dias, desde, hasta: t.proxima });
      } else if (x < 0.92) {
        const desde = t.proxima;
        Object.assign(t, cancelar(t, { h: d, fecha: addD(d, 7) }));
        ev(t, d, { tipo: 'cancelada', por: u, desde, hasta: t.proxima });
      }
    }
  }
  const perfiles = Object.fromEntries(USERS.map(u => [u.uid, { nombre: u.nombre, email: u.email, color: u.color }]));
  return { tareas, eventos, perfiles, hogar: { nombre: 'Casa de ejemplo', admins: [USERS[0].email], miembros: USERS.map(u => u.email) } };
}

export function crearStore() {
  let st = null;
  try { st = JSON.parse(localStorage.getItem(KEY)); } catch { }
  if (!st || !st.tareas) st = semilla();
  let cur = USERS[0], authCb = null;
  try { cur = USERS.find(u => u.uid === localStorage.getItem(KEY + ':u')) || cur; } catch { }
  const subs = new Set();
  const emit = () => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch { } subs.forEach(f => f()); };
  const yo = () => ({ ...cur, nombre: st.perfiles[cur.uid]?.nombre || cur.nombre });

  return {
    demo: true, usuariosDemo: USERS,
    usuarioDemo: () => cur.uid,
    cambiarUsuario(uid) { cur = USERS.find(u => u.uid === uid) || cur; try { localStorage.setItem(KEY + ':u', uid); } catch { } authCb && authCb(yo()); },
    reiniciar() { st = semilla(); emit(); },
    onAuth(cb) { authCb = cb; setTimeout(() => cb(yo()), 0); },
    async login() { authCb(yo()); },
    async logout() { authCb(null); },
    async entrar() { return { estado: 'ok' }; },
    escuchar(desde, cb) {
      const f = () => {
        cb.tareas(Object.values(st.tareas).map(t => ({ ...t })), true);
        cb.eventos(st.eventos.filter(e => e.fecha >= desde).map(e => ({ ...e })));
        cb.usuarios(Object.entries(st.perfiles).map(([id, p]) => ({ ...p, id })));
        cb.hogar({ ...st.hogar });
      };
      subs.add(f); setTimeout(f, 0);
      return [() => subs.delete(f)];
    },
    async eventosEntre(a, b) { return st.eventos.filter(e => e.fecha >= a && e.fecha <= b).map(e => ({ ...e })); },
    async aplicar(id, rev, build, ev) {
      const c = st.tareas[id];
      if (!c) throw new UxError('La tarea ya no existe.');
      if ((c.rev || 0) !== rev) throw new UxError(STALE);
      const prev = structuredClone(c), next = build(structuredClone(c)); next.rev = rev + 1;
      st.tareas[id] = next;
      let evId = null;
      if (ev) { evId = nid(); st.eventos.push({ ...ev, tareaId: id, id: evId, ts: Date.now() }); }
      emit();
      return { prev, next, evId };
    },
    async deshacer(id, res) {
      const c = st.tareas[id];
      if (!c || c.rev !== res.next.rev) throw new UxError('Ya no se puede deshacer: alguien cambió la tarea después.');
      st.tareas[id] = { ...res.prev, rev: res.next.rev + 1 };
      st.eventos = st.eventos.filter(e => e.id !== res.evId);
      emit();
    },
    async crearTarea(body, ev) {
      const id = nid();
      st.tareas[id] = { ...body, id, rev: 0 };
      st.eventos.push({ ...ev, id: nid(), tareaId: id, ts: Date.now() });
      emit();
    },
    async estadoAvisos() { return 'demo'; },
    async activarAvisos() { throw new UxError('En la demo no hay notificaciones: se activan con tu proyecto Firebase.'); },
    async desactivarAvisos() { },
    async refrescarAvisos() { },
    async probarAvisos() { throw new UxError('En la demo no hay notificaciones.'); },
    async guardarPerfil(uid, data) { st.perfiles[uid] = { ...st.perfiles[uid], ...data }; emit(); },
    async guardarHogar(patch) { st.hogar = { ...st.hogar, ...patch }; emit(); },
  };
}
