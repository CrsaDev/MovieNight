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
  assert.equal(initial.deck.length,amount(config))
  assert.equal(other.length,amount(config))
  if(config.mode==='fast')assert.deepEqual(initial.deck.toSorted(),other.toSorted())
  else if((config.list?.ids.length??Infinity)>=num*config.limit)
    assert.ok(initial.deck.every(id=>!other.includes(id)))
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
  assert.ok(!('finalists' in s))
  assert.ok(!('common' in s))
  await assert.rejects(a('vote',{id:deck[0],yes:true,round}))
  const peer=await b('sync')
  assert.ok(!JSON.stringify(peer).match(/"likes"|"token"/))
  await Promise.all([ballot(a,()=>false),ballot(b,()=>true)])
  assert.equal((await a('sync')).stage,2)
  await Promise.all([a,b].map(p=>ballot(p,id=>id===deck[0])))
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
test('a single nomination still goes to everyone for a fresh vote',async()=>{
  const {visitors:[a,b],initial:{deck,round}}=await setup({...settings,list:null})
  await Promise.all([ballot(a,id=>id===deck[0]),ballot(b,()=>false)])
  for(const p of [a,b]){
    const next=await p('sync')
    assert.equal(next.round,round+1)
    assert.equal(next.stage,2)
    assert.deepEqual(next.deck,[deck[0]])
    assert.equal(next.cursor,0)
    await assert.rejects(p('vote',{id:deck[0],round,yes:true}))
  }
  await ballot(a,()=>true)
  assert.equal((await a('sync')).phase,'voting')
  await ballot(b,()=>true)
  assert.equal((await a('sync')).reason,'agreed')
})
test('top score wins without unanimity, first round cannot bias the result',async()=>{
  const {visitors,initial:{deck}}=await setup(settings,3)
  await Promise.all(visitors.map((p,i)=>ballot(p,id=>id===deck[0]||i===0)))
  await Promise.all(visitors.map((p,i)=>ballot(p,id=>i===2?id===deck[0]:id===deck[1])))
  const result=await visitors[0]('sync')
  assert.equal(result.phase,'finished')
  assert.equal(result.result,deck[1])
  assert.equal(result.reason,'popular')
})
test('only tied leaders are eligible, and everyone sees the same automatic draw',async()=>{
  const {visitors,initial:{deck}}=await setup(settings,3)
  await Promise.all(visitors.map(p=>ballot(p,()=>true)))
  const next=await visitors[0]('sync')
  assert.deepEqual(next.deck.toSorted(),deck.toSorted())
  await Promise.all(visitors.map((p,i)=>ballot(p,id=>i<2?id!==deck[2]:id===deck[2])))
  const end=await visitors[0]('sync')
  assert.equal(end.phase,'finished')
  assert.equal(end.reason,'random')
  assert.ok(deck.slice(0,2).includes(end.result))
  for(const p of visitors){
    await assert.rejects(p('pick',{round:next.round,id:deck[0]}))
    await assert.rejects(p('resolve',{round:next.round,id:deck[1]}))
    assert.equal((await p('sync')).result,end.result)
  }
})
async function runoff(n:number){
  const {visitors,initial:{deck}}=await setup(settings,n)
  await Promise.all(visitors.map(p=>ballot(p,()=>true)))
  const second=await visitors[0]('sync')
  // Only the first two movies get everybody's approval.
  await Promise.all(visitors.map((p,i)=>ballot(p,id=>i!==0||id!==deck[2])))
  const result=await visitors[0]('sync')
  assert.equal(result.phase,'runoff')
  assert.equal(result.round,second.round+1)
  assert.deepEqual(result.finalists?.toSorted(),deck.slice(0,2).sort())
  assert.equal(result.ballots,0)
  return {visitors,deck,round:result.round}
}
test('private runoff, one vote each, most voted film wins',async()=>{
  const {visitors:[a,b,c,d,e],deck,round}=await runoff(5)
  await assert.rejects(a('pick',{round,id:deck[2]}))
  await assert.rejects(a('pick',{round:round-1,id:deck[0]}))
  await assert.rejects(a('leave'))
  const mine=await a('pick',{round,id:deck[0]})
  assert.equal(mine.pick,deck[0])
  assert.equal((await a('sync')).pick,deck[0])
  await assert.rejects(a('pick',{round,id:'random'}))
  const peer=await b('sync')
  assert.equal(peer.pick,undefined)
  assert.equal(peer.ballots,1)
  assert.ok(!JSON.stringify(peer.people).includes('pick'))
  await Promise.all([b,c,d,e].map((p,i)=>p('pick',{round,id:[deck[0],deck[1],deck[0],'random'][i]})))
  const end=await b('sync')
  assert.equal(end.phase,'finished')
  assert.equal(end.reason,'ballot')
  assert.equal(end.result,deck[0])
  assert.equal((await a('again')).phase,'waiting')
  assert.equal((await a('start')).pick,undefined)
})
test('Random wins a plurality and draws only from the unanimous finalists',async()=>{
  const {visitors,deck,round}=await runoff(4)
  await Promise.all(visitors.map((p,i)=>p('pick',{round,id:['random','random',deck[0],deck[1]][i]})))
  const end=await visitors[0]('sync')
  assert.equal(end.reason,'lottery')
  assert.ok(deck.slice(0,2).includes(end.result))
  for(const p of visitors)assert.equal((await p('sync')).result,end.result)
})
test('tied movie choices resolve without host intervention or another vote',async()=>{
  const {visitors,deck,round}=await runoff(5)
  await Promise.all(visitors.map((p,i)=>p('pick',{round,id:i===4?'random':deck[i%2]})))
  const end=await visitors[0]('sync')
  assert.equal(end.reason,'tiedBallot')
  assert.ok(deck.slice(0,2).includes(end.result))
  await assert.rejects(visitors[0]('resolve',{round,id:deck[0]}))
  for(const p of visitors)assert.equal((await p('sync')).result,end.result)
})
test('a tie with Random can select either option and is persisted once',async t=>{
  for(const draw of [false,true]){
    const {visitors:[a,b],deck,round}=await runoff(2)
    await a('pick',{round,id:deck[0]})
    const rng=t.mock.method(Math,'random',()=>draw?0:0.99)
    const end=await b('pick',{round,id:'random'})
    rng.mock.restore()
    assert.equal(end.reason,draw?'tiedLottery':'tiedBallot')
    assert.ok(draw?deck.slice(0,2).includes(end.result):end.result===deck[0])
    assert.equal((await a('sync')).result,end.result)
  }
})
test('disconnect timeout releases a pending ballot',()=>{
  const r=createRoom('ABCDEF',{type:'create',name:'A',settings})
  const [a]=r.members
  change(r,{type:'join',name:'B'})
  change(r,{type:'join',name:'C'})
  change(r,{type:'start',token:a.token})
  for(let i=0;i<2;i++)for(const p of r.members){
    for(const id of p.order!)change(r,{type:'vote',round:r.round,token:p.token,id,yes:true})
  }
  assert.equal(r.phase,'runoff')
  for(const p of r.members.slice(1))change(r,{type:'pick',token:p.token,round:r.round,id:r.deck[0]})
  a.seen-=76000
  change(r,{type:'sync',token:r.members[1].token})
  assert.equal(r.phase,'finished')
  assert.equal(r.result,r.deck[0])
})
test('short shared lists preserve the selected count per person and deduplicate nominations',async()=>{
  const ids=movies.slice(0,8).map(m=>m.id)
  const {visitors}=await setup({...settings,list:{name:'Otto',ids}},3)
  for(const p of visitors)assert.equal(new Set((await p('sync')).deck).size,5)
  await Promise.all(visitors.map(p=>ballot(p,()=>true)))
  for(const p of visitors)assert.deepEqual((await p('sync')).deck.toSorted(),ids.toSorted())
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
test('no approvals in either round ends without choosing a rejected title',async()=>{
  for(const nominate of [true,false]){
    const {visitors}=await setup()
    await Promise.all(visitors.map(p=>ballot(p,()=>nominate)))
    if(nominate)await Promise.all(visitors.map(p=>ballot(p,()=>false)))
    const end=await visitors[0]('sync')
    assert.equal(end.phase,'finished')
    assert.equal(end.reason,'none')
    assert.equal(end.result,'')
    assert.equal(end.stage,nominate?2:1)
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
test('two rounds only: distinct hands then all players see the union of nominations',async()=>{
  const {visitors,initial}=await setup({...settings,list:null},3)
  const originals=await Promise.all(visitors.map(async p=>(await p('sync')).deck))
  assert.equal(new Set(originals.flat()).size,15)
  const picks=originals.map(d=>d[0])
  await Promise.all(visitors.map(p=>ballot(p,id=>picks.includes(id))))
  for(const p of visitors){
    const s=await p('sync')
    assert.equal(s.round,initial.round+1)
    assert.equal(s.stage,2)
    assert.deepEqual(s.deck.toSorted(),picks.toSorted())
  }
  await Promise.all(visitors.map(p=>ballot(p,id=>id===picks[1])))
  const end=await visitors[0]('sync')
  assert.equal(end.phase,'finished')
  assert.equal(end.result,picks[1])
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
