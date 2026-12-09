/* ============================================================
   TRANCE MELODY GENERATOR — Scripter (Logic Pro)
   ============================================================
   Cómo instalarlo en Logic Pro:
   1. Crea una pista de instrumento (p. ej. con Serum, Vital, Alchemy...)
   2. En la sección de la pista, pulsa "MIDI FX" → Scripter
   3. Abre el editor de Scripter (ventana de código), borra el contenido
      y pega este archivo completo
   4. Pulsa "Run Script" (o Cmd+R)
   5. Ajusta los parámetros en la parte inferior y dale a Play:
      el plugin generará la melodía en tiempo real sobre el transport

   Notas:
   - La melodía se regenera con "Acción → Nueva melodía" o al cambiar
     cualquier parámetro. La semilla es aleatoria en cada generación.
   - Usa un ciclo (loop) de 4, 8 o 16 compases para que la melodía
     se repita alineada con el compás.
   - Los acordes salen por el mismo canal: si quieres separar lead y
     acordes en instrumentos distintos, exporta MIDI desde la web.
   ============================================================ */

var NeedsTimingInfo = true;

var NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
var SCALE_STEPS = [
  [0, 2, 3, 5, 7, 8, 10],   // menor natural
  [0, 2, 3, 5, 7, 8, 11],   // menor armónica
  [0, 1, 3, 5, 7, 8, 10],   // frigio
  [0, 2, 3, 5, 7, 9, 10],   // dórico
  [0, 2, 4, 5, 7, 9, 11]    // mayor
];
var SCALE_NAMES = ['Menor natural', 'Menor armónica', 'Frigio', 'Dórico', 'Mayor'];
var STYLE_IDS = ['uplifting-arp', 'pluck-melody', 'sustained-lead', 'gate', 'big-room'];
var STYLE_NAMES = ['Uplifting arpegio', 'Pluck melódico', 'Lead sostenido', 'Trance gate', 'Big room'];
var PROG_DEGS = [
  null,
  [0, 5, 2, 6],
  [5, 6, 0, 0],
  [5, 3, 0, 4],
  [0, 3, 5, 6],
  [0, 0, 5, 4]
];
var PROG_NAMES = ['Auto', 'Clásica (i-VI-III-VII)', 'Épica (VI-VII-i-i)', 'Emocional (VI-iv-i-v)', 'Ascendente (i-iv-VI-VII)', 'Tensa (i-i-VI-v)'];

var PluginParameters = [
  { name: 'Tonalidad', type: 'menu', valueStrings: NOTE_NAMES, defaultValue: 9 },
  { name: 'Escala', type: 'menu', valueStrings: SCALE_NAMES, defaultValue: 0 },
  { name: 'Estilo', type: 'menu', valueStrings: STYLE_NAMES, defaultValue: 1 },
  { name: 'Compases', type: 'menu', valueStrings: ['4', '8', '16'], defaultValue: 1 },
  { name: 'Densidad', type: 'lin', minValue: 20, maxValue: 100, numberOfSteps: 80, defaultValue: 70 },
  { name: 'Octava', type: 'menu', valueStrings: ['-1', '0', '+1'], defaultValue: 1 },
  { name: 'Acordes (mismo canal)', type: 'menu', valueStrings: ['No', 'Sí'], defaultValue: 1 },
  { name: 'Progresión', type: 'menu', valueStrings: PROG_NAMES, defaultValue: 0 },
  { name: 'Acción', type: 'menu', valueStrings: ['—', '⚡ Nueva melodía'], defaultValue: 0 }
];

var params = {
  rootPc: 9, scale: 0, style: 1, barsIdx: 1,
  density: 0.7, octave: 0, chords: 1, progId: 0, seed: 1234
};

var seqEvents = []; // {beat, pitch, vel, dur (en beats), type: 'on'|'off'}

