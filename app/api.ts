import {createClient} from '@supabase/supabase-js'
import {remember,type Movie} from '../supabase/functions/_shared/lib/catalog'

declare const SUPABASE_URL:string
declare const SUPABASE_PUBLISHABLE_KEY:string

// Realtime receives revisions only. The server verifies each player's room
// token before returning a snapshot, including after a reconnect.
export const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},
})
const base = SUPABASE_URL+'/functions/v1/movienight'
export function api(path:string,options:RequestInit={}){
  const headers=new Headers(options.headers)
  headers.set('apikey',SUPABASE_PUBLISHABLE_KEY)
  return fetch(base+'/'+path,{...options,headers})
}
export async function fetchMovies(query:string){
  const response=await api('films?'+query,{signal:AbortSignal.timeout(9000)})
  if(!response.ok)throw Error()
  const items=await response.json() as Movie[]
  remember(items)
  return items
}

export async function listMovies(q:string,offset:number,signal:AbortSignal){
  const params=new URLSearchParams({q,offset:String(offset)})
  const response=await api('films?'+params,{signal:AbortSignal.any([signal,AbortSignal.timeout(12000)])})
  if(!response.ok)throw Error()
  const page=await response.json() as {items:Movie[];more:boolean}
  remember(page.items)
  return page
}
