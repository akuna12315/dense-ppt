import fs from 'node:fs'
import path from 'node:path'
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {layout,render} from '../engine.ts'
import {normalizeResponse} from './response.mjs'
import {compatibleSeries,reviewDeck} from '../examples/gallery/plan.mjs'

const row=(...children)=>({type:'row',children})
const col=(...children)=>({type:'column',children})
const stack=a=>a.length===1?a[0]:col(...a)
const across=a=>a.length===1?a[0]:row(...a)
const split=(t,n)=>({...t,ratio:[n,100-n]})
const read=f=>JSON.parse(fs.readFileSync(f,'utf8').replace(/^\uFEFF/,''))
const hash=data=>createHash('sha256').update(data).digest('hex')
const write=(file,value)=>fs.writeFileSync(file,JSON.stringify(value,null,2),{flag:'wx'})
const pad=n=>String(n).padStart(2,'0')

// A candidate only replaces the layout and tree. Preserve all data, including
// cropped and annotated evidence, and never repurpose a sequence as a list.
function* variants(p){
 const t=p.tree,n=p.sections?.length||0,m=p.figures?.length||0
 const locked=x=>typeof x==='object'&&x&&(x.drawings||x.connect||x.zoom||x.callouts||x.insets||x.crops||x.children?.some(locked))
 if(!n||n>4||m>2||p.sections.some(s=>s.figures?.length||s.formula||s.detail)||
   !['compose','cards','grid','rows','columns','auto'].includes(p.layout)||locked(t)||
   /"(tracks|roadmap|bars|steps:\d)"/.test(JSON.stringify(t)))return
 const list=type=>Array.from({length:n},(_,j)=>type+':'+(j+1))
 const a=list('text'),b=list('card'),pic='figure:1',pic2='figure:2'
 if(p.table){
  const graph=JSON.stringify(t)?.includes('"plot"')
  if(compatibleSeries(p.table)){
   for(const x of [53,59,64]){
    if(!m&&n<=3)yield ['图表联读',split(row('plot',col('table',...a)),x)]
    if(m===1&&n<=3)yield ['图像与读数',split(col(row(pic,col('plot','table')),across(b)),x)]
   }
  }
  if(graph)return
  if(!m){
   for(const x of [55,62,70,77]){
    yield ['表下解读',split(col('table',across(b)),x)]
    yield ['表旁解读',split(row('table',stack(a)),x)]
   }
  }else if(m===1)yield ['图表对照',col(row(pic,'table'),across(b))]
 }else if(m===1){
  for(const x of [44,52,60,66]){
   if(n>=2){
    yield ['主图与跨栏对照',split(col(row(pic,a[0]),across(b.slice(1))),x)]
    yield ['主图与底部结论',split(col(row(pic,stack(a.slice(0,-1))),b.at(-1)),x)]
    yield ['图下注释与侧栏',split(row(col(pic,b[0]),stack(a.slice(1))),x)]
   }
   if(n===3)yield ['中央图证',row(a[0],pic,col(b[1],b[2]))]
   yield ['图文分栏',split(row(pic,stack(a)),x)]
   yield ['图下分组',split(col(pic,across(b)),x)]
  }
 }else if(m===2){
  for(const x of [46,54,62,70]){
   yield ['双图共读',split(col(row(pic,pic2),across(b)),x)]
   yield ['主图与辅图',split(row(pic,col(pic2,across(b))),x)]
   if(n===2)yield ['双列对应',split(row(col(pic,a[0]),col(pic2,a[1])),x)]
  }
 }else if(n>=2){
  if(n===4)yield ['四区对照',col(row(b[0],b[1]),row(b[2],b[3]))]
  yield ['分行解读',col(...list('strip'))]
  yield ['并列解读',row(...a)]
  yield ['重点与分项',col('strip:1',across(b.slice(1)))]
  if(n>2)yield ['主次分栏',row(b[0],stack(a.slice(1)))]
 }
}
function key(t){
 if(typeof t==='string')return t.replace(/^(text|card):/,'note:')
 if(!t)return ''
 return t.type+'('+t.children.map(key).join(',')+')'
}
export function alternatives(doc,i){
 const page=doc.pages[i]
 const assets=Object.fromEntries((page.figures||[]).map(f=>[f.id,doc.assets[f.id]]))
 const groups=new Map(),seen=new Set([key(page.tree)])
 const original=layout(JSON.stringify({...doc,pages:[page]}))[0]
 if(original.visual.issues.length)throw Error('第 '+(i+1)+' 页请先修复 '+original.visual.issues.join('、'))
 const area=p=>p.items.filter(v=>v.kind==='image'||v.kind==='detail').reduce((r,v)=>r+v.w*v.h,0)
 const origArea=area(original)
 for(const [name,tree] of variants(page)){
  const id=key(tree)
  if(seen.has(id))continue
  let slide
  try{[slide]=layout(JSON.stringify({...doc,assets,pages:[{...page,layout:'compose',tree}]}))}
  catch{continue} // Unsupported combinations or dimensions fail closed.
  const {space,issues,advice}=slide.visual
  if(issues.length||area(slide)<origArea*.68||slide.warnings.length>original.warnings.length)continue
  const score=space.coveragePct-.5*(space.emptyHeightPct+space.emptyWidthPct)-2*advice.length+
    (JSON.stringify(tree).includes('"plot"')?9:0)
  if(!groups.has(id)||groups.get(id).score<score)groups.set(id,{name,tree,score,slide})
 }
 const out=[{name:'原稿',slide:original}]
 for(const item of [...groups.values()].sort((a,b)=>b.score-a.score)){
  if(out.some(o=>o.name===item.name))continue
  out.push(item)
  if(out.length===4)break
 }
 return out
}

