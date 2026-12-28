import { byId, genres, genrePool, type Genre, type Movie, isRemote } from './catalog.ts'

export type Settings = { mode: 'classic' | 'fast'; trending?:boolean; genres:Genre[]; list: null | {name:string;ids:string[]}; limit:number }
type Player = { pick?:string; order?:string[]; id:string; token:string; name:string; seen:number; cursor:number; likes:string[] }
export type Room = {
  code:string; channel:string; members:Player[]; settings:Settings; phase:'waiting'|'voting'|'runoff'|'finished'
  stage?:1|2; films?:Movie[]; source?:'tmdb'|'local'|'list'|'mixed';
  deck:string[]; result:string; reason:''|'quick'|'agreed'|'draw'|'popular'|'none'|'random'|'ballot'|'lottery'|'tiedBallot'|'tiedLottery'|'allSkipped'; round:number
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
  return {id:crypto.randomUUID(), token:crypto.randomUUID(), name:valid, seen:Date.now(), cursor:0, likes:[]}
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
  for(const p of r.members){p.order=[];p.likes=[];p.cursor=0;delete p.pick}
  r.result='';r.reason='';r.deck=[];r.phase='waiting';r.stage=1;r.films=[];r.source=undefined
}
function finish(r:Room,id:string,reason:Room['reason']){r.phase='finished';r.result=id;r.reason=reason}

// When the pool is short, overlap only across players. A player never
// receives the same card twice in one round.
function deal(r:Room,personal=false){
  const cards=shuffle(r.deck)
  const n=personal?Math.min(cards.length,amount(r.settings)):cards.length
  const used=new Set<string>()
  r.members.forEach((p,index)=>{
    p.likes=[]
    p.cursor=0
    if(n<cards.length){
      const spacing=Math.max(1,cards.length/r.members.length)
      const start=Math.floor(index*spacing)%cards.length
      const rest=Array.from({length:n-1},(_,i)=>cards[(start+1+i)%cards.length])
      p.order=[cards[start],...shuffle(rest)]
      return
    }
    const first=cards[index%cards.length]
    for(let attempt=0;attempt<32;attempt++){
      const order=[first,...shuffle(cards.filter(id=>id!==first))]
      p.order=order
      const key=order.join(',')
      if(!used.has(key)){used.add(key);break}
    }
  })
  r.phase='voting'
}

// Random is a ballot option with the same weight as a movie. Resolve an
// option tie first, then draw from the full shortlist only if Random wins.
function resolveBallot(r:Room){
  if(!r.members.every(p=>p.pick))return
  const counts=new Map<string,number>()
  for(const {pick} of r.members){
    if(pick)counts.set(pick,(counts.get(pick)??0)+1)
  }
  const highest=Math.max(...counts.values())
  const leaders=[...counts.keys()].filter(option=>counts.get(option)===highest)
  const winner=shuffle(leaders)[0]
  const tied=leaders.length>1
  if(winner==='random')return finish(r,shuffle(r.deck)[0],tied?'tiedLottery':'lottery')
  finish(r,winner,tied?'tiedBallot':'ballot')
}

function evaluate(r:Room){
  if(r.phase==='runoff')return resolveBallot(r)
  if(r.phase!=='voting')return
  const fast=r.settings.mode==='fast'
  if(fast){
    const match=shared(r)[0]
    if(match)return finish(r,match,'quick')
  }
  if(!r.members.every(p=>p.cursor===(p.order??r.deck).length))return
  if(fast){
    const voters=r.members.filter(p=>p.likes.length)
    return voters.length ? finish(r,shuffle(shuffle(voters)[0].likes)[0],'draw')
      : finish(r,shuffle(r.deck)[0],'allSkipped')
  }

  // First-round votes nominate titles. They never add points in round two.
  const scores=new Map<string,number>()
  for(const p of r.members){
    for(const id of p.likes)scores.set(id,(scores.get(id)??0)+1)
  }
  if(!scores.size)return finish(r,'','none')
  if(r.stage!==2){
    r.stage=2
    r.round++ // Reject delayed votes from the previous round.
    r.deck=shuffle([...scores.keys()])
    r.films=r.films?.filter(f=>scores.has(f.id))
    deal(r)
    return
  }

  // The committed room state is the single source of the draw for all clients.
  const best=Math.max(...scores.values())
  const leaders=r.deck.filter(id=>scores.get(id)===best)
  if(best===r.members.length && leaders.length>1){
    // Freeze the shortlist even if a player disconnects during the ballot.
    r.phase='runoff'
    r.deck=leaders
    r.round++
    return
  }
  if(leaders.length>1)return finish(r,shuffle(leaders)[0],'random')
  finish(r,leaders[0],best===r.members.length?'agreed':'popular')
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
    deal(r,r.settings.mode==='classic')
  } else if(a.type==='vote'){
    check(a.round===r.round && r.phase==='voting' && typeof a.yes==='boolean' && a.id && (p.order??r.deck)[p.cursor]===a.id,'Il voto non è più necessario.')
    if(a.yes)p.likes.push(a.id)
    p.cursor++
    evaluate(r)
  } else if(a.type==='pick'){
    check(r.phase==='runoff' && a.round===r.round && !p.pick && typeof a.id==='string' &&
      (a.id==='random'||r.deck.includes(a.id)),'Voto non valido o già registrato.')
    p.pick=a.id
    resolveBallot(r)
  } else if(a.type==='again'){
    check(isHost && r.phase==='finished')
    clearVotes(r)
  } else throw new GameError('Richiesta non valida.')
  return {token:p.token,dirty:true}
}

export function view(r:Room,token:string,version:number){
  const me=member(r,token)
  const {code,settings,phase,deck,result,reason,round}=r
  const order=me.order??deck
  const ballot=phase==='runoff'
  const visible=new Set(ballot?deck:[...order.slice(me.cursor,me.cursor+2),result])
  return {
    code,version,channel:r.channel,settings,phase,deck:me.order??deck,result,reason,round,me:me.id,cursor:me.cursor,
    ...(ballot?{finalists:deck,pick:me.pick,ballots:r.members.filter(p=>p.pick).length}:{}),
    stage:r.stage||1,films:(r.films||[]).filter(f=>visible.has(f.id)),source:r.source,
    people:r.members.map(p=>({id:p.id,name:p.name,online:ready(p),total:(p.order??deck).length,cursor:p.cursor})),
  }
}
export type Snapshot=ReturnType<typeof view>

