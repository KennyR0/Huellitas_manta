import { supabase } from './supabase.js';
import { fotoUrl, haceCuanto } from './util.js';

const lista = document.getElementById('lista-casos');
const estado = document.getElementById('estado-lista');

function tarjeta(caso) {
  const li = document.createElement('li');
  const a = document.createElement('a');
  a.className = 'tarjeta';
  a.href = `caso.html?id=${encodeURIComponent(caso.id)}`;

  const img = document.createElement('img');
  img.src = fotoUrl(caso.foto_path);
  img.alt = `Foto de ${caso.nombre}`;
  img.loading = 'lazy';
  img.decoding = 'async';

  const cuerpo = document.createElement('div');
  cuerpo.className = 'tarjeta__cuerpo';
  const nombre = document.createElement('h3');
  nombre.textContent = caso.nombre;
  const zona = document.createElement('p');
  zona.className = 'tarjeta__zona';
  zona.textContent = caso.zona;
  const cuando = document.createElement('p');
  cuando.className = 'tarjeta__cuando';
  cuando.textContent = `Publicado ${haceCuanto(caso.created_at)}`;

  cuerpo.append(nombre, zona, cuando);
  a.append(img, cuerpo);
  li.append(a);
  return li;
}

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
