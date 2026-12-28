import type {Rpc} from './postgres.ts'
import {byId, genres, isRemote, type Genre, type Movie} from './lib/catalog.ts'
import {amount,GameError,pool,shuffle,type Selection,type Settings} from './lib/game.ts'

const codes:Record<Genre,number>={
  Azione:28,Avventura:12,Animazione:16,Commedia:35,Dramma:18,
  Romantico:10749,Fantascienza:878,Thriller:53,Horror:27,Fantasy:14,Giallo:9648
}
type Film={vote_count?:number;id:number;title:string;overview:string;poster_path:string;release_date:string;
  genre_ids?:number[];genres?:{id:number}[];adult:boolean;runtime?:number;
  credits?:{crew:{name:string;job:string}[]}}
const cache=new Map<string,{until:number;value:Promise<Film[]>}>()
export async function query(key:string,path:string,params:Record<string,string>){
  if(!key)throw new GameError('TMDB non configurato.',503)
  const url=new URL('https://api.themoviedb.org/3/'+path)
  url.search=new URLSearchParams({language:'it-IT',...params}).toString()
  const slot=url.toString()
  const found=cache.get(slot)
  if(found&&found.until>Date.now())return found.value
  url.searchParams.set('api_key',key)
  const value=(async()=>{
    const res=await fetch(url,{signal:AbortSignal.timeout(4500)})
    if(!res.ok)throw new GameError('TMDB non disponibile. Riprova tra poco.',503)
    const raw=await res.json() as Film&{results?:Film[]}
    return raw.results??[raw]
  })()
  if(cache.size>=100)cache.delete(cache.keys().next().value!)
  cache.set(slot,{until:Date.now()+30*60000,value})
  try{return await value}catch{cache.delete(slot);throw new GameError('TMDB non disponibile. Riprova tra poco.',503)}
}
export function convert(f:Film):Movie[]{
  if(!f.id||!f.title||f.adult||!f.release_date||f.release_date>new Date().toISOString().slice(0,10)||
    !f.overview?.trim()||!/^\/[A-Za-z0-9._-]+$/.test(f.poster_path))return []
  const ids=f.genre_ids||f.genres?.map(g=>g.id)||[]
  const tags=genres.filter(g=>ids.includes(codes[g]))
  return [{id:'tmdb-'+f.id,title:f.title,plot:f.overview,year:Number(f.release_date.slice(0,4)),
    minutes:f.runtime||0,genres:tags,image:f.poster_path,
    director:f.credits?.crew?.filter(p=>p.job==='Director').map(p=>p.name).join(', ')||''}]
}
export async function details(key:string,id:string){
  if(!isRemote(id))throw new GameError('Titolo non valido.')
  const [film]=await query(key,'movie/'+id.slice(5),{append_to_response:'credits'})
  const result=convert(film)[0]
  if(!result)throw new GameError('Film non disponibile.',404)
  return result
}
async function page(key:string,tags:Genre[],trending:boolean,n:number){
  const genreIds=tags.map(g=>codes[g]).filter(Boolean)
  const params:Record<string,string>={page:String(n)}
  if(!trending){
    Object.assign(params,{region:'IT',sort_by:'popularity.desc',include_adult:'false',
      'vote_count.gte':'100','primary_release_date.lte':new Date().toISOString().slice(0,10)})
    if(genreIds.length)params.with_genres=genreIds.join('|')
  }
  const films=await query(key,trending?'trending/movie/week':'discover/movie',params)
  return films.flatMap(f=>convert(f))
}
export async function browse(key:string,tags:Genre[],trending:boolean,pages=[1]){
  const results=await Promise.all(pages.map(n=>page(key,tags,trending,n).catch(()=>[])))
  const unique=new Map(results.flat().map(m=>[m.id,m]))
  if(!unique.size)throw new GameError('TMDB non disponibile. Riprova tra poco.',503)
  return [...unique.values()]
}

