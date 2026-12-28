import type { Row, Store } from './service.ts'
export type Rpc = <T>(name:string,args:object)=>Promise<T>

// Only this server-side adapter ever receives a secret or service-role key.
export function postgres(url: string, key: string): Store & {rpc:Rpc} {
  if (!url || !key) throw Error('Missing Supabase environment')
  const headers: Record<string, string> = { apikey: key, 'Content-Type': 'application/json' }
  if (!key.startsWith('sb_secret_')) headers.Authorization = 'Bearer ' + key

  async function rpc<T>(name: string, args: object): Promise<T> {
    const response = await fetch(url + '/rest/v1/rpc/mn_' + name, {
      method: 'POST', headers, body: JSON.stringify(args), signal: AbortSignal.timeout(6000),
    })
    if (!response.ok) throw Error('Database operation failed: ' + name)
    const raw = await response.text()
    return JSON.parse(raw || 'null') as T
  }
  return {
    rpc,
    prune: time => rpc<void>('prune', { p_now: time }),
    read: code => rpc<Row | null>('read', { p_code: code }),
    write: (code, expected, value, channel) => rpc<boolean>('write', {
      p_code: code, p_expected: expected, p_value: value, p_channel: channel,
    }),
  }
}
