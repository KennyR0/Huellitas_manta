# Huellitas Manta

**El cartel del poste ahora te avisa.** Mascotas perdidas en Manta, Ecuador.

🔗 https://huellitas-manta.vercel.app/

En Manta las mascotas perdidas se buscan con carteles en los postes y en grupos de WhatsApp.
Huellitas Manta convierte ese cartel en uno *vivo*:

1. **Publica** a tu mascota con foto, zona y teléfono.
2. **Imprime** el cartel A4 con un código QR, o compártelo por WhatsApp.
3. Quien la vea **escanea el QR y avisa dónde** (sin crear cuenta). Tú recibes el aviso
   **al instante** y ves su recorrido en un mapa.

## Supabase

| Función | Para qué |
|---|---|
| **Database + RLS** | Tablas `casos` y `avistamientos`. Cualquiera puede avisar en un caso abierto; solo el dueño cierra el suyo. Permisos por columna y casos que vencen a los 60 días. |
| **Auth** | Correo y contraseña para quien publica. Quien avisa no necesita cuenta. |
| **Storage** | Bucket `fotos` (5 MB, solo imágenes). Cada usuario sube solo a su carpeta. Las fotos se reducen en el navegador antes de subir. |
| **Realtime** | `postgres_changes` sobre `avistamientos`: los avisos aparecen en vivo en la lista y en el mapa. |

## Tecnología

HTML, CSS y JavaScript sin framework ni build. `supabase-js`, `qrcode` y Leaflet con
OpenStreetMap desde CDN. Desplegado en Vercel.

## Correr en local

```bash
npx serve -l 3000 .
```

Las migraciones están en `supabase/migrations/` y las pruebas de RLS en `supabase/tests/rls.sql`.

Hecho en el Supabase Builder Day Manta, 2026.
