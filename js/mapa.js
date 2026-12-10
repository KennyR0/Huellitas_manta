// Mapa de avistamientos: puntos numerados en orden de tiempo, unidos para ver el
// recorrido, con el más reciente destacado. Tocar el mapa marca dónde la viste.
import L from 'https://esm.sh/leaflet@1.9.4';
import { haceCuanto } from './util.js';

const MANTA = [-0.9677, -80.7089];

function iconoPunto(n, ultimo) {
  const tam = ultimo ? 36 : 26;
  return L.divIcon({
    className: 'pin-icono',
    html: `<span class="pin${ultimo ? ' pin--ultimo' : ''}">${n}</span>`,
    iconSize: [tam, tam],
    iconAnchor: [tam / 2, tam / 2],
    popupAnchor: [0, -tam / 2],
    tooltipAnchor: [tam / 2, 0],
  });
}

const ICONO_TUYO = L.divIcon({
  className: 'pin-icono',
  html: '<span class="pin pin--tuyo" aria-hidden="true"></span>',
  iconSize: [30, 30],
  iconAnchor: [15, 15],
  tooltipAnchor: [0, -15],
});

/**
 * @param {HTMLElement} el contenedor del mapa
 * @param {{ alElegirPunto: (lat: number, lng: number) => void }} opciones
 */
export function crearMapa(el, { alElegirPunto }) {
  const mapa = L.map(el, { scrollWheelZoom: false }).setView(MANTA, 14);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
  }).addTo(mapa);

  const nota = el.parentElement?.querySelector('.mapa__nota');
  const puntos = []; // { t, latlng, marcador, lugar }
  const borde = L.polyline([], { color: '#fff', weight: 8, opacity: 0.9, interactive: false }).addTo(mapa);
  const recorrido = L.polyline([], { color: '#c45438', weight: 4, opacity: 0.85, interactive: false }).addTo(mapa);
  let seleccion = null;

  // Botón para volver a ver todo el recorrido después de mover el mapa.
  const BotonRecorrido = L.Control.extend({
    options: { position: 'topright' },
    onAdd() {
      const b = L.DomUtil.create('button', 'mapa__ver-todo');
      b.type = 'button';
      b.textContent = 'Ver recorrido';
      L.DomEvent.disableClickPropagation(b);
      L.DomEvent.on(b, 'click', () => ajustar());
      return b;
    },
  });
  const botonRecorrido = new BotonRecorrido();

  function redibujar() {
    puntos.sort((a, b) => a.t - b.t);
    const latlngs = puntos.map((p) => p.latlng);
    borde.setLatLngs(latlngs);
    recorrido.setLatLngs(latlngs);
    puntos.forEach((p, i) => {
      const ultimo = i === puntos.length - 1;
      const n = i + 1;
      p.marcador.setIcon(iconoPunto(n, ultimo));
      p.marcador.setZIndexOffset(ultimo ? 500 : n);
      p.marcador.unbindTooltip();
    });
    etiquetarUltimo();
    if (puntos.length > 1) botonRecorrido.addTo(mapa);
    else botonRecorrido.remove();
    actualizarNota();
  }

  // La etiqueta del último aviso va hacia el lado con más espacio, para que no se corte.
  function etiquetarUltimo() {
    const p = puntos[puntos.length - 1];
    if (!p) return;
    const x = mapa.latLngToContainerPoint(p.latlng).x;
    const lado = x > mapa.getSize().x / 2 ? 'left' : 'right';
    if (p.marcador.getTooltip()?.options.direction === lado) return;
    p.marcador.unbindTooltip();
    p.marcador.bindTooltip(`Último · ${haceCuanto(new Date(p.t).toISOString())}`, {
      permanent: true, direction: lado, className: 'mapa__etiqueta',
      offset: lado === 'left' ? [-36, 0] : [0, 0], // el ancla está en el borde derecho del ícono
    });
  }
  mapa.on('moveend zoomend', etiquetarUltimo);

  function actualizarNota() {
    if (!nota) return;
    if (!puntos.length) {
      nota.textContent = 'Aún no hay avisos con ubicación. Toca el mapa para marcar dónde la viste.';
      return;
    }
    const cuando = haceCuanto(new Date(puntos[puntos.length - 1].t).toISOString());
    nota.textContent = puntos.length === 1
      ? `1 avistamiento en el mapa, ${cuando}.`
      : `${puntos.length} avistamientos: del 1 (el primero) al ${puntos.length} (el último, ${cuando}).`;
  }

  // Sin animación: varios avisos seguidos lanzaban zooms animados que se pisaban
  // y dejaban puntos mal colocados.
  function ajustar() {
    mapa.invalidateSize({ animate: false });
    if (puntos.length === 1) mapa.setView(puntos[0].latlng, 16, { animate: false });
    else if (puntos.length > 1) {
      mapa.fitBounds(L.latLngBounds(puntos.map((p) => p.latlng)), {
        paddingTopLeft: [40, 56], paddingBottomRight: [40, 40], maxZoom: 17, animate: false,
      });
    }
  }

  mapa.on('click', (e) => {
    marcarSeleccion(e.latlng.lat, e.latlng.lng);
    alElegirPunto(e.latlng.lat, e.latlng.lng);
  });

  function marcarSeleccion(lat, lng) {
    if (!seleccion) {
      seleccion = L.marker([lat, lng], { icon: ICONO_TUYO, draggable: true, zIndexOffset: 1000, keyboard: false })
        .addTo(mapa)
        .bindTooltip('Tu aviso · arrástralo para ajustar', {
          permanent: true, direction: 'top', className: 'mapa__etiqueta mapa__etiqueta--tuyo',
        });
      seleccion.on('dragend', () => {
        const { lat: la, lng: ln } = seleccion.getLatLng();
        alElegirPunto(la, ln);
      });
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
    const punto = { t: Date.parse(a.created_at), latlng, lugar: a.lugar };

    const marcador = L.marker(latlng, { icon: iconoPunto('', false), keyboard: false }).addTo(mapa);
    marcador.bindPopup(() => {
      const contenido = document.createElement('div');
      const numero = document.createElement('span');
      numero.className = 'mapa__popup-num';
      numero.textContent = `Avistamiento ${puntos.indexOf(punto) + 1} de ${puntos.length}`;
      const lugar = document.createElement('strong');
      lugar.textContent = a.lugar;
      const cuando = document.createElement('div');
      cuando.textContent = haceCuanto(a.created_at);
      contenido.append(numero, lugar, cuando);
      return contenido;
    });
    punto.marcador = marcador;
    puntos.push(punto);
    ajustar();
    redibujar();
  }

  actualizarNota();
  setInterval(() => { if (puntos.length) redibujar(); }, 60_000);

  return { agregar, marcarSeleccion, quitarSeleccion, invalidar: () => mapa.invalidateSize() };
}
