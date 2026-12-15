-- Homenajes que llegan de Neo Homenajes. Se puede volver a correr sin romper datos.
alter table web_homenajes add column if not exists origen   text not null default 'panel';
alter table web_homenajes add column if not exists foto_url text;
alter table web_homenajes add column if not exists enlace   text;
alter table web_homenajes add column if not exists visto    timestamptz;
alter table web_homenajes alter column foto drop not null;
alter table web_homenajes alter column miniatura drop not null;
alter table web_homenajes alter column fallecimiento drop not null;

create or replace function web_homenajes_publicos(p_q text) returns jsonb
language sql stable as $f$
  select jsonb_build_object('ok', true, 'items', coalesce(jsonb_agg(to_jsonb(t) - 'orden' order by t.orden), '[]'::jsonb))
  from (
    select row_number() over (order by fallecimiento desc nulls last, creado desc) as orden,
           id, nombre, nacimiento, fallecimiento, mensaje, origen, foto_url, enlace,
           floor(extract(epoch from actualizado))::bigint as v
    from web_homenajes
    where estado = 'publicado'
      and (coalesce(trim(p_q),'') = '' or position(lower(trim(p_q)) in lower(nombre)) > 0)
    order by fallecimiento desc nulls last, creado desc
    limit 40
  ) t;
$f$;

create or replace function web_homenajes_admin(p jsonb) returns jsonb
language plpgsql as $f$
declare
  v_accion text := coalesce(p->>'accion','');
  v_id     text := coalesce(p->>'id','');
  v_nombre text := trim(regexp_replace(coalesce(p->>'nombre',''), '\s+', ' ', 'g'));
  v_msj    text := trim(coalesce(p->>'mensaje',''));
  v_ref    text := nullif(p->>'ref','');
  v_nac    date;
  v_fall   date;
  v_foto   bytea;
  v_mini   bytea;
  v_hoy    date := (now() at time zone 'America/Argentina/Jujuy')::date;
  v_n      int;
  v_new    uuid;
begin
  if v_accion = 'listar' then
    return (select jsonb_build_object('ok', true,
        'total', (select count(*) from web_homenajes),
        'neo_visto', (select max(visto) from web_homenajes),
        'items', coalesce(jsonb_agg(to_jsonb(t) - 'orden' order by t.orden), '[]'::jsonb))
      from (
        select row_number() over (order by fallecimiento desc nulls last, creado desc) as orden,
               id, nombre, nacimiento, fallecimiento, mensaje, estado, origen, foto_url, enlace,
               translate(encode(miniatura,'base64'), E'\n', '') as miniatura
        from web_homenajes
        where coalesce(trim(p->>'q'),'') = '' or position(lower(trim(p->>'q')) in lower(nombre)) > 0
        order by fallecimiento desc nulls last, creado desc
        limit 60
      ) t);
  end if;

  if v_accion = 'estado' then
    if coalesce(p->>'estado','') not in ('publicado','oculto') then
      return jsonb_build_object('ok', false, 'error', 'Estado no válido.');
    end if;
    update web_homenajes set estado = p->>'estado', actualizado = now() where id::text = v_id;
    get diagnostics v_n = row_count;
    return case when v_n = 1 then jsonb_build_object('ok', true)
           else jsonb_build_object('ok', false, 'error', 'No se encontró ese homenaje.') end;
  end if;

  -- Lo que viene de Neo se corrige en Neo: acá solo se puede ocultar (si se borrara, volvería solo).
  if v_accion in ('editar','eliminar') and exists (select 1 from web_homenajes where id::text = v_id and origen = 'neo') then
    return jsonb_build_object('ok', false, 'error', 'Este homenaje viene de Neo: se corrige en Neo. Acá solo se puede ocultar.');
  end if;

  if v_accion = 'eliminar' then
    delete from web_homenajes where id::text = v_id;
    get diagnostics v_n = row_count;
    return case when v_n = 1 then jsonb_build_object('ok', true)
           else jsonb_build_object('ok', false, 'error', 'No se encontró ese homenaje.') end;
  end if;

  if v_accion not in ('crear','editar') then
    return jsonb_build_object('ok', false, 'error', 'Acción no válida.');
  end if;

  if char_length(v_nombre) < 3 or char_length(v_nombre) > 90 then
    return jsonb_build_object('ok', false, 'error', 'Escriba el nombre completo (entre 3 y 90 letras).');
  end if;
  if char_length(v_msj) > 800 then
    return jsonb_build_object('ok', false, 'error', 'El texto no puede superar los 800 caracteres.');
  end if;
  begin
    v_nac  := nullif(p->>'nacimiento','')::date;
    v_fall := nullif(p->>'fallecimiento','')::date;
  exception when others then
    return jsonb_build_object('ok', false, 'error', 'Revise las fechas.');
  end;
  if v_fall is null then
    return jsonb_build_object('ok', false, 'error', 'Falta la fecha de fallecimiento.');
  end if;
  if v_fall > v_hoy then
    return jsonb_build_object('ok', false, 'error', 'La fecha de fallecimiento no puede ser posterior a hoy.');
  end if;
  if v_nac is not null and (v_nac > v_fall or v_nac < date '1880-01-01') then
    return jsonb_build_object('ok', false, 'error', 'Revise la fecha de nacimiento: debe ser anterior a la de fallecimiento.');
  end if;

  if coalesce(p->>'foto','') <> '' or v_accion = 'crear' then
    begin
      v_foto := decode(coalesce(p->>'foto',''), 'base64');
      v_mini := decode(coalesce(p->>'miniatura',''), 'base64');
    exception when others then
      return jsonb_build_object('ok', false, 'error', 'No se pudo leer la foto.');
    end;
    if octet_length(v_foto) < 1000 or octet_length(v_foto) > 700000
       or octet_length(v_mini) < 500 or octet_length(v_mini) > 150000
       or substring(v_foto from 1 for 3) <> '\xffd8ff'::bytea
       or substring(v_mini from 1 for 3) <> '\xffd8ff'::bytea then
      return jsonb_build_object('ok', false, 'error', 'Falta la foto o su formato no es válido.');
    end if;
  end if;

  if v_accion = 'crear' then
    insert into web_homenajes (ref, nombre, nacimiento, fallecimiento, mensaje, foto, miniatura)
    values (v_ref, v_nombre, v_nac, v_fall, v_msj, v_foto, v_mini)
    on conflict (ref) do nothing
    returning id into v_new;
    if v_new is null then
      select id into v_new from web_homenajes where ref = v_ref;
    end if;
    return jsonb_build_object('ok', true, 'id', v_new);
  end if;

  update web_homenajes set nombre = v_nombre, nacimiento = v_nac, fallecimiento = v_fall, mensaje = v_msj,
         foto = coalesce(v_foto, foto), miniatura = coalesce(v_mini, miniatura), actualizado = now()
  where id::text = v_id;
  get diagnostics v_n = row_count;
  return case when v_n = 1 then jsonb_build_object('ok', true, 'id', v_id)
         else jsonb_build_object('ok', false, 'error', 'No se encontró ese homenaje.') end;