async function indexed(rpc:Rpc,mode:'random'|'ids'|'list',limit:number,tags:Genre[]=[],ids:string[]=[],search='',offset=0){
  return rpc<Movie[]>('movies',{
    p_mode:mode,p_tags:tags,p_ids:ids,p_query:search,p_offset:offset,p_limit:limit
  })
}
export async function prepare(s:Settings,key:string,players=1,rpc?:Rpc):Promise<Selection>{
  const n=amount(s)*(s.mode==='classic'?players:1)
  if(s.list){
    const ids=shuffle(s.list.ids).slice(0,n)
    const remote=ids.filter(isRemote)
    const films=rpc&&remote.length?await indexed(rpc,'ids',remote.length,[],remote):[]
    const known=new Set(films.map(m=>m.id))
    const missing=remote.filter(id=>!known.has(id))
    for(let i=0;i<missing.length;i+=5)
      films.push(...await Promise.all(missing.slice(i,i+5).map(id=>details(key,id))))
    return {ids,films,source:'list'}
  }
  let films:Movie[]=[]
  if(rpc&&!s.trending){
    films=await indexed(rpc,'random',n,s.genres).catch(()=>[])
  }
  if(key&&films.length<n){
    // Keep weekly trending separate from the long-lived ranked index.
    const count=Math.max(3,Math.min(10,Math.ceil(n/16)))
    const pages=Array.from({length:count},(_,i)=>i+1)
    try{
      const items=await browse(key,s.genres,!!s.trending,pages)
      const unique=new Map([...films,...shuffle(items)].map(m=>[m.id,m]))
      films=[...unique.values()].slice(0,n)
    }catch{}
  }
  if(s.trending&&films.length<amount(s))throw new GameError('Trending non disponibile per questa quantità. Riprova o scegli Tutti.',503)
  const seen=new Set(films.map(m=>m.title.toLowerCase()))
  const local=s.trending?[]:shuffle(pool(s)).filter(id=>!seen.has(byId.get(id)!.title.toLowerCase())).slice(0,n-films.length)
  return {ids:[...films.map(m=>m.id),...local],films,source:!films.length?'local':local.length?'mixed':'tmdb'}
}

async function listPage(rpc:Rpc,key:string,q:URLSearchParams){
  const offset=Number(q.get('offset')||0)
  const search=(q.get('q')||'').trim()
  if(!Number.isInteger(offset)||offset<0||offset>100000||search.length>100)
    throw new GameError('Ricerca non valida.')
  const found=await indexed(rpc,'list',26,[],[],search,offset)
  // Rare titles may be missing from the curated index.
  if(search.length>1&&offset===0&&found.length<25&&key){
    const rows=await query(key,'search/movie',{query:search,include_adult:'false',page:'1'}).catch(()=>[])
    const merged=new Map([...found,...rows.flatMap(f=>convert(f))].map(m=>[m.id,m]))
    return {items:[...merged.values()].slice(0,25),more:false}
  }
  return {items:found.slice(0,25),more:found.length>25}
}

export async function catalogResponse(request:Request,key:string,rpc?:Rpc){
  const q=new URL(request.url).searchParams
  try{
    if(q.has('offset')&&rpc)return Response.json(await listPage(rpc,key,q),{headers:{'Cache-Control':'private, max-age=120'}})
    const id=q.get('id')
    const tag=q.get('genre')||''
    if(!id&&tag&&tag!=='Trending'&&!genres.includes(tag as Genre))throw new GameError('Genere non valido.')
    const list=id?[await details(key,id)]:await browse(key,tag&&tag!=='Trending'?[tag as Genre]:[],tag==='Trending',[1,2])
    return Response.json(list,{headers:{'Cache-Control':'public, max-age=900'}})
  }catch(e){return Response.json({error:'Catalogo non disponibile'},{status:e instanceof GameError?e.status:503})}
}
