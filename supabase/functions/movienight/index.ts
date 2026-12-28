import { endpoint } from '../_shared/http.ts'
import { postgres } from '../_shared/postgres.ts'

const secret = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') || '{}').default
  || Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
const store = postgres(Deno.env.get('SUPABASE_URL') || '', secret)
Deno.serve(endpoint(store, Deno.env.get('TMDB_API_KEY') || '', Deno.env.get('MOVIENIGHT_ORIGIN')))
