import {remember,type Movie} from '../lib/catalog'
export function api(path:string){
  const origin=location.hostname==='crsadev.github.io'?'https://cineluna-serata.balancedchar8.chatgpt.site':location.origin
  return origin+'/api/'+path
}
export async function fetchMovies(query:string){
  const response=await fetch(api('films?'+query),{signal:AbortSignal.timeout(9000)})
  if(!response.ok)throw Error()
  const items=await response.json() as Movie[]
  remember(items)
  return items
}
