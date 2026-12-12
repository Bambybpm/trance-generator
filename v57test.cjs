// v57: riser a tempo constante con subida continua única.
// La cifra (1/16 = 16 notas/compás) marca la densidad y el barrido asciende UNA vez
// sobre toda la duración: más compases = FX más largo, mismo ritmo, sin repeticiones.
const assert = require('assert');
const E = require('./engine.js');

const base = { fx: 'riser-escala', seed: 42, rootPc: 9, scale: 'menor-natural', octave: 1, bpm: 138, curve: 'acelerada', span: 3, tune: 'escala', octShift: 0, dir: 'subida', lfo: 'no', durramp: 'fija' };

// --- 1. densidad constante: mismo gap y nº de notas proporcional a los compases ---
for (const rate of ['1/16', '1/32']) {
  const gapIdeal = rate === '1/16' ? 1 : 0.5;
  let prev = null;
  for (const bars of [4, 8, 16, 64]) {
    const r = E.buildFx({ ...base, bars, rate });
    const gap = r.notes[1].start - r.notes[0].start;
    assert(Math.abs(gap - gapIdeal) < gapIdeal * 0.15, 'gap ' + rate + ' con ' + bars + ' compases: ' + gap);
    assert(Math.abs(r.notes.length / (bars * 16 / gapIdeal) - 1) < 0.15, 'nº de notas escala con los compases');
    if (prev) assert(r.notes.length > prev, 'mas compases = mas notas');
    prev = r.notes.length;
  }
}
console.log('1. densidad constante (gap ~cifra) y nº de notas proporcional a los compases OK');

// --- 2. subida continua: SIN reinicios del barrido, y termina en el pico ---
for (const bars of [4, 8, 16]) {
  const r = E.buildFx({ ...base, bars, rate: '1/16' });
  const p = r.notes.map((n) => n.midi);
  const resets = p.filter((m, i) => i > 0 && m < p[i - 1] - 3).length;
  assert(resets === 0, bars + ' compases: el barrido no se repite (reinicios=' + resets + ')');
  assert(p[p.length - 1] >= Math.max(...p) - 1, bars + ' compases: la ultima nota esta en el pico');
}
console.log('2. subida continua única y nota final en el pico OK');

// --- 3. FX corto (1 compás): subida completa a la cifra exacta ---
const r1 = E.buildFx({ ...base, bars: 1, rate: '1/16' });
const gap1 = r1.notes[1].start - r1.notes[0].start;
assert(Math.abs(gap1 - 1) < 0.01, 'FX corto: gap 1/16 exacto');
assert(r1.notes[r1.notes.length - 1].midi >= Math.max(...r1.notes.map((n) => n.midi)) - 1, 'FX corto: termina arriba');
console.log('3. FX corto: subida completa a la cifra exacta OK');

// --- 4. la cifra de verdad cambia la densidad ---
const a16 = E.buildFx({ ...base, bars: 4, rate: '1/16' });
const a32 = E.buildFx({ ...base, bars: 4, rate: '1/32' });
assert(a32.notes.length > a16.notes.length * 1.7, '1/32 tiene el doble de notas que 1/16');
console.log('4. cifra real: 1/16 ' + a16.notes.length + ' notas, 1/32 ' + a32.notes.length + ' notas OK');

// --- 5. la dirección mantiene su forma global (sube-baja, baja-sube) ---
const ud = E.buildFx({ ...base, bars: 8, rate: '1/16', dir: 'subida-bajada' });
const pUd = ud.notes.map((n) => n.midi);
const maxIdx = pUd.indexOf(Math.max(...pUd));
assert(maxIdx > pUd.length * 0.3 && maxIdx < pUd.length * 0.7, 'sube-baja: pico en el centro');
const du = E.buildFx({ ...base, bars: 8, rate: '1/16', dir: 'bajada-subida' });
const pDu = du.notes.map((n) => n.midi);
assert(pDu[0] > pDu[Math.floor(pDu.length / 2)] && pDu[pDu.length - 1] > pDu[Math.floor(pDu.length / 2)], 'baja-sube: alto en los extremos');
console.log('5. direcciones sube-baja y baja-sube con forma global OK');

// --- 6. regresion: rango MIDI 21-108 con climbs largos ---
for (const dir of ['subida', 'bajada', 'subida-bajada', 'bajada-subida']) {
  for (const fx of ['riser-escala', 'riser-cromatico', 'downlifter']) {
    for (const oct of [-1, 0, 1]) {
      const r = E.buildFx({ ...base, bars: 64, rate: '1/32', dir, fx, octave: oct });
      for (const n of r.notes) assert(n.midi >= 21 && n.midi <= 108, 'rango: ' + fx + '/' + dir + '/oct' + oct + ' -> ' + n.midi);
    }
  }
}
console.log('6. rango MIDI 21-108 con climbs largos OK');

console.log('\nOK v57 — riser largo = más largo al mismo tempo, sin repeticiones: todo pasa');
