// Función programada: corre cada hora y manda los avisos que tocan en esa hora (según la zona horaria del hogar).
import { fb, enviar, tokensPorUsuario, TZ } from '../lib/firebase-admin.mjs';
import { ahoraEn, armarAvisos } from '../lib/avisos.mjs';
import { addD } from '../../public/logic.js';

export default async () => {
  const { db, h } = fb();
  const { hoy, hora, dia } = ahoraEn(TZ);
  const marca = `${hoy} ${hora}`;

  // Evita mandar dos veces en la misma hora si Netlify reintenta la ejecución.
  const ctl = h.collection('sistema').doc('avisos');
  const yaCorrio = await db.runTransaction(async tx => {
    const s = await tx.get(ctl);
    if (s.exists && s.data().ultimaHora === marca) return true;
    tx.set(ctl, { ultimaHora: marca }, { merge: true });
    return false;
  });
  if (yaCorrio) return new Response('ya enviado en esta hora');

  const tokens = await tokensPorUsuario();
  if (!Object.keys(tokens).length) return new Response('sin dispositivos');

  const [us, ts, evs] = await Promise.all([
    h.collection('usuarios').get(),
    h.collection('tareas').where('activa', '==', true).get(),
    dia === 0 ? h.collection('eventos').where('fecha', '>=', addD(hoy, -6)).get() : null,
  ]);
  const avisos = armarAvisos({
    usuarios: us.docs.map(d => ({ ...d.data(), id: d.id })),
    tareas: ts.docs.map(d => d.data()),
    eventos: evs ? evs.docs.map(d => d.data()) : [],
    hoy, hora, dia,
  });
  const n = await enviar(avisos, tokens);
  return new Response(`${marca}: ${avisos.length} avisos, ${n} notificaciones enviadas`);
};

export const config = { schedule: '@hourly' };
