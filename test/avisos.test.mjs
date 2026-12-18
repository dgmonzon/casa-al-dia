import assert from 'node:assert/strict';
import { armarAvisos, ahoraEn } from '../netlify/lib/avisos.mjs';

const hoy = '2026-12-06'; // domingo
const usuarios = [
  { id: 'a', nombre: 'Ana', avisos: { manana: true, horaManana: 8, noche: true, horaNoche: 21, semanal: true } },
  { id: 'b', nombre: 'Beto', avisos: { manana: false, noche: true, horaNoche: 22, semanal: false } },
  { id: 'c', nombre: 'Caro' }, // valores por defecto: mañana 8, semanal
];
const tareas = [
  { nombre: 'Barrer', activa: true, proxima: '2026-12-05', posp: 1, resp: 'a' },
  { nombre: 'Baño', activa: true, proxima: hoy },
  { nombre: 'Cama', activa: true, proxima: '2026-12-07', ultima: hoy },
  { nombre: 'Vieja', activa: false, proxima: hoy },
];
let r = armarAvisos({ usuarios, tareas, hoy, hora: 8, dia: 0 });
assert.deepEqual(r.map(x => x.uid), ['a', 'c']);
assert.equal(r[0].title, 'Hoy hay 2 tareas');
assert.equal(r[0].body, 'Baño, Barrer · 1 te toca a vos'); // primero las nuevas, después las postergadas
assert.equal(r[1].body, 'Baño, Barrer');

const eventos = [
  { tipo: 'hecha', por: 'c', puntos: 20, fecha: '2026-12-03' },
  { tipo: 'hecha', por: 'a', puntos: 5, fecha: '2026-12-04' },
  { tipo: 'hecha', por: 'c', puntos: 9, fecha: '2026-11-20' },
  { tipo: 'auto', dias: 2, fecha: '2026-12-02' },
];
r = armarAvisos({ usuarios, tareas, eventos, hoy, hora: 21, dia: 0 });
assert.deepEqual(r.map(x => x.tag), ['noche', 'semanal', 'semanal']);
assert.equal(r[0].title, 'Quedan 2 tareas sin decidir');
assert.equal(r[1].title, 'Resumen de la semana: ganó Caro');
assert.equal(r[1].body, 'Caro sumó 20 pts · 2 tareas hechas · 2 postergaciones');
assert.equal(armarAvisos({ usuarios, tareas, hoy, hora: 22, dia: 1 })[0].uid, 'b');
assert.equal(armarAvisos({ usuarios, tareas: [], hoy, hora: 8, dia: 1 }).length, 0);

const n = ahoraEn('America/Argentina/Buenos_Aires', new Date('2026-12-07T02:30:00Z'));
assert.deepEqual(n, { hoy: '2026-12-06', hora: 23, dia: 0 });
assert.equal(ahoraEn('America/Argentina/Buenos_Aires', new Date('2026-12-07T03:10:00Z')).hora, 0);
console.log('OK: avisos');
