import {useEffect,useRef,useState, type ReactNode} from 'react'
import {ArrowDownToLine, Bookmark, Check, ChevronLeft, ChevronRight, CircleHelp, Clapperboard, Heart, ListPlus, LogIn, Plus, Search, Share2, Shuffle, Trash2, Users, X} from 'lucide-react'
import {fetchMovies} from './api'
import {isRemote,remember,movies, movieById, byId, normalize, poster, duration, type FilmList, type Movie,watchId} from '../supabase/functions/_shared/lib/catalog'

export function Brand({home}:{home?:()=>void}){
  const inner=<><img src="./favicon.svg" alt="" width="42" height="42"/>MovieNight</>
  return home?<button className="brand" onClick={home}>{inner}</button>:<span className="brand">{inner}</span>
}
export function Glints(){
  return <svg className="glints" width="56" height="56" viewBox="0 0 56 56" fill="currentColor" aria-hidden="true"><path d="M21 13C23 29 24 30 39 34C24 37 23 39 21 55C18 40 17 37 3 34C17 30 18 29 21 13Z"/><path d="M42 0C43 10 45 12 54 14C44 16 43 18 42 28C40 18 39 16 30 14C39 12 40 11 42 0Z"/></svg>
}
export function Modal({title,close,children,wide=false}:{title:string;close:()=>void;children:ReactNode;wide?:boolean}){
  const ref=useRef<HTMLDialogElement>(null)
  useEffect(()=>{
    const el=ref.current!
    el.showModal()
    const old=document.body.style.overflow
    document.body.style.overflow='hidden'
    return ()=>{el.close();document.body.style.overflow=old}
  },[])
  return <dialog ref={ref} aria-label={title} className={wide?'wide':''} onCancel={e=>{e.preventDefault();close()}} onClick={e=>{if(e.target===ref.current)close()}}>
    <div className="dialogBody">
      <div className="modalHead"><h2>{title}</h2><button autoFocus className="iconBtn" onClick={close} aria-label="Chiudi"><X/></button></div>
      {children}
    </div>
  </dialog>
}

export function Home({create,join,detail,lists,help}:{create:()=>void;join:()=>void;detail:(m:Movie)=>void;lists:()=>void;help:()=>void}){
  const [genre,setGenre]=useState('')
  const [results,setResults]=useState<Movie[]>([])
  const [status,setStatus]=useState('loading')
  useEffect(()=>{
    let active=true
    setResults([]);setStatus('loading')
    fetchMovies('genre='+encodeURIComponent(genre)).then(items=>{
      if(active){setResults(items);setStatus('ready')}
    }).catch(()=>{if(active)setStatus('error')})
    return ()=>{active=false}
  },[genre])
  const local=movies.filter(m=>!genre||m.genres.some(g=>g===genre))
  const seen=new Set(results.map(m=>normalize(m.title)+m.year))
  const visible=[...results,...local.filter(m=>!seen.has(normalize(m.title)+m.year))]
  const track=useRef<HTMLDivElement>(null)
  const move=(d:number)=>{
    const el=track.current!
    if(el.children.length<2)return
    const width=el.children[1].getBoundingClientRect().left-el.children[0].getBoundingClientRect().left
    const end=el.scrollWidth-el.clientWidth
    let x=el.scrollLeft+d*Math.max(1,Math.floor(el.clientWidth/width))*width
    if(d===1&&el.scrollLeft>=end-2)x=0
    if(d===-1&&el.scrollLeft<=2)x=end
    el.scrollTo({left:x,behavior:'smooth'})
  }
  return <main className="home">
    <div className="night" aria-hidden="true"><img src="./notte.svg" fetchPriority="high" alt=""/></div>
    <header className="wrap header">
      <Brand/>
      <nav><button onClick={help} className="help" aria-label="Come funziona"><CircleHelp/><span>Come funziona</span></button>
        <button onClick={lists} className="saved"><Bookmark/>Le mie liste</button>
      </nav>
    </header>
    <div className="wrap intro">
      <h1>Cosa guardiamo<br/><span>stasera?</span><Glints/></h1>
      <p>Invita gli amici, scorri i film e trova quello che mette tutti d’accordo.</p>
      <div className="actions">
        <button className="btn primary" onClick={create}><Plus strokeWidth={2.5}/>Crea stanza</button>
        <button className="btn secondary" onClick={join}><LogIn/>Entra con codice</button>
      </div>
    </div>
    <section className="wrap discover" aria-label="Film da scoprire">
      <div className="row spread">
        <h2><Clapperboard/> Film da scoprire</h2>
        <div className="row arrows">
          <button className="iconBtn" aria-label="Film precedenti" onClick={()=>move(-1)}><ChevronLeft/></button>
          <button className="iconBtn" aria-label="Altri film" onClick={()=>move(1)}><ChevronRight/></button>
        </div>
      </div>
      <div className="shelf">{['','Trending','Disney','Horror','Azione','Avventura','Commedia','Romantico','Fantascienza','Fantasy','Animazione','Thriller','Giallo','Dramma'].map(g=><button key={g} aria-pressed={genre===g} onClick={()=>{setGenre(g);track.current?.scrollTo(0,0)}}>{g||'Tutti'}</button>)}</div>
      {status==='error'&&<small role="status">{genre==='Trending'?'Trending non disponibile. Riprova tra poco.':'TMDB non disponibile. Puoi sfogliare i titoli salvati.'}</small>}
      {genre==='Trending'&&status==='loading'&&<small role="status">Carico i film della settimana…</small>}
      <div className="posters" ref={track}>{visible.map((m,i)=><button key={m.id} className="poster" onClick={()=>detail(m)} aria-label={m.title}>
        <img src={poster(m.id)} alt={m.title} draggable={false} loading={i<9?'eager':'lazy'}/>
      </button>)}</div>
      <footer className="tmdbCredit"><a href="https://www.themoviedb.org/" aria-label="The Movie Database"><img src="./tmdb.svg" alt="TMDB"/></a><small>This product uses the TMDB API but is not endorsed or certified by TMDB.</small></footer>
    </section>
  </main>
}

