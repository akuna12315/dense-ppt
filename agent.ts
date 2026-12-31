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
  if(!['--figures','--assets','--out','--choices','--project','--base','--revision','--percent','--page','--plan',...(['check-response','import-response','plan-cases'].includes(action)?['--pages']:[]),...(action==='plan-cases'?['--draft']:[])].includes(k)||!v||v.startsWith('--')||args.has(k))throw Error('参数错误 '+k)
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
 if(action==='work-draft'){
  const {workDraft,workGuide}=await import('./examples/gallery/work-draft.mjs')
  if(!input&&!opts.size)return reply({ok:true,cases:workGuide(),mixed:'可穿插 {page:普通页面对象} 或 W02/W04 加 images。见 references/work.md。'})
  if(!input||!output||[...opts.keys()].some(k=>!['--out','--assets','--plan'].includes(k)))throw Error('用法 work-draft 数据.json [--plan 计划.json] [--assets 图包.json] --out 新稿.json。省略所有参数查看字段和例子')
  const read=(file:string)=>JSON.parse(fs.readFileSync(file,'utf8').replace(/^\uFEFF/,''))
  const plan=opts.has('--plan')?read(opts.get('--plan')!):undefined
  const pack=opts.has('--assets')?read(opts.get('--assets')!):undefined
  if(plan!==undefined&&!Array.isArray(plan?.pages))throw Error('--plan 需要 choose-cases 生成的计划')
  if(pack!==undefined&&!Array.isArray(pack?.figures))throw Error('--assets 需要含 figures 的图片包')
  const doc=workDraft(read(input),plan)
  const {validatePlanPages}=await import('./tools/fit.mjs')
  const {normalizeResponse}=await import('./tools/response.mjs')
  const {reviewDeck,reviewPlan}=await import('./examples/gallery/plan.mjs')
  validatePlanPages(doc,plan)
  const raw=JSON.stringify(doc,null,2)
  const bound=normalizeResponse(raw,pack,doc.pages.length).docs[0].value
  const pages=layout(JSON.stringify(bound))
  const issues=pages.flatMap((p,i)=>p.visual.issues.map(message=>'第 '+(i+1)+' 页 · '+message))
  if(issues.length)throw Error(issues.join('；'))
  const review=plan?reviewPlan(plan,pages.length,doc.pages):undefined
  const deck=review?.deck??reviewDeck(doc.pages)
  const imageIds=Object.keys(bound.assets)
  fs.writeFileSync(output,raw+'\n',{flag:'wx'})
  return reply({ok:true,output,count:pages.length,warnings:pages.map(p=>p.warnings),deck,
   planAdvice:review?.pages.map(p=>p.advice),imageIds,
   ...(imageIds.length?{next:'输出保留图号。用 import-response --assets 绑定后再 render。'}:{})})
 }
 if(action==='recommend-cases'||action==='choose-cases'){
  const {recommendCases,chooseCases}=await import('./examples/gallery/plan.mjs')
  const read=(file:string)=>JSON.parse(fs.readFileSync(file,'utf8').replace(/^\uFEFF/,''))
  const choose=action==='choose-cases'
  if(!input||[...opts.keys()].some(k=>!['--out',choose?'--choices':'--assets'].includes(k))||choose&&!opts.has('--choices'))
   throw Error('需要证据文件或候选文件，选型时另提供 --choices')
  const materials=opts.has('--assets')?read(opts.get('--assets')!):[]
  if(!Array.isArray(materials))throw Error('--assets 需要按 PDF 页码排列的材料数组')
  const result=choose?chooseCases(read(input),read(opts.get('--choices')!)):recommendCases(read(input),materials)
  if(!output)return reply(result)
  fs.writeFileSync(output,JSON.stringify(result,null,2)+'\n',{flag:'wx'})
  return reply({ok:true,output,count:result.pages.length,readBeforeChoosing:result.examples?.map(c=>c.id)})
 }
 if(action==='plan-cases'){
  const {selectionGuide,reviewPlan}=await import('./examples/gallery/plan.mjs')
  if(!input&&!opts.size)return reply({ok:true,selectionGuide})
  if(!input||[...opts.keys()].some(k=>!['--pages','--draft'].includes(k)))throw Error('用法 plan-cases 计划.json [--pages N] [--draft 文稿.json]')
  const read=(file:string)=>JSON.parse(fs.readFileSync(file,'utf8').replace(/^\uFEFF/,''))
  const draft=opts.get('--draft')
  if(draft&&!Array.isArray(read(draft)?.pages))throw Error('文稿缺少 pages')
  return reply(reviewPlan(read(input),opts.has('--pages')?Number(opts.get('--pages')):undefined,draft?read(draft).pages:undefined))
 }
 if(action==='cases'){
  if([...opts.keys()].some(k=>k!=='--out'))throw Error('仅支持 cases [关键词或 ID] [--out 新文件.json]')
  const {browse}=await import('./examples/gallery/index.mjs')
  return reply(browse(input,output))
 }
 if(action==='designs'){
  if([...opts.keys()].some(k=>k!=='--out'))throw Error('用法 designs [关键词或编号] [--out 示例.json]')
  const {designs}=await import('./examples/gallery/plan.mjs')
  const rows=designs(input)
  if(!output)return reply({ok:true,designs:rows})
  const pages=rows.filter(r=>r.example?.tree?.drawings).map(r=>r.example)
  if(!pages.length)throw Error('没有可直接导出的绘图示例。省略关键词可导出所有原生绘图。')
  const data=JSON.stringify({version:'0.7.3',theme:'blue',pages},null,2)
  layout(data)
  fs.writeFileSync(output,data,{flag:'wx'})
  return reply({ok:true,output,pages:pages.length})
 }
 if(action==='proof'||action==='pick-proof'){
  const pick=action==='pick-proof'
  if(!input||!output||[...opts.keys()].some(k=>!['--out',pick?'--choices':'--assets'].includes(k))||pick&&!opts.has('--choices'))
   throw Error('proof 稿.json [--assets 图包.json] --out 新目录 或 pick-proof 候选目录 --choices 选择.json --out 新目录')
  const {proof,pickProof}=await import('./tools/proof.mjs')
  const read=(f:string)=>JSON.parse(fs.readFileSync(f,'utf8').replace(/^\uFEFF/,''))
  return reply(pick?await pickProof(input,read(opts.get('--choices')!),output):
    await proof(read(input),opts.has('--assets')?read(opts.get('--assets')!):undefined,output))
 }
 if(action==='fit-response'){
  if(!input||!output||[...opts.keys()].some(k=>!['--out','--assets','--plan'].includes(k)))throw Error('用法 fit-response 稿.json [--assets 图片包.json] [--plan 计划.json] --out 新稿.json')
  const {fitResponse}=await import('./tools/fit.mjs')
  const read=(f:string)=>JSON.parse(fs.readFileSync(f,'utf8').replace(/^\uFEFF/,''))
  const {result,...report}=fitResponse(read(input),opts.has('--assets')?read(opts.get('--assets')!):undefined,opts.has('--plan')?read(opts.get('--plan')!):undefined)
  if(report.ok)fs.writeFileSync(output,JSON.stringify(result,null,2),{flag:'wx'})
  else process.exitCode=1
  return reply(report)
 }
 if(action==='check-response'){
  if(!input||[...opts.keys()].some(k=>!['--assets','--pages','--project'].includes(k)))throw Error('需要 check-response 文稿.json，可选 --assets figures.local.json 和 --pages N')
  const {normalizeResponse}=await import('./tools/response.mjs')
  const read=(file:string)=>JSON.parse(fs.readFileSync(file,'utf8').replace(/^\uFEFF/,''))
  const doc=read(input),pack=opts.has('--assets')?read(opts.get('--assets')!):undefined
  const count=doc?.pages?.length
  if(!Array.isArray(doc?.pages)||!count||count>100||opts.has('--pages')&&count!==Number(opts.get('--pages')))throw Error('需要一份包含 '+(opts.get('--pages')||'1–100')+' 页的 0.7.3 JSON 文稿')
  const pages=[]
  for(const [i,p] of doc.pages.entries()){
   try{
    const {docs}=normalizeResponse(JSON.stringify({...doc,pages:[p]}),pack,1)
    const {markdown}=await selectPages(JSON.stringify(docs[0].value))
    const [result]=layout(markdown)
    const visual=result.visual
    const error=visual?.issues.join('；')
    pages.push({page:i+1,ok:!error,...(error?{error}:{}),arrangement:result.arrangement,warnings:result.warnings,visual})
   }catch(e){
    pages.push({page:i+1,ok:false,error:(e as Error).message.replace(/^(?:JSON )?第 1 页 · /,'')})
   }
  }
  // Ignore references and minor width changes when comparing compositions.
  const signature=(node:any):string=>typeof node==='string'?node.split(':')[0]:
   node.type+(node.connect||'')+'('+node.children.map(signature).join(',')+')'
  const patterns=new Map<string,number[]>()
  for(const p of pages){
   if(!p.visual)continue
   const input=doc.pages[p.page-1]
   const prev=pages[p.page-2],previous=doc.pages[p.page-2]
   if(p.visual.figureBox&&prev?.visual?.figureBox&&previous.figures[0].id===input.figures[0].id){
    const shift=Math.max(...p.visual.figureBox.map((n:number,i:number)=>Math.abs(prev.visual.figureBox[i]-n)))
    const changed=JSON.stringify(input.tree.callouts||input.tree.zoom)!==JSON.stringify(previous.tree.callouts||previous.tree.zoom)
    if(shift>1)p.visual.advice.push('连续标注同一原图时图框变化 '+Math.round(shift)+' pt，请统一两页比例、图题行数与摘要高度')
    else if(changed)continue
   }
   const key=p.arrangement==='compose'&&input.tree?signature(input.tree):p.arrangement+':'+input.sections?.length
   const seen=patterns.get(key)||[]
   seen.push(p.page)
   patterns.set(key,seen)
   if(seen.length>=3&&seen.length>=Math.ceil(count*.25))
    p.visual.advice.push('本批第 '+seen.join('、')+' 页构图重复，核对是否需要同口径比较；否则按证据关系调整主次或改成上下分区')
  }
  const failures=pages.filter((p:any)=>!p.ok).length
  if(failures)process.exitCode=1
  const {reviewDeck}=await import('./examples/gallery/plan.mjs')
  const deck=failures?undefined:reviewDeck(doc.pages)
  return reply({ok:!failures,action,failures,pages,deck})
 }
 if(action==='import-response'){
  if(!input||!output||[...opts.keys()].some(k=>!['--out','--assets','--pages'].includes(k)))throw Error('需要 import-response 响应.txt --out 新目录，可选 --assets figures.local.json 和 --pages N')
  const {normalizeResponse}=await import('./tools/response.mjs')
  const pack=opts.get('--assets')
  const result=normalizeResponse(fs.readFileSync(input,'utf8'),pack?JSON.parse(fs.readFileSync(pack,'utf8').replace(/^\uFEFF/,'')):undefined,opts.has('--pages')?Number(opts.get('--pages')):undefined)
  const dir=path.resolve(output)
  fs.mkdirSync(dir)
  const documents=result.docs.map(({name,value})=>{
   const file=path.join(dir,name+'.json')
   fs.writeFileSync(file,JSON.stringify(value,null,2),{flag:'wx'})
   return {name,file,pages:value.pages.length}
  })
  return reply({ok:true,action,format:result.format,documents})
 }
 if(action==='figure-guide'){
  if(!input||!output||[...opts.keys()].some(k=>!['--out','--figures'].includes(k)))throw Error('需要 figure-guide 图包.json --out 新目录，可加 --figures id1,id2')
  const {guide}=await import('./tools/guide.mjs')
  return reply(await guide(input,output,opts.get('--figures')))
 }
 if(action==='extract'||action==='extract-plates'){
  if(!input||!output||[...opts.keys()].some(k=>!['--project','--out','--figures'].includes(k)))throw Error('需要 extract 原文.pdf --out 新目录，可加 --figures 3,5,8')
  const {extractPdf}=await import('./extract.ts')
  return reply(await extractPdf(input,output,opts.get('--figures'),action==='extract-plates'))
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
