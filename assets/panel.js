/* Panel interno de homenajes. La clave NO se valida acá: la valida n8n en cada pedido. */
(function(){
  var API = 'https://n8n.consultorarz.com/webhook/werchow-homenajes-admin';
  var $ = function(id){ return document.getElementById(id); };
  var clave = '', imagen = null, editando = null, ref = nuevaRef();
  var lienzo = $('lienzo'), ctx = lienzo.getContext('2d');

  function nuevaRef(){ return Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10); }
  function fecha(iso){ return iso ? iso.split('-').reverse().join('/') : ''; }
  function rango(n, f){ return n ? fecha(n) + ' – ' + fecha(f) : fecha(f); }
  function hoyJujuy(){ return new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10); }

  function pedir(cuerpo){
    var corte = new AbortController(), t = setTimeout(function(){ corte.abort(); }, 45000);
    return fetch(API, {method:'POST', signal:corte.signal, cache:'no-store',
      headers:{'Content-Type':'application/json', 'X-Clave':clave}, body:JSON.stringify(cuerpo)})
    .then(function(r){
      if (r.status === 401 || r.status === 403) throw new Error('Clave incorrecta.');
      if (r.status === 404) throw new Error('El servicio de carga todavía no está activado.');
      return r.json();
    })
    .then(function(d){ if (!d || !d.ok) throw new Error((d && d.error) || 'No se pudo completar la operación.'); return d; })
    .catch(function(e){
      if (e.name === 'AbortError' || e instanceof TypeError || e instanceof SyntaxError)
        throw new Error('No hubo respuesta del servidor. Revise la conexión e intente de nuevo.');
      throw e;
    })
    .finally(function(){ clearTimeout(t); });
  }

  /* ---------- ingreso ---------- */
  function entrar(valor){
    clave = valor.trim();
    var boton = $('ingreso').querySelector('button');
    boton.disabled = true; $('ingresoMsg').textContent = '';
    return listar('').then(function(){
      try{ sessionStorage.setItem('werchow-clave', clave); }catch(e){}
      $('ingreso').hidden = true; $('panel').hidden = false; $('salir').hidden = false; $('clave').value = '';
    }).catch(function(e){
      clave = ''; try{ sessionStorage.removeItem('werchow-clave'); }catch(x){}
      $('ingresoMsg').textContent = e.message;
    }).finally(function(){ boton.disabled = false; });
  }
  $('ingreso').addEventListener('submit', function(e){ e.preventDefault(); if ($('clave').value.trim()) entrar($('clave').value); });
  $('verClave').addEventListener('change', function(){ $('clave').type = this.checked ? 'text' : 'password'; });
  $('salir').addEventListener('click', function(){ try{ sessionStorage.removeItem('werchow-clave'); }catch(e){} location.reload(); });

  /* ---------- foto ---------- */
  function dibujar(){
    if (!imagen) return;
    var w = imagen.naturalWidth, h = imagen.naturalHeight;
    var lado = Math.min(w, h) / +$('zoom').value;
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, 900, 900);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(imagen, (w - lado) * +$('px').value, (h - lado) * +$('py').value, lado, lado, 0, 0, 900, 900);
  }
  ['zoom','px','py'].forEach(function(id){ $(id).addEventListener('input', dibujar); });
  $('foto').addEventListener('change', function(){
    var archivo = this.files[0]; $('cargaMsg').textContent = '';
    if (!archivo) return;
    var img = new Image(), url = URL.createObjectURL(archivo);
    img.onload = function(){
      URL.revokeObjectURL(url);
      if (Math.min(img.naturalWidth, img.naturalHeight) < 200){ fallaFoto('La foto es demasiado chica. Pida una de mejor calidad.'); return; }
      imagen = img; $('zoom').value = 1; $('px').value = .5; $('py').value = .35;
      $('encuadre').hidden = false; $('actual').hidden = true; lienzo.hidden = false; dibujar();
    };
    img.onerror = function(){ URL.revokeObjectURL(url); fallaFoto('No se pudo abrir esa foto. Use un archivo JPG o PNG.'); };
    img.src = url;
  });
  function fallaFoto(texto){ imagen = null; $('foto').value = ''; $('encuadre').hidden = true; ctx.clearRect(0, 0, 900, 900); $('cargaMsg').textContent = texto; }
  function jpeg(lado, calidad){
    var c = document.createElement('canvas'); c.width = c.height = lado;
    var x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(lienzo, 0, 0, lado, lado);
    return c.toDataURL('image/jpeg', calidad);
  }

  /* ---------- formulario ---------- */
  function vista(){
    $('vNombre').textContent = $('nombre').value.trim() || 'Nombre y apellido';
    $('vFechas').textContent = rango($('nacimiento').value, $('fallecimiento').value);
    $('vMsj').textContent = $('mensaje').value.trim();
    $('cuenta').textContent = $('mensaje').value.length;
  }
  $('carga').addEventListener('input', vista);

  var SERVICIO = ['frase','velatorio_lugar','velatorio_dir','velatorio_desde','velatorio_hasta','salida','destino_tipo','destino_lugar','destino_hora'];

  function limpiar(){
    $('carga').reset(); imagen = null; editando = null; ref = nuevaRef();
    ctx.clearRect(0, 0, 900, 900); lienzo.hidden = false; $('actual').hidden = true; $('encuadre').hidden = true;
    $('cargaTitulo').textContent = 'Nuevo homenaje'; $('revisar').textContent = 'Revisar y publicar';
    $('limpiar').textContent = 'Limpiar'; $('cargaMsg').textContent = ''; vista();
  }
  $('limpiar').addEventListener('click', limpiar);

  function revisarDatos(){
    var n = $('nacimiento'), f = $('fallecimiento');
    if ($('nombre').value.trim().length < 3) return ['nombre', 'Escriba el nombre y apellido.'];
    if (n.validity.badInput) return ['nacimiento', 'La fecha de nacimiento está incompleta o no existe.'];
    if (!f.value) return ['fallecimiento', 'Complete la fecha de fallecimiento.'];
    if (f.value > hoyJujuy()) return ['fallecimiento', 'La fecha de fallecimiento no puede ser posterior a hoy.'];
    if (n.value && (n.value > f.value || n.value < '1880-01-01')) return ['nacimiento', 'Revise la fecha de nacimiento: debe ser anterior a la de fallecimiento.'];
    if (!imagen && !editando) return ['foto', 'Elija la foto.'];
  }

  function confirmar(titulo, texto, si, foto){
    var d = $('confirma');
    $('cTitulo').textContent = titulo; $('cTexto').textContent = texto; $('cSi').textContent = si;
    $('cFoto').hidden = !foto; if (foto) $('cFoto').src = foto;
    d.returnValue = ''; d.showModal(); $('cNo').focus();
    return new Promise(function(ok){ d.addEventListener('close', function(){ ok(d.returnValue === 'si'); }, {once:true}); });
  }
  $('cSi').addEventListener('click', function(){ $('confirma').close('si'); });
  $('cNo').addEventListener('click', function(){ $('confirma').close('no'); });

  function avisar(texto){ $('aviso').textContent = texto; $('aviso').focus(); $('aviso').scrollIntoView({block:'center'}); }

  $('carga').addEventListener('submit', function(e){
    e.preventDefault();
    var error = revisarDatos();
    $('cargaMsg').textContent = error ? error[1] : '';
    if (error){ $(error[0]).focus(); return; }
    var datos = {
      accion: editando ? 'editar' : 'crear', id: editando ? editando.id : undefined, ref: editando ? undefined : ref,
      nombre: $('nombre').value.trim(), nacimiento: $('nacimiento').value, fallecimiento: $('fallecimiento').value,
      mensaje: $('mensaje').value.trim(), servicio: {}
    };
    SERVICIO.forEach(function(k){ datos.servicio[k] = $(k).value.trim(); });
    if (imagen){ datos.foto = jpeg(900, .84).split(',')[1]; datos.miniatura = jpeg(320, .82).split(',')[1]; }
    var oculto = editando && editando.estado === 'oculto';
    var foto = imagen ? jpeg(320, .82) : $('actual').src;
    confirmar('Revise antes de ' + (editando ? 'guardar' : 'publicar'),
      datos.nombre + '\n' + (datos.nacimiento ? 'Nacimiento: ' + fecha(datos.nacimiento) + '\n' : '') + 'Fallecimiento: ' + fecha(datos.fallecimiento),
      editando ? 'Guardar cambios' : 'Publicar', foto
    ).then(function(si){
      if (!si) return;
      $('revisar').disabled = true; $('cargaMsg').textContent = '';
      pedir(datos).then(function(){
        var texto = !editando ? 'Publicado: ' + datos.nombre + ' ya se ve en la página de Homenajes.'
          : 'Cambios guardados: ' + datos.nombre + (oculto ? ' (sigue oculto).' : '.');
        limpiar(); avisar(texto);
        listar($('q').value).catch(function(x){ $('cargaMsg').textContent = x.message; });
      }).catch(function(x){ $('cargaMsg').textContent = x.message; })
        .finally(function(){ $('revisar').disabled = false; });
    });
  });

  /* ---------- lista ---------- */
  function boton(texto, nombre, accion){
    var b = document.createElement('button'); b.type = 'button'; b.className = 'pn-btn pn-sec';
    b.textContent = texto; b.setAttribute('aria-label', texto + ': ' + nombre); b.addEventListener('click', accion); return b;
  }
  // Neo se lee cada hora; si pasan más de 3 sin una lectura buena, se avisa acá.
  function estadoNeo(visto){
    if (!visto) return '';
    var t = new Date(visto), cuando = t.toLocaleString('es-AR', {timeZone:'America/Argentina/Jujuy', day:'2-digit', month:'2-digit', hour:'2-digit', minute:'2-digit', hour12:false});
    return Date.now() - t.getTime() > 3 * 3600e3
      ? 'Atención: no se pueden traer homenajes de Neo desde el ' + cuando + '. Avise al soporte.'
      : 'Homenajes de Neo al día (última lectura: ' + cuando + ').';
  }
  function listar(q){
    return pedir({accion:'listar', q:q}).then(function(d){
      var ul = $('lista'); ul.textContent = '';
      $('neoEstado').textContent = estadoNeo(d.neo_visto);
      mensajes();
      if (!d.items.length){
        var vacio = document.createElement('li');
        vacio.textContent = q ? 'No hay homenajes con ese nombre.' : 'Todavía no hay homenajes cargados.';
        ul.appendChild(vacio); return;
      }
      d.items.forEach(function(h){
        var li = document.createElement('li'); li.className = 'pn-item';
        var img = new Image(); img.alt = ''; var neo = h.origen === 'neo';
        img.referrerPolicy = 'no-referrer'; img.src = neo ? h.foto_url : 'data:image/jpeg;base64,' + h.miniatura;
        var txt = document.createElement('div'), s = document.createElement('strong'), sm = document.createElement('small');
        s.textContent = h.nombre;
        sm.textContent = (h.fallecimiento ? rango(h.nacimiento, h.fallecimiento) : '') + (neo ? ' · De Neo' : '') + (h.estado === 'oculto' ? ' · Oculto' : ' · Publicado');
        txt.append(s, sm);
        var acc = document.createElement('div'); acc.className = 'pn-acciones';
        if (!neo && h.estado !== 'oculto'){
          var pag = document.createElement('a'); pag.className = 'pn-btn pn-sec'; pag.href = 'homenaje.html?id=' + encodeURIComponent(h.id);
          pag.target = '_blank'; pag.textContent = 'Ver página'; pag.setAttribute('aria-label', 'Ver página: ' + h.nombre);
          acc.append(pag);
        }
        var ocultar = boton(h.estado === 'oculto' ? 'Publicar' : 'Ocultar', h.nombre, function(){
            var nuevo = h.estado === 'oculto' ? 'publicado' : 'oculto';
            cambiar({accion:'estado', id:h.id, estado:nuevo}, h.nombre + (nuevo === 'oculto' ? ' ya no se ve en la web.' : ' volvió a publicarse.'), this);
          });
        if (neo){
          var ver = document.createElement('a'); ver.className = 'pn-btn pn-sec'; ver.href = h.enlace; ver.target = '_blank'; ver.rel = 'noopener';
          ver.textContent = 'Ver en Neo'; ver.setAttribute('aria-label', 'Ver en Neo: ' + h.nombre);
          acc.append(ver, ocultar);
        } else acc.append(
          boton('Editar', h.nombre, function(){
            limpiar(); editando = h;
            $('nombre').value = h.nombre; $('nacimiento').value = h.nacimiento || ''; $('fallecimiento').value = h.fallecimiento; $('mensaje').value = h.mensaje;
            $('actual').src = img.src; $('actual').hidden = false; lienzo.hidden = true;
            $('cargaTitulo').textContent = 'Editar homenaje'; $('revisar').textContent = 'Revisar y guardar'; $('limpiar').textContent = 'Cancelar edición';
            SERVICIO.forEach(function(k){
              var v = (h.servicio || {})[k] || '';
              $(k).value = /_(desde|hasta|hora)$|^salida$/.test(k) ? v.slice(0, 16) : v || (k === 'destino_tipo' ? 'Cementerio' : '');
            });
            vista(); $('aviso').textContent = ''; $('nombre').focus(); $('carga').scrollIntoView();
          }),
          ocultar,
          boton('Eliminar', h.nombre, function(){
            var b = this;
            confirmar('¿Eliminar este homenaje?', h.nombre + '\nSe borra la foto y el texto. No se puede deshacer.', 'Eliminar', img.src)
              .then(function(si){ if (si) cambiar({accion:'eliminar', id:h.id}, 'Se eliminó el homenaje de ' + h.nombre + '.', b); });
          })
        );
        li.append(img, txt, acc); ul.appendChild(li);
      });
    });
  }
  /* ---------- mensajes de visitantes ---------- */
  function mensajes(){
    return pedir({accion:'mensajes'}).then(function(d){
      var ul = $('mensajes'); ul.textContent = '';
      var n = d.items.filter(function(m){ return m.estado === 'pendiente'; }).length;
      $('msjEstado').textContent = !d.items.length ? 'Todavía no hay mensajes.'
        : n ? (n === 1 ? '1 mensaje espera su revisión.' : n + ' mensajes esperan su revisión.') : 'No hay mensajes pendientes.';
      d.items.forEach(function(m){
        var li = document.createElement('li'); li.className = 'pn-msj';
        var t = document.createElement('div'), s = document.createElement('strong'), p = document.createElement('p'), sm = document.createElement('small');
        s.textContent = m.nombre + (m.parentesco ? ' (' + m.parentesco + ')' : '') + ' para ' + m.homenaje;
        p.textContent = m.texto;
        sm.textContent = {pendiente:'Sin revisar', publicado:'Publicado', oculto:'Oculto'}[m.estado];
        t.append(s, p);
        if (m.foto){ var img = new Image(); img.alt = 'Foto enviada por ' + m.nombre; img.src = 'data:image/jpeg;base64,' + m.foto; t.append(img); }
        t.append(sm);
        var acc = document.createElement('div'); acc.className = 'pn-acciones';
        function mod(etq, estado){
          return boton(etq, m.nombre, function(){
            var b = this; b.disabled = true;
            pedir({accion:'moderar', id:m.id, estado:estado}).then(mensajes).catch(function(e){ b.disabled = false; $('msjEstado').textContent = e.message; });
          });
        }
        if (m.estado !== 'publicado') acc.append(mod('Publicar', 'publicado'));
        if (m.estado !== 'oculto') acc.append(mod('Ocultar', 'oculto'));
        acc.append(boton('Borrar', m.nombre, function(){
          var b = this;
          confirmar('¿Borrar este mensaje?', m.nombre + ': ' + m.texto + '\nNo se puede deshacer.', 'Borrar').then(function(si){
            if (si){ b.disabled = true; pedir({accion:'moderar', id:m.id, estado:'borrar'}).then(mensajes).catch(function(e){ b.disabled = false; $('msjEstado').textContent = e.message; }); }
          });
        }));
        li.append(t, acc); ul.appendChild(li);
      });
    }).catch(function(e){ $('msjEstado').textContent = e.message; });
  }
  $('msjRecargar').addEventListener('click', mensajes);

  function cambiar(cuerpo, texto, b){
    b.disabled = true;
    pedir(cuerpo).then(function(){
      if (editando && editando.id === cuerpo.id) limpiar();
      return listar($('q').value).then(function(){ avisar(texto); });
    }).catch(function(e){ b.disabled = false; avisar(e.message); });
  }
  $('buscar').addEventListener('submit', function(e){ e.preventDefault(); listar($('q').value).catch(function(x){ avisar(x.message); }); });

  $('fallecimiento').max = $('nacimiento').max = hoyJujuy();
  vista();
  try{ var guardada = sessionStorage.getItem('werchow-clave'); if (guardada) entrar(guardada); }catch(e){}
})();
