// app.js — interfaz de Casa al día. Los datos pasan por un "store" (Firebase o demo) con la misma interfaz.
import { hoy, addD, parse, AVISOS_DEF, PCTS, LBL, puntos, UxError, hecha, posponer, cancelar, siguienteCiclo, arrastrar, ordenPendientes, ocurrencias, estadisticas } from './logic.js';
import CONFIG from './firebase-config.js';

const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
const fD = s => s ? parse(s).toLocaleDateString('es-AR', { weekday: 'short', day: 'numeric', month: 'numeric' }) : '—';
const fL = s => cap(parse(s).toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'long' }));
const fH = ts => new Date(ts).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' });
const dias = n => `${n} día${n === 1 ? '' : 's'}`;
// Puntajes ocultos por ahora (confundían). Se siguen guardando en los eventos; poner en true para mostrarlos.
const PUNTOS = false;
const VIEWS = { hoy: 'Hoy', agenda: 'Agenda', tareas: 'Tareas', panel: 'Panel', familia: 'Familia' };
const IDEAS = [['Tender la cama', 1, 5], ['Lavar los platos', 1, 10], ['Barrer toda la casa', 2, 15], ['Poner ropa a lavar', 3, 10],
  ['Regar las plantas', 3, 5], ['Limpiar el baño', 7, 25], ['Sacar la basura', 1, 5], ['Cambiar las sábanas', 14, 15], ['Limpiar la heladera', 30, 30]];
const COLORES = ['#1f4fd1', '#e2562f', '#1e8a5a', '#9b3fd0', '#d4931a', '#0f8fa3'];
const FACE = { 70: ['#f29d38', 'M9 21h14'], 80: ['#f5c330', 'M9 20q7 3.5 14 0'], 90: ['#4fb06d', 'M8 19q8 7 16 0'], 100: ['#3a7bff', 'M8 18q8 10 16 0z'] };
const face = (p, sz = 34) => { const [c, m] = FACE[p]; return `<svg width="${sz}" height="${sz}" viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="15" fill="${c}"/><circle cx="11" cy="13" r="2" fill="#1a1a1a"/><circle cx="21" cy="13" r="2" fill="#1a1a1a"/><path d="${m}" stroke="#1a1a1a" stroke-width="2.2" stroke-linecap="round" fill="${p === 100 ? '#1a1a1a' : 'none'}"/></svg>`; };

const CASA = `<svg class="casa" viewBox="0 0 190 96" aria-hidden="true"><rect x="0" y="92" width="190" height="4" fill="rgba(255,255,255,.22)"/><path d="M40 92V48l36-28 36 28v44z" fill="rgba(255,255,255,.12)" stroke="#fff" stroke-width="2.5" stroke-linejoin="round"/><path d="M30 52l46-36 46 36" fill="none" stroke="#ffc531" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/><rect x="66" y="64" width="20" height="28" rx="2" fill="#ffc531"/><rect x="50" y="56" width="12" height="12" rx="1.5" fill="none" stroke="#fff" stroke-width="2"/><rect x="90" y="56" width="12" height="12" rx="1.5" fill="none" stroke="#fff" stroke-width="2"/><path d="M150 92v-26" stroke="#fff" stroke-width="2.5"/><circle cx="150" cy="58" r="12" fill="rgba(255,255,255,.14)" stroke="#fff" stroke-width="2.5"/><path d="M168 92c0-12 6-18 12-20" fill="none" stroke="#fff" stroke-width="2"/><circle cx="25" cy="26" r="6" fill="#ffc531"/></svg>`;
const nuevoDraft = () => ({ nombre: '', tipo: 'ord', cada: 3, proxima: hoy(), valor: 10, resp: '', nota: '', postergable: false });
const S = {
  pantalla: 'cargando', user: null, hogar: null, tareas: new Map(), evs: [], usuarios: new Map(), listo: false,
  view: VIEWS[location.hash.slice(1)] ? location.hash.slice(1) : 'hoy', sel: null, extra: null, open: null, pv: {}, draft: nuevoDraft(), edit: null,
  showArch: false, agDate: hoy(), agN: 7, rFrom: addD(hoy(), -6), rTo: hoy(), rEvs: null, ftipo: '', push: '', busy: false, today: hoy(), err: '', perfil: null,
};
const LIVE_FROM = addD(hoy(), -60);
let store, unsub = [];

/* ---------- utilidades de datos ---------- */
const lista = () => [...S.tareas.values()];
const pendientesHoy = () => { const h = hoy(); return lista().filter(t => t.activa && t.proxima && t.proxima <= h).sort(ordenPendientes); };
const hechasHoy = () => S.evs.filter(e => e.tipo === 'hecha' && e.fecha === hoy()).sort((a, b) => b.ts - a.ts);
const usr = id => S.usuarios.get(id);
const nm = id => id === 'sistema' ? 'Automático' : (usr(id)?.nombre || 'Alguien') + (id === S.user?.uid ? ' (vos)' : '');
const col = id => usr(id)?.color || COLORES[[...String(id)].reduce((a, c) => a + c.charCodeAt(0), 0) % COLORES.length];
const av = id => id === 'sistema' ? `<span class="av" style="--c:#8a90a8">↻</span>` : `<span class="av" style="--c:${esc(col(id))}">${esc((usr(id)?.nombre || '?').charAt(0).toUpperCase())}</span>`;
const who = id => `<span class="who">${av(id)}${esc(nm(id))}</span>`;
const esAdmin = () => !!S.hogar?.admins?.includes(S.user?.email);
const msg = e => e?.ux ? e.message : e?.code === 'permission-denied' ? 'No tenés permiso para hacer eso.'
  : (e?.code === 'unavailable' || e?.code === 'failed-precondition') ? 'Sin conexión con la base. Probá de nuevo en un momento.' : 'Algo falló: ' + (e?.message || e);

/* ---------- toast con deshacer ---------- */
let tt;
function toast(text, undo) {
  const el = $('#toast'); clearTimeout(tt);
  el.innerHTML = `<span>${esc(text)}</span>${undo ? '<button type="button">Deshacer</button>' : ''}`;
  if (undo) el.querySelector('button').onclick = () => { el.classList.remove('on'); undo(); };
  el.classList.add('on'); tt = setTimeout(() => el.classList.remove('on'), undo ? 8000 : 4500);
}

