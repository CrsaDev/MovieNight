'use client'

import {useEffect,useRef,useState} from 'react'
import {LogOut} from 'lucide-react'
import {Home,Modal,Lists,Guide,Details} from './ui'
import {Join,Setup,defaults} from './setup'
import {PlayRoom} from './play'
import {useRoom} from './useRoom'
import {byId,remember,isRemote,watchId,type Movie,type FilmList} from '../supabase/functions/_shared/lib/catalog'
import type {Settings} from '../supabase/functions/_shared/lib/game'

type Screen='create'|'edit'|'join'|'help'|'lists'|'leave'|'detail'
const titles={create:'Crea stanza',edit:'Modifica stanza',join:'Entra con codice',help:'Come funziona',lists:'Le mie liste',leave:'Esci dalla stanza?',detail:'Dettagli del film'}
const blankLists:FilmList[]=[{id:watchId,name:'Da vedere',ids:[]}]
const listKey='cineluna.lists'
export default function App(){
  const [name,setName]=useState('')
  const [code,setCode]=useState('')
  const [page,setPage]=useState<Screen|null>(null)
  const [movie,setMovie]=useState<Movie|null>(null)
  const [settings,update]=useState<Settings>(defaults)
  const [lists,setLists]=useState<FilmList[]>(blankLists)
  const [toast,setToast]=useState('')
  const timer=useRef<ReturnType<typeof setTimeout>|null>(null)
  const [previous,setPrevious]=useState<Screen|null>(null)
  const notice=(s:string)=>{setToast(s);if(timer.current)clearTimeout(timer.current);timer.current=setTimeout(()=>setToast(''),3000)}
  const game=useRoom(notice,c=>{setCode(c);setPage('join')})
  const {room:r,send,busy,error}=game
  const lastPhase=useRef(r?.phase)
  useEffect(()=>{
    try{
      setName(localStorage.getItem('cineluna.name')||'')
      remember(JSON.parse(localStorage.getItem('movienight.films')||'[]'))
      const data:FilmList[]=JSON.parse(localStorage.getItem(listKey)||'null')
      if(data?.[0]?.id===watchId)setLists(data.map(l=>({...l,ids:l.ids.filter(id=>byId.has(id))})))
    }catch{}
  },[])
  useEffect(()=>{
    if((lastPhase.current==='voting'||lastPhase.current==='runoff')&&r?.phase==='waiting'){
      done()
      notice('Sei rimasto da solo. Invita un amico per ricominciare.')
    }
    lastPhase.current=r?.phase
    if(!r && (page==='leave'||page==='edit'||page==='detail'))setPage(null)
    if(r && (r.phase==='voting'||r.phase==='runoff') && (page==='leave'||page==='lists'))done()
    if(r && r.phase!=='waiting'&&page==='edit')setPage(null)
    if(r?.phase==='finished'||(page==='detail'&&(r?.phase==='voting'||r?.phase==='runoff'))){setPage(null);setPrevious(null)}
  },[r?.phase,r?.round])
  function show(next:Screen|null){
    game.clearError()
    if(next==='edit'&&r)update(r.settings)
    if(next==='create')update(defaults)
    if(next==='join')setCode('')
    setPrevious(null);setPage(next)
  }
  const done=()=>{setPrevious(null);setPage(null)}
  function close(){
    if(page==='join'&&location.search)window.history.replaceState(null,'',location.pathname)
    game.clearError()
    setPage(previous);setPrevious(null)
  }
  function detail(m:Movie){setPrevious(page);setMovie(m);setPage('detail')}
  function save(changed:FilmList[]){
    setLists(changed)
    try{localStorage.setItem('movienight.films',JSON.stringify([...new Set(changed.flatMap(l=>l.ids))].filter(isRemote).map(id=>byId.get(id))))
      localStorage.setItem(listKey,JSON.stringify(changed))}catch{notice('Memoria locale non disponibile.')}
  }
  const stored=lists[0].ids
  function toggle(id:string){
    if(!stored.includes(id)&&stored.length>=400){notice('La lista contiene già 400 film.');return}
    const changed=[...lists]
    changed[0]={...lists[0],ids:stored.includes(id)?stored.filter(x=>x!==id):[...stored,id]}
    save(changed)
  }
  const form={busy,error,send,name,setName,done}
  return <>
    {game.restoring?<div className="restore"><p>Rientro nella stanza…</p></div>:r?
      <PlayRoom r={r} busy={busy} blocked={!!page} send={send} detail={detail} notice={notice} stored={stored} toggle={toggle} show={show}/>:
      <Home help={()=>show('help')} create={()=>show('create')} join={()=>show('join')} detail={detail} lists={()=>show('lists')}/>
    }
    {game.offline&&<div className="toast offline" role="status">Connessione interrotta. Riprovo…</div>}
    {page&&<Modal key={page} title={titles[page]} close={close} wide={page==='create'||page==='edit'}>
      {(page==='create'||page==='edit')&&<Setup {...form} editing={page==='edit'} settings={settings} update={update} lists={lists} openLists={()=>{setPrevious(page);setPage('lists')}}/>}
      {page==='join'&&<Join {...form} code={code} setCode={setCode}/>}
      {page==='help'&&<Guide start={()=>show('create')}/>}
      {page==='lists'&&<Lists lists={lists} notice={notice} save={save} useList={list=>{
        update({...((previous==='create'||previous==='edit')?settings:defaults),list,limit:settings.limit||10})
        setPage(r?'edit':'create');setPrevious(null)
      }}/>}
      {page==='detail'&&movie&&<Details m={movie} saved={stored.includes(movie.id)} toggle={()=>toggle(movie.id)}/>}
      {page==='leave'&&r&&(r.phase==='waiting'||r.phase==='finished')&&<div className="stack">
        <p>{r.people.length===1?'Se esci, la stanza verrà chiusa.':(r.me===r.people[0].id?'La stanza passerà a '+r.people[1].name+'. ':'')+'Puoi tornare alla home.'}</p>
        <button className="btn primary full" disabled={busy} onClick={async()=>{if(await send({type:'leave'}))done()}}><LogOut/>Esci dalla stanza</button>
        <button className="textBtn" onClick={close}>Resta qui</button>
      </div>}
      {toast&&<div role="status" className="toast">{toast}</div>}
    </Modal>}
    {!page&&toast&&<div role="status" className="toast">{toast}</div>}
  </>
}
