-- Cambio de alcance: la app es solo para mascotas perdidas.
-- Se quitan el tipo de caso, el número de denuncia y la privacidad especial de personas.

-- Avistamientos: los ve cualquiera que pueda ver el caso
-- (abierto para todos; el dueño, siempre). Va primero: la política vieja depende de "tipo".
drop policy "leer avistamientos de mascotas o de casos propios" on public.avistamientos;

create policy "leer avistamientos de casos visibles"
  on public.avistamientos for select
  to anon, authenticated
  using (exists (select 1 from public.casos c where c.id = caso_id));

-- La caducidad pasa a ser fija (60 días) y se pone por defecto.
-- El cliente no puede escribir expira_en (no tiene privilegio sobre esa columna).
drop trigger casos_fijar_expira_en on public.casos;
drop function public.fijar_expira_en();
alter table public.casos alter column expira_en set default now() + interval '60 days';

alter table public.casos drop constraint persona_requiere_denuncia;
alter table public.casos drop column tipo;
alter table public.casos drop column numero_denuncia;
