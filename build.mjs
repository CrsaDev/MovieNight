import {build} from 'esbuild'
import {cpSync,rmSync,copyFileSync} from 'node:fs'
rmSync('dist',{recursive:true,force:true})
cpSync('public','dist',{recursive:true})
copyFileSync('app/globals.css','dist/style.css')
await build({entryPoints:['app/main.tsx'],bundle:true,jsx:'automatic',minify:true,outfile:'dist/app.js'})
