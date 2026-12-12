# Trance Melody Generator

App web independiente (sin instalación) para generar melodías trance y exportarlas a **MIDI**, listas para arrastrar a **Logic Pro**, Ableton, FL Studio o cualquier DAW. Incluye también una versión para el plugin **Scripter** de Logic (integración en tiempo real sin compilar nada).

## Cómo usar la web

1. Abre **https://bambybpm.github.io/trance-generator** (o descarga el repo: botón **<> Code** → **Download ZIP**, descomprime y abre `index.html` en Chrome)
2. Pulsa **⚡ Generar melodía**
3. **▶ Reproducir** para escucharla en el navegador
4. **⬇ Exportar MIDI** descarga el `.mid` → arrástralo a tu DAW

## Qué genera

Las melodías **no son aleatorias**: se construyen con estructura musical real:

- **Forma de frase A – A' – B – resolución** (motivo, variación, contraste, cierre) — la estructura pregunta-respuesta que hace que una melodía "enganche"
- **Notas de acorde en tiempos fuertes** y notas de paso en los débiles
- **Saltos melódicos que se resuelven** por grado conjunto en la dirección opuesta
- **Arco de tensión** a lo largo de la sección y **final resuelto a la tónica**
- La **semilla** hace cada melodía reproducible: la misma semilla produce siempre la misma melodía

### Estilos
Uplifting arpegio · Pluck melódico · Lead sostenido · Trance gate · Big room · Psytrance · Progressive · **Escala corrida (nota por nota)** · **Arpegio de escala** · **Ácido (303)** · **Cantadita (mákina)**

El estilo **Ácido (303)** genera riffs tipo TB-303 con acentos decididos por la semilla (nunca random: la misma semilla reproduce siempre el mismo riff), saltos de octava ocasionales y un patrón que evoluciona compás a compás. El MIDI exportado incluye **CC 65 + CC 5 (portamento)** para que Vital, Serum 2 o Spire hagan el *slide* característico: carga un preset de ácido con glide 40-60 ms y modo mono.

La casilla **"Notas largas (sostenido)"** (grupo Carácter) aplica el alargado del Lead sostenido a **cualquier estilo**: las notas se estiran (hasta 8 pasos en el primer tiempo del compás, 4 en el resto). Solo alarga, nunca acorta (fix v24) — ideal para melodías flotantes con reverb y delay. Los chips ⭐ de presets conservan tu semilla actual y avisan en el panel de estado.

El estilo **Cantadita (mákina)** genera frases melódicas con sílabas y respiros, como las cantadas de la mákina. Cada grupo de sílabas arranca en un tiempo fuerte del compás y las notas no invaden la frase siguiente (v26): la frase canta clavada al bombo. El groove es el de siempre (sílabas de 2, a veces 3 pasos, como en la v17 — restaurado en la v30 con el anclaje de compás intacto). Y para volver a generar melodías del motor tras cargar un MIDI, basta con pulsar **Generar** o 🎲 (no hace falta resetear). La **densidad** no toca la frase hasta el 75% (la frase cantada clásica, la que engancha); por encima, la rellena con notas de paso en semicorcheas y respiros más cortos (de aireada a rellenona). El **slide (portamento)** es opcional con la casilla "Slide del lead" — por defecto está desactivada, y el estilo **Ácido (303)** sigue llevando siempre su slide de serie.

Los estilos melódicos (Pluck, Lead sostenido, Progressive, Big room) usan un **motor de motivos**: componen una frase corta y la repiten transportada al acorde siguiente (secuencia), con una sola nota de variación, contraste de registro en la sección B y resolución final. Así las melodías enganchan en vez de sonar aleatorias.

### Ritmos predefinidos
Además del modo Auto: Corcheas · Semicorcheas · Síncopa · Contratiempo. Desde v21 el selector afecta a **todos los estilos** (antes solo a Pluck, Lead sostenido y Progressive); con **Auto** cada estilo conserva su ritmo característico.

