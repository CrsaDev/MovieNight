import {useState} from 'react'
import {Check,ChevronDown,Clapperboard,Heart,LogIn,Plus,Zap} from 'lucide-react'
import {genres, type FilmList} from '../supabase/functions/_shared/lib/catalog'
import {amount,type Settings} from '../supabase/functions/_shared/lib/game'
import type {Send} from './useRoom'

type Props={send:Send;busy:boolean;error:string;name:string;setName:(n:string)=>void;done:()=>void}
function Nickname({name,setName}:Pick<Props,'name'|'setName'>){
  return <label>Il tuo nome<input required maxLength={20} autoComplete="nickname" value={name} onChange={e=>setName(e.target.value)} placeholder="Come ti chiamano gli amici?"/></label>
}
export function Join({send,busy,error,name,setName,done,code,setCode}:Props&{code:string;setCode:(s:string)=>void}){
  return <form className="stack" onSubmit={async e=>{
    e.preventDefault()
    if(await send({type:'join',name,code}))done()
  }}>
    <label>Codice stanza<input className="codeInput" required value={code} autoComplete="off" autoCorrect="off" autoCapitalize="characters" onChange={e=>setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,6))} placeholder="ABC123"/></label>
    <Nickname name={name} setName={setName}/>
    {error&&<p className="error" role="alert">{error}</p>}
    <button className="btn primary full" disabled={busy||code.length!==6||!name.trim()}><LogIn/>Entra nella stanza</button>
  </form>
}

export const defaults: Settings={mode:'classic',genres:[],list:null,limit:10}
export function Setup({send,busy,error,name,setName,done,editing,settings:s,update,lists,openLists}:Props&{editing:boolean;settings:Settings;update:(s:Settings)=>void;lists:FilmList[];openLists:()=>void}){
  const [listMode,setListMode]=useState(!!s.list)
  const change=(patch:Partial<Settings>)=>update({...s,...patch})
  const n=listMode&&!s.list?0:amount(s)
  const available=lists.filter(l=>l.ids.length)
  return <form className="stack setup" onSubmit={async e=>{
    e.preventDefault()
    if(n && await send({type:editing?'settings':'create',settings:s,name}))done()
  }}>
    {!editing&&<Nickname name={name} setName={setName}/>}
    <fieldset><legend>Modalità</legend>
      <div className="options">
        <button type="button" aria-pressed={s.mode==='classic'} onClick={()=>change({mode:'classic'})}><span><Heart/>Classica</span><small>Due round di voto</small></button>
        <button type="button" aria-pressed={s.mode==='fast'} onClick={()=>change({mode:'fast'})}><span><Zap/>Veloce</span><small>Al primo sì di tutti</small></button>
      </div>
    </fieldset>
    <div>
      <div className="row spread fieldTitle"><span>{listMode?'Scegli lista':'Scegli generi'}</span><div className="tabs">
        <button type="button" aria-pressed={!listMode} onClick={()=>{setListMode(false);change({list:null,limit:10})}}>Generi</button>
        <button type="button" aria-pressed={listMode} onClick={()=>{setListMode(true);if(!s.list)change({list:available[0]||null,limit:s.limit})}}>Le mie liste</button>
      </div></div>
      {listMode?<div className="stack compact">
        {!!available.length&&<div className="selectWrap"><select aria-label="Lista di film" value={available.find(l=>l.name===s.list?.name&&l.ids.join()===s.list?.ids.join())?.id||''} onChange={e=>change({list:available.find(l=>l.id===e.target.value)||null,limit:s.limit})}>
          <option value="" disabled>{s.list?.name || 'Scegli una lista'}</option>
          {available.map(l=><option key={l.id} value={l.id}>{l.name} · {l.ids.length} film</option>)}
        </select><ChevronDown/></div>}
        {s.list&&!available.length&&<p>{s.list.name} · {s.list.ids.length} film</p>}
        <button type="button" onClick={openLists} className="textBtn"><Plus/>Crea o importa una lista</button>
      </div>:<div className="chips">
        <button type="button" aria-pressed={!s.trending&&!s.genres.length} onClick={()=>change({trending:false,genres:[]})}>Tutti</button>
        <button type="button" aria-pressed={!!s.trending} onClick={()=>change({trending:true,genres:[]})}>Trending</button>
        {genres.map(g=>{
          const on=s.genres.includes(g)
          return <button type="button" key={g} aria-pressed={on} onClick={()=>change({trending:false,genres:on?s.genres.filter(x=>x!==g):[...s.genres,g]})}>{g}</button>
        })}
      </div>}
    </div>
    {n>0&&<fieldset className="quantity"><legend>{s.mode==='classic'?'Film iniziali a testa':'Film da votare'}</legend>
      <div className="limits">{[5,10,20,25].map(num=>
        <button key={num} type="button" aria-pressed={s.limit===num} onClick={()=>change({limit:num})}>{num}</button>)}</div>
      {n<s.limit?<small>La lista contiene {n} film. Li voterete tutti.</small>:
        s.mode==='classic'&&<small>Prima scegli i tuoi film, poi votate insieme le proposte del gruppo.</small>}
    </fieldset>}
    {error&&<p className="error" role="alert">{error}</p>}
    <button className="btn primary full" disabled={busy||(!editing&&!name.trim())||!n}>{editing?<><Check/>Salva modifiche</>:<><Clapperboard/>Crea stanza</>}</button>
  </form>
}
