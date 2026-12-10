-- Pruebas de reglas (RLS, permisos y restricciones) de Carteles vivos.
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

insert into public.casos (tipo, nombre, zona, contacto_telefono, foto_path)
  values ('mascota', 'PRUEBA mascota', 'Centro', '0999999999', 'a/m.jpg');
insert into public.casos (tipo, nombre, zona, contacto_telefono, foto_path, numero_denuncia)
  values ('persona', 'PRUEBA persona', 'Centro', '0999999999', 'a/p.jpg', 'DEN-123');
insert into public.casos (tipo, nombre, zona, contacto_telefono, foto_path)
  values ('mascota', 'PRUEBA resuelto', 'Centro', '0999999999', 'a/r.jpg');
insert into public.casos (tipo, nombre, zona, contacto_telefono, foto_path)
  values ('mascota', 'PRUEBA vencido', 'Centro', '0999999999', 'a/v.jpg');

do $$ begin
  begin
    insert into public.casos (tipo, nombre, zona, contacto_telefono, foto_path)
      values ('persona', 'PRUEBA sin denuncia', 'Centro', '0999999999', 'a/x.jpg');
    raise exception 'FALLA: persona_sin_denuncia_rechazada (null)';
  exception when check_violation then null;
  end;
  begin
    insert into public.casos (tipo, nombre, zona, contacto_telefono, foto_path, numero_denuncia)
      values ('persona', 'PRUEBA denuncia vacia', 'Centro', '0999999999', 'a/x.jpg', '   ');
    raise exception 'FALLA: persona_sin_denuncia_rechazada (vacio)';
  exception when check_violation then null;
  end;
end $$;

do $$ declare d interval; begin
  select expira_en - now() into d from public.casos where nombre = 'PRUEBA persona';
  if d is null or abs(extract(epoch from d - interval '30 days')) > 60 then
    raise exception 'FALLA: expira_segun_tipo (persona: %)', d;
  end if;
  select expira_en - now() into d from public.casos where nombre = 'PRUEBA mascota';
  if d is null or abs(extract(epoch from d - interval '60 days')) > 60 then
    raise exception 'FALLA: expira_segun_tipo (mascota: %)', d;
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
select set_config('prueba.mascota',  (select id::text from public.casos where nombre = 'PRUEBA mascota'),  true);
select set_config('prueba.persona',  (select id::text from public.casos where nombre = 'PRUEBA persona'),  true);
select set_config('prueba.resuelto', (select id::text from public.casos where nombre = 'PRUEBA resuelto'), true);
select set_config('prueba.vencido',  (select id::text from public.casos where nombre = 'PRUEBA vencido'),  true);

-- ===== Como anon (sin sesión) =====
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);

do $$ declare n int; begin
  insert into public.avistamientos (caso_id, lugar) values (current_setting('prueba.mascota')::uuid, 'Malecón');
  insert into public.avistamientos (caso_id, lugar, lat, lng) values (current_setting('prueba.persona')::uuid, 'Av. 24', -0.95, -80.73);

  select count(*) into n from public.avistamientos where caso_id = current_setting('prueba.mascota')::uuid;
  if n <> 1 then raise exception 'FALLA: anon_lee_avistamientos_mascota (%)', n; end if;

  select count(*) into n from public.avistamientos where caso_id = current_setting('prueba.persona')::uuid;
  if n <> 0 then raise exception 'FALLA: anon_no_lee_avistamientos_persona (%)', n; end if;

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
    insert into public.casos (tipo, nombre, zona, contacto_telefono, foto_path)
      values ('mascota', 'PRUEBA anon', 'Centro', '0999999999', 'x.jpg');
    raise exception 'FALLA: anon_no_crea_caso';
  exception when insufficient_privilege then null;
  end;
end $$;

-- ===== Como B (otra cuenta) =====
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb","role":"authenticated"}', true);

do $$ declare n int; begin
  select count(*) into n from public.avistamientos where caso_id = current_setting('prueba.persona')::uuid;
  if n <> 0 then raise exception 'FALLA: otro_usuario_no_lee_avistamientos_persona (%)', n; end if;

  update public.casos set estado = 'resuelto' where id = current_setting('prueba.persona')::uuid;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FALLA: otro_usuario_no_resuelve (filas: %)', n; end if;
end $$;

-- ===== Como A (dueño) =====
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}', true);

do $$ declare n int; begin
  select count(*) into n from public.avistamientos where caso_id = current_setting('prueba.persona')::uuid;
  if n <> 1 then raise exception 'FALLA: dueno_lee_avistamientos_persona (%)', n; end if;

  begin
    delete from public.avistamientos where caso_id = current_setting('prueba.persona')::uuid;
    raise exception 'FALLA: nadie_borra_avistamientos';
  exception when insufficient_privilege then null;
  end;

  begin
    update public.casos set expira_en = now() + interval '10 years' where id = current_setting('prueba.persona')::uuid;
    raise exception 'FALLA: dueno_no_extiende_expira_en';
  exception when insufficient_privilege then null;
  end;
end $$;

reset role;
select 'OK: todas las pruebas pasaron' as resultado;

rollback;
