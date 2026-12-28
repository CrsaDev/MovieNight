import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import { endpoint } from '../supabase/functions/_shared/http.ts'
import { postgres } from '../supabase/functions/_shared/postgres.ts'
import { execute, type Row } from '../supabase/functions/_shared/service.ts'
import type { Snapshot } from '../supabase/functions/_shared/lib/game.ts'

const origin='https://crsadev.github.io'
const url='https://example.test'
const room=url+'/functions/v1/movienight/room'

test('PostgreSQL: roles, concurrent actions, revisions, expiry and room isolation',async t=>{
  const db=new PGlite()
  t.after(()=>db.close())
  await db.exec(`
    create role anon;
    create role authenticated;
    create role service_role bypassrls;
    create schema realtime;
    create table realtime.events(payload jsonb, event text, topic text, private boolean);
    create function realtime.send(jsonb,text,text,boolean) returns void language sql
      as 'insert into realtime.events values ($1,$2,$3,$4)';
  `)
  const sql=readFileSync('supabase/migrations/20261228094326_movienight.sql','utf8')
  await db.exec(sql)
  await db.exec(sql)
  for(const role of ['anon','authenticated']){
    await db.exec('set role '+role)
    for(const stmt of [
      'select * from movienight.rooms',
      "select public.mn_read('ABCDEF')",
      "select public.mn_write('ABCDEF',0,null,null)",
      'select public.mn_prune(0)',
    ])await assert.rejects(db.exec(stmt),/permission denied/)
    await db.exec('reset role')
  }
  await db.exec('set role service_role')
  // Replace only the HTTP transport and realtime.send, running real SQL for
  // every store operation under service_role.
  t.mock.method(globalThis,'fetch',async (path:string, init:RequestInit)=>{
    assert.equal(new Headers(init.headers).get('apikey'),'sb_secret_test')
    assert.equal(new Headers(init.headers).has('authorization'),false)
    const rpc=path.split('/').pop()
    assert.ok(['mn_read','mn_write','mn_prune'].includes(rpc!))
    const args=Object.values(JSON.parse(String(init.body)))
    const params=args.map((_,i)=>'$'+(i+1)).join(',')
    const {rows}=await db.query<{val:unknown}>('select public.'+rpc+'('+params+') as val',args)
    return Response.json(rows[0].val??null)
  })
  const store=postgres(url,'sb_secret_test')
  const handler=endpoint({...store,rpc:undefined},'')
  const call=async(data:object)=>{
    const res=await handler(new Request(room,{method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify(data)}))
    assert.equal(res.headers.get('access-control-allow-origin'),origin)
    assert.equal(res.headers.get('cache-control'),'private, no-store')
    return await res.json() as {room:Snapshot;token:string;status?:number}
  }
  const created=await call({type:'create',name:'Anna',settings:{mode:'fast',genres:[],limit:5,list:null}})
  const {code,channel}=created.room
  const snapshot=await store.read(code) as Row
  assert.equal(await store.write(code,0,snapshot,channel),false)
  assert.equal(await store.write(code,1,null,crypto.randomUUID()),false)
  assert.equal((await call({type:'sync',token:channel,code})).status,403)
  const guests=await Promise.all(['Gino','Sara'].map(name=>call({type:'join',name,code})))
  assert.equal(await store.write(code,1,{...snapshot,version:2},channel),false)
  const game=await call({type:'start',code,token:created.token})
  assert.equal(game.room.people.length,3)
  const users=[created,...guests]
  const decks=await Promise.all(users.map(({token})=>call({type:'sync',code,token})))
  assert.equal(new Set(decks.map(({room})=>room.deck[0])).size,3)
  await Promise.all(decks.map(({token,room})=>call({type:'vote',code,token,id:room.deck[0],yes:true,round:room.round})))
  const state=await execute(store,{type:'sync',code,token:created.token})
  assert.deepEqual(state.room?.people.map(p=>p.cursor),[1,1,1])
  assert.equal(state.room?.version,7)
  const last=await store.read(code) as Row
  await store.prune(last.expires-1)
  assert.equal((await store.read(code))?.version,7)
  await store.prune(last.expires)
  assert.equal(await store.read(code),null)
  await db.exec('reset role')
  const events=await db.query('select * from realtime.events')
  assert.deepEqual(events.rows,Array.from({length:7},(_,i)=>({
    payload:{version:i+2},topic:'mn:'+channel,event:'changed',private:false,
  })))
})

test('Edge Function rejects foreign origins, malformed actions and oversized input',async()=>{
  const handler=endpoint(postgres(url,'sb_secret_test'),'')
  const send=(body:string)=>handler(new Request(room,{method:'POST',headers:{origin,'content-type':'application/json'},body}))
  const cors=await handler(new Request(room,{method:'OPTIONS',headers:{origin}}))
  assert.equal(cors.status,204)
  assert.match(cors.headers.get('access-control-allow-headers')!,/apikey/)
  assert.equal((await handler(new Request(room,{headers:{origin:'https://other.invalid'}}))).status,403)
  assert.equal((await send('invalid')).status,400)
  assert.equal((await send('x'.repeat(16385))).status,413)
})

test('private movie pool, single-use tickets, paging, filters and list lookup',async t=>{
  const db=new PGlite()
  t.after(()=>db.close())
  await db.exec(`
    create role anon;
    create role authenticated;
    create role service_role bypassrls;
    create schema movienight;
    grant usage on schema movienight to service_role;
    create schema cron;
    create function cron.schedule(text,text,text) returns int language sql as 'select 1';
  `)
  const sql=readFileSync('supabase/migrations/20261228144645_movie_pool.sql','utf8')
  await db.exec(sql.replace(/^create extension .*$/gm,''))
  const ticket=crypto.randomUUID()
  await db.query("update movienight.import_state set ticket=$1, due=now()+interval '60 seconds'",[ticket])
  for(const role of ['anon','authenticated']){
    await db.exec('set role '+role)
    await assert.rejects(db.exec("select public.mn_claim(gen_random_uuid())"),/permission denied/)
    await assert.rejects(db.exec("select public.mn_movies('list','{}','{}','',0,25)"),/permission denied/)
    await db.exec('reset role')
  }
  await db.exec('set role service_role')
  const claim=async()=>(await db.query('select public.mn_claim($1) as pos',[ticket])).rows[0]
  assert.deepEqual(await claim(),{pos:0})
  assert.deepEqual(await claim(),{pos:null})
  const films=Array.from({length:51},(_,i)=>({id:'tmdb-'+i,title:'Film '+i,votes:1234-i,genres:[i%2?'Azione':'Horror']}))
  await db.query('select public.mn_ingest(0,0,$1)',[JSON.stringify(films)])
  const get=async(query:string)=>(await db.query<{m:{id:string}}>('select public.mn_movies('+query+') as m')).rows.map(row=>row.m.id)
  const first=await get("'list','{}','{}','',0,25")
  const second=await get("'list','{}','{}','',25,25")
  assert.equal(new Set([...first,...second]).size,50)
  assert.deepEqual(await get("'list','{}','{}','FiLm 50',0,25"),['tmdb-50'])
  assert.deepEqual(await get("'ids','{}','{tmdb-1,tmdb-25}','',0,25"),['tmdb-1','tmdb-25'])
  const horror=await get("'random','{Horror}','{}','',0,20")
  assert.equal(new Set(horror).size,20)
  assert.ok(horror.every(id=>Number(id.slice(5))%2===0))
})
