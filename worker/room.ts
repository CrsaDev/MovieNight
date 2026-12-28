import {GameError,type Action} from '../lib/game'
import {execute,parse,failure,type Row,type Store} from './service'
import {catalogResponse} from './tmdb'
const json=(data:unknown,status=200)=>Response.json(data,{status,headers:{'cache-control':'private, no-store'}})
function d1(db:D1Database):Store{
  return {
    async prune(now){await db.prepare('DELETE FROM rooms WHERE expires <= ?').bind(now).run()},
    async read(code){return db.prepare('SELECT version,state,expires FROM rooms WHERE code=?').bind(code).first<Row>()},
    async write(code,expected,data){
      const stmt=!data?db.prepare('DELETE FROM rooms WHERE code=? AND version=?').bind(code,expected)
        :expected===0?db.prepare('INSERT OR IGNORE INTO rooms (code,version,expires,state) VALUES (?,1,?,?)').bind(code,data.expires,data.state)
        :db.prepare('UPDATE rooms SET version=?,state=?,expires=? WHERE code=? AND version=?').bind(data.version,data.state,data.expires,code,expected)
      return !!(await stmt.run()).meta.changes
    }
  }
}

function live(db:D1Database){
  const pair=new WebSocketPair()
  const [client,server]=[pair[0],pair[1]]
  server.accept()
  let binding:Action|undefined
  let busy=false,version=-1,lastSend=0,lastBeat=Date.now()
  let timer:ReturnType<typeof setTimeout>
  const end=()=>clearTimeout(timer)
  const push=async()=>{
    if(!binding||busy||server.readyState!==1)return
    if(Date.now()-lastBeat>45000){server.close(1000);return}
    busy=true
    try{
      const data=await execute(d1(db),binding)
      if(data.room && (data.room.version!==version || Date.now()-lastSend>5000)){
        version=data.room.version
        lastSend=Date.now()
        server.send(JSON.stringify({room:data.room}))
      }
    }catch(e){
      if(server.readyState===1){
        server.send(JSON.stringify(failure(e)))
        server.close(1000)
      }
    }finally{
      busy=false
      if(server.readyState===1)timer=setTimeout(push,1200)
    }
  }
  server.addEventListener('message',event=>{
    if(event.data==='ping'){lastBeat=Date.now();return}
    if(binding)return
    try{
      const input=parse(event.data)
      if(input.type!=='sync'||!input.token)throw new GameError('Connessione non valida.')
      binding=input
      void push()
    }catch{server.close(1008)}
  })
  server.addEventListener('close',end)
  server.addEventListener('error',end)
  return new Response(null,{status:101,webSocket:client})
}
type Env={DB?:D1Database;TMDB_API_KEY?:string}
export async function handleRoom(request:Request,env:Env){
  const origin=request.headers.get('origin')
  const pages=origin==='https://crsadev.github.io'
  if(origin&&!pages&&new URL(origin).host!==new URL(request.url).host&&new URL(origin).host!==request.headers.get('host'))return json({error:'Origine non valida.'},403)
  const response=request.method==='OPTIONS'?new Response(null,{status:204}):
    new URL(request.url).pathname==='/api/films'?await catalogResponse(request,env.TMDB_API_KEY||''):await api(request,env)
  if(pages&&response.status!==101){
    response.headers.set('Access-Control-Allow-Origin',origin)
    response.headers.set('Access-Control-Allow-Methods','GET,POST,OPTIONS')
    response.headers.set('Access-Control-Allow-Headers','Content-Type')
    response.headers.set('Vary','Origin')
  }
  return response
}
async function api(request:Request,env:Env){
  const db=env.DB
  if(!db)return json({error:'Stanze temporaneamente non disponibili.'},503)
  if(request.headers.get('upgrade')?.toLowerCase()==='websocket')return live(db)
  if(request.method!=='POST'||!request.headers.get('content-type')?.startsWith('application/json'))return json({error:'Richiesta non valida.'},400)
  try{return json(await execute(d1(db),parse(await request.text()),env.TMDB_API_KEY))}
  catch(e){const data=failure(e);return json(data,data.status)}
}