### MIDI externo (v27)
Carga cualquier `.mid` en la sección **📂 MIDI externo** y la app lo usa como melodía: se dibuja en el piano roll (editable), suena en la escucha, se exporta con acordes de la progresión actual y respeta el BPM del archivo. Con **🎲 Variación del MIDI** generas combinaciones a partir de él (encaja las notas a la escala y a la armonía del compás, y muta algunas con la semilla — cada clic da una variación distinta) y **↺ Original** recupera el MIDI tal cual. Los controles actúan sobre tu MIDI al momento (v28): el **knob de octava** lo transpone, el **selector de Ritmo** recoloca las notas en ese patrón, la **densidad** lo rellena (75%+) o lo adelgaza (50%-), **Notas largas** lo estira, y **cambiar de Estilo o de Escala** reencaja la melodía al momento (cada estilo tiene su rejilla: Ácido = semicorcheas, Gate = síncopa…). El botón ↺ de fábrica también lo limpia.

### Presets incluidos
Combinaciones afinadas listas para usar como **chips** en la parte superior (un clic y listo): Uplifting clásico 138, Psytrance Hijaz 145, Escala corrida, Arpegio de escala, Progressive hipnótico, Lead sostenido emotivo, Canción uplifting completa, Gate psicodélico Hijazkar, Impro sobre escala, **Ácido oscuro (Frigio 145)** y **Raga nocturno (Bhairavi)**

### Coros (SATB + WAV)
La pestaña **👥 Coros** toma tu melodía del motor y añade **Contralto, Tenor y Bajo**
(cada uno en su registro real de coro, siguiendo el acorde de cada compás). El MIDI se
exporta con **4 pistas separadas** (Choir S/A/T/B) listas para arrastrar a librerías de
coro en Kontakt o Alchemy. El botón **⬇ Coros WAV** genera audio real con **síntesis de
formantes**: Angelical (aah), Infantil (brillante) y Gregoriano/oscuro (ooh), con vibrato
y ligera desafinación por voz. El bombo también suena en la previsualización (casilla 🥁
para mutearlo).

### Partes del track (Intro · Build · Drop · Break · Outro)
En el grupo 🧩 Forma elige **Parte del track** y el motor genera solo esa sección,
con el carácter real de esa parte: la Intro suena baja y suave, el Build sube de octava
con un redoble final, el Drop pega fuerte y el Break respira sin bombo. Cada sección
lleva su **batería generativa** (bombo four-on-floor, hats a contratiempo, palmas) en una
pista MIDI en el canal 10, lista para sustituir por tu kit favorito. También puedes añadir
la batería a cualquier melodía con la casilla "Batería en el MIDI" y exportarla sola con
"⬇ Solo batería".

### Modo canción (40 compases)
Selecciona **Canción (40)** en compases y el motor construye una estructura completa:
**Intro – Build – Drop – Break – Build 2 – Drop 2**, con cambios de octava,
densidad e intensidad por sección — lista para producir encima.

### Escalas
Menor natural · Menor armónica · Frigio · Dórico · Mayor · **Hijaz (árabe)** · **Hijazkar (árabe)** · **Nawa Athar (árabe)** · **Bhairavi (india)** · **Todi (india)** · **Marva (india)** · **Húngara menor (oscura)** · **Bizancio (doble armónica)** · **Persa (oscura)** · **Saba (árabe)**

### Modo escala

Selecciona la pestaña **🎼 Escala** y elige figura:

- **Subir / Bajar / Subir y bajar** — la escala pura nota por nota, en corcheas
- **Arpegio** — 1-3-5-8-5-3 sobre la tónica
- **Variación (ciclo de 4 compases)** — subir, bajar, arpegio y remate con la octava sostenida, alternando compás a compás
- **Impro (varía con la semilla)** — paseo improvisado por la escala con giros de dirección, saltos de octava y matices de velocidad; cada semilla crea una improvisación distinta

> Nota: Subir, Bajar, Subir y bajar y Arpegio son ejercicios fijos por diseño (siempre dibujan lo mismo, la semilla no los cambia). La web te lo avisa en pantalla. Usa **Impro** o **Variación** cuando quieras que la semilla cree variaciones sobre la escala.

Ideal para ensayar la escala, practicar o crear intro/rolls a partir de ella.

## Funciones

| Función | Detalle |
|---|---|
| Progresión de acordes | Plantillas (clásica, épica, emocional...) o personalizada, grado a grado |
| Editor de piano roll | Clic para crear, arrastrar para mover, borde derecho para alargar, clic derecho para borrar, Ctrl+Z deshacer |
| Presets | Guarda configuraciones con nombre y compártelas con enlaces (la URL codifica todo) |
| Acordes | Pista de pad + bajo siguiendo la progresión (activable) |
| Cabeza de reproducción | Línea que recorre el piano roll durante la reproducción y resalta las notas que suenan |
| Modo escala | La escala pura: subir, bajar, subir-bajar, arpegio o ciclo de variaciones |
| Stems separados | Exporta solo el lead o solo los acordes, cada uno en su `.mid` |
| Variaciones | 4 MIDI de golpe: original, aguda, suave y gate — misma melodía, distintos papeles (lead, respuesta...) |
| Exportar lote | Genera y descarga 5, 10 o 20 melodías distintas de una vez con tu configuración actual |
| Controles | Tonalidad, escala, estilo, compases (4/8/16), octava, BPM 120–150, densidad, semilla — la densidad afecta a todos los estilos (v30) |