// ---------- utilidades ----------
function mulberry32(seed) {
  var a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    var t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function pick(rnd, arr) { return arr[Math.floor(rnd() * arr.length)]; }
function clamp(n, lo, hi) { return Math.max(lo, Math.min(hi, n)); }

function midiOfDegree(rootPc, steps, degree) {
  var oct = Math.floor(degree / 7);
  var idx = ((degree % 7) + 7) % 7;
  return 60 + rootPc + steps[idx] + 12 * oct;
}
function fitRange(midi, low, high) {
  while (midi < low) midi += 12;
  while (midi > high) midi -= 12;
  return midi;
}
function chordDegrees(d) { return [d, d + 2, d + 4]; }
function nearestChordDegree(deg, chDegs) {
  var best = null, bestDist = 1e9;
  for (var i = 0; i < chDegs.length; i++) {
    for (var oct = -2; oct <= 2; oct++) {
      var cand = chDegs[i] + 7 * oct;
      var d = Math.abs(deg - cand);
      if (d < bestDist) { bestDist = d; best = cand; }
    }
  }
  return best;
}

function phraseRoles(n) {
  if (n <= 1) return ['A'];
  if (n === 2) return ['A', 'Avar'];
  var roles = [];
  var form = ['A', 'Avar', 'B', 'ares'];
  for (var i = 0; i < n; i++) roles.push(form[i % 4]);
  if (roles[n - 1] !== 'ares') {
    roles[n - 1] = 'ares';
    if (roles[n - 2] === 'ares') roles[n - 2] = 'Avar';
  }
  return roles;
}

var PLUCK_POOLS = {
  dense: [
    [0, 2, 4, 6, 8, 10, 12, 14],
    [0, 2, 3, 6, 8, 10, 12, 14],
    [0, 2, 4, 6, 8, 11, 12, 14]
  ],
  mid: [
    [0, 4, 6, 8, 12, 14],
    [0, 2, 4, 8, 10, 12],
    [0, 4, 8, 10, 12, 14]
  ],
  sparse: [
    [0, 4, 8, 12],
    [0, 6, 8, 14],
    [0, 4, 10, 12]
  ]
};

function buildRhythm(style, density, rnd, role, variantIdx) {
  var onsets = [];
  var bar, b, s, set, pool, i;

  if (style === 'uplifting-arp') {
    for (s = 0; s < 32; s++) onsets.push({ step: s, len: 1, vel: s % 4 === 0 ? 1.0 : 0.72 });
  } else if (style === 'gate') {
    var pairs = (variantIdx % 2 === 0) ? [2, 3, 6, 7, 10, 11, 14, 15] : [0, 1, 4, 5, 8, 9, 12, 13, 14, 15];
    for (i = 0; i < pairs.length; i++) {
      s = pairs[i];
      onsets.push({ step: s, len: 2, vel: s % 4 === 0 ? 0.95 : 0.78 });
    }
  } else if (style === 'big-room') {
    var base = [0, 6, 10];
    if (density > 0.45) base.push(8);
    if (density > 0.7) base.push(14, 15);
    for (i = 0; i < base.length; i++) onsets.push({ step: base[i], len: 2, vel: base[i] === 0 ? 1.0 : 0.8 });
    for (bar = 0; bar < 2; bar++) onsets.push({ step: bar * 16 + 12, len: 4, vel: 0.85 });
  } else {
    var tier = density > 0.66 ? 'dense' : (density > 0.4 ? 'mid' : 'sparse');
    for (bar = 0; bar < 2; bar++) {
      pool = PLUCK_POOLS[tier];
      set = pool[(variantIdx + bar) % pool.length];
      for (i = 0; i < set.length; i++) {
        s = set[i];
        var len = 2;
        if (style === 'sustained-lead') {
          len = (s === 0) ? 8 : 4;
          if (role === 'ares' && bar === 1 && i === set.length - 1) len = 8;
        }
        onsets.push({ step: bar * 16 + s, len: len, vel: s % 4 === 0 ? 1.0 : 0.82 });
      }
    }
    if (role === 'ares') {
      var last = onsets[onsets.length - 1];
      last.len = (style === 'sustained-lead') ? 12 : 4;
      last.vel = 1.0;
    }
  }
  return onsets;
}

// ---------- generación de la secuencia ----------
function rebuild() {
  var rnd = mulberry32(params.seed);
  var steps = SCALE_STEPS[params.scale];
  var style = STYLE_IDS[params.style];
  var bars = [4, 8, 16][params.barsIdx];

  var prog = PROG_DEGS[params.progId];
  if (!prog) {
    var options = [];
    for (var i = 1; i < PROG_DEGS.length; i++) options.push(PROG_DEGS[i]);
    prog = pick(rnd, options).slice();
  }

  var nPhrases = Math.max(1, Math.round((bars * 16) / 32));
  var roles = phraseRoles(nPhrases);
  var low = 12 * (5 + params.octave);
  var high = 12 * (6 + params.octave) + 11;

  var notes = [];   // {startStep, dur, midi, vel}
  var chords = [];
  var walk = 7 + Math.floor(rnd() * 3);
  var leapPending = 0;
  var phraseCache = null;

  for (var p = 0; p < nPhrases; p++) {
    var role = roles[p];
    var baseStep = p * 32;
    var variantIdx = (role === 'B') ? p + 1 : p;
    var rhythm = buildRhythm(style, params.density, rnd, role, variantIdx);

    var usePattern = (style === 'uplifting-arp' || style === 'gate');
    var arpTones = null;
    if (usePattern) {
      arpTones = [0, 1, 2];
      for (var t = arpTones.length - 1; t > 0; t--) {
        var j = Math.floor(rnd() * (t + 1));
        var tmp = arpTones[t]; arpTones[t] = arpTones[j]; arpTones[j] = tmp;
      }
      if (role === 'B') arpTones.reverse();
    }

    var onsetsDeg = [];
    for (var oi = 0; oi < rhythm.length; oi++) {
      var on = rhythm[oi];
      var globalStep = baseStep + on.step;
      var barIdx = Math.floor(globalStep / 16);
      var chordDeg = prog[barIdx % prog.length];
      var chDegs = chordDegrees(chordDeg);
      var strong = (on.step % 4) === 0;
      var deg;

      if (usePattern) {
        var idx = arpTones[(on.step + p) % arpTones.length];
        deg = chDegs[idx] + (Math.floor(on.step / 8) === 1 ? 7 : 0);
      } else {
        if ((role === 'Avar' || role === 'ares') && phraseCache) {
          deg = phraseCache[onsetsDeg.length];
          if (role === 'Avar' && rnd() < 0.35) deg += (rnd() < 0.5 ? 1 : -1);
        } else {
          var move;
          if (leapPending) { move = leapPending; leapPending = 0; }
          else {
            var r = rnd();
            if (r < 0.1) {
              var dir = rnd() < 0.5 ? 1 : -1;
              move = dir * (3 + Math.floor(rnd() * 3));
              leapPending = -dir;
            } else {
              move = pick(rnd, [1, 1, -1, -1, 0, 2, -2]);
            }
          }
          walk += move;
          deg = walk;
        }
        if (strong) deg = nearestChordDegree(deg, chDegs);
        walk = deg;
        if (role === 'ares' && oi === rhythm.length - 1) deg = chDegs[0];
      }

      onsetsDeg.push(deg);

      var midi = fitRange(midiOfDegree(params.rootPc, steps, deg), low, high);
      var sectionProgress = (globalStep % 128) / 128;
      var vel = 84 + Math.round(18 * Math.sin(Math.PI * sectionProgress));
      if (strong) vel += 8;
      if (role === 'ares' && oi === rhythm.length - 1) vel = 106;
      vel = clamp(vel + Math.round(params.density * 6), 40, 127);

      notes.push({ startStep: globalStep, dur: on.len, midi: midi, vel: vel });
    }

    if (role === 'A') phraseCache = onsetsDeg.slice();

    if (params.chords === 1) {
      for (b = 0; b < 2; b++) {
        var bar2 = p * 2 + b;
        if (bar2 >= bars) break;
        var cd = prog[bar2 % prog.length];
        var barStart = bar2 * 16;
        var cdeg = chordDegrees(cd);
        for (var c = 0; c < cdeg.length; c++) {
          chords.push({ startStep: barStart, dur: 16, midi: fitRange(midiOfDegree(params.rootPc, steps, cdeg[c]) - 12, 36, 59), vel: 70 });
        }
        chords.push({ startStep: barStart, dur: 16, midi: fitRange(midiOfDegree(params.rootPc, steps, cd) - 24, 24, 47), vel: 80 });
      }
    }
  }

  notes.push({
    startStep: (bars - 1) * 16 + 12, dur: 4,
    midi: fitRange(midiOfDegree(params.rootPc, steps, 0) + 12 * params.octave, low, high),
    vel: 108
  });

  seqEvents = [];
  var k, n;
  for (k = 0; k < notes.length; k++) {
    n = notes[k];
    seqEvents.push({ beat: n.startStep * 0.25, pitch: n.midi, vel: n.vel, type: 'on' });
    seqEvents.push({ beat: (n.startStep + n.dur) * 0.25 - 0.01, pitch: n.midi, type: 'off' });
  }
  for (k = 0; k < chords.length; k++) {
    n = chords[k];
    seqEvents.push({ beat: n.startStep * 0.25, pitch: n.midi, vel: n.vel, type: 'on' });
    seqEvents.push({ beat: (n.startStep + n.dur) * 0.25 - 0.01, pitch: n.midi, type: 'off' });
  }
  seqEvents.sort(function (a, b) { return a.beat - b.beat; });
}

// ---------- motor de tiempo de Scripter ----------
var playStart = null;
var lastBlockStart = null;

function ProcessMIDI() {
  var info = GetTimingInfo();
  if (!info || !info.playing) { playStart = null; lastBlockStart = null; return; }

  var bs = info.blockStartBeat;
  var be = info.blockEndBeat;

  if (playStart === null || (lastBlockStart !== null && bs < lastBlockStart - 0.001)) {
    playStart = bs;
  }
  lastBlockStart = bs;

  var seqLen = [4, 8, 16][params.barsIdx] * 4;

  for (var i = 0; i < seqEvents.length; i++) {
    var e = seqEvents[i];
    var kMin = Math.floor((bs - playStart - e.beat) / seqLen);
    var kMax = Math.ceil((be - playStart - e.beat) / seqLen);
    for (var k = kMin; k <= kMax; k++) {
      var t = playStart + e.beat + k * seqLen;
      if (t >= bs && t < be) {
        var ev;
        if (e.type === 'on') {
          ev = new NoteOn;
          ev.pitch = e.pitch;
          ev.velocity = e.vel;
        } else {
          ev = new NoteOff;
          ev.pitch = e.pitch;
          ev.releaseVelocity = 64;
        }
        ev.sendAfterBeats(t - bs);
      }
    }
  }
}

function HandleMIDI(event) {
  event.send();
}

function ParameterChanged(id, value) {
  switch (id) {
    case 0: params.rootPc = value; break;
    case 1: params.scale = value; break;
    case 2: params.style = value; break;
    case 3: params.barsIdx = value; break;
    case 4: params.density = value / 100; break;
    case 5: params.octave = value - 1; break;
    case 6: params.chords = value; break;
    case 7: params.progId = value; break;
    case 8:
      if (value === 1) params.seed = Math.floor(Math.random() * 99999) + 1;
      try { SetParameter(8, 0); } catch (e) {}
      break;
  }
  rebuild();
}

rebuild();
