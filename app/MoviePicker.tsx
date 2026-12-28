import {useEffect,useRef,useState} from 'react'
import {Check,Plus,Search} from 'lucide-react'
import {listMovies} from './api'
import {byId,movies,normalize,poster,type Movie} from '../supabase/functions/_shared/lib/catalog'

export function MoviePicker({ids,toggle}:{ids:string[];toggle:(id:string)=>void}){
  const [query,setQuery]=useState('')
  const [selected,setSelected]=useState(false)
  const [offset,setOffset]=useState(0)
  const [localLimit,setLocalLimit]=useState(25)
  const [retry,setRetry]=useState(0)
  const [items,setItems]=useState<Movie[]>([])
  const [more,setMore]=useState(false)
  const [status,setStatus]=useState<'loading'|'ready'|'error'>('loading')
  const box=useRef<HTMLDivElement>(null)
  function reset(){
    setItems([]);setOffset(0);setLocalLimit(25);setMore(false);setStatus('loading')
    box.current?.scrollTo(0,0)
  }
  useEffect(()=>{
    if(selected)return
    const controller=new AbortController()
    const {signal}=controller
    setStatus('loading')
    const timer=setTimeout(async()=>{
      try{
        const page=await listMovies(query.trim(),offset,signal)
        if(signal.aborted)return
        setItems(old=>[...new Map([...old,...page.items].map(m=>[m.id,m])).values()])
        setMore(page.more)
        setStatus('ready')
      }catch{if(!signal.aborted)setStatus('error')}
    },query&&!offset?320:0)
    return ()=>{clearTimeout(timer);controller.abort()}
  },[selected,query,offset,retry])
  const match=(m:Movie)=>normalize(m.title+' '+m.director).includes(normalize(query))
  const local=movies.filter(match)
  const saved=ids.map(id=>byId.get(id)).filter((m):m is Movie=>!!m&&match(m))
  const fallback=status==='error'&&!offset
  const showLocal=fallback||(status==='ready'&&query.trim()!==''&&!items.length&&local.length>0)
  const visible=selected?saved.slice(0,offset+25):showLocal?local.slice(0,localLimit):items
  const hasMore=selected?saved.length>offset+25:showLocal?local.length>localLimit:more&&status==='ready'
  return <>
    <div className="tabs pickerTabs">
      <button aria-pressed={!selected} onClick={()=>{if(selected){reset();setSelected(false)}}}>Catalogo</button>
      <button aria-pressed={selected} onClick={()=>{if(!selected){reset();setSelected(true)}}}>Selezionati · {ids.length}</button>
    </div>
    <label className="search"><Search/><input placeholder="Cerca un titolo" aria-label="Cerca un titolo" maxLength={100} value={query} onChange={e=>{reset();setQuery(e.target.value)}}/></label>
    <div className="chooser" ref={box}>
      {visible.map(m=>{
        const on=ids.includes(m.id)
        return <button key={m.id} className="filmRow" aria-pressed={on} onClick={()=>toggle(m.id)}>
          <img loading="lazy" src={poster(m.id)} alt=""/>
          <span>{m.title}<small>{[m.year,m.genres[0]].filter(Boolean).join(' · ')}</small></span>
          {on?<Check className="accent"/>:<Plus/>}
        </button>
      })}
      {!selected&&status==='loading'?<p className="pickerStatus" role="status">Carico i film…</p>:
        !selected&&status==='error'?<div className="pickerStatus" role="status">
          <small>{fallback?'Catalogo offline. Mostro i film locali.':'Caricamento interrotto.'}</small>
          <button className="textBtn full" onClick={()=>setRetry(n=>n+1)}>Riprova</button>
        </div>:!visible.length&&<p className="pickerStatus" role="status">{selected&&!ids.length?'Aggiungi film dal catalogo.':'Nessun film trovato.'}</p>}
      {hasMore&&<button className="textBtn full moreFilms" onClick={()=>showLocal&&!selected?setLocalLimit(n=>n+25):setOffset(n=>n+25)}>Carica altri 25 film</button>}
    </div>
  </>
}