### Contador de visitas + modo privado (v32 · mejorado en v39)
En el pie de página aparece un **contador de visitas** para saber cuánta gente ha probado la web. Reglas:
- Números **planos y discretos** (v37/v38): dígitos simples a tamaño de texto, sin dibujos (bug de visibilidad corregido en v38). Si el servicio no responde, no se muestra.
- Solo cuenta en la web pública (`bambybpm.github.io`) — en archivos locales o pruebas no cuenta nada.
- Cuenta **1 visita por sesión** de navegador: recargar la página no infla el número.
- **Modo privado 🤫**: marca la casilla "modo privado" y **tus visitas dejan de contar** (se guarda entre sesiones; déjala marcada en tu iMac). El contador **sigue visible** — ves cuánta gente lo usa, pero tú no sumas. Aviso: "🤫 Modo privado: tus visitas no cuentan".

### Pantalla de ayuda contextual (v32)
En la parte inferior hay una **pantalla tipo LCD** con la etiqueta "❔ AYUDA": pasa el cursor (o navega con Tab) sobre cualquier botón, knob o sección y la pantalla muestra **para qué sirve y cómo se usa**. Al salir, vuelve al mensaje de bienvenida. Es un manual integrado — incluso para quien ya conoce la app.

### Melodías con más emoción (v31)
Los estilos de arpegio (*Uplifting arpegio*, *Trance gate*, *Psytrance*) ya no rotan 3 notas de acorde (efecto "morse"): ahora usan el **motor de motivos** — contorno con arco de tensión que sube y remata, notas de paso en los pulsos débiles, anclaje armónico en el primer pulso de cada tiempo, y la frase B invierte el arco. Además, *Trance gate* ya no se queda mudo en los compases impares (bug), y *Psytrance* conserva su galope con stab de octava.

### Interfaz horizontal + LEDs (v30)
Layout en dos columnas para aprovechar la pantalla en horizontal (menos scroll vertical; en pantallas estrechas vuelve a apilarse solo). **LEDs de estado**: cada casilla activa se ilumina en verde, el grupo MIDI externo enciende su LED cuando hay un `.mid` cargado y el botón Reproducir se pone rojo mientras suena.

### Densidad en todos los estilos (v30)
El knob de **densidad** ahora controla el relleno en los 11 estilos: en *Uplifting arpegio*, *Psytrance*, *Trance gate* y *Ácido (303)* se caen las notas débiles (semicorcheas y contratiempos) cuando lo bajas, y los tiempos fuertes nunca desaparecen. La cantadita mantiene su frase clásica bajo el 75% y se rellena por encima.

### Interfaz hardware "TranceGen MK-II" (v40 · compactada en v41 · piano roll y presets pulidos en v42 · menús en v43 · pulido visual en v44 · detalles Stitch en v45 · musicalidad en v46 · ritmo y canción afinados en v47 · motor afinado a tus referencias en v48 · ritmo Auto denso y frases cohesionadas en v49 · sección de FX (risers y efectos) en v50)
Rediseño visual completo con estética de hardware físico, generado con Google Stitch e integrado sin tocar el motor: chasis oscuro con texturas y tornillos, paneles en rack de dos columnas, botones táctiles 3D, LEDs cian/verde, botón de reproducción rojo tipo píldora y **pantalla LCD fija inferior** que mantiene la ayuda contextual (y los mensajes de estado, como "✓ v41 cargada"). El resumen de la melodía (compases, notas, BPM, id) vive en la ventanilla **PARCHE** de la cabecera. Todos los controles y funciones se conservan con sus mismos identificadores; el botón Reproducir cambia a icono ■/▶ sin recargar la página.

En **v41** se compacta todo para caber en una sola pantalla sin scroll vertical: knobs rediseñados al estilo Stitch (bisel + tapa con brillo + pilón de lectura), presets como tarjetas compactas en 3 columnas, progresión en una fila de 4 grados y "MIDI externo" como franja horizontal bajo el Estudio.

