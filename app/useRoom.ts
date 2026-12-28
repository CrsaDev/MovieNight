import {useEffect,useRef,useState} from 'react'
import {api} from './api'
import {remember} from '../lib/catalog'
import type {Action,Snapshot} from '../lib/game'

type Session={code:string;token:string}
type Reply={updates?:string;token?:string;room?:Snapshot|null;error?:string;status?:number}
const sessionKey='cineluna.session'
const request=async(a:Action):Promise<Reply>=>{
  const res=await fetch(api('room'),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(a),cache:'no-store',signal:AbortSignal.timeout(24000)})
  if(!res.headers.get('content-type')?.includes('json'))throw Error()
  return await res.json()
}

export function useRoom(notice:(text:string)=>void,openInvite:(code:string)=>void){
  const [room,setRoom]=useState<Snapshot|null>(null)
  const [session,setSession]=useState<Session|null>(null)
  const [busy,setBusy]=useState(false)
  const locked=useRef(false)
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
    let stopped=false, socket:WebSocket|undefined, last=0, polling=false, failed=false
    const action={type:'sync',...session}
    const firebase=!!document.querySelector('meta[name="firebase-backend"]')
    let events:EventSource|undefined
    let acknowledged=0
    function subscribe(url:string){
      if(events||!firebase||!window.EventSource)return
      events=new EventSource(url)
      events.onopen=()=>{failed=false}
      events.onerror=()=>{failed=true}
      events.addEventListener('put',ev=>{
        const revision=JSON.parse(ev.data).data
        if(revision===null||revision>acknowledged)void poll()
      })
    }
    const receive=(data:Reply)=>{
      if(stopped)return
      if(data.room){
        last=Date.now();acknowledged=data.room.version;accept(data.room);setOffline(false)
        if(data.updates)subscribe(data.updates)
      }
      else if(data.status===403 || data.status===404){stopped=true;clear();notice(data.error||'Stanza chiusa.')}
      else setOffline(true)
    }
    const poll=async()=>{
      if(polling||stopped)return
      polling=true
      try{receive(await request(action))}
      catch{if(!stopped)setOffline(true)}
      finally{polling=false}
    }
    function connect(){
      try{
        if(firebase)return
        const ws=new WebSocket(api('room').replace(/^http/,'ws'))
        socket=ws
        ws.onopen=()=>{if(!stopped)ws.send(JSON.stringify(action))}
        ws.onmessage=e=>{if(!stopped && ws===socket)receive(JSON.parse(e.data))}
        ws.onclose=()=>{if(ws===socket&&!stopped){failed=true;void poll()}}
        ws.onerror=()=>ws.close()
      }catch{failed=true}
    }
    connect()
    void poll()
    const pulse=setInterval(()=>{
      if(stopped)return
      if(failed||Date.now()-last>8000)void poll()
    },1850)
    const beat=setInterval(()=>{
      if(!stopped && socket?.readyState===WebSocket.OPEN)socket.send('ping')
    },12000)
    const wake=()=>{
      if(document.visibilityState==='visible'&&!stopped){
        if(failed){failed=false;connect()}
        void poll()
      }
    }
    document.addEventListener('visibilitychange',wake)
    window.addEventListener('online',wake)
    return ()=>{stopped=true;clearInterval(pulse);clearInterval(beat);socket?.close();events?.close();document.removeEventListener('visibilitychange',wake);window.removeEventListener('online',wake)}
  },[session])
  async function send(a:Action){
    if(locked.current)return false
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
    }finally{setBusy(false);locked.current=false}
  }
  return {room,send,busy,offline,error,clearError:()=>setError(''),restoring:!!session&&!room,clear}
}
export type Send=(a:Action)=>Promise<boolean>

