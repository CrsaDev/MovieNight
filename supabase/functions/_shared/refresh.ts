import { convert, query } from './tmdb.ts'
import type { Movie } from './lib/catalog.ts'
import type { Rpc } from './postgres.ts'

// Each decade has an independent page range. Interleave them so even the
// initial sync supplies a mix of eras. Exhausted decades drop out of the scan.
const years = [1900,1980,1990,2000,2010,2020]
const end = (1 << years.length)-1
const discoveries = 1<<15
export async function refresh(rpc:Rpc,key:string,request:Request){
  const ticket=request.headers.get('x-mn-ticket')
  if(!ticket||!/^[-a-f0-9]{36}$/.test(ticket))return new Response(null,{status:403})
  const cursor=await rpc<number|null>('claim',{p_ticket:ticket})
  if(cursor===null)return new Response(null,{status:403})
  const gems=cursor>=discoveries
  const position=cursor%discoveries
  let mask=position%64, page=1+Math.floor(position/64)
  const items=new Map<string,Movie&{votes:number}>()
  const today=new Date().toISOString().slice(0,10)
  for(let i=0;i<6 && page<=500 && mask!==end;i++,page++){
    const started=Date.now()
    await Promise.all(years.map(async(year,index)=>{
      if(mask & (1<<index))return
      const upper=years[index+1]
      const rows=await query(key,'discover/movie',{
        page:String(page),include_adult:'false',sort_by:'vote_count.desc',
        'primary_release_date.gte':year+'-01-01',
        'primary_release_date.lte':upper?(upper-1)+'-12-31':today,
        'with_runtime.gte':'60',
        'vote_count.gte':gems?'40':'100','vote_average.gte':gems?'6.5':'5.5',
        ...(gems?{'vote_count.lte':'99'}:{})
      })
      for(const row of rows){
        const [movie]=convert(row)
        if(movie)items.set(movie.id,{...movie,votes:row.vote_count||0})
      }
      if(!rows.length)mask|=1<<index
    }))
    await new Promise(resolve=>setTimeout(resolve,Math.max(0,500-(Date.now()-started))))
  }
  const next=mask===end||page>500 ? (gems?0:discoveries)
    : (gems?discoveries:0)+(page-1)*64+mask
  await rpc('ingest',{p_cursor:cursor,p_next:next,p_items:[...items.values()]})
  return Response.json({added:items.size})
}
