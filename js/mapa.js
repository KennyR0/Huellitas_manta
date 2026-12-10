// Mapa de avistamientos: un punto por aviso con ubicación, unidos en orden
// de tiempo para ver el recorrido. Tocar el mapa marca dónde la viste.
import L from 'https://esm.sh/leaflet@1.9.4';
import { haceCuanto } from './util.js';

const MANTA = [-0.9677, -80.7089];
const TERRACOTA = '#c45438';
const BOSQUE = '#203b32';

/**
 * @param {HTMLElement} el contenedor del mapa
 * @param {{ alElegirPunto: (lat: number, lng: number) => void }} opciones
 */
export function crearMapa(el, { alElegirPunto }) {
  const mapa = L.map(el, { scrollWheelZoom: false }).setView(MANTA, 14);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
  }).addTo(mapa);

  const puntos = []; // { t, latlng, marcador }
  const recorrido = L.polyline([], { color: TERRACOTA, weight: 3, opacity: 0.55, dashArray: '6 8' }).addTo(mapa);
  let seleccion = null;

  function redibujar() {
    puntos.sort((a, b) => a.t - b.t);
    recorrido.setLatLngs(puntos.map((p) => p.latlng));
    // El más reciente, más grande y relleno.
    puntos.forEach((p, i) => {
      const ultimo = i === puntos.length - 1;
      p.marcador.setStyle({ radius: ultimo ? 11 : 7, fillOpacity: ultimo ? 0.95 : 0.6 });
      if (ultimo) p.marcador.bringToFront();
    });
  }

  // Sin animación: varios avisos seguidos lanzaban zooms animados que se pisaban
  // y dejaban puntos mal colocados.
  function ajustar() {
    mapa.invalidateSize({ animate: false });
    if (puntos.length === 1) mapa.setView(puntos[0].latlng, 16, { animate: false });
    else if (puntos.length > 1) {
      mapa.fitBounds(L.latLngBounds(puntos.map((p) => p.latlng)), { padding: [30, 30], maxZoom: 17, animate: false });
    }
  }

  mapa.on('click', (e) => {
    marcarSeleccion(e.latlng.lat, e.latlng.lng);
    alElegirPunto(e.latlng.lat, e.latlng.lng);
  });

  function marcarSeleccion(lat, lng) {
    if (!seleccion) {
      seleccion = L.circleMarker([lat, lng], {
        radius: 10, color: BOSQUE, weight: 3, fillColor: '#fff', fillOpacity: 1,
      }).addTo(mapa).bindTooltip('Tu aviso', { permanent: true, direction: 'top', offset: [0, -8] });
    } else {
      seleccion.setLatLng([lat, lng]);
    }
  }

  function quitarSeleccion() {
    seleccion?.remove();
    seleccion = null;
  }

  /** Añade un avistamiento (los que no tienen coordenadas se ignoran). */
  function agregar(a) {
    if (a.lat == null || a.lng == null) return;
    const latlng = L.latLng(a.lat, a.lng);
    const contenido = document.createElement('div');
    const lugar = document.createElement('strong');
    lugar.textContent = a.lugar;
    const cuando = document.createElement('div');
    cuando.textContent = haceCuanto(a.created_at);
    contenido.append(lugar, cuando);

    const marcador = L.circleMarker(latlng, {
      color: '#fff', weight: 2, fillColor: TERRACOTA, fillOpacity: 0.6, radius: 7,
    }).addTo(mapa).bindPopup(contenido);
    puntos.push({ t: Date.parse(a.created_at), latlng, marcador });
    redibujar();
    ajustar();
  }

  return { agregar, marcarSeleccion, quitarSeleccion, invalidar: () => mapa.invalidateSize() };
}
