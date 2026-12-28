import {build,context} from 'esbuild'
import {cpSync,rmSync,copyFileSync} from 'node:fs'

const url=(process.env.SUPABASE_URL||'').trim().replace(/\/+$/,'')
const key=(process.env.SUPABASE_PUBLISHABLE_KEY||'').trim()
const preview=(process.env.PREVIEW_API||'').trim()
if(Boolean(url)!==Boolean(key))throw Error('Imposta sia SUPABASE_URL sia SUPABASE_PUBLISHABLE_KEY.')
if(url){
  if(!/^https:\/\/[\w.-]+$|^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(url))
    throw Error('SUPABASE_URL deve essere la sola origine del progetto.')
  const legacyAnon=()=>{
    try{return JSON.parse(Buffer.from(key.split('.')[1],'base64url')).role==='anon'}catch{return false}
  }
  if(!/^sb_publishable_[\w-]+$/.test(key)&&!legacyAnon())
    throw Error('Utilizza solo una chiave pubblicabile o anon. Le chiavi segrete sono vietate.')
  console.log('Backend Supabase')
}else if(preview){
  console.warn('Configurazione Supabase assente. Anteprima con API del sito esistente.')
}else{
  throw Error('Configura le due variabili pubbliche Supabase come descritto nel README.')
}
rmSync('dist',{recursive:true,force:true})
cpSync('public','dist',{recursive:true})
copyFileSync('app/globals.css','dist/style.css')
const config={
  entryPoints:['app/main.tsx'],bundle:true,jsx:'automatic',minify:true,outfile:'dist/app.js',
  define:{
    SUPABASE_URL:JSON.stringify(url),SUPABASE_PUBLISHABLE_KEY:JSON.stringify(key),
    PREVIEW_API:JSON.stringify(url?'':preview),
  },
}
if(process.argv.includes('--dev')){
  const ctx=await context(config)
  await ctx.watch()
  await ctx.serve({servedir:'dist',host:'127.0.0.1',port:5173})
  console.log('http://127.0.0.1:5173')
}else await build(config)