En **v42**: el piano roll se dibuja con el look del diseño (filas de nota con franjas alternas, rejilla de pasos, números de compás C1–C8, notas redondeadas con degradado y brillo, carril de acordes hundido y cabezal de reproducción rojo con halo) y los presets se organizan en dos grupos con rótulo ("Clásicos que funcionan" y "Explorar / experimentar") en vez de ir todos amontonados.

En **v43**: los presets se apilan en un **menú desplegable "Banco de presets"** (con sus dos categorías dentro, chips con LED cian en vez de estrellitas) y se añade un menú **Vista** en la cabecera con **zoom** (ampliar/reducir/ajustar al 100%, se recuerda entre sesiones) y **pantalla completa**.

En **v44** (pulido visual): **tipografía unificada a una sola fuente** (Roboto Condensed, la de los botones, en toda la interfaz incluida la LCD), **eliminados todos los emojis decorativos** tipo WhatsApp (sustituidos por LEDs cian o texto limpio, también en la ayuda de la LCD), las casillas marcadas pasan de verde chillón a **cian**, el LED del chip de preset ya no pisa la primera letra, los botones de pestaña dejan de ser ovalados, el desplegable **Exportar** y el **input de importar MIDI** adoptan el mismo estilo hardware que el resto de botones.

En **v45** (detalles del diseño Stitch): los **chips de preset** dejan de cortar el texto con "..." (ahora envuelve en dos líneas) y su LED pasa a la esquina derecha como en las tarjetas del diseño; el botón de semilla aleatoria recupera el **icono de dado** de Material Symbols (el mismo del diseño); las casillas se convierten en **LEDs rojos estilo hardware** (apagado/encendido, checkbox nativo oculto); y el LED **"DSP activo"** de la cabecera ahora es funcional: se ilumina en verde mientras suena la melodía y parpadea al generar una nueva.

En **v46** (musicalidad, mejoras del motor):

- **Arranques variados**: las frases ya no comienzan siempre en la tónica — según la semilla empiezan en la 3ª o la 5ª del acorde (y el remate final alterna tónica y quinta).
- **El motivo evoluciona de verdad**: la frase Avar muta entre 1 y 3 notas débiles (a veces con destello de octava) y la cadencia de cierre tiene dos formas posibles.
- **Contorno reconocible siempre**: corregido el voice leading — el compás 2 y los segmentos transportados mueven el motivo entero por octavas (antes se plegaba nota a nota y volteaba la dirección de las melodías).
- **4 variaciones de verdad**: el botón de variaciones ahora exporta la melodía actual y 3 transformaciones suyas — **espejo** (contorno invertido), **contratiempo** (entra 2 pasos tarde) y **arco** (la segunda mitad sube una octava). Mismo motivo, mismo groove de acordes, distinto aire.

En **v47** (ritmo y canción afinados):

- **Ritmo Auto determinista**: los huecos del ritmo automático ya no caen al azar en cada nota — se eligen posiciones fijas por frase y el mismo groove se repite en todos los compases (la densidad decide cuántos huecos hay). Nada de efecto morse.
- **Canción completa de verdad**: la estructura de 40 compases se construye ahora sobre una base de 32 compases, así que Intro, Build, Drop, Break y Drop 2 presentan **material distinto** en cada sección (antes el Drop repetía la Intro y parecía que la canción se acortaba).
- **Batería siempre en la escucha**: la batería suena siempre al reproducir; la casilla (renombrada a **"Batería en la escucha"**) decide solo si se incluye al exportar el MIDI.
- **Anillo de foco solo con teclado**: el marco del LED rojo de las casillas ya solo aparece al navegar con el teclado, no al hacer clic.

En **v48** (motor afinado a tus referencias): se analizaron nota a nota 4 melodías WAV y 4 capturas de piano roll del usuario, y el generador se reescribió para producir esa "huella melódica":

