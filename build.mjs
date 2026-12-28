import {build,context} from 'esbuild'
import {readFileSync,cpSync,rmSync,copyFileSync} from 'node:fs'

const project=JSON.parse(readFileSync('supabase.public.json','utf8'))
const overrideURL=(process.env.SUPABASE_URL||'').trim()
const overrideKey=(process.env.SUPABASE_PUBLISHABLE_KEY||'').trim()
if(Boolean(overrideURL)!==Boolean(overrideKey))throw Error('Imposta entrambe le variabili pubbliche Supabase.')
const url=(overrideURL||project.url).replace(/\/+$/,'')
const key=overrideKey||project.publishableKey
if(!/^https:\/\/[\w.-]+$|^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(url))
    throw Error('SUPABASE_URL deve essere la sola origine del progetto.')
const legacyAnon=()=>{
    try{return JSON.parse(Buffer.from(key.split('.')[1],'base64url')).role==='anon'}catch{return false}
  }
if(!/^sb_publishable_[\w-]+$/.test(key)&&!legacyAnon())
    throw Error('Utilizza solo una chiave pubblicabile o anon. Le chiavi segrete sono vietate.')
console.log('Backend Supabase')
rmSync('dist',{recursive:true,force:true})
cpSync('public','dist',{recursive:true})
copyFileSync('app/globals.css','dist/style.css')
const config={
  entryPoints:['app/main.tsx'],bundle:true,jsx:'automatic',minify:true,outfile:'dist/app.js',
  define:{
    SUPABASE_URL:JSON.stringify(url),SUPABASE_PUBLISHABLE_KEY:JSON.stringify(key),
  },
}
if(process.argv.includes('--dev')){
  const ctx=await context(config)
  await ctx.watch()
  await ctx.serve({servedir:'dist',host:'127.0.0.1',port:5173})
  console.log('http://127.0.0.1:5173')
}else await build(config)
