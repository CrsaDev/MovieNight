import { GameError } from './lib/game.ts'
import { execute, parse, failure, type Store } from './service.ts'
import { catalogResponse } from './tmdb.ts'

const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { 'cache-control': 'private, no-store' } })

async function readAction(request: Request) {
  const reader = request.body?.getReader()
  if (!reader) throw new GameError('Richiesta vuota.')
  const decoder = new TextDecoder()
  let raw = ''
  while (true) {
    const { done, value } = await reader.read()
    if (done) return parse(raw + decoder.decode())
    raw += decoder.decode(value, { stream: true })
    if (raw.length > 16384) {
      await reader.cancel()
      throw new GameError('Richiesta troppo grande.', 413)
    }
  }
}

export function endpoint(store: Store, tmdb: string, site = 'https://crsadev.github.io') {
  const origins = new Set([site, 'http://localhost:5173', 'http://127.0.0.1:5173'])
  return async (request: Request): Promise<Response> => {
    const origin = request.headers.get('origin')
    if (origin && !origins.has(origin)) return json({ error: 'Origine non valida.' }, 403)
    const path = new URL(request.url).pathname.split('/').pop()
    let response: Response
    try {
      if (request.method === 'OPTIONS') {
        response = new Response(null, { status: 204 })
      } else if (path === 'films' && request.method === 'GET') {
        response = await catalogResponse(request, tmdb, store.rpc)
      } else if (path === 'room' && request.method === 'POST' &&
        request.headers.get('content-type')?.split(';')[0].trim() === 'application/json') {
        response = json(await execute(store, await readAction(request), tmdb))
      } else {
        response = json({ error: 'Richiesta non valida.' }, 400)
      }
    } catch (e) {
      const problem = failure(e)
      response = json(problem, problem.status)
    }
    if (origin) {
      response.headers.set('Access-Control-Allow-Origin', origin)
      response.headers.set('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
      response.headers.set('Access-Control-Allow-Headers', 'apikey, content-type, authorization, x-client-info')
      response.headers.set('Access-Control-Max-Age', '600')
      response.headers.set('Vary', 'Origin')
    }
    return response
  }
}
