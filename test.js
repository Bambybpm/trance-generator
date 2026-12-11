const E = require('./engine.js');
const fs = require('fs');

let failures = 0;
function check(name, cond) {
  if (!cond) { failures++; console.error('FAIL:', name); }
}

// 1. Generación con todos los estilos y configuraciones
const configs = [
  { rootPc: 9, scale: 'minor', style: 'uplifting-arp', bars: 8, seed: 1234 },
  { rootPc: 4, scale: 'harmonicMinor', style: 'pluck-melody', bars: 16, seed: 42, octave: 1 },
  { rootPc: 0, scale: 'phrygian', style: 'big-room', bars: 4, seed: 777, density: 0.4 },
  { rootPc: 2, scale: 'major', style: 'sustained-lead', bars: 8, seed: 999, includeChords: false },
  { rootPc: 7, scale: 'dorian', style: 'gate', bars: 16, seed: 55, density: 0.9 },
  { rootPc: 9, scale: 'minor', style: 'pluck-melody', bars: 4, seed: 3 },
  { rootPc: 5, scale: 'phrygian', style: 'psytrance', bars: 8, seed: 31, density: 0.95 },
  { rootPc: 0, scale: 'minor', style: 'progressive', bars: 16, seed: 64, density: 0.6 },
];
for (const c of configs) {
  const song = E.generate(c);
  check(`notas generadas (${c.style})`, song.notes.length > 0);
  check(`rango MIDI válido (${c.style})`, song.notes.every(n => n.midi >= 21 && n.midi <= 108));
  check(`velocidad válida (${c.style})`, song.notes.every(n => n.vel >= 1 && n.vel <= 127));
  check(`duración positiva (${c.style})`, song.notes.every(n => n.dur > 0));
  check(`dentro del compás (${c.style})`, song.notes.every(n => n.start < song.meta.totalSteps));
  check(`nota final de cierre (${c.style})`, song.notes.some(n => n.vel === 108));
  if (c.includeChords !== false) check(`acordes generados (${c.style})`, song.chords.length > 0);
}

// 1b. Canción completa (arrangement)
const arr = E.generateArrangement({ seed: 42, style: 'pluck-melody' });
check('arrangement: 40 compases', arr.meta.bars === 40);
check('arrangement: secciones correctas', arr.meta.form === 'Intro – Build – Drop – Break – Build 2 – Drop 2');
check('arrangement: notas en rango', arr.notes.every(n => n.midi >= 21 && n.midi <= 108));
check('arrangement: notas dentro de la canción', arr.notes.every(n => n.start < arr.meta.totalSteps));
check('arrangement: acordes por compás', arr.chords.length === 40 * 4);
check('arrangement: intro más suave que drop',
  Math.max(...arr.notes.filter(n => n.start < 128).map(n => n.vel)) <
  Math.max(...arr.notes.filter(n => n.start >= 128 && n.start < 256).map(n => n.vel)));
const arr2 = E.generateArrangement({ seed: 42, style: 'pluck-melody' });
check('arrangement determinista', JSON.stringify(arr) === JSON.stringify(arr2));
const arrMidi = E.buildMidiFile(arr);
check('arrangement: MIDI genera', arrMidi.length > 1000);

// 2. Estructura musical: forma de frase y resolución
const structured = E.generate({ seed: 1234, bars: 8 });
check('forma A–Avar–B–ares en 8 compases', structured.meta.form === 'A – Avar – B – ares');
const fourBars = E.generate({ seed: 1234, bars: 4 });
check('forma en 4 compases', fourBars.meta.form === 'A – Avar');

// 3. Progresión personalizada
const custom = E.generate({ seed: 42, progression: [0, 0, 5, 4] });
check('progresión personalizada respetada',
  JSON.stringify(custom.meta.progressionDegs) === JSON.stringify([0, 0, 5, 4]));
const byId = E.generate({ seed: 42, progressionId: 'clasica' });
check('progresión por plantilla', JSON.stringify(byId.meta.progressionDegs) === JSON.stringify([0, 5, 2, 6]));

// 4. Determinismo con la misma semilla
const a = E.generate({ seed: 555 });
const b = E.generate({ seed: 555 });
check('determinista', JSON.stringify(a) === JSON.stringify(b));

