// Prueba completa con un homenaje ficticio que se borra al final (usa el panel y la página desde los archivos locales).
const puppeteer=require('/root/.npm/_npx/d8f5150eb0bc611a/node_modules/puppeteer'),fs=require('fs'),path=require('path');
const REPO='/root/werchow-web-repo',BASE='https://consultorarzok.github.io/werchow-web/',OUT='/tmp/claude-0/s/985419957871/scratchpad';
const clave=fs.readFileSync(__dirname+'/clave.txt','utf8').trim().split('\n')[0].trim();
const API='https://n8n.consultorarz.com/webhook/werchow-homenaje';
const T={'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.woff2':'font/woff2'};
const admin=b=>fetch(API+'s-admin',{method:'POST',headers:{'Content-Type':'application/json','X-Clave':clave},body:JSON.stringify(b)}).then(r=>r.json());
const espera=ms=>new Promise(z=>setTimeout(z,ms));
(async()=>{const b=await puppeteer.launch({args:['--no-sandbox']});let id;const err=[];
const abrir=async(u,w,tema)=>{const p=await b.newPage();await p.setViewport({width:w,height:850});await p.emulateMediaFeatures([{name:'prefers-color-scheme',value:tema}]);
 p.on('pageerror',e=>err.push(e.message));p.on('console',m=>m.type()==='error'&&err.push(m.text()));await p.setRequestInterception(true);
 p.on('request',r=>{const x=r.url();if(!x.startsWith(BASE))return r.continue();const f=path.join(REPO,x.slice(BASE.length).split('?')[0]);
  fs.existsSync(f)?r.respond({body:fs.readFileSync(f),contentType:T[path.extname(f)]||'application/octet-stream'}):r.respond({status:404,body:''});});
 await p.goto(BASE+u,{waitUntil:'networkidle2',timeout:60000});return p;};
try{
 // 1) cargar desde el panel, como el personal
 const p=await abrir('panel.html',1280,'light');await p.type('#clave',clave);await p.click('#ingreso button[type=submit]');await p.waitForSelector('#panel:not([hidden])');
 const valores={nombre:'Prueba Del Sistema',nacimiento:'1950-03-02',fallecimiento:'2026-12-10',mensaje:'Texto de prueba, se borra enseguida.',frase:'El amor permanece',velatorio_lugar:'Sala de prueba',velatorio_dir:'Independencia 1185, San Salvador de Jujuy',velatorio_desde:'2026-12-10T20:00',velatorio_hasta:'2026-12-11T12:00',salida:'2026-12-11T12:00',destino_lugar:'Cementerio de prueba',destino_hora:'2026-12-11T14:00'};
 await p.evaluate(v=>{for(const k in v){document.getElementById(k).value=v[k];document.getElementById(k).dispatchEvent(new Event('input',{bubbles:true}));}},valores);
 await (await p.$('#foto')).uploadFile(REPO+'/assets/homenajes/hugo-medina.jpg');await espera(1500);
 await p.click('#revisar');await p.waitForSelector('#confirma[open]');await p.click('#cSi');await espera(5000);
 console.log('panel:',await p.$eval('#aviso',e=>e.textContent),await p.$eval('#cargaMsg',e=>e.textContent));
 const l=await admin({accion:'listar',q:'Prueba Del Sistema'});id=l.items[0].id;console.log('servicio guardado:',JSON.stringify(l.items[0].servicio));
 // 2) visitante: vela y mensaje con foto
 const v=await abrir('homenaje.html?id='+id,390,'light');await v.bringToFront();await v.waitForSelector('#hmTodo:not([hidden])');
 await v.click('[data-gesto=vela]');await espera(2500);
 await v.type('#hmDe','Visitante de prueba');await v.type('#hmPar','prueba');await v.type('#hmMsj','Mensaje de prueba <b>sin formato</b>');
 await (await v.$('#hmAdj')).uploadFile(REPO+'/assets/homenajes/lucas-ibarra.jpg');await v.click('#hmForm button');await espera(5000);
 console.log('envío:',await v.$eval('#hmFormMsg',e=>e.textContent));
 let d=await (await fetch(API+'?id='+id)).json();console.log('antes de aprobar: velas',d.velas,'mensajes',d.mensajes.length);
 // 3) aprobar desde el panel
 await p.bringToFront();await p.click('#msjRecargar');await espera(3500);console.log('panel:',await p.$eval('#msjEstado',e=>e.textContent));
 await p.screenshot({path:OUT+'/panel.png',fullPage:true});
 await p.evaluate(()=>[...document.querySelectorAll('.pn-msj button')].find(x=>x.textContent==='Publicar').click());await espera(4000);
 d=await (await fetch(API+'?id='+id)).json();console.log('después de aprobar: mensajes',d.mensajes.length,'foto',(await fetch(API+'-foto?id='+d.mensajes[0].id)).status);
 for(const [w,t] of [[390,'light'],[1280,'dark']]){const q=await abrir('homenaje.html?id='+id,w,t);await q.bringToFront();await q.waitForSelector('#hmTodo:not([hidden])');await espera(2500);
  console.log(w,t,'desborde',await q.evaluate(()=>document.documentElement.scrollWidth-innerWidth),'etiqueta interpretada',await q.$$eval('.hm-m-texto b',x=>x.length));await q.screenshot({path:`${OUT}/pag-${w}.png`,fullPage:true});}
 const h=await abrir('homenajes.html',1280,'light');await h.waitForSelector('a.tribute');console.log('enlace en la lista:',await h.$eval(`a.tribute[href*="${id}"]`,e=>e.getAttribute('href')));
}finally{
 if(id){console.log('borrado:',(await admin({accion:'eliminar',id})).ok,'quedan',(await (await fetch(API+'?id='+id)).json()).ok?'VISIBLE':'nada');
  console.log('pendientes:',(await admin({accion:'listar'})).pendientes);}
 console.log('errores:',err.join(' | ')||'ninguno');await b.close();}})();
