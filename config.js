/*
 * CONFIGURAZIONE DELLE FONTI LIVE.
 * Gli endpoint sono pubblici, senza chiavi. Le directory delle gallerie
 * e i programmi delle case d'aste si gestiscono nei cataloghi locali.
 */
window.PCM_CONFIG = {
  // Bounding box Overpass: sud, ovest, nord, est (gradi decimali).
  osmBounds: "48.81,2.22,48.91,2.48",
  overpassEndpoints: [
    "https://overpass-api.de/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
  ],
  osmCacheHours: 24,
  agendaEndpoint:
    "https://opendata.paris.fr/api/explore/v2.1/catalog/datasets/que-faire-a-paris-/records",
  agendaCacheHours: 6,
  agendaMaxRecords: 600, // multiplo di 100; incrementare con prudenza
  ignEndpoint: "https://data.geopf.fr/geocodage/search",
  nominatimEndpoint: "https://nominatim.openstreetmap.org/search",
  tileUrl: "https://tile.openstreetmap.org/{z}/{x}/{y}.png", // conservare l'attribuzione OSM
};
