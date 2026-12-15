# Suma al workflow de homenajes: ver una página, foto de un mensaje y dejar un mensaje/vela. Guarda copia antes.
import json,subprocess,uuid,time
def api(m,r,b=None):
    a=['node','n8n-api.js',m,r]
    if b is not None: open('tmp-wf.json','w').write(json.dumps(b)); a.append('tmp-wf.json')
    return json.loads(subprocess.check_output(a))
ID='MzIODIN7SBPsRB0t'
w=api('GET','/workflows/'+ID)
open('respaldo-homenajes-%d.json'%time.time(),'w').write(json.dumps(w))
nodes,con=w['nodes'],w['connections']
assert not any(n['name']=='Ver homenaje' for n in nodes)
by={n['name']:n for n in nodes}
ORIG=by['Lista publica']['parameters']['options']['allowedOrigins']
PG=by['Leer publicados']['credentials']
def add(name,t,v,x,y,p,**k):
    nodes.append(dict(id=str(uuid.uuid5(uuid.NAMESPACE_URL,name)),name=name,type='n8n-nodes-base.'+t,typeVersion=v,position=[x,y],parameters=p,**k))
def link(a,b,o=0):
    m=con.setdefault(a,{'main':[]})['main']
    while len(m)<=o:m.append([])
    m[o].append({'node':b,'type':'main','index':0})
def wh(name,method,path,y):
    add(name,'webhook',2,0,y,{'httpMethod':method,'path':path,'responseMode':'responseNode','options':{'allowedOrigins':ORIG}},webhookId=str(uuid.uuid5(uuid.NAMESPACE_URL,path)))
def pg(name,y,q,rep):
    add(name,'postgres',2.5,260,y,{'operation':'executeQuery','query':q,'options':{'queryReplacement':rep}},credentials=PG,onError='continueErrorOutput')
ERR=by['Error lista']['parameters']
def resp(name,x,y):
    add(name,'respondToWebhook',1.1,x,y,{'respondWith':'json','responseBody':'={{ JSON.stringify($json.r) }}','options':{'responseCode':200,'responseHeaders':{'entries':[{'name':'Cache-Control','value':'no-store'}]}}})
def simple(web,method,path,y,q,rep,etq):
    wh(web,method,path,y); pg(etq+' (base)',y,q,rep); resp('Responder '+etq,520,y-60); add('Error '+etq,'respondToWebhook',1.1,520,y+80,json.loads(json.dumps(ERR)))
    link(web,etq+' (base)'); link(etq+' (base)','Responder '+etq); link(etq+' (base)','Error '+etq,1)
simple('Ver homenaje','GET','werchow-homenaje',940,'select web_homenajes_ver($1) as r',"={{ [ String($json.query.id || '').slice(0, 40) ] }}",'pagina')
simple('Dejar mensaje','POST','werchow-homenaje-dejar',1180,'select web_homenajes_dejar($1::jsonb) as r','={{ [ JSON.stringify($json.body || {}) ] }}','envio')
# foto de un mensaje aprobado: misma cadena que la foto del homenaje
wh('Foto de mensaje','GET','werchow-homenaje-foto',1420)
pg('Leer foto de mensaje',1420,"select web_homenajes_mensaje_foto($1)->>'foto' as foto","={{ [ String($json.query.id || '').slice(0, 40) ] }}")
for old,new,x,y in [('Hay foto','Hay foto de mensaje',500,1360),('Armar imagen','Armar foto de mensaje',740,1320),('Responder foto','Responder foto de mensaje',980,1320),('Foto no encontrada','Mensaje sin foto',740,1480),('Error foto','Error foto de mensaje',500,1550)]:
    o=json.loads(json.dumps(by[old])); o.update(name=new,id=str(uuid.uuid5(uuid.NAMESPACE_URL,new)),position=[x,y]); o.pop('webhookId',None); nodes.append(o)
# que ocultar un mensaje se note enseguida
for h in by['Responder foto']['parameters']['options']['responseHeaders']['entries']: pass
next(n for n in nodes if n['name']=='Responder foto de mensaje')['parameters']['options']['responseHeaders']['entries'][1]['value']='public, max-age=60'
link('Foto de mensaje','Leer foto de mensaje');link('Leer foto de mensaje','Hay foto de mensaje');link('Leer foto de mensaje','Error foto de mensaje',1)
link('Hay foto de mensaje','Armar foto de mensaje');link('Hay foto de mensaje','Mensaje sin foto',1);link('Armar foto de mensaje','Responder foto de mensaje')
by['Operar']['parameters']['query']='select web_homenajes_panel($1::jsonb) as r'
api('PUT','/workflows/'+ID,{'name':w['name'],'nodes':nodes,'connections':con,'settings':{'executionOrder':'v1'}})
api('POST',f'/workflows/{ID}/deactivate');api('POST',f'/workflows/{ID}/activate')
v=api('GET','/workflows/'+ID);print('activo',v['active'],'nodos',len((v.get('activeVersion') or v)['nodes']),v['settings'].get('timezone'))
