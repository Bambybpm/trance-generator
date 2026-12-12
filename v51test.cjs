// v51: FX configurable y visualizado — test del motor
const E = require('./engine.js');
let fail = 0;
const ok = (cond, msg) => { if (!cond) { fail++; console.log('FALLO:', msg); } };

// 1) rango MIDI 21..108 en 3456 combinaciones de riser/downlifter
let comb = 0;
for (const fx of ['riser-escala', 'riser-cromatico', 'downlifter']) {
  for (const curve of ['suave', 'lineal', 'acelerada']) {
    for (const rate of ['1/8', '1/16', '1/32', 'glide']) {
      for (const span of [1, 2, 3, 4]) {
        for (const tune of ['auto', 'escala', 'cromatico']) {
          for (const rootPc of [0, 5, 9, 11]) {
            for (const octave of [0, 1]) {
              comb++;
              const o = E.buildFx({ fx, curve, rate, span, tune, rootPc, octave, bars: 4, seed: 42 });
              for (const n of o.notes) ok(n.midi >= 21 && n.midi <= 108, `rango ${fx} span=${span} rate=${rate} midi=${n.midi}`);
            }
          }
        }
      }
    }
  }
}
console.log('combinaciones de rango:', comb);

// 2) span 4 sigue dentro de rango y termina mas alto que span 1
const s1 = E.buildFx({ fx: 'riser-escala', span: 1, rate: '1/16', rootPc: 9, octave: 1, bars: 4 });
const s4 = E.buildFx({ fx: 'riser-escala', span: 4, rate: '1/16', rootPc: 9, octave: 1, bars: 4 });
ok(Math.max(...s4.notes.map(n => n.midi)) > Math.max(...s1.notes.map(n => n.midi)), 'span4 > span1');
ok(Math.max(...s4.notes.map(n => n.midi)) <= 108, 'span4 <= 108');

// 3) octShift +1 sube el registro
const o0 = E.buildFx({ fx: 'riser-escala', rootPc: 9, octave: 0, octShift: 0, bars: 2 });
const o1 = E.buildFx({ fx: 'riser-escala', rootPc: 9, octave: 0, octShift: 1, bars: 2 });
ok(Math.max(...o1.notes.map(n => n.midi)) > Math.max(...o0.notes.map(n => n.midi)), 'octShift +1 sube');
ok(Math.max(...o1.notes.map(n => n.midi)) <= 108, 'octShift clamped <= 108');

// 4) cromatico: todos los semitonos (distancia minima entre notas = 1)
const cr = E.buildFx({ fx: 'riser-cromatico', tune: 'cromatico', rootPc: 9, octave: 1, bars: 2, rate: '1/16', span: 1 });
const ms = cr.notes.map(n => n.midi).sort((a, b) => a - b);
let chrom = ms.some((m, i) => i > 0 && m - ms[i - 1] === 1);
ok(chrom, 'cromatico incluye semitonos consecutivos');

// 5) curvas: acelerada deja mas densidad al final que suave
const curvaS = E.buildFx({ fx: 'riser-escala', curve: 'suave', rate: '1/16', rootPc: 9, bars: 2, span: 2 });
const curvaA = E.buildFx({ fx: 'riser-escala', curve: 'acelerada', rate: '1/16', rootPc: 9, bars: 2, span: 2 });
const velMidS = curvaS.notes[Math.floor(curvaS.notes.length / 2)].vel;
const velMidA = curvaA.notes[Math.floor(curvaA.notes.length / 2)].vel;
ok(velMidA < velMidS, 'acelerada mas callada a mitad que suave');

// 6) glide: 1 nota y muchos bends con RPN de rango
const gl = E.buildFx({ fx: 'riser-escala', rate: 'glide', rootPc: 9, bars: 4, span: 2 });
ok(gl.notes.length === 1, 'glide = 1 nota');
ok((gl.bends || []).length > 100, 'glide con muchos bends');
ok(gl.meta.bendRange === 24, 'bendRange 24');
const bytes = E.buildFxMidiFile(gl);
ok(bytes && bytes.length > 200, 'MIDI del glide exportable');
const pm = E.parseMidi(Array.from(bytes));
ok(pm && Array.isArray(pm.tracks) && pm.tracks.length >= 1, 'MIDI FX parseable (roundtrip)');

// 7) meta refleja la configuracion
const cfgFx = E.buildFx({ fx: 'downlifter', curve: 'lineal', rate: '1/32', span: 2, tune: 'escala', octShift: -1, rootPc: 4, bars: 8 });
ok(cfgFx.meta.curve === 'lineal' && cfgFx.meta.rate === '1/32' && cfgFx.meta.span === 2 && cfgFx.meta.tune === 'escala' && cfgFx.meta.octShift === -1, 'meta guarda la config');

// 8) todos los 9 FX siguen generando y exportando
for (const fx of Object.keys(E.FX_TYPES)) {
  const o = E.buildFx({ fx, bars: 4, rootPc: 9 });
  ok(Array.isArray(o.notes), `FX ${fx} genera notas`);
  const b = E.buildFxMidiFile(o);
  ok(b.length > 100, `FX ${fx} exporta MIDI (${b.length}B)`);
}

console.log(fail === 0 ? '\nOK v51 — todos los tests del FX pasan' : `\nFALLOS: ${fail}`);
process.exit(fail === 0 ? 0 : 1);
