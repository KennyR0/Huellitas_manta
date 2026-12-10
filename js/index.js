import { supabase } from './supabase.js';
import { tarjeta } from './tarjeta.js';

const lista = document.getElementById('lista-casos');
const estado = document.getElementById('estado-lista');

async function cargar() {
  // Filtro explícito: RLS deja al dueño ver sus casos cerrados, pero aquí solo van los abiertos.
  const { data, error } = await supabase
    .from('casos')
    .select('id, nombre, zona, foto_path, created_at')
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
}

cargar();