/* ---------- acciones (todas pasan por una transacción con control de revisión) ---------- */
async function accion(t, build, evFn, okMsg) {
  if (S.busy) return;
  let ev;
  try { ev = evFn(build(structuredClone(t))); } catch (e) { return toast(msg(e)); }
  S.busy = true; render();
  try {
    const res = await store.aplicar(t.id, t.rev || 0, build, { ...ev, nombre: t.nombre, por: S.user.uid, fecha: hoy() });
    S.sel = null; S.extra = null; S.open = null; S.pv = {};
    toast(okMsg(res.next), () => store.deshacer(t.id, res).then(() => toast('Listo, se deshizo.'), e => toast(msg(e))));
  } catch (e) { toast(msg(e)); }
  finally { S.busy = false; render(); }
}
const hacer = (t, pct) => { const h = hoy(), nx = S.pv.nx || null;
  accion(t, c => hecha(c, { h, uid: S.user.uid, pct, proxima: nx }), n => ({ tipo: 'hecha', pct, puntos: puntos(t.valor, pct), plan: t.proxima || null, hasta: n.proxima }),
    () => PUNTOS ? `¡Bien! +${puntos(t.valor, pct)} pts` : `¡Listo! Quedó ${LBL[pct].toLowerCase()}.`); };
const pospo = (t, d) => { const h = hoy();
  accion(t, c => posponer(c, { h, dias: d }), n => ({ tipo: 'pospuesta', dias: Math.trunc(d), desde: t.proxima, hasta: n.proxima }), n => `Pospuesta al ${fD(n.proxima)}`); };
const cance = t => { const h = hoy(), f = S.pv.cf || null;
  accion(t, c => cancelar(c, { h, fecha: f }), n => ({ tipo: 'cancelada', desde: t.proxima, hasta: n.proxima }), n => `Cancelada. Vuelve el ${fD(n.proxima)}`); };

/** Al abrir la app (y al cambiar el día): lo vencido sin decidir pasa solo a hoy si es postergable ("automático"); si no, se descarta. */
async function arrastrarTodo() {
  const h = hoy();
  for (const t of lista()) {
    const a = arrastrar(t, h); if (!a) continue;
    const ev = a.tipo === 'auto' ? { tipo: 'auto', desde: a.desde, hasta: h, dias: a.dias } : { tipo: 'descartada', desde: a.desde, hasta: a.next.proxima };
    try {
      await store.aplicar(t.id, t.rev || 0, c => { const x = arrastrar(c, h); if (!x || x.tipo !== a.tipo) throw new UxError('ya hecho'); return x.next; },
        { ...ev, nombre: t.nombre, por: 'sistema', ejecutadoPor: S.user.uid, fecha: h });
    } catch { /* otra persona ya lo hizo: la revisión cambió */ }
  }
}

/* ---------- render ---------- */
let dirty = false;
function render() {
  renderTop();
  const a = document.activeElement;
  if (a && $('#main').contains(a) && a.matches('input:not([type=radio]):not([type=checkbox]),textarea')) { dirty = true; return; }
  dirty = false;
  const m = $('#main');
  if (S.pantalla === 'cargando') m.innerHTML = `<div class="wrap"><p class="note">Cargando…</p></div>`;
  else if (S.pantalla === 'login') m.innerHTML = `<div class="login"><h2>Entrá con tu cuenta</h2><p>Usá la cuenta de Google que el administrador del hogar agregó a la familia.</p><button class="b do" data-act="login">Entrar con Google</button></div>`;
  else if (S.pantalla === 'denegado') m.innerHTML = `<div class="login"><h2>Todavía no estás en la familia</h2><p>La cuenta <b>${esc(S.user?.email)}</b> no está autorizada en este hogar. Pedile al administrador que te agregue desde la pestaña Familia y volvé a entrar.</p><button class="b" data-act="logout">Usar otra cuenta</button></div>`;
  else if (S.pantalla === 'error') m.innerHTML = `<div class="wrap"><p class="err">${esc(S.err)}</p></div>`;
  else m.innerHTML = (S.err ? `<div class="wrap"><p class="err">${esc(S.err)}</p></div>` : '') + ({ hoy: vHoy, agenda: vAgenda, tareas: vTareas, panel: vPanel, familia: vFamilia }[S.view])();
}

function renderTop() {
  const app = S.pantalla === 'app';
  const done = app ? hechasHoy().length : 0, tot = done + (app ? pendientesHoy().length : 0), C = 163.4;
  $('#top').innerHTML = `<div class="tw"><div class="brand"><h1>${esc(S.hogar?.nombre || 'Casa al día')}</h1><p>${fL(hoy())}</p></div>${CASA}
  ${app ? `<div class="prog"><svg width="60" height="60" viewBox="0 0 60 60" aria-hidden="true"><circle cx="30" cy="30" r="26" fill="none" stroke="rgba(255,255,255,.25)" stroke-width="7"/><circle cx="30" cy="30" r="26" fill="none" stroke="#ffc531" stroke-width="7" stroke-linecap="round" stroke-dasharray="${(tot ? done / tot : 0) * C} ${C}" transform="rotate(-90 30 30)"/></svg><div><b>${done} de ${tot}</b><span>hechas hoy</span></div></div>` : ''}</div>
  ${store?.demo ? `<div class="demo"><b>Modo demo</b><span>Los datos quedan en este navegador.</span><label>Estás como <select id="demoU">${store.usuariosDemo.map(u => `<option value="${u.uid}" ${u.uid === store.usuarioDemo() ? 'selected' : ''}>${esc(usr(u.uid)?.nombre || u.nombre)}</option>`).join('')}</select></label><button type="button" data-act="reset">Reiniciar datos de ejemplo</button></div>` : ''}
  ${app ? `<nav class="tabs">${Object.entries(VIEWS).map(([k, v]) => `<a href="#${k}" ${S.view === k ? 'aria-current="page"' : ''}>${v}</a>`).join('')}</nav>` : '<div style="height:20px"></div>'}`;
}