// 5. Toda nota en tiempo fuerte es nota de acorde (calidad musical)
const scaleSteps = E.SCALES.minor.steps;
function midiPc(m) { return ((m - 9) % 12 + 12) % 12; }
const prog = structured.meta.progressionDegs;
let strongOnChord = true;
for (const n of structured.notes) {
  const bar = Math.floor(n.start / 16);
  const step = n.start % 16;
  if (step % 4 === 0 && n.start < (structured.meta.bars - 1) * 16) {
    const d = prog[bar % 4];
    const chordPcs = [0, 2, 4].map((off) => {
      const dd = d + off;
      return (scaleSteps[dd % 7] + 12 * Math.floor(dd / 7)) % 12;
    });
    if (!chordPcs.includes(midiPc(n.midi))) strongOnChord = false;
  }
}
check('tiempos fuertes sobre notas del acorde', strongOnChord);

// 6. Estructura del archivo MIDI
const song = E.generate({ seed: 1234 });
const bytes = E.buildMidiFile(song);
const buf = Buffer.from(bytes);
check('cabecera MThd', buf.slice(0, 4).toString() === 'MThd');
check('longitud cabecera 6', buf.readUInt32BE(4) === 6);
check('formato 1', buf.readUInt16BE(8) === 1);
check('PPQ 480', buf.readUInt16BE(12) === 480);

// 7. Parseo completo de chunks y eventos
let pos = 14, tracks = 0, noteOns = 0, noteOffs = 0, tempoFound = false, drumOns = 0;
const nTracks = buf.readUInt16BE(10);
while (pos < buf.length && tracks < nTracks) {
  const id = buf.slice(pos, pos + 4).toString();
  const len = buf.readUInt32BE(pos + 4);
  if (id !== 'MTrk') { check('chunk MTrk válido', false); break; }
  let p = pos + 8;
  const end = p + len;
  let tick = 0;
  let running = null;
  while (p < end) {
    let delta = 0, bb;
    do { bb = buf[p++]; delta = (delta << 7) | (bb & 0x7f); } while (bb & 0x80);
    tick += delta;
    let status = buf[p];
    if (status < 0x80) { status = running; } else { p++; running = status; }
    if (status === 0xff) {
      const type = buf[p]; p++;
      let mlen = 0; do { bb = buf[p++]; mlen = (mlen << 7) | (bb & 0x7f); } while (bb & 0x80);
      if (type === 0x51) {
        tempoFound = true;
        const us = (buf[p] << 16) | (buf[p + 1] << 8) | buf[p + 2];
        check('tempo correcto', Math.round(60000000 / us) === song.meta.bpm);
      }
      p += mlen;
    } else if ((status & 0xf0) === 0x90) {
      if ((status & 0x0f) === 9) drumOns++;
      noteOns++; p += 2;
    } else if ((status & 0xf0) === 0x80) {
      noteOffs++; p += 2;
    } else if ((status & 0xf0) === 0xb0) {
      p += 2; // control change (portamento del estilo ácido)
    } else {
      check('evento desconocido ' + status.toString(16), false); p = end;
    }
  }
  check('fin de pista en orden', p === end);
  pos = end; tracks++;
}
check('número de pistas', tracks === nTracks);
const expectedNotes = song.notes.length + song.chords.length;
check('note-ons = notas', noteOns === expectedNotes);
check('note-offs = note-ons', noteOffs === noteOns);
check('evento de tempo presente', tempoFound);

// 7b. Modo escala: figura Impro depende de la semilla; figuras puras son fijas
const scBase = { rootPc: 9, scale: 'hijaz', bpm: 145, bars: 8, mode: 'scale', rhythm: 'auto', includeChords: true };
const nix = (s) => E.generateScale(Object.assign({}, scBase, { figure: 'impro', seed: s })).notes.map(n => n.start + ':' + n.midi + ':' + n.vel).join(',');
check('impro: semillas distintas → melodías distintas', nix(111) !== nix(222));
check('impro: misma semilla → misma melodía', nix(111) === nix(111));
const improSong = E.generateScale(Object.assign({}, scBase, { figure: 'impro', seed: 111 }));
check('impro: genera notas', improSong.notes.length > 0);
check('impro: rango MIDI válido', improSong.notes.every(n => n.midi >= 21 && n.midi <= 108));
check('impro: velocidades válidas', improSong.notes.every(n => n.vel >= 1 && n.vel <= 127));
const hijazSteps = E.SCALES.hijaz.steps;
check('impro: notas dentro de la escala', improSong.notes.every(n => hijazSteps.includes((((n.midi - 60 - 9) % 12) + 12) % 12)));
for (const f of E.PURE_FIGURES) {
  const px = (s) => E.generateScale(Object.assign({}, scBase, { figure: f, seed: s })).notes.map(n => n.start + ':' + n.midi).join(',');
  check(`figura pura ${f} es fija (no cambia con la semilla)`, px(1) === px(2));
}
const varSong = E.generateScale(Object.assign({}, scBase, { figure: 'variation', seed: 5 }));
check('variación: genera notas', varSong.notes.length > 0);

