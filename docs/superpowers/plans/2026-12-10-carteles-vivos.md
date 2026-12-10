# Carteles vivos: plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** App web donde cada caso (mascota o persona) genera un cartel imprimible con QR; quien lo escanea reporta "lo vi aquí" sin cuenta y quien publicó lo recibe en tiempo real, con avistamientos de personas visibles solo para la familia.

**Architecture:** Sitio estático (HTML + módulos ES) servido por Vercel. Toda la lógica de datos vive en Supabase: Postgres con RLS como única barrera de seguridad, Auth con correo y contraseña, Storage para fotos y Realtime sobre `avistamientos`. Cada página tiene su propio módulo JS; hay un cliente de Supabase compartido.

**Tech Stack:** HTML/CSS/JS sin framework ni compilación; `@supabase/supabase-js@2` vía `https://esm.sh/@supabase/supabase-js@2`; QR con `https://esm.sh/qrcode@1` (`QRCode.toCanvas`); Leaflet 1.9 por CDN (solo el extra del mapa); Supabase (MCP para migraciones y SQL); Vercel; GitHub.

**Spec:** `docs/superpowers/specs/2026-12-10-carteles-vivos-design.md`

## Global Constraints

- Cada tarea termina con un commit propio; los commits deben ser de hoy (revisión automática del evento).
- `supabase-builder-day-manta.md` nunca se sube: va en `.gitignore`.
- `tipo` solo admite `'mascota'` o `'persona'`; `estado` solo `'activo'` o `'resuelto'`.
- `expira_en` = `created_at + 30 days` en personas y `+ 60 days` en mascotas.
- Persona sin `numero_denuncia` (null o vacío) debe ser rechazada por la base de datos.
- Avistamientos de persona: solo los lee `casos.owner_id = auth.uid()`. Nadie edita ni borra avistamientos; nadie borra casos.
- Cartel de persona: muestra el número de denuncia y el texto exacto «Si la ves, llama también al ECU 911».
- Textos de la interfaz en español.
- La clave en `js/config.js` es la publishable/anon; nunca la service role.
- Entregar en la plataforma del evento al terminar la Tarea 6 (objetivo: minuto 50–55). Las Tareas 7–9 son extras posteriores.

## Review Focus

1. **Un extraño intenta leer los avistamientos de una persona** (anon u otra cuenta), por consulta directa o por Realtime → no recibe nada. Pruebas SQL de la Tarea 1 + comprobación en navegador en la Tarea 4.
2. **Alguien escanea un cartel viejo** de un caso resuelto o vencido → la página dice «Este caso ya fue cerrado. Gracias por ayudar.», no muestra error ni página vacía, y la base de datos rechaza el avistamiento. Prueba SQL (Tarea 1) + paso de navegador (Tarea 3).
3. **Se publica una persona sin número de denuncia saltándose la interfaz** → la base de datos lo rechaza. Prueba SQL de la Tarea 1.
4. **Foto de 8–12 MB tomada con el móvil** → se reduce a máximo 1280 px JPEG antes de subirla y la publicación no falla ni tarda. Paso de navegador en la Tarea 2.
5. **El usuario niega el permiso de ubicación o no hay GPS** → el avistamiento se guarda igual con solo el texto del lugar. Paso de navegador en la Tarea 4.

---

## Estructura de archivos

```
.gitignore                         guía del evento, .vercel, .env
index.html                         lista de casos + filtro
publicar.html                      sesión + formulario de caso
caso.html                          cartel, QR, "Lo vi aquí", avistamientos
css/estilos.css                    estilos + @media print del cartel
js/config.js                       SUPABASE_URL, SUPABASE_KEY
js/supabase.js                     cliente compartido
js/util.js                         helpers puros (fecha, foto, imagen)
js/index.js | js/publicar.js | js/caso.js   un módulo por página
supabase/migrations/20261210000001_esquema.sql
supabase/tests/rls.sql             pruebas de RLS (se ejecutan con rollback)
```

