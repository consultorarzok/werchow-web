import json,subprocess,time
def api(m,r,b=None):
    a=['node','n8n-api.js',m,r]
    if b is not None: open('tmp-wf.json','w').write(json.dumps(b)); a.append('tmp-wf.json')
    return json.loads(subprocess.check_output(a))
ID='zwx8wu6qoZqcFDhH'
w=api('GET','/workflows/'+ID); open('respaldo-neo-%d.json'%time.time(),'w').write(json.dumps(w))
nodes,con=w['nodes'],w['connections']
assert not any(n['name']=='Cuales leer' for n in nodes)
pg=next(n for n in nodes if n['name']=='Guardar')['credentials']
def add(id,name,t,v,x,p,**k): nodes.append(dict(id=id,name=name,type='n8n-nodes-base.'+t,typeVersion=v,position=[x,0],parameters=p,**k))
add('n5','Cuales leer','postgres',2.5,960,{'operation':'executeQuery','query':'select hash, fallecimiento::text as fallecimiento from web_homenajes_neo_pendientes()','options':{}},credentials=pg,retryOnFail=True,maxTries=3,waitBetweenTries=5000)
add('n6','Leer cada homenaje','httpRequest',4.2,1200,{'url':'=https://werchow.neo.hn/portal?n_homenaje={{ $json.hash }}&lang=es','options':{'timeout':30000,'batching':{'batch':{'batchSize':1,'batchInterval':1500}},'response':{'response':{'responseFormat':'text','outputPropertyName':'data'}}}},onError='continueRegularOutput',retryOnFail=True,maxTries=2,waitBetweenTries=5000)
add('n7','Sacar datos del servicio','code',2,1440,{'jsCode':open('detalle-neo.js').read()})
add('n8','Guardar servicio','postgres',2.5,1680,{'operation':'executeQuery','query':'select web_homenajes_neo_detalle($1::jsonb) as r','options':{'queryReplacement':'={{ [ $json.lista ] }}'}},credentials=pg,retryOnFail=True,maxTries=3,waitBetweenTries=5000)
chain=['Guardar','Cuales leer','Leer cada homenaje','Sacar datos del servicio','Guardar servicio']
for a,b in zip(chain,chain[1:]): con[a]={'main':[[{'node':b,'type':'main','index':0}]]}
api('PUT','/workflows/'+ID,{'name':w['name'],'nodes':nodes,'connections':con,'settings':{'executionOrder':'v1'}})
api('POST',f'/workflows/{ID}/deactivate');api('POST',f'/workflows/{ID}/activate')
v=api('GET','/workflows/'+ID);print('activo',v['active'],[n['name'] for n in (v.get('activeVersion') or v)['nodes']])
