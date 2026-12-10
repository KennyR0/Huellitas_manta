// "Lo vi aquí": reportar sin cuenta y ver los avistamientos llegar en vivo.
import { haceCuanto, mostrarMensaje } from './util.js';

const $ = (id) => document.getElementById(id);
const lista = $('lista-avistamientos');
const vacio = $('sin-avistamientos');
const vistos = new Set(); // ids ya pintados: la carga inicial y Realtime pueden traer el mismo

let alPintar = () => {};
/** Permite que otros módulos (p. ej. el mapa) reaccionen a cada avistamiento. */
export function onAvistamiento(fn) { alPintar = fn; }

/** Añade un avistamiento arriba de la lista (sin duplicar). */
export function pintarAvistamiento(a, { nuevo = false } = {}) {
  if (vistos.has(a.id)) return;
  vistos.add(a.id);
  vacio.hidden = true;

  const li = document.createElement('li');
  li.className = nuevo ? 'avistamiento avistamiento--nuevo' : 'avistamiento';
  const lugar = document.createElement('strong');
  lugar.textContent = a.lugar;
  const meta = document.createElement('span');
  meta.className = 'avistamiento__meta';
  const cuando = document.createElement('time');
  cuando.dateTime = a.created_at;
  cuando.textContent = haceCuanto(a.created_at);
  meta.append(cuando);
  if (a.lat != null && a.lng != null) {
    const mapa = document.createElement('a');
    mapa.href = `https://www.openstreetmap.org/?mlat=${a.lat}&mlon=${a.lng}#map=18/${a.lat}/${a.lng}`;
    mapa.target = '_blank';
    mapa.rel = 'noopener';
    mapa.textContent = 'ver en el mapa';
    meta.append(' · ', mapa);
  }
  li.append(lugar, meta);

  // Mantener el orden por fecha aunque lleguen desordenados.
  const t = Date.parse(a.created_at);
  const siguiente = [...lista.children].find((el) => Date.parse(el.querySelector('time').dateTime) < t);
  lista.insertBefore(li, siguiente ?? null);
  alPintar(a);
}

// Si la pestaña está en segundo plano, el título cuenta los avisos nuevos: "(2) Rex | …".
let sinLeer = 0;
function avisarEnPestana() {
  if (!document.hidden) return;
  sinLeer += 1;
  document.title = `(${sinLeer}) ${document.title.replace(/^\(\d+\) /, '')}`;
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden || !sinLeer) return;
  sinLeer = 0;
  document.title = document.title.replace(/^\(\d+\) /, '');
});

// Barra fija "Avisa aquí" en el móvil, solo mientras el formulario no está a la vista.
function prepararBarraAvisar() {
  const barra = $('barra-avisar');
  const form = $('form-avistamiento');
  if (!barra || !('IntersectionObserver' in window)) return;
  new IntersectionObserver(([e]) => { barra.hidden = e.isIntersecting; }).observe(form);
}

function refrescarTiempos() {
  lista.querySelectorAll('time').forEach((t) => { t.textContent = haceCuanto(t.dateTime); });
}

/** Arranca todo lo de la sección de avistamientos para un caso abierto. */
export async function iniciarAvistamientos({ supabase, casoId, esDueno, alCerrar }) {
  $('avistamientos').hidden = false;
  prepararBarraAvisar();

  const estadoUbicacion = $('ubicacion-estado');
  let coords = null;

  // --- Mapa (si no carga, todo lo demás sigue funcionando) ---
  let mapa = null;
  try {
    const { crearMapa } = await import('./mapa.js');
    mapa = crearMapa($('mapa'), {
      alElegirPunto: (lat, lng) => {
        coords = { lat, lng };
        estadoUbicacion.textContent = '✓ Punto marcado en el mapa';
      },
    });
    onAvistamiento((a) => mapa.agregar(a));
  } catch {
    $('mapa').hidden = true;
    document.querySelector('.avistamientos__o').hidden = true;
  }

  // --- Lista + tiempo real ---
  supabase
    .channel(`avistamientos-${casoId}`)
    .on('postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'avistamientos', filter: `caso_id=eq.${casoId}` },
      (cambio) => {
        pintarAvistamiento(cambio.new, { nuevo: true });
        avisarEnPestana();
      })
    .subscribe();

  const { data, error } = await supabase
    .from('avistamientos')
    .select('id, lugar, lat, lng, created_at')
    .eq('caso_id', casoId)
    .order('created_at', { ascending: false })
    .limit(100);
  if (!error) data.forEach(pintarAvistamiento);
  setInterval(refrescarTiempos, 60_000);

  // --- Formulario ---
  const form = $('form-avistamiento');
  const msg = $('msg-avistamiento');
  const btnUbicacion = $('usar-ubicacion');
  const btnEnviar = $('enviar-avistamiento');

  btnUbicacion.addEventListener('click', () => {
    if (!('geolocation' in navigator)) {
      estadoUbicacion.textContent = 'Tu navegador no permite compartir ubicación; escribe el lugar.';
      return;
    }
    btnUbicacion.disabled = true;
    estadoUbicacion.textContent = 'Buscando tu ubicación…';
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        coords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        mapa?.marcarSeleccion(coords.lat, coords.lng);
        estadoUbicacion.textContent = `✓ Ubicación agregada (±${Math.round(pos.coords.accuracy)} m). Puedes ajustarla tocando el mapa.`;
        btnUbicacion.disabled = false;
      },
      () => {
        coords = null;
        estadoUbicacion.textContent = 'No pudimos obtener tu ubicación; escribe el lugar.';
        btnUbicacion.disabled = false;
      },
      { enableHighAccuracy: true, timeout: 10_000, maximumAge: 60_000 },
    );
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const lugar = form.lugar.value.trim();
    if (!lugar) {
      mostrarMensaje(msg, 'Escribe dónde la viste.', 'error');
      form.lugar.focus();
      return;
    }
    btnEnviar.disabled = true;
    mostrarMensaje(msg, '');
    // Sin .select(): no hace falta la fila de vuelta (llega por Realtime).
    const { error: err } = await supabase
      .from('avistamientos')
      .insert({ caso_id: casoId, lugar, lat: coords?.lat ?? null, lng: coords?.lng ?? null });
    btnEnviar.disabled = false;
    if (err) {
      mostrarMensaje(msg, err.code === '42501'
        ? 'Este caso ya fue cerrado. Gracias por ayudar.'
        : 'No se pudo enviar el aviso. Revisa tu conexión e inténtalo de nuevo.', 'error');
      return;
    }
    form.reset();
    coords = null;
    mapa?.quitarSeleccion(); // el aviso real llega por Realtime y queda pintado
    estadoUbicacion.textContent = '';
    mostrarMensaje(msg, '¡Gracias! Avisamos a quien publicó el caso.', 'ok');
  });

  // --- Dueño: marcar como resuelto ---
  if (esDueno) {
    $('panel-dueno').hidden = false;
    $('marcar-resuelto').addEventListener('click', async (e) => {
      if (!confirm('¿Marcar el caso como resuelto? El cartel dejará de recibir avisos.')) return;
      e.currentTarget.disabled = true;
      const { error: err } = await supabase
        .from('casos')
        .update({ estado: 'resuelto' })
        .eq('id', casoId);
      if (err) {
        e.currentTarget.disabled = false;
        alert('No se pudo cerrar el caso. Inténtalo de nuevo.');
        return;
      }
      alCerrar();
    });
  }
}