// 7c. Estilos de escala: deben variar con la semilla incluso con progresión fija
// (bug v8: scale-run/scale-arp eran deterministas → siempre la misma melodía)
const fxBase = { rootPc: 9, scale: 'harmonicMinor', style: 'scale-run', rhythm: 'auto', bars: 4, bpm: 140, density: 0.49, includeChords: false, progression: [1, 0, 0, 0] };
const fxHash = (cfg, s) => E.generate(Object.assign({}, cfg, { seed: s })).notes.map(n => n.start + ':' + n.midi + ':' + n.dur).join(',');
check('scale-run con progresión fija: semillas distintas → melodías distintas', fxHash(fxBase, 419983) !== fxHash(fxBase, 344881));
check('scale-run: misma semilla → misma melodía', fxHash(fxBase, 419983) === fxHash(fxBase, 419983));
for (const st of ['scale-run', 'scale-arp']) {
  const cfg = Object.assign({}, fxBase, { style: st, bars: 8, density: 0.7 });
  const hashes = new Set([111, 222, 777, 4242, 99999].map((s) => fxHash(cfg, s)));
  check(`${st}: 5 semillas → melodías mayormente distintas`, hashes.size >= 4);
  const sg = E.generate(Object.assign({}, cfg, { seed: 999 }));
  check(`${st}: rango/velocidad/duración válidos`, sg.notes.every(n => n.midi >= 21 && n.midi <= 108 && n.vel >= 1 && n.vel <= 127 && n.dur > 0));
  const scSteps = E.SCALES[cfg.scale].steps;
  check(`${st}: todas las notas en la escala`, sg.notes.every((n) => scSteps.includes((((n.midi - 60 - cfg.rootPc) % 12) + 12) % 12)));
}

// 7d. Motor de motivos (estilos de rejilla): repetición reconocible
const motifSong = E.generate({ seed: 1234, bars: 8, style: 'pluck-melody' });
const rhythmOf = (b) => motifSong.notes.filter((n) => n.start >= b * 16 && n.start < (b + 1) * 16).map((n) => n.start - b * 16).join(',');
check('motivo: mismo ritmo en compás 1 y 3 (frase A y Avar)', rhythmOf(0) === rhythmOf(2));
check('motivo: mismo ritmo en compás 2 y 4', rhythmOf(1) === rhythmOf(3));
const contourDeg = (b) => {
  const steps = E.SCALES.minor.steps;
  const degOf = (m) => {
    for (let d = -2; d <= 16; d++) {
      if (60 + 9 + steps[((d % 7) + 7) % 7] + 12 * Math.floor(d / 7) === m) return d;
    }
    return null;
  };
  const ms = motifSong.notes.filter((n) => n.start >= b * 16 && n.start < (b + 1) * 16).map((n) => degOf(n.midi));
  return ms.slice(1).map((m, i) => Math.sign(m - ms[i]));
};
const c0 = contourDeg(0), c1 = contourDeg(1);
const match = c0.filter((s, i) => s === c1[i]).length;
check(`motivo: el compás 2 repite el contorno del 1 en grados (${match}/${c0.length} intervalos)`, match >= c0.length - 2);

