/* Trance Melody Engine — generación de melodías y exportación MIDI
 * Sin dependencias. Funciona en navegador y en Node (para tests). */
(function (root) {
  'use strict';

  const PPQ = 480;
  const STEPS_PER_BAR = 16; // semicorcheas
  const TICKS_PER_STEP = PPQ / 4;

  const SCALES = {
    minor: { name: 'Menor natural', steps: [0, 2, 3, 5, 7, 8, 10] },
    harmonicMinor: { name: 'Menor armónica', steps: [0, 2, 3, 5, 7, 8, 11] },
    phrygian: { name: 'Frigio', steps: [0, 1, 3, 5, 7, 8, 10] },
    dorian: { name: 'Dórico', steps: [0, 2, 3, 5, 7, 9, 10] },
    major: { name: 'Mayor', steps: [0, 2, 4, 5, 7, 9, 11] },
  };

  const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

  // Progresiones típicas del trance, en grados del modo (0-index)
  const PROGRESSIONS = [
    [0, 5, 2, 6], // i - VI - III - VII  (Am F C G)
    [0, 6, 5, 6], // i - VII - VI - VII
    [0, 3, 5, 4], // i - iv - VI - v
    [5, 3, 0, 4], // VI - iv - i - v
    [0, 5, 3, 4], // i - VI - iv - v
  ];

  const STYLES = {
    'uplifting-arp': 'Uplifting arpegio (16ths continuos)',
    'pluck-melody': 'Pluck melódico (frases)',
    'big-room': 'Big room (espacioso + rolls)',
  };

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function pick(rnd, arr) { return arr[Math.floor(rnd() * arr.length)]; }

  // MIDI de un grado del modo (puede pasar de 7)
  function midiOfDegree(rootPc, scaleSteps, degree) {
    const oct = Math.floor(degree / 7);
    const idx = ((degree % 7) + 7) % 7;
    return 60 + rootPc + scaleSteps[idx] + 12 * oct;
  }

  function fitRange(midi, low, high) {
    while (midi < low) midi += 12;
    while (midi > high) midi -= 12;
    return midi;
  }

  function chordDegrees(progDegree) {
    return [progDegree, progDegree + 2, progDegree + 4];
  }

  // ---- Construcción del motivo rítmico/melódico (1 compás, 16 pasos) ----
  function buildMotif(style, density, rnd) {
    const slots = new Array(STEPS_PER_BAR).fill(null);
    const on = (i, entry) => { slots[i] = entry; };

    if (style === 'uplifting-arp') {
      for (let i = 0; i < STEPS_PER_BAR; i++) {
        const octJump = i % 8 === 0 && rnd() < 0.5 ? 1 : 0;
        on(i, { tone: i % 3, oct: octJump, vel: i % 4 === 0 ? 1.0 : 0.72 });
      }
    } else if (style === 'pluck-melody') {
      const strong = [0, 2, 4, 6, 8, 10, 12, 14];
      const syncop = [3, 7, 11, 15];
      let last = 0;
      for (const i of strong) {
        if (rnd() > density) continue;
        const step = rnd() < 0.15 ? i + 1 : i; // anticipación ocasional
        if (step > 15) continue;
        const tone = (last + (rnd() < 0.5 ? 1 : 2) + 3) % 3;
        last = tone;
        on(step, { tone, oct: rnd() < 0.12 ? 1 : 0, vel: i % 4 === 0 ? 1.0 : 0.8 });
      }
      for (const i of syncop) {
        if (rnd() < 0.25 * density) on(i, { tone: Math.floor(rnd() * 3), oct: 0, vel: 0.6 });
      }
    } else { // big-room
      on(0, { tone: 0, oct: 0, vel: 1.0 });
      on(6, { tone: pick(rnd, [1, 2]), oct: 0, vel: 0.8 });
      on(10, { tone: pick(rnd, [0, 2]), oct: 0, vel: 0.8 });
      if (rnd() < 0.5 * density) on(14, { tone: 0, oct: 1, vel: 0.7 });
      if (rnd() < 0.5 * density) on(15, { tone: 1, oct: 1, vel: 0.75 });
      if (rnd() < density) on(8, { tone: 2, oct: 0, vel: 0.85 });
    }
    return slots;
  }

  // ---- Generador principal ----
  // opts: { rootPc, scale, bpm, bars, style, density, octave, seed, includeChords }
  function generate(opts) {
    const o = Object.assign({
      rootPc: 9, scale: 'minor', bpm: 138, bars: 8,
      style: 'uplifting-arp', density: 0.7, octave: 0,
      seed: 1, includeChords: true,
    }, opts);

    const rnd = mulberry32(o.seed);
    const scale = SCALES[o.scale] || SCALES.minor;
    const steps = scale.steps;
    const prog = pick(rnd, PROGRESSIONS);
    const bars = Math.max(1, Math.min(32, o.bars | 0));
    const low = 12 * (5 + o.octave);
    const high = 12 * (6 + o.octave) + 11;

    const motif = buildMotif(o.style, o.density, rnd);

    const notes = [];
    const chords = [];

    for (let bar = 0; bar < bars; bar++) {
      const progDeg = prog[bar % prog.length];
      const cDegrees = chordDegrees(progDeg);
      const chordRootMidi = midiOfDegree(o.rootPc, steps, cDegrees[0]);

      if (o.includeChords) {
        const barStart = bar * STEPS_PER_BAR;
        for (const deg of cDegrees) {
          chords.push({
            start: barStart,
            dur: STEPS_PER_BAR,
            midi: fitRange(midiOfDegree(o.rootPc, steps, deg) - 12, 36, 59),
            vel: 70,
          });
        }
        chords.push({
          start: barStart,
          dur: STEPS_PER_BAR,
          midi: fitRange(chordRootMidi - 24, 24, 47),
          vel: 80,
        });
      }

      for (let step = 0; step < STEPS_PER_BAR; step++) {
        const m = motif[step];
        if (!m) continue;

        // variación por compás: pequeña probabilidad de mover el tono
        let tone = m.tone;
        if (rnd() < 0.12) tone = (tone + 1 + Math.floor(rnd() * 2)) % 3;

        let deg = cDegrees[tone] + m.oct * 7;
        // nota de paso ocasional en compases pares
        if (o.style !== 'uplifting-arp' && bar % 2 === 1 && rnd() < 0.15) deg += 1;

        let midi = midiOfDegree(o.rootPc, steps, deg);
        midi = fitRange(midi, low, high);

        notes.push({
          start: bar * STEPS_PER_BAR + step,
          dur: o.style === 'uplifting-arp' ? 1 : (m.oct === 1 && step >= 14 ? 2 : 2),
          midi,
          vel: Math.min(127, Math.round(96 * m.vel + 12)),
        });
      }
    }

    // cierre: nota larga de la tónica al final
    const lastBarStart = (bars - 1) * STEPS_PER_BAR;
    notes.push({
      start: lastBarStart + 12,
      dur: 4,
      midi: fitRange(midiOfDegree(o.rootPc, steps, 0) + 12 * o.octave, low, high),
      vel: 100,
    });

    const totalSteps = bars * STEPS_PER_BAR;
    return {
      notes,
      chords: o.includeChords ? chords : [],
      meta: {
        bpm: o.bpm,
        key: NOTE_NAMES[o.rootPc] + ' ' + scale.name,
        progression: prog.map((d) => roman(d, o.scale)),
        bars,
        style: o.style,
        totalSteps,
        ppq: PPQ,
        ticksPerStep: TICKS_PER_STEP,
      },
    };
  }

  function roman(deg, scaleKey) {
    const steps = (SCALES[scaleKey] || SCALES.minor).steps;
    const third = (midiOfDegree(0, steps, deg + 2) - midiOfDegree(0, steps, deg)) % 12;
    const fifth = (midiOfDegree(0, steps, deg + 4) - midiOfDegree(0, steps, deg)) % 12;
    const map = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];
    let r = map[((deg % 7) + 7) % 7];
    if (third === 3 && fifth === 6) return r.toLowerCase() + '°';
    if (third === 3) return r.toLowerCase();
    return r;
  }

  // ---- Escritura MIDI (formato 1: pista de tempo + pistas de notas) ----
  function vlq(n) {
    const bytes = [n & 0x7f];
    n = Math.floor(n / 128);
    while (n > 0) { bytes.unshift((n & 0x7f) | 0x80); n = Math.floor(n / 128); }
    return bytes;
  }
  function str4(s) { return s.split('').map((c) => c.charCodeAt(0)); }
  function u32(n) { return [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255]; }
  function u16(n) { return [(n >> 8) & 255, n & 255]; }

  function trackChunk(events) {
    const bytes = [];
    for (const ev of events) bytes.push(...vlq(ev.delta), ...ev.data);
    bytes.push(...vlq(0), 0xff, 0x2f, 0x00);
    return [...str4('MTrk'), ...u32(bytes.length), ...bytes];
  }

  function notesToEvents(notes, ticksPerStep) {
    const evs = [];
    for (const n of notes) {
      const start = Math.round(n.start * ticksPerStep);
      const end = Math.round((n.start + n.dur) * ticksPerStep) - 1;
      const vel = Math.max(1, Math.min(127, n.vel | 0));
      evs.push({ tick: start, order: 1, data: [0x90, n.midi & 127, vel] });
      evs.push({ tick: end, order: 0, data: [0x80, n.midi & 127, 0x40] });
    }
    evs.sort((a, b) => a.tick - b.tick || a.order - b.order);
    let last = 0;
    return evs.map((ev) => {
      const out = { delta: ev.tick - last, data: ev.data };
      last = ev.tick;
      return out;
    });
  }

  function buildMidiFile(song) {
    const tps = song.meta.ticksPerStep || TICKS_PER_STEP;
    const usPerQuarter = Math.round(60000000 / song.meta.bpm);
    const tempoTrack = trackChunk([
      { delta: 0, data: [0xff, 0x03, ...vlqStr('Trance Generator')] },
      { delta: 0, data: [0xff, 0x51, 0x03, (usPerQuarter >> 16) & 255, (usPerQuarter >> 8) & 255, usPerQuarter & 255] },
      { delta: 0, data: [0xff, 0x58, 0x04, 4, 2, 24, 8] },
    ]);

    function vlqStr(s) { const b = s.split('').map((c) => c.charCodeAt(0)); return [b.length, ...b]; }

    const tracks = [tempoTrack];
    const lead = notesToEvents(song.notes, tps);
    tracks.push(trackChunk([{ delta: 0, data: [0xff, 0x03, ...vlqStr('Lead')] }, ...lead]));
    if (song.chords.length) {
      const pad = notesToEvents(song.chords, tps);
      tracks.push(trackChunk([{ delta: 0, data: [0xff, 0x03, ...vlqStr('Chords')] }, ...pad]));
    }

    const header = [...str4('MThd'), ...u32(6), ...u16(1), ...u16(tracks.length), ...u16(PPQ)];
    return new Uint8Array([...header, ...tracks.flat()]);
  }

  const api = { generate, buildMidiFile, SCALES, STYLES, NOTE_NAMES, PPQ };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.TranceEngine = api;
})(typeof self !== 'undefined' ? self : this);
