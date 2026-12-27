import {auditDeck,trialRevision} from './web/audit.js'
import fs from 'node:fs'
import path from 'node:path'
import {pathToFileURL} from 'node:url'
import {execFileSync} from 'node:child_process'
import {layout,render} from './engine.ts'

// Estimate occupied 10pt cells from the layout. Background rectangles never count.
export function area(p:any){
 const rows=54,cols=96,bits=new Uint8Array(rows*cols)
 function mark(x:number,y:number,w:number,h:number){
  for(let j=Math.max(0,Math.floor(y/10));j<Math.min(rows,Math.ceil((y+h)/10));j++)
   for(let i=Math.max(0,Math.floor(x/10));i<Math.min(cols,Math.ceil((x+w)/10));i++)bits[j*cols+i]=1
 }
 for(const a of p.items){
  if(a.kind==='text'){
   const lines=a.text.split('\n')
   lines.forEach((s:string,k:number)=>{
    const w=Array.from(s).reduce((n,c)=>n+(c.charCodeAt(0)>127?1:/[A-Z]/.test(c)?.81:.61)*a.size,0)
    if(w)mark(a.x,a.y+k*a.h/lines.length,Math.min(a.w,w),a.h/lines.length)
   })
  }else if(['image','table','flowNode','flowTag','arrow'].includes(a.kind))mark(a.x,a.y,a.w,a.h)
 }
 const blank=(left:number,top:number)=>{
  let n=0
  for(let y=top;y<top+27;y++)for(let x=left;x<left+48;x++)n+=1-bits[y*cols+x]
  return Math.round(n*100/1296)
 }
 return {topLeft:blank(0,0),topRight:blank(48,0),bottomLeft:blank(0,27),bottomRight:blank(48,27)}
}
function raster(dir:string,ids:number[]){
 const file=path.join(dir,'review.pptx')
 const run=(cmd:string,args:string[],env={})=>execFileSync(cmd,args,{cwd:dir,timeout:90000,windowsHide:true,stdio:'pipe',env:{...process.env,...env}})
 if(process.platform==='win32'){
  try{
   run('powershell.exe',['-NoProfile','-NonInteractive','-Command',`
    $ErrorActionPreference='Stop'
    $app=New-Object -ComObject PowerPoint.Application
    $deck=$app.Presentations.Open($env:DENSE_DECK,-1,0,0)
    try {foreach($i in ($env:DENSE_IDS -split ',')){$deck.Slides.Item([int]$i).Export((Join-Path $env:DENSE_DIR ("page-"+$i+".png")),"PNG",1600,900)}} finally {$deck.Close()}
   `],{DENSE_DECK:file,DENSE_DIR:dir,DENSE_IDS:ids.join(',')})
   return 'PowerPoint'
  }catch{}
 }
 const profile=path.join(dir,'lo-profile')
 try{
  run('soffice',['-env:UserInstallation='+pathToFileURL(profile).href,'--headless','--convert-to','pdf','--outdir',dir,file])
  for(const i of ids)run('pdftoppm',['-f',String(i),'-l',String(i),'-scale-to','1600','-singlefile','-png','review.pdf','page-'+i])
 }finally{fs.rmSync(profile,{recursive:true,force:true})}
 return 'LibreOffice + Poppler'
}
export async function review(store:any,opts:Map<string,string>){
 for(const k of opts.keys())if(!['--base','--page','--project','--out','--plan'].includes(k))throw Error('不支持参数 '+k)
 const revision=Number(opts.get('--base'))
 store.check(revision)
 if(!revision)throw Error('项目尚无文稿')
 const markdown=store.snapshot(revision).markdown,pages=layout(markdown)
 const plan=reviewPlan(store,opts)
 const audit=auditDeck(markdown,pages,plan)
 const ids=opts.has('--page')?[Number(opts.get('--page'))]:pages.map((_,i)=>i+1)
 if(ids.some(i=>!Number.isInteger(i)||!pages[i-1]))throw Error('页码无效')
 const dir=opts.has('--out')?path.resolve(opts.get('--out')!):null
 let renderer='',warning=''
 if(dir){
  fs.mkdirSync(dir)
  fs.writeFileSync(path.join(dir,'review.pptx'),await render(pages),{flag:'wx'})
  try{
   renderer=raster(dir,ids)
   for(const i of ids){
    const buf=fs.readFileSync(path.join(dir,'page-'+i+'.png'))
    if(buf.toString('ascii',1,4)!=='PNG'||buf.readUInt32BE(16)<1000)throw Error('PNG 输出无效')
   }
  }catch(e){
   renderer=''
   warning='截图生成失败，保留结构检查。请检查 PowerPoint 或 soffice 与 pdftoppm。'+(e.code||'')
  }
 }
 const report={ok:true,revision,planRevision:audit.planRevision,issues:audit.issues.filter(x=>ids.includes(x.page)||x.related&&ids.includes(x.related)),renderer,warning,dir,visualReviewed:false,
  method:'空白率为 10pt 网格的排版估计，配色底板不计，图片及表格按外框计。视觉内容由宿主另行核验。',
  pages:ids.map(page=>{
   const p=pages[page-1],blankPct=area(p),a=Object.values(blankPct)
   const suggestions=[...p.warnings]
   if(Math.max(...a)-Math.min(...a)>25)suggestions.push('区域留白差异超过 25 个百分点，检查图文比例和阅读顺序')
   return {page,title:p.title,layout:p.arrangement,blankPct,grid:p.grid,suggestions,
    image:renderer?path.join(dir!,'page-'+page+'.png'):null,
    regions:p.regions.map(({name,blank,points,plots,advice})=>({name,blank,points,plots,advice}))}
  })}
 reviewPlan(store,opts)
 if(dir)fs.writeFileSync(path.join(dir,'review.json'),JSON.stringify(report,null,2),{flag:'wx'})
 store.check(revision)
 return report
}

