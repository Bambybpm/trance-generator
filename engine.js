/* Trance Melody Engine v2 — generación musical estructurada y exportación MIDI
 * Sin dependencias. Funciona en navegador y en Node (para tests).
 *
 * Las melodías se construyen con forma de frase (A–A'–B–resolución),
 * notas de acorde en tiempos fuertes, notas de paso en débiles,
 * saltos que se resuelven por grado conjunto y arco de tensión. */
(function (root) {
  'use strict';

  const PPQ = 480;
  const STEPS_PER_BAR = 16; // semicorcheas
  const TICKS_PER_STEP = PPQ / 4;
  const STEPS_PER_PHRASE = 32; // frase de 2 compases

  const SCALES = {
    minor: { name: 'Menor natural', steps: [0, 2, 3, 5, 7, 8, 10] },
    harmonicMinor: { name: 'Menor armónica', steps: [0, 2, 3, 5, 7, 8, 11] },
    phrygian: { name: 'Frigio', steps: [0, 1, 3, 5, 7, 8, 10] },
    dorian: { name: 'Dórico', steps: [0, 2, 3, 5, 7, 9, 10] },
    major: { name: 'Mayor', steps: [0, 2, 4, 5, 7, 9, 11] },
    hijaz: { name: 'Hijaz (árabe)', steps: [0, 1, 4, 5, 7, 8, 10] },
    hijazkar: { name: 'Hijazkar (árabe)', steps: [0, 1, 4, 5, 7, 8, 11] },
    nawaAthar: { name: 'Nawa Athar (árabe)', steps: [0, 2, 3, 6, 7, 8, 11] },
    bhairavi: { name: 'Bhairavi (india)', steps: [0, 1, 3, 5, 7, 8, 10] },
    todi: { name: 'Todi (india)', steps: [0, 1, 3, 6, 7, 8, 11] },
    marva: { name: 'Marva (india)', steps: [0, 1, 4, 6, 7, 9, 11] },
    hungarianMinor: { name: 'Húngara menor (oscura)', steps: [0, 2, 3, 6, 7, 8, 11] },
    byzantine: { name: 'Bizancio (doble armónica)', steps: [0, 1, 4, 5, 7, 8, 11] },
    persian: { name: 'Persa (oscura)', steps: [0, 1, 4, 5, 6, 8, 11] },
    saba: { name: 'Saba (árabe, tenebrosa)', steps: [0, 1, 3, 4, 7, 8, 10] },
  };

  const RHYTHMS = {
    auto: 'Auto',
    eighths: 'Corcheas',
    sixteenths: 'Semicorcheas',
    syncopa: 'Síncopa',
    offbeat: 'Contratiempo',
  };

  const FIGURES = {
    up: 'Subir',
    down: 'Bajar',
    updown: 'Subir y bajar',
    arp: 'Arpegio',
    variation: 'Variación (ciclo de 4 compases)',
    impro: 'Impro (varía con la semilla)',
  };
  // figuras que son ejercicios fijos: no dependen de la semilla
  const PURE_FIGURES = ['up', 'down', 'updown', 'arp'];

  const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

  const STYLES = {
    'uplifting-arp': 'Uplifting arpegio',
    'pluck-melody': 'Pluck melódico',
    'sustained-lead': 'Lead sostenido',
    'gate': 'Trance gate',
    'big-room': 'Big room',
    'psytrance': 'Psytrance',
    'progressive': 'Progressive',
    'scale-run': 'Escala corrida (nota por nota)',
    'scale-arp': 'Arpegio de escala',
    'acid': 'Ácido (303)',
    'cantadita': 'Cantadita (mákina)',
  };

  const PROGRESSIONS = [
    { id: 'auto', name: 'Auto', degs: null },
    { id: 'clasica', name: 'Clásica (i – VI – III – VII)', degs: [0, 5, 2, 6] },
    { id: 'epica', name: 'Épica (VI – VII – i – i)', degs: [5, 6, 0, 0] },
    { id: 'emocional', name: 'Emocional (VI – iv – i – v)', degs: [5, 3, 0, 4] },
    { id: 'ascendente', name: 'Ascendente (i – iv – VI – VII)', degs: [0, 3, 5, 6] },
    { id: 'tensa', name: 'Tensa (i – i – VI – v)', degs: [0, 0, 5, 4] },
  ];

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
  function shuffle(arr, rnd) { for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); const t = arr[i]; arr[i] = arr[j]; arr[j] = t; } return arr; }
  function clamp(n, lo, hi) { return Math.max(lo, Math.min(hi, n)); }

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

  // Grado de acorde más cercano (en cualquier octava) a un grado dado
  function nearestChordDegree(deg, chDegs) {
    let best = null, bestDist = Infinity;
    for (const c of chDegs) {
      for (let oct = -2; oct <= 2; oct++) {
        const cand = c + 7 * oct;
        const d = Math.abs(deg - cand);
        if (d < bestDist) { bestDist = d; best = cand; }
      }
    }
    return best;
  }

  function roman(deg, scaleKey) {
    const steps = (SCALES[scaleKey] || SCALES.minor).steps;
    const third = (midiOfDegree(0, steps, deg + 2) - midiOfDegree(0, steps, deg)) % 12;
    const fifth = (midiOfDegree(0, steps, deg + 4) - midiOfDegree(0, steps, deg)) % 12;
    const map = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];
    const r = map[((deg % 7) + 7) % 7];
    if (third === 3 && fifth === 6) return r.toLowerCase() + '°';
    if (third === 3) return r.toLowerCase();
    return r;
  }

  // ---- Forma de la pieza: roles de frase (A, Avar, B, ares) ----
  function phraseRoles(nPhrases) {
    if (nPhrases <= 1) return ['A'];
    if (nPhrases === 2) return ['A', 'Avar'];
    const roles = [];
    for (let i = 0; i < nPhrases; i++) roles.push(['A', 'Avar', 'B', 'ares'][i % 4]);
    if (roles[nPhrases - 1] !== 'ares') {
      roles[nPhrases - 1] = 'ares';
      if (roles[nPhrases - 2] === 'ares') roles[nPhrases - 2] = 'Avar';
    }
    return roles;
  }

  // ---- Ritmos: lista de onsets {step, len, vel} dentro de una frase de 32 pasos ----
  const PLUCK_POOLS = {
    dense: [
      [0, 2, 4, 6, 8, 10, 12, 14],
      [0, 2, 3, 6, 8, 10, 12, 14],
      [0, 2, 4, 6, 8, 11, 12, 14],
    ],
    mid: [
      [0, 4, 6, 8, 12, 14],
      [0, 2, 4, 8, 10, 12],
      [0, 4, 8, 10, 12, 14],
    ],
    sparse: [
      [0, 4, 8, 12],
      [0, 6, 8, 14],
      [0, 4, 10, 12],
    ],
  };

  // patrones del selector de ritmo (los 3 estilos de rejilla lo aplican con su propia lógica;
  // el resto de estilos lo reciben como override global al final de buildRhythm;
  // desde v28 también sirven para recolocar un MIDI importado)
  const RHYTHM_SETS = {
    eighths: [[0, 2, 4, 6, 8, 10, 12, 14], [0, 2, 4, 6, 8, 10, 12, 14]],
    sixteenths: [Array.from({ length: 16 }, (_, i) => i), Array.from({ length: 16 }, (_, i) => i)],
    syncopa: [[0, 3, 6, 8, 11, 14], [0, 3, 6, 8, 11, 14]],
    offbeat: [[2, 6, 10, 14], [2, 6, 10, 14]],
  };

  function buildRhythm(style, density, rnd, role, variantIdx, rhythmOpt, sustain) {
    const onsets = [];
    // estilos que ya gestionan el selector de ritmo dentro de su rama
    const SELF_HANDLED = { 'pluck-melody': 1, 'sustained-lead': 1, 'progressive': 1 };

    if (style === 'cantadita') {
      // cantadita de mákina: grupos de "sílabas" con respiros (frase vocal cantada)
      // fix v25: la frase base es la de v17 (la que enganchaba) hasta el 75% de densidad;
      // el relleno (semicorcheas de paso + respiros más cortos) solo entra por encima
      let s = 0;
      const fillP = Math.max(0, (density - 0.75) * 2.2);  // 0% hasta el 75%, ~44% al 95%
      const shortRest = Math.max(0, Math.round((density - 0.75) * 8));
      while (s < STEPS_PER_PHRASE) {
        const syl = 1 + Math.floor(rnd() * 3); // 1-3 notas por grupo
        for (let i = 0; i < syl && s < STEPS_PER_PHRASE; i++) {
          const last = i === syl - 1;
          const strong = s % 8 === 0;
          onsets.push({
            step: s,
            // fix v26: la nota no se sale de la frase (antes invadía la siguiente)
            len: Math.min(last ? 3 + Math.floor(rnd() * 4) : 2, STEPS_PER_PHRASE - s),
            vel: strong ? 1.0 : (rnd() > 0.35 ? 0.8 : 0.65),
          });
          if (!last && fillP > 0 && rnd() < fillP) {
            // nota de paso en semicorchea (relleno solo con densidad alta)
            onsets.push({ step: s + 1, len: 1, vel: 0.55 + rnd() * 0.15 });
            s += 1;
          }
          // v30: groove de v17 de vuelta (grupo de 2, a veces 3 pasos) — era el encanto;
          // el anclaje v26 (snap a tiempo fuerte tras el respiro) evita el descompase
          s += 2 + (rnd() > 0.7 ? 1 : 0);
        }
        // respiro: solo se acorta con densidad alta
        s += Math.max(1, 3 + Math.floor(rnd() * 4) - shortRest);
        // fix v26: el siguiente grupo de sílabas empieza en un tiempo fuerte del compás
        // (antes podía caer en mitad de un tiempo y la frase sonaba descompasada)
        s = Math.ceil(s / 4) * 4;
      }
    } else if (style === 'acid') {
      // ácido: semicorcheas constantes; la semilla coloca los acentos (estilo 303)
      const accents = [];
      for (let s = 0; s < 16; s++) accents.push(s % 8 === 0 || rnd() < 0.22);
      // v47: en Auto las semicorcheas débiles que callan se deciden por POSICIÓN (una vez
      // por frase), no al azar en cada nota — así el groove se repite en vez de sonar random
      const weakAcid = [];
      for (let s = 0; s < 16; s++) if (s % 4 !== 0 && !accents[s]) weakAcid.push(s);
      shuffle(weakAcid, rnd);
      // v49: acid tambien denso en Auto, con wobble por semilla
      const dropAcid = new Set(weakAcid.slice(0, Math.round(weakAcid.length * Math.max(0, 1 - density - 0.3 - rnd() * 0.15))));
      for (let s = 0; s < STEPS_PER_PHRASE; s++) {
        const acc = accents[s % 16];
        if (s % 4 !== 0 && !acc && dropAcid.has(s % 16)) continue;
        onsets.push({ step: s, len: 2, vel: acc ? 1.0 : (s % 4 === 0 ? 0.85 : 0.7) });
      }
    } else if (style === 'uplifting-arp') {
      // v47: densidad activa por POSICIONES fijas (el mismo hueco en los 2 compases),
      // antes cada semicorchea débil caía al azar y el groove no se reconocía
      const weakU = [1, 2, 3, 5, 6, 7, 9, 10, 11, 13, 14, 15];
      shuffle(weakU, rnd);
      // v49: Auto llena casi todo (keep +0.45) y la semilla mueve la densidad
      // (+/- wobble) para que cada semilla tenga un groove distinto, no el mismo recortado
      const keepU = Math.min(1, density + 0.45 + rnd() * 0.15);
      const dropU = new Set(weakU.slice(0, Math.round(weakU.length * (1 - keepU))));
      for (let s = 0; s < STEPS_PER_PHRASE; s++) {
        if (s % 4 !== 0 && dropU.has(s % 16)) continue;
        onsets.push({ step: s, len: 1, vel: s % 4 === 0 ? 1.0 : 0.72 });
      }
    } else if (style === 'psytrance') {
      // v47: dropout por posiciones fijas (como uplifting-arp) para que el patrón se repita
      const weakP = [1, 2, 3, 5, 6, 7, 9, 10, 11, 13, 14, 15];
      shuffle(weakP, rnd);
      // v49: como uplifting-arp, denso y con wobble por semilla
      const keepP = Math.min(1, density + 0.45 + rnd() * 0.15);
      const dropP = new Set(weakP.slice(0, Math.round(weakP.length * (1 - keepP))));
      for (let s = 0; s < STEPS_PER_PHRASE; s++) {
        if (s % 4 !== 0 && dropP.has(s % 16)) continue;
        onsets.push({ step: s, len: 1, vel: s % 2 === 1 ? 0.95 : 0.7 });
      }
    } else if (style === 'scale-run' || style === 'scale-arp') {
      // v47: semicorcheas sueltas por posiciones fijas (antes: azar por nota)
      const weakS = [1, 3, 5, 7, 9, 11, 13, 15];
      shuffle(weakS, rnd);
      const keepS = Math.min(1, density + 0.6 + rnd() * 0.15); // v49: denso + wobble
      const dropS = new Set(weakS.slice(0, Math.round(weakS.length * (1 - keepS))));
      for (let s = 0; s < STEPS_PER_PHRASE; s++) {
        if (s % 4 !== 0 && s % 2 === 1 && dropS.has(s % 16)) continue;
        onsets.push({ step: s, len: 1, vel: s % 8 === 0 ? 1.0 : (s % 4 === 0 ? 0.85 : 0.7) });
      }
    } else if (style === 'gate') {
      // v31: el patrón de gate cubre los 2 compases de la frase (antes solo sonaba
      // el primero y la melodía se quedaba muda en los compases impares)
      const base = variantIdx % 2 === 0
        ? [2, 3, 6, 7, 10, 11, 14, 15]
        : [0, 1, 4, 5, 8, 9, 12, 13, 14, 15];
      // v47: los pares débiles que callan se eligen por posición (misma caída en ambos compases)
      const weakG = [];
      for (let bar = 0; bar < 2; bar++) for (const s of base) if (s % 4 !== 0) weakG.push(bar * 16 + s);
      shuffle(weakG, rnd);
      const keepG = Math.min(1, density + 0.5 + rnd() * 0.15); // v49: denso + wobble
      const dropG = new Set(weakG.slice(0, Math.round(weakG.length * (1 - keepG))));
      for (let bar = 0; bar < 2; bar++) {
        for (const s of base) {
          const step = bar * 16 + s;
          if (s % 4 !== 0 && dropG.has(step)) continue;
          onsets.push({ step, len: 2, vel: s % 4 === 0 ? 0.95 : 0.78 });
        }
      }
    } else if (style === 'big-room') {
      const base = [0, 6, 10];
      if (density > 0.45) base.push(8);
      if (density > 0.7) base.push(14, 15);
      for (const s of base) {
        onsets.push({ step: s, len: s >= 14 ? 2 : 2, vel: s === 0 ? 1.0 : 0.8 });
      }
      for (let bar = 0; bar < 2; bar++) {
        const off = bar * 16;
        onsets.push({ step: off + 12, len: 4, vel: 0.85 });
      }
    } else {
      // pluck-melody, sustained-lead y progressive: rejilla por compás
      let barSets;
      if (rhythmOpt && RHYTHM_SETS[rhythmOpt]) {
        barSets = RHYTHM_SETS[rhythmOpt];
      } else {
        const tier = density > 0.66 ? 'dense' : (density > 0.4 ? 'mid' : 'sparse');
        const pool = PLUCK_POOLS[tier];
        barSets = [pool[variantIdx % pool.length], pool[variantIdx % pool.length]];
      }
      for (let bar = 0; bar < 2; bar++) {
        const set = barSets[bar];
        for (const s of set) {
          let len = 2;
          if (style === 'sustained-lead') {
            len = s === 0 ? 8 : (s >= 12 ? 4 : 4);
            if (role === 'ares' && bar === 1 && s === set[set.length - 1]) len = 8;
          }
          onsets.push({ step: bar * 16 + s, len, vel: s % 4 === 0 ? 1.0 : 0.82 });
        }
      }
      if (role === 'ares') {
        const last = onsets[onsets.length - 1];
        last.len = style === 'sustained-lead' ? 12 : 4;
        last.vel = 1.0;
      }
    }
    // override global: si el usuario elige un ritmo y el estilo no lo gestiona él mismo,
    // el selector manda sobre el ritmo por defecto del estilo (con Auto todo queda como siempre)
    if (rhythmOpt && RHYTHM_SETS[rhythmOpt] && !SELF_HANDLED[style]) {
      const pat = RHYTHM_SETS[rhythmOpt];
      onsets.length = 0;
      for (let bar = 0; bar < 2; bar++) {
        for (const s of pat[bar]) {
          onsets.push({ step: bar * 16 + s, len: rhythmOpt === 'sixteenths' ? 1 : 2, vel: s % 4 === 0 ? 1.0 : 0.8 });
        }
      }
    }
    // notas largas (sostenido): estira las duraciones estilo "lead sostenido" en cualquier estilo.
    // Solo alarga, nunca acorta (fix v24: antes el límite por hueco libre recortaba cadencias
    // y en estilos densos como psytrance no hacía nada). El solape leve es intencional: el
    // Lead sostenido nativo también solapa con sus notas largas.
    if (sustain) {
      for (let i = 0; i < onsets.length; i++) {
        onsets[i].len = Math.max(onsets[i].len, onsets[i].step % 16 === 0 ? 8 : 4);
      }
    }
    return onsets;
  }
  // opts: { rootPc, scale, bpm, bars, style, density, octave, seed,
  //         includeChords, progressionId, progression (array custom de 4 grados) }
  function generate(opts) {
    const o = Object.assign({
      rootPc: 9, scale: 'minor', bpm: 138, bars: 8,
      style: 'pluck-melody', density: 0.7, octave: 1,
      seed: 1, includeChords: true, progressionId: 'auto', progression: null,
      rhythm: 'auto', mode: 'melody', figure: 'updown', sustain: false,
    }, opts);

    if (o.mode === 'scale') return generateScale(o);

    const rnd = mulberry32(o.seed);
    const scale = SCALES[o.scale] || SCALES.minor;
    const steps = scale.steps;

    let prog;
    if (Array.isArray(o.progression) && o.progression.length === 4) {
      prog = o.progression.map((d) => clamp(d | 0, 0, 6));
    } else if (o.progressionId && o.progressionId !== 'auto') {
      const found = PROGRESSIONS.find((p) => p.id === o.progressionId);
      prog = (found && found.degs) ? found.degs.slice() : null;
    }
    if (!prog) {
      prog = pick(rnd, PROGRESSIONS.filter((p) => p.degs).map((p) => p.degs)).slice();
    }

    // v48: arquetipo de frase — la semilla elige el ADN melódico de la canción
    // (motivo secuenciado, arco de octava, llamada y respuesta u ostinato hipnótico),
    // para que cada generación suene a OTRO tema y no al mismo motivo retocado
    const archetype = pick(rnd, ['secuencia', 'arco-octava', 'llamada-respuesta', 'ostinato']);

    const bars = clamp(o.bars | 0, 1, 32);
    const nPhrases = Math.max(1, Math.round((bars * STEPS_PER_BAR) / STEPS_PER_PHRASE));
    const roles = phraseRoles(nPhrases);
    const low = 12 * (4 + o.octave); // v48: ventana de 3 octavas (sitio para saltos de octava)
    const high = 12 * (6 + o.octave) + 11;

    let notes = [];
    const chords = [];

    // Estado del contorno melódico (grados de la escala)
    let walk = 7 + Math.floor(rnd() * 3);
    let phraseCache = null; // motivo de la frase A {degs, barOns, roots}, para Avar y ares
    let rhythmCache = null; // v49: ritmo de la frase A, Avar lo reutiliza EXACTO
    let runSpan = 13, runDir = 1, runStart = 0; // corrida de escala: estado por compás
    let arpRot = 0;                             // arpegio de escala: rotación por compás

    for (let p = 0; p < nPhrases; p++) {
      const role = roles[p];
      const baseStep = p * STEPS_PER_PHRASE;
      // Avar repite el ritmo exacto de A (misma figura rítmica) para que el motivo se reconozca
      const variantIdx = (role === 'B') ? p + 1 : (role === 'Avar' ? p - 1 : p);
      // v49: Avar usa el ritmo EXACTO de A (misma figura ritmica) — el motivo se
      // reconoce mejor y la frase deja de sonar dispersa
      const rhythm = (role === 'Avar' && rhythmCache)
        ? rhythmCache
        : buildRhythm(o.style, o.density, rnd, role, variantIdx, o.rhythm, o.sustain);
      if (role === 'A') rhythmCache = rhythm;

      // ---- Estilos de rejilla: motor de MOTIVOS (repetición con variación) ----
      // una frase = motivo en el compás 1 + el mismo motivo transportado al
      // acorde del compás 2; Avar muta una nota, B sube el registro, ares resuelve
      // v31: uplifting-arp, gate y psytrance también usan el motor de motivos
      // (antes solo rotaban 3 notas de acorde y sonaban a "morse")
      const gridStyle = o.style === 'pluck-melody' || o.style === 'sustained-lead' || o.style === 'progressive' || o.style === 'big-room' || o.style === 'acid' || o.style === 'cantadita' || o.style === 'uplifting-arp' || o.style === 'gate' || o.style === 'psytrance';
      let motifDegs = null;
      let gridBarOns = 0;
      let gridRoots = null;
      let gridBarSteps = null;
      if (gridStyle) {
        const barA = Math.floor(baseStep / STEPS_PER_BAR);
        const chA = chordDegrees(prog[barA % prog.length]);
        const chB = chordDegrees(prog[(barA + 1) % prog.length]);
        const barOns = rhythm.filter((on) => on.step < 16);
        gridBarOns = barOns.length;
        gridBarSteps = barOns.map((on) => on.step);
        gridRoots = [chA[0], chB[0]];
        const smooth = o.style === 'progressive';

        const buildBarMotif = (chords, startDeg, cadence) => {
          const m = [];
          let cur = 0;
          for (let i = 0; i < barOns.length; i++) {
            const strongInBar = (barOns[i].step % 4) === 0;
            if (i === 0) {
              // v46: arranque variado — la 3ª o la 5ª del acorde abren la frase muchas veces
              cur = (startDeg == null)
                ? chords[smooth ? (rnd() < 0.3 ? 1 : 0) : pick(rnd, [0, 1, 2, 1])]
                : clamp(startDeg, -1, 9);
              // v49: a veces el hook ARRANCA EN LO ALTO (muy trance/makina)
              if (!smooth && startDeg == null && rnd() < 0.15) cur += 7;
            } else {
              const r = rnd();
              let move;
              if (!smooth && r < 0.08) {
                move = (rnd() < 0.5 ? 1 : -1) * 3; // salto ocasional
              } else {
                move = pick(rnd, smooth ? [1, 1, -1, -1, 0] : [1, 1, -1, -1, 2, -2, 1]);
              }
              cur = clamp(cur + move, -2, 10); // ventana de registro: deja sitio para transportar
              if (o.style === 'acid' && rnd() < 0.12) cur = clamp(cur + 7, -2, 15); // salto de octava 303
            }
            if (strongInBar) cur = nearestChordDegree(cur, chords); // también la primera nota si cae en fuerte
            m.push(cur);
          }
          if (cadence) m[m.length - 1] = chords[0];
          return m;
        };
        // v31: motivo melódico para los estilos de arpegio (uplifting-arp, gate, psytrance).
        // Contorno con arco de tensión (sube y remata), notas de paso en los pulsos débiles
        // y anclaje armónico en el primer pulso de cada tiempo. La frase B invierte el arco.
        const ARP_STYLES = { 'uplifting-arp': 1, 'gate': 1, 'psytrance': 1 };
        // anclas = primer pulso de cada grupo de tiempo (gate no pisa el 1 del compás)
        const anchorSteps = [];
        for (const on of barOns) {
          if (!anchorSteps.some((s) => Math.floor(s / 4) === Math.floor(on.step / 4))) anchorSteps.push(on.step);
        }
        const isAnchorStep = (step) => anchorSteps.indexOf(step) >= 0;
        const buildArpMotif = (chords, startDeg, invert) => {
          const isAnchor = isAnchorStep;
          const m = [];
          // v46: arranque variado también en los estilos de arpegio
          let cur = (startDeg == null) ? chords[pick(rnd, [0, 1, 2, 1])] : clamp(startDeg, -1, 9);
          // v49: apertura en lo alto ocasional tambien en los arpegios
          if (startDeg == null && rnd() < 0.15) cur += 7;
          const dir = invert ? -1 : (rnd() < 0.5 ? 1 : -1);
          for (let i = 0; i < barOns.length; i++) {
            const stp = barOns[i].step;
            if (i === 0) {
              cur = nearestChordDegree(cur, chords);
            } else if (isAnchor(stp)) {
              // tiempo ancla: tono del acorde avanzando en la dirección del arco
              cur = nearestChordDegree(cur + dir * 2, chords);
              // arco: subiendo, a mitad de compás damos aire con una octava
              if (dir > 0 && i === Math.floor(barOns.length / 2) && rnd() < 0.55) cur += 7;
            } else {
              // pulso débil: nota de paso o vecina que conecta (a veces repite y sostiene el groove)
              const r = rnd();
              if (r < 0.5) cur += dir;
              else if (r < 0.7) cur -= dir;
              cur = clamp(cur, -2, 12);
            }
            m.push(cur);
          }
          return m;
        };
        // v46: ajusta la octava de un segmento ENTERO (nunca nota a nota) para que
        // quepa en el registro melódico sin romper el contorno del motivo
        const fitsRange = (arr) => arr.every((d) => {
          const m = midiOfDegree(o.rootPc, steps, d);
          return m >= low && m <= high;
        });
        const fitOctaves = (arr) => {
          for (const sh of [0, 7, -7, 14, -14, 21, -21]) {
            if (arr.every((d) => fitsRange([d + sh]))) return sh;
          }
          return 0;
        };
        const buildMotif = (chords, startDeg) => (
          ARP_STYLES[o.style] ? buildArpMotif(chords, startDeg, role === 'B') : buildBarMotif(chords, startDeg, false)
        );
        const stretch = (arr, n) => Array.from({ length: n }, (_, i) => arr[Math.min(i, arr.length - 1)]);

        if ((role === 'Avar' || role === 'ares') && phraseCache) {
          const pc = phraseCache;
          const t1 = chA[0] - pc.roots[0];
          const t2 = chB[0] - pc.roots[1];
          // v46: transponer cada segmento con un desplazamiento único coherente
          // (mantiene el contorno reconocible y el registro continuo)
          const consShift = (seg, from) => {
            let sh = 0;
            while (seg[0] + sh - from > 4) sh -= 7;
            while (from - (seg[0] + sh) > 4) sh += 7;
            return seg.map((d) => d + sh);
          };
          const seg1 = consShift(pc.degs.slice(0, pc.barOns).map((d) => d + t1), pc.degs[0] + t1 - t1);
          const seg2 = consShift(pc.degs.slice(pc.barOns).map((d) => d + t2), pc.degs[pc.barOns - 1] + t1);
          if (role === 'Avar') {
            motifDegs = stretch(seg1, gridBarOns).concat(stretch(seg2, rhythm.length - gridBarOns));
            // voice leading: octavas que continúan bien de una nota a la siguiente
            let prevD = motifDegs[0];
            motifDegs = motifDegs.map((d, i) => {
              if (i === 0) return d;
              let dd = d;
              while (dd - prevD > 4) dd -= 7;
              while (prevD - dd > 4) dd += 7;
              prevD = dd;
              return dd;
            });
            // variación: cambia UNA nota débil (el motivo sigue reconociéndose)
            const weak = [];
            for (let i = 0; i < motifDegs.length; i++) {
              const stp = gridBarSteps[i % gridBarOns];
              // v31: tampoco muta las anclas (primer pulso de cada tiempo) para no perder el anclaje
              if (stp % 4 !== 0 && !isAnchorStep(stp)) weak.push(i);
            }
            // v46: muta de 1 a 3 notas débiles y añade a veces un destello de octava,
            // para que la frase varíe de verdad sin dejar de reconocerse el motivo
            // v49: mutaciones suaves (1, a veces 2) — el motivo Avar sigue sonando al mismo tema
            const nMut = 1 + (rnd() < 0.3 ? 1 : 0);
            for (let k = 0; k < nMut && weak.length; k++) {
              const i = weak.splice(Math.floor(rnd() * weak.length), 1)[0];
              motifDegs[i] = clamp(motifDegs[i] + pick(rnd, [1, -1, 2, -1]), -2, 10);
            }
            if (weak.length && rnd() < 0.15) { // v49: destello de octava mas puntual
              const i = weak[Math.floor(rnd() * weak.length)];
              motifDegs[i] = clamp(motifDegs[i] + 7, -2, 15);
            }
          } else {
            // cierre: primera mitad = el motivo, segunda = resolución descendente al acorde
            motifDegs = stretch(seg1, gridBarOns);
            // v46: dos cadencias posibles para que el cierre no sea siempre igual
            const desc = (rnd() < 0.5)
              ? [nearestChordDegree(chB[0] + 4, chB), nearestChordDegree(chB[0] + 2, chB), chB[0]]
              : [nearestChordDegree(chB[0] + 2, chB), chB[0], chB[2]];
            const tail = [];
            for (let i = 0; i < rhythm.length - gridBarOns; i++) {
              // tras la cadena descendente, pulso tónica-quinta hasta el remate final
              tail.push(i < desc.length ? desc[i] : (((i - desc.length) % 2 === 0) ? chB[0] : chB[2]));
            }
            motifDegs = motifDegs.concat(tail);
          }
        } else {
          const startDeg = (role === 'B') ? Math.min(walk + 3 + Math.floor(rnd() * 2), 8) : null;
          let mA = buildMotif(chA, startDeg);
          // v49: si el compás 2 sube una octava (llamada-respuesta, arco), el compás 1
          // se coloca con sitio para AMBAS mitades — la respuesta ya no se pliega abajo
          const headroom = (archetype === 'llamada-respuesta' || archetype === 'arco-octava')
            ? mA.concat(mA.map((d) => d + 7))
            : mA;
          const shA = fitOctaves(headroom);
          if (shA) mA = mA.map((d) => d + shA);
          const t = chB[0] - chA[0];
          const nB = Math.max(1, rhythm.length - gridBarOns);
          let mB;
          if (archetype === 'ostinato') {
            // v48: ostinato — celda hipnótica de tonos del acorde repetida en los dos
            // compases (muy trance), con destello de octava al cerrar el compás 2
            const baseCell = pick(rnd, [[0, 2, 1, 2], [0, 1, 2, 1], [2, 1, 0, 1], [0, 2, 0, 1]]);
            // v49: la celda ROTA por semilla — el ostinato ya no arranca siempre
            // tonica->quinta (la rotacion conserva los tonos del acorde y la repeticion)
            const rot = Math.floor(rnd() * baseCell.length);
            const cell = baseCell.map((_, i) => baseCell[(i + rot) % baseCell.length]);
            mA = Array.from({ length: gridBarOns || mA.length }, (_, i) => chA[cell[i % cell.length]]);
            // v49: sin override para rol A — la celda rotada ya es tono del acorde
            // (solo se respeta el arranque alto del rol B)
            if (startDeg != null) mA[0] = nearestChordDegree(clamp(startDeg, -1, 9), chA);
            mB = Array.from({ length: nB }, (_, i) => chB[cell[i % cell.length]]);
            if (rnd() < 0.6) mB[mB.length - 1] = chB[0] + 7; // destello de octava al cerrar
          } else {
            // compás 2 = EL MISMO motivo transportado al acorde siguiente (secuencia),
            // con voice leading: se elige la octava que continúa mejor desde el compás 1
            let prev = mA[mA.length - 1];
            // v46: un único desplazamiento de octava para todo el compás 2 — el contorno
            // del motivo se conserva EXACTO (el plegado nota a nota volteaba intervalos)
            let shift = 0;
            let d0 = mA[0] + t;
            while (d0 + shift - prev > 4) shift -= 7;
            while (prev - (d0 + shift) > 4) shift += 7;
            mB = mA.map((d) => d + t + shift + fitOctaves(mA.map((d2) => d2 + t + shift)));
            mB[mB.length - 1] = chB[0]; // remate en el acorde
            if (archetype === 'llamada-respuesta') {
              // v48: el compás 2 RESPONDE una octava arriba (llamada y respuesta clásica)
              mB = mA.map((d) => d + 7);
              mB[mB.length - 1] = nearestChordDegree(chB[0] + 7, chB);
            } else if (archetype === 'arco-octava') {
              // v48: arco de octava — la segunda mitad del compás 2 salta arriba y remata
              const half = Math.ceil(mB.length / 2);
              mB = mB.map((d, i) => (i >= half ? d + 7 : d));
              mB[mB.length - 1] = nearestChordDegree(chB[0] + 7, chB);
            }
            if (archetype === 'llamada-respuesta' || archetype === 'arco-octava') {
              // v48: la respuesta sigue la progresión — los tiempos fuertes del
              // compás 2 se re-anclan al acorde B (los tonos del acorde se conservan)
              const bar2Ons = rhythm.slice(gridBarOns);
              for (let i = 0; i < mB.length; i++) {
                if (bar2Ons[i] && bar2Ons[i].step % 4 === 0) mB[i] = nearestChordDegree(mB[i], chB);
              }
            }
            if (rnd() < 0.35) { // una nota débil distinta para que respire
              const weak = [];
              for (let i = 0; i < mB.length - 1; i++) {
                if (barOns[i].step % 4 !== 0) weak.push(i);
              }
              if (weak.length) {
                const i = weak[Math.floor(rnd() * weak.length)];
                mB[i] = clamp(mB[i] + pick(rnd, [1, -1]), -2, 10);
              }
            }
          }
          const shB = fitOctaves(mB); // v48: el compás 2 siempre dentro del registro
          if (shB) mB = mB.map((d) => d + shB);
          motifDegs = mA.concat(mB);
        }
      }

      const onsetsDeg = [];

      for (const on of rhythm) {
        const globalStep = baseStep + on.step;
        const bar = Math.floor(globalStep / STEPS_PER_BAR);
        const chordDeg = prog[bar % prog.length];
        const chDegs = chordDegrees(chordDeg);
        const strong = (on.step % 4) === 0;

        let deg;

        if (o.style === 'scale-run') {
          // la semilla decide extensión, dirección y nota de arranque de cada corrida
          if (on.step % 16 === 0) {
            runSpan = 11 + Math.floor(rnd() * 4);
            runDir = (bar % 2 === 0) ? 1 : -1;
            if (rnd() < 0.3) runDir = -runDir;
            runStart = chDegs[Math.floor(rnd() * 3)];
          }
          const idx = Math.round(((on.step % 16) * runSpan) / 15);
          const within = runDir > 0 ? idx : runSpan - idx;
          const anchor = (on.step % 16 === 0) ? runStart : nearestChordDegree(walk, chDegs);
          deg = anchor + within - 6;
          walk = deg;
          if (strong) deg = nearestChordDegree(deg, chDegs);
        } else if (o.style === 'scale-arp') {
          const seq = [0, 1, 2, 3, 2, 1];
          // la semilla rota el patrón del arpegio en cada compás
          if (on.step % 16 === 0) arpRot = Math.floor(rnd() * seq.length);
          const i = seq[(on.step + arpRot + p) % seq.length];
          deg = (i < 3) ? chDegs[i] : chDegs[0] + 7;
          if (strong) deg = nearestChordDegree(deg, chDegs);
          walk = deg;
        } else {
          // estilos de rejilla y arpegio: el motivo ya está construido para toda la frase
          deg = motifDegs[Math.min(onsetsDeg.length, motifDegs.length - 1)];
          walk = deg;
          // v31: psytrance conserva su stab de octava al final de cada medio compás
          if (o.style === 'psytrance' && (on.step % 8) >= 6) deg += 7;
          // resolución final: última nota de la frase de cierre → acorde
          if (role === 'ares' && on === rhythm[rhythm.length - 1]) {
            deg = chDegs[0];
            walk = deg;
          }
        }

        onsetsDeg.push(deg);

        let midi = midiOfDegree(o.rootPc, steps, deg);
        midi = fitRange(midi, low, high);

        // velocidad: acento del patrón rítmico + arco de tensión de la sección
        const sectionProgress = (globalStep % 128) / 128;
        let vel = Math.round(70 + 26 * on.vel) + Math.round(10 * Math.sin(Math.PI * sectionProgress));
        if (strong) vel += 6;
        if (role === 'ares' && on === rhythm[rhythm.length - 1]) vel = 106;

        // v48: gate corto (huella de las melodías de referencia) — semicorcheas y
        // corcheas duran ~70% y la frase respira; acentos, remate y sustain intactos
        let gateDur = on.len;
        if (!o.sustain && o.style !== 'cantadita' && o.style !== 'sustained-lead' && on.len <= 2) {
          gateDur = on.len === 1 ? 0.7 : 1.4;
          if (role === 'ares' && on === rhythm[rhythm.length - 1]) gateDur = Math.max(gateDur, 2.5);
        }
        notes.push({
          start: globalStep,
          dur: gateDur,
          midi,
          vel: clamp(vel + Math.round(o.density * 6), 40, 127),
        });
      }

      if (role === 'A') {
        phraseCache = gridStyle
          ? { degs: motifDegs.slice(), barOns: gridBarOns, roots: gridRoots.slice() }
          : onsetsDeg.slice();
      }

      // acordes: tríada + bajo por compás
      if (o.includeChords) {
        for (let b = 0; b < 2; b++) {
          const bar = p * 2 + b;
          if (bar >= bars) break;
          const chordDeg = prog[bar % prog.length];
          const barStart = bar * STEPS_PER_BAR;
          for (const d of chordDegrees(chordDeg)) {
            chords.push({
              start: barStart,
              dur: STEPS_PER_BAR,
              midi: fitRange(midiOfDegree(o.rootPc, steps, d) - 12, 36, 59),
              vel: 70,
            });
          }
          chords.push({
            start: barStart,
            dur: STEPS_PER_BAR,
            midi: fitRange(midiOfDegree(o.rootPc, steps, chordDeg) - 24, 24, 47),
            vel: 80,
          });
        }
      }
    }

    // cierre: nota larga de la tónica en el último compás. Si la frase ya dejó una nota
    // en ese paso (fix v25: pasa con la cantadita de v17), la sustituye para no duplicar
    const lastBarStart = (bars - 1) * STEPS_PER_BAR;
    const cierreStart = lastBarStart + 12;
    notes = notes.filter((n) => n.start !== cierreStart);
    notes.push({
      start: cierreStart,
      dur: 4,
      // v46: remate final variado — tónica o quinta según la semilla
      midi: fitRange(midiOfDegree(o.rootPc, steps, pick(rnd, [0, 0, 4])) + 12 * o.octave, low, high),
      vel: 108,
    });

    notes.sort((a, b) => a.start - b.start || a.midi - b.midi);

    return {
      notes,
      chords: o.includeChords ? chords : [],
      meta: {
        bpm: o.bpm,
        key: NOTE_NAMES[o.rootPc] + ' ' + scale.name,
        rootPc: o.rootPc,
        scale: o.scale,
        scaleSteps: steps,
        progression: prog.map((d) => roman(d, o.scale)),
        progressionDegs: prog,
        rhythm: o.rhythm,
        form: roles.join(' – '),
        archetype,
        bars,
        style: o.style,
        leadSlide: !!o.leadSlide,
        sustain: !!o.sustain,
        totalSteps: bars * STEPS_PER_BAR,
        ppq: PPQ,
        ticksPerStep: TICKS_PER_STEP,
      },
    };
  }

  // ---- Modo escala: la escala pura, nota por nota / arpegio / variaciones ----
  function generateScale(opts) {
    const o = Object.assign({
      rootPc: 9, scale: 'minor', bpm: 138, bars: 8, octave: 1,
      seed: 1, includeChords: true, figure: 'updown', rhythm: 'auto',
    }, opts);
    const scale = SCALES[o.scale] || SCALES.minor;
    const steps = scale.steps;
    const bars = clamp(o.bars | 0, 1, 32);
    const low = 12 * (4 + o.octave); // v48: ventana de 3 octavas (sitio para saltos de octava)
    const high = 12 * (6 + o.octave) + 11;
    const degAt = (d) => fitRange(midiOfDegree(o.rootPc, steps, d), low, high);

    const notes = [];
    const chords = [];
    const figure = FIGURES[o.figure] ? o.figure : 'updown';
    const rnd = mulberry32(o.seed | 0);

    const eighth = (i, d, len) => ({ step: i * 2, deg: d, len: len || 2 });
    const up = [0, 1, 2, 3, 4, 5, 6, 7].map((d, i) => eighth(i, d));
    const down = [7, 6, 5, 4, 3, 2, 1, 0].map((d, i) => eighth(i, d));
    const arpSeq = [0, 2, 4, 7, 4, 2, 0, 2].map((d, i) => eighth(i, d));

    // estado de la improvisación (persiste entre compases)
    let walkDeg = 0;
    let walkDir = 1;

    for (let bar = 0; bar < bars; bar++) {
      const barStart = bar * STEPS_PER_BAR;
      let seq;
      if (figure === 'up') seq = up;
      else if (figure === 'down') seq = down;
      else if (figure === 'updown') seq = (bar % 2 === 0) ? up : down;
      else if (figure === 'arp') seq = arpSeq;
      else if (figure === 'impro') {
        // improvisación con la semilla: paseo por la escala con giros de
        // dirección, saltos ocasionales de octava y velocidades con matiz
        seq = [];
        for (let s = 0; s < STEPS_PER_BAR; s++) {
          if (s > 0) {
            const r = rnd();
            if (r < 0.28) walkDir = -walkDir;
            else if (r > 0.94) walkDeg += 7 * walkDir;
            else walkDeg += walkDir * (rnd() < 0.15 ? 2 : 1);
            if (walkDeg > 14) { walkDeg = 14; walkDir = -1; }
            if (walkDeg < 0) { walkDeg = 0; walkDir = 1; }
          }
          seq.push({ step: s, deg: walkDeg, len: 1 });
        }
      }
      else {
        // variación: ciclo de 4 compases (subir, bajar, arpegio, remate)
        const m = bar % 4;
        if (m === 0) seq = up;
        else if (m === 1) seq = down;
        else if (m === 2) seq = arpSeq;
        else seq = up.slice(0, 6).concat([{ step: 12, deg: 7, len: 4 }]);
      }

      for (const s of seq) {
        const strong = (s.step % 4) === 0;
        let vel = strong ? 96 : 78;
        if (s.step === 0) vel = 102;
        if (figure === 'impro') vel = clamp(vel + Math.round((rnd() - 0.5) * 16), 40, 127);
        notes.push({ start: barStart + s.step, dur: s.len, midi: degAt(s.deg), vel });
      }

      if (o.includeChords) {
        chords.push({
          start: barStart, dur: STEPS_PER_BAR,
          midi: fitRange(midiOfDegree(o.rootPc, steps, 0) - 24, 24, 47),
          vel: 80,
        });
      }
    }

    return {
      notes,
      chords: o.includeChords ? chords : [],
      meta: {
        bpm: o.bpm,
        key: NOTE_NAMES[o.rootPc] + ' ' + scale.name,
        rootPc: o.rootPc,
        scale: o.scale,
        scaleSteps: steps,
        progression: [],
        progressionDegs: [],
        rhythm: o.rhythm,
        form: 'escala · ' + FIGURES[figure].toLowerCase(),
        bars,
        style: 'scale',
        totalSteps: bars * STEPS_PER_BAR,
        ppq: PPQ,
        ticksPerStep: TICKS_PER_STEP,
        mode: 'scale',
        figure,
      },
    };
  }

  // ---- Canción completa: intro → build → drop → break → build → drop 2 ----
  // opts: mismos que generate() (bars se ignora; la estructura es fija de 40 compases)
  function generateArrangement(opts) {
    const o = Object.assign({
      rootPc: 9, scale: 'minor', bpm: 138, style: 'pluck-melody',
      density: 0.7, octave: 1, seed: 1, includeChords: true,
      progressionId: 'auto', progression: null,
    }, opts);

    const rnd = mulberry32(o.seed);
    let prog;
    if (Array.isArray(o.progression) && o.progression.length === 4) {
      prog = o.progression.map((d) => clamp(d | 0, 0, 6));
    } else if (o.progressionId && o.progressionId !== 'auto') {
      const found = PROGRESSIONS.find((p) => p.id === o.progressionId);
      prog = (found && found.degs) ? found.degs.slice() : null;
    }
    if (!prog) {
      prog = pick(rnd, PROGRESSIONS.filter((p) => p.degs).map((p) => p.degs)).slice();
    }

    // v47: la base son ahora 32 compases (2 ciclos completos A-Avar-B-ares con evolución)
    // para que las secciones presenten material DISTINTO (antes Drop = Intro = Drop 2
    // y la canción parecía más corta de lo que es)
    const base = generate(Object.assign({}, o, { progression: prog, bars: 32 }));
    const baseNotes = base.notes.filter((n) => n.vel !== 108); // sin nota de cierre
    const baseEnd = 16 * STEPS_PER_BAR;

    // secciones: {name, from (compás base), bars, oct (semitonos), filter, velMul, velAdd, velRamp, doubleOct}
    const strongOnly = (n) => (n.start % 4) === 0;
    const longNotes = (n) => n.dur >= 4;
    const sections = [
      { name: 'Intro', from: 0, bars: 8, oct: -12, filter: strongOnly, velMul: 0.75 },   // base 0-7
      { name: 'Build', from: 16, bars: 4, oct: 12, velRamp: [0.8, 1.1] },                 // base 16-19
      { name: 'Drop', from: 8, bars: 8, oct: 0, velAdd: 6 },                              // base 8-15
      { name: 'Break', from: 24, bars: 8, oct: -12, filter: longNotes, velMul: 0.8 },     // base 24-31
      { name: 'Build 2', from: 16, bars: 4, oct: 12, velRamp: [0.85, 1.15] },             // base 16-19 (el build sí repite)
      { name: 'Drop 2', from: 0, bars: 8, oct: 0, velAdd: 10, doubleOct: true },          // base 0-7 + octava (clímax)
    ];

    const notes = [];
    const chords = [];
    let stepCursor = 0;

    for (const sec of sections) {
      const secStart = sec.from * STEPS_PER_BAR;
      const secEnd = secStart + sec.bars * STEPS_PER_BAR;

      for (const n of baseNotes) {
        if (n.start < secStart || n.start >= secEnd) continue;
        if (sec.filter && !sec.filter(n)) continue;
        const rel = n.start - secStart + stepCursor;
        const posInSection = (n.start - secStart) / (sec.bars * STEPS_PER_BAR);
        let vel = n.vel;
        if (sec.velMul) vel *= sec.velMul;
        if (sec.velAdd) vel += sec.velAdd;
        if (sec.velRamp) vel *= sec.velRamp[0] + (sec.velRamp[1] - sec.velRamp[0]) * posInSection;
        vel = clamp(Math.round(vel), 30, 127);

        let midi = clamp(n.midi + sec.oct, 21, 108);
        notes.push({ start: rel, dur: n.dur, midi, vel });
        if (sec.doubleOct) {
          notes.push({ start: rel, dur: n.dur, midi: clamp(midi + 12, 21, 108), vel: clamp(Math.round(vel * 0.7), 30, 127) });
        }
      }

      if (o.includeChords) {
        for (let b = 0; b < sec.bars; b++) {
          const baseBar = sec.from + b;
          const chordDeg = base.meta.progressionDegs[baseBar % 4];
          const barStart = stepCursor + b * STEPS_PER_BAR;
          const padVel = sec.name === 'Intro' || sec.name === 'Break' ? 55 : (sec.velRamp ? 62 : 72);
          for (const d of chordDegrees(chordDeg)) {
            chords.push({
              start: barStart, dur: STEPS_PER_BAR,
              midi: fitRange(midiOfDegree(o.rootPc, SCALES[o.scale].steps, d) - 12, 36, 59),
              vel: padVel,
            });
          }
          chords.push({
            start: barStart, dur: STEPS_PER_BAR,
            midi: fitRange(midiOfDegree(o.rootPc, SCALES[o.scale].steps, chordDeg) - 24, 24, 47),
            vel: padVel + 8,
          });
        }
      }

      stepCursor += sec.bars * STEPS_PER_BAR;
    }

    notes.sort((a, b) => a.start - b.start || a.midi - b.midi);
    const totalBars = sections.reduce((s, x) => s + x.bars, 0);

    return {
      notes,
      chords: o.includeChords ? chords : [],
      meta: {
        bpm: o.bpm,
        key: NOTE_NAMES[o.rootPc] + ' ' + SCALES[o.scale].name,
        rootPc: o.rootPc,
        scale: o.scale,
        scaleSteps: SCALES[o.scale].steps,
        progression: base.meta.progression,
        progressionDegs: prog,
        form: sections.map((s) => s.name).join(' – '),
        arrangement: true,
        sections: sections.map((s) => ({ name: s.name, bars: s.bars })),
        bars: totalBars,
        style: o.style,
        totalSteps: totalBars * STEPS_PER_BAR,
        ppq: PPQ,
        ticksPerStep: TICKS_PER_STEP,
      },
    };
  }

  // ---- Secciones sueltas + batería generativa (v13) ----
  const SECTION_DEFS = {
    intro: { name: 'Intro', oct: -12, filter: 'strong', velMul: 0.75 },
    build: { name: 'Build', oct: 12, velRamp: [0.8, 1.15] },
    drop: { name: 'Drop', oct: 0, velAdd: 8 },
    break: { name: 'Break', oct: -12, filter: 'long', velMul: 0.8 },
    outro: { name: 'Outro', oct: -12, filter: 'strong', velMul: 0.7, velRamp: [1.0, 0.55] },
  };
  // mapa de la canción de 40 compases (igual que generateArrangement)
  const SONG_SECTION_MAP = [
    ...Array(8).fill('intro'), ...Array(4).fill('build'), ...Array(8).fill('drop'),
    ...Array(8).fill('break'), ...Array(4).fill('build'), ...Array(8).fill('drop'),
  ];

  // batería GM: bombo 36 · palma 39 · hi-hat cerrado 42 · hi-hat abierto 46
  function drumBarPattern(bar, key, rnd, density) {
    const on = (step, midi, vel, dur) => ({ start: bar * STEPS_PER_BAR + step, dur, midi, vel, drum: true });
    const notes = [];
    if (key === 'intro' || key === 'outro') {
      for (let s = 0; s < STEPS_PER_BAR; s += 4) {
        const base = key === 'outro' ? Math.max(60, 100 - (bar % 8) * 5) : 78;
        notes.push(on(s, 36, base, 3));
      }
      for (let s = 2; s < STEPS_PER_BAR; s += 4) if (rnd() < 0.85) notes.push(on(s, 46, 62, 2));
      for (let s = 0; s < STEPS_PER_BAR; s++) if (s % 2 === 0 && rnd() < density * 0.5) notes.push(on(s, 42, 48 + Math.round(rnd() * 12), 1));
    } else if (key === 'build') {
      const ramp = 0.8 + 0.3 * Math.min(1, (bar % 4) / 3);
      for (let s = 0; s < STEPS_PER_BAR; s += 4) notes.push(on(s, 36, Math.round(95 * ramp), 3));
      for (let s = 2; s < STEPS_PER_BAR; s += 4) notes.push(on(s, 46, Math.round(75 * ramp), 2));
      for (let s = 0; s < STEPS_PER_BAR; s++) if (rnd() < density * 0.75) notes.push(on(s, 42, 50 + Math.round(rnd() * 15), 1));
      if (bar % 4 === 3) {
        // redoble final: palmas en corcheas subiendo de intensidad
        for (let s = 0; s < STEPS_PER_BAR; s += 2) notes.push(on(s, 39, 70 + Math.round((s / STEPS_PER_BAR) * 50), 1));
      }
    } else if (key === 'drop') {
      for (let s = 0; s < STEPS_PER_BAR; s += 4) notes.push(on(s, 36, 118, 3));
      notes.push(on(4, 39, 112, 2));
      notes.push(on(12, 39, 112, 2));
      for (let s = 2; s < STEPS_PER_BAR; s += 4) notes.push(on(s, 46, 85, 2));
      for (let s = 0; s < STEPS_PER_BAR; s++) if (rnd() < density * 0.9) notes.push(on(s, 42, 50 + Math.round(rnd() * 20), 1));
    } else { // break: sin bombo, palmas suaves, percusión mínima
      notes.push(on(4, 39, 80, 3));
      notes.push(on(12, 39, 80, 3));
      for (let s = 2; s < STEPS_PER_BAR; s += 4) if (rnd() < 0.7) notes.push(on(s, 46, 55, 2));
      for (let s = 0; s < STEPS_PER_BAR; s++) if (rnd() < density * 0.35) notes.push(on(s, 42, 42 + Math.round(rnd() * 10), 1));
    }
    return notes;
  }

  function buildDrums(o) {
    const rnd = mulberry32((o.seed | 0) + 7777);
    const bars = Math.max(1, o.bars | 0);
    const notes = [];
    for (let b = 0; b < bars; b++) {
      const key = o.section && SECTION_DEFS[o.section] ? o.section : SONG_SECTION_MAP[b % SONG_SECTION_MAP.length];
      notes.push(...drumBarPattern(b, key, rnd, o.density));
    }
    return notes;
  }

  function generateSection(opts) {
    const o = Object.assign({
      rootPc: 9, scale: 'minor', bpm: 138, style: 'pluck-melody',
      density: 0.7, octave: 1, seed: 1, includeChords: true,
      progressionId: 'auto', progression: null,
    }, opts);
    const def = SECTION_DEFS[o.section] || SECTION_DEFS.drop;
    const bars = Math.max(2, Math.min(40, o.bars | 0));
    const base = generate(Object.assign({}, o, { bars }));

    const notes = [];
    for (const n of base.notes) {
      if (n.vel === 108) continue; // nota de cierre del generador: fuera aquí
      if (def.filter === 'strong' && n.start % 4 !== 0) continue;
      if (def.filter === 'long' && n.dur < 4) continue;
      const pos = n.start / (bars * STEPS_PER_BAR);
      let vel = n.vel;
      if (def.velMul) vel *= def.velMul;
      if (def.velAdd) vel += def.velAdd;
      if (def.velRamp) vel *= def.velRamp[0] + (def.velRamp[1] - def.velRamp[0]) * pos;
      notes.push({ start: n.start, dur: n.dur, midi: clamp(n.midi + def.oct, 21, 108), vel: clamp(Math.round(vel), 30, 127) });
    }

    const drums = buildDrums({ seed: o.seed, bars, section: o.section, density: o.density });
    return {
      notes,
      chords: base.chords,
      drums,
      meta: Object.assign({}, base.meta, {
        form: 'Sección ' + def.name,
        section: o.section,
        sectionName: def.name,
        bars,
        totalSteps: bars * STEPS_PER_BAR,
      }),
    };
  }

  // ---- Coros SATB (v14) ----
  // Soprano = la melodía del motor (plegada a registro de soprano);
  // Contralto/Tenor/Bajo = notas del acorde de cada compás con registro de coro.
  function foldRange(m, lo, hi) {
    let guard = 0;
    while ((m > hi || m < lo) && guard++ < 24) { if (m > hi) m -= 12; else m += 12; }
    return m;
  }
  function generateChoir(opts) {
    const o = Object.assign({
      rootPc: 9, scale: 'minor', bpm: 138, style: 'pluck-melody',
      density: 0.7, octave: 0, seed: 1, includeChords: true,
      progressionId: 'auto', progression: null,
    }, opts);
    const bars = Math.max(2, Math.min(40, o.bars | 0));
    const base = generate(Object.assign({}, o, { bars }));

    const S = base.notes
      .filter((n) => n.vel !== 108)
      .map((n) => ({ start: n.start, dur: n.dur, midi: clamp(foldRange(n.midi, 65, 84), 21, 108), vel: Math.min(112, n.vel) }));

    const A = [], T = [], B = [];
    for (let b = 0; b < bars; b++) {
      const from = b * STEPS_PER_BAR;
      const chord = [...new Set(base.chords.filter((n) => n.start >= from && n.start < from + STEPS_PER_BAR).map((n) => n.midi))].sort((x, y) => x - y);
      if (!chord.length) continue;
      const low = chord[0];
      const mid = chord.length > 2 ? chord[1] : chord[0];
      const top = chord[chord.length - 1];
      A.push({ start: from, dur: STEPS_PER_BAR, midi: clamp(foldRange(top, 55, 74), 21, 108), vel: 82 });
      T.push({ start: from, dur: STEPS_PER_BAR, midi: clamp(foldRange(mid, 48, 69), 21, 108), vel: 80 });
      B.push({ start: from, dur: STEPS_PER_BAR, midi: clamp(foldRange(low - 12, 36, 55), 21, 108), vel: 85 });
    }

    return {
      notes: S,
      chords: [...A, ...T, ...B], // para el piano roll (armonía atenuada detrás)
      voices: { A, T, B },
      meta: Object.assign({}, base.meta, {
        form: 'Coros SATB',
        choir: true,
        bars,
        totalSteps: bars * STEPS_PER_BAR,
      }),
    };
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
  function vlqStr(s) { const b = s.split('').map((c) => c.charCodeAt(0)); return [b.length, ...b]; }

  function trackChunk(events) {
    const bytes = [];
    for (const ev of events) bytes.push(...vlq(ev.delta), ...ev.data);
    bytes.push(...vlq(0), 0xff, 0x2f, 0x00);
    return [...str4('MTrk'), ...u32(bytes.length), ...bytes];
  }

  function notesToEvents(notes, ticksPerStep, ch) {
    ch = ch || 0;
    const evs = [];
    for (const n of notes) {
      const start = Math.round(n.start * ticksPerStep);
      const end = Math.max(start + 1, Math.round((n.start + n.dur) * ticksPerStep) - 1);
      const vel = Math.max(1, Math.min(127, n.vel | 0));
      evs.push({ tick: start, order: 1, data: [0x90 | ch, n.midi & 127, vel] });
      evs.push({ tick: end, order: 0, data: [0x80 | ch, n.midi & 127, 0x40] });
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

    const tracks = [tempoTrack];
    const leadEvents = [{ delta: 0, data: [0xff, 0x03, ...vlqStr('Lead')] }];
    if (song.meta.style === 'acid' || (song.meta.style === 'cantadita' && song.meta.leadSlide)) {
      // portamento para el slide (303 siempre; en la cantadita es opcional)
      leadEvents.push({ delta: 0, data: [0xb0, 65, 127] }); // portamento on
      leadEvents.push({ delta: 0, data: [0xb0, 5, 40] });   // tiempo de portamento
    }
    if (song.voices) {
      // coros: una pista por voz, listas para librerías de coro (Kontakt, Alchemy...)
      const vnames = ['Choir S', 'Choir A', 'Choir T', 'Choir B'];
      [song.notes, song.voices.A, song.voices.T, song.voices.B].forEach((ns, i) => {
        if (ns.length) tracks.push(trackChunk([{ delta: 0, data: [0xff, 0x03, ...vlqStr(vnames[i])] }, ...notesToEvents(ns, tps)]));
      });
    } else if (!song.meta.drumsOnly) {
      tracks.push(trackChunk([...leadEvents, ...notesToEvents(song.notes, tps)]));
      if (song.chords.length) {
        tracks.push(trackChunk([{ delta: 0, data: [0xff, 0x03, ...vlqStr('Chords')] }, ...notesToEvents(song.chords, tps)]));
      }
    }
    if (song.drums && song.drums.length) {
      // batería en el canal 10 (índice 9): Logic la dirige al kit de drums por defecto
      tracks.push(trackChunk([{ delta: 0, data: [0xff, 0x03, ...vlqStr('Drums')] }, ...notesToEvents(song.drums, tps, 9)]));
    }

    const header = [...str4('MThd'), ...u32(6), ...u16(1), ...u16(tracks.length), ...u16(PPQ)];
    return new Uint8Array([...header, ...tracks.flat()]);
  }

  // ---- FX (v50): efectos de transición en MIDI — risers, downlifter, redoble,
  // sub drop, impacto, stutter y sirena de mákina. Todo son notas (+ pitch bend),
  // listas para arrastrar a Logic sobre un lead/pad de Serum, Vital o Alchemy.
  const FX_TYPES = {
    'riser-escala': 'Riser de escala',
    'riser-cromatico': 'Riser cromático',
    'riser-bend': 'Riser continuo (pitch bend)',
    'downlifter': 'Downlifter',
    'redoble': 'Redoble de caja',
    'sub-drop': 'Sub drop',
    'impacto': 'Impacto / hit',
    'stutter': 'Stutter gate',
    'sirena': 'Sirena mákina',
  };

  function buildFx(o) {
    // v52: configuración del FX — curva (knob), cifra, octavas, afinación, registro,
    // dirección del barrido (sube / baja / sube-baja / baja-sube) y LFO
    const cfg = Object.assign({ fx: 'riser-escala', bars: 4, seed: 1234, rootPc: 9, scale: 'minor', octave: 1, bpm: 138, curve: 'acelerada', rate: '1/16', span: 3, tune: 'auto', octShift: 0, dir: 'auto', lfo: 'no', curveK: null, durramp: 'fija' }, o);
    const fx = FX_TYPES[cfg.fx] ? cfg.fx : 'riser-escala';
    const bars = clamp(cfg.bars | 0, 1, 64); // v56: hasta 64 compases (16, 32, 64...)
    const total = bars * STEPS_PER_BAR;
    const scaleDef = SCALES[cfg.scale] || SCALES.minor;
    const steps = scaleDef.steps;
    const rnd = mulberry32((((cfg.seed | 0) + 1) * 2654435761) >>> 0);
    const span = clamp(cfg.span | 0, 1, 4);           // octavas de barrido
    const center = clamp(60 + (cfg.rootPc % 12) + 12 * ((cfg.octave | 0) + (cfg.octShift | 0)), 33, 96);
    const notes = [];
    const bends = [];
    let bendRange = 0; // rango de pitch bend que se escribe como RPN (0 = sin bend)
    // v52: curva del crescendo/sweep — el knob (curveK 0-100) manda si está presente;
    // si no, el select (suave 0.7 / lineal 1 / acelerada 1.6)
    const exp = (cfg.curveK != null)
      ? 0.35 + (clamp(cfg.curveK | 0, 0, 100) / 100) * 2.65
      : ({ suave: 0.7, lineal: 1, acelerada: 1.6 }[cfg.curve] || 1.6);
    const cres = (i, n, a, b) => Math.round(a + (b - a) * Math.pow(n <= 1 ? 1 : i / (n - 1), exp));
    // v52: dirección del barrido — sube, baja, sube-baja (triángulo) o baja-sube
    const DIRS = ['auto', 'subida', 'bajada', 'subida-bajada', 'bajada-subida'];
    const dirShape = (d, t) => {
      if (d === 'bajada') return 1 - t;
      if (d === 'subida-bajada') return t <= 0.5 ? t * 2 : 2 - t * 2;
      if (d === 'bajada-subida') return t <= 0.5 ? 1 - t * 2 : t * 2 - 1;
      return t;
    };
    const dirReq = DIRS.includes(cfg.dir) ? cfg.dir : 'auto';

    if (fx === 'riser-escala' || fx === 'riser-cromatico' || fx === 'downlifter') {
      // v51: riser/downlifter configurable — cifra (1/8..1/32, glide), octavas (1-4),
      // afinación (escala de la app o cromático para samples y voces) y curva.
      // La subida SIEMPRE ocupa los compases completos: la cifra reparte las notas.
      const down = fx === 'downlifter';
      const wantChromatic = (fx === 'riser-cromatico') ? (cfg.tune !== 'escala') : (cfg.tune === 'cromatico');
      const setN = wantChromatic ? 12 : 7; // notas por octava del barrido
      const octUp = 12 * ((cfg.octave | 0) + (cfg.octShift | 0)); // v51: la octava y el registro SÍ afectan al barrido diatónico
      const effDir = dirReq === 'auto' ? (down ? 'bajada' : 'subida') : dirReq;
      if (cfg.rate === 'glide' && !down) {
        // glide: una nota sostenida y el barrido entero lo hace el pitch bend
        notes.push({ start: 0, dur: total, midi: clamp(center - span * 6, 21, 108), vel: 112 });
        bendRange = Math.min(24, span * 12);
        const nB = total * 4;
        for (let i = 0; i <= nB; i++) {
          const pos = i / nB;
          bends.push({ start: (i * total) / nB, value: Math.round(-8192 + 16383 * Math.pow(dirShape(effDir, pos), exp)) });
        }
      } else {
        const gapSteps = { '1/8': 2, '1/16': 1, '1/32': 0.5 }[cfg.rate] || 1;
        const slots = Math.max(1, Math.floor(total / gapSteps));
        const cycleN = span * setN; // notas de un barrido completo de octavas
        // v56: la cifra marca la densidad REAL (1/16 = 16 notas por compás) y el
        // barrido de octavas se cicla: más compases = FX más largo, NO más lento.
        const ideal = total / (cycleN * gapSteps); // ciclos que caben a la cifra pedida
        let n, gap, cycled;
        if (ideal <= 1.5) {
          // pocos pasos para el barrido: una sola subida/bajada completa, a la cifra exacta
          n = slots;
          gap = total / n;
          cycled = false;
        } else {
          let cycles = Math.max(1, Math.round(ideal));
          while (cycles > 1 && total / (cycles * cycleN) < gapSteps * 0.99) cycles--;
          n = cycles * cycleN; // ciclos exactos: el FX termina en el pico del barrido
          gap = total / n;
          cycled = true;
        }
        for (let i = 0; i < n; i++) {
          const t = n > 1 ? i / (n - 1) : 1; // posición global: crescendo y rampa de duración
          const cp = cycled ? (i % cycleN) / (cycleN - 1) : t; // posición dentro del ciclo
          const idx = Math.round(dirShape(effDir, cp) * (span * setN - 1));
          const midi = wantChromatic
            ? clamp(center - span * 6 + idx, 21, 108)
            : clamp(midiOfDegree(cfg.rootPc % 12, steps, idx) + octUp, 21, 108);
          let dur = Math.max(0.3, gap * 0.85);
          if (cfg.durramp === 'acelera') dur = Math.max(0.15, dur * (1 - 0.75 * t)); // notas cada vez mas cortas: sensacion de aceleracion
          else if (cfg.durramp === 'ralentiza') dur = Math.max(0.3, dur * (0.35 + 0.65 * t));
          notes.push({ start: i * gap, dur, midi, vel: cres(i, n, 40, 122) });
        }
      }
    } else if (fx === 'riser-bend') {
      // riser "de verdad": una nota sostenida + barrido continuo de pitch bend
      // de -24 a +24 semitonos (el rango se escribe como RPN en el propio archivo)
      notes.push({ start: 0, dur: total, midi: clamp(center - 12, 21, 108), vel: 112 });
      bendRange = Math.min(24, span * 12);
      const effDirBend = dirReq === 'auto' ? 'subida' : dirReq;
      const nB = total * 4;
      for (let i = 0; i <= nB; i++) {
        const pos = i / nB;
        bends.push({ start: (i * total) / nB, value: Math.round(-8192 + 16383 * Math.pow(dirShape(effDirBend, pos), exp)) });
      }
    } else if (fx === 'redoble') {
      // caja con crescendo; la cifra es configurable (1/8, 1/16, 1/32) y el
      // último compás acelera a 1/32 (pre-drop), salvo en 1/8
      const step = { '1/8': 2, '1/16': 1, '1/32': 0.5, glide: 1 }[cfg.rate] || 1;
      const accel = step <= 1;
      const last32 = accel ? total - STEPS_PER_BAR : total;
      for (let s = 0; s < last32; s += step) {
        notes.push({ start: s, dur: step, midi: 38, vel: cres(s, Math.max(1, last32), 30, 120) });
      }
      if (accel) {
        for (let s = last32; s < total; s += 0.5) {
          notes.push({ start: s, dur: 0.5, midi: 38, vel: cres(Math.round((s - last32) * 2), STEPS_PER_BAR * 2, 110, 127) });
        }
      }
    } else if (fx === 'sub-drop') {
      // sub grave que sostiene y cae una octava a mitad de frase
      const sub = clamp(24 + (cfg.rootPc % 12), 33, 108);
      notes.push({ start: 0, dur: total / 2, midi: sub, vel: 122 });
      notes.push({ start: total / 2, dur: total / 2, midi: Math.max(21, sub - 12), vel: 92 });
    } else if (fx === 'impacto') {
      // hit: acorde de tónica + golpe de bajo (para el arranque del drop)
      const ch = chordDegrees(0);
      for (const d of ch) {
        notes.push({ start: 0, dur: 4, midi: clamp(midiOfDegree(cfg.rootPc % 12, steps, d), 21, 108), vel: 127 });
      }
      notes.push({ start: 0, dur: 8, midi: clamp(midiOfDegree(cfg.rootPc % 12, steps, 0) - 24, 21, 108), vel: 127 });
      notes.push({ start: 4, dur: 4, midi: clamp(midiOfDegree(cfg.rootPc % 12, steps, 0), 21, 108), vel: 100 });
    } else if (fx === 'stutter') {
      // repeticiones de 1/32 sobre una nota alta (gate FX) con envelope de curva
      const m = clamp(center + 7, 21, 108);
      for (let s = 0, i = 0; s < total; s += 0.5, i++) {
        const env = 0.35 + 0.65 * Math.pow(Math.min(1, s / Math.max(1, total - 0.5)), exp);
        notes.push({ start: s, dur: 0.35, midi: m, vel: clamp(Math.round((i % 8 === 0 ? 120 : (i % 2 === 0 ? 96 : 78)) * env), 1, 127) });
      }
    } else if (fx === 'sirena') {
      // dos notas vecinas alternándose con vibrato de pitch bend (clásico de mákina)
      const m = clamp(center - 12, 21, 108);
      for (let s = 0, i = 0; s < total; s += 2, i++) {
        notes.push({ start: s, dur: 1.8, midi: i % 2 ? Math.min(108, m + 2) : m, vel: clamp(Math.round(70 + 55 * Math.pow(Math.min(1, s / Math.max(1, total - 2)), exp)), 1, 127) });
      }
      bendRange = 12;
      const nB = total * 2;
      for (let i = 0; i <= nB; i++) {
        bends.push({ start: (i * total) / nB, value: Math.round(683 * Math.sin((i * Math.PI) / 4)) });
      }
    }

    // v52: LFO sobre el FX — triangular (swell) o cuadrado (gate), a 1/8 o 1/16;
    // en el glide con pitch bend se aplica como vibrato
    const lfo = (typeof cfg.lfo === 'string' && cfg.lfo !== 'no') ? cfg.lfo : null;
    if (lfo) {
      const sq = lfo.indexOf('sq') === 0;
      const lfoSteps = lfo.indexOf('1/8') >= 0 ? 2 : 1;
      if (notes.length === 1 && bends.length > 8) {
        for (const b of bends) b.value = clamp(b.value + Math.round(750 * Math.sin((b.start / lfoSteps) * Math.PI)), -8192, 8191);
      } else {
        for (const n of notes) {
          const ph = Math.sin((n.start / lfoSteps) * Math.PI);
          if (sq) {
            if (ph < 0) n.vel = Math.max(1, Math.round(n.vel * 0.3));
          } else {
            n.vel = clamp(Math.round(n.vel * (0.45 + 0.55 * (0.5 + 0.5 * ph))), 1, 127);
          }
        }
      }
    }

    return {
      notes,
      bends,
      meta: {
        bpm: cfg.bpm | 0 || 138,
        key: NOTE_NAMES[cfg.rootPc % 12] + ' ' + scaleDef.name,
        rootPc: cfg.rootPc % 12,
        scale: cfg.scale,
        fx,
        fxName: FX_TYPES[fx],
        bars,
        totalSteps: total,
        ticksPerStep: TICKS_PER_STEP,
        bendRange,
        curve: cfg.curve, rate: cfg.rate, span, tune: cfg.tune, octShift: cfg.octShift | 0,
        durramp: (cfg.durramp === 'acelera' || cfg.durramp === 'ralentiza') ? cfg.durramp : 'fija',
        dir: dirReq === 'auto' ? (fx === 'downlifter' ? 'bajada' : 'subida') : dirReq,
        lfo: lfo || 'no',
        curveK: (cfg.curveK != null) ? clamp(cfg.curveK | 0, 0, 100) : null,
        drumsFx: fx === 'redoble',
      },
    };
  }

  // eventos de una pista FX: notas + pitch bends ordenados en un solo canal
  function fxTrackEvents(fx, tps, ch) {
    const evs = [];
    for (const n of fx.notes) {
      const start = Math.round(n.start * tps);
      const end = Math.max(start + 1, Math.round((n.start + n.dur) * tps) - 1);
      const vel = clamp(n.vel | 0, 1, 127);
      evs.push({ tick: start, order: 1, data: [0x90 | ch, n.midi & 127, vel] });
      evs.push({ tick: end, order: 0, data: [0x80 | ch, n.midi & 127, 0x40] });
    }
    for (const b of fx.bends || []) {
      const v = clamp(b.value | 0, -8192, 8191);
      evs.push({ tick: Math.round(b.start * tps), order: 2, data: [0xe0 | ch, v & 127, (v >> 7) & 127] });
    }
    evs.sort((a, b) => a.tick - b.tick || a.order - b.order);
    let last = 0;
    return evs.map((ev) => { const out = { delta: ev.tick - last, data: ev.data }; last = ev.tick; return out; });
  }

  function buildFxMidiFile(fx) {
    const tps = (fx.meta && fx.meta.ticksPerStep) || TICKS_PER_STEP;
    const usPerQuarter = Math.round(60000000 / ((fx.meta && fx.meta.bpm) || 138));
    const tempoTrack = trackChunk([
      { delta: 0, data: [0xff, 0x03, ...vlqStr('Trance Generator FX')] },
      { delta: 0, data: [0xff, 0x51, 0x03, (usPerQuarter >> 16) & 255, (usPerQuarter >> 8) & 255, usPerQuarter & 255] },
      { delta: 0, data: [0xff, 0x58, 0x04, 4, 2, 24, 8] },
    ]);
    const ch = (fx.meta && fx.meta.drumsFx) ? 9 : 0;
    const evs = [{ delta: 0, data: [0xff, 0x03, ...vlqStr('FX: ' + ((fx.meta && fx.meta.fxName) || 'Efecto'))] }];
    const range = fx.meta && fx.meta.bendRange;
    if (range) {
      // RPN 0,0 = sensibilidad de pitch bend; sin esto los synths solo doblan ±2 semitonos
      evs.push({ delta: 0, data: [0xb0 | ch, 101, 0] });
      evs.push({ delta: 0, data: [0xb0 | ch, 100, 0] });
      evs.push({ delta: 0, data: [0xb0 | ch, 6, range] });
      evs.push({ delta: 0, data: [0xb0 | ch, 38, 0] });
      evs.push({ delta: 0, data: [0xb0 | ch, 101, 127] });
      evs.push({ delta: 0, data: [0xb0 | ch, 100, 127] });
    }
    const track = trackChunk([...evs, ...fxTrackEvents(fx, tps, ch)]);
    const header = [...str4('MThd'), ...u32(6), ...u16(1), ...u16(2), ...u16(PPQ)];
    return new Uint8Array([...header, ...tempoTrack, ...track]);
  }

  // ---- MIDI externo (v28): los controles actúan sobre el MIDI cargado ----

  // recoloca las notas del MIDI importado sobre el patrón del selector de ritmo
  // (conserva el orden de alturas; si sobran huecos, tu melodía entra en bucle)
  function regridMidi(notes, key) {
    const pat = RHYTHM_SETS[key];
    if (!pat || !notes.length) return notes;
    const total = Math.max(...notes.map((n) => n.start + n.dur));
    const bars = Math.max(2, Math.ceil(total / STEPS_PER_BAR));
    const slots = [];
    for (let bar = 0; bar < bars; bar++) for (const s of pat[bar % 2]) slots.push(bar * STEPS_PER_BAR + s);
    const src = notes.slice().sort((a, b) => a.start - b.start);
    return slots.map((st, i) => {
      const n = src[i % src.length];
      const next = i + 1 < slots.length ? slots[i + 1] : st + 4;
      const cap = st % STEPS_PER_BAR === 0 ? 8 : 4;
      return { start: st, dur: Math.max(1, Math.min(next - st, cap)), midi: n.midi, vel: n.vel };
    });
  }

  // densidad sobre el MIDI importado: rellena con semicorcheas de paso (75%+) o adelgaza (50%-)
  function adjustMidiDensity(notes, density, rootPc, scale) {
    const steps = (SCALES[scale] || SCALES.minor).steps;
    const sorted = notes.slice().sort((a, b) => a.start - b.start);
    if (density >= 0.75) {
      const out = [];
      for (let i = 0; i < sorted.length; i++) {
        const n = sorted[i];
        const next = sorted[i + 1];
        out.push(n);
        const gap = next ? next.start - n.start : STEPS_PER_BAR;
        if (n.dur >= 2 && n.start % 4 === 0 && gap >= 2) {
          const dir = next ? Math.sign(next.midi - n.midi) || 1 : 1;
          out.push({ start: n.start + 1, dur: 1, midi: snapMidiToScale(n.midi + dir, rootPc, steps), vel: Math.max(40, n.vel - 25) });
        }
      }
      return out;
    }
    if (density <= 0.5) {
      return sorted.filter((n) => n.start % 4 === 0 || n.vel >= 90);
    }
    return sorted;
  }

  // alarga las notas estilo "sostenido" sobre el MIDI importado
  function lengthenMidi(notes) {
    return notes.map((n) => Object.assign({}, n, { dur: Math.max(n.dur, n.start % STEPS_PER_BAR === 0 ? 8 : 4) }));
  }

  // ---- MIDI externo (v27): leer un .mid y trabajar a partir de él ----
  function parseMidi(u8) {
    const d = (u8 instanceof Uint8Array) ? u8 : new Uint8Array(u8);
    const v = new DataView(d.buffer, d.byteOffset, d.byteLength);
    let p = 0;
    const u32 = () => { const x = v.getUint32(p); p += 4; return x; };
    const u16 = () => { const x = v.getUint16(p); p += 2; return x; };
    const u8v = () => v.getUint8(p++);
    const vlq = () => { let x = 0, b; do { b = u8v(); x = (x << 7) | (b & 0x7f); } while (b & 0x80); return x; };
    if (u32() !== 0x4d546864) throw new Error('no-MIDI');
    u32(); // longitud de cabecera
    u16(); // formato (0/1/2)
    const ntrks = u16();
    const division = u16();
    let bpm = 120;
    const tracks = [];
    for (let t = 0; t < ntrks && p + 8 <= v.byteLength; t++) {
      if (u32() !== 0x4d54726b) break;
      const tlen = u32();
      const end = p + tlen;
      let tick = 0, run = 0;
      const on = {}, notes = [];
      let name = '';
      while (p < end) {
        tick += vlq();
        let st = u8v();
        if (st < 0x80) { p--; st = run; } else if (st < 0xf0) run = st;
        if (st === 0xff) {
          const type = u8v(); const l = vlq();
          if (type === 0x03 && !name) { let nm = ''; for (let i = 0; i < Math.min(l, 32); i++) nm += String.fromCharCode(d[p + i]); name = nm; }
          else if (type === 0x51 && l >= 3) { bpm = Math.round(60000000 / ((d[p] << 16) | (d[p + 1] << 8) | d[p + 2])); }
          p += l;
        } else if (st === 0xf0 || st === 0xf7) {
          p += vlq();
        } else {
          const cmd = st & 0xf0;
          if (cmd === 0x90 && v.getUint8(p + 1) > 0) {
            on[(st & 15) * 128 + v.getUint8(p)] = [tick, v.getUint8(p + 1)];
            p += 2;
          } else if (cmd === 0x80 || cmd === 0x90) {
            const k = (st & 15) * 128 + v.getUint8(p);
            if (on[k]) { notes.push({ start: on[k][0], dur: Math.max(1, tick - on[k][0]), midi: v.getUint8(p), vel: on[k][1] }); delete on[k]; }
            p += 2;
          } else if (cmd === 0xb0 || cmd === 0xa0 || cmd === 0xe0) p += 2;
          else if (cmd === 0xc0 || cmd === 0xd0) p += 1;
          else break;
        }
      }
      p = end;
      // v48: orden por inicio (antes salían en orden de note-off, y el cierre largo
      // solapado con las últimas semicorcheas las reordenaba)
      if (notes.length) { notes.sort((a, b) => a.start - b.start || a.midi - b.midi); tracks.push({ name, notes }); }
    }
    const tps = (division || 480) / 4; // ticks por semicorchea
    return {
      bpm,
      tracks: tracks.map((tr) => ({
        name: tr.name,
        // v48: duración en décimas de paso para que el gate corto sobreviva a importar/exportar
        notes: tr.notes.map((n) => ({ start: Math.round(n.start / tps), dur: Math.max(0.5, Math.round((n.dur / tps) * 10) / 10), midi: n.midi, vel: n.vel })),
      })),
    };
  }

  // acordes de la progresión actual para N compases (para acompañar un MIDI importado)
  function chordsFor(bars, prog, rootPc, scale) {
    const steps = (SCALES[scale] || SCALES.minor).steps;
    const pg = (Array.isArray(prog) && prog.length === 4) ? prog : [0, 5, 2, 6];
    const chords = [];
    for (let bar = 0; bar < bars; bar++) {
      const chordDeg = pg[bar % pg.length];
      const barStart = bar * STEPS_PER_BAR;
      for (const dg of chordDegrees(chordDeg)) {
        chords.push({ start: barStart, dur: STEPS_PER_BAR, midi: fitRange(midiOfDegree(rootPc, steps, dg) - 12, 36, 59), vel: 70 });
      }
      chords.push({ start: barStart, dur: STEPS_PER_BAR, midi: fitRange(midiOfDegree(rootPc, steps, chordDeg) - 24, 24, 47), vel: 80 });
    }
    return chords;
  }

  function snapMidiToScale(midi, rootPc, steps) {
    let best = midi, bestD = 99;
    for (let c = -6; c <= 6; c++) {
      const pc = (((midi + c - rootPc) % 12) + 12) % 12;
      if (steps.includes(pc) && Math.abs(c) < bestD) { best = midi + c; bestD = Math.abs(c); }
    }
    return best;
  }

  // variación del MIDI importado: encaja a la escala y muta con la semilla (determinista)
  function varyMidi(notes, opts) {
    const o = Object.assign({ seed: 1, rootPc: 9, scale: 'minor', fitScale: true, mutate: 0.35, prog: null }, opts);
    const rnd = mulberry32(o.seed);
    const steps = (SCALES[o.scale] || SCALES.minor).steps;
    const pg = (Array.isArray(o.prog) && o.prog.length === 4) ? o.prog : null;
    return notes.map((n) => {
      let midi = n.midi;
      if (o.fitScale) midi = snapMidiToScale(midi, o.rootPc, steps);
      if (pg) {
        // encaja a la armonía del compás: nota más cercana al acorde que toca
        const bar = Math.floor(n.start / STEPS_PER_BAR);
        const chDegs = chordDegrees(pg[bar % pg.length]);
        let best = midi, bestD = 99;
        for (const dg of chDegs) for (const oct of [-12, 0, 12]) {
          const cm = midiOfDegree(o.rootPc, steps, dg) + oct;
          const dist = Math.abs(cm - midi);
          if (dist < bestD) { best = cm; bestD = dist; }
        }
        midi = best;
      }
      if (rnd() < o.mutate) {
        midi = snapMidiToScale(midi + pick(rnd, [-2, -1, 1, 2, 12, -12]), o.rootPc, steps);
      }
      return { start: n.start, dur: n.dur, midi: clamp(midi, 21, 108), vel: n.vel };
    });
  }

  // ---- v46: variaciones REALES de la melodía actual (transformaciones, no regeneraciones) ----
  function snapToScale(midi, rootPc, steps) {
    let best = midi, bestDist = 999;
    for (let d = -21; d <= 21; d++) {
      const m = midiOfDegree(rootPc, steps, d);
      const dist = Math.abs(m - midi);
      if (dist < bestDist) { bestDist = dist; best = m; }
    }
    return best;
  }

  // Devuelve 3 variantes de `song` que comparten clave, progresión, ritmo y acordes:
  // espejo (contorno invertido), contratiempo (+2 pasos) y arco (2ª mitad +1 octava)
  function variations(song, o) {
    o = o || {};
    const rootPc = (o.rootPc != null) ? o.rootPc : (song.meta.rootPc != null ? song.meta.rootPc : 9);
    const steps = song.meta.scaleSteps || (SCALES[o.scale] || SCALES.minor).steps;
    const oct = (o.octave != null) ? o.octave : 0;
    const low = 12 * (5 + oct);
    const high = 12 * (6 + oct) + 11;
    const notes = song.notes.slice().sort((a, b) => a.start - b.start || a.midi - b.midi);
    const base = () => ({
      chords: song.chords.map((c) => Object.assign({}, c)),
      meta: Object.assign({}, song.meta),
    });
    const out = [];

    // espejo: invierte el contorno melódico alrededor de la nota media (misma cadencia rítmica)
    {
      const mid = notes.reduce((a, n) => a + n.midi, 0) / Math.max(1, notes.length);
      const v = base();
      v.notes = notes.map((n) => Object.assign({}, n, {
        midi: fitRange(snapToScale(Math.round(2 * mid - n.midi), rootPc, steps), low, high),
      }));
      v.meta.form = (song.meta.form || '') + ' · espejo';
      out.push({ name: 'espejo', song: v });
    }
    // contratiempo: la melodía entra 2 pasos más tarde (mismo motivo, otro groove)
    {
      const v = base();
      v.notes = notes.map((n) => Object.assign({}, n, { start: n.start + 2 }));
      v.meta.form = (song.meta.form || '') + ' · contratiempo';
      out.push({ name: 'contratiempo', song: v });
    }
    // arco: la segunda mitad sube una octava (tensión creciente, tipo breakdown de Atlantis)
    {
      const half = Math.floor((song.meta.totalSteps || 0) / 2);
      const v = base();
      v.notes = notes.map((n) => Object.assign({}, n, {
        midi: n.start >= half ? fitRange(n.midi + 12, low, high) : n.midi,
      }));
      v.meta.form = (song.meta.form || '') + ' · arco';
      out.push({ name: 'arco', song: v });
    }
    return out;
  }

  const api = { generate, generateArrangement, generateSection, generateChoir, generateScale, buildDrums, buildMidiFile, buildFx, buildFxMidiFile, FX_TYPES, parseMidi, chordsFor, varyMidi, regridMidi, adjustMidiDensity, lengthenMidi, variations, snapToScale, SECTION_DEFS, SCALES, STYLES, RHYTHMS, FIGURES, PURE_FIGURES, PROGRESSIONS, NOTE_NAMES, PPQ, STEPS_PER_BAR };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.TranceEngine = api;
})(typeof self !== 'undefined' ? self : this);
