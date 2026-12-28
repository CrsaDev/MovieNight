import {handleRoom} from './room'
export default {
  fetch(request:Request,env:Cloudflare.Env){
    if(['/api/room','/api/films'].includes(new URL(request.url).pathname))return handleRoom(request,env)
    return new Response('Pagina non trovata',{status:404})
  }
}