- **Registro de lead de trance**: la melodía se genera por defecto con centro en la **octava 5** (select de Octava en +1), en una ventana de 3 octavas que deja sitio a los saltos. Antes vivía una octava más abajo y todo sonaba "en el mismo sitio".
- **Gate corto**: las semicorcheas y corcheas duran ~70% y la frase respira (como en las referencias); las notas largas se reservan al remate de frase y al cierre. La casilla "Notas largas" sigue alargando todo si la quieres.
- **4 arquetipos de frase**: la semilla elige el ADN melódico de cada canción — **secuencia** (motivo transportado al acorde siguiente), **arco de octava** (la segunda mitad salta arriba), **llamada y respuesta** (el compás 2 responde una octava arriba) y **ostinato** (celda hipnótica de tonos del acorde con destello de octava). Cada generación suena a OTRO tema, no al mismo retocado. El arquetipo se muestra en la línea de PARCHE.
- **Importar/exportar MIDI fiel**: el parseador conserva duraciones finas (décimas de paso) y ordena las notas por inicio, de modo que un archivo exportado y vuelto a importar es idéntico.

En **v50** (sección de FX): nuevo panel **FX** para generar efectos de transición en MIDI, listos para arrastrar a Logic sobre un synth (Serum, Vital, Alchemy):

- **9 efectos**: riser de escala (sube por la escala con crescendo), riser cromático (semitonos), riser continuo con **pitch bend real de ±24 semitonos** (el rango se escribe como RPN en el propio archivo .mid), downlifter, redoble de caja con crescendo y aceleración final a 1/32 (en el canal 10 de batería), sub drop, impacto/hit, stutter de 1/32 y sirena de mákina con vibrato.
- **Duración de 1 a 8 compases** y BPM de la app. La semilla del panel de Carácter hace que cada FX sea ligeramente distinto y determinista.
- **Escucha en el navegador** (incluido el barrido de pitch bend) y descarga de un .mid de 1 pista con nombre "FX: ...".

En **v57** (riser largo = subida continua, sin repeticiones):

- Corrige la v56: en lugar de ciclar el barrido (que se oía como repetición a partir de 4-8 compases), el riser mantiene la densidad de la cifra y el tono **asciende una sola vez, continuo, sobre toda la duración**. Un riser de 16 compases a 1/16 lleva 16 notas por compás y el tono sube más despacio — más largo, mismo ritmo, sin reinicios audibles.
- La cifra (1/8, 1/16, 1/32) sigue marcando la densidad real: 1/32 = doble de notas que 1/16 en cualquier duración.
- La dirección del barrido (sube-baja, baja-sube) conserva su forma sobre el conjunto del FX.

En **v56** (risers a tempo constante):

En **v55** (transporte pro y curva que se oye):

