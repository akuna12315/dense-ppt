// Immutable snapshots. Publish by exclusive hard link after writing the full file.
import fs from 'node:fs'
import path from 'node:path'
import {randomUUID} from 'node:crypto'
import {planBudget} from './web/budget.js'
import {layout} from './engine.ts'
import {splitTheme,documentText} from './web/protocol.js'
export function projectStore(location:string){
 const dir=path.resolve(location),root=path.join(dir,'.dense-ppt')
 let cached={revision:0,author:'',count:0,updated:''}
 const rev=(n:number)=>path.join(root,'r'+n+'.json')
 const read=(f:string)=>JSON.parse(fs.readFileSync(f,'utf8'))
 const ensure=()=>fs.mkdirSync(root,{recursive:true})
 const latest=()=>{
  if(!fs.existsSync(root))return 0
  return fs.readdirSync(root).reduce((n,file)=>Math.max(n,Number(/^r(\d+)\.json$/.exec(file)?.[1]||0)),0)
 }
 function check(n:number){
  if(!Number.isSafeInteger(n)||n<0)throw Error('需要有效的基础版本 --base N')
  const current=latest()
  if(n!==current)throw Object.assign(Error('版本冲突，当前为 R'+current+'，请读取最新稿后再合并'),{current})
 }
 function snapshot(n=latest()){
  if(!Number.isSafeInteger(n)||n<0||n&&!fs.existsSync(rev(n)))throw Error('版本不存在')
  return n?read(rev(n)):{revision:0,author:'',count:0,markdown:'',updated:''}
 }
 const progressFile=path.join(root,'activity.json')
 function progress(base:number,stage:string,percent:number,author='Agent'){
  check(base)
  if(!stage?.trim()||stage.length>120||!Number.isInteger(percent)||percent<0||percent>100)throw Error('进度需要简短说明和 0–100 的百分比')
  ensure()
  const value={revision:base,author,stage,percent,time:new Date().toISOString()}
  const tmp=path.join(root,randomUUID()+'.tmp')
  try{fs.writeFileSync(tmp,JSON.stringify(value),{flag:'wx'});fs.renameSync(tmp,progressFile)}
  finally{fs.rmSync(tmp,{force:true})}
  return value
 }
 const planNumber=()=>!fs.existsSync(root)?0:fs.readdirSync(root).reduce((n,f)=>Math.max(n,Number(/^plan(\d+)\.json$/.exec(f)?.[1]||0)),0)
 function plan(n=planNumber()){
  if(!Number.isSafeInteger(n)||n<0||n>planNumber())throw Error('篇幅方案版本不存在')
  return n?read(path.join(root,'plan'+n+'.json')):{planRevision:0}
 }
 function savePlan(base:number,input:any,author='Agent'){
  const checkPlan=()=>{
   const current=planNumber()
   if(!Number.isSafeInteger(base)||base!==current)throw Object.assign(Error('方案冲突，请先读取 P'+current+' 并合并修改'),{current})
  }
  checkPlan()
  const result={planRevision:base+1,author,...planBudget(input)}
  const data=JSON.stringify(result)
  if(Buffer.byteLength(data)>5000000)throw Error('篇幅方案过大，请先提炼观点')
  ensure()
  const tmp=path.join(root,randomUUID()+'.tmp')
  try{
   fs.writeFileSync(tmp,data,{flag:'wx'})
   fs.linkSync(tmp,path.join(root,'plan'+(base+1)+'.json'))
  }catch(e){if(e.code==='EEXIST')checkPlan();throw e}
  finally{fs.rmSync(tmp,{force:true})}
  return result
 }
 function status(){
  const revision=latest()
  let activity=null
  if(fs.existsSync(progressFile)){
   const a=read(progressFile)
   if(a.revision===revision)activity=a
  }
  if(cached.revision!==revision){
   const {author,count,updated}=snapshot(revision)
   cached={revision,author,count,updated}
  }
  return {project:path.basename(dir),...cached,planRevision:planNumber(),activity,waiting:openTasks().length}
 }
 function commit(base:number,input:string,author='Agent'){
  check(base)
  const doc=splitTheme(documentText(input))
  const markdown='<!-- theme:'+(doc.theme||'blue')+' -->\n'+doc.body.trim()+'\n'
  if(Buffer.byteLength(markdown)>13900000)throw Error('项目稿超过同步大小限制，请压缩原图或拆分项目')
  const count=layout(markdown).length
  ensure()
  const revision=base+1,updated=new Date().toISOString()
  const info={revision,author,count,updated}
  const temp=path.join(root,randomUUID()+'.tmp')
  try{
   fs.writeFileSync(temp,JSON.stringify({...info,markdown}),{flag:'wx'})
   fs.linkSync(temp,rev(revision))
  }catch(e){
   if(e.code==='EEXIST')check(base)
   throw e
  }finally{fs.rmSync(temp,{force:true})}
  return info
 }
 function request(base:number,page:number,text:string){
  check(base)
  const snap=snapshot(base)
  if(!Number.isInteger(page)||page<1||page>snap.count||typeof text!=='string'||!text.trim()||text.length>500)throw Error('请指定有效页码和 1–500 字要求')
  const id=randomUUID(),title=layout(snap.markdown)[page-1].title
  const value={id,base,page,title,text:text.trim(),created:new Date().toISOString()}
  const tmp=path.join(root,id+'.tmp')
  fs.writeFileSync(tmp,JSON.stringify(value),{flag:'wx'})
  fs.renameSync(tmp,path.join(root,id+'.task'))
  return value
 }
 function openTasks(){
  return fs.existsSync(root)?fs.readdirSync(root).filter(f=>/^[a-f0-9-]{36}\.task$/.test(f)&&!fs.existsSync(path.join(root,f+'.done'))):[]
 }
 function tasks(n=latest()){
  return openTasks().map(f=>read(path.join(root,f))).map(t=>({...t,stale:t.base!==n})).sort((a,b)=>a.created.localeCompare(b.created))
 }
 function resolve(base:number,id:string){
  check(base)
  const task=tasks(base).find(t=>t.id===id)
  if(!task||base<=task.base)throw Error('任务不存在或尚无新版本')
  fs.writeFileSync(path.join(root,id+'.task.done'),JSON.stringify({revision:base}),{flag:'wx'})
  return {id,revision:base}
 }
 return {dir,check,progress,status,commit,snapshot,request,tasks,resolve,plan,savePlan}
}