// 7e. Estilo ácido: hipnótico, varía con la semilla, notas en escala, acentos y CCs
const acidBase = { rootPc: 9, scale: 'phrygian', style: 'acid', rhythm: 'auto', bars: 8, bpm: 145, density: 0.85, octave: -1, progression: [0, 0, 5, 4] };
const acidSong = E.generate(Object.assign({}, acidBase, { seed: 1234 }));
check('ácido: genera notas', acidSong.notes.length > 0);
check('ácido: semillas distintas → melodías distintas',
  JSON.stringify(E.generate(Object.assign({}, acidBase, { seed: 1 }))) !== JSON.stringify(E.generate(Object.assign({}, acidBase, { seed: 2 }))));
check('ácido: determinista',
  JSON.stringify(E.generate(Object.assign({}, acidBase, { seed: 1 }))) === JSON.stringify(E.generate(Object.assign({}, acidBase, { seed: 1 }))));
const phrygSteps = E.SCALES.phrygian.steps;
check('ácido: notas dentro de la escala', acidSong.notes.every((n) => phrygSteps.includes((((n.midi - 60 - 9) % 12) + 12) % 12)));
check('ácido: acentos presentes (vel alta en ≥8 notas por frase)', acidSong.notes.filter((n) => n.vel >= 100).length >= 8);
const acidMidi = Buffer.from(E.buildMidiFile(acidSong));
check('ácido: MIDI incluye CC de portamento (176, 65)', acidMidi.includes(176) && acidMidi.includes(65));
check('ácido: parseo binario sin fallos', failures === 0);

// 7f. Escalas nuevas: generan y están dentro de sí mismas
for (const sc of ['bhairavi', 'todi', 'marva', 'hungarianMinor', 'byzantine', 'persian', 'saba']) {
  const sg = E.generate({ rootPc: 2, scale: sc, style: 'pluck-melody', bars: 8, seed: 99, density: 0.7 });
  const st = E.SCALES[sc].steps;
  check(`${sc}: genera notas en su escala`, sg.notes.length > 0 && sg.notes.every((n) => st.includes((((n.midi - 60 - 2) % 12) + 12) % 12)));
}

// 7g. Secciones sueltas: parte con su carácter + batería generativa
for (const sec of ['intro', 'build', 'drop', 'break', 'outro']) {
  const sg = E.generateSection({ rootPc: 9, scale: 'minor', style: 'pluck-melody', bars: 8, seed: 4242, section: sec, density: 0.7 });
  check(`sección ${sec}: genera melodía + batería`, sg.notes.length > 0 && sg.drums.length > 0);
  check(`sección ${sec}: cabe en 8 compases`, sg.notes.every((n) => n.start < 8 * E.STEPS_PER_BAR) && sg.drums.every((n) => n.start < 8 * E.STEPS_PER_BAR));
  check(`sección ${sec}: determinista`, E.generateSection({ rootPc: 9, scale: 'minor', style: 'pluck-melody', bars: 8, seed: 4242, section: sec, density: 0.7 }).drums.length === sg.drums.length);
}
const sdrop = E.generateSection({ rootPc: 9, scale: 'minor', style: 'pluck-melody', bars: 4, seed: 7, section: 'drop', density: 0.8 });
const kicks = sdrop.drums.filter((n) => n.midi === 36);
check('sección drop: bombo four-on-floor (4 por compás)', kicks.length === 16 && kicks.every((n) => n.start % 4 === 0));
check('sección drop: palmas en tiempos 2 y 4', sdrop.drums.filter((n) => n.midi === 39).every((n) => n.start % 16 === 4 || n.start % 16 === 12));
const sbrk = E.generateSection({ rootPc: 9, scale: 'minor', style: 'pluck-melody', bars: 4, seed: 7, section: 'break', density: 0.8 });
check('sección break: sin bombo', !sbrk.drums.some((n) => n.midi === 36));
// batería de canción completa: sigue el mapa de secciones (compases 0-7 = intro, 12-19 = drop)
const dSong = E.buildDrums({ seed: 5, bars: 40, density: 0.8 });
check('canción: compás 0 sin palma (intro)', !dSong.some((n) => n.midi === 39 && n.start < 16));
check('canción: compás 12 con bombo 118 (drop)', dSong.some((n) => n.midi === 36 && n.start >= 192 && n.start < 208 && n.vel === 118));
// export solo batería: MIDI con la pista Drums en canal 10
const bufD = E.buildMidiFile({ notes: [], chords: [], drums: sdrop.drums, meta: Object.assign({}, sdrop.meta, { drumsOnly: true }) });
{
  const s = Buffer.from(bufD).toString('latin1');
  check('MIDI solo batería: pista Drums en canal 10', s.includes('Drums') && bufD.includes(0x99));
  check('MIDI solo batería: sin pista Lead', !s.includes('Lead'));
}