function chips(t) {
  const out = [t.tipo === 'ord' ? `<li class="chip">Cada ${dias(t.cada || 1)}</li>` : `<li class="chip ext">Extraordinaria</li>`];
  if (t.postergable) out.push(`<li class="chip">Postergable</li>`);
  if (t.posp) out.push(`<li class="chip warn">Pospuesta ${t.posp}×</li>`);
  if (t.resp) out.push(`<li>${who(t.resp)}</li>`);
  const u = ultimaInfo(t);
  out.push(`<li class="ult">${u ? `Última: ${fD(u.fecha)}${u.por ? ' · ' + esc(nm(u.por)) : ''}${u.pct ? ` · ${face(u.pct, 18)} ${LBL[u.pct]}` : ''}` : 'Nunca hecha'}</li>`);
  return `<ul class="meta">${out.join('')}</ul>`;
}

/** Última vez que se hizo una tarea y qué tan bien quedó. Las hechas antes de guardar ultimaPct se completan con el registro. */
function ultimaInfo(t) {
  if (!t?.ultima) return null;
  let pct = t.ultimaPct;
  if (!pct) pct = S.evs.filter(e => e.tipo === 'hecha' && e.tareaId === t.id && e.fecha === t.ultima).sort((a, b) => b.ts - a.ts)[0]?.pct;
  return { fecha: t.ultima, por: t.ultimaPor, pct: PCTS.includes(pct) ? pct : null };
}
const ultimaTxt = t => { const u = ultimaInfo(t); return u ? `Última: ${fD(u.fecha)}${u.pct ? ` · ${LBL[u.pct]} (${u.pct}%)` : ''}` : 'Nunca hecha'; };
const ptsBox = t => PUNTOS ? `<div class="pts"><b>${esc(t.valor)}</b><span>pts</span></div>` : '';

/** extra: tarea hecha fuera de plan (desde Hoy): solo se ofrece marcarla como hecha. */
function card(t, est, extra) {
  if (est) return `<article class="task est"><div class="tmain"><div><h3>${esc(t.nombre)}</h3><p class="note" style="margin:4px 0 0">Estimada, si se cumple a tiempo</p></div>${ptsBox(t)}</div></article>`;
  const h = hoy(), sel = S.sel === t.id, open = sel && S.open?.id === t.id ? S.open.k : null, dis = S.busy ? 'disabled' : '', ya = t.ultima === h;
  const futura = t.proxima > h;
  let panel = '';
  if (open === 'done') panel = `<div class="panel"><p>¿Qué tan completa quedó?</p><div class="faces">${PCTS.map(p => `<button type="button" data-act="done" data-p="${p}" ${dis}>${face(p)}${LBL[p]}<small>${p}%${PUNTOS ? ` · +${puntos(t.valor, p)}` : ''}</small></button>`).join('')}</div>
    ${t.tipo === 'ext' ? `<label style="display:grid;gap:6px;margin-top:12px">¿Cuándo vuelve a tocar? (opcional)<input type="date" data-f="nx" min="${addD(h, 1)}" value="${esc(S.pv.nx || '')}"></label>` : `<p class="note" style="margin:10px 0 0">Vuelve el ${fD(addD(h, t.cada || 1))}.</p>`}</div>`;
  if (open === 'post') panel = `<div class="panel"><p>¿Cuántos días?</p><div class="row">${[1, 2, 3, 7].map(d => `<button class="b sm" type="button" data-act="post" data-d="${d}" ${dis}>${dias(d)}</button>`).join('')}
    <input type="number" min="1" max="365" data-f="pd" value="${esc(S.pv.pd || '')}" placeholder="Otro" aria-label="Otra cantidad de días"><button class="b sm" type="button" data-act="postc" ${dis}>Posponer</button></div></div>`;
  if (open === 'cancel') panel = t.tipo === 'ord'
    ? `<div class="panel"><p>Se saltea hasta el próximo ciclo: ${fD(siguienteCiclo(t, h))}.</p><button class="b" type="button" data-act="cancel" ${dis}>Confirmar cancelación</button></div>`
    : `<div class="panel"><p>Elegí la nueva fecha</p><div class="row"><input type="date" data-f="cf" min="${addD(h, 1)}" value="${esc(S.pv.cf || '')}" aria-label="Nueva fecha"><button class="b" type="button" data-act="cancel" ${dis}>Cancelar y reprogramar</button></div></div>`;
  return `<article class="task ${sel ? 'sel' : ''}" data-id="${esc(t.id)}"><div class="tmain" data-act="sel" role="button" tabindex="0" aria-expanded="${sel}"><div><h3>${esc(t.nombre)}</h3>${chips(t)}${t.nota ? `<p class="note" style="margin:8px 0 0">${esc(t.nota)}</p>` : ''}</div>${ptsBox(t)}</div>
  ${sel ? `<div class="acts"><button class="b do" type="button" data-act="open" data-k="done" ${ya ? 'disabled' : ''}>${ya ? 'Hecha hoy' : futura ? 'Hacerla hoy' : 'Hecha'}</button>
  ${extra ? '<button class="b ghost" type="button" data-act="extra-x">Cerrar</button>' : `${t.postergable ? '<button class="b" type="button" data-act="open" data-k="post">Posponer</button>' : ''}<button class="b ghost" type="button" data-act="open" data-k="cancel">Cancelar</button>`}</div>${panel}` : ''}</article>`;
}

const loading = () => !S.listo ? `<p class="note">Cargando tareas…</p>` : '';

