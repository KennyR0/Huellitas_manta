export const casoId = new URLSearchParams(window.location.search).get("id")?.trim() ?? "";
export let caso = null;
export let esDueno = false;

const estado = document.getElementById("estado-caso");
const contenido = document.getElementById("contenido-caso");
const cartel = document.getElementById("cartel");
const uuidValido = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function mostrarEstado(mensaje, tipo = "info") {
  estado.dataset.tipo = tipo;
  estado.textContent = mensaje;
  estado.hidden = false;
  contenido.hidden = true;
}

function mostrarCasoCerrado() {
  mostrarEstado("Este caso ya fue cerrado. Gracias por ayudar.", "cerrado");
}

function valorTexto(valor) {
  return typeof valor === "string" ? valor.trim() : valor == null ? "" : String(valor).trim();
}

function mostrarCampoOpcional(id, valor) {
  const elemento = document.getElementById(id);
  const fila = elemento.closest("[data-campo]");
  const texto = valorTexto(valor);
  elemento.textContent = texto;
  fila.hidden = !texto;
  return Boolean(texto);
}

function prepararTelefono(telefono) {
  const original = valorTexto(telefono);
  const digitos = original.replace(/\D/g, "");
  if (digitos.length < 3) return null;
  return {
    visible: original,
    enlace: `${original.startsWith("+") ? "+" : ""}${digitos}`,
  };
}

function renderizarCaso(fila, fotoUrl) {
  const nombre = valorTexto(fila.nombre) || "Mascota sin nombre";
  document.getElementById("caso-nombre").textContent = nombre;
  document.getElementById("caso-descripcion").textContent = valorTexto(fila.descripcion);
  document.getElementById("caso-descripcion").hidden = !valorTexto(fila.descripcion);
  mostrarCampoOpcional("caso-zona", fila.zona);

  const telefono = prepararTelefono(fila.contacto_telefono);
  const contactoFila = document.getElementById("contacto-fila");
  if (telefono) {
    const enlace = document.getElementById("caso-contacto");
    enlace.href = `tel:${telefono.enlace}`;
    document.getElementById("caso-telefono").textContent = telefono.visible;
    contactoFila.hidden = false;
  } else {
    contactoFila.hidden = true;
  }

  const foto = document.getElementById("caso-foto");
  const fotoContenedor = document.getElementById("foto-contenedor");
  cartel.classList.remove("sin-foto");
  foto.alt = `Foto de ${nombre}`;
  foto.onerror = () => {
    fotoContenedor.hidden = true;
    cartel.classList.add("sin-foto");
  };

  try {
    const url = fila.foto_path ? fotoUrl(fila.foto_path) : "";
    if (url) {
      foto.src = url;
      fotoContenedor.hidden = false;
    } else {
      fotoContenedor.hidden = true;
      cartel.classList.add("sin-foto");
    }
  } catch {
    fotoContenedor.hidden = true;
    cartel.classList.add("sin-foto");
  }

  document.title = `${nombre} | Huellitas Manta`;
  prepararWhatsApp(nombre, valorTexto(fila.zona));
}

function prepararWhatsApp(nombre, zona) {
  const enlaceCaso = `${window.location.origin}${window.location.pathname}?id=${encodeURIComponent(casoId)}`;
  const texto = `SE BUSCA: ${nombre}${zona ? `, ${zona}` : ""}. Si lo viste, avisa aquí: ${enlaceCaso}`;
  document.getElementById("compartir-whatsapp").href = `https://wa.me/?text=${encodeURIComponent(texto)}`;
}

async function generarCodigoQr() {
  const canvas = document.getElementById("qr-canvas");
  const mensaje = document.getElementById("qr-error");
  const enlace = document.getElementById("qr-enlace");

  try {
    const modulo = await import("https://esm.sh/qrcode@1.5.4");
    const QRCode = modulo.default ?? modulo;
    await QRCode.toCanvas(canvas, window.location.href, {
      width: 220,
      margin: 1,
      errorCorrectionLevel: "M",
      color: { dark: "#172821", light: "#ffffff" },
    });
    // qrcode fija width/height en línea; sin esto, el CSS de impresión lo deforma.
    canvas.style.removeProperty("width");
    canvas.style.removeProperty("height");
  } catch {
    canvas.hidden = true;
    mensaje.textContent = "No pudimos generar el código QR. Abre este aviso desde el enlace.";
    mensaje.hidden = false;
    enlace.href = window.location.href;
    enlace.hidden = false;
  }
}

async function cargarCaso() {
  if (!uuidValido.test(casoId)) {
    mostrarCasoCerrado();
    return;
  }

  try {
    const [moduloCliente, moduloUtil, moduloAvistamientos] = await Promise.all([
      import("./supabase.js"),
      import("./util.js"),
      import("./avistamientos.js"),
    ]);
    const { supabase } = moduloCliente;
    const { fotoUrl } = moduloUtil;

    const [respuestaCaso, respuestaUsuario] = await Promise.all([
      supabase.from("casos").select("*").eq("id", casoId).maybeSingle(),
      supabase.auth.getUser().catch(() => null),
    ]);

    if (respuestaCaso.error) throw respuestaCaso.error;
    caso = respuestaCaso.data;

    if (!caso) {
      mostrarCasoCerrado();
      return;
    }

    const usuario = respuestaUsuario?.data?.user ?? null;
    esDueno = caso.owner_id === usuario?.id;

    const expiraEn = Date.parse(caso.expira_en);
    if (caso.estado !== "activo" || !Number.isFinite(expiraEn) || expiraEn <= Date.now()) {
      caso = null;
      mostrarCasoCerrado();
      return;
    }

    renderizarCaso(caso, fotoUrl);
    estado.hidden = true;
    contenido.hidden = false;
    await generarCodigoQr();
    // Extra: si falla, el cartel y los avisos siguen funcionando.
    import("./parecidos.js")
      .then(({ cargarParecidos }) => cargarParecidos({ supabase, casoId, zona: caso.zona }))
      .catch(() => {});
    await moduloAvistamientos.iniciarAvistamientos({
      supabase,
      casoId,
      esDueno,
      alCerrar: mostrarCasoCerrado,
    });
  } catch {
    mostrarEstado("No pudimos cargar este cartel. Intenta de nuevo más tarde.", "error");
  }
}

document.getElementById("imprimir-cartel").addEventListener("click", () => window.print());

void cargarCaso();