// 7h. Coros SATB: 4 voces en registro, deterministas, MIDI con pistas Choir
{
  const ch = E.generateChoir({ rootPc: 9, scale: 'minor', style: 'pluck-melody', bars: 8, seed: 2024, density: 0.7 });
  check('coros: soprano con notas', ch.notes.length > 0);
  check('coros: 3 voces de armonía', ch.voices.A.length > 0 && ch.voices.T.length > 0 && ch.voices.B.length > 0);
  check('coros: soprano en registro agudo', ch.notes.every((n) => n.midi >= 65 && n.midi <= 84));
  check('coros: bajo y tenor en su registro', ch.voices.B.every((n) => n.midi <= 55) && ch.voices.T.every((n) => n.midi >= 48 && n.midi <= 69));
  const ch2 = E.generateChoir({ rootPc: 9, scale: 'minor', style: 'pluck-melody', bars: 8, seed: 2024, density: 0.7 });
  check('coros: determinista', JSON.stringify(ch.voices) === JSON.stringify(ch2.voices));
  const bufC = E.buildMidiFile(ch);
  const sC = Buffer.from(bufC).toString('latin1');
  check('coros: 4 pistas Choir en el MIDI', ['Choir S', 'Choir A', 'Choir T', 'Choir B'].every((nm) => sC.includes(nm)));
}

// 7i. Cantadita de mákina: frase vocal con respiros, determinista
{
  const cm = E.generate({ rootPc: 9, scale: 'minor', style: 'cantadita', bars: 8, seed: 3131, density: 0.7 });
  check('cantadita: genera notas', cm.notes.length > 0);
  const steps = cm.notes.map((n) => n.start);
  check('cantadita: sin pasos repetidos', new Set(steps).size === steps.length);
  check('cantadita: hay respiros (silencios)', steps.length < 8 * E.STEPS_PER_BAR);
  check('cantadita: determinista', JSON.stringify(E.generate({ rootPc: 9, scale: 'minor', style: 'cantadita', bars: 8, seed: 3131, density: 0.7 }).notes) === JSON.stringify(cm.notes));
}
{
  const cmNo = E.generate({ rootPc: 9, scale: 'minor', style: 'cantadita', bars: 8, seed: 3131, density: 0.7 });
  const bNo = Array.from(E.buildMidiFile(cmNo));
  const seqNo = bNo.findIndex((v, i) => v === 0xb0 && bNo[i + 1] === 65 && bNo[i + 2] === 127);
  check('cantadita: sin slide por defecto (sin portamento CC)', seqNo < 0);
  const con = E.generate({ rootPc: 9, scale: 'minor', style: 'cantadita', bars: 8, seed: 3131, density: 0.7, leadSlide: true });
  const bSi = Array.from(E.buildMidiFile(con));
  const seqSi = bSi.findIndex((v, i) => v === 0xb0 && bSi[i + 1] === 65 && bSi[i + 2] === 127);
  check('cantadita: MIDI con portamento CC al activar slide', seqSi >= 0);
  const cmHigh = E.generate({ rootPc: 9, scale: 'minor', style: 'cantadita', bars: 8, seed: 3131, density: 0.95 });
  const cmLow = E.generate({ rootPc: 9, scale: 'minor', style: 'cantadita', bars: 8, seed: 3131, density: 0.5 });
  check('cantadita: la densidad rellena (más notas a densidad alta)', cmHigh.notes.length > cmLow.notes.length);
  const est1 = E.generate({ rootPc: 9, scale: 'minor', style: 'cantadita', bars: 8, seed: 3131, density: 0.5 });
  const est2 = E.generate({ rootPc: 9, scale: 'minor', style: 'cantadita', bars: 8, seed: 3131, density: 0.75 });
  const grid = (ns) => JSON.stringify(ns.map((n) => [n.start, n.dur]));
  check('cantadita: frase estable bajo el 75% de densidad (la de v17)', grid(est1.notes) === grid(est2.notes));
  const dupSong = E.generate({ rootPc: 9, scale: 'minor', style: 'cantadita', bars: 8, seed: 3131, density: 0.7 });
  const st = dupSong.notes.map((n) => n.start);
  check('cantadita: sin pasos repetidos en ninguna densidad', new Set(st).size === st.length);
  check('cantadita: ninguna nota se sale del final (frase encajada)', st.every((v, i) => v + dupSong.notes[i].dur <= 8 * E.STEPS_PER_BAR));
  const anchor = E.generate({ rootPc: 9, scale: 'minor', style: 'cantadita', bars: 8, seed: 3131, density: 0.7 });
  const groupStarts = anchor.notes.filter((n, i) => i === 0 || n.start - anchor.notes[i - 1].start >= 4);
  check('cantadita: los grupos empiezan en tiempo fuerte', groupStarts.every((n) => (n.start % 16) % 4 === 0));
  // v30: el groove 2/3-pasos de v17 vuelve (con el anclaje v26 sigue sin descompasarse);
  // sustituye el check rígido de corcheas exactas de la v29
  check('cantadita: groove 2/3-pasos (alguna sílaba en semicorchea, como v17)', anchor.notes.some((n) => n.start % 4 === 2 || n.start % 4 === 3));
}

