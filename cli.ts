import fs from 'node:fs'
import path from 'node:path'
import {structureReview} from './web/planner.js'
import {selectPages} from './select.ts'
import {documentText,splitTheme} from './web/protocol.js'
import {layout,render} from './engine.ts'
let [input,flag,output]=process.argv.slice(2)
if(!input)throw Error('请指定 Markdown 或页面 JSON 文件')
const out=flag==='--out'&&output?output:'output/slides'
fs.mkdirSync(path.dirname(out),{recursive:true})
try{
 let source=documentText(fs.readFileSync(input,'utf8'))
 if(!splitTheme(source).theme)source='<!-- theme:blue -->\n'+source
 if(process.argv.includes('--auto')){
  const arg=process.argv.indexOf('--choices')
  const picks=arg>=0?JSON.parse(fs.readFileSync(process.argv[arg+1],'utf8')):{}
  const selection=await selectPages(source,picks)
  source=selection.markdown
  fs.writeFileSync(out+'.choices.json',JSON.stringify(selection.report,null,2))
  fs.writeFileSync(out+'.selected.md',source)
 }
 const pages=layout(source)
 const data=await render(pages)
 fs.writeFileSync(out+'.pptx.tmp',data)
 fs.renameSync(out+'.pptx.tmp',out+'.pptx')
 fs.writeFileSync(out+'.json',JSON.stringify(pages,null,2))
 fs.writeFileSync(out+'.diagnostics.json',JSON.stringify({ok:true,count:pages.length,pages:pages.map(p=>{const {title,arrangement,reason,warnings,regions,grid,theme}=p;return {title,arrangement,reason,warnings,regions,grid,theme,structure:structureReview(p)}})}))
}catch(e){fs.writeFileSync(out+'.diagnostics.json',JSON.stringify({ok:false,error:e.message}));console.error(e.message);process.exitCode=1}
