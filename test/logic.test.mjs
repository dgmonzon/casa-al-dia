import assert from 'node:assert/strict';
import { addD, diff, hecha, posponer, cancelar, siguienteCiclo, arrastrar, ocurrencias, estadisticas, puntos } from '../public/logic.js';

const h = '2026-12-04';
const ord = { nombre: 'Barrer', tipo: 'ord', cada: 3, valor: 15, proxima: h, ultima: null, posp: 2, activa: true, rev: 4 };
const ext = { nombre: 'Vidrios', tipo: 'ext', cada: null, valor: 40, proxima: h, ultima: null, posp: 0, activa: true, rev: 0 };

assert.equal(addD('2026-12-30', 3), '2027-01-02');
assert.equal(addD('2027-03-01', -1), '2027-02-28');
assert.equal(diff('2026-12-01', h), 3);

// hecha
let r = hecha(ord, { h, uid: 'a', pct: 90 });
assert.equal(r.proxima, '2026-12-07'); assert.equal(r.ultima, h); assert.equal(r.posp, 0); assert.equal(r.ultimaPor, 'a');
assert.throws(() => hecha(r, { h, uid: 'a', pct: 90 }), /mismo día/);
assert.throws(() => hecha(ord, { h, uid: 'a', pct: 50 }));
assert.equal(hecha(ext, { h, uid: 'a', pct: 100 }).proxima, null);
assert.equal(hecha(ext, { h, uid: 'a', pct: 100, proxima: '2027-01-10' }).proxima, '2027-01-10');
assert.throws(() => hecha(ext, { h, uid: 'a', pct: 100, proxima: h }));

// posponer
assert.equal(posponer(ord, { h, dias: 2 }).proxima, '2026-12-06');
assert.equal(posponer(ord, { h, dias: 2 }).posp, 3);
assert.equal(posponer({ ...ord, proxima: '2026-12-10' }, { h, dias: 1 }).proxima, '2026-12-11');
assert.throws(() => posponer(ord, { h, dias: 0 }));

// cancelar
assert.equal(cancelar(ord, { h }).proxima, '2026-12-07');
assert.equal(siguienteCiclo({ ...ord, proxima: '2026-11-25' }, h), '2026-12-07'); // 25+3=28, 1, 4 (<=hoy) -> 7
assert.equal(cancelar(ext, { h, fecha: '2026-12-20' }).proxima, '2026-12-20');
assert.throws(() => cancelar(ext, { h }));

// arrastrar
const a = arrastrar({ ...ord, proxima: '2026-12-01' }, h);
assert.equal(a.next.proxima, h); assert.equal(a.dias, 3); assert.equal(a.next.posp, 5);
assert.equal(arrastrar(ord, h), null);
assert.equal(arrastrar({ ...ord, activa: false, proxima: '2026-12-01' }, h), null);

// ocurrencias
const oc = ocurrencias(ord, h, addD(h, 6), h);
assert.deepEqual(oc.map(o => o.fecha), ['2026-12-04', '2026-12-07', '2026-12-10']);
assert.deepEqual(oc.map(o => o.estimada), [false, true, true]);
assert.equal(ocurrencias(ext, addD(h, 1), addD(h, 6), h).length, 0);

// estadisticas
const s = estadisticas([
  { tipo: 'hecha', tareaId: 't', nombre: 'Barrer', por: 'a', pct: 80, puntos: puntos(15, 80) },
  { tipo: 'hecha', tareaId: 't', nombre: 'Barrer', por: 'b', pct: 100, puntos: 15 },
  { tipo: 'pospuesta', tareaId: 't', nombre: 'Barrer', por: 'a', dias: 1 },
  { tipo: 'auto', tareaId: 't', nombre: 'Barrer', por: 'sistema', dias: 2 },
  { tipo: 'cancelada', tareaId: 'u', nombre: 'Vidrios', por: 'b' },
  { tipo: 'creada', tareaId: 'u', nombre: 'Vidrios', por: 'b' },
]);
assert.equal(s.k.hechas, 2); assert.equal(s.k.pctProm, 90); assert.equal(s.k.posp, 1); assert.equal(s.k.auto, 2); assert.equal(s.k.canc, 1);
assert.equal(s.personas.a.pts, 12); assert.equal(s.personas.a.pp, 1); assert.equal(s.tareas.t.auto, 2);
console.log('OK: todas las pruebas pasaron');
