import { supabase } from './supabase.js';
import { tarjeta } from './tarjeta.js';

const lista = document.getElementById('lista-casos');
const estado = document.getElementById('estado-lista');

async function cargar() {
  // Filtro explícito: RLS deja al dueño ver sus casos cerrados, pero aquí solo van los abiertos.
  const { data, error } = await supabase
    .from('casos')
    .select('id, nombre, zona, foto_path, created_at, avistamientos(count)')
    .eq('estado', 'activo')
    .gt('expira_en', new Date().toISOString())
    .order('created_at', { ascending: false })
    .limit(50);

  if (error) {
    estado.textContent = 'No pudimos cargar los casos. Intenta de nuevo en un momento.';
    return;
  }
  if (data.length === 0) {
    estado.textContent = 'Aún no hay casos. ¡Ojalá siga así!';
    return;
  }
  estado.hidden = true;
  lista.replaceChildren(...data.map(tarjeta));

  const avisos = data.reduce((n, c) => n + (c.avistamientos?.[0]?.count ?? 0), 0);
  const contador = document.getElementById('contador');
  contador.innerHTML = '<span class="contador__punto" aria-hidden="true"></span>';
  contador.append(`${data.length} ${data.length === 1 ? 'mascota buscada' : 'mascotas buscadas'} · `
    + `${avisos} ${avisos === 1 ? 'aviso recibido' : 'avisos recibidos'}`);
  contador.hidden = false;
}

cargar();