// Compare saved layouts without touching the project or passing images to a model.
export function compareReview(store:any,opts:Map<string,string>){
 for(const k of opts.keys())if(!['--project','--revision','--base','--page'].includes(k))throw Error('不支持参数 '+k)
 const base=Number(opts.get('--base')),revision=Number(opts.get('--revision'))
 if(!Number.isSafeInteger(base)||base<1||!Number.isSafeInteger(revision)||revision<=base)throw Error('需要两个递增的已保存版本 --base N --revision M')
 const left=store.snapshot(base).markdown,right=store.snapshot(revision).markdown
 const a=layout(left),b=layout(right)
 const previous=auditDeck(left,a),current=auditDeck(right,b)
 const titles=a.map(p=>p.title)
 if(a.length!==b.length||new Set(titles).size!==titles.length||a.some((p,i)=>p.title!==b[i].title))
  throw Error('标题、页序或页数无法一一对应，请用 diff 和 page 核实')
 const ids=opts.has('--page')?[Number(opts.get('--page'))]:a.map((_,i)=>i+1)
 if(ids.some(i=>!Number.isSafeInteger(i)||!a[i-1]))throw Error('页码无效')
 function measure(p:any,report:any,page:number){
  const blank=Object.values(area(p))
  const issues=new Set<string>(p.warnings)
  for(const r of p.regions)if(r.advice)issues.add(r.name+' · '+r.advice)
  for(const issue of report.issues)if(issue.page===page&&!['layout','region'].includes(issue.code))issues.add(issue.message)
  const spread=Math.max(...blank)-Math.min(...blank)
  if(spread>25)issues.add('区域留白差异超过 25 个百分点')
  return {layout:p.arrangement,blankSpreadPctPoints:spread,grid:p.grid,issues:[...issues]}
 }
 return {ok:true,base,revision,visualReviewed:false,pages:ids.map(page=>{
  const before=measure(a[page-1],previous,page),after=measure(b[page-1],current,page)
  const added=after.issues.filter(v=>!before.issues.includes(v))
  const cleared=before.issues.filter(v=>!after.issues.includes(v))
  return {page,title:titles[page-1],before,after,added,cleared}
 })}
}

function reviewPlan(store:any,opts:Map<string,string>){
 if(!opts.has('--plan'))return null
 const plan=store.plan()
 if(!plan.planRevision||plan.planRevision!==Number(opts.get('--plan')))throw Error('篇幅方案已变化，请先读取 P'+plan.planRevision)
 return plan
}

export async function revise(store:any,opts:Map<string,string>,apply=false){
 for(const k of opts.keys())if(!['--project','--base','--plan'].includes(k))throw Error('不支持参数 '+k)
 const base=Number(opts.get('--base'))
 store.check(base)
 if(!base)throw Error('项目尚无文稿')
 const plan=reviewPlan(store,opts)
 const original=store.snapshot(base).markdown
 const {markdown,...trial}=await trialRevision(original,layout(original),plan,layout)
 store.check(base)
 reviewPlan(store,opts)
 const blocked=!!plan&&(plan.gaps?.length>0||trial.after.some(x=>x.code==='page-count'))
 if(apply&&blocked)throw Error('方案页数或前置依据有冲突，请先核对')
 const saved=apply&&trial.changes.length?store.commit(base,markdown,'Agent 审稿'):null
 return {ok:true,base,revision:saved?.revision??base,applied:!!saved,blocked,planRevision:plan?.planRevision??0,...trial}
}