---

### Task 1: Proyecto Supabase, esquema y RLS

**Files:**
- Create: `.gitignore`, `supabase/migrations/20261210000001_esquema.sql`, `supabase/tests/rls.sql`

**Interfaces:**
- Produces: tablas `public.casos` y `public.avistamientos` (columnas exactas del spec, sección Datos), bucket público `fotos` con límite de 5 MB y tipos `image/*`, publicación Realtime `supabase_realtime` que incluye `avistamientos`. Las rutas de las fotos tienen la forma `${auth.uid()}/${crypto.randomUUID()}.jpg`.

- [ ] **Step 1: Crear el proyecto** con el MCP de Supabase (`get_cost` → `confirm_cost` → `create_project`, nombre `carteles-vivos`, región `us-east-1`). Si el MCP pide autorización, el usuario la da con `/mcp`. Esperar a que el estado sea `ACTIVE_HEALTHY`.

- [ ] **Step 2: Escribir `.gitignore`** con `supabase-builder-day-manta.md`, `.vercel/`, `.env*`.

- [ ] **Step 3: Escribir las pruebas que fallan** en `supabase/tests/rls.sql`, todo dentro de `begin; … rollback;`. Crea dos usuarios en `auth.users` (`id`, `email`, `aud='authenticated'`, `role='authenticated'`) y cambia de identidad con `set local role anon|authenticated` y `select set_config('request.jwt.claims', '{"sub":"<uuid>","role":"authenticated"}', true)`. Cada caso es un bloque `do $$ … $$` que hace `raise exception 'FALLA: <nombre>'` si no se cumple:
  - `persona_sin_denuncia_rechazada`: un insert de persona con `numero_denuncia` null y otro con `''` lanzan check_violation.
  - `expira_segun_tipo`: el `expira_en` de una persona ≈ `now() + 30 days` y el de una mascota ≈ `now() + 60 days` (±1 min).
  - `anon_crea_avistamiento`: como anon, el insert en un caso activo funciona.
  - `anon_lee_avistamientos_mascota`: como anon, `count(*) = 1`.
  - `anon_no_lee_avistamientos_persona`: como anon, `count(*) = 0`.
  - `otro_usuario_no_lee_avistamientos_persona`: como el usuario B, `count(*) = 0`.
  - `dueno_lee_avistamientos_persona`: como el usuario A (dueño), `count(*) = 1`.
  - `caso_resuelto_rechaza_avistamiento`: si el caso tiene `estado='resuelto'`, el insert como anon lanza un error RLS (42501).
  - `caso_vencido_oculto`: si `expira_en` está en el pasado, anon ve `count(*) = 0` en casos y el insert de avistamiento falla.
  - `anon_no_crea_caso` y `nadie_borra_avistamientos`: el insert de anon en casos falla; un delete de avistamientos, incluso del dueño, afecta 0 filas.
  - `otro_usuario_no_resuelve`: el update de B sobre el caso de A afecta 0 filas.

- [ ] **Step 4: Ejecutar las pruebas** con `execute_sql`. Esperado: error `relation "casos" does not exist`.

- [ ] **Step 5: Escribir la migración** `supabase/migrations/20261210000001_esquema.sql`:
  - Tablas con `check (tipo in ('mascota','persona'))`, `check (estado in ('activo','resuelto'))` y `check (tipo <> 'persona' or length(trim(numero_denuncia)) > 0)`.
  - `owner_id uuid not null default auth.uid() references auth.users`.
  - `expira_en` lo fija un trigger `before insert` (`fijar_expira_en()`).
  - Índices en `avistamientos(caso_id, created_at desc)` y `casos(estado, expira_en)`.
  - RLS activado y políticas exactamente como la sección «RLS» del spec. La condición «caso abierto» es `estado = 'activo' and expira_en > now()`.
  - Bucket `fotos` (insert en `storage.buckets` con `public = true`, `file_size_limit = 5242880`, `allowed_mime_types = '{image/*}'`), con política de insert para `authenticated` sobre `bucket_id = 'fotos'`.
  - `alter publication supabase_realtime add table public.avistamientos`.

