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
     Si no hay ninguno cargado (o el servicio no responde) quedan las tarjetas de ejemplo. */
  var API = 'https://n8n.consultorarz.com/webhook/werchow-homenajes';
  var search = document.getElementById('tributeSearch');
  var status = document.getElementById('tributeStatus');
  var toggle = document.querySelector('[data-motion-toggle="tributeTrack"]');

  function fecha(iso){ return iso.split('-').reverse().join('/'); }

  function tarjeta(h, copia){
    var base = API + '-foto?id=' + encodeURIComponent(h.id) + '&v=' + h.v;
    var b = document.createElement('button');
    b.type = 'button'; b.className = 'tribute';
    if (copia){ b.setAttribute('aria-hidden', 'true'); b.tabIndex = -1; }
    b.dataset.name = h.nombre;
    b.dataset.dates = (h.nacimiento ? fecha(h.nacimiento) + ' – ' : '') + fecha(h.fallecimiento);
    b.dataset.message = h.mensaje || '';
    b.dataset.photo = base;
    var marco = document.createElement('span'); marco.className = 'tribute-portrait';
    var img = document.createElement('img'); img.alt = ''; img.loading = 'lazy'; img.src = base + '&t=mini';
    marco.appendChild(img);
    var n = document.createElement('span'); n.className = 'tribute-name'; n.textContent = h.nombre;
    var d = document.createElement('span'); d.className = 'tribute-date'; d.textContent = b.dataset.dates;
    b.append(marco, n, d);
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

  traer('').then(function(items){
    if (!items.length) return;
    pintar(items);
    search.hidden = false;
    document.getElementById('tributeNote').textContent = 'Toque una foto o un nombre para ver el homenaje completo';
    document.getElementById('tributeLead').textContent = 'Un espacio para recordar a quienes ya no están.';
  }).catch(function(){});

  search.addEventListener('submit', function(e){
    e.preventDefault();
    var q = document.getElementById('tributeQ').value.trim();
    status.textContent = 'Buscando…';
    traer(q).then(function(items){
      if (!items.length){ status.textContent = 'No encontramos homenajes con ese nombre.'; return; }
      pintar(items);
      status.textContent = q ? (items.length === 1 ? '1 homenaje encontrado.' : items.length + ' homenajes encontrados.') : '';
    }).catch(function(){ status.textContent = 'No se pudo buscar en este momento. Intente de nuevo.'; });
  });
})();