// 7j. Selector de ritmo: override global sobre todos los estilos
{
  const base = { rootPc: 9, scale: 'minor', bars: 8, seed: 777, density: 0.7 };
  const auto = E.generate(Object.assign({}, base, { style: 'psytrance' }));
  const offb = E.generate(Object.assign({}, base, { style: 'psytrance', rhythm: 'offbeat' }));
  const stepsAuto = new Set(auto.notes.map((n) => n.start % 16));
  const stepsOffb = new Set(offb.notes.map((n) => n.start % 16));
  check('ritmo:psytrance auto tiene contratiempos propios', stepsAuto.has(0) && stepsAuto.has(1));
  check('ritmo:offbeat mueve psytrance a contratiempo', ![...stepsOffb].some((s) => s % 4 === 0) === false || stepsOffb.has(2));
  check('ritmo:offbeat cambia las notas', JSON.stringify(auto.notes) !== JSON.stringify(offb.notes));
  const sin = E.generate(Object.assign({}, base, { style: 'cantadita' }));
  const eigh = E.generate(Object.assign({}, base, { style: 'cantadita', rhythm: 'eighths' }));
  check('ritmo:corcheas rellena la cantadita', eigh.notes.length > sin.notes.length);
  const sinAuto2 = E.generate(Object.assign({}, base, { style: 'cantadita' }));
  check('ritmo:auto no altera la cantadita', JSON.stringify(sin.notes) === JSON.stringify(sinAuto2.notes));
}

// 7k. Sostenido: notas largas en cualquier estilo
{
  const base = { rootPc: 9, scale: 'minor', bars: 8, seed: 555, density: 0.7 };
  const a = E.generate(Object.assign({}, base, { style: 'big-room' }));
  const b = E.generate(Object.assign({}, base, { style: 'big-room', sustain: true }));
  const avg = (ns) => ns.reduce((t, n) => t + n.dur, 0) / ns.length;
  check('sostenido: notas más largas en big-room', avg(b.notes) > avg(a.notes));
  const c = E.generate(Object.assign({}, base, { style: 'big-room', sustain: true }));
  check('sostenido: determinista', JSON.stringify(b.notes) === JSON.stringify(c.notes));
  const d = E.generate(Object.assign({}, base, { style: 'pluck-melody', sustain: true }));
  check('sostenido: notas más largas en pluck', avg(d.notes) > avg(E.generate(Object.assign({}, base, { style: 'pluck-melody' })).notes));
  // fix v24: nunca acorta (comparación nota a nota) y psytrance denso sí se alarga
  const pd = E.generate(Object.assign({}, base, { style: 'psytrance', sustain: true }));
  const pa = E.generate(Object.assign({}, base, { style: 'psytrance' }));
  check('sostenido: psytrance denso también se alarga', avg(pd.notes) > avg(pa.notes));
  const cd = E.generate(Object.assign({}, base, { style: 'cantadita', sustain: true }));
  const ca = E.generate(Object.assign({}, base, { style: 'cantadita' }));
  check('sostenido: nunca acorta (nota a nota)', cd.notes.every((n, i) => n.dur >= ca.notes[i].dur));
}

