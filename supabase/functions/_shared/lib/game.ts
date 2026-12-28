import { byId, genres, genrePool, type Genre, type Movie, isRemote } from './catalog.ts'

export type Settings = { mode: 'classic' | 'fast'; trending?:boolean; genres:Genre[]; list: null | {name:string;ids:string[]}; limit:number }
type Player = { order?:string[]; id:string; token:string; name:string; seen:number; cursor:number; likes:string[]; pick:string }
export type Room = {
  code:string; channel:string; members:Player[]; settings:Settings; phase:'waiting'|'voting'|'runoff'|'finished'
  pass?:'personal'|'confirm'; stage?:1|2; films?:Movie[]; tied?:string[]; source?:'tmdb'|'local'|'list'|'mixed';
  deck:string[]; result:string; reason:''|'quick'|'agreed'|'draw'|'runoff'|'tied'|'none'|'random'|'allSkipped'; round:number
}
export type Action = { type:string; name?:string; settings?:Settings; code?:string; token?:string; id?:string; yes?:boolean; round?:number }
export class GameError extends Error {
  constructor(msg:string, public status = 400) { super(msg) }
}
function check(test:unknown, msg='Operazione non disponibile.'):asserts test { if(!test) throw new GameError(msg) }
const tidy=(raw:string|undefined, max:number) => (typeof raw==='string'?raw:'').trim().replace(/\s+/g,' ').slice(0,max)
export function pool(s:Settings){return s.list ? s.list.ids : genrePool(s.genres)}
export function amount(s:Settings){return Math.min(s.list?.ids.length??Infinity, s.limit || pool(s).length)}
export function configuration(s?:Settings):Settings {
  check(s && (s.mode==='classic'||s.mode==='fast') && Array.isArray(s.genres) && [5,10,20,25].includes(s.limit),'Controlla le opzioni della stanza.')
  const list = s.list
  if(list) check(tidy(list.name,40) && Array.isArray(list.ids) && list.ids.length<=400 && list.ids.every(id=>byId.has(id)||isRemote(id)),'Lista non valida.')
  const settings = {mode:s.mode, limit:s.limit, trending:!list&&s.trending===true, genres:list||s.trending?[]:genres.filter(g=>s.genres.includes(g)), list:list?{name:tidy(list.name,40),ids:[...new Set(list.ids)]}:null}
  check(amount(settings) > 0,'Seleziona almeno un film.')
  return settings
}

function player(name:string|undefined,r?:Room):Player{
  const valid = tidy(name,20)
  check(valid,'Scrivi il tuo nome.')
  check(!r?.members.some(p=>p.name.toLowerCase()===valid.toLowerCase()),'Questo nome è già in uso. Scegline un altro.')
  return {id:crypto.randomUUID(), token:crypto.randomUUID(), name:valid, seen:Date.now(), cursor:0, likes:[], pick:''}
}
export function generateCode(){
  const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  return Array.from(crypto.getRandomValues(new Uint8Array(6)), b=>alphabet[b%alphabet.length]).join('')
}
export function createRoom(code:string,a:Action):Room {
  return {code,channel:crypto.randomUUID(),members:[player(a.name)],settings:configuration(a.settings),phase:'waiting',deck:[],result:'',reason:'',round:0}
}
export function shuffle<T>(ids:T[]){
  const array=[...ids]
  for(let i=array.length-1;i>0;i--){
    const j=Math.floor(Math.random()*(i+1))
    ;[array[i],array[j]]=[array[j],array[i]]
  }
  return array
}
function shared(r:Room){return r.deck.filter(id=>r.members.every(p=>p.likes.includes(id)))}
function ready(p:Player){return Date.now()-p.seen < 40000}
function clearVotes(r:Room){
  for(const p of r.members){p.order=[];p.likes=[];p.cursor=0;p.pick=''}
  r.pass=undefined;r.result='';r.reason='';r.deck=[];r.phase='waiting';r.tied=[];r.stage=1;r.films=[];r.source=undefined
}
function finish(r:Room,id:string,reason:Room['reason']){r.phase='finished';r.result=id;r.reason=reason}

