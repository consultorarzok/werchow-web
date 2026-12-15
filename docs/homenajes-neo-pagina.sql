-- Los homenajes que vienen de Neo también tienen página propia. Se puede volver a correr sin romper datos.
alter table web_homenajes add column if not exists detalle_visto timestamptz;

create or replace function web_homenajes_ver(p_id text) returns jsonb
language sql stable as $f$
  select coalesce((
    select jsonb_build_object('ok', true,
      'h', jsonb_build_object('id', h.id, 'v', floor(extract(epoch from h.actualizado))::bigint,
        'origen', h.origen, 'foto_url', h.foto_url, 'enlace', h.enlace, 'nombre', h.nombre, 'nacimiento', h.nacimiento, 'fallecimiento', h.fallecimiento, 'mensaje', h.mensaje, 'frase', h.frase,
        'velatorio_lugar', h.velatorio_lugar, 'velatorio_dir', h.velatorio_dir,
        'velatorio_desde', h.velatorio_desde, 'velatorio_hasta', h.velatorio_hasta, 'salida', h.salida,
        'destino_tipo', h.destino_tipo, 'destino_lugar', h.destino_lugar, 'destino_hora', h.destino_hora),
      'velas', (select count(*) from web_homenajes_mensajes m where m.homenaje_id = h.id and m.tipo = 'vela' and m.estado = 'publicado'),
      'abrazos', (select count(*) from web_homenajes_mensajes m where m.homenaje_id = h.id and m.tipo = 'abrazo' and m.estado = 'publicado'),
      'mensajes', (select coalesce(jsonb_agg(to_jsonb(t) order by t.creado desc), '[]'::jsonb) from (
          select id, nombre, parentesco, texto, foto is not null as con_foto, creado
          from web_homenajes_mensajes m where m.homenaje_id = h.id and m.tipo = 'mensaje' and m.estado = 'publicado'
          order by creado desc limit 100) t))
    from web_homenajes h where h.id::text = p_id and h.estado = 'publicado'
  ), jsonb_build_object('ok', false));
$f$;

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
  select id into v_h from web_homenajes where id::text = p->>'id' and estado = 'publicado';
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

-- Cuáles hay que leer en Neo: los nunca leídos y los recientes (el servicio puede cambiar).
create or replace function web_homenajes_neo_pendientes() returns table(hash text, fallecimiento date)
language sql stable as $f$
  select substr(ref, 5), fallecimiento from web_homenajes
  where origen = 'neo' and estado = 'publicado'
    and (detalle_visto is null or fallecimiento >= (now() at time zone 'America/Argentina/Jujuy')::date - 10)
  order by detalle_visto nulls first limit 40;
$f$;

create or replace function web_homenajes_neo_detalle(p jsonb) returns jsonb
language plpgsql as $f$
declare v_n int;
begin
  update web_homenajes h set
    velatorio_lugar = left(x.velatorio_lugar, 120), velatorio_dir = left(x.velatorio_dir, 200),
    velatorio_desde = x.velatorio_desde, velatorio_hasta = x.velatorio_hasta, salida = x.salida,
    destino_tipo = x.destino_tipo, destino_lugar = left(x.destino_lugar, 120), destino_hora = x.destino_hora,
    detalle_visto = now()
  from jsonb_to_recordset(p) as x(hash text, velatorio_lugar text, velatorio_dir text, velatorio_desde timestamp,
       velatorio_hasta timestamp, salida timestamp, destino_tipo text, destino_lugar text, destino_hora timestamp)
  where h.ref = 'neo:' || x.hash and h.origen = 'neo';
  get diagnostics v_n = row_count;
  return jsonb_build_object('ok', true, 'actualizados', v_n);
end;
$f$;

revoke execute on function web_homenajes_neo_pendientes() from public, anon, authenticated;
revoke execute on function web_homenajes_neo_detalle(jsonb) from public, anon, authenticated;
