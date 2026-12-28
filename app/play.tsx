import {useEffect,useRef,useState, type CSSProperties} from 'react'
import {Bookmark, Check, Copy, Crown, Heart, Info, LogOut, Play, RotateCcw, Share2, SlidersHorizontal, Sparkles, Shuffle, X, Zap} from 'lucide-react'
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
        <small>{!p.online?'Offline':r.phase==='voting'?p.cursor+' di '+p.total+' film':r.phase==='runoff'?p.picked?'Ha votato':'Sta scegliendo':!i?'Organizzatore':'In stanza'}</small>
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
      <div><h3>{s.mode==='classic'?<Heart/>:<Zap/>}{s.mode==='classic'?'Classica':'Veloce'} · {s.mode==='classic'&&s.list&&s.list.ids.length<s.limit*r.people.length?s.list.ids.length+' film da dividere':amount(s)+' film'+(s.mode==='classic'?' a testa':'')}</h3>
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
  const [dx,setDx]=useState(0)
  const [flying,setFlying]=useState(false)
  const start=useRef<number|null>(null)
  const pending=useRef(false)
  const id=r.deck[r.cursor]
  const m=movieById(id)
  const vote=async(yes:boolean)=>{
    if(!id||busy||pending.current||blocked)return
    pending.current=true
    setFlying(true)
    setDx((yes?-1:1)*window.innerWidth)
    const result=send({type:'vote',id,yes})
    await Promise.all([result,new Promise(resolve=>setTimeout(resolve,220))])
    setDx(0);setFlying(false);pending.current=false
  }
  useEffect(()=>{
    function key(e:KeyboardEvent){
      if(e.repeat||blocked||!id)return
      if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();void vote(e.key==='ArrowLeft')}
    }
    window.addEventListener('keydown',key)
    return ()=>window.removeEventListener('keydown',key)
  })
  if(!id)return <section className="panel stack center waiting">
    <Glints/><h2>{r.pass==='confirm'&&!r.deck.length?'Nessuna nuova proposta':'Hai votato tutti i film!'}</h2><p>{r.people.some(p=>!p.online)?'Aspettiamo chi si sta riconnettendo. Dopo 75 secondi la partita prosegue senza chi è offline.':'Aspettiamo che gli altri finiscano.'}</p>
    <Players r={r} send={send} busy={busy}/>
  </section>
  return <section className="voting">
    <div className="row spread progress"><span>{r.pass==='personal'?'Giro 1 · I tuoi film':r.pass==='confirm'?'Proposte degli amici':r.settings.mode==='classic'?'Giro 2':'Veloce'}</span><span>Film {r.cursor+1} di {r.deck.length}</span></div>
    <div className="bar"><span style={{width:100*(r.cursor+1)/r.deck.length+'%'}}/></div>
    <div className="deck">
      {r.deck[r.cursor+1]&&<img alt="" className="nextCard" src={poster(r.deck[r.cursor+1])}/>}
      <button className={'card'+(flying?' fly':'')} key={id}
        aria-label={'Trama di '+m.title}
        style={{transform:'translateX('+dx+'px) rotate('+Math.max(-18,Math.min(18,dx*.05))+'deg)',transition:start.current!==null?'none':undefined}}
        onPointerDown={e=>{if(!e.isPrimary||flying||busy)return;start.current=e.clientX;e.currentTarget.setPointerCapture(e.pointerId)}}
        onPointerMove={e=>{if(start.current!==null&&e.isPrimary)setDx(e.clientX-start.current)}}
        onPointerUp={e=>{
          if(start.current===null||!e.isPrimary)return
          const d=e.clientX-start.current
          start.current=null
          if(Math.abs(d)>65)void vote(d<0)
          else {setDx(0);if(Math.abs(d)<6)detail(m)}
        }}
        onPointerCancel={()=>{start.current=null;setDx(0)}}
        onClick={e=>{if(e.detail===0)detail(m)}}>
        <img src={poster(id)} draggable="false" alt=""/>
        <span className="cardInfo"><strong>{m.title}</strong><span>{[m.year,duration(m),m.genres.slice(0,2).join(' / ')].filter(Boolean).join(' · ')}</span><span className="info"><Info/>Leggi la trama</span></span>
        {Math.abs(dx)>24&&<span className={'stamp '+(dx<0?'y':'n')}>{dx<0?'Tieni':'Togli'}</span>}
      </button>
    </div>
    <div className="voteButtons">
      <button className="yes" disabled={busy||flying} onClick={()=>vote(true)}><Heart fill="currentColor"/>Tieni</button>
      <button className="no" disabled={busy||flying} onClick={()=>vote(false)}><X/>Togli</button>
    </div>
    {(r.source==='local'||r.source==='mixed')&&<small className="hint center">{r.source==='local'?'Catalogo locale · TMDB non disponibile':'TMDB e catalogo locale'}</small>}
  </section>
}
function Runoff({r,busy,send,detail}:Props){
  const host=r.me===r.people[0].id
  const canVote=r.tie?host:!r.pick
  const count=r.people.filter(p=>p.picked).length
  return <section className="panel stack">
    <h2>{r.tie?'Parità':'Spareggio'} <Glints/></h2>
    <p>{r.tie?(host?'Scegli tra i film a pari merito.':r.people[0].name+' sceglie tra i film a pari merito.'):
      r.pick?'Voto registrato. Aspettiamo gli altri.':'Vota un film o scegli Casuale. Il sorteggio tra tutti i finalisti parte solo se lo vota più della metà del gruppo.'}</p>
    {!r.tie&&<small>{count} {count===1?'voto':'voti'} su {r.people.length}</small>}
    {!r.tie&&(!r.pick||r.pick==='random')&&<button className="btn secondary full" disabled={busy||!!r.pick} onClick={()=>send({type:'pick',id:'random'})}><Shuffle/>Casuale {r.pick==='random'&&<Check/>}</button>}
    {r.finalists.map(id=>{
      const m=movieById(id)
      return <div className="row" key={id}>
        <button className="filmRow" onClick={()=>detail(m)}><img src={poster(id)} alt=""/><span>{m.title}<small>{m.year} · Trama</small></span></button>
        {canVote?<button className="btn secondary short" disabled={busy} onClick={()=>send({type:r.tie?'resolve':'pick',id})}>{r.tie?'Scegli':'Vota'}</button>:
          r.pick===id&&<Check className="accent"/>}
      </div>
    })}
    {host&&r.people.some(p=>!p.online)&&<Players r={r} send={send} busy={busy}/>}
  </section>
}
const reasons={
  quick:'Il primo sì di tutti!',agreed:'Ha messo tutti d’accordo!',runoff:'Ha vinto lo spareggio.',
  random:'La maggioranza ha scelto il sorteggio tra i finalisti.',tied:'A parità di voti ha scelto chi ha creato la stanza.',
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
export function PlayRoom(props:Props){
  const {r}=props
  return <main className="room">
    <header className="header wrap"><Brand/></header>
    <div className="stage">
      {r.phase==='waiting'?<Lobby {...props}/>:r.phase==='voting'?<Voting key={r.round+'-'+r.cursor} {...props}/>:r.phase==='runoff'?<Runoff {...props}/>:<Result {...props}/>}
    </div>
  </main>
}
