-- Página propia de cada homenaje (los cargados en el panel). Se puede volver a correr sin romper datos.
alter table web_homenajes add column if not exists frase             text;
alter table web_homenajes add column if not exists velatorio_lugar   text;
alter table web_homenajes add column if not exists velatorio_dir     text;
alter table web_homenajes add column if not exists velatorio_desde   timestamp;  -- hora de Jujuy tal como se escribe
alter table web_homenajes add column if not exists velatorio_hasta   timestamp;
alter table web_homenajes add column if not exists salida            timestamp;
alter table web_homenajes add column if not exists destino_tipo      text;
alter table web_homenajes add column if not exists destino_lugar     text;
alter table web_homenajes add column if not exists destino_hora      timestamp;

create table if not exists web_homenajes_mensajes (
  id           uuid primary key default gen_random_uuid(),
  homenaje_id  uuid not null references web_homenajes(id) on delete cascade,
  tipo         text not null check (tipo in ('mensaje','vela','abrazo')),
  nombre       text not null default '',
  parentesco   text not null default '',
  texto        text not null default '',
  foto         bytea,
  estado       text not null default 'pendiente' check (estado in ('pendiente','publicado','oculto')),
  creado       timestamptz not null default now()
);
create index if not exists web_homenajes_mensajes_orden on web_homenajes_mensajes (homenaje_id, estado, creado desc);
create index if not exists web_homenajes_mensajes_creado on web_homenajes_mensajes (creado desc);
alter table web_homenajes_mensajes enable row level security;
revoke all on table web_homenajes_mensajes from public, anon, authenticated;

create or replace function web_homenajes_ver(p_id text) returns jsonb
language sql stable as $f$
  select coalesce((
    select jsonb_build_object('ok', true,
      'h', jsonb_build_object('id', h.id, 'v', floor(extract(epoch from h.actualizado))::bigint,
        'nombre', h.nombre, 'nacimiento', h.nacimiento, 'fallecimiento', h.fallecimiento, 'mensaje', h.mensaje, 'frase', h.frase,
        'velatorio_lugar', h.velatorio_lugar, 'velatorio_dir', h.velatorio_dir,
        'velatorio_desde', h.velatorio_desde, 'velatorio_hasta', h.velatorio_hasta, 'salida', h.salida,
        'destino_tipo', h.destino_tipo, 'destino_lugar', h.destino_lugar, 'destino_hora', h.destino_hora),
      'velas', (select count(*) from web_homenajes_mensajes m where m.homenaje_id = h.id and m.tipo = 'vela' and m.estado = 'publicado'),
      'abrazos', (select count(*) from web_homenajes_mensajes m where m.homenaje_id = h.id and m.tipo = 'abrazo' and m.estado = 'publicado'),
      'mensajes', (select coalesce(jsonb_agg(to_jsonb(t) order by t.creado desc), '[]'::jsonb) from (
          select id, nombre, parentesco, texto, foto is not null as con_foto, creado
          from web_homenajes_mensajes m where m.homenaje_id = h.id and m.tipo = 'mensaje' and m.estado = 'publicado'
          order by creado desc limit 100) t))
    from web_homenajes h where h.id::text = p_id and h.estado = 'publicado' and h.origen = 'panel'
  ), jsonb_build_object('ok', false));
$f$;

create or replace function web_homenajes_mensaje_foto(p_id text) returns jsonb
language sql stable as $f$
  select jsonb_build_object('foto', (
    select translate(encode(m.foto, 'base64'), E'\n', '') from web_homenajes_mensajes m
    join web_homenajes h on h.id = m.homenaje_id
    where m.id::text = p_id and m.estado = 'publicado' and h.estado = 'publicado'));
$f$;

-- Lo que envía un visitante. Las velas y abrazos se cuentan al momento; los mensajes esperan aprobación.
create or replace function web_homenajes_dejar(p jsonb) returns jsonb
language plpgsql as $f$
declare
  v_tipo   text := coalesce(p->>'tipo','');
  v_nombre text := trim(regexp_replace(coalesce(p->>'nombre',''), '\s+', ' ', 'g'));
  v_par    text := trim(left(coalesce(p->>'parentesco',''), 40));
  v_texto  text := trim(coalesce(p->>'texto',''));
  v_foto   bytea;
  v_h      uuid;
begin
  if coalesce(p->>'web','') <> '' then return jsonb_build_object('ok', true); end if;   -- campo trampa para robots
  select id into v_h from web_homenajes where id::text = p->>'id' and estado = 'publicado' and origen = 'panel';
  if v_h is null then return jsonb_build_object('ok', false, 'error', 'Ese homenaje no está disponible.'); end if;

  if v_tipo in ('vela','abrazo') then
    if (select count(*) from web_homenajes_mensajes where tipo <> 'mensaje' and creado > now() - interval '1 minute') >= 30 then
      return jsonb_build_object('ok', false, 'error', 'Hay muchos envíos en este momento. Intente en un minuto.');
    end if;
    insert into web_homenajes_mensajes (homenaje_id, tipo, estado) values (v_h, v_tipo, 'publicado');
    return jsonb_build_object('ok', true);
  end if;

  if v_tipo <> 'mensaje' then return jsonb_build_object('ok', false, 'error', 'Envío no válido.'); end if;
  if char_length(v_nombre) < 2 or char_length(v_nombre) > 60 then
    return jsonb_build_object('ok', false, 'error', 'Escriba su nombre.');
  end if;
  if char_length(v_texto) < 2 or char_length(v_texto) > 600 then
    return jsonb_build_object('ok', false, 'error', 'Escriba su mensaje (hasta 600 caracteres).');
  end if;
  if (select count(*) from web_homenajes_mensajes where tipo = 'mensaje' and estado = 'pendiente') >= 200
     or (select count(*) from web_homenajes_mensajes where homenaje_id = v_h and tipo = 'mensaje' and creado > now() - interval '1 hour') >= 40 then
    return jsonb_build_object('ok', false, 'error', 'Hay muchos mensajes esperando revisión. Intente más tarde.');
  end if;
  if coalesce(p->>'foto','') <> '' then
    begin v_foto := decode(p->>'foto', 'base64');
    exception when others then return jsonb_build_object('ok', false, 'error', 'No se pudo leer la foto.'); end;
    if octet_length(v_foto) < 500 or octet_length(v_foto) > 700000 or substring(v_foto from 1 for 3) <> '\xffd8ff'::bytea then
      return jsonb_build_object('ok', false, 'error', 'La foto no es válida o pesa demasiado.');
    end if;
  end if;
  insert into web_homenajes_mensajes (homenaje_id, tipo, nombre, parentesco, texto, foto)
  values (v_h, 'mensaje', v_nombre, v_par, v_texto, v_foto);
  return jsonb_build_object('ok', true);
