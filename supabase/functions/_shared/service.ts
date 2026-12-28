import {change,createRoom,GameError,generateCode,view,type Room,type Action,type Selection} from './lib/game.ts'
import {prepare} from './tmdb.ts'

export type Row={version:number;expires:number;state:string}
export type Store={
  rpc?:import('./postgres.ts').Rpc
  prune:(time:number)=>Promise<void>
  read:(code:string)=>Promise<Row|null>
  write:(code:string,expected:number,value:Row|null,channel:string)=>Promise<boolean>
}
const ttl=6*60*60*1000
export async function execute(store:Store,a:Action,key=''){
  if(a.type==='create'){
    await store.prune(Date.now())
    for(let n=0;n<6;n++){
      const code=generateCode()
      const room=createRoom(code,a)
      if(await store.write(code,0,{version:1,expires:Date.now()+ttl,state:JSON.stringify(room)},room.channel)){
        const token=room.members[0].token
        return {token,room:view(room,token,1)}
      }
    }
    throw new GameError('Riprova tra qualche secondo.',503)
  }
  if(typeof a.code!=='string'||!/^[A-Z0-9]{6}$/.test(a.code))throw new GameError('Inserisci il codice di 6 caratteri.')
  let selection:Selection|undefined,lastSettings=''
  for(let n=0;n<15;n++){
    const current=await store.read(a.code)
    if(!current||current.expires<=Date.now())throw new GameError('Stanza non trovata o scaduta. Controlla il codice.',404)
    const r:Room=JSON.parse(current.state)
    if(a.type==='start'){
      const settings=JSON.stringify([r.settings,r.members.length])
      if(!selection||lastSettings!==settings){
        change(structuredClone(r),a) // Check host and readiness before any API call.
        selection=await prepare(r.settings,key,r.members.length,store.rpc)
        lastSettings=settings
      }
    }
    const {token,dirty}=change(r,a,selection)
    const version=current.version+(dirty?1:0)
    if(dirty&&!await store.write(r.code,current.version,r.members.length?
      {version,expires:Date.now()+ttl,state:JSON.stringify(r)}:null,r.channel))continue
    return {token,room:a.type==='leave'?null:view(r,token,version)}
  }
  throw new GameError('La stanza si sta aggiornando. Riprova.',409)
}

export function failure(e:unknown){
  if(e instanceof GameError)return {error:e.message,status:e.status}
  return {error:'Connessione interrotta. Riprova tra poco.',status:503}
}
export function parse(raw:unknown){
  if(typeof raw!=='string'||raw.length>16384)throw new GameError('Richiesta non valida.')
  try{
    const a=JSON.parse(raw)
    if(a && typeof a.type==='string')return a as Action
  }catch{}
  throw new GameError('Richiesta non valida.')
}
