# Carteles vivos: diseño

Fecha: 2026-12-10 · Supabase Builder Day Manta (90 minutos, individual)

## Intención

En Manta, cuando se pierde una mascota o desaparece una persona, la gente busca con **carteles en postes y mensajes en grupos de WhatsApp**, no con apps. Las apps de "mascotas perdidas" que ya existen son tablones de anuncios: publicas y esperas.

Esta app no reemplaza el cartel, lo potencia. Cada caso genera un **cartel imprimible con un QR**. Quien ve el cartel en la calle escanea el QR y, sin crear cuenta, marca "lo vi aquí". El dueño o la familia recibe esos avistamientos **en tiempo real**. El cartel deja de ser papel y se convierte en un sensor.

## Objetivos

- Publicar un caso (mascota o persona) con foto, nombre, descripción, zona y teléfono de contacto.
- Página-cartel por caso con foto grande, "SE BUSCA", teléfono y un QR a esa misma página. Al imprimir, sale solo el cartel.
- "Lo vi aquí" sin cuenta: lugar en texto y, opcionalmente, la ubicación del teléfono.
- Avistamientos en tiempo real para quien publicó el caso.
- Usar de verdad Database, Auth, Storage y Realtime de Supabase.
- Demo de pitch: un juez escanea el QR y su avistamiento aparece al instante en pantalla.

## Protecciones para personas desaparecidas (obligatorias)

Una persona reportada puede estar huyendo de alguien. Un rastro público de ubicaciones podría ponerla en peligro. Por eso:

1. **Avistamientos privados.** En casos de persona, solo quien publicó el caso puede leer los avistamientos. Esto se aplica con RLS en la base de datos, no solo ocultándolos en la interfaz.
2. **Sin mapa ni lista pública.** El cartel público de una persona muestra la foto y el botón "La vi", pero ninguna ubicación ni avistamiento.
3. **Número de denuncia obligatorio** para publicar una persona (lo exige una restricción en la base de datos), y **ECU 911** visible en cada cartel de persona.
4. **Caducidad.** Cada caso tiene `expira_en`: 30 días para personas y 60 para mascotas (decisión mía). La familia puede marcarlo como resuelto antes. Los casos vencidos o resueltos dejan de mostrarse.
5. **Publicar requiere cuenta.** Reportar un avistamiento nunca la requiere.

## Fuera de alcance (non-goals)

- Moderación, verificación de denuncias contra la policía, notificaciones por correo o SMS.
- Comparar fotos con IA.
- Editar o borrar avistamientos.

## Anti-objetivos (fracaso aunque funcione)

- Que alguien sin cuenta, o con otra cuenta, pueda leer los avistamientos de una persona.
- Que la app parezca un sustituto de la denuncia policial.
- Una demo que dependa de que llegue un correo de confirmación.

## Restricciones

- 90 minutos en total. Entregar hacia el minuto 50–55 con el núcleo funcionando (la entrada vale cero votos hasta enviarla), y seguir mejorando después.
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
- `tipo`: `'mascota'` o `'persona'`
- `nombre`, `descripcion`, `zona`, `contacto_telefono`: texto
- `foto_path`: texto (ruta en Storage)
- `numero_denuncia`: texto; obligatorio si `tipo = 'persona'` (restricción `check`)
- `owner_id`: uuid → `auth.users`, valor por defecto `auth.uid()`
- `estado`: `'activo'` o `'resuelto'`
- `expira_en`: timestamptz; un trigger lo fija según el tipo
- `created_at`

**`avistamientos`**
- `id`, `caso_id` → `casos`
- `lugar`: texto, obligatorio
- `lat`, `lng`: opcionales
- `created_at`

**RLS en `casos`**
- Leer: cualquiera, si el caso está activo y no ha vencido; el dueño, siempre.
- Crear: solo usuarios con sesión, con `owner_id = auth.uid()`.
- Actualizar: solo el dueño (para marcar como resuelto).
- Borrar: nadie.

**RLS en `avistamientos`**
- Crear: cualquiera (incluso sin sesión), si el caso está activo y no ha vencido.
- Leer: cualquiera si el caso es de mascota; solo el dueño si es de persona.
- Actualizar y borrar: nadie.

**Storage:** bucket público `fotos`. Leer es público; subir requiere sesión.

**Realtime:** activado en `avistamientos`. Realtime respeta RLS, así que la suscripción del dueño de un caso de persona funciona y nadie más recibe esos eventos.

### Auth

Correo y contraseña, con la confirmación por correo **desactivada** en el dashboard. El correo por defecto de Supabase tiene un límite muy bajo de envíos por hora y rompería la demo. Decisión mía.

### Páginas

- `index.html`: lista de casos activos, con filtro Mascotas / Personas y enlace a publicar.
- `publicar.html`: iniciar sesión o registrarse; formulario del caso. El campo de número de denuncia y el aviso de ECU 911 aparecen al elegir "Persona". Sube la foto y redirige al cartel.
- `caso.html?id=…`: el cartel, con foto, "SE BUSCA", datos, teléfono y QR. En casos de persona muestra también el número de denuncia y ECU 911. Debajo, el formulario "Lo vi aquí" (con "usar mi ubicación"). Para avistamientos:
  - en mascotas, la lista en vivo es pública;
  - en personas, solo el dueño ve la lista en vivo; los demás ven "Gracias, la familia fue avisada".

  El dueño ve el botón "Marcar como resuelto". Con `@media print`, solo se imprime el cartel.
- `js/config.js`: URL del proyecto y clave pública (publishable/anon). Es pública por diseño; la seguridad la da RLS.

Librerías por CDN: `@supabase/supabase-js@2`, un generador de QR y, como extra, Leaflet.

### Extras, en orden y solo con el núcleo enviado

1. Botón "Compartir por WhatsApp" (`https://wa.me/?text=…`) con el texto del cartel y el enlace.
2. Mapa Leaflet + OpenStreetMap con los avistamientos que tienen coordenadas. En personas, solo lo ve el dueño.
3. Coincidencias: al ver un caso, sugerir otros activos del mismo tipo y zona.

## Lo que queda a criterio de quien construye

- Estilos visuales (debe leerse como un cartel: grande, alto contraste).
- Formato de "hace X min".
- Elegir la librería de QR concreta.
