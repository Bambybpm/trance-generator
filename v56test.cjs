// v56: la cifra del riser marca la densidad REAL y el barrido se cicla.
// Mas compases = FX mas largo al MISMO tempo (antes se estiraba y sonaba mas lento).
const assert = require('assert');
const E = require('./engine.js');

const base = { fx: 'riser-escala', seed: 42, rootPc: 9, scale: 'menor-natural', octave: 1, bpm: 138, curve: 'acelerada', span: 3, tune: 'escala', octShift: 0, dir: 'subida', lfo: 'no', durramp: 'fija' };

// --- 1. la densidad no depende de los compases: mismo gap, mas notas ---
for (const rate of ['1/16', '1/32']) {
  const gapIdeal = rate === '1/16' ? 1 : 0.5;
  let prev = null;
  for (const bars of [4, 8, 16, 64]) {
    const r = E.buildFx({ ...base, bars, rate });
    const gap = r.notes[1].start - r.notes[0].start;
    assert(Math.abs(gap - gapIdeal) < gapIdeal * 0.15, 'gap ' + rate + ' con ' + bars + ' compases: ' + gap + ' (~' + gapIdeal + ')');
    assert(Math.abs(r.notes.length / (bars * 16 / gapIdeal) - 1) < 0.15, 'nº de notas escala con los compases');
    if (prev) assert(r.notes.length > prev, 'mas compases = mas notas');
    prev = r.notes.length;
  }
}
console.log('1. densidad constante (gap ~cifra) y nº de notas proporcional a los compases OK');

// --- 2. el barrido se cicla y termina en el pico ---
const r8 = E.buildFx({ ...base, bars: 8, rate: '1/16' });
const pitchMax = Math.max(...r8.notes.map((n) => n.midi));
const pitches = r8.notes.map((n) => n.midi);
const resets = pitches.filter((m, i) => i > 0 && m < pitches[i - 1] - 3).length; // saltos hacia abajo = ciclos
assert(resets >= 3, 'el barrido se repite (ciclos): ' + resets + ' reinicios');
assert(r8.notes[r8.notes.length - 1].midi >= pitchMax - 1, 'la ultima nota esta en el pico del barrido');
console.log('2. barrido ciclado (' + resets + ' ciclos) y nota final en el pico OK');

// --- 3. FX corto (pocas pasos para el barrido): una sola subida, a la cifra exacta ---
const r1 = E.buildFx({ ...base, bars: 1, rate: '1/16' });
const gap1 = r1.notes[1].start - r1.notes[0].start;
assert(Math.abs(gap1 - 1) < 0.01, 'FX corto: gap 1/16 exacto');
assert(r1.notes[r1.notes.length - 1].midi >= Math.max(...r1.notes.map((n) => n.midi)) - 1, 'FX corto: subida completa, termina arriba');
console.log('3. FX corto: una sola subida completa a la cifra exacta OK');

// --- 4. la cifra de verdad cambia la densidad ---
const a16 = E.buildFx({ ...base, bars: 4, rate: '1/16' });
const a32 = E.buildFx({ ...base, bars: 4, rate: '1/32' });
assert(a32.notes.length > a16.notes.length * 1.7, '1/32 tiene el doble de notas que 1/16 (' + a32.notes.length + ' vs ' + a16.notes.length + ')');
console.log('4. cifra real: 1/16 ' + a16.notes.length + ' notas, 1/32 ' + a32.notes.length + ' notas OK');

// --- 5. regresion: rango MIDI con ciclos en todas las direcciones ---
for (const dir of ['subida', 'bajada', 'subida-bajada', 'bajada-subida']) {
  for (const fx of ['riser-escala', 'riser-cromatico', 'downlifter']) {
    const r = E.buildFx({ ...base, bars: 64, rate: '1/32', dir, fx });
    for (const n of r.notes) assert(n.midi >= 21 && n.midi <= 108, 'rango: ' + fx + '/' + dir + ' -> ' + n.midi);
  }
}
console.log('5. rango MIDI 21-108 con ciclos largos OK');

console.log('\nOK v56 — el riser mantiene el tempo al alargar los compases: todo pasa');
