// "También se buscan cerca": otros casos abiertos con alguna palabra de la zona
// en común. Si no hay, los más recientes, para que el visitante siga ayudando.
import { tarjeta } from './tarjeta.js';

const COMUNES = new Set([
  'barrio', 'calle', 'avenida', 'cerca', 'entre', 'sector', 'ciudadela',
  'manta', 'parroquia', 'junto', 'frente', 'atras', 'atrás', 'esquina',
]);

/** Palabras útiles de una zona escrita a mano ("Barrio Jocay J17" → ["jocay"]). */
export function palabrasClave(zona) {
  const palabras = (zona ?? '')
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u) // solo letras y números: seguras dentro del filtro or()
    .filter((p) => p.length >= 4 && !COMUNES.has(p));
  return [...new Set(palabras)].slice(0, 4);
}

function consultaBase(supabase, casoId) {
  return supabase
    .from('casos')
    .select('id, nombre, zona, foto_path, created_at')
    .eq('estado', 'activo')
    .gt('expira_en', new Date().toISOString())
    .neq('id', casoId)
    .order('created_at', { ascending: false })
    .limit(3);
}

export async function cargarParecidos({ supabase, casoId, zona }) {
  const seccion = document.getElementById('parecidos');
  const titulo = document.getElementById('parecidos-titulo');
  const lista = document.getElementById('lista-parecidos');

  let casos = [];
  const palabras = palabrasClave(zona);
  if (palabras.length) {
    const { data } = await consultaBase(supabase, casoId)
      .or(palabras.map((p) => `zona.ilike.*${p}*`).join(','));
    casos = data ?? [];
  }
  if (casos.length) {
    titulo.textContent = 'También se buscan cerca';
  } else {
    const { data } = await consultaBase(supabase, casoId);
    casos = data ?? [];
    titulo.textContent = 'Otras mascotas que se buscan';
  }
  if (!casos.length) return;

  lista.replaceChildren(...casos.map(tarjeta));
  seccion.hidden = false;
}