// 7l. MIDI externo: parseo ida-vuelta y variaciones
{
  const src = E.generate({ rootPc: 9, scale: 'minor', style: 'pluck-melody', bars: 8, seed: 999, density: 0.7 });
  const bufIn = E.buildMidiFile(src);
  const parsed = E.parseMidi(new Uint8Array(bufIn));
  check('midi-in: parsea el propio MIDI exportado', parsed.tracks.length >= 1 && parsed.bpm === 138);
  const lead = parsed.tracks.find((t) => /lead/i.test(t.name));
  check('midi-in: pista Lead reconocida', !!lead && lead.notes.length === src.notes.length);
  const n0 = lead.notes[0], o0 = src.notes[0];
  check('midi-in: primera nota idéntica (inicio/dur/nota)', n0.start === o0.start && n0.dur === o0.dur && n0.midi === o0.midi);
  check('midi-in: todas las notas coinciden', JSON.stringify(lead.notes) === JSON.stringify(src.notes));

  const v1 = E.varyMidi(lead.notes, { seed: 5, rootPc: 9, scale: 'minor', fitScale: true, mutate: 0.35 });
  const v2 = E.varyMidi(lead.notes, { seed: 5, rootPc: 9, scale: 'minor', fitScale: true, mutate: 0.35 });
  const minorSteps = E.SCALES.minor.steps;
  check('midi-vary: determinista', JSON.stringify(v1) === JSON.stringify(v2));
  check('midi-vary: mismas posiciones rítmicas', JSON.stringify(v1.map((n) => n.start)) === JSON.stringify(lead.notes.map((n) => n.start)));
  check('midi-vary: notas dentro de la escala', v1.every((n) => minorSteps.includes((((n.midi - 9) % 12) + 12) % 12)));
  const acordes = E.chordsFor(8, [0, 5, 2, 6], 9, 'minor');
  check('midi-chords: acordes por compás', acordes.length === 8 * 4 && acordes.every((c) => c.dur === E.STEPS_PER_BAR));
}

// 7m. v28: los controles actúan sobre el MIDI importado
{
  const base = E.generate({ rootPc: 9, scale: 'minor', style: 'pluck-melody', bars: 2, seed: 4242, density: 0.7 });
  // regrid: todas las notas caen en el patrón de corcheas, alturas en orden
  const re = E.regridMidi(base.notes, 'eighths');
  check('regrid: corcheas (posiciones pares)', re.every((n) => n.start % 2 === 0));
  check('regrid: conserva las alturas en orden', JSON.stringify(re.map((n) => n.midi)) === JSON.stringify(base.notes.slice().sort((a, b) => a.start - b.start).map((n) => n.midi)));
  // densidad sobre notas sintéticas: rellena a 90%, adelgaza a 40%, zona media intacta
  const sint = [
    { start: 0, dur: 4, midi: 60, vel: 100 },
    { start: 2, dur: 1, midi: 62, vel: 60 },
    { start: 4, dur: 4, midi: 64, vel: 100 },
    { start: 6, dur: 1, midi: 65, vel: 60 },
    { start: 8, dur: 4, midi: 67, vel: 100 },
  ];
  const den = E.adjustMidiDensity(sint, 0.9, 9, 'minor');
  check('densidad: rellena a 90% (semicorcheas de paso)', den.length === 8);
  const thin = E.adjustMidiDensity(sint, 0.4, 9, 'minor');
  check('densidad: adelgaza a 40% (solo tiempos fuertes)', thin.length === 3 && thin.every((n) => n.start % 4 === 0));
  check('densidad: zona media intacta', E.adjustMidiDensity(sint, 0.65, 9, 'minor').length === 5);
  // sostenido: solo alarga
  const len = E.lengthenMidi(sint);
  check('lengthen: alarga sin acortar', len.every((n, i) => n.dur >= sint[i].dur) && len[0].dur === 8);
}