- [ ] **Step 6: Aplicar la migración** con `apply_migration` (nombre `esquema`) usando el contenido del archivo.

- [ ] **Step 7: Volver a ejecutar las pruebas.** Esperado: termina sin `FALLA:`. Después, `get_advisors` (security) no debe mostrar tablas sin RLS.

- [ ] **Step 8: Commit**
```bash
git add .gitignore supabase/
git commit -m "feat: esquema de casos y avistamientos con RLS"
```

---

### Task 2: Sesión y publicar un caso

**Files:**
- Create: `js/config.js`, `js/supabase.js`, `js/util.js`, `publicar.html`, `js/publicar.js`, `css/estilos.css`

**Interfaces:**
- Consumes: tablas y bucket de la Tarea 1.
- Produces:
  - `js/supabase.js`: `export const supabase` (creado con `SUPABASE_URL` y `SUPABASE_KEY` de `js/config.js`).
  - `js/util.js`:
    - `export function haceCuanto(fechaIso: string): string`, que devuelve `"hace un momento"` (<1 min), `"hace N min"`, `"hace N h"` o `"hace N días"`.
    - `export function fotoUrl(path: string): string`, con `supabase.storage.from('fotos').getPublicUrl(path).data.publicUrl`.
    - `export async function reducirImagen(file: File, maxLado = 1280): Promise<Blob>`, que devuelve un JPEG de calidad 0.8 dibujado en canvas.
  - `publicar.html`, que al terminar redirige a `caso.html?id=<uuid>`.

- [ ] **Step 1: Pedir al usuario** que desactive «Confirm email» en Auth → Providers → Email (Dashboard). Obtener la URL y la clave publishable con `get_project_url` y `get_publishable_keys`, y escribirlas en `js/config.js`.

- [ ] **Step 2: Implementar `publicar.html` + `js/publicar.js`.**
  - Sin sesión: formulario de correo y contraseña con los botones «Entrar» (`signInWithPassword`) y «Crear cuenta» (`signUp`).
  - Con sesión: formulario del caso. El selector tipo Mascota/Persona muestra, al elegir Persona, el campo obligatorio `numero_denuncia` y el aviso «Primero denuncia en la policía o al ECU 911».
  - Al enviar: `reducirImagen` → upload a `fotos/${user.id}/${crypto.randomUUID()}.jpg` → insert en `casos` con `.select('id').single()` → redirigir.
  - Los errores se muestran en un `<p class="error">` visible, nunca solo en la consola.

- [ ] **Step 3: Verificar en el navegador** (servidor local: `npx serve .`):
  - crear una cuenta;
  - publicar una mascota con una foto de más de 8 MB: debe redirigir a `caso.html?id=…` y, en Storage, la foto debe pesar menos de 1 MB;
  - publicar una persona sin número de denuncia: el formulario no se envía (`required`).

  Confirmar con `execute_sql` que las dos filas esperadas existen.

- [ ] **Step 4: Commit**
```bash
git add js/ publicar.html css/
git commit -m "feat: registro, inicio de sesión y publicación de casos con foto"
```

---

### Task 3: Cartel con QR

**Files:**
- Create: `caso.html`, `js/caso.js`
- Modify: `css/estilos.css`

**Interfaces:**
- Consumes: `supabase`, `fotoUrl` de la Tarea 2.
- Produces: en `js/caso.js`, `const casoId` (leído de `?id=`), `let caso` (fila cargada) y `let esDueno: boolean` (`caso.owner_id === user?.id`), que usa la Tarea 4. En `caso.html`, un contenedor `<section id="avistamientos">` que la Tarea 4 rellena.

