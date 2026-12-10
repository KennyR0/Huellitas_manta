-- Carteles vivos: casos (mascotas y personas) y avistamientos.
-- La seguridad vive aquí: RLS + privilegios por columna. La interfaz no protege nada.

-- ---------- Casos ----------
create table public.casos (
  id                uuid primary key default gen_random_uuid(),
  tipo              text not null check (tipo in ('mascota', 'persona')),
  nombre            text not null check (length(trim(nombre)) > 0),
  descripcion       text not null default '',
  zona              text not null check (length(trim(zona)) > 0),
  contacto_telefono text not null check (length(trim(contacto_telefono)) > 0),
  foto_path         text not null,
  numero_denuncia   text,
  owner_id          uuid not null default auth.uid() references auth.users (id) on delete cascade,
  estado            text not null default 'activo' check (estado in ('activo', 'resuelto')),
  expira_en         timestamptz not null default now(),  -- lo fija el trigger
  created_at        timestamptz not null default now(),
  -- coalesce: sin él, un null haría pasar el check
  constraint persona_requiere_denuncia
    check (tipo <> 'persona' or length(trim(coalesce(numero_denuncia, ''))) > 0)
);

create index casos_estado_expira_idx on public.casos (estado, expira_en);
create index casos_owner_idx on public.casos (owner_id);

-- Caducidad: 30 días personas, 60 mascotas. Se fija siempre en el servidor.
create function public.fijar_expira_en()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.expira_en := now() + case when new.tipo = 'persona'
                                then interval '30 days'
                                else interval '60 days' end;
  return new;
end;
$$;
revoke execute on function public.fijar_expira_en() from public, anon, authenticated;

create trigger casos_fijar_expira_en
  before insert on public.casos
  for each row execute function public.fijar_expira_en();

-- ---------- Avistamientos ----------
create table public.avistamientos (
  id         uuid primary key default gen_random_uuid(),
  caso_id    uuid not null references public.casos (id) on delete cascade,
  lugar      text not null check (length(trim(lugar)) > 0 and length(lugar) <= 300),
  lat        double precision check (lat between -90 and 90),
  lng        double precision check (lng between -180 and 180),
  created_at timestamptz not null default now()
);

create index avistamientos_caso_created_idx on public.avistamientos (caso_id, created_at desc);

-- ---------- Privilegios (Data API) ----------
revoke all on public.casos, public.avistamientos from anon, authenticated;

grant select on public.casos to anon, authenticated;
-- Solo columnas de contenido: owner_id, estado y expira_en los pone el servidor.
grant insert (tipo, nombre, descripcion, zona, contacto_telefono, foto_path, numero_denuncia)
  on public.casos to authenticated;
-- El dueño solo puede cambiar el estado (marcar como resuelto).
grant update (estado) on public.casos to authenticated;

grant select on public.avistamientos to anon, authenticated;
grant insert (caso_id, lugar, lat, lng) on public.avistamientos to anon, authenticated;
-- Sin delete en ninguna tabla.

-- ---------- RLS: casos ----------
alter table public.casos enable row level security;

create policy "casos abiertos visibles para todos"
  on public.casos for select
  to anon, authenticated
  using (estado = 'activo' and expira_en > now());

create policy "el dueno ve sus casos"
  on public.casos for select
  to authenticated
  using ((select auth.uid()) = owner_id);

create policy "crear casos propios"
  on public.casos for insert
  to authenticated
  with check ((select auth.uid()) = owner_id);

create policy "el dueno actualiza sus casos"
  on public.casos for update
  to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);

-- ---------- RLS: avistamientos ----------
alter table public.avistamientos enable row level security;

-- Cualquiera, sin cuenta, reporta en un caso abierto.
create policy "reportar avistamientos en casos abiertos"
  on public.avistamientos for insert
  to anon, authenticated
  with check (
    exists (
      select 1 from public.casos c
      where c.id = caso_id
        and c.estado = 'activo'
        and c.expira_en > now()
    )
  );

-- Mascotas: públicos. Personas: solo quien publicó el caso.
create policy "leer avistamientos de mascotas o de casos propios"
  on public.avistamientos for select
  to anon, authenticated
  using (
    exists (
      select 1 from public.casos c
      where c.id = caso_id
        and (c.tipo = 'mascota' or c.owner_id = (select auth.uid()))
    )
  );

-- ---------- Storage: fotos ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fotos', 'fotos', true, 5242880, array['image/*']);

-- Subir solo dentro de la carpeta propia: <uid>/<archivo>.jpg
create policy "subir fotos a la carpeta propia"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'fotos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

-- ---------- Realtime ----------
alter publication supabase_realtime add table public.avistamientos;
