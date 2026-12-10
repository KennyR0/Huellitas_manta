import { supabase } from './supabase.js';
import { reducirImagen, mostrarMensaje } from './util.js';

const $ = (sel) => document.querySelector(sel);
const seccionSesion = $('#seccion-sesion');
const seccionCaso = $('#seccion-caso');
const formSesion = $('#form-sesion');
const formCaso = $('#form-caso');
const msgSesion = $('#msg-sesion');
const msgCaso = $('#msg-caso');
const btnSalir = $('#salir');
const btnPublicar = $('#btn-publicar');

let usuario = null;

function pintar() {
  seccionSesion.hidden = !!usuario;
  seccionCaso.hidden = !usuario;
  btnSalir.hidden = !usuario;
}

supabase.auth.onAuthStateChange((_evento, session) => {
  usuario = session?.user ?? null;
  pintar();
});

// ---------- Sesión ----------
formSesion.addEventListener('submit', async (e) => {
  e.preventDefault();
  const accion = e.submitter?.dataset.accion ?? 'entrar';
  if (!formSesion.reportValidity()) return;
  const email = formSesion.email.value.trim();
  const password = formSesion.password.value;

  const botones = formSesion.querySelectorAll('button');
  botones.forEach((b) => (b.disabled = true));
  mostrarMensaje(msgSesion, '');
  try {
    if (accion === 'crear') {
      const { data, error } = await supabase.auth.signUp({ email, password });
      if (error) throw error;
      if (!data.session) {
        mostrarMensaje(msgSesion, 'Cuenta creada. Revisa tu correo para confirmarla y luego entra.', 'ok');
      }
    } else {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;
    }
  } catch (err) {
    mostrarMensaje(msgSesion, traducirError(err), 'error');
  } finally {
    botones.forEach((b) => (b.disabled = false));
  }
});

btnSalir.addEventListener('click', () => supabase.auth.signOut());

function traducirError(err) {
  const m = err?.message ?? String(err);
  if (/Invalid login credentials/i.test(m)) return 'Correo o contraseña incorrectos.';
  if (/already registered/i.test(m)) return 'Ese correo ya tiene cuenta. Usa «Entrar».';
  if (/Password should be at least/i.test(m)) return 'La contraseña debe tener al menos 6 caracteres.';
  if (/Email not confirmed/i.test(m)) return 'Confirma tu correo antes de entrar.';
  if (/rate limit/i.test(m)) return 'Demasiados intentos. Espera un momento y vuelve a probar.';
  return `No se pudo completar: ${m}`;
}

// ---------- Vista previa ----------
formCaso.foto.addEventListener('change', () => {
  const archivo = formCaso.foto.files[0];
  const img = $('#vista-previa');
  if (img.src) URL.revokeObjectURL(img.src);
  img.hidden = !archivo;
  if (archivo) img.src = URL.createObjectURL(archivo);
});

// ---------- Publicar ----------
formCaso.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!usuario) return pintar();

  const f = formCaso;
  btnPublicar.disabled = true;
  btnPublicar.textContent = 'Publicando…';
  mostrarMensaje(msgCaso, '');

  try {
    const foto = await reducirImagen(f.foto.files[0]);
    const fotoPath = `${usuario.id}/${crypto.randomUUID()}.jpg`;
    const { error: errFoto } = await supabase.storage
      .from('fotos')
      .upload(fotoPath, foto, { contentType: 'image/jpeg' });
    if (errFoto) throw new Error(`No se pudo subir la foto: ${errFoto.message}`);

    const { data, error } = await supabase
      .from('casos')
      .insert({
        nombre: f.nombre.value.trim(),
        descripcion: f.descripcion.value.trim(),
        zona: f.zona.value.trim(),
        contacto_telefono: f.contacto_telefono.value.trim(),
        foto_path: fotoPath,
      })
      .select('id')
      .single();
    if (error) throw new Error(`No se pudo publicar: ${error.message}`);

    location.href = `caso.html?id=${data.id}`;
  } catch (err) {
    mostrarMensaje(msgCaso, err.message ?? String(err), 'error');
    btnPublicar.disabled = false;
    btnPublicar.textContent = 'Publicar y crear cartel';
  }
});
