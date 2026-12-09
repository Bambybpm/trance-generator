const E = require('./engine.js');
const fs = require('fs');

let failures = 0;
function check(name, cond) {
  if (!cond) { failures++; console.error('FAIL:', name); }
}

// 1. Generación con distintas configuraciones
const configs = [
  { rootPc: 9, scale: 'minor', style: 'uplifting-arp', bars: 8, seed: 1234 },
  { rootPc: 4, scale: 'harmonicMinor', style: 'pluck-melody', bars: 16, seed: 42, octave: 1 },
  { rootPc: 0, scale: 'phrygian', style: 'big-room', bars: 4, seed: 777, density: 0.4 },
  { rootPc: 2, scale: 'major', style: 'pluck-melody', bars: 8, seed: 999, includeChords: false },
];
for (const c of configs) {
  const song = E.generate(c);
  check(`notas generadas (${c.style})`, song.notes.length > 0);
  check('rango MIDI válido', song.notes.every(n => n.midi >= 21 && n.midi <= 108));
  check('velocidad válida', song.notes.every(n => n.vel >= 1 && n.vel <= 127));
  check('duración positiva', song.notes.every(n => n.dur > 0));
  check('dentro del compás', song.notes.every(n => n.start < song.meta.totalSteps));
  if (c.includeChords !== false) check('acordes generados', song.chords.length > 0);
}

// 2. Determinismo con la misma semilla
const a = E.generate({ seed: 555 });
const b = E.generate({ seed: 555 });
check('determinista', JSON.stringify(a) === JSON.stringify(b));

// 3. Estructura del archivo MIDI
const song = E.generate({ seed: 1234 });
const bytes = E.buildMidiFile(song);
const buf = Buffer.from(bytes);
check('cabecera MThd', buf.slice(0, 4).toString() === 'MThd');
check('longitud cabecera 6', buf.readUInt32BE(4) === 6);
check('formato 1', buf.readUInt16BE(8) === 1);
check('PPQ 480', buf.readUInt16BE(12) === 480);

// 4. Parseo completo de chunks y eventos
let pos = 14, tracks = 0, noteOns = 0, noteOffs = 0, tempoFound = false;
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
    let delta = 0, b;
    do { b = buf[p++]; delta = (delta << 7) | (b & 0x7f); } while (b & 0x80);
    tick += delta;
    let status = buf[p];
    if (status < 0x80) { status = running; } else { p++; running = status; }
    if (status === 0xff) {
      const type = buf[p]; p++;
      let mlen = 0; do { b = buf[p++]; mlen = (mlen << 7) | (b & 0x7f); } while (b & 0x80);
      if (type === 0x51) {
        tempoFound = true;
        const us = (buf[p] << 16) | (buf[p + 1] << 8) | buf[p + 2];
        check('tempo correcto', Math.round(60000000 / us) === song.meta.bpm);
      }
      p += mlen;
    } else if (status === 0x90) {
      noteOns++; p += 2;
    } else if (status === 0x80) {
      noteOffs++; p += 2;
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

// 5. Guardar ejemplo
fs.writeFileSync('ejemplo.mid', buf);

if (failures) { console.error(`\n${failures} test(s) fallaron`); process.exit(1); }
console.log(`OK — ${configs.length} configs, ${song.notes.length} notas lead + ${song.chords.length} eventos de acordes, MIDI ${buf.length} bytes, ${nTracks} pistas`);
