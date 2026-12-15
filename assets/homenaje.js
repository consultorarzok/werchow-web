(function(){
  var API = 'https://n8n.consultorarz.com/webhook/werchow-homenaje';
  var $ = function(id){ return document.getElementById(id); };
  var id = new URLSearchParams(location.search).get('id') || '';

  function fecha(iso){ return iso ? iso.slice(0, 10).split('-').reverse().join('/') : ''; }
  // Las horas del servicio se guardan tal como las escribió el personal: se muestran sin convertir zona.
  function cuando(t){ return t ? fecha(t).slice(0, 5) + ' a las ' + t.slice(11, 16) + ' hs' : ''; }
  function texto(id, valor){ var e = $(id); e.textContent = valor || ''; e.hidden = !valor; }
  function el(tag, txt, clase){ var e = document.createElement(tag); if (txt) e.textContent = txt; if (clase) e.className = clase; return e; }

  function fila(titulo, lineas){
    lineas = lineas.filter(Boolean);
    if (!lineas.length) return;
    var d = el('div'); d.appendChild(el('dt', titulo));
    lineas.forEach(function(l){ d.appendChild(el('dd', l)); });
    $('hmServicioLista').appendChild(d);
  }

  function pintar(d){
    var h = d.h;
    document.title = 'En memoria de ' + h.nombre + ' — Werchow';
    $('hmFoto').referrerPolicy = 'no-referrer';
    $('hmFoto').onerror = function(){ this.hidden = true; };
    $('hmFoto').src = h.origen === 'neo' ? h.foto_url : API.replace(/homenaje$/, 'homenajes-foto') + '?id=' + encodeURIComponent(h.id) + '&v=' + h.v;
    // Los que vienen de Neo pueden tener mensajes dejados allá: se enlaza.
    if (h.origen === 'neo' && h.enlace){ $('hmNeo').href = h.enlace; $('hmNeo').parentElement.hidden = false; }
    $('hmFoto').alt = 'Foto de ' + h.nombre;
    $('hmNombre').textContent = h.nombre;
    $('hmFechas').textContent = [fecha(h.nacimiento), fecha(h.fallecimiento)].filter(Boolean).join(' – ');
    texto('hmFrase', h.frase); texto('hmTexto', h.mensaje);

    $('hmServicioLista').textContent = '';
    var dir = h.velatorio_dir;
    fila('Velatorio', [h.velatorio_lugar, h.velatorio_desde && 'Desde el ' + cuando(h.velatorio_desde),
      h.velatorio_hasta && 'Hasta el ' + cuando(h.velatorio_hasta), dir]);
    if (dir){
      var a = el('a', 'Abrir en el mapa'); a.href = 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(dir);
      a.target = '_blank'; a.rel = 'noopener';
      var dd = el('dd'); dd.appendChild(a); $('hmServicioLista').lastElementChild.appendChild(dd);
    }
    fila('Salida', [cuando(h.salida)]);
    fila(h.destino_tipo || 'Cementerio', h.destino_lugar || h.destino_hora ? [h.destino_lugar, cuando(h.destino_hora)] : []);
    $('hmServicio').hidden = !$('hmServicioLista').children.length;

    $('hmVelas').textContent = d.velas; $('hmAbrazos').textContent = d.abrazos;

    var ul = $('hmMuro'); ul.textContent = '';
    if (!d.mensajes.length) ul.appendChild(el('li', 'Todavía no hay mensajes. El suyo puede ser el primero.', 'hm-vacio'));
    d.mensajes.forEach(function(m){
      var li = el('li');
      li.appendChild(el('p', m.texto, 'hm-m-texto'));
      if (m.con_foto){ var img = el('img'); img.alt = 'Foto que sumó ' + m.nombre; img.loading = 'lazy'; img.src = API + '-foto?id=' + encodeURIComponent(m.id); li.appendChild(img); }
      li.appendChild(el('p', m.nombre + (m.parentesco ? ' · ' + m.parentesco : ''), 'hm-m-de'));
      ul.appendChild(li);
    });
    $('hmEstado').hidden = true; $('hmTodo').hidden = false;
  }

  function noEsta(msg){
    $('hmEstado').textContent = msg;
    $('hmEstado').hidden = false;
  }
  function traer(){
    return fetch(API + '?id=' + encodeURIComponent(id), {cache:'no-store'})
      .then(function(r){ if (!r.ok) throw new Error(r.status); return r.json(); });
  }
  function enviar(cuerpo){
    cuerpo.id = id;
    return fetch(API + '-dejar', {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(cuerpo)})
      .then(function(r){ return r.json(); })
      .catch(function(){ throw new Error('No hubo respuesta. Revise la conexión e intente de nuevo.'); })
      .then(function(d){ if (!d.ok) throw new Error(d.error || 'No se pudo enviar.'); });
  }

  // Una vela y un abrazo por persona en cada homenaje (se recuerda en este dispositivo).
  function marca(g){ return 'werchow-' + g + '-' + id; }
  document.querySelectorAll('[data-gesto]').forEach(function(b){
    var g = b.dataset.gesto, cuenta = b.querySelector('span');
    try{ if (localStorage.getItem(marca(g))) b.disabled = true; }catch(e){}
    b.addEventListener('click', function(){
      b.disabled = true;
      enviar({tipo:g}).then(function(){
        cuenta.textContent = +cuenta.textContent + 1;
        $('hmGestoMsg').textContent = g === 'vela' ? 'Su vela quedó encendida.' : 'Su abrazo fue enviado.';
        try{ localStorage.setItem(marca(g), '1'); }catch(e){}
      }).catch(function(e){ b.disabled = false; $('hmGestoMsg').textContent = e.message; });
    });
  });

  function achicar(archivo){
    return new Promise(function(ok, mal){
      var img = new Image(), url = URL.createObjectURL(archivo);
      img.onload = function(){
        URL.revokeObjectURL(url);
        var k = Math.min(1, 1200 / Math.max(img.naturalWidth, img.naturalHeight));
        var c = document.createElement('canvas'); c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
        var x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
        ok(c.toDataURL('image/jpeg', .8).split(',')[1]);
      };
      img.onerror = function(){ URL.revokeObjectURL(url); mal(new Error('No se pudo abrir esa foto. Use un archivo JPG o PNG.')); };
      img.src = url;
    });
  }

  $('hmForm').addEventListener('submit', function(e){
    e.preventDefault();
    var msg = $('hmFormMsg'), boton = e.target.querySelector('button');
    var de = $('hmDe').value.trim(), t = $('hmMsj').value.trim();
    if (de.length < 2){ msg.textContent = 'Escriba su nombre.'; $('hmDe').focus(); return; }
    if (t.length < 2){ msg.textContent = 'Escriba su mensaje.'; $('hmMsj').focus(); return; }
    boton.disabled = true; msg.textContent = 'Enviando…';
    var foto = $('hmAdj').files[0];
    (foto ? achicar(foto) : Promise.resolve('')).then(function(b64){
      return enviar({tipo:'mensaje', nombre:de, parentesco:$('hmPar').value.trim(), texto:t, foto:b64, web:$('hmWeb').value});
    }).then(function(){
      e.target.reset(); msg.textContent = 'Gracias. Su mensaje se va a ver cuando lo revise el personal de Werchow.';
    }).catch(function(x){ msg.textContent = x.message; })
      .finally(function(){ boton.disabled = false; });
  });

  $('hmCompartir').addEventListener('click', function(){
    var datos = {title: document.title, url: location.href};
    if (navigator.share){ navigator.share(datos).catch(function(){}); return; }
    navigator.clipboard.writeText(location.href)
      .then(function(){ $('hmCompartido').textContent = 'Enlace copiado.'; })
      .catch(function(){ $('hmCompartido').textContent = location.href; });
  });

  if (!id){ noEsta('No se indicó qué homenaje ver.'); return; }
  traer().then(function(d){ if (d.ok) pintar(d); else noEsta('Este homenaje no está disponible.'); })
    .catch(function(){ noEsta('No se pudo cargar el homenaje. Intente de nuevo en unos minutos.'); });
})();
