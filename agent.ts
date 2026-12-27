import {review,compareReview} from './review.ts'
import {edit} from './editor.ts'
import {projectStore} from './project.ts'
// Standalone agent interface. Relative paths belong to the caller's working directory.
import fs from 'node:fs'
import path from 'node:path'
import {layout,render} from './engine.ts'
import {selectPages} from './select.ts'
import {components,componentSample,documentText} from './web/protocol.js'
import {structureReview} from './web/planner.js'

const [action,...args]=process.argv.slice(2)
const input=args[0]?.startsWith('--')?undefined:args.shift()
const flags=args
const reply=(obj:unknown)=>process.stdout.write(JSON.stringify(obj)+'\n')
function options(){
 const args=new Map<string,string>()
 for(let i=0;i<flags.length;i+=2){
  const k=flags[i],v=flags[i+1]
  if(!['--out','--choices','--project','--base','--revision','--percent','--page'].includes(k)||!v||v.startsWith('--')||args.has(k))throw Error('参数错误 '+k)
  args.set(k,v)
 }
 return args
}
async function main(){
 if(action==='components'){
  if(input&&!Object.hasOwn(components,input))throw Error('未知版式 '+input)
  return reply({ok:true,version:'0.7.7',components:Object.entries(components).filter(([k])=>!input||input===k).map(([layout,[name,min,max,usage]])=>({layout,name,min,max:max||null,usage,...(input?{example:{version:'0.7.3',theme:'blue',pages:[componentSample(layout)]}}:{})}))})
 }
 const opts=options(),output=opts.get('--out')
 const store=opts.has('--project')?projectStore(opts.get('--project')!):null
 if(action==="review-diff"){if(!store||input)throw Error("review-diff 需要共享项目");return reply(compareReview(store,opts))}
 if(action==='review'){if(!store||input)throw Error('review 需要共享项目和 --base N');return reply(await review(store,opts))}
 if(['brief','page','diff','preview-patch','patch','resolve'].includes(action)){
  if(!store)throw Error('需要 --project 项目目录')
  return reply(await edit(store,action,input,opts))
 }
 if(['status','checkout','publish','progress'].includes(action)&&!store)throw Error('需要 --project 项目目录')
 if(action==='status')return reply({ok:true,...store!.status()})
 const base=Number(opts.get('--base'))
 if(action==='progress')return reply({ok:true,activity:store!.progress(base,input||'',Number(opts.get('--percent')))})
 if(action==='checkout'){
  const snap=store!.snapshot(opts.has('--revision')?Number(opts.get('--revision')):undefined)
  if(!snap.revision)throw Error('项目尚无文稿')
  if(!output)return reply({ok:true,...snap})
  const file=path.resolve(output)
  fs.writeFileSync(file,snap.markdown,{flag:'wx'})
  return reply({ok:true,revision:snap.revision,file})
 }
 if(!['inspect','render','publish'].includes(action)||(!input&&!store))throw Error('请指定文稿或 --project 项目目录')
 if(action==='publish'&&!input)throw Error('publish 需要输入文件')
 if(action==='publish'||action==='render'&&input&&store)store!.check(base)
 if(action==='publish'&&output)throw Error('publish 不生成文件，请使用 render')
 if(action==='render'&&(!output||!output.toLowerCase().endsWith('.pptx')))throw Error('render 需要 --out 文件名.pptx')
 if(action==='inspect'&&output)throw Error('inspect 只返回诊断，请移除 --out')
 const read=(file:string)=>fs.readFileSync(file==='-'?0:file,'utf8').replace(/^\uFEFF/,'')
 const snap=!input&&store?store.snapshot():null
 if(snap&&!snap.revision)throw Error('项目尚无文稿')
 if(snap&&opts.has('--base'))store!.check(base)
 const raw=snap?snap.markdown:read(input!)
 if(!raw.trim())throw Error('文稿为空')
 const choiceFile=opts.get('--choices')
 const picks=choiceFile?JSON.parse(read(choiceFile)):{}
 if(!picks||typeof picks!=='object'||Array.isArray(picks)||Object.values(picks).some(v=>!Number.isInteger(v)))throw Error('选择文件应以页码为键，候选编号为整数')
 if(snap&&choiceFile)throw Error('项目稿已固定版式，请先 checkout 后修改')
 const {markdown,report}=snap?{markdown:raw,report:[]} : await selectPages(documentText(raw),picks)
 const pages=layout(markdown)
 const summary=pages.map((p,i)=>({page:i+1,...report[i],theme:p.theme,mode:p.mode,arrangement:p.arrangement,structure:structureReview(p),warnings:p.warnings,review:p.regions.filter(r=>r.advice).map(r=>({name:r.name,advice:r.advice}))}))
 const result={ok:true,action,count:pages.length,pages:summary,revision:snap?.revision}
 if(action==='publish'){
  const info=store!.commit(base,markdown)
  return reply({...result,...info})
 }
 if(action==='inspect')return reply(result)
 const file=path.resolve(output!)
 if(fs.existsSync(file))throw Error('文件已存在，请指定新文件名')
 const rev=snap?.revision??store?.commit(base,markdown).revision
 if(store)store.progress(rev!,'正在导出 PPTX',85)
 try{
 const data=await render(pages)
 if(store)store.check(rev!)
 fs.mkdirSync(path.dirname(file),{recursive:true})
 let fd:number
 try{fd=fs.openSync(file,'wx')}catch(e){if(e.code==='EEXIST')throw Error('文件已存在，请指定新文件名');throw e}
 try{fs.writeFileSync(fd,data)}catch(e){fs.closeSync(fd);fs.unlinkSync(file);throw e}
 fs.closeSync(fd)
 const current=store?.status().revision
 if(store&&current===rev){try{store.progress(rev!,'已导出 '+path.basename(file).slice(-80),100)}catch{}}
 return reply({...result,file,revision:rev,current})
 }catch(e){
  if(store&&store.status().revision===rev){try{store.progress(rev!,'导出失败，源稿已保留',0)}catch{}}
  throw e
 }
}
main().catch(e=>{reply({ok:false,action,error:e.message,current:e.current});process.exitCode=1})