// Split a shuffled pool evenly. Only a pool smaller than the group
// requires sharing a first card. Each player gets at most the chosen limit.
function personal(r:Room){
  r.pass='personal'
  r.phase='voting'
  const cards=shuffle(r.deck)
  for(const [i,p] of r.members.entries()){
    p.order=cards.filter((_,index)=>index%r.members.length===i)
    if(!p.order.length)p.order=[cards[i%cards.length]]
  }
}

function confirmProposals(r:Room){
  // A proposal already rejected by a player who saw it cannot be unanimous.
  const proposals=r.deck.filter(id=>r.members.some(p=>p.likes.includes(id)) &&
    r.members.every(p=>!p.order?.includes(id)||p.likes.includes(id)))
  r.pass='confirm'
  r.round++
  for(const p of r.members){
    p.order=shuffle(proposals.filter(id=>!p.order?.includes(id)))
    p.cursor=0
  }
}

function deal(r:Room){
  for(const p of r.members){p.likes=[];p.cursor=0;p.pick=''}
    // Give each player a different opening film until every opening has been used.
    const starts=shuffle(r.deck)
    const used=new Set<string>()
    for(const [index,member] of r.members.entries()){
      const first=starts[index%starts.length]
      for(let attempt=0;attempt<32;attempt++){
        const order=[first,...shuffle(r.deck.filter(id=>id!==first))]
        member.order=order
        const key=order.join(',')
        if(!used.has(key)){used.add(key);break}
      }
    }
    r.phase='voting'
}

function evaluate(r:Room){
  if(r.phase==='voting'){
    if(r.settings.mode==='fast'){
      const match=shared(r)[0]
      if(match)return finish(r,match,'quick')
    }
    const complete=()=>r.members.every(p=>p.cursor===(p.order??r.deck).length)
    if(!complete())return
    if(r.pass==='personal'){
      confirmProposals(r)
      if(!complete())return
    }
    const common=shared(r)
    if(common.length===1)return finish(r,common[0],'agreed')
    if(!common.length){
      const voters=r.members.filter(p=>p.likes.length)
      if(r.settings.mode==='fast'){
        // Equal chance per person, even with very different numbers of likes.
        return voters.length ? finish(r,shuffle(shuffle(voters)[0].likes)[0],'draw')
          : finish(r,shuffle(r.deck)[0],'allSkipped')
      }
      const preferred=[...new Set(voters.flatMap(p=>p.likes))]
      return preferred.length ? finish(r,shuffle(preferred)[0],'draw') : finish(r,'','none')
    }
    if(r.stage!==2){
      r.pass=undefined
      r.stage=2
      r.round++ // Reject delayed votes from the previous pass.
      r.deck=shuffle(common)
      deal(r)
      return
    }
    r.phase='runoff'
  }
  if(r.phase!=='runoff')return
  const common=shared(r)
  r.tied=[]
  const ballots=r.members.map(p=>p.pick)
  if(ballots.filter(id=>id==='random').length>r.members.length/2)
    return finish(r,shuffle(common)[0],'random')
  if(!ballots.every(Boolean))return
  const counts=common.map(id=>ballots.filter(v=>v===id).length)
  const best=common.filter((_,i)=>counts[i]===Math.max(...counts))
  if(best.length===1)return finish(r,best[0],'runoff')
  r.tied=best
}
function member(r:Room,token?:string){
  const p=r.members.find(x=>x.token===token)
  if(!p)throw new GameError('Non fai più parte della stanza.',403)
  return p
}

