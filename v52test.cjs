// v52: dirección del barrido, knob de curva, LFO y cifra del redoble
const E = require('./engine.js');
let fail = 0;
const ok = (cond, msg) => { if (!cond) { fail++; console.log('FALLO:', msg); } };

const base = { fx: 'riser-escala', bars: 4, rootPc: 9, octave: 0, rate: '1/16', span: 2 };

// 1) DIRECCIÓN (v56: el barrido se cicla — la forma se evalúa dentro del primer ciclo,
//    que con bars 4 / 1/16 / span 2 son 14 notas: 2 octavas x 7 grados)
const CYC = 14;
const up = E.buildFx(Object.assign({}, base, { dir: 'subida' }));
const dn = E.buildFx(Object.assign({}, base, { dir: 'bajada' }));
ok(up.notes[0].midi < up.notes[CYC - 1].midi, 'subida: primera < ultima del ciclo');
ok(dn.notes[0].midi > dn.notes[CYC - 1].midi, 'bajada: primera > ultima del ciclo');
ok(up.notes[up.notes.length - 1].midi >= up.notes[0].midi, 'subida: el FX termina en alto');
const ud = E.buildFx(Object.assign({}, base, { dir: 'subida-bajada' }));
const mids = ud.notes.slice(0, CYC).map(n => n.midi);
const maxIdx = mids.indexOf(Math.max(...mids));
ok(maxIdx < CYC - 1 && maxIdx > 0, 'subida-bajada: maximo en el centro del ciclo');
const du = E.buildFx(Object.assign({}, base, { dir: 'bajada-subida' }));
const dcy = du.notes.slice(0, CYC).map(n => n.midi);
ok(dcy[0] > dcy[Math.floor(CYC / 2)], 'baja-sube: empieza alto, baja al centro del ciclo');
ok(dcy[CYC - 1] > dcy[Math.floor(CYC / 2)], 'baja-sube: termina alto el ciclo');
// downlifter auto = bajada; forzar subida funciona
const dl = E.buildFx({ fx: 'downlifter', bars: 4, rootPc: 9, rate: '1/16', span: 2 });
ok(dl.notes[0].midi > dl.notes[dl.notes.length - 1].midi, 'downlifter auto baja');
ok(dl.meta.dir === 'bajada', 'meta.dir del downlifter auto = bajada');
// glide con dirección: bend de bajada termina abajo
const glDn = E.buildFx(Object.assign({}, base, { dir: 'bajada', rate: 'glide' }));
ok(glDn.bends[0].value > glDn.bends[glDn.bends.length - 1].value, 'glide bajada: bend desciende');
const glUp = E.buildFx(Object.assign({}, base, { dir: 'subida', rate: 'glide' }));
ok(glUp.bends[0].value < glUp.bends[glUp.bends.length - 1].value, 'glide subida: bend asciende');
// subida-bajada en el bend continuo
const bUd = E.buildFx(Object.assign({}, base, { fx: 'riser-bend', dir: 'subida-bajada' }));
const bVals = bUd.bends.map(b => b.value);
const bMaxIdx = bVals.indexOf(Math.max(...bVals));
ok(bMaxIdx < bVals.length - 1, 'riser-bend sube-baja: pico antes del final');

// 2) KNOB DE CURVA (curveK 0-100)
const c0 = E.buildFx(Object.assign({}, base, { curveK: 0 }));
const c100 = E.buildFx(Object.assign({}, base, { curveK: 100 }));
const mid = (o) => o.notes[Math.floor(o.notes.length / 2)].vel;
ok(mid(c100) < mid(c0), 'curva 100% aguanta mas al inicio que 0%');
ok(c100.meta.curveK === 100 && c0.meta.curveK === 0, 'meta.curveK guardado');
// clamp
const cOver = E.buildFx(Object.assign({}, base, { curveK: 250 }));
ok(cOver.meta.curveK === 100, 'curveK clamped a 100');
// sin curveK, manda el select
const cSel = E.buildFx(Object.assign({}, base, { curve: 'lineal' }));
ok(cSel.meta.curveK === null, 'sin knob, curveK null');

// 3) LFO
const lfoNo = E.buildFx(Object.assign({}, base, { lfo: 'no' }));
const lfoSq = E.buildFx(Object.assign({}, base, { lfo: 'sq-1/16' }));
const lfoTri = E.buildFx(Object.assign({}, base, { lfo: 'tri-1/8' }));
const velSq = lfoSq.notes.map(n => n.vel);
ok(velSq.some(v => v < 40), 'LFO gate: hay notas silenciadas');
ok(lfoNo.notes.every((n, i) => n.vel === E.buildFx(Object.assign({}, base, { lfo: 'no' })).notes[i].vel), 'LFO no = determinista');
const difs = lfoTri.notes.filter((n, i) => n.vel !== lfoNo.notes[i].vel).length;
ok(difs > 0, 'LFO tri modifica velocidades');
ok(lfoTri.meta.lfo === 'tri-1/8' && lfoSq.meta.lfo === 'sq-1/16', 'meta.lfo guardado');
// LFO en glide = vibrato en bends
const glLfo = E.buildFx(Object.assign({}, base, { rate: 'glide', lfo: 'tri-1/8' }));
const glRef = E.buildFx(Object.assign({}, base, { rate: 'glide', lfo: 'no' }));
ok(glLfo.bends.some((b, i) => b.value !== glRef.bends[i].value), 'LFO en glide = vibrato en el bend');

// 4) CIFRA DEL REDOBLE
const r8 = E.buildFx({ fx: 'redoble', bars: 4, rate: '1/8' });
const r16 = E.buildFx({ fx: 'redoble', bars: 4, rate: '1/16' });
const r32 = E.buildFx({ fx: 'redoble', bars: 4, rate: '1/32' });
ok(r8.notes.length < r16.notes.length && r16.notes.length < r32.notes.length,
  `redoble: notas 1/8 (${r8.notes.length}) < 1/16 (${r16.notes.length}) < 1/32 (${r32.notes.length})`);
// 1/8 sin aceleración final (todas dur 2 y sin step 0.5 al final)
ok(r8.notes.every(n => n.dur === 2), 'redoble 1/8 sin aceleracion: duraciones uniformes');
ok(r32.notes.some(n => n.dur === 0.5), 'redoble 1/16-1/32 acelera al final');

// 5) rango MIDI con todas las direcciones
for (const dir of ['subida', 'bajada', 'subida-bajada', 'bajada-subida']) {
  for (const fx of ['riser-escala', 'riser-cromatico', 'downlifter']) {
    for (const span of [1, 2, 3, 4]) {
      const o = E.buildFx({ fx, dir, span, bars: 4, rootPc: 0, octave: 1, rate: '1/32' });
      for (const n of o.notes) ok(n.midi >= 21 && n.midi <= 108, `rango dir=${dir} fx=${fx} span=${span} midi=${n.midi}`);
    }
  }
}

// 6) los 9 FX siguen exportando MIDI
for (const fx of Object.keys(E.FX_TYPES)) {
  const o = E.buildFx({ fx, bars: 4, rootPc: 9, lfo: 'sq-1/8', curveK: 80, dir: 'subida-bajada' });
  const b = E.buildFxMidiFile(o);
  ok(b.length > 100, `FX ${fx} exporta con la nueva config (${b.length}B)`);
}

console.log(fail === 0 ? '\nOK v52 — dirección, curva, LFO y cifra del redoble: todo pasa' : `\nFALLOS: ${fail}`);
process.exit(fail === 0 ? 0 : 1);
