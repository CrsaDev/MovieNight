import {useEffect,useLayoutEffect,useRef,useState, type CSSProperties} from 'react'
import {Bookmark, Copy, Crown, Heart, Info, LogOut, Play, RotateCcw, Share2, SlidersHorizontal, Sparkles, Shuffle, Star, X, Zap} from 'lucide-react'
import {amount,type Snapshot} from '../supabase/functions/_shared/lib/game'
import {duration,movieById,poster,type Movie} from '../supabase/functions/_shared/lib/catalog'
import type {Send} from './useRoom'
import {Brand,Glints} from './ui'

type Props={r:Snapshot;busy:boolean;send:Send;detail:(m:Movie)=>void;notice:(msg:string)=>void;show:(p:'leave'|'edit')=>void;toggle:(id:string)=>void;stored:string[];blocked:boolean}
export function Players({r,send,busy}:{r:Snapshot;send:Send;busy:boolean}){
  const [kick,setKick]=useState('')
  return <div className="people stack compact">
    {r.people.map((p,i)=><div className="person" key={p.id}>
      <span className="avatar" style={{'--h':(258+i*77)%360} as CSSProperties}>{p.name[0].toUpperCase()}</span>
      <span className="pname">{p.name}{r.me===p.id&&' (tu)'}{!i&&<Crown size={16}/>}
        <small>{!p.online?'Offline':r.phase==='voting'?p.cursor+' di '+p.total+' film':!i?'Organizzatore':'In stanza'}</small>
      </span>
      {i>0&&r.people[0].id===r.me&&r.phase==='waiting'&&(
        kick===p.id?<div className="row"><button onClick={()=>send({type:'remove',id:p.id})} disabled={busy} className="textBtn danger">Rimuovi</button><button aria-label="Annulla" className="iconBtn" onClick={()=>setKick('')}><X/></button></div>
        :<button className="iconBtn" aria-label={'Rimuovi '+p.name} onClick={()=>setKick(p.id)}><X/></button>
      )}
    </div>)}
  </div>
}
function Lobby({r,busy,show,send,notice}:Props){
  const host=r.me===r.people[0].id
  const {settings:s}=r
  async function copy(value:string){
    try{await navigator.clipboard.writeText(value);notice(value===r.code?'Codice copiato':'Link di invito copiato')}
    catch{window.prompt('Copia l’invito',value)}
  }
  async function invite(){
    const url=location.origin+location.pathname+'?stanza='+r.code
    if(navigator.share){
      try{await navigator.share({title:'MovieNight',text:'Scegliamo il film di stasera! Il codice è '+r.code,url});return}
      catch(e){if((e as Error).name==='AbortError')return}
    }
    await copy(url)
  }
  const enabled=r.people.length>1&&r.people.every(p=>p.online)
  return <section className="panel stack">
    <div className="center">
      <span className="muted">Codice stanza</span>
      <button className="code" onClick={()=>copy(r.code)} aria-label={'Copia codice '+r.code}>{r.code}<Copy/></button>
      <button className="btn secondary full" onClick={invite}><Share2/>Invita amici</button>
    </div>
    <div className="prefs">
      <div><h3>{s.mode==='classic'?<Heart/>:<Zap/>}{s.mode==='classic'?'Classica':'Veloce'} · {amount(s)} film{s.mode==='classic'?' a testa':''}</h3>
        <p>{s.list?.name||(s.trending?'Trending':s.genres.join(', ')||'Tutti i generi')}</p></div>
      {host&&<button className="iconBtn" aria-label="Modifica stanza" onClick={()=>show('edit')}><SlidersHorizontal/></button>}
    </div>
    <div><h3 className="groupTitle">Partecipanti · {r.people.length}</h3><Players r={r} send={send} busy={busy}/></div>
    {host?<div className="center">
      <button className="btn primary full" disabled={!enabled||busy} onClick={()=>send({type:'start'})}><Play fill="currentColor"/>Avvia serata</button>
      {!enabled&&<small className="hint">{r.people.length<2?'Servono almeno 2 persone per iniziare.':'In attesa di chi è offline.'}</small>}
    </div>:<p className="center muted">In attesa che {r.people[0].name} avvii la serata…</p>}
    <button className="textBtn exitRoom" disabled={busy} onClick={()=>show('leave')}><LogOut/>Esci dalla lobby</button>
  </section>
}