export function Guide({start}:{start:()=>void}){
  return <div className="stack guide">
    <div><Users/><div><h3>Riunisci gli amici</h3><p>Crea una stanza, scegli i generi o una lista e condividi il codice. Quando siete almeno in due, chi ha creato la stanza può iniziare.</p></div></div>
    <div><Heart/><div><h3>Scorri e vota</h3><p>Gli stessi film arrivano in ordine diverso a ciascuno. Scorri a sinistra per tenere un film, a destra per toglierlo. Toccando la locandina leggi la trama. I voti personali restano privati.</p></div></div>
    <div><Shuffle/><div><h3>Scegliete il film</h3><p>In Classica, se tenete tutti più di un film, li rivedete in un secondo giro. Se restano più finalisti votate un titolo o Casuale. Serve la maggioranza assoluta per sorteggiare. Se due titoli pareggiano decide chi guida la stanza.</p>
      <p>In Veloce vince il primo film tenuto da tutti. Altrimenti si estrae tra le vostre preferenze. Se avete scartato tutto, in Veloce si pesca dal mazzo e in Classica potete ricominciare.</p></div></div>
    <button className="btn primary full" onClick={start}><Plus/> Crea stanza</button>
  </div>
}
export function Details({m,saved,toggle}:{m:Movie;saved:boolean;toggle:()=>void}){
  const [extra,setExtra]=useState<Movie|null>(null)
  useEffect(()=>{
    let live=true
    if(isRemote(m.id)&&!m.minutes)fetchMovies('id='+m.id).then(([item])=>{if(live)setExtra(item)}).catch(()=>{})
    return ()=>{live=false}
  },[m.id])
  const full=extra||m
  return <div className="cinema">
    <div className="backdropArt" style={{backgroundImage:'url('+poster(m.id)+')'}}/>
    <div className="synopsis">
      <img loading="lazy" src={poster(m.id)} alt=""/>
      <div><p>{[m.year,duration(full)].filter(Boolean).join(' · ')}</p><h2>{m.title}</h2>
      <span>{m.genres.join(' · ')}</span></div>
    </div>
    <p className="story">{m.plot}</p>
    {full.director&&<p className="byline">Regia di <strong>{full.director}</strong></p>}
    <button className="btn full secondary" aria-pressed={saved} onClick={toggle}><Bookmark fill={saved?'currentColor':'none'}/>{saved?'Salvato in Da vedere':'Salva in Da vedere'}</button>
  </div>
}