function vHoy() {
  const h = hoy(), due = pendientesHoy(), hh = hechasHoy(), man = lista().filter(t => t.activa && t.proxima === addD(h, 1));
  const enHoy = new Set(due.map(t => t.id)), otras = lista().filter(t => t.activa && !enHoy.has(t.id) && t.ultima !== h).sort((a, b) => a.nombre.localeCompare(b.nombre));
  const ex = S.extra && S.tareas.get(S.extra);
  return `<div class="wrap"><div class="sh"><h2>Para hoy</h2><p>Tocá una tarea para hacerla, posponerla o cancelarla. Las postergables que queden sin decidir pasan solas a mañana; el resto se descarta.</p></div>${loading()}
  ${due.length ? due.map(t => card(t)).join('') : S.listo ? `<div class="empty"><h3>${S.tareas.size ? 'Nada pendiente para hoy' : 'Todavía no hay tareas'}</h3><p>${S.tareas.size ? 'La casa está al día.' : 'Creá las primeras desde la pestaña Tareas: hay ideas listas para cargar.'}</p>${S.tareas.size ? '' : '<a class="b do" href="#tareas" style="display:inline-grid;place-items:center;text-decoration:none">Crear tareas</a>'}</div>` : ''}
  ${S.listo && otras.length ? `<h2 class="sub">¿Hiciste algo que no estaba planificado?</h2><div class="row" style="margin-bottom:12px"><select id="extra" aria-label="Elegí la tarea que hiciste"><option value="">Elegí la tarea…</option>${otras.map(t => `<option value="${esc(t.id)}" ${S.extra === t.id ? 'selected' : ''}>${esc(t.nombre)}</option>`).join('')}</select></div>
  ${ex ? card(ex, false, true) : ''}` : ''}
  ${hh.length ? `<h2 class="sub">Hechas hoy</h2>${hh.map(e => `<div class="done">${face(e.pct, 30)}<div class="n"><b>${esc(e.nombre)}</b><span>${who(e.por)} · ${LBL[e.pct] || e.pct + '%'} · ${fH(e.ts)}${e.plan && e.plan > e.fecha ? ' · fuera de plan' : ''}</span></div>${PUNTOS ? `<div class="pts"><b style="font-size:20px">+${esc(e.puntos)}</b></div>` : ''}</div>`).join('')}` : ''}
  ${man.length ? `<h2 class="sub">Mañana</h2><p class="note">${man.map(t => esc(t.nombre)).join(' · ')}</p>` : ''}</div>`;
}

function vAgenda() {
  const h = hoy(), desde = S.agDate, hasta = addD(desde, S.agN - 1), porDia = {};
  for (const t of lista()) for (const o of ocurrencias(t, desde, hasta, h)) (porDia[o.fecha] ??= []).push([t, o.estimada]);
  let html = '';
  for (let d = desde; d <= hasta; d = addD(d, 1)) {
    const items = (porDia[d] || []).sort((a, b) => a[1] - b[1] || a[0].nombre.localeCompare(b[0].nombre));
    const pasado = d < h ? S.evs.filter(e => e.fecha === d && e.tipo === 'hecha') : [];
    html += `<section class="day"><h3 class="d ${d === h ? 'hoy' : ''}">${d === h ? 'Hoy · ' : ''}${fL(d)}</h3>
    ${d < h ? (pasado.length ? pasado.map(e => `<div class="done">${face(e.pct, 26)}<div class="n"><b>${esc(e.nombre)}</b><span>${who(e.por)} · ${e.pct}%</span></div></div>`).join('') : '<p class="note">Sin tareas registradas.</p>')
      : items.length ? items.map(([t, est]) => card(t, est)).join('') : '<p class="note">Día libre.</p>'}</section>`;
  }
  return `<div class="wrap"><div class="sh"><h2>Agenda</h2><p>Mirá un día puntual o los próximos días. Las repeticiones futuras se estiman suponiendo que cada tarea se hace a tiempo.</p></div>
  <div class="row" style="margin-bottom:20px"><label class="row">Desde <input type="date" id="agDate" value="${esc(S.agDate)}"></label>
  <div class="row">${[1, 3, 7, 14, 30].map(n => `<button class="b sm ${S.agN === n ? 'on' : ''}" type="button" data-act="agn" data-n="${n}">${n === 1 ? 'Solo ese día' : dias(n)}</button>`).join('')}</div></div>${loading()}${html}</div>`;
}

function vTareas() {
  const d = S.draft, us = [...S.usuarios.values()];
  const filas = lista().filter(t => S.showArch ? !t.activa : t.activa).sort((a, b) => a.tipo.localeCompare(b.tipo) || a.nombre.localeCompare(b.nombre));
  const grupo = (tipo, titulo) => { const f = filas.filter(t => t.tipo === tipo); return f.length ? `<h2 class="sub">${titulo}</h2><div class="list">${f.map(t => `<div class="li"><div class="n"><b>${esc(t.nombre)}</b><span>${t.tipo === 'ord' ? 'Cada ' + dias(t.cada || 1) + ' · ' : ''}${t.proxima ? 'Próxima: ' + fD(t.proxima) : 'Sin fecha'}${PUNTOS ? ` · ${esc(t.valor)} pts` : ''}${t.resp ? ' · ' + esc(nm(t.resp)) : ''}<br>${esc(ultimaTxt(t))}</span></div><button class="b sm" type="button" data-act="edit" data-id="${esc(t.id)}">Editar</button></div>`).join('')}</div>` : ''; };
  return `<div class="wrap"><div class="sh"><h2>${S.edit ? 'Editar tarea' : 'Nueva tarea'}</h2><p>Ordinarias: se repiten cada X días desde la última vez que se hicieron. Extraordinarias: se programan para una fecha y, al hacerlas, elegís la próxima.</p></div>
  <form class="form" id="tf" autocomplete="off">
    ${S.edit ? '' : `<div><label style="display:block;margin-bottom:6px">Ideas para empezar</label><div class="ideas">${IDEAS.map((x, i) => `<button class="b sm" type="button" data-act="idea" data-i="${i}">${esc(x[0])}</button>`).join('')}</div></div>`}
    <label>Nombre<input name="nombre" required maxlength="80" value="${esc(d.nombre)}" placeholder="Ej.: Limpiar el baño"></label>
    <div class="seg" role="radiogroup" aria-label="Tipo"><label><input type="radio" name="tipo" value="ord" ${d.tipo === 'ord' ? 'checked' : ''}>Ordinaria</label><label><input type="radio" name="tipo" value="ext" ${d.tipo === 'ext' ? 'checked' : ''}>Extraordinaria</label></div>
    <div class="g">${d.tipo === 'ord' ? `<label>Cada cuántos días<input type="number" name="cada" min="1" max="365" required value="${esc(d.cada)}"></label>` : ''}
      <label>${S.edit ? 'Próxima fecha' : 'Primera vez'}<input type="date" name="proxima" value="${esc(d.proxima || '')}" ${d.tipo === 'ord' ? 'required' : ''}></label>
      ${PUNTOS ? `<label>Puntos<input type="number" name="valor" min="0" max="1000" required value="${esc(d.valor)}"></label>` : `<input type="hidden" name="valor" value="${esc(d.valor)}">`}
      <label class="chk" style="grid-column:1/-1"><input type="checkbox" name="postergable" ${d.postergable ? 'checked' : ''}><span>Se puede posponer (si no se hace, pasa sola al día siguiente; si no, se descarta)</span></label>
      <label>Responsable sugerido<select name="resp"><option value="">Cualquiera</option>${us.map(u => `<option value="${esc(u.id)}" ${d.resp === u.id ? 'selected' : ''}>${esc(u.nombre || u.email)}</option>`).join('')}</select></label></div>
    <label>Nota (opcional)<input name="nota" maxlength="200" value="${esc(d.nota)}" placeholder="Ej.: usar el producto del estante de arriba"></label>
    <div class="row"><button class="b do" type="submit" ${S.busy ? 'disabled' : ''}>${S.edit ? 'Guardar cambios' : 'Crear tarea'}</button>
    ${S.edit ? `<button class="b" type="button" data-act="cedit">Cancelar edición</button><button class="b ghost" type="button" data-act="arch">${S.tareas.get(S.edit)?.activa ? 'Archivar' : 'Restaurar'}</button>` : ''}</div>
  </form>
  <div class="row" style="justify-content:space-between;margin-top:28px"><h2 style="font-size:24px">${S.showArch ? 'Archivadas' : 'Todas las tareas'}</h2><button class="b sm" type="button" data-act="arch-t">${S.showArch ? 'Ver activas' : 'Ver archivadas'}</button></div>
  ${loading()}${grupo('ord', 'Ordinarias')}${grupo('ext', 'Extraordinarias')}${S.listo && !filas.length ? '<p class="note">No hay tareas acá.</p>' : ''}</div>`;
}