- [ ] **Step 1: Implementar la carga y el cartel.**
  - `select * from casos where id = casoId` con `.maybeSingle()`.
  - Sin fila: «Este caso ya fue cerrado. Gracias por ayudar.» (RLS oculta tanto los casos vencidos o resueltos como los IDs inválidos).
  - Cartel `<article id="cartel">`: título «SE BUSCA» (mascota) o «DESAPARECIDA/O» (persona), foto, nombre, descripción, zona, teléfono como enlace `tel:` y el QR (`QRCode.toCanvas` con `location.href`, 220 px).
  - En personas: «Denuncia N.º <numero_denuncia>» y «Si la ves, llama también al ECU 911».
  - Botón «Imprimir cartel» (`window.print()`).
  - `@media print`: oculta todo excepto `#cartel` y lo ajusta a una hoja A4.

- [ ] **Step 2: Verificar en el navegador:**
  - el cartel de la mascota de la Tarea 2 se muestra;
  - el QR leído con el móvil abre la misma URL (probar también decodificando la imagen del canvas);
  - la vista previa de impresión muestra solo el cartel;
  - `caso.html?id=00000000-0000-0000-0000-000000000000` muestra el mensaje de cerrado;
  - tras `update casos set estado='resuelto'` en un caso de prueba, la página muestra el mismo mensaje.

- [ ] **Step 3: Commit**
```bash
git add caso.html js/caso.js css/estilos.css
git commit -m "feat: cartel imprimible con QR por caso"
```

---

### Task 4: "Lo vi aquí" y avistamientos en tiempo real

**Files:**
- Modify: `caso.html`, `js/caso.js`, `css/estilos.css`

**Interfaces:**
- Consumes: `casoId`, `caso`, `esDueno`, `<section id="avistamientos">` (Tarea 3), `haceCuanto` (Tarea 2).
- Produces: `function pintarAvistamiento(a: {lugar: string, lat: number|null, lng: number|null, created_at: string}): void`, que añade un `<li>` arriba de la lista y que reutiliza la Tarea 8.

- [ ] **Step 1: Implementar el formulario «Lo vi aquí».**
  - Campo `lugar` obligatorio y botón opcional «Usar mi ubicación» (`navigator.geolocation.getCurrentPosition`; si falla o se niega, mostrar «No pudimos obtener tu ubicación; escribe el lugar» y seguir sin coordenadas).
  - Insert en `avistamientos` sin pedir sesión.
  - Al terminar: «¡Gracias! Avisamos a quien publicó el caso.»

- [ ] **Step 2: Implementar la lista.**
  - Se muestra si `caso.tipo === 'mascota' || esDueno`.
  - Carga inicial ordenada por `created_at desc`, más `supabase.channel('avist-'+casoId).on('postgres_changes', {event:'INSERT', schema:'public', table:'avistamientos', filter:'caso_id=eq.'+casoId}, …)`.
  - Los textos «hace X min» se refrescan cada 60 s.
  - Si es persona y no es el dueño, no se crea la suscripción ni la lista.
  - El dueño ve el botón «Marcar como resuelto» (update de `estado`).

- [ ] **Step 3: Verificar en el navegador con dos pestañas** (una con sesión del dueño, otra en incógnito):
  - **Mascota:** un avistamiento enviado desde la pestaña de incógnito aparece en ambas en menos de 3 s, sin recargar.
  - **Persona:** el avistamiento aparece en la del dueño y no en la de incógnito, ni siquiera tras recargarla.
  - En la de incógnito, negar el permiso de ubicación: el avistamiento se guarda igual con `lat` null.
  - «Marcar como resuelto» → al recargar la pestaña de incógnito, aparece el mensaje de cerrado.

- [ ] **Step 4: Commit**
```bash
git add caso.html js/caso.js css/estilos.css
git commit -m "feat: avistamientos sin cuenta en tiempo real, privados en personas"
```

---

### Task 5: Página principal

**Files:**
- Create: `index.html`, `js/index.js`
- Modify: `css/estilos.css`

**Interfaces:**
- Consumes: `supabase`, `fotoUrl`, `haceCuanto`.

