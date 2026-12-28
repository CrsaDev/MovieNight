import {byId, genres, isRemote, type Genre, type Movie} from './lib/catalog.ts'
import {amount,GameError,pool,shuffle,type Selection,type Settings} from './lib/game.ts'

const codes:Record<Genre,number>={
  Disney:0,Azione:28,Avventura:12,Animazione:16,Commedia:35,Dramma:18,
  Romantico:10749,Fantascienza:878,Thriller:53,Horror:27,Fantasy:14,Giallo:9648
}
type Film={id:number;title:string;overview:string;poster_path:string;release_date:string;
  genre_ids?:number[];genres?:{id:number}[];adult:boolean;runtime?:number;
  credits?:{crew:{name:string;job:string}[]}}
const cache=new Map<string,{until:number;value:Promise<Film[]>}>()
async function query(key:string,path:string,params:Record<string,string>){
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
function convert(f:Film,disney=false):Movie[]{
  if(!f.id||!f.title||f.adult||!f.release_date||f.release_date>new Date().toISOString().slice(0,10)||
    !f.overview?.trim()||!/^\/[A-Za-z0-9._-]+$/.test(f.poster_path))return []
  const ids=f.genre_ids||f.genres?.map(g=>g.id)||[]
  const tags=genres.filter(g=>g==='Disney'?disney:ids.includes(codes[g]))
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
  const disney=tags.includes('Disney')
  const genreIds=tags.map(g=>codes[g]).filter(Boolean)
  const params:Record<string,string>={page:String(n)}
  if(!trending){
    Object.assign(params,{region:'IT',sort_by:'popularity.desc',include_adult:'false',
      'vote_count.gte':disney?'250':'500','primary_release_date.lte':new Date().toISOString().slice(0,10)})
    if(disney)params.with_companies='2|3|6125'
    if(genreIds.length)params.with_genres=genreIds.join('|')
  }
  const films=await query(key,trending?'trending/movie/week':'discover/movie',params)
  return films.flatMap(f=>convert(f,disney))
}
export async function browse(key:string,tags:Genre[],trending:boolean,pages=[1]){
  const groups=tags.includes('Disney')&&tags.length>1?[['Disney'] as Genre[],tags.filter(g=>g!=='Disney')]:[tags]
  const results=await Promise.all(groups.flatMap(g=>pages.map(n=>page(key,g,trending,n).catch(()=>[]))))
  const unique=new Map(results.flat().map(m=>[m.id,m]))
  if(!unique.size)throw new GameError('TMDB non disponibile. Riprova tra poco.',503)
  return [...unique.values()]
}
export async function prepare(s:Settings,key:string):Promise<Selection>{
  const n=amount(s)
  if(s.list){
    const ids=shuffle(s.list.ids).slice(0,n)
    const films:Movie[]=[]
    const remote=ids.filter(isRemote)
    for(let i=0;i<remote.length;i+=5)
      films.push(...await Promise.all(remote.slice(i,i+5).map(id=>details(key,id))))
    return {ids,films,source:'list'}
  }
  let films:Movie[]=[]
  if(key){
    const start=s.trending?1:1+Math.floor(Math.random()*4)
    try{
      const items=await browse(key,s.genres,!!s.trending,[start,start+1,start+2])
      films=shuffle(items).slice(0,n)
    }catch{}
  }
  if(s.trending&&films.length<n)throw new GameError('Trending non disponibile per questa quantità. Riprova o scegli Tutti.',503)
  const seen=new Set(films.map(m=>m.title.toLowerCase()))
  const local=shuffle(pool(s)).filter(id=>!seen.has(byId.get(id)!.title.toLowerCase())).slice(0,n-films.length)
  return {ids:[...films.map(m=>m.id),...local],films,source:!films.length?'local':local.length?'mixed':'tmdb'}
}
export async function catalogResponse(request:Request,key:string){
  const q=new URL(request.url).searchParams
  try{
    const id=q.get('id')
    const tag=q.get('genre')||''
    if(!id&&tag&&tag!=='Trending'&&!genres.includes(tag as Genre))throw new GameError('Genere non valido.')
    const list=id?[await details(key,id)]:await browse(key,tag&&tag!=='Trending'?[tag as Genre]:[],tag==='Trending',[1,2])
    return Response.json(list,{headers:{'Cache-Control':'public, max-age=900'}})
  }catch(e){return Response.json({error:'Catalogo non disponibile'},{status:e instanceof GameError?e.status:503})}
}
