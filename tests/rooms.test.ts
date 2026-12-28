import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import type { Row, Store } from '../supabase/functions/_shared/service.ts'
import { endpoint } from '../supabase/functions/_shared/http.ts'
import { change, createRoom, amount, type Action, type Settings, type Snapshot } from '../supabase/functions/_shared/lib/game'
import { movies, genrePool } from '../supabase/functions/_shared/lib/catalog'

function database():Store {
  const rows=new Map<string,Row>()
  return {
    async prune(now){for(const [code,row] of rows)if(row.expires<=now)rows.delete(code)},
    async read(code){return rows.get(code)??null},
    async write(code,expected,next,channel){
      const current=rows.get(code)
      if((current?.version??0)!==expected||current&&JSON.parse(current.state).channel!==channel)return false
      if(next)rows.set(code,next)
      else rows.delete(code)
      return true
    },
  }
}
function client(db:Store){
  const handleRoom=endpoint(db,'','https://example.test')
  let token='',code=''
  return async(type:string,data:Partial<Action>={})=>{
    const response=await handleRoom(new Request('https://example.test/api/room',{
      method:'POST',headers:{origin:'https://example.test','content-type':'application/json'},
      body:JSON.stringify({type,token,code,...data})
    }))
    const result=await response.json() as {room:Snapshot;error?:string;token:string}
    if(result.error)throw new Error(result.error)
    token=result.token
    code=result.room?.code
    return result.room
  }
}
const settings:Settings={mode:'classic',limit:5,genres:[],list:{name:'Film',ids:['dune','whiplash','luca']}}
async function setup(config:Settings=settings,num=2){
  const db=database()
  const visitors=Array.from({length:num},()=>client(db))
  const [a,b]=visitors
  const created=await a('create',{name:'Anna',settings:config})
  assert.match(created.code,/^[A-Z2-9]{6}$/)
  await assert.rejects(a('start'),/almeno/)
  await Promise.all(visitors.slice(1).map((c,i)=>c('join',{code:created.code,name:'Ospite '+i})))
  await assert.rejects(b('start'))
  await assert.rejects(b('settings',{settings}))
  const initial=await a('start')
  const other=(await b('sync')).deck
  if(config.mode==='classic')assert.ok(initial.deck.every(id=>!other.includes(id)))
  else assert.deepEqual(initial.deck.toSorted(),other.toSorted())
  if(other.length>1)assert.notEqual(initial.deck[0],other[0])
  assert.deepEqual(other,(await b('sync')).deck)
  assert.equal(initial.phase,'voting')
  assert.equal(initial.people.length,num)
  await assert.rejects(client(db)('join',{code:initial.code,name:'In ritardo'}))
  return {visitors,initial,db}
}
test('all catalog ids are unique, backed by posters, and multi-genre filters form a union',()=>{
  assert.equal(new Set(movies.map(m=>m.id)).size,movies.length)
  for(const m of movies)assert.ok(existsSync('public/posters/'+m.id+'.webp'))
  const genre=genrePool(['Horror','Commedia'])
  assert.ok(genre.includes('jaws')&&genre.includes('perfect')&&!genre.includes('whiplash'))
  assert.equal(amount({...settings,list:null,limit:10}),10)
})
async function ballot(p:ReturnType<typeof client>,yes:(id:string)=>boolean,stop?:string){
  const {deck,cursor,round}=await p('sync')
  for(const id of deck.slice(cursor)){
    await p('vote',{id,round,yes:yes(id)})
    if(id===stop)break
  }
}
test('concurrent votes, private ballots, single match and another round',async()=>{
  const {visitors:[a,b],initial:{deck,round}}=await setup()
  const s=await a('vote',{id:deck[0],yes:true,round})
  assert.deepEqual(s.finalists,[])
  assert.ok(!('common' in s))
  await assert.rejects(a('vote',{id:deck[0],yes:true,round}))
  const peer=await b('sync')
  assert.ok(!JSON.stringify(peer).match(/"likes"|"token"/))
  await Promise.all([ballot(a,()=>false),ballot(b,()=>true)])
  assert.equal((await a('sync')).pass,'confirm')
  await Promise.all([ballot(a,()=>false),ballot(b,()=>true)])
  const end=await b('sync')
  assert.equal(end.result,deck[0]);assert.equal(end.reason,'agreed')
  assert.equal(end.result,(await a('sync')).result)
  await assert.rejects(b('again'))
  assert.equal((await a('again')).phase,'waiting')
  const next=await a('start')
  await assert.rejects(a('vote',{id:next.deck[0],yes:true,round}))
})
test('quick match requires all three players and immediately finishes for everyone',async()=>{
  const {visitors:[a,b,c],initial:{deck,round}}=await setup({...settings,mode:'fast'},3)
  await Promise.all([a,b].map(p=>ballot(p,id=>id===deck[0],deck[0])))
  assert.equal((await a('sync')).phase,'voting')
  await ballot(c,id=>id===deck[0],deck[0])
  for(const p of [a,b,c]) {
    const snap=await p('sync')
    assert.equal(snap.reason,'quick')
    assert.equal(snap.result,deck[0])
  }
})
async function runoff(n:number){
  const {visitors,initial:{round}}=await setup(settings,n)
  const deck=settings.list!.ids
  await Promise.all(visitors.map(p=>ballot(p,id=>id!==deck[2])))
  const [a,b]=visitors
  assert.equal((await a('sync')).pass,'confirm')
  await Promise.all(visitors.map(p=>ballot(p,()=>true)))
  const next=await a('sync')
  assert.equal(next.stage,2)
  assert.deepEqual(next.deck.toSorted(),deck.slice(0,2).toSorted())
  assert.notEqual(next.deck[0],(await b('sync')).deck[0])
  assert.deepEqual(next.finalists,[])
  await assert.rejects(a('vote',{id:next.deck[0],round,yes:true}))
  await Promise.all(visitors.map(p=>ballot(p,()=>true)))
  assert.equal((await b('sync')).phase,'runoff')
  return {visitors,deck,round:next.round}
}
test('second pass can eliminate a finalist',async()=>{
  const {visitors,initial:{deck}}=await setup()
  await Promise.all(visitors.map(p=>ballot(p,()=>true)))
  await Promise.all(visitors.map(p=>ballot(p,()=>true)))
  await Promise.all(visitors.map(p=>ballot(p,id=>id===deck[1])))
  const end=await visitors[1]('sync')
  assert.equal(end.result,deck[1])
  assert.equal(end.reason,'agreed')
})
test('runoff counts one vote per participant and selects the plurality',async()=>{
  const {visitors:[a,b,c],deck,round}=await runoff(3)
  await assert.rejects(b('pick',{id:deck[2],round}))
  await a('pick',{id:deck[0],round})
  await assert.rejects(a('pick',{id:deck[0],round}))
  await Promise.all([b,c].map(p=>p('pick',{id:deck[1],round})))
  assert.equal((await a('sync')).result,deck[1])
})
test('only host can resolve tied film votes and only among leaders',async()=>{
  const {visitors:[a,b],deck,round}=await runoff(2)
  await Promise.all([a,b].map((p,i)=>p('pick',{id:deck[i],round})))
  assert.equal((await a('sync')).tie,true)
  await assert.rejects(b('resolve',{id:deck[0],round}))
  await assert.rejects(a('resolve',{id:deck[2],round}))
  assert.equal((await a('resolve',{id:deck[1],round})).result,deck[1])
})
test('random needs strictly more than half, then chooses only among finalists',async()=>{
  const {visitors:[a,b,c],deck,round}=await runoff(3)
  assert.equal((await a('pick',{id:'random',round})).phase,'runoff')
  const done=await c('pick',{id:'random',round})
  assert.equal(done.reason,'random')
  assert.ok(deck.slice(0,2).includes(done.result))
  assert.equal((await b('sync')).result,done.result)
})
test('half random does not override a film vote',async()=>{
  const {visitors:[a,b],deck,round}=await runoff(2)
  await b('pick',{id:'random',round})
  const done=await a('pick',{id:deck[0],round})
  assert.equal(done.reason,'runoff')
  assert.equal(done.result,deck[0])
})
test('fast mode without matches chooses only from likes or falls back to the deck',async()=>{
  for(const likes of [0,1,2]){
    const {visitors,initial:{deck}}=await setup({...settings,mode:'fast'})
    await Promise.all(visitors.map((p,i)=>ballot(p,id=>i<likes&&id===deck[i])))
    const end=await visitors[0]('sync')
    assert.equal(end.reason,likes?'draw':'allSkipped')
    assert.ok(deck.slice(0,likes||3).includes(end.result))
  }
})
test('only the four available limits are accepted',async()=>{
  for(const limit of [5,10,20,25]){
    const {initial}=await setup({...settings,list:null,limit})
    assert.equal(initial.deck.length,limit)
  }
  for(const limit of [0,6,30])await assert.rejects(client(database())('create',{name:'Anna',settings:{...settings,limit}}))
})
test('draw uses positive preferences only; empty ballots allow a fresh round',async()=>{
  for(const yes of [true,false]){
    const {visitors:[a,b],initial:{deck,round}}=await setup()
    await Promise.all([ballot(a,id=>yes&&id===deck[1]),ballot(b,()=>false)])
    if(yes)await ballot(b,()=>false)
    const end=await a('sync')
    assert.equal(end.reason,yes?'draw':'none')
    assert.equal(end.result,yes?deck[1]:'')
  }
})
test('leave and removal are locked during play, lobby exit transfers ownership',async()=>{
  const {visitors:[a,b],initial}=await setup()
  await assert.rejects(a('leave'),/in corso/)
  await assert.rejects(a('remove',{id:initial.people[1].id}),/in corso/)
  const db=database(),host=client(db),guest=client(db)
  const {code}=await host('create',{name:'Anna',settings})
  await guest('join',{code,name:'Luca'})
  await host('leave')
  const r=await guest('sync')
  assert.equal(r.people[0].id,r.me)
  await guest('leave')
  await assert.rejects(client(db)('join',{code,name:'Giulia'}),/non trovata/)
})
test('disconnect grace, automatic quorum recovery and surviving host',()=>{
  const r=createRoom('ABCDEF',{type:'create',name:'A',settings})
  const [a]=r.members
  const b=change(r,{type:'join',name:'B'}),c=change(r,{type:'join',name:'C'})
  change(r,{type:'start',token:a.token})
  a.seen-=60000
  change(r,{type:'sync',token:b.token})
  assert.equal(r.members.length,3)
  a.seen-=16000
  change(r,{type:'sync',token:b.token})
  assert.equal(r.members[0].token,b.token)
  assert.equal(r.phase,'voting')
  assert.throws(()=>change(r,{type:'sync',token:a.token}))
  r.members[1].seen-=80000
  change(r,{type:'sync',token:b.token})
  assert.equal(r.phase,'waiting')
  assert.equal(r.members.length,1)
  assert.throws(()=>change(r,{type:'sync',token:c.token}))
})
test('distinct personal decks, unseen proposals, only unanimous titles enter round two',async()=>{
  const {visitors}=await setup({...settings,list:null},3)
  const originals=await Promise.all(visitors.map(async p=>(await p('sync')).deck))
  assert.equal(new Set(originals.flat()).size,15)
  const picks=originals.map(d=>d[0])
  await Promise.all(visitors.map(p=>ballot(p,id=>picks.includes(id))))
  for(const [i,p] of visitors.entries()){
    const s=await p('sync')
    assert.deepEqual(s.deck.toSorted(),picks.filter((_,j)=>i!==j).sort())
  }
  await Promise.all(visitors.map(p=>ballot(p,id=>id!==picks[2])))
  for(const p of visitors){
    const s=await p('sync')
    assert.equal(s.stage,2)
    assert.deepEqual(s.deck.toSorted(),picks.slice(0,2).sort())
  }
})