end;
$f$;

-- Guarda la lista leída de Neo. Nunca toca 'estado': lo ocultado sigue oculto.
create or replace function web_homenajes_neo(p jsonb) returns jsonb
language plpgsql as $f$
declare v_total int; v_nuevos int;
begin
  create temp table _neo on commit drop as
    select * from jsonb_to_recordset(p) as x(hash text, nombre text, nacimiento date, fallecimiento date, foto_url text, enlace text);
  delete from _neo where coalesce(hash,'') !~ '^[0-9a-f]{32}$' or char_length(coalesce(nombre,'')) < 3
    or coalesce(foto_url,'') !~ '^https://' or coalesce(enlace,'') !~ '^https://werchow[.]neo[.]hn/';
  select count(*) into v_total from _neo;
  if v_total = 0 then raise exception 'Neo no devolvió ningún homenaje válido'; end if;
  select count(*) into v_nuevos from _neo n where not exists (select 1 from web_homenajes h where h.ref = 'neo:' || n.hash);

  insert into web_homenajes as h (ref, origen, nombre, nacimiento, fallecimiento, foto_url, enlace, visto)
  select distinct on (hash) 'neo:' || hash, 'neo', left(nombre, 90), nacimiento, fallecimiento, foto_url, enlace, now() from _neo
  on conflict (ref) do update set
    nombre = excluded.nombre, nacimiento = excluded.nacimiento, fallecimiento = excluded.fallecimiento,
    foto_url = excluded.foto_url, enlace = excluded.enlace, visto = now(),
    actualizado = case when (h.nombre, h.nacimiento, h.fallecimiento, h.foto_url, h.enlace)
                         is distinct from (excluded.nombre, excluded.nacimiento, excluded.fallecimiento, excluded.foto_url, excluded.enlace)
                       then now() else h.actualizado end;
  return jsonb_build_object('ok', true, 'leidos', v_total, 'nuevos', v_nuevos);
end;
$f$;

revoke execute on function web_homenajes_neo(jsonb) from public, anon, authenticated;
