// Compatibility entry point for the earlier experiment. The shared engine now owns layout.
import fs from 'node:fs'
import {layout,render} from '../../engine.ts'
const [input,output]=process.argv.slice(2)
if(!input||!output?.toLowerCase().endsWith('.pptx'))throw Error('node examples/figure-reading/compare.mjs input.json new.pptx')
const pages=layout(fs.readFileSync(input,'utf8'))
fs.writeFileSync(output,await render(pages),{flag:'wx'})
console.log('Figure pages:',pages.flatMap((p,i)=>p.arrangement==='figure'?[i+1]:[]))

