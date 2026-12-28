import { refresh } from '../_shared/refresh.ts'
import { endpoint } from '../_shared/http.ts'
import { postgres } from '../_shared/postgres.ts'

const secret = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') || '{}').default
  || Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
const store = postgres(Deno.env.get('SUPABASE_URL') || '', secret)
const key=Deno.env.get('TMDB_API_KEY') || ''
const serve=endpoint(store,key,Deno.env.get('MOVIENIGHT_ORIGIN'))
Deno.serve(async request=>{
  if(request.method!=='POST'||!new URL(request.url).pathname.endsWith('/refresh'))return serve(request)
  try{return await refresh(store.rpc,key,request)}
  catch{return Response.json({error:'Import failed'},{status:503})}
})
