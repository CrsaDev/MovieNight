import {initializeApp} from 'firebase-admin/app'
import {getDatabase} from 'firebase-admin/database'
import {onRequest} from 'firebase-functions/v2/https'
import {defineSecret} from 'firebase-functions/params'
import {execute,parse,failure,type Row,type Store} from '../worker/service'
import {catalogResponse} from '../worker/tmdb'
import {GameError} from '../lib/game'

initializeApp()
const key=defineSecret('TMDB_API_KEY')
const store:Store={
  async read(code){
    return (await getDatabase().ref('rooms/'+code).get()).val() as Row|null
  },
  async write(code,expected,next){
    const ref=getDatabase().ref('rooms/'+code)
    // Firebase can pass null on the first attempt, before the local cache is warm.
    const tx=await ref.transaction((row:Row|null)=>{
      if(!row&&expected!==0)return null
      if((row?.version??0)!==expected)return
      return next
    },undefined,false)
    if(expected&&next&&tx.snapshot.val()===null)return false
    // Concurrent transactions can observe a speculative version before get() catches up.
    if(!tx.committed)await new Promise(resolve=>setTimeout(resolve,35+Math.random()*90))
    return tx.committed
  },
  async prune(now){
    const expired=await getDatabase().ref('rooms').orderByChild('expires').endAt(now).limitToFirst(12).get()
    const tasks:Promise<unknown>[]=[]
    expired.forEach(item=>{
      tasks.push(item.ref.transaction((r:Row|null)=>r&&r.expires<=now?null:undefined))
    })
    await Promise.all(tasks)
  }
}
export const movieNight=onRequest({
  region:'europe-west1',maxInstances:3,secrets:[key],timeoutSeconds:40,
  cors:['https://crsadev.github.io']
},async(req,res)=>{
  res.set('Cache-Control','private, no-store')
  try{
    if(req.method==='GET'&&req.path==='/api/films'){
      const data=await catalogResponse(new Request('https://localhost'+req.originalUrl),key.value())
      res.set('Cache-Control',data.headers.get('Cache-Control')||'no-store')
      res.status(data.status).json(await data.json())
      return
    }
    if(req.method!=='POST'||req.path!=='/api/room'||!req.is('application/json'))throw new GameError('Richiesta non valida.')
    const result=await execute(store,parse(req.rawBody.toString('utf8')),key.value())
    const updates=result.room?getDatabase().ref('rooms/'+result.room.code+'/version').toString()+'.json':undefined
    res.json({...result,updates})
  }catch(e){
    const data=failure(e)
    res.status(data.status).json(data)
  }
})