function Voting({r,send,busy,detail,blocked}:Props){
  const first=r.settings.mode==='classic'&&r.stage===1
  const canStar=first&&!r.starUsed
  const [{dx,dy},move]=useState({dx:0,dy:0})
  const [flying,setFlying]=useState(false)
  const start=useRef<{x:number;y:number}|null>(null)
  const pending=useRef(false)
  const id=r.deck[r.cursor]
  const m=movieById(id)
  const vote=async(yes:boolean,favorite=false)=>{
    if(!id||busy||pending.current||blocked)return
    pending.current=true
    setFlying(true)
    move(favorite?{dx:0,dy:-window.innerHeight}:{dx:(yes?-1:1)*window.innerWidth,dy:0})
    const result=send({type:'vote',id,yes,favorite})
    await Promise.all([result,new Promise(resolve=>setTimeout(resolve,220))])
    move({dx:0,dy:0});setFlying(false);pending.current=false
  }
  useEffect(()=>{
    function key(e:KeyboardEvent){
      if(e.repeat||blocked||!id)return
      if(canStar&&e.key==='ArrowUp'){e.preventDefault();void vote(true,true)}
      if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();void vote(e.key==='ArrowLeft')}
    }
    window.addEventListener('keydown',key)
    return ()=>window.removeEventListener('keydown',key)
  })
  if(!id)return <section className="panel stack center waiting">
    <Glints/><h2>Hai votato tutti i film!</h2><p>{r.people.some(p=>!p.online)?'Aspettiamo chi si sta riconnettendo. Dopo 75 secondi la partita prosegue senza chi è offline.':'Aspettiamo che gli altri finiscano.'}</p>
    <Players r={r} send={send} busy={busy}/>
  </section>
  return <section className="voting">
    <div className="row spread progress"><span>{r.settings.mode==='fast'?'Veloce':r.stage===1?'Round 1 · I tuoi film':'Round 2 · Voto finale'}</span><span>Film {r.cursor+1} di {r.deck.length}</span></div>
    <div className="bar"><span style={{width:100*(r.cursor+1)/r.deck.length+'%','--previous':r.cursor/(r.cursor+1)} as CSSProperties}/></div>
    <div className="deck">
      {r.deck[r.cursor+1]&&<img alt="" className="nextCard" src={poster(r.deck[r.cursor+1])}/>}
      <button className={'card'+(canStar?' canStar':'')+(flying?' fly':'')} key={id}
        aria-label={'Trama di '+m.title}
        style={{transform:'translate('+dx+'px,'+dy+'px) rotate('+Math.max(-18,Math.min(18,dx*.05))+'deg)',transition:start.current!==null?'none':undefined}}
        onPointerDown={e=>{
          if(!e.isPrimary||flying||busy||blocked)return
          start.current={x:e.clientX,y:e.clientY}
          e.currentTarget.setPointerCapture(e.pointerId)
        }}
        onPointerMove={e=>{
          if(!start.current||!e.isPrimary)return
          const x=e.clientX-start.current.x,y=e.clientY-start.current.y
          move(canStar&&-y>Math.abs(x)?{dx:0,dy:y}:{dx:x,dy:0})
        }}
        onPointerUp={e=>{
          if(!start.current||!e.isPrimary)return
          const x=e.clientX-start.current.x,y=e.clientY-start.current.y
          start.current=null
          if(canStar&&y< -85&&-y>Math.abs(x))void vote(true,true)
          else if(Math.abs(x)>65&&(!first||Math.abs(x)>=Math.abs(y)))void vote(x<0)
          else {move({dx:0,dy:0});if(Math.hypot(x,y)<6)detail(m)}
        }}
        onPointerCancel={()=>{start.current=null;move({dx:0,dy:0})}}
        onClick={e=>{if(e.detail===0)detail(m)}}>
        <img src={poster(id)} draggable="false" alt=""/>
        <span className="cardInfo"><strong>{m.title}</strong><span>{[m.year,duration(m),m.genres.slice(0,2).join(' / ')].filter(Boolean).join(' · ')}</span><span className="info"><Info/>Leggi la trama</span></span>
        {dy< -24&&<span className="stamp starStamp">Preferito</span>}
        {Math.abs(dx)>24&&<span className={'stamp '+(dx<0?'y':'n')}>{dx<0?'Tieni':'Togli'}</span>}
      </button>
    </div>
    <div className={first?'voteButtons withStar':'voteButtons'}>
      <button className="yes" disabled={busy||flying} onClick={()=>vote(true)}><Heart fill="currentColor"/>Tieni</button>
      {first&&<button className="favorite" disabled={!canStar||busy||flying} onClick={()=>vote(true,true)}>
        <Star fill={r.starUsed?'none':'currentColor'}/>{r.starUsed?'Usata':'Preferito'}
      </button>}
      <button className="no" disabled={busy||flying} onClick={()=>vote(false)}><X/>Togli</button>
    </div>
    {first&&<small className="center starHint">{r.starUsed?'Preferito scelto per il voto finale':'Scorri in alto per scegliere un solo preferito'}</small>}
    {(r.source==='local'||r.source==='mixed')&&<small className="hint center">{r.source==='local'?'Catalogo locale · TMDB non disponibile':'TMDB e catalogo locale'}</small>}
  </section>
}
const reasons={
  quick:'Il primo sì di tutti!',agreed:'Ha messo tutti d’accordo!',
  favorite:'A parità di sì, ha vinto con più stelle.',
  popular:'Ha ricevuto più sì degli altri film.',
  random:'Sorteggiato a parità di sì e di stelle.',
  draw:'Nessun sì unanime. È uscito a sorte tra i film tenuti.',
  allSkipped:'Avete scartato tutto. Abbiamo sorteggiato un film del giro.',
  none:'Avete scartato tutti i film. Provate a cambiare lista o generi.','':''
}
function Result({r,busy,send,detail,toggle,stored,show}:Props){
  const m=movieById(r.result)
  const saved=stored.includes(r.result)
  return <section className="panel center stack result">
    <h3><Sparkles/>{m?'Il film di stasera':'Nessun film scelto'}</h3>
    {m&&<>
      <button className="winnerPoster" onClick={()=>detail(m)}><img src={poster(m.id)} alt={m.title}/></button>
      <h2>{m.title}</h2><small>{[m.year,duration(m),m.genres.join(' / ')].filter(Boolean).join(' · ')}</small>
    </>}
    <p>{reasons[r.reason]}</p>
    {m&&<div className="row">
      <button className="btn secondary full" onClick={()=>detail(m)}><Info/>Trama e dettagli</button>
      <button className="iconBtn" aria-pressed={saved} aria-label="Salva in Da vedere" onClick={()=>toggle(m.id)}><Bookmark fill={saved?'currentColor':'none'}/></button>
    </div>}
    {r.me===r.people[0].id?<button className="btn primary full" disabled={busy} onClick={()=>send({type:'again'})}><RotateCcw/>Nuovo giro</button>:<small>{r.people[0].name} può avviare un nuovo giro.</small>}
    <button className="textBtn exitRoom" disabled={busy} onClick={()=>show('leave')}><LogOut/>Torna alla home</button>
  </section>
}
function Interlude({r,duration}:{r:Snapshot;duration:number}){
  const final=r.phase==='finished'
  const draw=final&&['random','draw','allSkipped'].includes(r.reason)
  const fast=r.settings.mode==='fast'
  const second=r.stage===2
  const label=final?(r.reason==='random'?'Parità':draw?'Sorteggio':'Risultato'):fast?'Veloce':'Round '+r.stage
  const title=final?(draw?'Estraiamo il film…':'Ci siamo!'):second?'Voto finale':'Si comincia!'
  const subtitle=final?(r.reason==='random'?'Tra i titoli a pari merito':draw?'Una scelta per la serata':'Il film di stasera è…'):
    second?(r.deck.length===1?'Un solo film da votare':'Votate le '+r.deck.length+' proposte del gruppo'):
    r.deck.length+' film'+(fast?' · Vince il primo sì di tutti':' a testa · Tieni quelli che ti ispirano')
  return <section className={'interlude'+(draw?' drawing':'')} style={{'--duration':duration+'ms'} as CSSProperties} role="status">
    <div className="fan" aria-hidden="true">
      <span/><span/><span>{draw?<Shuffle/>:final?<Sparkles/>:second?<Heart/>:<img src="./favicon.svg" alt=""/>}</span>
      <Glints/>
    </div>
    <strong>{label}</strong>
    <h2>{title}</h2>
    <p>{subtitle}</p>
  </section>
}

