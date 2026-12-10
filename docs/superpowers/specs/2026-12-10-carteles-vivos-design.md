# Carteles vivos: diseño

Fecha: 2026-12-10 · Supabase Builder Day Manta (90 minutos, individual)

> **Cambio de alcance (2026-12-10, decisión del usuario):** la app es **solo para mascotas perdidas**. Se quitaron los casos de personas desaparecidas y todo lo asociado (tipo de caso, número de denuncia, avistamientos privados, ECU 911). Migración: `supabase/migrations/20261210000002_solo_mascotas.sql`.

## Intención

En Manta, cuando se pierde una mascota, la gente busca con **carteles en postes y mensajes en grupos de WhatsApp**, no con apps. Las apps de "mascotas perdidas" que ya existen son tablones de anuncios: publicas y esperas.

Esta app no reemplaza el cartel, lo potencia. Cada mascota publicada genera un **cartel imprimible con un QR**. Quien ve el cartel en la calle escanea el QR y, sin crear cuenta, marca "lo vi aquí". El dueño recibe esos avistamientos **en tiempo real**. El cartel deja de ser papel y se convierte en un sensor.

## Objetivos

- Publicar una mascota con foto, nombre, descripción, zona y teléfono de contacto.
- Página-cartel por caso con foto grande, "SE BUSCA", teléfono y un QR a esa misma página. Al imprimir, sale solo el cartel.
- "Lo vi aquí" sin cuenta: lugar en texto y, opcionalmente, la ubicación del teléfono.
- Avistamientos en tiempo real.
- Usar de verdad Database, Auth, Storage y Realtime de Supabase.
- Demo de pitch: un juez escanea el QR y su avistamiento aparece al instante en pantalla.

## Reglas del caso

- **Caducidad:** cada caso cierra solo a los 60 días (decisión de Claude). El dueño puede marcarlo como resuelto antes. Los casos vencidos o resueltos dejan de mostrarse y no aceptan avistamientos.
- **Publicar requiere cuenta.** Reportar un avistamiento nunca la requiere.

## Fuera de alcance (non-goals)

- Personas desaparecidas.
- Moderación, notificaciones por correo o SMS.
- Comparar fotos con IA.
- Editar o borrar avistamientos.

## Anti-objetivos (fracaso aunque funcione)

- Que alguien pueda cerrar, alargar o editar un caso ajeno.
- Una demo que dependa de que llegue un correo de confirmación.

## Restricciones

- 90 minutos en total. Entregar hacia el minuto 45–50 con el núcleo funcionando (la entrada vale cero votos hasta enviarla), y seguir mejorando después.
- Repositorio de GitHub público con commits de hoy, uno por función.
- URL pública (Vercel), no localhost.
- La guía `supabase-builder-day-manta.md` no se sube al repositorio.

## Enfoques considerados

| Enfoque | A favor | En contra |
|---|---|---|
| **HTML y JS sin framework, supabase-js desde CDN, Vercel estático** (elegido) | Sin compilación que pueda fallar, despliegue inmediato | Sin componentes; hay que tener orden en el código |
| Next.js o React con Vite | Estructura y enrutado | Minutos de configuración y compilación que no sobran |

Elegido el primero por tiempo. Lo eligió Claude; el usuario delegó cómo construirlo.

## Diseño

### Datos (Supabase, en `supabase/migrations/`)

**`casos`**
- `id` uuid, PK
- `nombre`, `descripcion`, `zona`, `contacto_telefono`: texto
- `foto_path`: texto (ruta en Storage)
- `owner_id`: uuid → `auth.users`, valor por defecto `auth.uid()`
- `estado`: `'activo'` o `'resuelto'`
- `expira_en`: timestamptz, por defecto `now() + 60 days`
- `created_at`

**`avistamientos`**
- `id`, `caso_id` → `casos`
- `lugar`: texto, obligatorio
- `lat`, `lng`: opcionales
- `created_at`

**Privilegios por columna:** el cliente solo puede insertar los campos de contenido y actualizar `estado`. `owner_id` y `expira_en` los pone el servidor. Nadie tiene `delete`.

**RLS en `casos`**
- Leer: cualquiera, si el caso está activo y no ha vencido; el dueño, siempre.
- Crear: solo usuarios con sesión, con `owner_id = auth.uid()`.
- Actualizar: solo el dueño (para marcar como resuelto).
- Borrar: nadie.

**RLS en `avistamientos`**
- Crear: cualquiera (incluso sin sesión), si el caso está activo y no ha vencido.
- Leer: cualquiera que pueda ver el caso.
- Actualizar y borrar: nadie.

**Storage:** bucket público `fotos`. Leer es público; subir requiere sesión y solo dentro de la carpeta `<uid>/`.

**Realtime:** activado en `avistamientos`.

### Auth

Correo y contraseña, con la confirmación por correo **desactivada** en el dashboard. El correo por defecto de Supabase tiene un límite muy bajo de envíos por hora y rompería la demo. Decisión de Claude.

### Páginas

- `index.html`: lista de mascotas buscadas y enlace a publicar.
- `publicar.html`: iniciar sesión o registrarse; formulario de la mascota. Sube la foto y redirige al cartel.
- `caso.html?id=…`: el cartel, con foto, "SE BUSCA", datos, teléfono y QR. Debajo, el formulario "Lo vi aquí" (con "usar mi ubicación") y la lista de avistamientos en vivo. El dueño ve el botón "Marcar como resuelto". Con `@media print`, solo se imprime el cartel.
- `js/config.js`: URL del proyecto y clave publicable. Es pública por diseño; la seguridad la da RLS.

Librerías por CDN: `@supabase/supabase-js@2`, un generador de QR y, como extra, Leaflet.

### Extras, en orden y solo con el núcleo enviado

1. Botón "Compartir por WhatsApp" (`https://wa.me/?text=…`) con el texto del cartel y el enlace.
2. Mapa Leaflet + OpenStreetMap con los avistamientos que tienen coordenadas.
3. Coincidencias: al ver un caso, sugerir otros activos de la misma zona.

## Lo que queda a criterio de quien construye

- Estilos visuales (debe leerse como un cartel: grande, alto contraste).
- Formato de "hace X min".
- Elegir la librería de QR concreta.
