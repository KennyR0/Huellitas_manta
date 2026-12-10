import { supabase } from './supabase.js';

/** "hace un momento", "hace 5 min", "hace 2 h", "hace 3 días". */
export function haceCuanto(fechaIso) {
  const min = Math.floor((Date.now() - new Date(fechaIso).getTime()) / 60000);
  if (min < 1) return 'hace un momento';
  if (min < 60) return `hace ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `hace ${h} h`;
  const d = Math.floor(h / 24);
  return d === 1 ? 'hace 1 día' : `hace ${d} días`;
}

/** URL pública de una foto del bucket "fotos". */
export function fotoUrl(path) {
  return supabase.storage.from('fotos').getPublicUrl(path).data.publicUrl;
}

/**
 * Reduce una foto (las del móvil pesan 5–12 MB) a un JPEG de máx. maxLado px.
 * Respeta la orientación EXIF.
 */
export async function reducirImagen(file, maxLado = 1280) {
  const img = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const escala = Math.min(1, maxLado / Math.max(img.width, img.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(img.width * escala);
  canvas.height = Math.round(img.height * escala);
  canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
  img.close();
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('No se pudo procesar la foto.'))),
      'image/jpeg',
      0.8,
    );
  });
}

/** Muestra un mensaje en un elemento; tipo: 'error' | 'ok' | ''. */
export function mostrarMensaje(el, texto, tipo = '') {
  el.textContent = texto;
  el.className = `mensaje ${tipo}`.trim();
  el.hidden = !texto;
}
