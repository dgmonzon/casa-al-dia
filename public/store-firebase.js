// Acceso a datos con Firebase (Auth con Google + Firestore).
// Concurrencia: cada cambio de una tarea es una transacción que (1) relee la tarea, (2) verifica que su
// número de revisión sea el que la persona estaba viendo y (3) escribe la tarea y su evento juntos.
// Las reglas de Firestore además exigen rev = rev anterior + 1, así que nadie pisa un cambio ajeno.
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import { getAuth, onAuthStateChanged, GoogleAuthProvider, signInWithPopup, signInWithRedirect, signOut }
  from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager, doc, collection, getDoc, setDoc,
  updateDoc, deleteDoc, onSnapshot, query, where, getDocs, runTransaction, serverTimestamp, writeBatch }
  from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { getMessaging, getToken, deleteToken, isSupported } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-messaging.js';
import { UxError, STALE } from './logic.js';

const COLORES = ['#1f4fd1', '#e2562f', '#1e8a5a', '#9b3fd0', '#d4931a', '#0f8fa3'];

export async function crearStore(CFG) {
  const app = initializeApp(CFG.firebase);
  const auth = getAuth(app);
  let db;
  try { db = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) }); }
  catch { db = initializeFirestore(app, {}); }
  const H = CFG.hogarId || 'casa';
  const hRef = doc(db, 'hogares', H);
  const col = n => collection(db, 'hogares', H, n);
  const em = u => (u.email || '').toLowerCase();
  const evDoc = d => { const x = d.data({ serverTimestamps: 'estimate' }); return { ...x, id: d.id, ts: x.ts?.toMillis?.() || Date.now() }; };

  async function perfil(u) {
    const r = doc(col('usuarios'), u.uid);
    const s = await getDoc(r);
    if (!s.exists()) await setDoc(r, { nombre: u.nombre, email: u.email, color: COLORES[Math.floor(Math.random() * COLORES.length)] });
    else if (s.data().email !== u.email) await updateDoc(r, { email: u.email });
  }

  // ---- notificaciones push (Firebase Cloud Messaging + sw.js) ----
  const TK = 'casa-push-token';
  const ls = { get: () => { try { return localStorage.getItem(TK); } catch { return null; } },
    set: v => { try { v ? localStorage.setItem(TK, v) : localStorage.removeItem(TK); } catch { } } };
  const esIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const instalada = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const vapidOk = () => CFG.vapidKey && !String(CFG.vapidKey).startsWith('TU_');
  let messaging = null;
  async function msg() {
    if (messaging) return messaging;
    if (!(await isSupported())) return null;
    return messaging = getMessaging(app);
  }
  async function registrarToken(uid) {
    const reg = await navigator.serviceWorker.register('/sw.js');
    await navigator.serviceWorker.ready;
    const m = await msg();
    const tok = await getToken(m, { vapidKey: CFG.vapidKey, serviceWorkerRegistration: reg });
    if (!tok) throw new UxError('No se pudo obtener el permiso de notificaciones de este dispositivo.');
    const viejo = ls.get();
    if (viejo && viejo !== tok) await deleteDoc(doc(col('tokens'), viejo)).catch(() => { });
    await setDoc(doc(col('tokens'), tok), { uid, creado: serverTimestamp(), ua: navigator.userAgent.slice(0, 200) });
    ls.set(tok);
  }
  async function quitarToken() {
    const tok = ls.get(); if (!tok) return;
    try { const m = await msg(); if (m) await deleteToken(m); } catch { }
    await deleteDoc(doc(col('tokens'), tok)).catch(() => { });
    ls.set(null);
  }

  return {
    demo: false,

    /** 'on' | 'off' | 'bloqueadas' | 'ios' (falta instalarla) | 'no' (navegador sin soporte) | 'sin-config' */
    async estadoAvisos() {
      if (!vapidOk()) return 'sin-config';
      if (esIOS() && !instalada()) return 'ios';
      if (!('serviceWorker' in navigator) || !('Notification' in window) || !(await isSupported())) return 'no';
      if (Notification.permission === 'denied') return 'bloqueadas';
      return Notification.permission === 'granted' && ls.get() ? 'on' : 'off';
    },
    async activarAvisos(uid) {
      // requestPermission va primero, sin awaits antes, para que el navegador lo vea como respuesta al toque.
      const p = await Notification.requestPermission();
      if (p !== 'granted') throw new UxError(p === 'denied' ? 'Las notificaciones quedaron bloqueadas. Habilitalas en la configuración del navegador para este sitio.' : 'No se dio permiso para las notificaciones.');
      await registrarToken(uid);
    },
    desactivarAvisos: quitarToken,
    /** Al entrar: renueva el token si el navegador lo cambió (FCM los rota cada tanto). */
    async refrescarAvisos(uid) {
      if (vapidOk() && ls.get() && 'Notification' in window && Notification.permission === 'granted') await registrarToken(uid).catch(() => { });
    },
    async probarAvisos() {
      const r = await fetch('/api/prueba', { method: 'POST', headers: { Authorization: 'Bearer ' + await auth.currentUser.getIdToken() } });
      const t = await r.text();
      if (!r.ok) throw new UxError(r.status === 404 && !t.includes('dispositivos') ? 'Falta desplegar las funciones de Netlify (ver README).' : t);
      return t;
    },
    onAuth: cb => onAuthStateChanged(auth, u => cb(u ? { uid: u.uid, email: em(u), nombre: u.displayName || em(u).split('@')[0] } : null)),
    async login() {
      const p = new GoogleAuthProvider(); p.setCustomParameters({ prompt: 'select_account' });
      try { await signInWithPopup(auth, p); }
      catch (e) {
        if (e.code === 'auth/popup-blocked' || e.code === 'auth/operation-not-supported-in-this-environment') await signInWithRedirect(auth, p);
        else if (e.code !== 'auth/popup-closed-by-user' && e.code !== 'auth/cancelled-popup-request') throw e;
      }
    },
    logout: async () => { await quitarToken().catch(() => { }); await signOut(auth); },

    /** Verifica que el email esté en el hogar; si el hogar no existe y es el admin configurado, lo crea. */
    async entrar(u) {
      try { const s = await getDoc(hRef); if (s.exists()) { await perfil(u); return { estado: 'ok' }; } }
      catch (e) { if (e.code !== 'permission-denied') throw e; }
      if (u.email && u.email === String(CFG.adminEmail || '').toLowerCase()) {
        try {
          await setDoc(hRef, { nombre: 'Nuestra casa', admins: [u.email], miembros: [u.email], creado: serverTimestamp() });
          await perfil(u); return { estado: 'ok' };
        } catch (e) { if (e.code !== 'permission-denied') throw e; }
      }
      return { estado: 'denegado' };
    },

    escuchar(desde, cb) {
      return [
        onSnapshot(col('tareas'), { includeMetadataChanges: true },
          s => cb.tareas(s.docs.map(d => ({ ...d.data(), id: d.id })), !s.metadata.fromCache), cb.error),
        onSnapshot(query(col('eventos'), where('fecha', '>=', desde)), s => cb.eventos(s.docs.map(evDoc)), cb.error),
        onSnapshot(col('usuarios'), s => cb.usuarios(s.docs.map(d => ({ ...d.data(), id: d.id }))), cb.error),
        onSnapshot(hRef, s => cb.hogar(s.exists() ? s.data() : null), cb.error),
      ];
    },

    async eventosEntre(desde, hasta) {
      const s = await getDocs(query(col('eventos'), where('fecha', '>=', desde), where('fecha', '<=', hasta)));
      return s.docs.map(evDoc);
    },

    async aplicar(id, rev, build, ev) {
      const ref = doc(col('tareas'), id);
      const evRef = ev ? doc(col('eventos')) : null;
      let out;
      await runTransaction(db, async tx => {
        const s = await tx.get(ref);
        if (!s.exists()) throw new UxError('La tarea ya no existe.');
        const cur = s.data();
        if ((cur.rev || 0) !== rev) throw new UxError(STALE);
        const next = build(structuredClone(cur)); next.rev = rev + 1;
        tx.set(ref, next);
        if (evRef) tx.set(evRef, { ...ev, tareaId: id, ts: serverTimestamp() });
        out = { prev: cur, next, evId: evRef ? evRef.id : null };
      });
      return out;
    },

    async deshacer(id, res) {
      const ref = doc(col('tareas'), id);
      await runTransaction(db, async tx => {
        const s = await tx.get(ref);
        if (!s.exists() || (s.data().rev || 0) !== res.next.rev) throw new UxError('Ya no se puede deshacer: alguien cambió la tarea después.');
        tx.set(ref, { ...res.prev, rev: res.next.rev + 1 });
        if (res.evId) tx.delete(doc(col('eventos'), res.evId));
      });
    },

    async crearTarea(body, ev) {
      const ref = doc(col('tareas'));
      const b = writeBatch(db);
      b.set(ref, { ...body, rev: 0 });
      b.set(doc(col('eventos')), { ...ev, tareaId: ref.id, ts: serverTimestamp() });
      await b.commit();
    },

    guardarPerfil: (uid, data) => setDoc(doc(col('usuarios'), uid), data, { merge: true }),
    guardarHogar: patch => updateDoc(hRef, patch),
  };
}