function vPanel() {
  const evs = (S.rEvs || S.evs).filter(e => e.fecha >= S.rFrom && e.fecha <= S.rTo);
  const { k, personas, tareas } = estadisticas(evs);
  const m = p => PUNTOS ? p.pts : p.n;
  const pers = Object.entries(personas).sort((a, b) => m(b[1]) - m(a[1])), max = Math.max(1, ...pers.map(p => m(p[1])));
  const tars = Object.values(tareas).sort((a, b) => b.h - a.h || (b.pp + b.auto) - (a.pp + a.auto));
  const log = evs.filter(e => !S.ftipo || e.tipo === S.ftipo).sort((a, b) => b.ts - a.ts).slice(0, 150);
  const desc = e => ({ hecha: `Hecha · ${LBL[e.pct] || ''} (${e.pct}%)${PUNTOS ? ` · +${e.puntos} pts` : ''}${e.plan && e.plan > e.fecha ? ' · fuera de plan' : ''}`, pospuesta: `Pospuesta ${dias(e.dias || 1)} → ${fD(e.hasta)}`, auto: `Pasó sola a ${fD(e.hasta)} (${dias(e.dias || 1)} sin decidir)`,
    cancelada: `Cancelada → vuelve ${fD(e.hasta)}`, descartada: `Descartada (no se hizo)${e.hasta ? ' → vuelve ' + fD(e.hasta) : ''}`, creada: 'Creada', reprogramada: `Reprogramada → ${fD(e.hasta)}`, editada: 'Editada', archivada: 'Archivada', restaurada: 'Restaurada' }[e.tipo] || e.tipo);
  return `<div class="wide"><div class="sh"><h2>Panel de la casa</h2><p>Qué se hizo, quién lo hizo y qué se fue postergando.</p></div>
  <div class="row" style="margin-bottom:16px">${[7, 30, 90].map(n => `<button class="b sm ${S.rTo === hoy() && S.rFrom === addD(hoy(), -(n - 1)) ? 'on' : ''}" type="button" data-act="rng" data-n="${n}">Últimos ${n} días</button>`).join('')}
  <label class="row">Desde <input type="date" id="rFrom" value="${esc(S.rFrom)}"></label><label class="row">Hasta <input type="date" id="rTo" value="${esc(S.rTo)}"></label></div>
  <div class="kpis"><div class="kpi main"><b>${k.hechas}</b><span>tareas hechas</span></div><div class="kpi"><b>${k.pctProm ? k.pctProm + '%' : '—'}</b><span>completitud promedio</span></div>
  <div class="kpi"><b>${k.posp + k.auto}</b><span>postergaciones (${k.posp} a mano, ${k.auto} automáticas)</span></div><div class="kpi"><b>${k.canc}</b><span>canceladas${k.desc ? ` (${k.desc} descartadas aparte)` : ''}</span></div></div>
  <div class="cols"><section><h2 class="sub">${PUNTOS ? 'Puntaje por persona' : 'Por persona'}</h2>${pers.length ? pers.map(([id, p]) => `<div class="bar" style="--c:${esc(col(id))}"><div class="t">${who(id)}<span>${PUNTOS ? p.pts + ' pts' : p.n + ' hechas'}</span></div><div class="tr"><i style="width:${(m(p) / max) * 100}%"></i></div><small>${p.n} hechas · ${p.n ? Math.round(p.pctSum / p.n) : 0}% promedio · pospuso ${p.pp} · canceló ${p.c}</small></div>`).join('') : '<p class="note">Sin actividad en este período.</p>'}</section>
  <section><h2 class="sub">Por tarea</h2>${tars.length ? `<table class="stack"><thead><tr><th>Tarea</th><th class="num">Hechas</th><th class="num">% prom.</th><th>Quién</th><th class="num">Postergada</th><th class="num">Cancelada</th><th>Última</th></tr></thead><tbody>
  ${tars.map(t => `<tr><td><b>${esc(t.nombre)}</b></td><td class="num">${t.h}</td><td class="num">${t.h ? Math.round(t.pctSum / t.h) + '%' : '—'}</td><td>${Object.entries(t.quien).map(([id, n]) => `${esc(nm(id))} ×${n}`).join(', ')}</td><td class="num">${t.pp + t.auto ? `${t.pp + t.auto}${t.auto ? ` <small>(${t.auto} auto)</small>` : ''}` : '0'}</td><td class="num">${t.c}</td><td>${esc(ultimaTxt(S.tareas.get(t.id)))}</td></tr>`).join('')}</tbody></table>` : '<p class="note">Sin datos.</p>'}</section></div>
  <div class="row" style="justify-content:space-between;margin-top:32px"><h2 style="font-size:21px">Registro</h2><select id="ftipo" aria-label="Filtrar registro"><option value="">Todo</option>${['hecha', 'pospuesta', 'auto', 'cancelada', 'descartada', 'creada', 'reprogramada', 'editada', 'archivada'].map(x => `<option value="${x}" ${S.ftipo === x ? 'selected' : ''}>${{ auto: 'Automáticas' }[x] || cap(x) + 's'}</option>`).join('')}</select></div>
  ${S.rLoading ? '<p class="note">Cargando período…</p>' : ''}<ul class="log">${log.map(e => `<li><time>${fD(e.fecha)}</time><span>${who(e.por)} · <b>${esc(e.nombre)}</b> · ${esc(desc(e))}</span></li>`).join('') || '<li class="note">Nada para mostrar.</li>'}</ul></div>`;
}

