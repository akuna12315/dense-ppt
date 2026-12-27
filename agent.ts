import {review,compareReview,revise} from './review.ts'
import {planBudget,budgetDraft} from './web/budget.js'
import {edit} from './editor.ts'
import {projectStore} from './project.ts'
// Standalone agent interface. Relative paths belong to the caller's working directory.
import fs from 'node:fs'
import path from 'node:path'
import {layout,render} from './engine.ts'
import {selectPages} from './select.ts'
import {components,componentSample,documentText} from './web/protocol.js'
import {illustrateDraft,sourcePack,sourceCrop,structureReview} from './web/planner.js'

const [action,...args]=process.argv.slice(2)
const input=args[0]?.startsWith('--')?undefined:args.shift()
const flags=args
const reply=(obj:unknown)=>process.stdout.write(JSON.stringify(obj)+'\n')
function options(){
 const args=new Map<string,string>()
 for(let i=0;i<flags.length;i+=2){
  const k=flags[i],v=flags[i+1]
  if(!['--figures','--assets','--out','--choices','--project','--base','--revision','--percent','--page','--plan'].includes(k)||!v||v.startsWith('--')||args.has(k))throw Error('参数错误 '+k)
  args.set(k,v)
 }
 return args
}
async function main(){
 if(action==='components'){
  if(input&&!Object.hasOwn(components,input))throw Error('未知版式 '+input)
  return reply({ok:true,version:'1.0.0-rc.1',components:Object.entries(components).filter(([k])=>!input||input===k).map(([layout,[name,min,max,usage]])=>({layout,name,min,max:max||null,usage,...(input?{example:{version:'0.7.3',theme:'blue',pages:[componentSample(layout)]}}:{})}))})
 }
 const opts=options(),output=opts.get('--out')
 if(action==='extract'){
  if(!input||!output||[...opts.keys()].some(k=>!['--project','--out','--figures'].includes(k)))throw Error('需要 extract 原文.pdf --out 新目录，可加 --figures 3,5,8')
  const {extractPdf}=await import('./extract.ts')
  return reply(await extractPdf(input,output,opts.get('--figures')))
 }
 if(opts.has('--figures'))throw Error('--figures 仅用于 extract')
 const store=opts.has('--project')?projectStore(opts.get('--project')!):null
 if(opts.has('--assets')&&action!=='plan-draft')throw Error('--assets 仅用于 plan-draft')
 if(action==='plan-draft'){
  if(!store||input||!output||!output.endsWith('.md')||[...opts.keys()].some(k=>!['--project','--out','--plan','--assets'].includes(k)))throw Error('需要 --plan N --out 新文件.md 和共享项目')
  const plan=store.plan()
  if(!plan.planRevision||Number(opts.get('--plan'))!==plan.planRevision)throw Error('请先读取当前方案 P'+plan.planRevision)
  const draft=budgetDraft(plan)
  const file=opts.get('--assets')
  let media=[],refs=''
  if(file){
   if(fs.statSync(file).size>48000000)throw Error('原图包超过 48 MB，请分批选择')
   const {figures}=sourcePack(JSON.parse(fs.readFileSync(file,'utf8').replace(/^\uFEFF/,'')).figures)
   const {PNG}=await import('pngjs')
   const result=await illustrateDraft(plan,draft,figures,data=>{
    const bytes=Buffer.from(data.split(',')[1],'base64')
    if(bytes.length<33||bytes.toString('ascii',12,16)!=='IHDR'||bytes.readUInt32BE(16)*bytes.readUInt32BE(20)>12000000)throw Error('PNG 无效或超过 1200 万像素')
    const png=PNG.sync.read(bytes)
    const crop=sourceCrop(png.data,png.width,png.height)
    if(!crop)return {data,crop}
    const out=new PNG({width:crop.width,height:crop.height})
    PNG.bitblt(png,out,crop.x,crop.y,crop.width,crop.height,0,0)
    return {data:'data:image/png;base64,'+PNG.sync.write(out).toString('base64'),crop}
   },(md,count)=>{
    const deck=layout(md)
    return deck.length===1&&deck[0].items.filter(a=>a.kind==='image').length===count
   })
   media=result.report
   refs=[...result.assets].map(([id,data])=>'['+id+']: '+data+'\n').join('')
  }
  const md=draft.map(p=>p.md).join('\n---\n')+'\n'+refs
  if(layout(md).length!==plan.pages)throw Error('草稿页数与方案不一致')
  fs.writeFileSync(output,md,{flag:'wx'})
  return reply({ok:true,planRevision:plan.planRevision,pages:plan.pages,media,warnings:[...plan.warnings,...media.filter(r=>!r.inserted).map(r=>'第 '+r.page+' 页 · '+r.reason)],file:path.resolve(output)})
 }
 if(['plan','plan-save','plan-show'].includes(action)){
  const allowed={'plan':['--out'],'plan-save':['--base'],'plan-show':['--revision']}[action]
  for(const k of opts.keys())if(k!=='--project'&&!allowed.includes(k))throw Error('不支持参数 '+k)
  if(action!=='plan'&&!store)throw Error('需要 --project 项目目录')
  if(action==='plan-show'){
   if(input)throw Error('plan-show 不接受文稿')
   return reply({ok:true,...store!.plan(opts.has('--revision')?Number(opts.get('--revision')):undefined)})
  }
  if(!input)throw Error('需要篇幅方案 JSON 文件或 -')
  const data=JSON.parse(fs.readFileSync(input==='-'?0:input,'utf8').replace(/^\uFEFF/,''))
  const value=action==='plan'?planBudget(data.spec??data):store!.savePlan(Number(opts.get('--base')),data.spec??data)
  if(output)fs.writeFileSync(output,JSON.stringify(value,null,2),{flag:'wx'})
  return reply({ok:true,...value})
 }
 if(action==='revise-preview'||action==='revise'){
  if(!store||input)throw Error('修订需要共享项目和 --base N')
  return reply(await revise(store,opts,action==='revise'))
 }
 if(opts.has('--plan')&&(!store||!['publish','render','inspect','review'].includes(action)))throw Error('--plan 仅用于共享项目的检查、发布或导出')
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
 const planRevision=opts.has('--plan')?Number(opts.get('--plan')):undefined
 if(planRevision!==undefined){
  const plan=store!.plan()
  if(!planRevision||plan.planRevision!==planRevision)throw Error('篇幅方案已变化，请先读取 P'+plan.planRevision)
  if(plan.gaps?.length)throw Error('缺少前置依据 '+plan.gaps[0].id+'，请先修订方案')
  if(plan.pages!==pages.length)throw Error('P'+planRevision+' 计划 '+plan.pages+' 页，实际 '+pages.length+' 页，请调整后重试')
 }
 const summary=pages.map((p,i)=>({page:i+1,...report[i],theme:p.theme,mode:p.mode,arrangement:p.arrangement,structure:structureReview(p),warnings:p.warnings,review:p.regions.filter(r=>r.advice).map(r=>({name:r.name,advice:r.advice}))}))
 const result={ok:true,action,planRevision,count:pages.length,pages:summary,revision:snap?.revision}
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
