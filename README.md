# Trance Melody Generator

App web independiente (sin instalación) para generar melodías trance y exportarlas a **MIDI**, listas para arrastrar a **Logic Pro**, Ableton, FL Studio o cualquier DAW.

## Cómo usarla

1. Descarga el repositorio: botón verde **<> Code** → **Download ZIP**
2. Descomprime el ZIP en una carpeta
3. Haz doble clic en **`index.html`** → se abre en Chrome (o cualquier navegador)
4. Pulsa **⚡ Generar melodía**
5. **▶ Reproducir** para escucharla directamente en el navegador
6. **⬇ Exportar MIDI** descarga el archivo `.mid`
7. Arrastra el `.mid` a una pista de tu DAW

`ejemplo.mid` es una melodía de ejemplo generada con la app, por si quieres probar el flujo con Logic antes de generar las tuyas.

## Controles

| Control | Qué hace |
|---|---|
| Tonalidad / Escala | Clave del tema (menor natural, armónica, frigio, dórico, mayor) |
| Estilo | Uplifting arpegio · Pluck melódico · Big room |
| Compases | Duración: 4, 8 o 16 compases |
| BPM | 120–150 (rango típico del trance) |
| Densidad | Cantidad de notas por compás |
| Semilla | Cada semilla genera siempre la misma melodía (reproducible) |
| Incluir acordes | Añade pista de pad + bajo siguiendo la progresión |

## Estructura

- `index.html` — interfaz, reproductor WebAudio, piano roll y exportación MIDI
- `engine.js` — motor generativo y escritor MIDI (sin dependencias)
- `test.js` — tests: `node test.js` valida generación y estructura binaria del MIDI