function vFamilia() {
  const me = usr(S.user.uid) || {}, p = S.perfil ?? { nombre: me.nombre || S.user.nombre, color: me.color || COLORES[0] };
  const mails = S.hogar?.miembros || [], adm = esAdmin();
  const porMail = Object.fromEntries([...S.usuarios.values()].map(u => [u.email, u]));
  return `<div class="wrap"><div class="sh"><h2>Familia</h2><p>Quiénes usan la app. Cada acción queda registrada con el nombre de quien la hizo.</p></div>
  <form class="form" id="pf"><h3>Tu perfil</h3><label>Cómo te ven los demás<input name="nombre" maxlength="30" required value="${esc(p.nombre)}"></label>
  <div><label style="display:block;margin-bottom:6px">Color</label><div class="row">${COLORES.map(c => `<button type="button" class="b sm ${p.color === c ? 'on' : ''}" data-act="color" data-c="${c}" aria-label="Color ${c}"><span class="av" style="--c:${c}"></span></button>`).join('')}</div></div>
  <div class="row"><button class="b do" type="submit">Guardar perfil</button>${store.demo ? '' : `<button class="b ghost" type="button" data-act="logout">Salir (${esc(S.user.email)})</button>`}</div></form>
  ${vAvisos()}
  <h2 class="sub">Miembros del hogar</h2><div class="list">${mails.map(m => { const u = porMail[m]; return `<div class="li">${u ? av(u.id) : '<span class="av" style="--c:#8a90a8">?</span>'}<div class="n"><b>${esc(u?.nombre || 'Todavía no entró')}</b><span>${esc(m)}${S.hogar.admins?.includes(m) ? ' · administra' : ''}</span></div>
  ${adm && m !== S.user.email ? `<button class="b sm" type="button" data-act="tadmin" data-m="${esc(m)}">${S.hogar.admins?.includes(m) ? 'Quitar admin' : 'Hacer admin'}</button><button class="b sm ghost" type="button" data-act="quitar" data-m="${esc(m)}">Quitar</button>` : ''}</div>`; }).join('')}</div>
  ${adm ? `<form class="form" id="mf" style="margin-top:16px"><label>Agregar a alguien (email de su cuenta de Google)<input type="email" name="email" required placeholder="nombre@gmail.com"></label>
  <label>Nombre del hogar<input name="hogar" maxlength="40" value="${esc(S.hogar?.nombre || '')}"></label><div class="row"><button class="b do" type="submit">Guardar</button></div></form>` : '<p class="note">Solo quien administra el hogar puede sumar o quitar personas.</p>'}</div>`;
}

const ESTADO_PUSH = {
  on: 'Activadas en este dispositivo.', off: 'Desactivadas en este dispositivo.',
  bloqueadas: 'El navegador bloqueó las notificaciones de este sitio. Habilitalas en su configuración y volvé a intentar.',
  ios: 'En iPhone primero hay que instalar la app: en Safari tocá Compartir y después "Agregar a inicio". Abrila desde ese ícono y activá los avisos ahí.',
  no: 'Este navegador no admite notificaciones push. Probá con Chrome en Android, o instalando la app en iPhone.',
  'sin-config': 'Falta la clave de notificaciones (vapidKey) en firebase-config.js.',
  demo: 'En la demo no se envían notificaciones: se activan con tu proyecto Firebase.',
};
function vAvisos() {
  const a = { ...AVISOS_DEF, ...(usr(S.user.uid)?.avisos || {}) }, e = S.push;
  const hrs = (d, h, v) => Array.from({ length: h - d + 1 }, (_, i) => d + i).map(x => `<option value="${x}" ${x === v ? 'selected' : ''}>${x}:00</option>`).join('');
  const btn = e === 'on' ? `<div class="row"><button class="b sm" type="button" data-act="push-test" ${S.busy ? 'disabled' : ''}>Enviar prueba</button><button class="b sm ghost" type="button" data-act="push-off">Desactivar</button></div>`
    : e === 'off' || e === 'bloqueadas' ? `<button class="b do" type="button" data-act="push-on" ${S.busy ? 'disabled' : ''}>Activar en este dispositivo</button>` : '';
  return `<h2 class="sub">Notificaciones</h2><form class="form" id="af">
  <div class="row" style="justify-content:space-between"><p style="margin:0;max-width:52ch">${esc(ESTADO_PUSH[e] || 'Revisando este dispositivo…')}</p>${btn}</div>
  <p class="note" style="margin:0">Cada celular o computadora se activa por separado. Lo que elijas abajo vale para todos tus dispositivos.</p>
  <label class="chk"><input type="checkbox" name="manana" ${a.manana ? 'checked' : ''}><span>Resumen de la mañana con las tareas del día, a las</span><select name="horaManana" aria-label="Hora del resumen de la mañana">${hrs(5, 12, a.horaManana)}</select></label>
  <label class="chk"><input type="checkbox" name="noche" ${a.noche ? 'checked' : ''}><span>Recordatorio de la noche con lo que quedó sin decidir, a las</span><select name="horaNoche" aria-label="Hora del recordatorio de la noche">${hrs(18, 23, a.horaNoche)}</select></label>
  <label class="chk"><input type="checkbox" name="semanal" ${a.semanal ? 'checked' : ''}><span>Resumen de la semana los domingos, a la hora de la noche, con lo que se hizo en la semana</span></label>
  </form>`;
}
/** fn se llama sin esperar nada antes, para que el pedido de permiso cuente como respuesta al toque. */
async function pushAccion(fn, ok) {
  const p = fn(); S.busy = true; render();
  try { const r = await p; toast(typeof r === 'string' ? r : ok); } catch (er) { toast(msg(er)); }
  S.push = await store.estadoAvisos().catch(() => 'no'); S.busy = false; render();
}