- [ ] **Step 1: Implementar la página.**
  - Encabezado con el nombre «Carteles vivos» y una línea que explica la idea: «Imprime un cartel con QR. Quien lo vea te avisa al instante.».
  - Botón «Publicar un caso».
  - Filtro Todos / Mascotas / Personas.
  - Tarjetas con foto, nombre, zona, «publicado hace X» y enlace a `caso.html?id=`.
  - Consulta `casos` (RLS ya filtra los abiertos), ordenada por `created_at desc`, límite 50.
  - Lista vacía: «Aún no hay casos. ¡Ojalá siga así!».
  - En `<head>`: `<title>`, `<meta name="description">` y favicon (la plataforma del evento los captura al enviar).

- [ ] **Step 2: Verificar** que los casos de las tareas anteriores aparecen, que el filtro funciona y que el caso resuelto no aparece.

- [ ] **Step 3: Commit**
```bash
git add index.html js/index.js css/estilos.css
git commit -m "feat: página principal con lista y filtro de casos"
```

---

### Task 6: Publicar en GitHub y Vercel, y entregar

**Files:** ninguno nuevo (quizá `vercel.json` si hace falta `cleanUrls`).

- [ ] **Step 1: Preguntar al usuario** antes de crear el repositorio público. Luego: `gh repo create carteles-vivos --public --source . --push`. Comprobar que `supabase-builder-day-manta.md` no está en el remoto.
- [ ] **Step 2: Preguntar al usuario** antes de desplegar. Luego: `npx vercel --prod` (o importar el repo desde el dashboard de Vercel). Anotar la URL.
- [ ] **Step 3: En Supabase,** Auth → URL Configuration: poner la URL de Vercel como Site URL.
- [ ] **Step 4: Prueba de humo en la URL pública:** publicar una mascota, escanear el QR con el móvil real, enviar un avistamiento y verlo llegar en vivo en la laptop.
- [ ] **Step 5: El usuario entrega** en la plataforma del Builder Day: URL de Vercel, repositorio público y proyecto de Supabase vinculado.

---

### Task 7 (extra): Compartir por WhatsApp

**Files:** Modify `js/caso.js`, `caso.html`

- [ ] **Step 1:** Botón «Compartir por WhatsApp» que abre `https://wa.me/?text=` + `encodeURIComponent(`${titulo}: ${caso.nombre}, ${caso.zona}. Si lo viste, avisa aquí: ${location.href}`)`. Se oculta al imprimir.
- [ ] **Step 2:** Verificar desde el móvil que abre WhatsApp con el texto y el enlace.
- [ ] **Step 3:** Commit `feat: compartir cartel por WhatsApp` y `git push` (Vercel redespliega solo).

### Task 8 (extra): Mapa de avistamientos

**Files:** Modify `caso.html`, `js/caso.js`, `css/estilos.css`

- [ ] **Step 1:** `<div id="mapa">` dentro de `#avistamientos` (así hereda la regla de visibilidad: público en mascotas, solo el dueño en personas). Leaflet con tiles de OpenStreetMap; un marcador por avistamiento con coordenadas, con popup `lugar · haceCuanto`. `pintarAvistamiento` también añade el marcador; el mapa se ajusta a los marcadores.
- [ ] **Step 2:** Verificar que un avistamiento con ubicación aparece en el mapa en vivo, y que en un caso de persona visto en incógnito no existe `#mapa`.
- [ ] **Step 3:** Commit `feat: mapa de avistamientos` y push.

### Task 9 (extra): Coincidencias

**Files:** Modify `caso.html`, `js/caso.js`

- [ ] **Step 1:** Bajo el cartel, «Casos parecidos»: hasta 3 casos abiertos del mismo `tipo` con `zona ilike '%'||caso.zona||'%'`, excluyendo el actual, enlazados a su cartel.
- [ ] **Step 2:** Verificar con dos mascotas en la misma zona.
- [ ] **Step 3:** Commit `feat: sugerir casos parecidos` y push.