export type Selection={ids:string[];films:Movie[];source:NonNullable<Room['source']>}
export function change(r:Room,a:Action,prepared?:Selection){
  if(a.type==='join'){
    check(r.phase==='waiting','La serata è già iniziata.')
    check(r.members.length<20,'La stanza è piena.')
    const p=player(a.name,r)
    r.members.push(p)
    return {token:p.token,dirty:true}
  }
  const p=member(r,a.token)
  const isHost=p===r.members[0]
  if(a.type==='sync'){
    const now=Date.now()
    const active=r.phase==='voting'||r.phase==='runoff'
    const expired=active && r.members.some(m=>m!==p && now-m.seen>=75000)
    if(!expired && now-p.seen<12000)return {token:p.token,dirty:false}
    p.seen=now
    if(expired){
      r.members=r.members.filter(m=>now-m.seen<75000)
      if(r.members.length<2)clearVotes(r)
      else evaluate(r)
    }
    if(!active && !isHost && now-r.members[0].seen>90000 && r.members.find(ready)===p){
      r.members=[p,...r.members.filter(m=>m!==p)]
    }
    return {token:p.token,dirty:true}
  }
  p.seen=Date.now()
  if(a.type==='leave'||a.type==='remove'){
    check(r.phase==='waiting'||(a.type==='leave'&&r.phase==='finished'),'La partita è in corso.')
    const target=a.type==='leave'?p:r.members.find(m=>m.id===a.id)
    check(target && (a.type==='leave'||isHost && p!==target))
    r.members=r.members.filter(m=>m!==target)
    if(r.phase!=='finished'){
      if(r.members.length<2)clearVotes(r)
      else evaluate(r)
    }
  } else if(a.type==='settings'){
    check(isHost && r.phase==='waiting')
    r.settings=configuration(a.settings)
  } else if(a.type==='start'){
    check(isHost && r.phase==='waiting')
    check(r.members.length>=2,'Invita almeno un amico per iniziare.')
    check(r.members.every(ready),'Attendi la riconnessione degli amici o rimuovi chi è offline.')
    clearVotes(r)
    r.round++
    const n=amount(r.settings)*(r.settings.mode==='classic'?r.members.length:1)
    r.deck=shuffle(pool(r.settings)).slice(0,n)
    if(prepared){
      r.deck=prepared.ids
      r.films=prepared.films
      r.source=prepared.source
    }
    check(r.deck.length,'Nessun film disponibile. Cambia i filtri.')
    if(r.settings.mode==='classic')personal(r)
    else deal(r)
  } else if(a.type==='vote'){
    check(a.round===r.round && r.phase==='voting' && typeof a.yes==='boolean' && a.id && (p.order??r.deck)[p.cursor]===a.id,'Il voto non è più necessario.')
    if(a.yes)p.likes.push(a.id)
    p.cursor++
    evaluate(r)
  } else if(a.type==='pick'){
    check(a.round===r.round && r.phase==='runoff' && !p.pick && a.id && (a.id==='random'||shared(r).includes(a.id)),'Voto non valido.')
    p.pick=a.id
    evaluate(r)
  } else if(a.type==='resolve'){
    check(isHost && r.phase==='runoff' && r.round===a.round && a.id && r.tied?.includes(a.id))
    finish(r,a.id,'tied')
  } else if(a.type==='again'){
    check(isHost && r.phase==='finished')
    clearVotes(r)
  } else throw new GameError('Richiesta non valida.')
  return {token:p.token,dirty:true}
}

export function view(r:Room,token:string,version:number){
  const me=member(r,token)
  const {code,settings,phase,deck,result,reason,round}=r
  const finalists=phase==='runoff'?(r.tied?.length?r.tied:shared(r)):[]
  const order=me.order??deck
  const visible=new Set([...order.slice(me.cursor,me.cursor+2),...finalists,result])
  return {
    code,version,channel:r.channel,settings,phase,deck:me.order??deck,result,reason,round,me:me.id,cursor:me.cursor,pick:me.pick,
    pass:r.pass,stage:r.stage||1,films:(r.films||[]).filter(f=>visible.has(f.id)),source:r.source,
    finalists,
    tie:phase==='runoff'&&!!r.tied?.length,
    people:r.members.map(p=>({id:p.id,name:p.name,online:ready(p),total:(p.order??deck).length,cursor:p.cursor, picked:!!p.pick})),
  }
}
export type Snapshot=ReturnType<typeof view>