function exportImages(out,count){
 if(process.platform!=='win32')throw Error('需要 Windows PowerPoint 才能导出候选实拍图')
 const cmd=`
 $ErrorActionPreference='Stop'
 $app=New-Object -ComObject PowerPoint.Application
 $file=Join-Path $env:DENSE_PROOF 'options.pptx'
 $deck=$app.Presentations.Open($file,-1,0,0)
 try{
  if($deck.Slides.Count -ne ${count}){throw 'Slide count mismatch'}
  foreach($s in $deck.Slides){
   $s.Export((Join-Path $env:DENSE_PROOF ("raw-"+$s.SlideIndex+".png")),'PNG',1280,720)
  }
 }finally{$deck.Close()}
 `
 execFileSync('powershell.exe',['-NoProfile','-NonInteractive','-Command',cmd],
  {windowsHide:true,env:{...process.env,DENSE_PROOF:path.resolve(out)},timeout:240000})
}
export async function proof(doc,pack,out){
 const bound=normalizeResponse(JSON.stringify(doc),pack,doc.pages.length).docs[0].value
 const slides=[],pages=[]
 for(let i=0;i<doc.pages.length;i++){
  const options=alternatives(bound,i).map(({name,tree,slide},j)=>{
   const number=slide.items.find(a=>a.id==='页码')
   if(number){number.text=pad(i+1);number.runs[0][0].text=number.text}
   slides.push(slide)
   return {id:'ABCD'[j],name,tree,raw:'raw-'+slides.length+'.png'}
  })
  pages.push({page:i+1,sheet:pad(i+1)+'.png',options})
 }
 fs.mkdirSync(out)
 fs.writeFileSync(path.join(out,'options.pptx'),await render(slides),{flag:'wx'})
 exportImages(out,slides.length)
 const {createCanvas,loadImage}=await import('@napi-rs/canvas')
 for(const page of pages){
  const cols=Math.min(2,page.options.length)
  const canvas=createCanvas(cols*856,Math.ceil(page.options.length/cols)*520)
  const g=canvas.getContext('2d')
  g.fillStyle='#152941';g.fillRect(0,0,canvas.width,canvas.height)
  for(const [i,opt] of page.options.entries()){
   const x=(i%2)*856+8,y=Math.floor(i/2)*520
   g.fillStyle='white';g.font='bold 21px Arial'
   g.fillText(pad(page.page)+'   /   '+opt.id,x+6,y+27)
   g.drawImage(await loadImage(fs.readFileSync(path.join(out,opt.raw))),x,y+38,840,472)
  }
  const bytes=canvas.toBuffer('image/png')
  fs.writeFileSync(path.join(out,page.sheet),bytes,{flag:'wx'})
  page.digest=hash(bytes)
 }
 write(path.join(out,'source.json'),bound)
 write(path.join(out,'index.json'),{source:hash(JSON.stringify(bound)),pages})
 return {ok:true,out,slides:slides.length,read:pages.filter(p=>p.options.length>1).map(p=>p.sheet),single:pages.filter(p=>p.options.length===1).map(p=>p.page)}
}

export function selectPages(bound,manifest,choices){
 if(hash(JSON.stringify(bound))!==manifest.source||bound.pages.length!==manifest.pages.length)throw Error('源稿变化，请重新生成候选')
 if(!choices||Array.isArray(choices)||typeof choices!=='object'||Object.keys(choices).some(k=>!manifest.pages.some(p=>String(p.page)===k)))throw Error('请选择有效页码')
 const pages=manifest.pages.map((p,i)=>{
  const entry=choices[i+1]
  const fail=msg=>{throw Error('第 '+(i+1)+' 页 · '+msg)}
  if(!entry&&p.options.length===1)return bound.pages[i]
  const candidate=p.options.find(o=>o.id===entry?.pick)
  if(!candidate||typeof entry.reason!=='string'||entry.reason.trim().length<6)fail('请看图后填写 pick 和具体视觉理由')
  const valid=alternatives(bound,i)['ABCD'.indexOf(candidate.id)]
  if(!valid||JSON.stringify(valid.tree)!==JSON.stringify(candidate.tree))fail('候选与原稿不一致，请重新生成')
  return candidate.id==='A'?bound.pages[i]:{...bound.pages[i],layout:'compose',tree:candidate.tree}
 })
 return {...bound,pages}
}
export async function pickProof(dir,choices,out){
 const manifest=read(path.join(dir,'index.json')),source=read(path.join(dir,'source.json'))
 for(const [i,p] of manifest.pages.entries()){
  if(p.page!==i+1||hash(fs.readFileSync(path.join(dir,pad(i+1)+'.png')))!==p.digest)throw Error('预览已改变，请重新生成候选')
 }
 const result=selectPages(source,manifest,choices)
 const pages=layout(JSON.stringify(result))
 const errors=pages.flatMap((p,i)=>p.visual.issues.map(message=>({page:i+1,message})))
 if(errors.length)throw Error(JSON.stringify(errors))
 const deck=reviewDeck(result.pages)
 const bytes=await render(pages)
 fs.mkdirSync(out)
 write(path.join(out,'pages.json'),result)
 const {assets,...draft}=result
 write(path.join(out,'draft.json'),draft)
 write(path.join(out,'review.json'),{choices,deck})
 fs.writeFileSync(path.join(out,'report.pptx'),bytes,{flag:'wx'})
 return {ok:true,out,pages:pages.length,changed:Object.keys(choices).filter(k=>choices[k].pick!=='A'),deck}
}
