import fs from 'node:fs'
import {isDeepStrictEqual as equal} from 'node:util'
import {layout} from './engine.ts'
import {splitTheme} from './web/protocol.js'
import {selectPages} from './select.ts'

const assets=/^\[[\w-]+\]: data:image\/png;base64,\S+\r?$/gm
const free=(s:string)=>s.replace(/^<!-- (?:cards|rows|layout:\w+) -->[ \t]*\r?\n?/gm,'').trim()
function parts(md:string){
 const {theme,body}=splitTheme(md)
 const images=body.match(assets)||[]
 const pages=body.replace(assets,'').trim().split(/^---[ \t]*\r?$/m).map(s=>s.trim())
 return {theme,images,pages:md?pages:[]}
}
function describe(p:any,i:number){
 return {page:i+1,title:p.title,layout:p.arrangement,mode:p.mode,warnings:p.warnings,
  review:p.regions.filter(r=>r.advice).map(r=>({name:r.name,advice:r.advice}))}
}
function keys(o:any,allowed:string[]){
 if(!o||typeof o!=='object'||Array.isArray(o)||Object.keys(o).some(k=>!allowed.includes(k)))throw Error('允许字段 '+allowed.join(', '))
}
export async function edit(store:any,action:string,input:string|undefined,opts:Map<string,string>){
 const base=Number(opts.get('--base'))
 const allowed=({page:['--page','--revision'],diff:['--base'],resolve:['--base']}[action]||[])
 for(const k of opts.keys())if(k!=='--project'&&!allowed.includes(k))throw Error('不支持参数 '+k)
 if(action==='resolve')return {ok:true,...store.resolve(base,input)}
 const snap=store.snapshot(opts.has('--revision')?Number(opts.get('--revision')):undefined)
 const {revision,markdown}=snap,doc=parts(markdown)
 const info={ok:true,revision,author:snap.author,count:snap.count}
 if(action==='diff'){
  if(!Number.isInteger(base)||base>revision)throw Error('请指定已存在的 --base N')
  const old=parts(store.snapshot(base).markdown)
  const changed=[]
  for(let i=0;i<Math.max(doc.pages.length,old.pages.length);i++){
   const a=old.pages[i],b=doc.pages[i]
   if(a!==b)changed.push({page:i+1,kind:!a?'added':!b?'removed':free(a)===free(b)?'layout':'content',before:a?.match(/^# (.+)$/m)?.[1],after:b?.match(/^# (.+)$/m)?.[1]})
  }
  return {...info,base,comparison:'page-position',changed,themeChanged:old.theme!==doc.theme,assetsChanged:!equal(doc.images,old.images)}
 }
 const original=markdown?layout(markdown):[]
 if(doc.pages.length!==original.length)throw Error('分页不明确，请检查分隔符')
 if(action==='brief')return {...info,planRevision:store.status().planRevision,tasks:store.tasks(revision),pages:original.map(describe)}
 const pageIndex=(n:number)=>{
  if(!Number.isSafeInteger(n)||!original[n-1])throw Error('无效页码 '+n)
  return n-1
 }
 const trials=async(s:string)=>{
  if(/^(?:<!-- (?:paired|inset|columns) -->|\||!\[|```mermaid)/m.test(s))return null
  return selectPages(free(s))
 }
 if(action==='page'){
  const i=pageIndex(Number(opts.get('--page'))),md=doc.pages[i]
  let candidates=[],reason=''
  try{candidates=(await trials(md))?.report[0]?.candidates||[]}catch(e){reason=e.message}
  return {...info,...describe(original[i],i),markdown:md,candidates,reason}
 }
 if(!input)throw Error('请提供补丁 JSON 或 -')
 const req=JSON.parse(fs.readFileSync(input==='-'?0:input,'utf8').replace(/^\uFEFF/,''))
 keys(req,['base','edits'])
 store.check(req.base)
 if(req.base!==revision)throw Error("版本已变化，请重新读取")
 if(!Array.isArray(req.edits)||!req.edits.length)throw Error('缺少 edits')
 const next=doc.pages.slice(),touched=new Set<number>()
 for(const e of req.edits){
  keys(e,['page','find','replace','choice'])
  const i=pageIndex(e.page),s=next[i]
  if('choice' in e){
   keys(e,['page','choice'])
   if(touched.has(i)||!Number.isSafeInteger(e.choice)||e.choice<0||!(await trials(s)))throw Error('选版需要独立提交，并使用本页有效候选编号')
   next[i]=parts((await selectPages(free(s),{'1':e.choice})).markdown).pages[0]
  }else{
   if(typeof e.find!=='string'||!e.find.trim()||typeof e.replace!=='string'||s.indexOf(e.find)<0||s.indexOf(e.find)!==s.lastIndexOf(e.find))throw Error('第 '+e.page+' 页查找内容须唯一匹配')
   next[i]=s.replace(e.find,()=>e.replace).trim()
  }
  if(!next[i]||/^---\s*$|<!--\s*theme:|data:image\//m.test(next[i]))throw Error('局部修改不得改变分页、主题或嵌入图片')
  touched.add(i)
 }
 if(equal(next,doc.pages))throw Error('补丁没有变化')
 const segments=markdown.split(/(^---[ \t]*\r?$)/m)
 for(const i of touched){
  const raw=segments[2*i],old=doc.pages[i]
  const start=raw.indexOf(old)
  if(start<0||start!==raw.lastIndexOf(old))throw Error('页内素材位置不明确，请先整理图片引用')
  segments[2*i]=raw.slice(0,start)+next[i]+raw.slice(start+old.length)
 }
 const result=segments.join('')
 if(Buffer.byteLength(result)>13900000||!equal(parts(result),{...doc,pages:next}))throw Error('文稿大小或结构异常')
 const output=layout(result)
 if(output.length!==original.length||output.some((p,i)=>!touched.has(i)&&!equal(p,original[i])))throw Error('未指定的页面发生变化，已取消')
 const changes=[...touched].map(i=>({before:describe(original[i],i),after:describe(output[i],i),markdown:next[i]}))
 store.check(req.base)
 if(req.base!==revision)throw Error("版本已变化，请重新读取")
 const saved=action==='patch'?store.commit(req.base,result):null
 return {...info,...saved,base:req.base,committed:!!saved,verifiedUnchanged:output.length-touched.size,changes}
}
