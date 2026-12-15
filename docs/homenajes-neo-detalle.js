// Why Code: saca velatorio, salida y cementerio del HTML de cada homenaje de Neo; ningún nodo nativo arma esas fechas.
const pedidos = $('Cuales leer').all().map((i) => i.json);
const limpio = (s) => String(s || '').replace(/<[^>]+>/g, ' ').replace(/&#0*39;|&#x27;/gi, "'").replace(/&quot;/g, '"')
  .replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
const out = [];
$input.all().forEach((it, i) => {
  const html = String(it.json.data || '').replace(/<svg[\s\S]*?<\/svg>/g, '');
  const p = pedidos[i];
  if (!p || !html.includes('pt-hero-name')) return;
  const fall = String(p.fallecimiento || '').slice(0, 10);
  // Neo escribe "24/10 22:30hs" sin año: es el del fallecimiento (o el siguiente si cruzó diciembre).
  const momento = (s) => {
    const m = /(\d{1,2})\/(\d{1,2})\s+(\d{1,2}):(\d{2})/.exec(s || '');
    if (!m || !fall) return null;
    let anio = +fall.slice(0, 4);
    if (+fall.slice(5, 7) === 12 && +m[2] === 1) anio += 1;
    const dos = (n) => String(n).padStart(2, '0');
    const v = anio + '-' + dos(m[2]) + '-' + dos(m[1]) + 'T' + dos(m[3]) + ':' + m[4];
    const d = new Date(v + ':00Z');
    return !isNaN(d) && d.toISOString().slice(0, 16) === v ? v : null;
  };
  const r = { hash: p.hash, velatorio_lugar: null, velatorio_dir: null, velatorio_desde: null, velatorio_hasta: null, salida: null, destino_tipo: null, destino_lugar: null, destino_hora: null };
  let hallados = 0;
  for (const bloque of html.split(/class="hs-activity">/).slice(1)) {
    const tipo = limpio((/class="hs-activity-type">([\s\S]*?)<\/span>/.exec(bloque) || [])[1]);
    const nombre = limpio((/class="hs-activity-name">([\s\S]*?)<\/p>/.exec(bloque) || [])[1]) || null;
    const datos = [...bloque.matchAll(/class="hs-activity-detail">\s*<span[^>]*>([\s\S]*?)<\/span>/g)].map((m) => limpio(m[1])).filter(Boolean);
    if (/^velatorio/i.test(tipo)) {
      r.velatorio_lugar = nombre;
      // a veces Neo lo escribe en un solo renglón: "10/11 12:00hs a 22:00hs"
      const corrido = /^(\d{1,2}\/\d{1,2})\s+(\d{1,2}:\d{2})\s*hs\s+a\s+(\d{1,2}:\d{2})\s*hs$/i;
      const r1 = datos.map((d) => corrido.exec(d)).find(Boolean);
      r.velatorio_desde = r1 ? momento(r1[1] + ' ' + r1[2]) : momento(datos.find((d) => /^desde/i.test(d)));
      r.velatorio_hasta = r1 ? momento(r1[1] + ' ' + r1[3]) : momento(datos.find((d) => /^hasta/i.test(d)));
      r.velatorio_dir = datos.find((d) => !/^(desde|hasta)/i.test(d) && !corrido.test(d)) || null;
    } else if (/^(cementerio|crematorio)/i.test(tipo)) {
      r.destino_tipo = /^crem/i.test(tipo) ? 'Crematorio' : 'Cementerio';
      r.destino_lugar = nombre;
      r.destino_hora = momento(datos.find((d) => momento(d)));
    } else if (/^salida/i.test(tipo)) r.salida = momento(nombre);
    else continue;
    hallados++;
  }
  if (hallados) out.push(r);   // si Neo cambia su página no se borra lo ya guardado
});
return [{ json: { lista: JSON.stringify(out) } }];
