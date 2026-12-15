(function(){
  var dialog = document.getElementById('tributeDialog');
  var track = document.getElementById('tributeTrack');
  if (!dialog || !track) return;

  var photo = document.getElementById('tdPhoto');
  var name = document.getElementById('tdName');
  var dates = document.getElementById('tdDates');
  var message = document.getElementById('tdMessage');

  function openTribute(btn){
    photo.src = btn.dataset.photo;
    photo.alt = btn.dataset.name;
    message.hidden = !btn.dataset.message;
    name.textContent = btn.dataset.name;
    dates.textContent = btn.dataset.dates;
    message.textContent = btn.dataset.message;
    track.classList.add('is-paused');
    if (typeof dialog.showModal === 'function') dialog.showModal();
  }

  // Delegado en la cinta: también abren las copias que la cinta repite para dar la vuelta
  // (esas van con aria-hidden para el lector de pantalla, pero se ven y se tocan igual).
  track.addEventListener('click', function(e){
    var btn = e.target.closest('.tribute');
    if (btn && btn.dataset.name) openTribute(btn);
  });

  dialog.querySelectorAll('[data-close]').forEach(function(b){
    b.addEventListener('click', function(){ dialog.close(); });
  });

  dialog.addEventListener('click', function(e){
    if (e.target === dialog) dialog.close();
  });

  dialog.addEventListener('close', function(){
    track.classList.remove('is-paused');
  });

  /* ---------- Homenajes reales ----------
     Si no hay ninguno (o el servicio no responde) queda un enlace a Neo. */
  var API = 'https://n8n.consultorarz.com/webhook/werchow-homenajes';
  var search = document.getElementById('tributeSearch');
  var status = document.getElementById('tributeStatus');
  var toggle = document.querySelector('[data-motion-toggle="tributeTrack"]');

  function fecha(iso){ return iso.split('-').reverse().join('/'); }
  function fechas(h){ return [h.nacimiento, h.fallecimiento].filter(Boolean).map(fecha).join(' – '); }

  // Los de Neo son un enlace a su homenaje (allá se dejan mensajes); los del panel abren la ficha.
  function tarjeta(h, copia){
    var neo = h.origen === 'neo';
    var base = neo ? '' : API + '-foto?id=' + encodeURIComponent(h.id) + '&v=' + h.v;
    var b = document.createElement(neo ? 'a' : 'button');
    b.className = 'tribute';
    if (copia){ b.setAttribute('aria-hidden', 'true'); b.tabIndex = -1; }
    if (neo){
      b.href = h.enlace; b.target = '_blank'; b.rel = 'noopener';
    } else {
      b.type = 'button';
      b.dataset.name = h.nombre; b.dataset.dates = fechas(h); b.dataset.message = h.mensaje || ''; b.dataset.photo = base;
    }
    var marco = document.createElement('span'); marco.className = 'tribute-portrait';
    var img = document.createElement('img'); img.alt = ''; img.referrerPolicy = 'no-referrer';
    img.onerror = function(){ marco.textContent = h.nombre.charAt(0); };
    img.src = neo ? h.foto_url : base + '&t=mini';
    marco.appendChild(img);
    var n = document.createElement('span'); n.className = 'tribute-name'; n.textContent = h.nombre;
    var d = document.createElement('span'); d.className = 'tribute-date'; d.textContent = fechas(h);
    b.append(marco, n, d);
    if (neo){ var v = document.createElement('span'); v.className = 'tribute-ver'; v.textContent = 'Ver homenaje'; b.appendChild(v); }
    return b;
  }

  function pintar(items){
    var cinta = items.length >= 6;   // con pocos, quietos y centrados: repetirlos se ve mal
    track.textContent = '';
    track.classList.toggle('is-static', !cinta);
    if (toggle) toggle.parentElement.hidden = !cinta;
    items.forEach(function(h){ track.appendChild(tarjeta(h, false)); });
    if (cinta){
      items.forEach(function(h){ track.appendChild(tarjeta(h, true)); });
      track.style.animationDuration = Math.max(40, items.length * 8) + 's';
    }
  }

  function traer(q){
    return fetch(API + (q ? '?q=' + encodeURIComponent(q) : ''))
      .then(function(r){ if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(function(d){ if (!d.ok) throw new Error('respuesta'); return d.items; });
  }

  var nota = document.getElementById('tributeNote');
  function sinDatos(){
    nota.textContent = 'Vea los homenajes en ';
    var a = document.createElement('a'); a.href = 'https://werchow.neo.hn/'; a.target = '_blank'; a.rel = 'noopener';
    a.textContent = 'Neo Homenajes'; nota.appendChild(a);
    if (toggle) toggle.parentElement.hidden = true;
  }
  traer('').then(function(items){
    if (!items.length){ sinDatos(); return; }
    pintar(items);
    search.hidden = false;
    nota.textContent = 'Toque una foto para ver el homenaje y dejar su mensaje';
    document.getElementById('tributeLead').textContent = 'Un espacio para recordar a quienes ya no están.';
  }).catch(sinDatos);

  search.addEventListener('submit', function(e){
    e.preventDefault();
    var q = document.getElementById('tributeQ').value.trim();
    status.textContent = 'Buscando…';
    traer(q).then(function(items){
      if (!items.length){
        status.textContent = 'No encontramos homenajes recientes con ese nombre. ';
        var a = document.createElement('a'); a.href = 'https://werchow.neo.hn/'; a.target = '_blank'; a.rel = 'noopener';
        a.textContent = 'Buscar en el archivo de Neo'; status.appendChild(a); return;
      }
      pintar(items);
      status.textContent = q ? (items.length === 1 ? '1 homenaje encontrado.' : items.length + ' homenajes encontrados.') : '';
    }).catch(function(){ status.textContent = 'No se pudo buscar en este momento. Intente de nuevo.'; });
  });
})();
