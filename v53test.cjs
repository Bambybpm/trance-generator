// v53: los 20 presets de FX generan, respetan rango y exportan MIDI
const E = require('./engine.js');
const fs = require('fs');
let fail = 0;
const ok = (cond, msg) => { if (!cond) { fail++; console.log('FALLO:', msg); } };

// extraer FX_PRESETS de app.js sin ejecutar todo el DOM
const src = fs.readFileSync('app.js', 'utf8');
const m = src.match(/const FX_PRESETS = (\[[\s\S]*?\n  \]);/);
ok(m, 'FX_PRESETS encontrada en app.js');
const FX_PRESETS = eval(m[1]);
ok(FX_PRESETS.length === 20, `20 presets (hay ${FX_PRESETS.length})`);

const names = new Set();
FX_PRESETS.forEach((p, i) => {
  ok(p.name && p.name.length > 3, `preset ${i}: nombre`);
  ok(!names.has(p.name), `preset ${i}: nombre unico (${p.name})`);
  names.add(p.name);
  const c = p.cfg;
  ok(E.FX_TYPES[c.fx], `preset ${i}: fx valido (${c.fx})`);
  ok(c.bars >= 1 && c.bars <= 8, `preset ${i}: compases 1-8`);
  ok(c.curveK >= 0 && c.curveK <= 100, `preset ${i}: curva 0-100`);
  ok(['auto','subida','bajada','subida-bajada','bajada-subida'].includes(c.dir), `preset ${i}: dir valida`);
  ok(['no','tri-1/8','tri-1/16','sq-1/8','sq-1/16'].includes(c.lfo), `preset ${i}: lfo valido`);
  ok(['1/8','1/16','1/32','glide'].includes(c.rate), `preset ${i}: cifra valida`);
  ok(c.span >= 1 && c.span <= 4, `preset ${i}: span 1-4`);

  const o = E.buildFx(Object.assign({ seed: 42, rootPc: 9, scale: 'minor', octave: 1, bpm: 138 }, c));
  ok(Array.isArray(o.notes) && o.notes.length > 0, `${p.name}: genera notas`);
  for (const n of o.notes) ok(n.midi >= 21 && n.midi <= 108, `${p.name}: rango MIDI (${n.midi})`);
  ok(o.meta.totalSteps === c.bars * 16, `${p.name}: compases aplicados`);
  ok(o.meta.curveK === c.curveK && o.meta.lfo === c.lfo && o.meta.dir === (c.dir === 'auto' ? (c.fx === 'downlifter' ? 'bajada' : 'subida') : c.dir), `${p.name}: meta refleja el preset`);
  const bytes = E.buildFxMidiFile(o);
  ok(bytes.length > 100, `${p.name}: exporta MIDI (${bytes.length}B)`);
});

// cada tipo de FX aparece al menos en un preset
const tipos = new Set(FX_PRESETS.map(p => p.cfg.fx));
ok(tipos.size === 9, `los 9 tipos de FX cubiertos (hay ${tipos.size})`);

console.log(fail === 0 ? '\nOK v53 — los 20 presets de FX pasan' : `\nFALLOS: ${fail}`);
process.exit(fail === 0 ? 0 : 1);
