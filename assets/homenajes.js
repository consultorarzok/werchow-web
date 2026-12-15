(function(){
  var track = document.getElementById('tributeTrack');
  if (!track) return;

  /* ---------- Homenajes reales ----------
     Si no hay ninguno (o el servicio no responde) queda un enlace a Neo. */
  var API = 'https://n8n.consultorarz.com/webhook/werchow-homenajes';
  var search = document.getElementById('tributeSearch');
  var status = document.getElementById('tributeStatus');
  var toggle = document.querySelector('[data-motion-toggle="tributeTrack"]');

  function fecha(iso){ return iso.split('-').reverse().join('/'); }
  function fechas(h){ return [h.nacimiento, h.fallecimiento].filter(Boolean).map(fecha).join(' – '); }

  // Los de Neo llevan a su homenaje en Neo; los del panel, a su página en esta web.
  function tarjeta(h, copia){
    var neo = h.origen === 'neo';
    var b = document.createElement('a');
    b.className = 'tribute';
    b.href = neo ? h.enlace : 'homenaje.html?id=' + encodeURIComponent(h.id);
    if (neo){ b.target = '_blank'; b.rel = 'noopener'; }
    if (copia){ b.setAttribute('aria-hidden', 'true'); b.tabIndex = -1; }
    var marco = document.createElement('span'); marco.className = 'tribute-portrait';
    var img = document.createElement('img'); img.alt = ''; img.referrerPolicy = 'no-referrer';
    img.onerror = function(){ marco.textContent = h.nombre.charAt(0); };
    img.src = neo ? h.foto_url : API + '-foto?id=' + encodeURIComponent(h.id) + '&v=' + h.v + '&t=mini';
    marco.appendChild(img);
    var n = document.createElement('span'); n.className = 'tribute-name'; n.textContent = h.nombre;
    var d = document.createElement('span'); d.className = 'tribute-date'; d.textContent = fechas(h);
    b.append(marco, n, d);
    var v = document.createElement('span'); v.className = 'tribute-ver'; v.textContent = 'Ver homenaje'; b.appendChild(v);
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
