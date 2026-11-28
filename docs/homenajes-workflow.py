import json,uuid
PG={"postgres":{"id":"ze38RRrK2nYWe4Il","name":"Supabase Werchow"}}
CLAVE={"httpHeaderAuth":{"id":"uN2R3LEMBh6u4wKF","name":"Werchow Web - Clave panel de homenajes"}}
ORIG="https://consultorarzok.github.io,https://www.werchow.com.ar,https://werchow.com.ar"
nodes=[];con={}
def n(name,t,v,x,y,p,**k):
    d={"id":str(uuid.uuid5(uuid.NAMESPACE_URL,name)),"name":name,"type":"n8n-nodes-base."+t,"typeVersion":v,"position":[x,y],"parameters":p};d.update(k);nodes.append(d)
def link(a,b,o=0):
    m=con.setdefault(a,{"main":[]})["main"]
    while len(m)<=o:m.append([])
    m[o].append({"node":b,"type":"main","index":0})
def wh(name,method,path,y,auth=False):
    p={"httpMethod":method,"path":path,"responseMode":"responseNode","options":{"allowedOrigins":ORIG}}
    k={"webhookId":str(uuid.uuid5(uuid.NAMESPACE_URL,path))}
    if auth:p["authentication"]="headerAuth";k["credentials"]=CLAVE
    n(name,"webhook",2,0,y,p,**k)
def pg(name,y,q,rep):
    n(name,"postgres",2.5,260,y,{"operation":"executeQuery","query":q,"options":{"queryReplacement":rep}},credentials=PG,onError="continueErrorOutput",retryOnFail=False)
def resp(name,x,y,body,code=200,cache="no-store"):
    n(name,"respondToWebhook",1.1,x,y,{"respondWith":"json","responseBody":body,"options":{"responseCode":code,"responseHeaders":{"entries":[{"name":"Cache-Control","value":cache}]}}})
ERR='={{ JSON.stringify({ ok: false, error: "No se pudo completar la operación. Intente de nuevo en unos minutos." }) }}'

wh("Lista publica","GET","werchow-homenajes",0)
pg("Leer publicados",0,"select web_homenajes_publicos($1) as r","={{ [ String($json.query.q || '').slice(0, 60) ] }}")
resp("Responder lista",520,-60,"={{ JSON.stringify($json.r) }}",cache="public, max-age=60")
resp("Error lista",520,80,ERR,500)
link("Lista publica","Leer publicados");link("Leer publicados","Responder lista");link("Leer publicados","Error lista",1)

wh("Foto publica","GET","werchow-homenajes-foto",300)
pg("Leer foto",300,"select web_homenajes_foto($1, $2)->>'foto' as foto","={{ [ String($json.query.id || '').slice(0, 40), $json.query.t === 'mini' ? 'mini' : 'grande' ] }}")
n("Hay foto","if",2.2,500,240,{"conditions":{"options":{"caseSensitive":True,"leftValue":"","typeValidation":"loose","version":2},"conditions":[{"id":"c1","leftValue":"={{ $json.foto }}","rightValue":"","operator":{"type":"string","operation":"notEmpty","singleValue":True}}],"combinator":"and"},"options":{}})
n("Armar imagen","convertToFile",1.1,740,200,{"operation":"toBinary","sourceProperty":"foto","options":{"mimeType":"image/jpeg","fileName":"homenaje.jpg"}})
n("Responder foto","respondToWebhook",1.1,980,200,{"respondWith":"binary","options":{"responseHeaders":{"entries":[{"name":"Content-Type","value":"image/jpeg"},{"name":"Cache-Control","value":"public, max-age=3600"},{"name":"X-Content-Type-Options","value":"nosniff"}]}}})
resp("Foto no encontrada",740,360,'={{ JSON.stringify({ ok: false }) }}',404)
resp("Error foto",500,430,ERR,500)
link("Foto publica","Leer foto");link("Leer foto","Hay foto");link("Hay foto","Armar imagen");link("Hay foto","Foto no encontrada",1);link("Armar imagen","Responder foto");link("Leer foto","Error foto",1)

wh("Panel (con clave)","POST","werchow-homenajes-admin",640,True)
pg("Operar",640,"select web_homenajes_admin($1::jsonb) as r","={{ [ JSON.stringify($json.body || {}) ] }}")
resp("Responder panel",520,580,"={{ JSON.stringify($json.r) }}")
resp("Error panel",520,720,ERR,500)
link("Panel (con clave)","Operar");link("Operar","Responder panel");link("Operar","Error panel",1)
json.dump({"nodes":nodes,"connections":con},open('workflow.json','w'),ensure_ascii=False,separators=(',',':'))
