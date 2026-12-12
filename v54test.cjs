// v54: compases FX hasta 64 (16/32/54), rampa de duracion de notas (durramp),
// curva en stutter y sirena, y regresion de rango MIDI con durramp activo.
const assert = require('assert');
const E = require('./engine.js');

// --- 1. compases largos: 16, 32 y 54 ---
for (const bars of [16, 32, 54]) {
  const r = E.buildFx({ fx: 'riser-escala', bars, seed: 42, rootPc: 9, scale: 'menor-natural', octave: 5, bpm: 138, curve: 'acelerada', rate: '1/16', span: 3, tune: 'escala', octShift: 0, dir: 'subida', lfo: 'no' });
  assert.strictEqual(r.meta.totalSteps, bars * 16, 'totalSteps ' + bars);
  const last = r.notes[r.notes.length - 1];
  assert(last.start + last.dur <= bars * 16 + 0.001, 'riser ' + bars + ' cubre toda la duracion (' + (last.start + last.dur) + ' <= ' + bars * 16 + ')');
  assert(Math.abs(last.start + last.dur - bars * 16) < bars * 16 * 0.1, 'riser ' + bars + ' llega hasta el final');
}
const m54 = E.buildFxMidiFile(E.buildFx({ fx: 'riser-escala', bars: 54, seed: 7, rootPc: 9, scale: 'menor-natural', octave: 5, bpm: 138, curve: 'acelerada', rate: '1/16', span: 3, tune: 'escala', octShift: 0, dir: 'subida', lfo: 'no', durramp: 'fija' }));
assert(m54.length > 100, 'MIDI 54 compases exportable');
console.log('1. compases 16/32/54 OK (54 compases -> ' + m54.length + ' bytes de MIDI)');

// --- 2. durramp en riser ---
const base = { fx: 'riser-escala', bars: 4, seed: 99, rootPc: 9, scale: 'menor-natural', octave: 5, bpm: 138, curve: 'acelerada', rate: '1/16', span: 2, tune: 'escala', octShift: 0, dir: 'subida', lfo: 'no' };
const fija = E.buildFx({ ...base, durramp: 'fija' });
const acel = E.buildFx({ ...base, durramp: 'acelera' });
const ral = E.buildFx({ ...base, durramp: 'ralentiza' });
for (const r of [fija, acel, ral]) assert(r.meta.durramp, 'meta.durramp presente');
assert.strictEqual(fija.meta.durramp, 'fija');
assert.strictEqual(acel.meta.durramp, 'acelera');
assert.strictEqual(ral.meta.durramp, 'ralentiza');
const dursFija = fija.notes.map((n) => n.dur);
assert(Math.max(...dursFija) - Math.min(...dursFija) < 0.01, 'fija: duraciones iguales');
const dursAcel = acel.notes.map((n) => n.dur);
assert(dursAcel[dursAcel.length - 1] < dursAcel[0] - 0.05, 'acelera: ultima nota mas corta que la primera');
assert(dursAcel[dursAcel.length - 1] >= 0.15, 'acelera: suelo de 0.15');
const dursRal = ral.notes.map((n) => n.dur);
assert(dursRal[dursRal.length - 1] > dursRal[0] + 0.05, 'ralentiza: ultima nota mas larga que la primera');
console.log('2. durramp fija/acelera/ralentiza OK (primera ' + dursAcel[0].toFixed(2) + ' -> ultima ' + dursAcel[dursAcel.length - 1].toFixed(2) + ' en acelera)');

// --- 3. curva en stutter y sirena (velocidades responden al knob) ---
const midVel = (r) => {
  const ns = r.notes.filter((n) => n.start > r.meta.totalSteps * 0.2 && n.start < r.meta.totalSteps * 0.5);
  const avg = ns.reduce((a, n) => a + n.vel, 0) / ns.length;
  return avg;
};
const st0 = E.buildFx({ fx: 'stutter', bars: 2, seed: 5, rootPc: 9, scale: 'menor-natural', octave: 5, bpm: 138, curve: 'acelerada', curveK: 0, rate: '1/16', span: 3, tune: 'auto', octShift: 0, dir: 'auto', lfo: 'no' });
const st100 = E.buildFx({ fx: 'stutter', bars: 2, seed: 5, rootPc: 9, scale: 'menor-natural', octave: 5, bpm: 138, curve: 'acelerada', curveK: 100, rate: '1/16', span: 3, tune: 'auto', octShift: 0, dir: 'auto', lfo: 'no' });
assert(midVel(st0) > midVel(st100) + 5, 'stutter: curva 0 suena antes que curva 100 (' + midVel(st0).toFixed(1) + ' vs ' + midVel(st100).toFixed(1) + ')');
const si0 = E.buildFx({ fx: 'sirena', bars: 4, seed: 5, rootPc: 9, scale: 'menor-natural', octave: 5, bpm: 138, curve: 'acelerada', curveK: 0, rate: '1/16', span: 3, tune: 'auto', octShift: 0, dir: 'auto', lfo: 'tri-1/8' });
const si100 = E.buildFx({ fx: 'sirena', bars: 4, seed: 5, rootPc: 9, scale: 'menor-natural', octave: 5, bpm: 138, curve: 'acelerada', curveK: 100, rate: '1/16', span: 3, tune: 'auto', octShift: 0, dir: 'auto', lfo: 'tri-1/8' });
assert(midVel(si0) > midVel(si100) + 5, 'sirena: curva 0 suena antes que curva 100 (' + midVel(si0).toFixed(1) + ' vs ' + midVel(si100).toFixed(1) + ')');
console.log('3. curva en stutter y sirena OK');

// --- 4. regresion: rango MIDI 21-108 con todas las combinaciones de durramp ---
let combos = 0;
for (const fx of ['riser-escala', 'riser-cromatico', 'riser-bend', 'downlifter', 'stutter', 'sirena']) {
  for (const durramp of ['fija', 'acelera', 'ralentiza']) {
    for (const dir of ['auto', 'subida', 'bajada', 'subida-bajada', 'bajada-subida']) {
      for (const octShift of [-1, 0, 1]) {
        const r = E.buildFx({ fx, bars: 4, seed: combos, rootPc: 9, scale: 'menor-natural', octave: 5, bpm: 138, curve: 'acelerada', curveK: 70, rate: '1/16', span: 4, tune: 'auto', octShift, dir, lfo: 'no', durramp });
        for (const n of r.notes) assert(n.midi >= 21 && n.midi <= 108, 'rango: ' + fx + '/' + durramp + '/' + dir + '/oct' + octShift + ' -> ' + n.midi);
        for (const b of r.bends) assert(Number.isFinite(b.value) && b.value >= -8192 && b.value <= 8191, 'bend razonable');
        combos++;
      }
    }
  }
}
console.log('4. regresion de rango OK: ' + combos + ' combos fx x durramp x dir x octava');

console.log('\nOK v54 — compases largos, rampa de duracion, curva en stutter/sirena y rango MIDI: todo pasa');
