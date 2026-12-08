// Conexión con Firebase desde las funciones de Netlify (credenciales en variables de entorno).
import { initializeApp, cert, getApps } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { getMessaging } from 'firebase-admin/messaging';
import { getAuth } from 'firebase-admin/auth';

export const HOGAR = process.env.HOGAR_ID || 'casa';
export const TZ = process.env.HOGAR_TZ || 'America/Argentina/Buenos_Aires';
export const APP_URL = process.env.URL || '/';

export function fb() {
  if (!getApps().length) {
    initializeApp({ credential: cert({
      projectId: process.env.FIREBASE_PROJECT_ID,
      clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
      privateKey: (process.env.FIREBASE_PRIVATE_KEY || '').replace(/\\n/g, '\n'),
    }) });
  }
  const db = getFirestore();
  return { db, msg: getMessaging(), auth: getAuth(), h: db.collection('hogares').doc(HOGAR) };
}

/** Manda cada aviso a todos los dispositivos de su persona y borra los tokens que ya no sirven. */
export async function enviar(avisos, tokensPorUid) {
  const { msg, h } = fb();
  let enviados = 0;
  for (const a of avisos) {
    const tokens = tokensPorUid[a.uid] || [];
    if (!tokens.length) continue;
    const r = await msg.sendEachForMulticast({
      tokens,
      data: { title: a.title, body: a.body, tag: a.tag, url: APP_URL },
      webpush: { headers: { Urgency: 'normal', TTL: '21600' } },
    });
    enviados += r.successCount;
    await Promise.all(r.responses.map((x, i) => {
      const c = x.error?.code;
      return c === 'messaging/registration-token-not-registered' || c === 'messaging/invalid-registration-token' || c === 'messaging/invalid-argument'
        ? h.collection('tokens').doc(tokens[i]).delete() : null;
    }));
  }
  return enviados;
}

export async function tokensPorUsuario() {
  const { h } = fb();
  const s = await h.collection('tokens').get(), out = {};
  s.forEach(d => (out[d.data().uid] ??= []).push(d.id));
  return out;
}
