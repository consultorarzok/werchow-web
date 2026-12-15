// Crea el workflow "Sync Neo" (cada hora) y hace la primera carga con un disparador temporal.
const fs=require('fs'),{execFileSync}=require('child_process'),crypto=require('crypto');
const api=(m,r,b)=>{const a=[__dirname+'/n8n-api.js',m,r];if(b){fs.writeFileSync(__dirname+'/tmp-wf.json',JSON.stringify(b));a.push(__dirname+'/tmp-wf.json');}return JSON.parse(execFileSync('node',a).toString());};
const code=`// Why Code: convierte "dd/mm/aaaa — dd/mm/aaaa" y nombres en mayúsculas; ningún nodo nativo lo hace.
const items = $input.first().json.items || [];
const MENORES = ['de','del','la','las','los','y','e'];
const nombre = (s) => {
  const t = String(s || '').replace(/\\s+/g, ' ').trim();
  if (t !== t.toUpperCase()) return t;
  return t.toLocaleLowerCase('es').split(' ').map((p, i) => i && MENORES.includes(p) ? p
    : p.replace(/(^|[-'’(])(\\p{L})/gu, (m, a, l) => a + l.toLocaleUpperCase('es'))).join(' ');
};
const iso = (s) => {
  const m = /^(\\d{2})\\/(\\d{2})\\/(\\d{4})$/.exec(String(s || '').trim());
  if (!m) return null;
  const v = m[3] + '-' + m[2] + '-' + m[1], d = new Date(v + 'T12:00:00Z');
  return !isNaN(d) && d.toISOString().slice(0, 10) === v && m[3] >= '1880' ? v : null;
};
const lista = items.map((x) => {
  const f = String(x.fechas || '').split(/[—–-]/).map(iso);
  if (f[0] && f[1] && f[0] > f[1]) f.reverse();
  return { hash: x.hash, nombre: nombre(x.name), nacimiento: f.length > 1 ? f[0] : null, fallecimiento: f.length > 1 ? f[1] : f[0] || null,
    foto_url: x.foto || x.fotoFallback, enlace: 'https://werchow.neo.hn/?n_homenaje=' + x.hash + '&lang=es' };
});
return [{ json: { lista: JSON.stringify(lista) } }];`;
const path='tmp-wh-'+crypto.randomBytes(16).toString('hex');
const nodes=[
 {id:'n1',name:'Cada hora',type:'n8n-nodes-base.scheduleTrigger',typeVersion:1.2,position:[0,0],parameters:{rule:{interval:[{field:'hours',hoursInterval:1,triggerAtMinute:17}]}}},
 {id:'n2',name:'Leer Neo',type:'n8n-nodes-base.httpRequest',typeVersion:4.2,position:[240,0],retryOnFail:true,maxTries:3,waitBetweenTries:5000,
  parameters:{url:'https://werchow.neo.hn/api/carousel-search?cliente=werchow&mas=1',options:{timeout:30000,response:{response:{responseFormat:'json'}}}}},
 {id:'n3',name:'Ordenar datos',type:'n8n-nodes-base.code',typeVersion:2,position:[480,0],parameters:{jsCode:code}},
 {id:'n4',name:'Guardar',type:'n8n-nodes-base.postgres',typeVersion:2.5,position:[720,0],retryOnFail:true,maxTries:3,waitBetweenTries:5000,
  parameters:{operation:'executeQuery',query:'select web_homenajes_neo($1::jsonb) as r',options:{queryReplacement:'={{ [ $json.lista ] }}'}},credentials:{postgres:{id:'ze38RRrK2nYWe4Il',name:'Supabase Werchow'}}}];
const to=(n)=>({main:[[{node:n,type:'main',index:0}]]});
const conn={'Cada hora':to('Leer Neo'),'Leer Neo':to('Ordenar datos'),'Ordenar datos':to('Guardar')};
const settings={executionOrder:'v1',timezone:'America/Argentina/Jujuy',saveDataErrorExecution:'all',saveDataSuccessExecution:'none'};
const name='Werchow Web - Homenajes desde Neo (cada hora)';
const tmp={id:'t',name:'Primera carga',type:'n8n-nodes-base.webhook',typeVersion:2,position:[0,200],webhookId:path,parameters:{httpMethod:'GET',path,responseMode:'lastNode'}};
(async()=>{
 const c=api('POST','/workflows',{name,settings,nodes:[...nodes,tmp],connections:{...conn,'Primera carga':to('Leer Neo')}});
 console.log('workflow',c.id);
 api('POST',`/workflows/${c.id}/activate`);
 try{let r;for(let i=0;i<6;i++){await new Promise(z=>setTimeout(z,4000));r=await fetch('https://n8n.consultorarz.com/webhook/'+path);if(r.status!==404)break;}console.log(r.status,await r.text());}
 finally{
  api('PUT','/workflows/'+c.id,{name,settings:{executionOrder:'v1'},nodes,connections:conn});
  api('POST',`/workflows/${c.id}/deactivate`);api('POST',`/workflows/${c.id}/activate`);
  const v=api('GET','/workflows/'+c.id);
  console.log('activo',v.active,'nodos',(v.activeVersion||v).nodes.map(n=>n.name).join(' > '),'settings',JSON.stringify(v.settings));
  fs.unlinkSync(__dirname+'/tmp-wf.json');
 }
})();
