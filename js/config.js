// Configuración general. Para publicar en un sitio propio (GitHub Pages, Cloudflare Pages)
// deja tiles:true. En páginas que no pueden cargar mosaicos externos usa tiles:false.
window.APP_CONFIG = {
  tiles: true,          // mapas satelitales y OSM
  pwa: true,            // instalar como app en el celular
  locate: true,         // botón "Mi ubicación"
  defaultBase: 'satn',  // sat | satn | osm | hot
  dataUrl: 'data/bloqueos.json'
};
