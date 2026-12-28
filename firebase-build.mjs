import {build} from 'esbuild'
import {readFileSync,writeFileSync} from 'node:fs'
import './build.mjs'
const html=readFileSync('dist/index.html','utf8')
writeFileSync('dist/index.html',html.replace('<head>','<head><meta name="firebase-backend" content="true">'))
await build({entryPoints:['functions/main.ts'],bundle:true,platform:'node',target:'node22',
  packages:'external',format:'cjs',outfile:'functions/index.cjs'})
