import {useEffect,useRef,useState} from 'react'
import {api,supabase} from './api'
import {remember} from '../supabase/functions/_shared/lib/catalog'
import type {Action,Snapshot} from '../supabase/functions/_shared/lib/game'

type Session={code:string;token:string}
type Reply={token?:string;room?:Snapshot|null;error?:string;status?:number}
const sessionKey='movienight.session.supabase'
const request=async(a:Action):Promise<Reply>=>{
  const res=await api('room',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(a),cache:'no-store',signal:AbortSignal.timeout(24000)})
  if(!res.headers.get('content-type')?.includes('json'))throw Error()
  return await res.json()
}

export function useRoom(notice:(text:string)=>void,openInvite:(code:string)=>void){
  const [room,setRoom]=useState<Snapshot|null>(null)
  const [session,setSession]=useState<Session|null>(null)
  const [busy,setBusy]=useState(false)
  const locked=useRef(false)
  const leaving=useRef(false)
  const [offline,setOffline]=useState(false)
  const [error,setError]=useState('')
  const accept=(s:Snapshot)=>{
    remember(s.films||[])
    setRoom(old=>!old || old.code!==s.code || s.version>old.version?s:old)
  }
  const clear=()=>{
    sessionStorage.removeItem(sessionKey)
    setSession(null);setRoom(null);setOffline(false);setError('')
    if(location.search)window.history.replaceState(null,'',location.pathname)
  }
  useEffect(()=>{
    const code=new URLSearchParams(location.search).get('stanza')?.toUpperCase()
    let last:Session|null=null
    try{last=JSON.parse(sessionStorage.getItem(sessionKey)||'null')}catch{}
    if(last && (!code||code===last.code))setSession(last)
    else if(code)openInvite(code)
  },[])
  useEffect(()=>{
    if(!session)return
    let stopped=false, polling=false, pending=false, subscribed=false
    let acknowledged=0, last=0
    let channel:ReturnType<(typeof supabase)['channel']>|undefined
    const action={type:'sync',...session}

    function listen(topic:string){
      if(channel||!topic)return
      channel=supabase.channel('mn:'+topic)
        .on('broadcast',{event:'changed'},({payload})=>{
          if(!stopped && payload?.version>acknowledged)void poll()
        })
        .subscribe(status=>{
          if(stopped)return
          subscribed=status==='SUBSCRIBED'
          if(subscribed)void poll() // Catch up on events missed while connecting.
        })
    }

    async function poll(){
      if(stopped||leaving.current)return
      if(polling){pending=true;return}
      polling=true
      try{
        const data=await request(action)
        if(stopped||leaving.current)return
        if(data.room){
          last=Date.now()
          acknowledged=data.room.version
          accept(data.room)
          setOffline(false)
          listen(data.room.channel)
        }else if(data.status===403||data.status===404){
          stopped=true
          clear()
          notice(data.error||'Stanza chiusa.')
        }else setOffline(true)
      }catch{if(!stopped)setOffline(true)}
      finally{
        polling=false
        if(pending&&!stopped){pending=false;void poll()}
      }
    }
    void poll()
    const pulse=setInterval(()=>{
      if(!polling && (!subscribed||Date.now()-last>=13000))void poll()
    },1850)
    const wake=()=>{
      if(document.visibilityState==='visible')void poll()
    }
    document.addEventListener('visibilitychange',wake)
    window.addEventListener('online',wake)
    return ()=>{
      stopped=true
      clearInterval(pulse)
      if(channel)void supabase.removeChannel(channel)
      document.removeEventListener('visibilitychange',wake)
      window.removeEventListener('online',wake)
    }
  },[session])
  async function send(a:Action){
    if(locked.current)return false
    leaving.current=a.type==='leave'
    setBusy(true);locked.current=true;setError('')
    const entering=a.type==='create'||a.type==='join'
    try{
      const data=await request(entering?a:{...a,...session,round:room?.round})
      if(data.error){
        if(!entering&&(data.status===403||data.status===404)){clear();notice(data.error)}
        else if(entering||a.type==='settings')setError(data.error)
        else notice(data.error)
        return false
      }
      if(a.type==='leave'){clear();return true}
      if(!data.room||!data.token)throw Error()
      if(entering){
        const creds={code:data.room.code,token:data.token}
        sessionStorage.setItem(sessionKey,JSON.stringify(creds))
        localStorage.setItem('cineluna.name',a.name?.trim()||'')
        setSession(creds)
        window.history.replaceState(null,'',location.pathname)
      }
      accept(data.room);setOffline(false)
      return true
    }catch{
      const text='Connessione non riuscita. Riprova tra poco.'
      if(entering||a.type==='settings')setError(text)
      else notice(text)
      return false
    }finally{setBusy(false);locked.current=false;leaving.current=false}
  }
  return {room,send,busy,offline,error,clearError:()=>setError(''),restoring:!!session&&!room,clear}
}
export type Send=(a:Action)=>Promise<boolean>

