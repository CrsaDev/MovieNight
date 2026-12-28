const assert=require('node:assert/strict')
const express=require('express')
const project='demo-movienight'
if(!process.env.FIREBASE_DATABASE_EMULATOR_HOST?.match(/^(localhost|127\.0\.0\.1):/))throw Error('emulator required')
process.env.FIREBASE_CONFIG=JSON.stringify({projectId:project,databaseURL:'https://demo-movienight-default-rtdb.firebaseio.com'})
process.env.NO_PROXY='127.0.0.1,localhost'
process.env.no_proxy=process.env.NO_PROXY
process.env.TMDB_API_KEY='local-test'
for(const key of ['HTTP_PROXY','HTTPS_PROXY','http_proxy','https_proxy','ALL_PROXY','all_proxy']) delete process.env[key]
// This process exclusively talks to loopback services.
const {movieNight}=require('./index.cjs')
const app=express()
app.use(express.raw({type:'*/*'}), (req,res)=>{req.rawBody=req.body;return movieNight(req,res)})
const server=app.listen(0,'127.0.0.1',async()=>{
try{
 const url='http://127.0.0.1:'+server.address().port+'/api/room'
 async function post(action){
   const resp=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(action),signal:AbortSignal.timeout(12000)})
   const data=await resp.json()
   assert.equal(resp.status,200,JSON.stringify(data.error));return data
 }
 let a=await post({type:'create',name:'A',settings:{mode:'classic',limit:5,genres:[],list:{name:'lista',ids:['dune','luca']}}})
 const code=a.room.code
 let b=await post({type:'join',name:'B',code})
 const users=[a,b].map(({token})=>async(type,data={})=>(await post({type,token,code,...data})).room)
 const initial=await users[0]('start')
 assert.equal(initial.phase,'voting')
 const endpoint='http://'+process.env.FIREBASE_DATABASE_EMULATOR_HOST+'/rooms/'+code
 const suffix='.json?ns=demo-movienight-default-rtdb'
 assert.equal((await fetch(endpoint+suffix)).status,401)
 assert.equal((await fetch(endpoint+'/version'+suffix)).status,200)
 for(let stage=1;stage<=2;stage++){
  await Promise.all(users.map(async p=>{
   const {deck,round}=await p('sync')
   for(const id of deck)await p('vote',{id,round,yes:true})
  }))
 }
 await Promise.all(users.map(p=>p('pick',{round:2,id:'random'})))
 const end=await users[0]('sync')
 assert.equal(end.reason,'random')
 assert.equal((await users[1]('sync')).result,end.result)
 assert.equal(end.phase,'finished')
 await users[1]('leave')
 await users[0]('leave')
 console.log('Firebase emulator OK')
 process.exit(0)
}catch(e){console.error(e);process.exit(1)}
})
