/* Trance Melody Generator — lógica de interfaz */
(function () {
  'use strict';
  const E = window.TranceEngine;
  const $ = (id) => document.getElementById(id);

  // ---------- Estado ----------
  let song = null;
  let audio = null;
  let playing = false;
  let playTimer = null;
  let playRAF = null;
  let playStartInfo = null;
  let customProg = null;   // null = auto; array de 4 grados si el usuario edita
  let undoStack = [];
  let lastUsedSeed = null; // semilla que generó la melodía actual
  let hintTimer = null;
  let seedDebounce = null;

  const PRESET_KEY = 'trance-presets-v1';

  const DEFAULTS = {
    rootPc: 9, scale: 'minor', style: 'pluck-melody', bars: 8, octave: 1,
    bpm: 138, density: 0.7, seed: 1234, includeChords: true,
    progressionId: 'auto', progression: null, rhythm: 'auto',
    mode: 'melody', figure: 'updown',
    section: 'none', includeDrums: false, leadSlide: false, sustain: false,
  };

  const BUILT_INS = [
    { name: 'Uplifting clásico 138', g: 'clasicos', o: { scale: 'minor', style: 'uplifting-arp', bpm: 138, bars: 8, density: 0.7, progressionId: 'clasica' } },
    { name: 'Psytrance Hijaz 145', g: 'clasicos', o: { scale: 'hijaz', style: 'psytrance', bpm: 145, bars: 8, density: 0.95, octave: 1, progressionId: 'ascendente' } },
    { name: 'Escala corrida (nota por nota)', g: 'explorar', o: { style: 'scale-run', bars: 8, density: 0.8, bpm: 140 } },
    { name: 'Arpegio de escala sube-baja', g: 'explorar', o: { style: 'scale-arp', bars: 8, bpm: 138, progressionId: 'epica' } },
    { name: 'Progressive hipnótico', g: 'clasicos', o: { scale: 'dorian', style: 'progressive', bpm: 132, bars: 16, density: 0.55 } },
    { name: 'Lead sostenido emotivo', g: 'clasicos', o: { scale: 'harmonicMinor', style: 'sustained-lead', bpm: 140, bars: 8, density: 0.5 } },
    { name: 'Canción uplifting completa', g: 'clasicos', o: { bars: 40, style: 'pluck-melody', bpm: 138, progressionId: 'emocional' } },
    { name: 'Gate psicodélico Hijazkar', g: 'explorar', o: { scale: 'hijazkar', style: 'gate', bpm: 145, bars: 8, density: 0.7 } },
    { name: 'Impro sobre escala (Hijaz)', g: 'explorar', o: { mode: 'scale', figure: 'impro', scale: 'hijaz', bpm: 145, bars: 8 } },
    { name: 'Ácido oscuro (Frigio 145)', g: 'explorar', o: { style: 'acid', scale: 'phrygian', octave: -1, bpm: 145, bars: 8, density: 0.85, progressionId: 'tensa' } },
    { name: 'Raga nocturno (Bhairavi)', g: 'explorar', o: { scale: 'bhairavi', style: 'pluck-melody', bpm: 140, bars: 8, density: 0.6, progressionId: 'tensa' } },
    { name: 'Cantadita mákina (140)', g: 'clasicos', o: { style: 'cantadita', scale: 'minor', bpm: 140, bars: 8, density: 0.7, progressionId: 'epica' } },
  ];

  // ---------- Inicialización de controles ----------
  Object.entries(E.RHYTHMS).forEach(([k, v], i) => {
    const o = document.createElement('option');
    o.value = k; o.textContent = v;
    if (i === 0) o.selected = true;
    $('rhythm').appendChild(o);
  });
  $('mode').appendChild(new Option('Melodía', 'melody'));
  $('mode').appendChild(new Option('Escala', 'scale'));
  $('mode').appendChild(new Option('Coros', 'coros'));
  Object.entries(E.FIGURES).forEach(([k, v]) => {
    $('figure').appendChild(new Option(v, k));
  });
  E.NOTE_NAMES.forEach((n, i) => {
    const o = document.createElement('option');
    o.value = i; o.textContent = n;
    if (i === 9) o.selected = true;
    $('root').appendChild(o);
  });
  Object.entries(E.SCALES).forEach(([k, v], i) => {
    const o = document.createElement('option');
    o.value = k; o.textContent = v.name;
    if (i === 0) o.selected = true;
    $('scale').appendChild(o);
  });
  Object.entries(E.STYLES).forEach(([k, v]) => {
    const o = document.createElement('option');
    o.value = k; o.textContent = v;
    $('style').appendChild(o);
  });
  E.PROGRESSIONS.forEach((p) => {
    const o = document.createElement('option');
    o.value = p.id; o.textContent = p.name;
    $('progPreset').appendChild(o);
  });
  const customOpt = document.createElement('option');
  customOpt.value = 'custom'; customOpt.textContent = 'Personalizada';
  $('progPreset').appendChild(customOpt);
  const degLabels = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];
  degLabels.forEach((l, d) => {
    document.querySelectorAll('.progDeg').forEach((sel) => {
      const o = document.createElement('option');
      o.value = d; o.textContent = l;
      sel.appendChild(o);
    });
  });

  // ---------- Config <-> controles / URL ----------
  function opts() {
    return {
      rootPc: +$('root').value,
      scale: $('scale').value,
      style: $('style').value,
      rhythm: $('rhythm').value,
      mode: $('mode').value,
      figure: $('figure').value,
      bars: +$('bars').value,
      octave: +$('octave').value,
      bpm: +$('bpm').value,
      density: +$('density').value / 100,
      seed: +$('seed').value || 1,
      includeChords: $('includeChords').checked,
      section: $('section').value,
      includeDrums: $('includeDrums').checked,
      leadSlide: $('leadSlide').checked,
      sustain: $('sustain').checked,
      progressionId: $('progPreset').value,
      progression: $('progPreset').value === 'custom' ? customProg : null,
    };
  }

  function applyOpts(o) {
    o = Object.assign({}, DEFAULTS, o);
    $('rhythm').value = o.rhythm;
    $('mode').value = o.mode || 'melody';
    $('figure').value = o.figure || 'updown';
    $('figure').disabled = $('mode').value !== 'scale';
    $('root').value = o.rootPc;
    $('scale').value = o.scale;
    $('style').value = o.style;
    $('bars').value = o.bars;
    $('octave').value = o.octave;
    $('bpm').value = o.bpm; $('bpmVal').textContent = o.bpm;
    $('density').value = Math.round(o.density * 100);
    $('densVal').textContent = Math.round(o.density * 100) + '%';
    $('seed').value = o.seed;
    $('includeChords').checked = o.includeChords;
    $('section').value = o.section || 'none';
    $('includeDrums').checked = !!o.includeDrums;
    $('leadSlide').checked = !!o.leadSlide;
    $('sustain').checked = !!o.sustain;
    if (o.progression) {
      customProg = o.progression.slice();
      $('progPreset').value = 'custom';
      syncChordCells();
    } else {
      $('progPreset').value = o.progressionId || 'auto';
    }
  }

  function encodeOpts(o) {
    const p = new URLSearchParams();
    p.set('k', o.rootPc); p.set('sc', o.scale); p.set('st', o.style);
    if (o.rhythm && o.rhythm !== 'auto') p.set('rh', o.rhythm);
    if (o.mode && o.mode !== 'melody') p.set('md', o.mode);
    if (o.mode === 'scale') p.set('fg', o.figure);
    p.set('b', o.bars); p.set('oc', o.octave); p.set('bpm', o.bpm);
    p.set('d', Math.round(o.density * 100)); p.set('s', o.seed);
    p.set('ch', o.includeChords ? 1 : 0);
    if (o.section && o.section !== 'none') p.set('sec', o.section);
    if (o.includeDrums) p.set('dr', 1);
    if (o.leadSlide) p.set('ls', 1);
    if (o.sustain) p.set('su', 1);
    if (o.progression) p.set('pg', o.progression.join(','));
    else if (o.progressionId !== 'auto') p.set('pi', o.progressionId);
    return p.toString();
  }

  function decodeOpts(str) {
    try {
      const p = new URLSearchParams(str);
      if (!p.has('s')) return null;
      return {
        rootPc: clampInt(p.get('k'), 0, 11, 9),
        scale: E.SCALES[p.get('sc')] ? p.get('sc') : 'minor',
        style: E.STYLES[p.get('st')] ? p.get('st') : 'pluck-melody',
        rhythm: E.RHYTHMS[p.get('rh')] ? p.get('rh') : 'auto',
        mode: p.get('md') === 'scale' ? 'scale' : 'melody',
        figure: E.FIGURES[p.get('fg')] ? p.get('fg') : 'updown',
        bars: clampInt(p.get('b'), 4, 40, 8),
        octave: clampInt(p.get('oc'), -1, 1, 1),
        bpm: clampInt(p.get('bpm'), 120, 150, 138),
        density: clampInt(p.get('d'), 20, 100, 70) / 100,
        seed: clampInt(p.get('s'), 1, 999999, 1234),
        includeChords: p.get('ch') !== '0',
        section: E.SECTION_DEFS[p.get('sec')] ? p.get('sec') : 'none',
        includeDrums: p.get('dr') === '1',
        leadSlide: p.get('ls') === '1',
        sustain: p.get('su') === '1',
        progressionId: p.get('pi') || 'auto',
        progression: p.get('pg') ? p.get('pg').split(',').map((v) => clampInt(v, 0, 6, 0)) : null,
      };
    } catch (e) { return null; }
  }

  function clampInt(v, lo, hi, dflt) {
    const n = parseInt(v, 10);
    return isNaN(n) ? dflt : Math.max(lo, Math.min(hi, n));
  }

  function saveLast() {
    try { localStorage.setItem('trance-last', JSON.stringify(opts())); } catch (e) {}
  }

  function loadInitial() {
    const fromUrl = decodeOpts(location.hash.replace(/^#/, ''));
    if (fromUrl) { applyOpts(fromUrl); return; }
    try {
      const last = JSON.parse(localStorage.getItem('trance-last'));
      if (last && typeof last.seed === 'number') { applyOpts(last); return; }
    } catch (e) {}
  }

  // ---------- Editor de acordes ----------
  function syncChordCells() {
    const degs = currentProgDegs() || (song ? song.meta.progressionDegs : [0, 5, 2, 6]);
    document.querySelectorAll('.progDeg').forEach((sel, i) => {
      sel.value = degs[i];
    });
  }

  function currentProgDegs() {
    const id = $('progPreset').value;
    if (id === 'custom') return customProg || [0, 0, 0, 0];
    const found = E.PROGRESSIONS.find((p) => p.id === id);
    return (found && found.degs) ? found.degs.slice() : null;
  }

  $('progPreset').addEventListener('change', () => {
    if ($('progPreset').value === 'custom') {
      customProg = customProg || [0, 5, 2, 6];
    }
    syncChordCells();
    generate();
  });
  document.querySelectorAll('.progDeg').forEach((sel) => {
    sel.addEventListener('change', () => {
      customProg = Array.from(document.querySelectorAll('.progDeg')).map((s) => +s.value);
      $('progPreset').value = 'custom';
      generate();
    });
  });

  // ---------- Generación ----------
  function generate() {
    const o = opts();
    const wasPlaying = playing; // se reanuda tras regenerar si estaba sonando con Loop
    drawKnob(knobs.bpm); drawKnob(knobs.dens);
    syncModeTabs();
    $('choirToneWrap').classList.toggle('hidden', $('mode').value !== 'coros');
    lastUsedSeed = o.seed;
    if (o.mode === 'scale') {
      song = E.generateScale(o);
    } else if (o.mode === 'coros') {
      song = E.generateChoir(o); // coros SATB sobre la melodía del motor
    } else if (o.section && o.section !== 'none') {
      song = E.generateSection(o); // parte suelta: lleva su batería
    } else {
      song = o.bars === 40 ? E.generateArrangement(o) : E.generate(o);
      // v47: la batería se construye SIEMPRE para la escucha; la casilla
      // "Batería en el MIDI" decide solo al exportar (antes sin ella no sonaba nada)
      song.drums = E.buildDrums({ seed: o.seed, bars: song.meta.bars, density: o.density });
    }
    // v27: si hay un MIDI cargado (modo melodía sin sección), la melodía ES el MIDI importado
    if (imported && o.mode === 'melody' && (!o.section || o.section === 'none')) {
      const barsImp = Math.max(2, Math.ceil(Math.max(...imported.map((n) => n.start + n.dur)) / E.STEPS_PER_BAR));
      const base = E.generate(o); // conserva clave, progresión y metadatos
      song = {
        notes: imported,
        chords: o.includeChords ? E.chordsFor(barsImp, currentProgDegs(), o.rootPc, o.scale) : [],
        meta: Object.assign({}, base.meta, {
          bars: barsImp,
          totalSteps: barsImp * E.STEPS_PER_BAR,
          form: importedName || 'MIDI cargado',
        }),
      };
    }
    undoStack = [];
    $('undo').disabled = true;
    drawRoll();
    ['export', 'exportLead', 'exportChords', 'exportVariations', 'exportDrums', 'exportWav', 'exportBatch'].forEach((id) => $(id).disabled = false);
    const m = song.meta;
    const progTxt = m.progression.join(' – ');
    const secTxt = m.arrangement ? ' · estructura <b>' + m.sections.map((s) => s.name).join(' – ') + '</b>' : '';
    $('meta').innerHTML =
      `<b>${m.key}</b> · progresión <b>${progTxt}</b> · forma <b>${m.form}</b>${secTxt} · ` +
      `${m.bars} compases · ${song.notes.length} notas · BPM ${m.bpm}${m.archetype ? ' · ' + m.archetype : ''}${$('includeDrums').checked ? ' · batería' : ''}${song.voices ? ' · coros SATB' : ''} · melodía <b>#${melodyId(song.notes)}</b>`;
    stop();
    syncChordCells();
    saveLast();
    // con  Loop activo, los cambios se oyen al instante: reinicia con la nueva melodía
    if (wasPlaying && $('loop').checked) play();
    history.replaceState(null, '', '#' + encodeOpts(opts()));
    // aviso: las figuras puras de escala son ejercicios fijos (no usan la semilla)
    clearTimeout(hintTimer);
    if (o.mode === 'scale' && E.PURE_FIGURES && E.PURE_FIGURES.includes(o.figure)) {
      $('status').textContent = 'ℹ "' + E.FIGURES[o.figure] + '" es un ejercicio fijo: la semilla no lo cambia. Elige Impro o Variación para que la semilla cree variaciones.';
      hintTimer = setTimeout(() => $('status').textContent = '', 6000);
    } else if ($('status').textContent.includes('ejercicio fijo')) {
      $('status').textContent = '';
    }
    pulseDsp(); // v45: el LED de la cabecera parpadea al generar
  }

  // ---------- Knobs (v11) ----------
  function polar(cx, cy, r, deg) {
    const a = (deg - 90) * Math.PI / 180;
    return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
  }
  function drawKnob(k) {
    const input = k.input;
    const t = (input.value - +input.min) / (+input.max - +input.min);
    const end = -135 + t * 270;
    const s = polar(40, 40, 30, -135);
    const e = polar(40, 40, 30, end);
    const large = end - -135 > 180 ? 1 : 0;
    k.arc.setAttribute('d', 'M ' + s[0].toFixed(2) + ' ' + s[1].toFixed(2) +
      ' A 30 30 0 ' + large + ' 1 ' + e[0].toFixed(2) + ' ' + e[1].toFixed(2));
    k.mark.setAttribute('transform', 'rotate(' + end.toFixed(1) + ' 40 40)');
    if (k.fmt) k.valEl.textContent = k.fmt(input.value);
  }
  function makeKnob(svgId, inputId, valId, fmt) {
    const svg = $(svgId);
    const k = {
      input: $(inputId),
      arc: svg.querySelector('.knob-arc'),
      mark: svg.querySelector('.knob-mark'),
      valEl: $(valId),
      fmt,
    };
    let dragging = false, startY = 0, startVal = 0;
    svg.addEventListener('pointerdown', (e) => {
      dragging = true; startY = e.clientY; startVal = +k.input.value;
      // sin preventDefault: cancelar pointerdown suprime los eventos de
      // ratón de compatibilidad en Chrome y mata el doble clic
    });
    // escuchar el movimiento en window: si el puntero sale del knob
    // mientras arrastras, el control no se "atasca"
    window.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      const range = +k.input.max - +k.input.min;
      let v = startVal + (startY - e.clientY) * range / 130;
      v = Math.max(+k.input.min, Math.min(+k.input.max, v));
      k.input.value = Math.round(v);
      drawKnob(k);
      k.input.dispatchEvent(new Event('input'));
    });
    // doble clic = volver al valor por defecto (como en Vital/Spire)
    svg.addEventListener('dblclick', () => {
      k.input.value = k.input.defaultValue;
      drawKnob(k);
      k.input.dispatchEvent(new Event('input'));
      k.input.dispatchEvent(new Event('change'));
    });
    window.addEventListener('pointerup', () => {
      if (!dragging) return;
      dragging = false;
      k.input.dispatchEvent(new Event('change'));
    });
    drawKnob(k);
    return k;
  }
  const knobs = {
    bpm: makeKnob('bpmKnob', 'bpm', 'bpmVal', (v) => String(v)),
    dens: makeKnob('densKnob', 'density', 'densVal', (v) => v + '%'),
    fxKurve: makeKnob('fxCurveKnob', 'fxCurveK', 'fxCurveVal', (v) => v + '%'),
  };
  $('fxCurveK').addEventListener('input', () => drawKnob(knobs.fxKurve));

  $('bpm').addEventListener('input', () => { $('bpmVal').textContent = $('bpm').value; drawKnob(knobs.bpm); });
  $('density').addEventListener('input', () => { $('densVal').textContent = $('density').value + '%'; drawKnob(knobs.dens); });
  // ----------  Sorpréndeme: combos afinados al azar ----------
  const SURPRISE_STYLES = {
    'uplifting-arp': { bpm: [136, 142], oct: [0], dens: [0.6, 0.85] },
    'pluck-melody': { bpm: [136, 145], oct: [0, 1], dens: [0.55, 0.8] },
    'sustained-lead': { bpm: [132, 140], oct: [0, 1], dens: [0.5, 0.75] },
    'gate': { bpm: [138, 145], oct: [0, 1], dens: [0.6, 0.85] },
    'big-room': { bpm: [126, 130], oct: [0, 1], dens: [0.6, 0.85] },
    'psytrance': { bpm: [143, 148], oct: [0, 1], dens: [0.6, 0.9] },
    'progressive': { bpm: [126, 132], oct: [0], dens: [0.55, 0.8] },
    'scale-run': { bpm: [140, 148], oct: [0, 1], dens: [0.6, 0.85] },
    'scale-arp': { bpm: [140, 148], oct: [0, 1], dens: [0.6, 0.9] },
    'acid': { bpm: [143, 150], oct: [-1, 0], dens: [0.75, 0.95] },
    'cantadita': { bpm: [135, 143], oct: [0, 1], dens: [0.6, 0.85] },
  };
  const ri = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
  $('surprise').addEventListener('click', () => {
    const styleKeys = Object.keys(SURPRISE_STYLES);
    const style = styleKeys[Math.floor(Math.random() * styleKeys.length)];
    const m = SURPRISE_STYLES[style];
    const scaleKeys = Object.keys(E.SCALES);
    const scale = scaleKeys[Math.floor(Math.random() * scaleKeys.length)];
    const progIds = ['auto', 'clasica', 'epica', 'emocional', 'ascendente', 'tensa'];
    const bpm = ri(m.bpm[0], m.bpm[1]);
    applyOpts({
      mode: 'melody',
      section: 'none',
      style,
      scale,
      rootPc: ri(0, 11),
      bpm,
      octave: m.oct[Math.floor(Math.random() * m.oct.length)],
      density: m.dens[0] + Math.random() * (m.dens[1] - m.dens[0]),
      bars: [8, 8, 8, 16][Math.floor(Math.random() * 4)],
      seed: ri(1, 999999),
      includeDrums: Math.random() > 0.5,
      figure: 'updown',
      rhythm: 'auto',
      progressionId: progIds[Math.floor(Math.random() * progIds.length)],
    });
    generate();
    $('status').textContent = E.STYLES[style] + ' · ' + E.SCALES[scale].name + ' · ' + bpm + ' BPM';
  });

  //  Reset: configuración de fábrica (no borra presets guardados)
  $('resetAll').addEventListener('click', () => {
    applyOpts(Object.assign({}, DEFAULTS));
    imported = null; importedBase = null; lastImpOct = 0; $('midiOriginal').disabled = true; syncMidiLed();
    resetFx();
    generate();
    $('status').textContent = 'Configuración de fábrica restaurada';
    setTimeout(() => { if ($('status').textContent.startsWith('\u2139')) $('status').textContent = ''; }, 3000);
  });
  $('randSeed').addEventListener('click', () => {
    // v29: generar una melodía nueva saca el MIDI externo (no hace falta resetear)
    if (imported) { imported = null; importedBase = null; $('midiOriginal').disabled = true; syncMidiLed(); $('status').textContent = 'MIDI externo retirado: generando con el motor'; }
    $('seed').value = Math.floor(Math.random() * 99999) + 1;
    generate();
  });
  ['root', 'scale', 'style', 'rhythm', 'mode', 'figure', 'bars', 'octave', 'bpm', 'density', 'includeChords', 'section', 'includeDrums', 'leadSlide', 'sustain'].forEach((id) => {
    $(id).addEventListener('change', () => {
      if (id === 'mode') $('figure').disabled = $('mode').value !== 'scale';
      if (id !== 'mode' && id !== 'section') applyImpControl(id); // v28: los controles actúan sobre el MIDI cargado
      generate();
    });
  });
  // "Generar": si escribiste una semilla nueva, la usa; si no, saca una nueva
  $('gen').addEventListener('click', () => {
    // v29: generar una melodía nueva saca el MIDI externo (no hace falta resetear)
    if (imported) { imported = null; importedBase = null; $('midiOriginal').disabled = true; syncMidiLed(); $('status').textContent = 'MIDI externo retirado: generando con el motor'; }
    const typed = +$('seed').value || 1;
    if (lastUsedSeed !== null && typed === lastUsedSeed) {
      $('seed').value = Math.floor(Math.random() * 999999) + 1;
    }
    generate();
  });
  // cambiar la semilla a mano (o pulsar Enter) regenera al momento
  $('seed').addEventListener('change', generate);
  $('seed').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); generate(); }
  });
  // también regenera mientras escribes (con una pequeña pausa)
  $('seed').addEventListener('input', () => {
    clearTimeout(seedDebounce);
    seedDebounce = setTimeout(generate, 350);
  });
  $('play').addEventListener('click', () => (playing ? stop() : play()));
  $('export').addEventListener('click', exportMidi);
  $('exportLead').addEventListener('click', () => exportStem('lead'));
  $('exportChords').addEventListener('click', () => exportStem('chords'));
  $('exportVariations').addEventListener('click', exportVariations);
  $('exportBatch').addEventListener('click', exportBatch);
  $('exportDrums').addEventListener('click', () => {
    downloadMidi({ notes: [], chords: [], drums: song.drums || [], meta: Object.assign({}, song.meta, { drumsOnly: true }) }, '-bateria');
  });
  $('exportWav').addEventListener('click', exportChoirWav);

  // ---------- Piano roll + edición ----------
  const roll = $('roll');
  const ctx2d = roll.getContext('2d');

  function viewRange() {
    const all = song ? song.notes.concat(song.chords) : [];
    if (!all.length) return { minP: 48, maxP: 84 };
    return {
      minP: Math.min(...all.map((n) => n.midi)) - 2,
      maxP: Math.max(...all.map((n) => n.midi)) + 2,
    };
  }
  let view = { minP: 48, maxP: 84 };

  function pxPerStep() { return roll.width / song.meta.totalSteps; }
  function stepFromX(x) { return clampInt(Math.round(x / pxPerStep()), 0, song.meta.totalSteps - 1); }
  function pitchFromY(y) {
    const span = view.maxP - view.minP;
    return Math.round(view.maxP - (y / roll.height) * span);
  }
  function yFromPitch(p) {
    const span = view.maxP - view.minP;
    return roll.height - ((p - view.minP) / span) * roll.height;
  }

  // ajusta un pitch a la escala más cercana dentro del rango visible
  function snapPitchToScale(midi) {
    const steps = song.meta.scaleSteps;
    const pcs = steps.map((s) => (song.meta.rootPc + s) % 12);
    let best = null, bestDist = Infinity;
    for (let m = view.minP; m <= view.maxP; m++) {
      if (pcs.indexOf(((m % 12) + 12) % 12) === -1) continue;
      const d = Math.abs(m - midi);
      if (d < bestDist) { bestDist = d; best = m; }
    }
    return best === null ? clampInt(midi, view.minP, view.maxP) : best;
  }

  // v42: redondeado tipo celda (sin depender de ctx.roundRect)
  function rrect(x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx2d.beginPath();
    ctx2d.moveTo(x + r, y);
    ctx2d.arcTo(x + w, y, x + w, y + h, r);
    ctx2d.arcTo(x + w, y + h, x, y + h, r);
    ctx2d.arcTo(x, y + h, x, y, r);
    ctx2d.arcTo(x, y, x + w, y, r);
    ctx2d.closePath();
  }

  function drawRoll(playPos) {
    const W = roll.width, H = roll.height;
    ctx2d.clearRect(0, 0, W, H);
    if (!song) return;
    view = viewRange();
    const total = song.meta.totalSteps;
    const px = (s) => (s / total) * W;
    const py = (p) => H - ((p - view.minP) / (view.maxP - view.minP)) * H;
    const nh = Math.max(5, H / (view.maxP - view.minP) - 1);

    // filas de nota estilo piano roll (franjas alternas + separadores finos)
    const rowH = H / (view.maxP - view.minP);
    for (let p = view.minP; p < view.maxP; p++) {
      const y = py(p + 1);
      if ((p % 2) === 0) {
        ctx2d.fillStyle = 'rgba(255, 255, 255, 0.022)';
        ctx2d.fillRect(0, y, W, rowH);
      }
      ctx2d.strokeStyle = 'rgba(38, 51, 77, 0.35)';
      ctx2d.beginPath(); ctx2d.moveTo(0, y + 0.5); ctx2d.lineTo(W, y + 0.5); ctx2d.stroke();
      // etiqueta de C en cada octava
      if (p % 12 === 0) {
        ctx2d.fillStyle = 'rgba(148, 163, 184, 0.45)';
        ctx2d.font = '8px Consolas, monospace';
        ctx2d.fillText('C' + (p / 12 - 1), 2, py(p) - 2);
      }
    }

    // rejilla de pasos: semicorcheas tenues, pulsos medios, compases fuertes
    for (let s = 0; s <= total; s += 4) {
      ctx2d.strokeStyle = s % 16 === 0 ? 'rgba(0, 212, 255, 0.22)' : 'rgba(38, 51, 77, 0.5)';
      ctx2d.beginPath(); ctx2d.moveTo(px(s) + 0.5, 0); ctx2d.lineTo(px(s) + 0.5, H); ctx2d.stroke();
    }
    for (let s = 2; s < total; s += 4) {
      ctx2d.strokeStyle = 'rgba(38, 51, 77, 0.25)';
      ctx2d.beginPath(); ctx2d.moveTo(px(s) + 0.5, 0); ctx2d.lineTo(px(s) + 0.5, H); ctx2d.stroke();
    }

    // números de compás (cabecera dentro del lienzo)
    ctx2d.font = 'bold 9px Consolas, monospace';
    for (let b = 0; b < song.meta.bars; b++) {
      ctx2d.fillStyle = 'rgba(0, 212, 255, 0.55)';
      ctx2d.fillText('C' + (b + 1), px(b * 16) + 3, 9);
    }

    // carril de acordes: bloques hundidos con borde cian tenue
    for (const n of song.chords) {
      const x = px(n.start), w = Math.max(3, px(n.dur) - 1);
      ctx2d.fillStyle = 'rgba(0, 212, 255, 0.18)';
      rrect(x, py(n.midi) - 4, w, 8, 2);
      ctx2d.fill();
      ctx2d.strokeStyle = 'rgba(0, 212, 255, 0.35)';
      ctx2d.stroke();
    }

    // notas del lead: celdas con degradado y brillo
    for (const n of song.notes) {
      const x = px(n.start), w = Math.max(2, px(n.dur) - 1), y = py(n.midi) - nh / 2;
      const g = ctx2d.createLinearGradient(x, 0, x + w, 0);
      g.addColorStop(0, '#8a6bff'); g.addColorStop(1, '#00d4ff');
      ctx2d.shadowColor = 'rgba(0, 212, 255, 0.45)';
      ctx2d.shadowBlur = 5;
      ctx2d.fillStyle = g;
      rrect(x, y, w, nh, 2.5);
      ctx2d.fill();
      ctx2d.shadowBlur = 0;
      ctx2d.strokeStyle = 'rgba(255, 255, 255, 0.28)';
      ctx2d.stroke();
      // nota sonando ahora: borde blanco luminoso
      if (playPos != null && playPos >= n.start && playPos < n.start + n.dur) {
        ctx2d.shadowColor = 'rgba(255, 255, 255, 0.8)';
        ctx2d.shadowBlur = 6;
        ctx2d.strokeStyle = '#ffffff';
        ctx2d.lineWidth = 1.5;
        rrect(x - 1, y - 1, w + 2, nh + 2, 3);
        ctx2d.stroke();
        ctx2d.shadowBlur = 0;
        ctx2d.lineWidth = 1;
      }
    }

    // cabeza de reproducción: línea roja con halo (estilo hardware)
    if (playPos != null && playPos >= 0 && playPos <= song.meta.totalSteps) {
      const x = (playPos / song.meta.totalSteps) * W;
      ctx2d.fillStyle = 'rgba(255, 59, 59, 0.10)';
      ctx2d.fillRect(x - 12, 0, 12, H);
      ctx2d.shadowColor = '#ff3b3b';
      ctx2d.shadowBlur = 8;
      ctx2d.fillStyle = '#ff3b3b';
      ctx2d.fillRect(x - 1, 0, 2, H);
      ctx2d.shadowBlur = 0;
    }
  }

  // interacción
  let drag = null; // {mode:'move'|'resize', note, grabDx, undoPushed}
  function hitNote(x, y) {
    const total = song.meta.totalSteps;
    const p = pitchFromY(y);
    const span = view.maxP - view.minP;
    const tol = Math.max(6, roll.height / span / 2 + 2);
    for (let i = song.notes.length - 1; i >= 0; i--) {
      const n = song.notes[i];
      const x0 = (n.start / total) * roll.width;
      const x1 = ((n.start + n.dur) / total) * roll.width;
      const y0 = yFromPitch(n.midi) - tol;
      const y1 = yFromPitch(n.midi) + tol;
      if (x >= x0 - 2 && x <= x1 + 2 && y >= y0 && y <= y1) return n;
    }
    return null;
  }

  function pushUndo() {
    undoStack.push(JSON.stringify(song.notes));
    if (undoStack.length > 60) undoStack.shift();
    $('undo').disabled = false;
  }

  roll.addEventListener('contextmenu', (e) => e.preventDefault());

  roll.addEventListener('mousedown', (e) => {
    if (!song) return;
    const rect = roll.getBoundingClientRect();
    const x = (e.clientX - rect.left) * (roll.width / rect.width);
    const y = (e.clientY - rect.top) * (roll.height / rect.height);
    const hit = hitNote(x, y);

    if (e.button === 2 || e.ctrlKey || e.altKey) {
      if (hit) {
        pushUndo();
        song.notes.splice(song.notes.indexOf(hit), 1);
        drawRoll();
      }
      return;
    }
    if (e.button !== 0) return;

    if (hit) {
      const x1 = ((hit.start + hit.dur) / song.meta.totalSteps) * roll.width;
      const mode = (x > x1 - 8) ? 'resize' : 'move';
      pushUndo();
      drag = { mode, note: hit, grabDy: pitchFromY(y) - hit.midi, grabDx: stepFromX(x) - hit.start };
    } else {
      pushUndo();
      const start = stepFromX(x);
      const defLen = (song.meta.style === 'uplifting-arp' || song.meta.style === 'gate') ? 1 : 2;
      const note = { start, dur: defLen, midi: snapPitchToScale(pitchFromY(y)), vel: 96 };
      song.notes.push(note);
      song.notes.sort((a, b) => a.start - b.start || a.midi - b.midi);
      drag = { mode: 'move', note, grabDy: 0, grabDx: 0 };
    }
    drawRoll();
  });

  roll.addEventListener('mousemove', (e) => {
    if (!drag || !song) return;
    const rect = roll.getBoundingClientRect();
    const x = (e.clientX - rect.left) * (roll.width / rect.width);
    const y = (e.clientY - rect.top) * (roll.height / rect.height);
    const n = drag.note;
    if (drag.mode === 'move') {
      n.start = clampInt(stepFromX(x) - drag.grabDx, 0, song.meta.totalSteps - 1);
      n.midi = snapPitchToScale(pitchFromY(y) - drag.grabDy);
    } else {
      const end = clampInt(stepFromX(x) + 1, n.start + 1, song.meta.totalSteps);
      n.dur = end - n.start;
    }
    drawRoll();
  });

  window.addEventListener('mouseup', () => {
    if (drag && song) {
      song.notes.sort((a, b) => a.start - b.start || a.midi - b.midi);
      drawRoll();
    }
    drag = null;
  });

  function undo() {
    if (!undoStack.length || !song) return;
    song.notes = JSON.parse(undoStack.pop());
    $('undo').disabled = undoStack.length === 0;
    drawRoll();
  }
  $('undo').addEventListener('click', undo);
  window.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); undo(); }
  });

  // ---------- Reproducción ----------
  function noteFreq(midi) { return 440 * Math.pow(2, (midi - 69) / 12); }

  // v45: LED "DSP activo" de la cabecera — encendido mientras suena, parpadea al generar
  function setDspLed(on) {
    const led = $('dspLed');
    if (!led) return;
    led.classList.toggle('led-green-on', on);
    led.classList.toggle('led-off', !on);
  }
  function pulseDsp() {
    setDspLed(true);
    setTimeout(() => setDspLed(playing), 550);
  }

  // v55: botón de transporte redondo (solo icono, como el del FX)
  function setPlayBtn(on) {
    const b = $('play');
    if (!b) return;
    b.classList.toggle('is-playing', on);
    b.classList.toggle('active', on);
    b.title = on ? 'Parar' : 'Reproducir';
    b.setAttribute('aria-label', b.title);
    const ic = $('playIcon');
    if (ic) ic.textContent = on ? '■' : '▶';
  }

  function play() {
    if (!song) return;
    stop();
    audio = new (window.AudioContext || window.webkitAudioContext)();
    if (audio.state === 'suspended') audio.resume();
    playing = true;
    setPlayBtn(true);
    setDspLed(true);

    const stepSec = 60 / song.meta.bpm / 4;
    const t0 = audio.currentTime + 0.1;
    const master = audio.createGain();
    master.gain.value = 0.5;
    master.connect(audio.destination);

    let lastLeadFreq = null, lastLeadEnd = -99; // para el slide de la cantadita
    const playNote = (n, isChord, vocal) => {
      const t = t0 + n.start * stepSec;
      const d = Math.max(0.05, n.dur * stepSec);
      const tone = CHOIR_TONES[$('choirTone').value] || CHOIR_TONES.angelical;
      const g = audio.createGain();
      const v = (n.vel / 127) * (vocal ? 0.4 : (isChord ? 0.16 : 0.3));
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(v, t + (vocal ? Math.max(0.03, tone.attack) : 0.015));
      g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      g.connect(master);
      const osc = audio.createOscillator();
      const freq = noteFreq(n.midi) * (vocal ? tone.scale : 1);
      if (vocal) {
        osc.frequency.value = freq;
        // boca de coro: el oscilador pasa por los filtros de formante de la voz elegida
        osc.type = 'sawtooth';
        tone.f.forEach((freq2, i) => {
          const bp = audio.createBiquadFilter();
          bp.type = 'bandpass'; bp.frequency.value = freq2; bp.Q.value = 9 - i * 2;
          const fg = audio.createGain(); fg.gain.value = tone.gains[i];
          osc.connect(bp); bp.connect(fg); fg.connect(g);
        });
      } else {
        osc.type = isChord ? 'triangle' : 'sawtooth';
        if (!isChord && song.meta.style === 'cantadita' && song.meta.leadSlide && lastLeadFreq && n.start - lastLeadEnd <= 1) {
          // slide de mákina: la nota entra deslizándose desde la anterior
          osc.frequency.setValueAtTime(lastLeadFreq, t);
          osc.frequency.exponentialRampToValueAtTime(freq, t + 0.07);
        } else {
          osc.frequency.value = freq;
        }
        if (!isChord) { lastLeadFreq = freq; lastLeadEnd = n.start + n.dur; }
        const filt = audio.createBiquadFilter();
        filt.type = 'lowpass';
        filt.frequency.setValueAtTime(isChord ? 900 : 3500, t);
        filt.frequency.exponentialRampToValueAtTime(isChord ? 700 : 900, t + d);
        osc.connect(filt); filt.connect(g);
      }
      osc.start(t); osc.stop(t + d + 0.05);
    };

    const vocal = !!song.meta.choir;
    song.notes.forEach((n) => playNote(n, false, vocal));
    song.chords.forEach((n) => playNote(n, true, vocal));

    // batería sintetizada en la escucha (se puede mutear con la casilla )
    if (song.drums && song.drums.length && $('drumPlayback').checked) {
      let noiseBuf = null;
      const getNoise = () => {
        if (!noiseBuf) {
          noiseBuf = audio.createBuffer(1, Math.floor(audio.sampleRate * 0.3), audio.sampleRate);
          const d = noiseBuf.getChannelData(0);
          for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
        }
        return noiseBuf;
      };
      song.drums.forEach((n) => {
        const t = t0 + n.start * stepSec;
        if (n.midi === 36) {
          // bombo: caída de tono
          const osc = audio.createOscillator();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(150, t);
          osc.frequency.exponentialRampToValueAtTime(45, t + 0.12);
          const g = audio.createGain();
          const v = (n.vel / 127) * 0.9;
          g.gain.setValueAtTime(0.0001, t);
          g.gain.exponentialRampToValueAtTime(v, t + 0.005);
          g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
          osc.connect(g); g.connect(master);
          osc.start(t); osc.stop(t + 0.35);
        } else {
          // hats y palmas: ráfagas de ruido filtrado
          const src = audio.createBufferSource();
          src.buffer = getNoise();
          const f = audio.createBiquadFilter();
          f.type = 'highpass';
          f.frequency.value = n.midi === 42 ? 7000 : (n.midi === 46 ? 5500 : 1400);
          const g = audio.createGain();
          const v = (n.vel / 127) * (n.midi === 39 ? 0.45 : 0.22);
          const dec = n.midi === 46 ? 0.16 : (n.midi === 39 ? 0.1 : 0.05);
          g.gain.setValueAtTime(v, t);
          g.gain.exponentialRampToValueAtTime(0.0001, t + dec);
          src.connect(f); f.connect(g); g.connect(master);
          src.start(t); src.stop(t + dec + 0.02);
        }
      });
    }

    playStartInfo = { t0, stepSec };
    const tick = () => {
      if (!playing || !audio || !playStartInfo) return;
      const pos = (audio.currentTime - playStartInfo.t0) / playStartInfo.stepSec;
      drawRoll(pos);
      playRAF = requestAnimationFrame(tick);
    };
    if (playRAF) cancelAnimationFrame(playRAF);
    playRAF = requestAnimationFrame(tick);

    playTimer = setTimeout(() => {
      // con  Loop activo, la reproducción se repite (y recoge los cambios hechos mientras sonaba)
      if (playing && $('loop').checked) play(); else stop();
    }, (song.meta.totalSteps * stepSec + 0.5) * 1000);
  }

  function stop() {
    playing = false;
    setPlayBtn(false);
    setDspLed(false);
    if (playTimer) { clearTimeout(playTimer); playTimer = null; }
    if (playRAF) { cancelAnimationFrame(playRAF); playRAF = null; }
    playStartInfo = null;
    if (song) drawRoll();
    if (audio) { audio.close(); audio = null; }
  }

  // ---------- Exportación ----------
  function melodyId(notes) {
    const s = JSON.stringify(notes);
    let h = 5381;
    for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
    return (h >>> 0).toString(36).slice(0, 6);
  }

  function downloadMidi(songPart, suffix) {
    const bytes = E.buildMidiFile(songPart);
    const blob = new Blob([bytes], { type: 'audio/midi' });
    const a = document.createElement('a');
    const key = songPart.meta.key.replace(/\s+/g, '-').replace('#', 's');
    a.href = URL.createObjectURL(blob);
    a.download = `trance-${key}-${songPart.meta.bpm}bpm${suffix || '-' + melodyId(song.notes)}-${Date.now()}.mid`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  // ---------- Coros WAV: síntesis de formantes (v14) ----------
  const CHOIR_TONES = {
    angelical: { f: [800, 1150, 2900], scale: 1.0, vib: 5.2, vibAmt: 0.008, attack: 0.12, gains: [1, 0.6, 0.35] },
    nino: { f: [1000, 1500, 3400], scale: 1.335, vib: 5.8, vibAmt: 0.014, attack: 0.05, gains: [1, 0.7, 0.45] },
    gregoriano: { f: [320, 800, 2400], scale: 0.84, vib: 3.8, vibAmt: 0.006, attack: 0.25, gains: [1, 0.5, 0.2] },
  };
  function exportChoirWav() {
    if (!song) return;
    const tone = CHOIR_TONES[$('choirTone').value] || CHOIR_TONES.angelical;
    const stepSec = 60 / song.meta.bpm / 4;
    const durSec = song.meta.totalSteps * stepSec + 1.5;
    const sr = 44100;
    const OC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    if (!OC) { $('status').textContent = 'Tu navegador no soporta render offline'; return; }
    const ctx = new OC(1, Math.ceil(durSec * sr), sr);
    const master = ctx.createGain();
    master.gain.value = 0.8;
    master.connect(ctx.destination);
    const sing = (notes, gainMul, detune) => {
      notes.forEach((n) => {
        const t = n.start * stepSec;
        const d = Math.max(0.15, n.dur * stepSec * 0.98);
        const osc = ctx.createOscillator();
        osc.type = 'sawtooth';
        const f0 = noteFreq(n.midi) * tone.scale * Math.pow(2, detune / 1200);
        osc.frequency.setValueAtTime(f0, t);
        const lfo = ctx.createOscillator();
        lfo.frequency.value = tone.vib;
        const lfoG = ctx.createGain();
        lfoG.gain.value = f0 * tone.vibAmt;
        lfo.connect(lfoG); lfoG.connect(osc.frequency);
        const env = ctx.createGain();
        const peak = (n.vel / 127) * 0.22 * gainMul;
        env.gain.setValueAtTime(0.0001, t);
        env.gain.linearRampToValueAtTime(peak, t + tone.attack);
        env.gain.setValueAtTime(peak, Math.max(t + tone.attack + 0.01, t + d - 0.15));
        env.gain.linearRampToValueAtTime(0.0001, t + d);
        const mix = ctx.createGain();
        mix.connect(env); env.connect(master);
        tone.f.forEach((freq, i) => {
          const bp = ctx.createBiquadFilter();
          bp.type = 'bandpass'; bp.frequency.value = freq; bp.Q.value = 9 - i * 2;
          const fg = ctx.createGain(); fg.gain.value = tone.gains[i];
          osc.connect(bp); bp.connect(fg); fg.connect(mix);
        });
        osc.start(t); osc.stop(t + d + 0.05);
        lfo.start(t); lfo.stop(t + d + 0.05);
      });
    };
    // S + A + T + B, cada voz ligeramente desafinada (coro humano)
    sing(song.notes, 1, 0);
    const harmony = song.voices ? [song.voices.A, song.voices.T, song.voices.B] : [[], [], []];
    sing(harmony[0], 0.8, 6);
    sing(harmony[1], 0.7, -5);
    sing(harmony[2], 0.9, 3);
    ctx.startRendering().then((buf) => {
      const data = buf.getChannelData(0);
      const len = data.length;
      const bytes = new Uint8Array(44 + len * 2);
      const dv = new DataView(bytes.buffer);
      const wstr = (off, s) => { for (let i = 0; i < s.length; i++) dv.setUint8(off + i, s.charCodeAt(i)); };
      wstr(0, 'RIFF'); dv.setUint32(4, 36 + len * 2, true); wstr(8, 'WAVE'); wstr(12, 'fmt ');
      dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true);
      dv.setUint32(24, sr, true); dv.setUint32(28, sr * 2, true); dv.setUint16(32, 2, true); dv.setUint16(34, 16, true);
      wstr(36, 'data'); dv.setUint32(40, len * 2, true);
      for (let i = 0; i < len; i++) {
        const v = Math.max(-1, Math.min(1, data[i]));
        dv.setInt16(44 + i * 2, v < 0 ? v * 0x8000 : v * 0x7fff, true);
      }
      const blob = new Blob([bytes], { type: 'audio/wav' });
      const a = document.createElement('a');
      const key = song.meta.key.replace(/\s+/g, '-').replace('#', 's');
      a.href = URL.createObjectURL(blob);
      a.download = `coro-${key}-${song.meta.bpm}bpm-${$('choirTone').value}-${Date.now()}.wav`;
      a.click();
      URL.revokeObjectURL(a.href);
      $('status').textContent = '✓ WAV de coros descargado: arrástralo a Logic';
      setTimeout(() => $('status').textContent = '', 4000);
    });
  }

  function exportMidi() {
    if (!song) return;
    // v47: la casilla "Batería en el MIDI" decide aquí (la escucha tiene siempre batería)
    downloadMidi($('includeDrums').checked ? song : Object.assign({}, song, { drums: [] }), '');
    $('status').textContent = '✓ MIDI exportado — arrástralo a tu DAW';
    setTimeout(() => $('status').textContent = '', 4000);
  }

  function exportStem(kind) {
    if (!song) return;
    if (kind === 'lead') {
      if (!song.notes.length) return;
      downloadMidi({ notes: song.notes, chords: [], meta: song.meta }, '-lead');
    } else {
      if (!song.chords.length) { $('status').textContent = 'No hay pista de acordes (está desactivada)'; return; }
      downloadMidi({ notes: song.chords, chords: [], meta: song.meta }, '-acordes');
    }
    $('status').textContent = '✓ Stem exportado';
    setTimeout(() => $('status').textContent = '', 4000);
  }

  function exportBatch() {
    if (!song) return;
    const o = opts();
    const n = +$('batchCount').value || 10;
    for (let i = 0; i < n; i++) {
      setTimeout(() => {
        const bo = Object.assign({}, o, { seed: ((o.seed + i * 7919) % 999999) + 1 });
        const bs = bo.bars === 40 ? E.generateArrangement(bo) : E.generate(bo);
        if (bo.includeDrums) bs.drums = E.buildDrums({ seed: bo.seed, bars: bs.meta.bars, density: bo.density });
        downloadMidi(bo.includeDrums ? bs : Object.assign({}, bs, { drums: [] }), '-lote' + String(i + 1).padStart(2, '0'));
        if (i === n - 1) {
          $('status').textContent = `✓ ${n} melodías exportadas (acepta "permitir varias descargas" si Chrome lo pide)`;
          setTimeout(() => $('status').textContent = '', 5000);
        }
      }, i * 400);
    }
  }

  function exportVariations() {
    if (!song) return;
    const o = opts();
    // v46: variaciones REALES de la melodía actual (transformaciones), no regeneraciones
    const variants = [{ name: 'original', song }].concat(
      E.variations(song, { rootPc: o.rootPc, scale: o.scale, octave: o.octave })
    );
    variants.forEach((v, i) => {
      setTimeout(() => {
        downloadMidi(v.song, '-' + v.name);
        if (i === variants.length - 1) {
          $('status').textContent = '✓ 4 variaciones exportadas: original, espejo, contratiempo y arco (si Chrome pide permiso, acepta "permitir varias descargas")';
          setTimeout(() => $('status').textContent = '', 5000);
        }
      }, i * 400);
    });
  }

  // ---------- FX (v57): risers y efectos de transición + 20 presets ----------
  let fxCur = null;
  let fxAudio = null;
  let fxPlaying = false;
  let fxStopTimer = null;
  function currentFx() {
    const o = opts();
    fxCur = E.buildFx({
      fx: $('fxType').value,
      bars: +$('fxBars').value,
      seed: o.seed,
      rootPc: o.rootPc,
      scale: o.scale,
      octave: o.octave,
      bpm: o.bpm,
      curve: 'acelerada',
      curveK: $('fxCurveK') ? +$('fxCurveK').value : 70,
      dir: $('fxDir') ? $('fxDir').value : 'auto',
      lfo: $('fxLfo') ? $('fxLfo').value : 'no',
      durramp: $('fxDur') ? $('fxDur').value : 'fija',
      rate: $('fxRate') ? $('fxRate').value : '1/16',
      span: $('fxSpan') ? +$('fxSpan').value : 3,
      tune: $('fxTune') ? $('fxTune').value : 'auto',
      octShift: $('fxOct') ? +$('fxOct').value : 0,
    });
    drawFxRoll();
    return fxCur;
  }
  // v54: mini piano roll del FX dentro de su panel (notas cian, bend rojo, caja gris)
  // y cabezal de reproducción en movimiento sobre la vista
  let fxPlayStep = -1;
  let fxRollTimer = null;
  function drawFxRoll(playStep) {
    if (typeof playStep === 'number') fxPlayStep = playStep;
    const cv = $('fxRoll');
    if (!cv || !fxCur) return;
    const c = cv.getContext('2d');
    if (!c) return;
    const W = cv.width, H = cv.height;
    c.clearRect(0, 0, W, H);
    c.fillStyle = '#070b14';
    c.fillRect(0, 0, W, H);
    const total = fxCur.meta.totalSteps;
    const xOf = (st) => (st / total) * (W - 8) + 4;
    c.strokeStyle = '#26334d';
    for (let b = 0; b <= fxCur.meta.bars; b++) {
      const x = xOf(b * 16);
      c.beginPath();
      c.moveTo(x, 0);
      c.lineTo(x, H);
      c.stroke();
    }
    if (!fxCur.notes.length) return;
    const ms = fxCur.notes.map((n) => n.midi);
    const lo = Math.min.apply(null, ms) - 2;
    const hi = Math.max.apply(null, ms) + 2;
    const yOf = (m) => H - 6 - ((m - lo) / Math.max(1, hi - lo)) * (H - 12);
    if (fxCur.bends && fxCur.bends.length) {
      c.strokeStyle = '#ff3b3b';
      c.lineWidth = 1.5;
      c.beginPath();
      fxCur.bends.forEach((b, i) => {
        const x = xOf(b.start);
        const y = 4 + (1 - (b.value + 8192) / 16383) * (H - 8);
        if (i === 0) c.moveTo(x, y); else c.lineTo(x, y);
      });
      c.stroke();
      c.lineWidth = 1;
    }
    fxCur.notes.forEach((n) => {
      const x = xOf(n.start);
      const w = Math.max(2, xOf(n.start + n.dur) - x - 1);
      const y = yOf(n.midi);
      const h = Math.max(3, (H - 12) / Math.max(1, hi - lo) - 2);
      c.fillStyle = n.midi === 38 ? '#94a3b8' : '#00d4ff';
      c.fillRect(x, y - h / 2, w, h);
    });
    if (fxPlayStep >= 0) {
      const px = Math.max(0, Math.min(W, xOf(fxPlayStep)));
      c.fillStyle = '#ff3b3b';
      c.shadowColor = '#ff3b3b';
      c.shadowBlur = 8;
      c.fillRect(px - 1, 0, 2, H);
      c.shadowBlur = 0;
    }
  }
  function setFxPlayBtn(on) {
    const b = $('fxPlay');
    if (!b) return;
    b.classList.toggle('active', on);
    b.title = on ? 'Parar FX' : 'Escuchar el FX';
    b.setAttribute('aria-label', b.title);
    const ic = $('fxPlayIcon');
    if (ic) ic.textContent = on ? '■' : '▶';
  }
  function setFxLed(on) {
    const led = $('fxLed');
    if (!led) return;
    led.classList.toggle('yellow', on);
    led.classList.toggle('blink', on);
  }
  function stopFx() {
    fxPlaying = false;
    setFxPlayBtn(false);
    setFxLed(false);
    setDspLed(false);
    if (fxStopTimer) { clearTimeout(fxStopTimer); fxStopTimer = null; }
    if (fxRollTimer) { clearInterval(fxRollTimer); fxRollTimer = null; }
    drawFxRoll(-1);
    if (fxAudio) { fxAudio.close(); fxAudio = null; }
  }
  function playFx() {
    if (fxPlaying) { stopFx(); return; }
    stop(); // corta la melodía si estaba sonando
    startFx();
  }
  // v55: arranque del FX separado del toggle, para el Loop y para relanzar
  // en vivo cuando cambias curva, cifra, duración… mientras suena
  function startFx() {
    if (fxStopTimer) { clearTimeout(fxStopTimer); fxStopTimer = null; }
    if (fxRollTimer) { clearInterval(fxRollTimer); fxRollTimer = null; }
    if (fxAudio) { fxAudio.close(); fxAudio = null; }
    const fx = currentFx();
    fxAudio = new (window.AudioContext || window.webkitAudioContext)();
    if (fxAudio.state === 'suspended') fxAudio.resume();
    fxPlaying = true;
    setFxPlayBtn(true);
    setFxLed(true);
    setDspLed(true);
    const stepSec = 60 / fx.meta.bpm / 4;
    const t0 = fxAudio.currentTime + 0.1;
    fxPlayStep = 0;
    if (fxRollTimer) clearInterval(fxRollTimer);
    fxRollTimer = setInterval(() => {
      if (!fxAudio || !fxPlaying) return;
      drawFxRoll((fxAudio.currentTime - t0) / stepSec);
    }, 60);
    const master = fxAudio.createGain();
    master.gain.value = 0.5;
    master.connect(fxAudio.destination);
    if (fx.meta.drumsFx) {
      // redoble: ráfagas de ruido filtrado (caja), con el crescendo de las velocidades
      const noiseBuf = fxAudio.createBuffer(1, Math.floor(fxAudio.sampleRate * 0.3), fxAudio.sampleRate);
      const nd = noiseBuf.getChannelData(0);
      for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
      fx.notes.forEach((n) => {
        const t = t0 + n.start * stepSec;
        const src = fxAudio.createBufferSource();
        src.buffer = noiseBuf;
        const f = fxAudio.createBiquadFilter();
        f.type = 'highpass';
        f.frequency.value = 1400;
        const g = fxAudio.createGain();
        const v = Math.pow(n.vel / 127, 1.5) * 0.55; // v55: curva más notoria en la escucha
        g.gain.setValueAtTime(v, t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.1);
        src.connect(f); f.connect(g); g.connect(master);
        src.start(t); src.stop(t + 0.12);
      });
    } else {
      fx.notes.forEach((n) => {
        const t = t0 + n.start * stepSec;
        const d = Math.max(0.05, n.dur * stepSec);
        const osc = fxAudio.createOscillator();
        osc.type = 'sawtooth';
        const g = fxAudio.createGain();
        const v = Math.pow(n.vel / 127, 1.7) * 0.36; // v55: curva más notoria en la escucha
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(v, t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t + d);
        const filt = fxAudio.createBiquadFilter();
        filt.type = 'lowpass';
        filt.frequency.setValueAtTime(3500, t);
        filt.frequency.exponentialRampToValueAtTime(900, t + d);
        osc.connect(filt); filt.connect(g); g.connect(master);
        const f0 = noteFreq(n.midi);
        const myBends = (fx.bends || []).filter((b) => b.start >= n.start && b.start <= n.start + n.dur);
        if (myBends.length > 1) {
          // el barrido de pitch bend se oye en la escucha (como en el synth)
          const range = fx.meta.bendRange || 2;
          const freqAt = (val) => Math.max(20, f0 * Math.pow(2, (val / 8192) * range / 12));
          osc.frequency.setValueAtTime(freqAt(myBends[0].value), t);
          myBends.forEach((b) => osc.frequency.exponentialRampToValueAtTime(freqAt(b.value), t0 + b.start * stepSec));
        } else {
          osc.frequency.value = f0;
        }
        osc.start(t); osc.stop(t + d + 0.05);
      });
    }
    fxStopTimer = setTimeout(() => {
      if (!fxPlaying) return;
      if ($('fxLoop') && $('fxLoop').checked) startFx(); else stopFx();
    }, (fx.meta.totalSteps * stepSec + 0.4) * 1000);
  }
  // v55: si el FX está sonando, cualquier cambio (curva incluida) se oye al instante
  const fxRerun = () => { currentFx(); if (fxPlaying) startFx(); };
  $('fxType').addEventListener('change', () => {
    fxRerun();
    $('status').textContent = 'FX: ' + $('fxType').options[$('fxType').selectedIndex].text;
    setTimeout(() => $('status').textContent = '', 3000);
  });
  $('fxBars').addEventListener('change', fxRerun);
  ['fxDir', 'fxLfo', 'fxDur', 'fxRate', 'fxSpan', 'fxTune', 'fxOct'].forEach((id) => {
    $(id).addEventListener('change', fxRerun);
  });
  $('fxCurveK').addEventListener('change', fxRerun);

  // v55: restablecer todos los controles del panel FX a los valores por defecto
  function resetFx() {
    $('fxType').value = 'riser-escala';
    $('fxBars').value = '4';
    $('fxRate').value = '1/16';
    $('fxSpan').value = '3';
    $('fxTune').value = 'auto';
    $('fxOct').value = '0';
    $('fxDir').value = 'auto';
    $('fxLfo').value = 'no';
    $('fxDur').value = 'fija';
    $('fxCurveK').value = '70';
    drawKnob(knobs.fxKurve);
    $('fxPreset').value = '';
    currentFx();
    $('status').textContent = 'FX: controles restablecidos';
    setTimeout(() => $('status').textContent = '', 2500);
  }
  $('fxReset').addEventListener('click', resetFx);

  // v54: 20 presets de FX afinados — combos listos de un clic
  const FX_PRESETS = [
    { name: 'Riser épico 8 comp.', cfg: { fx: 'riser-escala', bars: 8, rate: '1/16', span: 4, curveK: 90, dir: 'subida', tune: 'escala', octShift: 0, lfo: 'no' } },
    { name: 'Pre-drop uplifting', cfg: { fx: 'riser-escala', bars: 4, rate: '1/16', span: 3, curveK: 95, dir: 'subida', tune: 'escala', octShift: 0, lfo: 'no' } },
    { name: 'Riser psy 2 comp.', cfg: { fx: 'riser-cromatico', bars: 2, rate: '1/32', span: 3, curveK: 85, dir: 'subida', tune: 'cromatico', octShift: 0, lfo: 'no' } },
    { name: 'Riser sobre voz +1', cfg: { fx: 'riser-cromatico', bars: 4, rate: '1/16', span: 2, curveK: 80, dir: 'subida', tune: 'cromatico', octShift: 1, lfo: 'no' } },
    { name: 'Brillo sobre voz +1', cfg: { fx: 'riser-cromatico', bars: 4, rate: '1/32', span: 1, curveK: 75, dir: 'subida', tune: 'cromatico', octShift: 1, lfo: 'no' } },
    { name: 'Downlifter 2 comp.', cfg: { fx: 'downlifter', bars: 2, rate: '1/16', span: 2, curveK: 70, dir: 'auto', tune: 'escala', octShift: 0, lfo: 'no' } },
    { name: 'Caída épica 4 comp.', cfg: { fx: 'downlifter', bars: 4, rate: '1/16', span: 3, curveK: 60, dir: 'auto', tune: 'escala', octShift: 0, lfo: 'no' } },
    { name: 'Glide cinemático 8', cfg: { fx: 'riser-escala', bars: 8, rate: 'glide', span: 3, curveK: 90, dir: 'subida', tune: 'escala', octShift: 0, lfo: 'no' } },
    { name: 'Bend etéreo 4 comp.', cfg: { fx: 'riser-bend', bars: 4, rate: '1/16', span: 2, curveK: 75, dir: 'subida', tune: 'escala', octShift: 0, lfo: 'no' } },
    { name: 'Sube-baja psy 4', cfg: { fx: 'riser-cromatico', bars: 4, rate: '1/32', span: 2, curveK: 85, dir: 'subida-bajada', tune: 'cromatico', octShift: 0, lfo: 'no' } },
    { name: 'Baja-sube tensión 4', cfg: { fx: 'riser-escala', bars: 4, rate: '1/16', span: 2, curveK: 80, dir: 'bajada-subida', tune: 'escala', octShift: 0, lfo: 'no' } },
    { name: 'Redoble clásico 4', cfg: { fx: 'redoble', bars: 4, rate: '1/16', span: 3, curveK: 70, dir: 'auto', tune: 'auto', octShift: 0, lfo: 'no' } },
    { name: 'Redoble rápido 2', cfg: { fx: 'redoble', bars: 2, rate: '1/32', span: 3, curveK: 70, dir: 'auto', tune: 'auto', octShift: 0, lfo: 'no' } },
    { name: 'Redoble anuncio 8', cfg: { fx: 'redoble', bars: 8, rate: '1/8', span: 3, curveK: 70, dir: 'auto', tune: 'auto', octShift: 0, lfo: 'no' } },
    { name: 'Sub drop 4 comp.', cfg: { fx: 'sub-drop', bars: 4, rate: '1/16', span: 3, curveK: 70, dir: 'auto', tune: 'auto', octShift: 0, lfo: 'no' } },
    { name: 'Impacto al drop', cfg: { fx: 'impacto', bars: 1, rate: '1/16', span: 3, curveK: 70, dir: 'auto', tune: 'auto', octShift: 0, lfo: 'no' } },
    { name: 'Stutter psy 2', cfg: { fx: 'stutter', bars: 2, rate: '1/16', span: 3, curveK: 70, dir: 'auto', tune: 'auto', octShift: 0, lfo: 'tri-1/16' } },
    { name: 'Sirena mákina 4', cfg: { fx: 'sirena', bars: 4, rate: '1/16', span: 3, curveK: 70, dir: 'auto', tune: 'auto', octShift: 0, lfo: 'tri-1/8' } },
    { name: 'Gate psytrance 4', cfg: { fx: 'riser-escala', bars: 4, rate: '1/16', span: 2, curveK: 50, dir: 'subida', tune: 'escala', octShift: 0, lfo: 'sq-1/16' } },
    { name: 'Swell vibrato 8', cfg: { fx: 'riser-escala', bars: 8, rate: 'glide', span: 2, curveK: 85, dir: 'subida', tune: 'escala', octShift: 0, lfo: 'tri-1/8' } },
  ];
  function applyFxPreset(i) {
    const p = FX_PRESETS[i];
    if (!p) return;
    $('fxType').value = p.cfg.fx;
    $('fxBars').value = String(p.cfg.bars);
    $('fxRate').value = p.cfg.rate;
    $('fxSpan').value = String(p.cfg.span);
    $('fxTune').value = p.cfg.tune;
    $('fxOct').value = String(p.cfg.octShift);
    $('fxDir').value = p.cfg.dir;
    $('fxLfo').value = p.cfg.lfo;
    $('fxDur').value = p.cfg.durramp || 'fija';
    $('fxCurveK').value = String(p.cfg.curveK);
    drawKnob(knobs.fxKurve);
    currentFx();
    $('status').textContent = '✓ Preset FX: ' + p.name;
    setTimeout(() => { if ($('status').textContent === '✓ Preset FX: ' + p.name) $('status').textContent = ''; }, 3500);
  }
  {
    const sel = $('fxPreset');
    FX_PRESETS.forEach((p, i) => {
      const o = document.createElement('option');
      o.value = String(i);
      o.textContent = p.name;
      sel.appendChild(o);
    });
    sel.addEventListener('change', () => {
      if (sel.value === '') return;
      applyFxPreset(+sel.value);
    });
  }
  $('fxPlay').addEventListener('click', playFx);
  $('fxDownload').addEventListener('click', () => {
    const fx = currentFx();
    const bytes = E.buildFxMidiFile(fx);
    const blob = new Blob([bytes], { type: 'audio/midi' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `trance-fx-${fx.meta.fx}-${fx.meta.bpm}bpm-${fx.meta.bars}bars-${Date.now()}.mid`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    $('status').textContent = '✓ FX exportado — arrástralo a Logic sobre la pista de un synth (Serum, Vital, Alchemy)';
    setTimeout(() => $('status').textContent = '', 5000);
  });
  currentFx(); // primer FX listo

  // ---------- Presets ----------
  function loadPresets() {
    try { return JSON.parse(localStorage.getItem(PRESET_KEY)) || {}; } catch (e) { return {}; }
  }
  function refreshPresetList() {
    const sel = $('presetList');
    sel.innerHTML = '<option value="">— Cargar preset —</option>';
    const g1 = document.createElement('optgroup');
    g1.label = 'Incluidos';
    BUILT_INS.forEach((p, i) => {
      const o = document.createElement('option');
      o.value = 'built:' + i; o.textContent = p.name;
      g1.appendChild(o);
    });
    sel.appendChild(g1);
    const user = loadPresets();
    const names = Object.keys(user).sort();
    if (names.length) {
      const g2 = document.createElement('optgroup');
      g2.label = 'Míos';
      names.forEach((name) => {
        const o = document.createElement('option');
        o.value = 'user:' + name; o.textContent = name;
        g2.appendChild(o);
      });
      sel.appendChild(g2);
    }
  }

  $('savePreset').addEventListener('click', () => {
    const name = $('presetName').value.trim();
    if (!name) { $('status').textContent = 'Escribe un nombre para el preset'; return; }
    const presets = loadPresets();
    presets[name] = opts();
    try {
      localStorage.setItem(PRESET_KEY, JSON.stringify(presets));
      refreshPresetList();
      $('presetList').value = 'user:' + name;
      $('status').textContent = `✓ Preset "${name}" guardado`;
    } catch (e) {
      $('status').textContent = 'No se pudo guardar (almacenamiento lleno)';
    }
    setTimeout(() => $('status').textContent = '', 3000);
  });

  $('presetList').addEventListener('change', () => {
    const val = $('presetList').value;
    if (!val) return;
    if (val.startsWith('built:')) {
      const p = BUILT_INS[+val.slice(6)];
      if (p) { applyOpts(p.o); generate(); }
    } else {
      const name = val.replace(/^user:/, '');
      const presets = loadPresets();
      if (presets[name]) { applyOpts(presets[name]); generate(); }
    }
  });

  $('deletePreset').addEventListener('click', () => {
    const val = $('presetList').value;
    if (!val || !val.startsWith('user:')) {
      $('status').textContent = 'Selecciona un preset tuyo para borrar (los incluidos no se borran)';
      setTimeout(() => $('status').textContent = '', 4000);
      return;
    }
    const name = val.slice(5);
    const presets = loadPresets();
    delete presets[name];
    localStorage.setItem(PRESET_KEY, JSON.stringify(presets));
    refreshPresetList();
    $('status').textContent = `Preset "${name}" borrado`;
    setTimeout(() => $('status').textContent = '', 3000);
  });

  $('copyLink').addEventListener('click', () => {
    const url = location.origin + location.pathname + '#' + encodeOpts(opts());
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).then(
        () => { $('status').textContent = '✓ Enlace copiado — compártelo'; },
        () => { window.prompt('Copia este enlace:', url); }
      );
    } else {
      window.prompt('Copia este enlace:', url);
    }
    setTimeout(() => $('status').textContent = '', 3000);
  });

  // ---------- MIDI externo (v27) ----------
  // v28: qué ritmo de la app representa a cada estilo al recolocar un MIDI importado
  const STYLE_GRID = {
    'uplifting-arp': 'sixteenths', 'psytrance': 'sixteenths', 'acid': 'sixteenths',
    'scale-run': 'sixteenths', 'scale-arp': 'sixteenths',
    'gate': 'syncopa', 'big-room': 'syncopa',
    'pluck-melody': 'eighths', 'progressive': 'eighths', 'cantadita': 'eighths',
    'sustained-lead': 'offbeat',
  };
  let lastImpOct = 0;
  function applyImpControl(id) {
    if (!imported) return;
    if (id === 'octave') {
      const delta = (+$('octave').value - lastImpOct) * 12;
      if (delta) imported.forEach((n) => { n.midi = Math.min(108, Math.max(21, n.midi + delta)); });
      lastImpOct = +$('octave').value;
    } else if (id === 'rhythm') {
      const r = $('rhythm').value;
      if (r !== 'auto') imported = E.regridMidi(imported, r);
    } else if (id === 'density') {
      imported = E.adjustMidiDensity(imported, +$('density').value / 100, +$('root').value, $('scale').value);
    } else if (id === 'sustain') {
      if ($('sustain').checked) imported = E.lengthenMidi(imported);
    } else if (id === 'scale' || id === 'root') {
      imported = E.varyMidi(imported, { seed: 1, rootPc: +$('root').value, scale: $('scale').value, fitScale: true, mutate: 0 });
    } else if (id === 'style') {
      const g = STYLE_GRID[$('style').value];
      if (g) imported = E.regridMidi(imported, g);
    }
  }
  let imported = null, importedBase = null, importedName = '';
  // v30: LED verde en el grupo "MIDI externo" cuando hay un MIDI cargado
  function syncMidiLed() {
    const led = $('midiLed');
    if (led) led.classList.toggle('on', !!(imported || importedBase));
  }
  $('midiFile').addEventListener('change', (e) => {
    const f = e.target.files[0];
    if (!f) return;
    const r = new FileReader();
    r.onload = () => {
      try {
        const parsed = E.parseMidi(new Uint8Array(r.result));
        const tr = parsed.tracks.find((t) => /lead/i.test(t.name)) || parsed.tracks.slice().sort((a, b) => b.notes.length - a.notes.length)[0];
        if (!tr) { $('status').textContent = 'Ese MIDI no tiene notas'; return; }
        importedBase = tr.notes;
        lastImpOct = +$('octave').value;
        importedName = f.name.replace(/\.(midi?|MIDI?)$/, '');
        if ($('midiFit').checked) {
          imported = E.varyMidi(importedBase, { seed: 1, rootPc: +$('root').value, scale: $('scale').value, fitScale: true, mutate: 0 });
        } else {
          imported = importedBase.map((n) => Object.assign({}, n));
        }
        if (parsed.bpm >= 60 && parsed.bpm <= 200) { $('bpm').value = parsed.bpm; $('bpmVal').textContent = parsed.bpm; }
        generate();
        $('midiOriginal').disabled = false;
        syncMidiLed();
        $('status').textContent = 'MIDI cargado: ' + importedName + ' (' + imported.length + ' notas) — variar, original, Generar/ semilla para volver al motor';
      } catch (err) {
        $('status').textContent = 'No se pudo leer ese archivo MIDI';
      }
    };
    r.readAsArrayBuffer(f);
  });
  $('midiVary').addEventListener('click', () => {
    if (!importedBase) { $('status').textContent = 'Carga primero un MIDI en la sección MIDI externo'; return; }
    imported = E.varyMidi(importedBase, { seed: +$('seed').value || 1, rootPc: +$('root').value, scale: $('scale').value, fitScale: true, mutate: 0.35, prog: currentProgDegs() });
    $('seed').value = (+$('seed').value || 1) + 1; // la siguiente  dará otra variación distinta
    generate();
    $('status').textContent = 'Variación del MIDI (' + importedName + ')';
  });
  $('midiOriginal').addEventListener('click', () => {
    if (!importedBase) return;
    imported = importedBase.map((n) => Object.assign({}, n));
    lastImpOct = +$('octave').value;
    generate();
    $('status').textContent = 'MIDI original restaurado';
  });

  // ---------- Chips de preset (v11) · agrupados por categoría (v42) ----------
  const PRESET_GROUPS = {
    clasicos: 'Clásicos que funcionan',
    explorar: 'Explorar / experimentar'
  };
  const presetGroupGrids = {};
  Object.entries(PRESET_GROUPS).forEach(([k, label]) => {
    const wrap = document.createElement('div');
    wrap.className = 'chipgroup';
    wrap.dataset.group = k;
    const cap = document.createElement('span');
    cap.className = 'chipgroup-label';
    cap.textContent = label;
    const grid = document.createElement('div');
    grid.className = 'chipgrid';
    wrap.appendChild(cap);
    wrap.appendChild(grid);
    $('presetChips').appendChild(wrap);
    presetGroupGrids[k] = grid;
  });
  BUILT_INS.forEach((p) => {
    const b = document.createElement('button');
    b.className = 'chip';
    b.textContent = p.name;
    b.addEventListener('click', () => {
      const seed = $('seed').value; // conserva tu semilla: el preset es un punto de partida, no un reset
      applyOpts(p.o);
      $('seed').value = seed;
      generate();
      $('status').textContent = '✓ Preset cargado: ' + p.name;
    });
    presetGroupGrids[p.g || 'clasicos'].appendChild(b);
  });

  // ---------- Pestañas de modo (v11) ----------
  function syncModeTabs() {
    document.querySelectorAll('#modeTabs .tabbtn').forEach((b) =>
      b.classList.toggle('active', b.dataset.mode === $('mode').value));
  }
  document.querySelectorAll('#modeTabs .tabbtn').forEach((b) => {
    b.addEventListener('click', () => {
      if ($('mode').value === b.dataset.mode) return;
      $('mode').value = b.dataset.mode;
      $('mode').dispatchEvent(new Event('change'));
    });
  });

  // cerrar el menú de exportar al pulsar una opción
  const exportMenu = $('exportMenu');
  exportMenu.querySelectorAll('button').forEach((b) =>
    b.addEventListener('click', () => { exportMenu.open = false; }));

  window.addEventListener('hashchange', () => {
    const o = decodeOpts(location.hash.replace(/^#/, ''));
    if (o) { applyOpts(o); generate(); }
  });

  // ---------- v32: pantalla de ayuda contextual ----------
  // Pasando el cursor por cualquier control, la pantalla inferior explica para qué sirve
  const HELP = {
    '#panelPresets': ['Punto de partida', 'Combos ya afinados (chips) y tus presets guardados. Empieza por aquí si no sabes por dónde: un clic y tienes una base que funciona.'],
    '#panelStudio': ['Estudio', 'El corazón de la app: tonalidad, escala, estilo, ritmo, MIDI externo, forma y azar.'],
    '#panelForm': ['Forma & progresión', 'Tonalidad, escala, compases y la progresión de acordes: 4 grados que se repiten. Cambia uno y la melodía se rehace encajando con el nuevo acorde al momento.'],
    '#panelChar': ['Carácter', 'El modo (Melodía, Escala o Coros), el estilo, el ritmo y la semilla que da personalidad a la melodía.'],
    '#panelMidi': ['MIDI externo', 'Carga, varía y recupera tu propio archivo .mid. El LED se enciende cuando hay un MIDI cargado.'],
    '#panelFx': ['FX: risers y efectos', 'Genera risers, redobles, sub drops, impactos, stutters y sirenas de mákina, todo en MIDI. Son las transiciones que metes justo antes del drop.'],
    '#fxType': ['Tipo de FX', 'Riser de escala (sube por la escala con crescendo), cromático (semitonos), continuo (barrido real de pitch bend de ±24 semitonos), downlifter (bajada), redoble de caja pre-drop, sub drop, impacto, stutter de 1/32 y sirena de mákina.'],
    '#fxBars': ['Duración del FX', 'De 1 a 64 compases (16, 32 y 64 incluidos). Más compases = FX más largo AL MISMO TEMPO y SIN repeticiones: el arpegio mantiene la cifra elegida y el tono asciende de forma continua durante todo el barrido. El clásico del uplifting: riser de 4 u 8 compases que remata justo al empezar el drop.'],
    '#fxDur': ['Rampa de duración', 'Cómo evoluciona la longitud de las notas del riser: Fija las mantiene iguales; Acelera las acorta progresivamente (sensación de velocidad y urgencia, como cuando las recortas a mano en Logic); Ralentiza las alarga (tensión que se frena). El pitch bend continuo (Glide) no se ve afectado.'],
    '#fxLed': ['LED del FX', 'Se enciende en amarillo parpadeante mientras suena el FX: así ves de un vistazo que el módulo de efectos está activo, incluso con la ventana en segundo plano.'],
    '#fxLoop': ['Loop del FX', 'Repite la escucha del efecto en bucle, como el Loop de la melodía. Así oyes al instante los cambios de curva, cifra, duración o dirección mientras ajustas — el FX se relanza con cada cambio.'],
    '#fxReset': ['Reset FX', 'Devuelve todos los controles del panel FX a su valor de fábrica: riser de escala, 4 compases, 1/16, 3 octavas, curva 70%, sin LFO ni rampa de duración. El Reset general de la app también lo ejecuta.'],
    '#fxPlay': ['Play del FX', 'Botón redondo de transporte: reproduce el efecto elegido con el BPM actual y pasa a cuadrado (stop) mientras suena. Doble función en un solo control.'],
    '#fxDownload': ['Descargar MIDI del FX', 'Exporta el efecto como .mid de 1 pista (con pitch bend incluido). Arrástralo a Logic sobre la pista de un synth y suena.'],
    '#fxPreset': ['Presets FX', '20 combos afinados listos: risers épicos y psy, riser sobre voz, downlifters, glide cinemático, sube-baja, redobles a tres cifras, sub drop, impacto, stutter, sirena mákina, gate psytrance y swell con vibrato. Al elegir uno se configuran curva, cifra, octavas, afinación, registro, dirección y LFO.'],
    '#fxCurveKnobWrap': ['Knob de curva', 'Forma del crescendo: a la izquierda (0%) el FX se dispara pronto; a la derecha (100%) aguanta callado y explota al final (la típica del drop). Afecta a risers, downlifter, redoble, stutter y sirena (el impacto y el sub drop son puntuales). Con el Loop activo se oye el cambio al instante mientras arrastras. Doble clic vuelve al 70%.'],
    '#fxDir': ['Dirección del barrido', 'Sube (riser clásico), baja (downlifter), sube y baja, o baja y sube — todo dentro de los mismos compases. En Auto el downlifter baja y el resto sube. Afecta a los 4 tipos de riser.'],
    '#fxLfo': ['LFO del FX', 'Modula el volumen del efecto: triangular = swell rítmico; cuadrada (Gate) = cortes secos, muy psytrance. En el glide con pitch bend se oye como vibrato.'],
    '#fxRate': ['Cifra del riser', 'Densidad real de notas: 1/8, 1/16 o 1/32 (16 notas por compás en 1/16, sea cual sea la duración). Alargar los compases no cambia el ritmo: solo sube el tono más despacio. Glide = una sola nota sostenida cuyo barrido lo hace el pitch bend (la más cinematográfica, estilo Anyma).'],
    '#fxSpan': ['Octavas del barrido', 'De 1 a 4 octavas que sube (o baja) el riser. 3-4 octavas para un pre-drop épico; 1-2 para transiciones sutiles.'],
    '#fxTune': ['Afinación del FX', 'Escala usa la tonalidad de la app; Cromático sube por semitonos, pensado para samples y voces (estilo Anyma) donde el tono exacto importa menos que la tensión.'],
    '#fxOct': ['Registro del FX', 'Baja (-1) o sube (+1) el registro del barrido. +1 en cromático para poner un riser encima de una voz sin taparla.'],
    '#fxRoll': ['Vista del FX', 'Mini piano roll del efecto: notas en cian, pitch bend en rojo y caja en gris. Se redibuja al cambiar cualquier control y el cabezal rojo avanza mientras escuchas el FX.'],
    '#presetMenu': ['Banco de presets', 'Abre el menú con los 12 puntos de partida agrupados en "Clásicos" y "Explorar". Un clic y la melodía se genera con ese combo.'],
    '#zoomMenu': ['Vista: zoom y pantalla completa', 'Amplía o reduce toda la interfaz (se recuerda entre sesiones), vuelve al 100% o ponla a pantalla completa.'],
    '.chip': ['Preset de punto de partida', 'Un combo completo (tonalidad, escala, estilo y progresión) afinado de antemano. Un clic y ya tienes base sobre la que ajustar.'],
    '#presetList': ['Cargar preset', 'Carga uno de tus presets guardados (se guardan en este navegador).'],
    '#copyLink': ['Copiar enlace', 'Copia una URL con tu configuración dentro: quien la abra verá exactamente tu melodía y tus ajustes.'],
    '#presetName': ['Nombre del preset', 'Escribe aquí el nombre con el que guardarás la configuración actual.'],
    '#savePreset': ['Guardar', 'Guarda la configuración actual como preset con el nombre escrito (queda guardado en este navegador).'],
    '#deletePreset': ['Borrar', 'Elimina el preset seleccionado en "Cargar preset".'],
    '#undo': ['Deshacer', 'Vuelve a la melodía anterior. Guarda los últimos cambios del piano roll y generaciones.'],
    '.tabbtn[data-mode="melody"]': ['Modo Melodía', 'Generación libre de melodías con todos los estilos y opciones a la vista.'],
    '.tabbtn[data-mode="scale"]': ['Modo Escala', 'Trabaja sobre la escala: corridas nota por nota, arpegios, subidas y bajadas controladas por la semilla.'],
    '.tabbtn[data-mode="coros"]': ['Modo Coros', 'Genera coros SATB (soprano, contralto, tenor, bajo) siguiendo la armonía, con escucha y export a MIDI y WAV.'],
    '#figure': ['Figura / cifra', 'En modo escala elige qué figura generar (corrida, arpegio, figuras puras...). En los otros modos queda desactivado.'],
    '#root': ['Tonalidad', 'La nota raíz de la escala. A (La) menor es el estándar del trance; cámbiala para adaptarte a tu proyecto.'],
    '#scale': ['Escala', 'El modo musical: menor natural (trance clásico), menor armónica/menor, y las árabes (Hijaz y compañía) para ese toque psytrance oriental.'],
    '#octave': ['Octava', 'Registro de la melodía. Por defecto +1: lead de trance con centro en la octava 5 (como tus referencias). 0 y -1 para sonidos más graves.'],
    '#style': ['Estilo', 'Cómo se genera la melodía: pluck melódico, uplifting, gate, psytrance, ácido 303, cantadita mákina... cada uno tiene su rejilla y carácter.'],
    '#rhythm': ['Ritmo', 'Patrón rítmico concreto (corcheas, semicorcheas, offbeat...). En Auto cada estilo usa su ritmo natural.'],
    '#leadSlide': ['Slide del lead', 'Portamento entre notas (las notas "se deslizan"). El ácido 303 lo lleva de serie; en los demás estilos es opcional.'],
    '#sustain': ['Notas largas (sostenido)', 'Estira las duraciones estilo "lead sostenido" en cualquier ritmo. Ideal para breaks y melodías épicas.'],
    '#midiFile': ['MIDI externo', 'Carga un archivo .mid de tu disco: se dibuja en el piano roll y puedes editarlo, variarlo y exportarlo con acordes de la progresión.'],
    '#midiFit': ['Encajar a la escala', 'Al cargar el MIDI, mueve las notas fuera de escala para que encajen con la tonalidad elegida.'],
    '#midiVary': ['Variación del MIDI', 'Crea una variación de tu MIDI: encaja a la armonía del compás y muta algunas notas con la semilla. Cada clic da una variación distinta.'],
    '#midiOriginal': ['Original', 'Recupera tu MIDI tal cual lo cargaste, sin variaciones ni cambios.'],
    '#bars': ['Compases', 'Duración de la melodía: 4, 8, 16 o "Canción" (40 compases con intro, build, drop, break y outro).'],
    '#includeChords': ['Incluir acordes', 'Añade al MIDI las pistas de pad (acordes) y bajo siguiendo la progresión. El lead siempre se exporta.'],
    '#section': ['Parte del track', 'Genera solo una sección concreta (intro, build, drop...) con su densidad e intensidad características.'],
    '#includeDrums': ['Batería en el MIDI', 'Añade una pista de batería (bombo, hats, clap) al MIDI exportado.'],
    '#choirTone': ['Voz de coro', 'El color del coro en la escucha y en el WAV: angelical (aah), infantil (agudo y brillante) o gregoriano (grave).'],
    '#seed': ['Semilla', 'El número del que nace la melodía: la misma semilla con la misma configuración da siempre la misma melodía.'],
    '#randSeed': ['Semilla aleatoria', 'Pulsa el dado: cambia la semilla al azar y genera una melodía nueva al instante.'],
    '#dspLed': ['DSP activo', 'LED de actividad del motor: se ilumina en verde mientras suena la melodía y parpadea al generar una nueva.'],
    '#bpmKnobWrap': ['Knob BPM', 'Tempo del track. Arrastra verticalmente sobre el knob; doble clic lo devuelve a 138.'],
    '#densKnobWrap': ['Knob Densidad', 'Cuántas notas lleva la melodía: a la izquierda minimal, a la derecha rellenona. Los tiempos fuertes nunca desaparecen. Doble clic lo devuelve al 70%.'],
    '#progPreset': ['Plantilla de progresión', 'Progresiones de 4 grados ya hechas (i–VI–III–VII, etc.). "Personalizada" te deja elegir grado a grado.'],
    '.progDeg': ['Grado del compás', 'El acorde de ese compás. Melodía y bajo se reencajan al acorde al momento.'],
    '#gen': ['Generar melodía', 'Crea una melodía nueva con la configuración actual. Con otra semilla, melodía distinta: pulsa tantas veces como quieras.'],
    '#resetAll': ['Reset', 'Vuelve a la configuración de fábrica: limpia el MIDI cargado, los ajustes y genera de nuevo desde cero.'],
    '#surprise': ['Sorpréndeme', 'Combo afinado al azar: estilo, escala y progresión que funcionan bien juntos. Ideal para descubrir sonidos nuevos.'],
    '#play': ['▶ Reproducir / ■ Parar', 'Botón redondo de transporte: escucha la melodía con el sinte integrado. El icono pasa a cuadrado (stop) mientras suena.'],
    '#drumPlayback': ['Batería en la escucha', 'Oye la batería (bombo, hats y palmas) mientras suena la melodía, tengas o no "Batería en el MIDI" marcado: esa casilla decide solo si la batería va al archivo exportado.'],
    '#loop': ['Loop', 'Repite la escucha en bucle: así oyes al instante los cambios de knobs y opciones mientras ajustas.'],
    '#exportMenu': ['Exportar', 'Abre el menú con todas las exportaciones: MIDI completo, solo lead, solo acordes, variaciones, batería y coros WAV.'],
    '#export': ['MIDI completo', 'Descarga el .mid con lead + acordes + bajo (y batería si la activaste). Arrástralo directo a Logic Pro.'],
    '#exportLead': ['Solo lead', 'Descarga un .mid únicamente con la melodía, sin acordes ni bajo.'],
    '#exportChords': ['Solo acordes', 'Descarga un .mid con los pads y el bajo, sin lead.'],
    '#exportVariations': ['4 variaciones', 'Descarga 4 MIDIs: la melodía tal cual y 3 transformaciones suyas (espejo: contorno invertido; contratiempo: entra 2 pasos tarde; arco: la segunda mitad sube una octava). Mismo motivo, distinto aire.'],
    '#exportDrums': ['Solo batería', 'Descarga un .mid con la batería generada para mezclarla aparte en tu DAW.'],
    '#exportWav': ['Coros WAV', 'Renderiza el coro SATB a audio WAV para arrastrarlo a Logic como sample.'],
    '#exportBatch': ['Lote', 'Descarga de golpe varios MIDIs distintos con la configuración actual: perfecto para tener material donde elegir.'],
    '#batchCount': ['Cuántos en el lote', 'Número de MIDIs que genera el lote (5, 10 o 20).'],
    '#roll': ['Piano roll', 'Edita la melodía a mano: clic crea una nota, arrastrar la mueve, el borde derecho la alarga, clic derecho la borra y Ctrl+Z deshace.'],
    '#privateMode': ['Modo privado', 'Márcalo en TU equipo para que tus pruebas no suban el contador: tus visitas no cuentan, pero seguirás viendo el número. Se recuerda entre sesiones.'],
  };

  function initHelp() {
    for (const [sel, pair] of Object.entries(HELP)) {
      let els = [];
      try { els = document.querySelectorAll(sel); } catch (e) { continue; }
      els.forEach((el) => {
        el.setAttribute('data-help-title', pair[0]);
        el.setAttribute('data-help', pair[1]);
      });
    }
    const scr = $('helpScreen'), tt = $('helpTitle'), tx = $('helpText');
    if (!scr || !tt || !tx) return;
    const def = [tt.textContent, tx.textContent];
    const show = (el) => {
      const t = el.getAttribute('data-help-title');
      if (!t) return;
      tt.textContent = t;
      tx.textContent = el.getAttribute('data-help') || '';
      scr.classList.add('active');
    };
    const reset = () => { tt.textContent = def[0]; tx.textContent = def[1]; scr.classList.remove('active'); };
    document.addEventListener('mouseover', (e) => {
      const el = e.target && e.target.closest ? e.target.closest('[data-help]') : null;
      if (el) show(el); else reset();
    });
    document.addEventListener('focusin', (e) => {
      const el = e.target && e.target.closest ? e.target.closest('[data-help]') : null;
      if (el) show(el);
    });
  }

  // ---------- v37: contador de visitas — imagen de dígitos planos al contar (vía 100% fiable); vista sin contar vía API ----------
  function setupVisitorCounter() {
    const BASE = 'https://count.getloli.com/get/@trance-generator-bambybpm';
    const API = 'https://count.getloli.com/api/stats/series/trance-generator-bambybpm';
    const chk = $('privateMode');
    const wrap = $('counterWrap');
    const img = $('visitCounter');

    function vistaSinContar() { // muestra el número fijo vía API (num=) sin incrementar; si falla, queda oculto
      if (!img || typeof fetch !== 'function') return;
      fetch(API).then((r) => r.json()).then((d) => {
        if (d && typeof d.total === 'number' && d.total > 0) {
          img.src = BASE + '?theme=3d-num&padding=0&num=' + d.total + '&s=' + Date.now();
          if (wrap) wrap.style.display = 'inline';
        }
      }).catch(() => {});
    }
    function contarYMostrar() { // primera carga de la sesión: cuenta 1 y muestra el número nuevo
      if (!img) return;
      if (wrap) wrap.style.display = 'inline';
      img.src = BASE + '?theme=3d-num&padding=0';
    }

    let priv = false;
    try { priv = localStorage.getItem('tg-private') === '1'; } catch (e) {}
    if (chk) {
      chk.checked = priv;
      chk.addEventListener('change', () => {
        try { localStorage.setItem('tg-private', chk.checked ? '1' : '0'); } catch (e) {}
        $('status').textContent = chk.checked ? '\uD83E\uDD2B Modo privado: tus visitas no cuentan' : '\uD83D\uDC65 Modo público: contando tus visitas';
        setTimeout(() => { if (!$('status').textContent.startsWith('\u2139')) $('status').textContent = ''; }, 3000);
        if (chk.checked) { if (wrap) wrap.style.display = 'none'; vistaSinContar(); }
        else contarYMostrar();
      });
    }
    // solo cuenta/muestra en la web pública (nunca en local o pruebas)
    if (location.hostname !== 'bambybpm.github.io') return;
    let counted = false;
    try { counted = !!sessionStorage.getItem('tg-counted'); } catch (e) {}
    if (priv || counted) { vistaSinContar(); return; }
    // máximo un conteo por sesión de navegador (recargar no infla el número)
    try { sessionStorage.setItem('tg-counted', '1'); } catch (e) {}
    contarYMostrar();
  }

  // ---------- v43: menú de vista — zoom + pantalla completa ----------
  function setupViewMenu() {
    const menu = $('zoomMenu');
    if (!menu) return;
    let z = 100;
    try { z = parseInt(localStorage.getItem('tg-zoom'), 10) || 100; } catch (e) {}
    const apply = () => {
      try { document.body.style.zoom = z === 100 ? '' : String(z / 100); } catch (e) {}
      try { localStorage.setItem('tg-zoom', String(z)); } catch (e) {}
    };
    apply();
    const step = (d) => {
      z = Math.max(60, Math.min(160, z + d));
      apply();
      menu.open = false;
      $('status').textContent = 'Zoom: ' + z + '%';
      setTimeout(() => { if (!$('status').textContent.startsWith('\u2139')) $('status').textContent = ''; }, 3000);
    };
    $('zoomIn').addEventListener('click', () => step(10));
    $('zoomOut').addEventListener('click', () => step(-10));
    $('zoomReset').addEventListener('click', () => {
      z = 100; apply(); menu.open = false;
      $('status').textContent = 'Zoom ajustado al 100%';
      setTimeout(() => { if (!$('status').textContent.startsWith('\u2139')) $('status').textContent = ''; }, 3000);
    });
    $('zoomFull').addEventListener('click', () => {
      menu.open = false;
      const d = document.documentElement;
      if (!document.fullscreenElement) { if (d.requestFullscreen) d.requestFullscreen().catch(() => {}); }
      else if (document.exitFullscreen) document.exitFullscreen();
    });
  }

  // ---------- Arranque ----------
  initHelp();
  setupViewMenu();
  setupVisitorCounter();
  loadInitial();
  syncChordCells();
  refreshPresetList();
  generate();
  // indicador de versión: si no pone v8, el navegador tiene una copia vieja en caché
  $('status').textContent = '✓ v57 cargada';
  setTimeout(() => { if (!$('status').textContent.startsWith('ℹ')) $('status').textContent = ''; }, 3000);
})();