/* ---------- eventos de la interfaz ---------- */
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-act]'); if (!b) return;
  const art = b.closest('article[data-id]'), t = art ? S.tareas.get(art.dataset.id) : null, A = b.dataset.act;
  if (A === 'sel') { S.sel = S.sel === t.id ? null : t.id; S.open = null; S.pv = {}; return render(); }
  if (A === 'open') { const k = b.dataset.k; S.open = S.open?.id === t.id && S.open.k === k ? null : { id: t.id, k }; S.pv = {}; return render(); }
  if (A === 'done') return hacer(t, +b.dataset.p);
  if (A === 'extra-x') { S.extra = null; S.sel = null; S.open = null; return render(); }
  if (A === 'post') return pospo(t, +b.dataset.d);
  if (A === 'postc') return pospo(t, +(S.pv.pd || 0));
  if (A === 'cancel') return cance(t);
  if (A === 'agn') { S.agN = +b.dataset.n; return render(); }
  if (A === 'rng') { S.rTo = hoy(); S.rFrom = addD(hoy(), -(+b.dataset.n - 1)); return cargarRango(); }
  if (A === 'idea') { const [n, c, v] = IDEAS[+b.dataset.i]; Object.assign(S.draft, { nombre: n, tipo: 'ord', cada: c, valor: v }); return render(); }
  if (A === 'edit') { const x = S.tareas.get(b.dataset.id); S.edit = x.id; S.draft = { nombre: x.nombre, tipo: x.tipo, cada: x.cada || 1, proxima: x.proxima || '', valor: x.valor, resp: x.resp || '', nota: x.nota || '', postergable: !!x.postergable }; render(); return scrollTo({ top: 0, behavior: 'smooth' }); }
  if (A === 'cedit') { S.edit = null; S.draft = nuevoDraft(); return render(); }
  if (A === 'arch-t') { S.showArch = !S.showArch; return render(); }
  if (A === 'arch') return archivar();
  if (A === 'color') { S.perfil = { ...(S.perfil || { nombre: $('#pf [name=nombre]').value }), color: b.dataset.c }; return render(); }
  if (A === 'login') return store.login().catch(er => toast(msg(er)));
  if (A === 'logout') return store.logout();
  if (A === 'reset') { store.reiniciar(); return toast('Datos de ejemplo reiniciados.'); }
  if (A === 'push-on') return pushAccion(() => store.activarAvisos(S.user.uid), 'Listo: este dispositivo va a recibir los avisos.');
  if (A === 'push-off') return pushAccion(() => store.desactivarAvisos(), 'Avisos desactivados en este dispositivo.');
  if (A === 'push-test') return pushAccion(() => store.probarAvisos(), 'Notificación de prueba enviada.');
  if (A === 'tadmin' || A === 'quitar') return cambiarMiembro(A, b.dataset.m);
});

document.addEventListener('input', e => {
  const el = e.target;
  if (el.dataset.f) S.pv[el.dataset.f] = el.value;
  if (el.form?.id === 'tf' && el.name) { S.draft[el.name] = el.type === 'checkbox' ? el.checked : el.value; if (el.name === 'tipo') render(); }
});
document.addEventListener('change', e => {
  const el = e.target;
  if (el.id === 'agDate' && el.value) { S.agDate = el.value; render(); }
  if ((el.id === 'rFrom' || el.id === 'rTo') && el.value) { S[el.id] = el.value; cargarRango(); }
  if (el.id === 'ftipo') { S.ftipo = el.value; render(); }
  if (el.id === 'extra') { const id = el.value || null; S.extra = id; S.sel = id; S.open = id ? { id, k: 'done' } : null; S.pv = {}; render(); }
  if (el.id === 'demoU') store.cambiarUsuario(el.value);
  if (el.form?.id === 'af') {
    const f = el.form, avisos = { manana: f.manana.checked, horaManana: +f.horaManana.value, noche: f.noche.checked, horaNoche: +f.horaNoche.value, semanal: f.semanal.checked };
    store.guardarPerfil(S.user.uid, { avisos }).then(() => toast('Preferencias de avisos guardadas.'), er => toast(msg(er)));
  }
  if (el.form?.id === 'tf' && el.name === 'tipo') { S.draft.tipo = el.value; render(); }
});
document.addEventListener('keydown', e => {
  const el = e.target;
  if ((e.key === 'Enter' || e.key === ' ') && el.matches?.('[data-act="sel"]')) { e.preventDefault(); el.click(); }
});
document.addEventListener('focusout', () => setTimeout(() => { if (dirty) render(); }, 0));
window.addEventListener('hashchange', () => { const v = location.hash.slice(1); if (VIEWS[v]) { document.activeElement?.blur?.(); S.view = v; S.sel = null; S.extra = null; S.open = null; render(); } });

