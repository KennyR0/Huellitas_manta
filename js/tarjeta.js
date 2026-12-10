// Tarjeta de un caso (portada y "casos parecidos").
import { fotoUrl, haceCuanto } from './util.js';

export function tarjeta(caso) {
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

  const avisos = caso.avistamientos?.[0]?.count ?? 0;
  if (avisos > 0) {
    const insignia = document.createElement('span');
    insignia.className = 'tarjeta__avisos';
    insignia.textContent = `${avisos} ${avisos === 1 ? 'aviso' : 'avisos'}`;
    a.append(insignia);
  }
  li.append(a);
  return li;
}