test('TMDB weekly and discover, Italian metadata, unique IDs, secret excluded',async t=>{
  const {prepare,catalogResponse}=await import('../supabase/functions/_shared/tmdb.ts')
  const calls:URL[]=[]
  t.mock.method(globalThis,'fetch',async(url:URL)=>{
    calls.push(url)
    const page=Number(url.searchParams.get('page'))
    const rows=Array.from({length:20},(_,i)=>({id:page*20+i,title:'Titolo '+i,release_date:'2022-10-10',overview:'Trama',genre_ids:[27],poster_path:'/poster.jpg'}))
    return Response.json({results:[...rows,rows[0],{...rows[0],id:99,adult:true}]})
  })
  const weekly=await prepare({...settings,list:null,trending:true,limit:25},'mock-private-key')
  assert.equal(new Set(weekly.ids).size,25)
  assert.ok(!weekly.ids.includes('tmdb-99'))
  assert.ok(calls.every(u=>u.pathname.endsWith('/trending/movie/week')&&u.searchParams.get('language')==='it-IT'))
  const res=await catalogResponse(new Request('https://example.test/api/films?genre=Horror'),'mock-private-key')
  assert.equal(calls.at(-1)?.searchParams.get('with_genres'),'27')
  assert.ok(!(await res.text()).includes('mock-private-key'))
})