- **Loop del FX**: nuevo checkbox que repite la escucha del efecto en bucle, como el Loop de la melodía — y como los cambios de controles relanzan el FX al instante, ya oyes la curva, la cifra o la duración mientras los ajustas.
- **Respuesta en vivo de la curva**: si el FX está sonando, mover el knob de curva (o cualquier control) relanza la escucha con el nuevo ajuste. Además el volumen de la escucha sigue ahora una curva perceptual, así la diferencia entre curva 0% y 100% se nota de verdad.
- **Reset FX**: botón que devuelve todos los controles del panel FX a fábrica (riser de escala, 4 compases, 1/16, curva 70%, sin LFO). El Reset general de la app también lo ejecuta.
- **Compases del FX corregidos a 64** (eran 16/32/54; ahora 16/32/**64**, el máximo del motor).
- **Botón de transporte redondo para la melodía**: mismo diseño que el del FX, solo icono (▶ / ■), sin el texto "Reproducir/Parar".
- Eliminado el texto de ayuda junto a Exportar; el hueco a la izquierda del panel FX queda reservado para un futuro módulo.

En **v54** (FX más largo, más expresivo y panel compacto):

- **Compases del FX hasta 54**: el desplegable de duración añade **16, 32 y 54 compases**, para risers de intros largas y breakdowns de cine (el motor acepta hasta 64).
- **Rampa de duración de notas (Fija / Acelera / Ralentiza)**: en los risers y downlifter, Acelera acorta las notas progresivamente (el efecto de velocidad que hacías a mano en Logic) y Ralentiza las va alargando (tensión que se frena). El barrido Glide no se ve afectado.
- **La curva afecta a más FX**: además de risers y downlifter, ahora modula el crescendo del **redoble, el stutter y la sirena**; el impacto y el sub drop son puntuales y no la usan.
- **Botón de play redondo** para el FX (cambia a stop mientras suena) y **LED amarillo parpadeante** en el panel mientras el módulo de FX está activo.
- **Layout compacto**: la barra de acciones (Generar melodía, Sorpréndeme, Reset, Exportar…) se integra en el transporte del piano roll y el panel FX pasa a dos columnas, aprovechando el espacio izquierdo.

En **v53** (20 presets de FX), un desplegable **Preset** al principio del panel FX carga de un clic combos ya afinados: riser épico de 8 compases, pre-drop uplifting, riser psy 1/32, dos risers sobre voz (+1), downlifters, glide cinemático, bend etéreo, sube-baja psy, baja-sube, tres redobles (clásico, rápido, anuncio), sub drop, impacto al drop, stutter psy, sirena mákina, gate psytrance y swell con vibrato. Al elegir uno se configuran tipo, compases, cifra, octavas, afinación, registro, dirección, LFO y curva — y después puedes retocar cualquier control.

En **v52** (el FX se dirige, se modula y se ve sonar), completando el panel FX:

- **Dirección del barrido**: Sube (riser clásico), Baja (downlifter), **Sube y baja** y **Baja y sube** — las cuatro formas en los risers de escala, cromático, continuo (bend) y glide.
- **Knob de curva**: sustituye al select; de 0% (se dispara pronto) a 100% (aguanta callado y explota al final), con doble clic para volver al 70%.
- **LFO**: triangular (swell rítmico) o cuadrada (gate con cortes, muy psytrance) a 1/8 o 1/16; en el glide con pitch bend se oye como vibrato.
- **Cifra del redoble arreglada**: ahora responde a 1/8, 1/16 y 1/32 (antes ignoraba la cifra).
- **Cabezal rojo en movimiento** sobre la vista del FX mientras escuchas.

En **v51** (el FX se ve y se configura a fondo), completando el panel de la v50 con el diseño de Stitch:

- **Configuración completa del FX**: segunda fila de controles con **Curva** (suave / lineal / acelerada), **Cifra** (1/8, 1/16, 1/32 o Glide con pitch bend), **Octavas** del barrido (1 a 4), **Afinación** (escala de la app o **cromático**, pensado para samples y voces al estilo Anyma) y **Registro** (-1 / 0 / +1, para colocar un riser sobre una voz sin taparla).
- **Vista del FX**: un mini piano roll dentro del propio panel muestra en tiempo real las notas del efecto (cian), el barrido de pitch bend (rojo) y la caja (gris); se redibuja al cambiar cualquier control.
- **Ayuda integrada**: cada control nuevo tiene su explicación en la pantalla LCD al pasar el cursor.

En **v49** (ritmo Auto denso y frases cohesionadas), respondiendo a tu feedback (ritmo Auto ralo e igual entre semillas, aperturas siempre iguales, notas dispersas):

- **Ritmo Auto denso y variado**: en modo Auto los estilos rellenan casi todo el compás (se mantienen muchas más semicorcheas, como en las referencias arpegiadas) y un *wobble* de densidad ligado a la semilla hace que cada generación tenga un groove DISTINTO, no el mismo recortado.
- **Aperturas que cambian**: el ostinato rota su celda según la semilla (ya no arranca siempre tónica→quinta) y el 15% de las frases abren "en lo alto" (hook una octava arriba, muy trance/máquina).
- **Frases cohesionadas**: la variación Avar usa el ritmo EXACTO de la frase A (misma figura rítmica), así el motivo se reconoce y deja de sonar disperso; sus mutaciones son ahora suaves (1 nota, a veces 2).

## Plugin para Logic Pro (Scripter)

`scripter.js` convierte el motor en un **MIDI FX en tiempo real** dentro de Logic:

1. Abre Logic con una pista de instrumento (Serum, Vital, Alchemy...)
2. Pulsa **MIDI FX** en la pista → **Scripter**
3. En la ventana de código, borra todo, pega el contenido de `scripter.js` y pulsa **Run Script** (⌘R)
4. Ajusta tonalidad, estilo, densidad... y dale a Play: la melodía suena en tiempo real
5. Usa un ciclo de 4, 8 o 16 compases para que el patrón se repita alineado

## Estructura

- `index.html` — interfaz (piano roll editable, editor de acordes, presets)
- `app.js` — lógica de interfaz, edición y reproducción WebAudio
- `engine.js` — motor generativo v2, modo canción y escritor MIDI (sin dependencias)
- `scripter.js` — versión MIDI FX para Logic Pro (Scripter)
- `test.js` — tests: `node test.js` (incluye validación de estructura binaria del MIDI y de calidad musical)
- `ejemplo.mid` — melodía de ejemplo generada con la app
