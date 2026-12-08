// POST /api/prueba — manda una notificación de prueba a los dispositivos de quien la pide.
import { fb, enviar, tokensPorUsuario } from '../lib/firebase-admin.mjs';

export default async req => {
  if (req.method !== 'POST') return new Response('Usá POST', { status: 405 });
  const { auth, h } = fb();
  let u;
  try { u = await auth.verifyIdToken((req.headers.get('authorization') || '').replace(/^Bearer /, '')); }
  catch { return new Response('Tu sesión no es válida. Volvé a entrar.', { status: 401 }); }
  const hogar = (await h.get()).data();
  if (!hogar?.miembros?.includes((u.email || '').toLowerCase())) return new Response('No estás en este hogar.', { status: 403 });
  const tokens = await tokensPorUsuario();
  if (!tokens[u.uid]?.length) return new Response('No hay dispositivos con avisos activados para tu cuenta.', { status: 404 });
  const n = await enviar([{ uid: u.uid, tag: 'prueba', title: 'Casa al día', body: 'Así te van a llegar los avisos.' }], tokens);
  return new Response(n ? `Enviada a ${n} dispositivo${n === 1 ? '' : 's'}.` : 'No se pudo enviar.', { status: n ? 200 : 500 });
};

export const config = { path: '/api/prueba' };