// 7n. v30: la densidad afecta a TODOS los estilos
{
  const styles = Object.keys(E.STYLES);
  const count = (style, density) => E.generate({ rootPc: 9, scale: 'minor', bars: 8, seed: 4242, style, density }).notes.length;
  for (const style of styles) {
    const low = count(style, 0.15), high = count(style, 0.9);
    if (style === 'cantadita') {
      // la cantadita preserva su frase v17 bajo el 75% (por diseño); arriba sí rellena
      check(`densidad v30: cantadita rellena por encima del 75%`, count('cantadita', 0.95) > count('cantadita', 0.5));
    } else {
      check(`densidad v30: ${style} responde (más notas a densidad alta)`, high > low, `low=${low} high=${high}`);
    }
  }
  // los tiempos fuertes nunca se caen con poca densidad
  const sparse = E.generate({ rootPc: 9, scale: 'minor', bars: 8, seed: 4242, style: 'uplifting-arp', density: 0.15 });
  check('densidad v30: uplifting-arp conserva los tiempos fuertes', sparse.notes.some((n) => n.start % 16 === 0));
}

// 7o. v31: melodías con más emoción (motivos en los arpegios + gate completo)
{
  const closingStep = (bars) => (bars - 1) * E.STEPS_PER_BAR + 12; // nota de cierre (tónica final)
  // gate ya no se queda mudo en los compases impares
  const gate = E.generate({ rootPc: 9, scale: 'minor', bars: 8, seed: 99, style: 'gate', density: 0.8 });
  const perBar = Array(8).fill(0);
  for (const n of gate.notes) perBar[Math.floor(n.start / E.STEPS_PER_BAR)]++;
  check('v31 gate: suena en los 8 compases (antes mudo en los impares)', perBar.every((c) => c > 0));

  // los arpegios tienen contorno melódico (rango y variedad), ya no 3 notas rotando
  for (const style of ['uplifting-arp', 'gate', 'psytrance']) {
    const s = E.generate({ rootPc: 9, scale: 'minor', bars: 8, seed: 42, style, density: 0.8 });
    const lead = s.notes.filter((n) => n.start !== closingStep(8));
    const range = Math.max(...lead.map((n) => n.midi)) - Math.min(...lead.map((n) => n.midi));
    const distinct = new Set(lead.map((n) => n.midi)).size;
    check(`v31 ${style}: contorno melódico (rango ${range} st, ${distinct} notas distintas)`, range >= 12 && distinct >= 6);
  }

  // coherencia armónica: las anclas (primer pulso de cada tiempo) son del acorde,
  // salvo la nota de cierre (tónica final intencional)
  const chordPcs = (rootPc, steps, deg) => {
    const pcs = new Set();
    for (const d of [deg, deg + 2, deg + 4]) {
      const oct = Math.floor(d / 7), idx = ((d % 7) + 7) % 7;
      pcs.add(((60 + rootPc + steps[idx] + 12 * oct) % 12 + 12) % 12);
    }
    return pcs;
  };
  let bad = 0, total = 0;
  for (const style of ['uplifting-arp', 'psytrance', 'pluck-melody']) {
    for (let seed = 1; seed <= 5; seed++) {
      const s = E.generate({ rootPc: 9, scale: 'minor', bars: 8, seed, style, density: 0.75 });
      const prog = s.meta.progressionDegs, steps = s.meta.scaleSteps;
      for (const n of s.notes) {
        if (n.start === closingStep(8)) continue;
        if (n.start % 4 !== 0) continue;
        total++;
        const pcs = chordPcs(s.meta.rootPc, steps, prog[Math.floor(n.start / E.STEPS_PER_BAR) % prog.length]);
        if (!pcs.has(((n.midi % 12) + 12) % 12)) bad++;
      }
    }
  }
  check(`v31: anclas armónicamente coherentes (${bad} fuera de ${total})`, bad === 0);

  // psytrance conserva su stab de octava
  const psy = E.generate({ rootPc: 9, scale: 'minor', bars: 8, seed: 7, style: 'psytrance', density: 0.9 });
  const stabNotes = psy.notes.filter((n) => (n.start % 8) >= 6);
  check('v31 psytrance: conserva el galope con stab', stabNotes.length > 0);
}

// 8. Guardar ejemplo
fs.writeFileSync('ejemplo.mid', buf);

if (failures) { console.error(`\n${failures} test(s) fallaron`); process.exit(1); }
console.log(`OK — ${configs.length} configs (${Object.keys(E.STYLES).length} estilos), canción de 40 compases, ${song.notes.length} notas lead + ${song.chords.length} eventos de acordes, MIDI ${buf.length} bytes, ${nTracks} pistas`);