document.addEventListener('submit', async e => {
  e.preventDefault();
  const f = e.target, fd = Object.fromEntries(new FormData(f));
  if (f.id === 'tf') return guardarTarea(fd);
  if (f.id === 'pf') { try { await store.guardarPerfil(S.user.uid, { nombre: fd.nombre.trim(), color: S.perfil?.color || usr(S.user.uid)?.color || COLORES[0] }); S.perfil = null; toast('Perfil guardado.'); } catch (er) { toast(msg(er)); } return; }
  if (f.id === 'mf') {
    const mail = String(fd.email || '').trim().toLowerCase(), patch = {};
    if (fd.hogar && fd.hogar.trim() !== S.hogar.nombre) patch.nombre = fd.hogar.trim();
    if (mail && !S.hogar.miembros.includes(mail)) patch.miembros = [...S.hogar.miembros, mail];
    if (!Object.keys(patch).length) return toast('No hay cambios.');
    try { await store.guardarHogar(patch); f.reset(); toast(patch.miembros ? `Listo: ${mail} ya puede entrar.` : 'Guardado.'); } catch (er) { toast(msg(er)); }
  }
});

async function guardarTarea(fd) {
  const h = hoy(), tipo = fd.tipo === 'ext' ? 'ext' : 'ord';
  const body = { nombre: fd.nombre.trim(), tipo, cada: tipo === 'ord' ? Math.max(1, Math.min(365, Math.trunc(+fd.cada || 1))) : null,
    valor: Math.max(0, Math.min(1000, Math.trunc(+fd.valor || 0))), resp: fd.resp || null, nota: (fd.nota || '').trim(), proxima: fd.proxima || null, postergable: fd.postergable === 'on' };
  if (!body.nombre) return toast('Poné un nombre.');
  if (tipo === 'ord' && !body.proxima) return toast('Elegí cuándo empieza.');
  if (S.busy) return; S.busy = true; render();
  try {
    if (!S.edit) {
      await store.crearTarea({ ...body, ultima: null, ultimaPor: null, posp: 0, activa: true, creadoPor: S.user.uid, creadoTs: Date.now() },
        { tipo: 'creada', nombre: body.nombre, por: S.user.uid, fecha: h, hasta: body.proxima });
      toast(`Tarea "${body.nombre}" creada.`); S.draft = nuevoDraft();
    } else {
      const t = S.tareas.get(S.edit), cambioFecha = t.proxima !== body.proxima;
      await store.aplicar(t.id, t.rev || 0, c => ({ ...c, ...body, posp: cambioFecha ? 0 : c.posp }),
        { tipo: cambioFecha ? 'reprogramada' : 'editada', nombre: body.nombre, por: S.user.uid, fecha: h, desde: t.proxima, hasta: body.proxima });
      toast('Cambios guardados.'); S.edit = null; S.draft = nuevoDraft();
    }
  } catch (er) { toast(msg(er)); }
  finally { S.busy = false; render(); }
}

async function archivar() {
  const t = S.tareas.get(S.edit); if (!t) return;
  const act = !t.activa;
  try {
    await store.aplicar(t.id, t.rev || 0, c => ({ ...c, activa: act, proxima: act ? (c.proxima && c.proxima >= hoy() ? c.proxima : hoy()) : c.proxima }),
      { tipo: act ? 'restaurada' : 'archivada', nombre: t.nombre, por: S.user.uid, fecha: hoy() });
    toast(act ? 'Tarea restaurada.' : 'Tarea archivada. Su historial se conserva.'); S.edit = null; S.draft = nuevoDraft(); render();
  } catch (er) { toast(msg(er)); }
}

async function cambiarMiembro(A, m) {
  const h = S.hogar, patch = {};
  if (A === 'quitar') { patch.miembros = h.miembros.filter(x => x !== m); patch.admins = h.admins.filter(x => x !== m); }
  else patch.admins = h.admins.includes(m) ? h.admins.filter(x => x !== m) : [...h.admins, m];
  try { await store.guardarHogar(patch); toast('Guardado.'); } catch (er) { toast(msg(er)); }
}

async function cargarRango() {
  S.rEvs = null;
  if (S.rFrom > S.rTo) [S.rFrom, S.rTo] = [S.rTo, S.rFrom];
  if (S.rFrom < LIVE_FROM) {
    S.rLoading = true; render();
    try { S.rEvs = await store.eventosEntre(S.rFrom, S.rTo); } catch (er) { toast(msg(er)); }
    S.rLoading = false;
  }
  render();
}

/* ---------- arranque ---------- */
function escuchar() {
  let primera = true;
  unsub = store.escuchar(LIVE_FROM, {
    tareas: (l, confirmado) => { S.tareas = new Map(l.map(t => [t.id, t])); S.listo = true; if (confirmado && primera) { primera = false; arrastrarTodo(); } render(); },
    eventos: l => { S.evs = l; render(); },
    usuarios: l => { S.usuarios = new Map(l.map(u => [u.id, u])); render(); },
    hogar: h => { S.hogar = h; render(); },
    error: er => { S.err = msg(er); render(); },
  });
}

(async () => {
  const cfg = CONFIG?.firebase?.apiKey && !CONFIG.firebase.apiKey.startsWith('TU_');
  try {
    store = cfg && !location.search.includes('demo') ? await (await import('./store-firebase.js')).crearStore(CONFIG) : (await import('./store-demo.js')).crearStore();
  } catch (er) { S.pantalla = 'error'; S.err = 'No se pudo iniciar: ' + (er?.message || er); return render(); }
  store.onAuth(async u => {
    unsub.forEach(f => f()); unsub = []; S.user = u; S.listo = false; S.sel = null; S.open = null; S.perfil = null; S.err = '';
    if (!u) { S.pantalla = 'login'; return render(); }
    S.pantalla = 'cargando'; render();
    try {
      const r = await store.entrar(u);
      S.pantalla = r.estado === 'ok' ? 'app' : 'denegado';
      if (S.pantalla === 'app') {
        escuchar();
        store.refrescarAvisos(u.uid).finally(() => store.estadoAvisos().then(e => { S.push = e; render(); }, () => { }));
      }
    } catch (er) { S.pantalla = 'error'; S.err = msg(er); }
    render();
  });
  setInterval(() => { if (hoy() !== S.today) { S.today = hoy(); if (S.pantalla === 'app') arrastrarTodo(); render(); } }, 60000);
})();
