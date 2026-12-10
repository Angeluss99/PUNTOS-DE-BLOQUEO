# Monitor de eventos viales · Perú

Plantilla de mapa para bloqueos, huelgas, paros o cualquier evento en carretera: alertas por gravedad, tramos y zonas dibujadas, rutas alternas, actividad reciente, línea de tiempo, buscador de 1 874 distritos, hasta 5 fotos por punto y vista satelital. Funciona en PC y celular, y se puede instalar como app.

**Modo editor con usuario y contraseña:** ver [INSTALACION.md](INSTALACION.md). Con él, los editores autorizados crean el evento, ponen puntos tocando el mapa o pegando el GPS, dibujan tramos y zonas, suben fotos y, al terminar, archivan o borran el evento para dejar el mapa en blanco. Quien no inicia sesión solo ve.

## Publicar
Sube **todo el contenido de esta carpeta** a la raíz del repositorio (no dentro de otra carpeta).
- **Cloudflare Pages:** Framework *None*, Build command vacío, Output directory vacío.
- **GitHub Pages:** Settings → Pages → *Deploy from a branch* → `main` / `(root)`.

## Sin modo editor (solo lectura)
Si todavía no activaste el modo editor, el mapa muestra `data/bloqueos.json`. Edítalo desde GitHub (ícono del lápiz) y guarda con *Commit changes*. La web se actualiza sola.

Cada punto tiene esta forma:
```json
{
  "id": "apurimac-puente-sayhua-mara",
  "estado": "interrumpido",          // interrumpido | restringido | latente | programado
  "tipo": "bloqueo",                 // bloqueo | concentracion | anuncio
  "region": "Apurímac",
  "titulo": "Puente Sayhua, Mara",
  "via": "Vía HHR, corredor minero",
  "km": null,
  "distrito": "Mara · Cotabambas",
  "lat": -14.0723, "lon": -72.0683,
  "gps": true,                       // true si la coordenada viene de una foto de campo
  "t": "2026-12-10T09:31",           // hora del reporte (hora de Lima)
  "t_tipo": "Foto de campo",
  "detenidos": null,
  "descripcion": "Unos 50 mineros informales continúan con el bloqueo…",
  "corredor": true,                  // aparece en el modo Corredor minero
  "fuentes": ["d3"]                  // claves de la lista "fuentes" del mismo archivo
}
```
Para cambiar la hora de "última actualización", edita `"actualizado"` al inicio del archivo.

## Estructura
```
index.html               página
functions/               servidor: inicio de sesión, eventos, puntos, figuras, fotos, usuarios, historial
schema.sql               tablas de la base (se crean solas)
wrangler.example.toml    configuración para pruebas locales
manifest.webmanifest     instalación como app
sw.js                    funcionamiento sin señal (red primero)
_headers                 caché para Cloudflare
css/  tokens · layout · sidebar · map · popup · overlays · editor · responsive · print
js/   config · main · state · util · api · map · markers · sidebar · feed · timeline · photos · editor · measure
data/ bloqueos · capitales · departamentos · distritos · minas · vias
assets/ logo, favicon e íconos de la app
```

## Datos de referencia
- Capitales de distrito y provincia con coordenadas: [jmcastagnetto/ubigeo-peru-aumentado](https://github.com/jmcastagnetto/ubigeo-peru-aumentado) (INEI).
- Límites 2022: [ccalobeto/pe-atlas](https://github.com/ccalobeto/pe-atlas) (INEI).
- Red vial dibujada: Natural Earth.
- Mapas base: Esri World Imagery, World Transportation y Boundaries & Places; OpenStreetMap; OSM Humanitario.

## Notas
- Con el modo editor activo, las fotos se guardan en la base `FOTOS` de Cloudflare D1 (o en R2 si se conecta `PHOTOS`) y las ve todo el que abre el mapa. Solo los editores pueden subirlas.
- Las rutas usan el servicio público de OSRM (OpenStreetMap) para seguir la carretera; si no encuentra una vía, se dibujan en línea recta.
- Las ubicaciones son por kilómetro, puente o localidad; las marcadas **GPS** vienen de fotos de campo.