export function PlayRoom(props:Props){
  const {r}=props
  const scene=r.phase+'-'+r.round
  // A restored tab enters its current scene directly. Presence updates and
  // individual votes must never restart an interlude.
  const [shown,setShown]=useState(scene)
  const duration=r.phase==='finished'?1900:r.stage===2?1800:1500
  const intro=shown!==scene && (r.phase==='voting'||(r.phase==='finished'&&!!r.result))
  const preload=r.phase==='finished'?r.result:r.deck[r.cursor]
  useLayoutEffect(()=>{
    window.scrollTo(0,0)
    const motion=window.matchMedia('(prefers-reduced-motion: reduce)')
    if(!intro||motion.matches){setShown(scene);return}
    const reveal=()=>setShown(scene)
    const timer=setTimeout(reveal,duration)
    motion.addEventListener('change',reveal)
    return ()=>{clearTimeout(timer);motion.removeEventListener('change',reveal)}
  },[scene,intro,duration])
  useEffect(()=>{
    if(intro&&preload)new Image().src=poster(preload)
  },[intro,preload])
  return <main className="room">
    <header className="header wrap"><Brand/></header>
    <div className="stage">
      {intro?<Interlude key={scene} r={r} duration={duration}/>:
        r.phase==='waiting'?<Lobby {...props}/>:
        r.phase==='voting'?<Voting key={r.round+'-'+r.cursor} {...props}/>:<Result {...props}/>}
    </div>
  </main>
}