end;
$f$;

-- Puerta del panel: suma los datos del servicio y la revisión de mensajes a lo que ya hacía web_homenajes_admin.
create or replace function web_homenajes_panel(p jsonb) returns jsonb
language plpgsql as $f$
declare
  v_accion text := coalesce(p->>'accion','');
  r jsonb; v_n int; s jsonb := p->'servicio';
begin
  if v_accion = 'mensajes' then
    return (select jsonb_build_object('ok', true, 'items', coalesce(jsonb_agg(to_jsonb(t) - 'ord' order by t.ord), '[]'::jsonb))
      from (select row_number() over (order by (m.estado <> 'pendiente'), m.creado desc) as ord,
                   m.id, m.nombre, m.parentesco, m.texto, m.estado, m.creado, h.nombre as homenaje,
                   translate(encode(m.foto,'base64'), E'\n', '') as foto
            from web_homenajes_mensajes m join web_homenajes h on h.id = m.homenaje_id
            where m.tipo = 'mensaje'
            order by (m.estado <> 'pendiente'), m.creado desc limit 40) t);
  end if;

  if v_accion = 'moderar' then
    if p->>'estado' = 'borrar' then
      delete from web_homenajes_mensajes where id::text = p->>'id' and tipo = 'mensaje';
    elsif p->>'estado' in ('publicado','oculto') then
      update web_homenajes_mensajes set estado = p->>'estado' where id::text = p->>'id' and tipo = 'mensaje';
    else
      return jsonb_build_object('ok', false, 'error', 'Estado no válido.');
    end if;
    get diagnostics v_n = row_count;
    return case when v_n = 1 then jsonb_build_object('ok', true)
           else jsonb_build_object('ok', false, 'error', 'No se encontró ese mensaje.') end;
  end if;

  -- Las fechas y horas del servicio se revisan antes de guardar nada.
  if v_accion in ('crear','editar') and s is not null then
    begin
      perform nullif(s->>'velatorio_desde','')::timestamp, nullif(s->>'velatorio_hasta','')::timestamp,
              nullif(s->>'salida','')::timestamp, nullif(s->>'destino_hora','')::timestamp;
    exception when others then
      return jsonb_build_object('ok', false, 'error', 'Revise los días y horarios del servicio.');
    end;
  end if;

  r := web_homenajes_admin(p);

  if v_accion in ('crear','editar') and (r->>'ok')::boolean and s is not null then
    update web_homenajes set
      frase           = nullif(trim(left(s->>'frase', 160)),''),
      velatorio_lugar = nullif(trim(left(s->>'velatorio_lugar', 120)),''),
      velatorio_dir   = nullif(trim(left(s->>'velatorio_dir', 200)),''),
      velatorio_desde = nullif(s->>'velatorio_desde','')::timestamp,
      velatorio_hasta = nullif(s->>'velatorio_hasta','')::timestamp,
      salida          = nullif(s->>'salida','')::timestamp,
      destino_tipo    = case when s->>'destino_tipo' in ('Cementerio','Crematorio') then s->>'destino_tipo' end,
      destino_lugar   = nullif(trim(left(s->>'destino_lugar', 120)),''),
      destino_hora    = nullif(s->>'destino_hora','')::timestamp,
      actualizado     = now()
    where id::text = r->>'id';
  end if;

  if v_accion = 'listar' then
    r := jsonb_set(r, '{items}', coalesce((
      select jsonb_agg(i.x || jsonb_build_object('servicio', jsonb_build_object(
               'frase', h.frase, 'velatorio_lugar', h.velatorio_lugar, 'velatorio_dir', h.velatorio_dir,
               'velatorio_desde', h.velatorio_desde, 'velatorio_hasta', h.velatorio_hasta, 'salida', h.salida,
               'destino_tipo', h.destino_tipo, 'destino_lugar', h.destino_lugar, 'destino_hora', h.destino_hora)) order by i.o)
      from jsonb_array_elements(r->'items') with ordinality as i(x, o)
      join web_homenajes h on h.id::text = i.x->>'id'), '[]'::jsonb));
    r := r || jsonb_build_object('pendientes', (select count(*) from web_homenajes_mensajes where tipo = 'mensaje' and estado = 'pendiente'));
  end if;
  return r;
end;
$f$;

revoke execute on function web_homenajes_ver(text) from public, anon, authenticated;
revoke execute on function web_homenajes_mensaje_foto(text) from public, anon, authenticated;
revoke execute on function web_homenajes_dejar(jsonb) from public, anon, authenticated;
revoke execute on function web_homenajes_panel(jsonb) from public, anon, authenticated;
