-- Pruebas de reglas (RLS, permisos y restricciones) de Huellitas Manta.
-- Se ejecutan con execute_sql. Todo ocurre dentro de una transacción que se
-- deshace al final: no deja datos. Si algo falla, lanza 'FALLA: <nombre>'.

begin;

-- Dos usuarios de prueba: A (dueño de los casos) y B (otra cuenta).
insert into auth.users (id, instance_id, aud, role, email, created_at, updated_at) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'a@prueba.local', now(), now()),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'b@prueba.local', now(), now());

-- ===== Como A: crear casos =====
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}', true);

insert into public.casos (nombre, zona, contacto_telefono, foto_path)
  values ('PRUEBA abierto', 'Centro', '0999999999', 'a/m.jpg');
insert into public.casos (nombre, zona, contacto_telefono, foto_path)
  values ('PRUEBA resuelto', 'Centro', '0999999999', 'a/r.jpg');
insert into public.casos (nombre, zona, contacto_telefono, foto_path)
  values ('PRUEBA vencido', 'Centro', '0999999999', 'a/v.jpg');

do $$ declare d interval; begin
  select expira_en - now() into d from public.casos where nombre = 'PRUEBA abierto';
  if d is null or abs(extract(epoch from d - interval '60 days')) > 60 then
    raise exception 'FALLA: expira_a_los_60_dias (%)', d;
  end if;
end $$;

do $$ declare n int; begin
  update public.casos set estado = 'resuelto' where nombre = 'PRUEBA resuelto';
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'FALLA: dueno_resuelve (filas: %)', n; end if;
end $$;

-- ===== Como postgres: guardar los IDs y vencer un caso =====
reset role;
update public.casos set expira_en = now() - interval '1 day' where nombre = 'PRUEBA vencido';
select set_config('prueba.abierto',  (select id::text from public.casos where nombre = 'PRUEBA abierto'),  true);
select set_config('prueba.resuelto', (select id::text from public.casos where nombre = 'PRUEBA resuelto'), true);
select set_config('prueba.vencido',  (select id::text from public.casos where nombre = 'PRUEBA vencido'),  true);

-- ===== Como anon (sin sesión) =====
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);

do $$ declare n int; begin
  insert into public.avistamientos (caso_id, lugar, lat, lng)
    values (current_setting('prueba.abierto')::uuid, 'Malecón', -0.95, -80.73);

  select count(*) into n from public.avistamientos where caso_id = current_setting('prueba.abierto')::uuid;
  if n <> 1 then raise exception 'FALLA: anon_lee_avistamientos (%)', n; end if;

  begin
    insert into public.avistamientos (caso_id, lugar) values (current_setting('prueba.resuelto')::uuid, 'Tarqui');
    raise exception 'FALLA: caso_resuelto_rechaza_avistamiento';
  exception when insufficient_privilege then null;
  end;

  select count(*) into n from public.casos where id = current_setting('prueba.vencido')::uuid;
  if n <> 0 then raise exception 'FALLA: caso_vencido_oculto (casos: %)', n; end if;
  begin
    insert into public.avistamientos (caso_id, lugar) values (current_setting('prueba.vencido')::uuid, 'Tarqui');
    raise exception 'FALLA: caso_vencido_oculto (avistamiento aceptado)';
  exception when insufficient_privilege then null;
  end;

  begin
    insert into public.casos (nombre, zona, contacto_telefono, foto_path)
      values ('PRUEBA anon', 'Centro', '0999999999', 'x.jpg');
    raise exception 'FALLA: anon_no_crea_caso';
  exception when insufficient_privilege then null;
  end;
end $$;

-- ===== Como B (otra cuenta) =====
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb","role":"authenticated"}', true);

do $$ declare n int; begin
  update public.casos set estado = 'resuelto' where id = current_setting('prueba.abierto')::uuid;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FALLA: otro_usuario_no_resuelve (filas: %)', n; end if;
end $$;

-- ===== Como A (dueño) =====
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}', true);

do $$ declare n int; begin
  begin
    delete from public.avistamientos where caso_id = current_setting('prueba.abierto')::uuid;
    raise exception 'FALLA: nadie_borra_avistamientos';
  exception when insufficient_privilege then null;
  end;

  begin
    update public.casos set expira_en = now() + interval '10 years' where id = current_setting('prueba.abierto')::uuid;
    raise exception 'FALLA: dueno_no_extiende_expira_en';
  exception when insufficient_privilege then null;
  end;
end $$;

reset role;
select 'OK: todas las pruebas pasaron' as resultado;

rollback;