export function Lists({lists,save,useList,notice}:{lists:FilmList[];save:(l:FilmList[])=>void;useList:(l:FilmList)=>void;notice:(msg:string)=>void}){
  const [draft,setDraft]=useState<FilmList|null>(null)
  const [q,setQ]=useState('')
  const [deleting,setDeleting]=useState(false)
  const [error,setError]=useState('')
  const input=useRef<HTMLInputElement>(null)
  const edit=(l:FilmList|null)=>{setDraft(l);setQ('');setDeleting(false);setError('')}
  const persist=()=>{
    if(!draft||!draft.name.trim()){setError('Scegli un nome per la lista.');return}
    if(!draft.ids.length&&draft.id!==watchId){setError('Scegli almeno un film.');return}
    const l={...draft,name:draft.name.trim()}
    save(lists.some(f=>f.id===l.id)?lists.map(f=>f.id===l.id?l:f):[...lists,l])
    edit(null)
  }
  const exportList=(l:FilmList)=>{
    const a=document.createElement('a')
    a.href=URL.createObjectURL(new Blob([JSON.stringify({name:l.name,ids:l.ids,films:l.ids.filter(isRemote).map(movieById)})],{type:'application/json'}))
    a.download='movienight-'+normalize(l.name)+'.json'
    a.click()
    setTimeout(()=>URL.revokeObjectURL(a.href),1000)
  }
  async function importList(file?:File){
    if(!file)return
    try{
      if(file.size>1000000)throw Error()
      const l=JSON.parse(await file.text())
      if(!Array.isArray(l.ids)||typeof l.name!=='string')throw Error()
      if(Array.isArray(l.films))remember(l.films.filter((m:Movie)=>m&&typeof m.title==='string'&&typeof m.plot==='string'&&typeof m.director==='string'&&typeof m.year==='number'&&typeof m.minutes==='number'&&Array.isArray(m.genres)&&m.genres.every(g=>typeof g==='string')&&!byId.has(m.id)))
      const ids=[...new Set<string>(l.ids)].filter(id=>byId.has(id))
      if(!ids.length)throw Error()
      edit({name:l.name.slice(0,40),id:crypto.randomUUID(),ids})
      if(ids.length<l.ids.length)setError('Ho incluso solo i film disponibili, senza duplicati.')
    }catch{setError('File non valido. Seleziona una lista JSON esportata da MovieNight.')}
  }
  if(draft){
    const filtered=[...byId.values()].filter(m=>normalize(m.title+' '+m.director).includes(normalize(q)))
    const ordered=filtered.slice().sort((a,b)=>Number(draft.ids.includes(b.id))-Number(draft.ids.includes(a.id)))
    return <div className="stack compact">
      <div className="row spread"><button className="textBtn" onClick={()=>edit(null)}>Annulla</button>
        {draft.id!==watchId&&lists.some(l=>l.id===draft.id)&&<button className="textBtn danger" onClick={()=>{
          if(deleting){save(lists.filter(l=>l.id!==draft.id));edit(null);notice('Lista eliminata')}else setDeleting(true)
        }}><Trash2/>{deleting?'Conferma eliminazione':'Elimina'}</button>}
      </div>
      <input maxLength={40} disabled={draft.id===watchId} value={draft.name} onChange={e=>setDraft({...draft,name:e.target.value})} placeholder="Nome della lista" aria-label="Nome della lista"/>
      <label className="search"><Search/><input placeholder="Cerca per titolo o regista" value={q} onChange={e=>setQ(e.target.value)}/></label>
      <div className="chooser">{ordered.map(m=>{
        const on=draft.ids.includes(m.id)
        return <button key={m.id} className="filmRow" aria-pressed={on} onClick={()=>{
          setError('');setDraft({...draft,ids:on?draft.ids.filter(id=>id!==m.id):[...draft.ids,m.id]})
        }}><img loading="lazy" src={poster(m.id)} alt=""/><span>{m.title}<small>{m.year} · {m.genres[0]}</small></span>{on?<Check className="accent"/>:<Plus/>}</button>
      })}{!filtered.length&&<p>Nessun film trovato.</p>}</div>
      {error&&<p className="error">{error}</p>}
      <button className="btn primary full" onClick={persist}>Salva lista · {draft.ids.length} film</button>
    </div>
  }
  return <div className="stack">
    <p className="muted">Le liste restano su questo dispositivo. Esportale per portarle con te.</p>
    {lists.map(l=><div key={l.id} className="listItem">
      <button className="listTitle" onClick={()=>edit(l)}>
        {l.ids.length?<img src={poster(l.ids[0])} alt=""/>:<span className="emptyCover"><Bookmark/></span>}
        <span>{l.name}<small>{l.ids.length} film · Modifica</small></span>
      </button>
      {l.ids.length>0&&<><button className="iconBtn" aria-label={'Esporta '+l.name} onClick={()=>exportList(l)}><ArrowDownToLine/></button><button className="textBtn" onClick={()=>useList(l)}>Usa</button></>}
    </div>)}
    {error&&<p className="error">{error}</p>}
    <div className="row listActions">
      <button className="btn secondary" onClick={()=>input.current?.click()}><Share2/> Importa</button>
      <input ref={input} hidden type="file" accept=".json,application/json" onChange={e=>{void importList(e.target.files?.[0]);e.target.value=''}}/>
      <button className="btn primary" onClick={()=>edit({id:crypto.randomUUID(),name:'',ids:[]})}><ListPlus/>Nuova lista</button>
    </div>
  </div>
}
