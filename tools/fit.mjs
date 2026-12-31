import {reviewPlan,compatibleSeries,designs} from '../examples/gallery/plan.mjs'
import {layout} from '../engine.ts'
import {normalizeResponse} from './response.mjs'

// Ratio search changes measured widths/heights only. Never invent a crop,
// reorder a sequence or substitute a different source, datum or claim.
function* neighbors(tree) {
 const paths=[]
 function visit(node,path){
  if(typeof node==='string')return
  if(node.children.length>=2)paths.push(path)
  node.children.forEach((child,i)=>visit(child,[...path,i]))
 }
 visit(tree,[])
 for(const path of paths){
  const locate=t=>path.reduce((n,i)=>n.children[i],t)
  const node=locate(tree)
  // Equal photo slots are a comparison group. Trade space with the table
  // as a unit, never improve coverage by enlarging just one measurement.
  const photos=node.children.flatMap((c,i)=>typeof c==='string'&&c.startsWith('figure:')?[i]:[])
  if(node.type==='row'&&node.align!==false&&photos.length>1&&
    (!node.ratio||photos.every(i=>node.ratio[i]===node.ratio[photos[0]]))){
   const weights=node.ratio||node.children.map(()=>1)
   const total=weights.reduce((a,b)=>a+b)
   for(let j=0;j<weights.length;j++){
    if(photos.includes(j))continue
    for(const shift of [-6,6]){
     const ratio=weights.map((v,i)=>v*100/total+(i===j?-shift:photos.includes(i)?shift/photos.length:0))
     if(Math.min(...ratio)<10)continue
     const next=structuredClone(tree)
     locate(next).ratio=ratio
     yield next
    }
   }
   continue
  }
  if(node.children.length>2){
   if(!node.ratio)continue
   const shares=node.ratio.map(v=>Math.round(v*100/node.ratio.reduce((a,b)=>a+b)))
   for(let j=1;j<shares.length;j++)for(const shift of [-5,5]){
    const ratio=shares.slice()
    ratio[j-1]+=shift;ratio[j]-=shift
    if(Math.min(...ratio)<10)continue
    const next=structuredClone(tree)
    locate(next).ratio=ratio
    yield next
   }
   continue
  }
  const [a,b]=node.ratio||[1,1]
  const current=Math.round(a*100/(a+b))
  for(const pct of new Set([current-8,current+8,40,50,60])){
   if(pct<20||pct>80||pct===current&&locate(tree).ratio)continue
   const next=structuredClone(tree)
   locate(next).ratio=[pct,100-pct]
   yield next
  }
 }
}
// Expand a data table only if a selected example calls for a comparison.
// The original table stays on the page. Never flatten a semantic container.
function* pairedPlots(tree){
 if(!tree?.children||tree.drawings||tree.zoom||tree.crops||tree.callouts||tree.connect||tree.insets)return
 const pos=tree.children.indexOf('table')
 if(pos>=0){
  for(const ratio of [[58,42],[50,50],[65,35]]){
   const children=tree.children.slice()
   children[pos]={type:'column',ratio,children:['plot','table']}
   yield {...tree,children}
  }
  if(tree.type==='column'&&tree.children.length<4){
   const others=tree.children.length-1
   for(const [graph,tab] of [[40,28],[44,26],[40,22],[47,30]]){
    const children=tree.children.slice(),ratio=children.map(()=>(100-graph-tab)/others)
    children.splice(pos,1,'plot','table')
    ratio.splice(pos,1,graph,tab)
    yield {...tree,children,ratio}
   }
  }
 }
 for(const [i,node] of tree.children.entries()){
  for(const c of pairedPlots(node)){
   const children=tree.children.slice()
   children[i]=c
   yield {...tree,children}
  }
 }
}
function* comparisonGrids(tree){
 // Only independent observations can move. Preserve every heading, figure and table.
 const body=[]
 function collect(t){
  if(typeof t==='string'){body.push(t);return true}
  return !t.drawings&&!t.connect&&!t.zoom&&!t.callouts&&!t.insets&&!t.crops&&t.frame===undefined&&t.align===undefined&&t.children.every(collect)
 }
 if(!collect(tree)||!body.includes('table')||!body.includes('figure:1')||body.length!==5)return
 const notes=body.filter(t=>/^(card|text):/.test(t))
 if(notes.length!==3)return
 const col=(...children)=>({type:'column',children})
 const row=(ratio,...children)=>({type:'row',ratio,children})
 const style=tree.bands===undefined?{}:{bands:tree.bands}
 for(const split of [[48,52],[53,47],[58,42]]){
  for(const top of [56,61,65]){
   yield {...style,type:'column',ratio:[top,100-top],children:[
    row(split,'figure:1',col('plot','table')),row([30,33,37],...notes)]}
  }
  yield {...style,...row(split,col('figure:1',notes[0]),col('plot','table',notes[1],notes[2]))}
  yield {...style,...row(split,col('figure:1',notes[0],notes[1]),col('plot','table',notes[2]))}
 }
 for(const ratio of [[27,34,39],[25,32,43],[28,30,42]]){
  yield {...style,...row(ratio,col(...notes.slice(0,2)),'figure:1',col('plot','table',notes[2]))}
 }
}
// Rearrange only plain image + three independent notes. Annotations and
// ordered content have their own geometry and are intentionally left intact.
function simpleSide(t){
 if(t?.type!=='row'||t.children?.length!==2||t.children.indexOf('figure:1')<0)return false
 const notes=t.children.find(v=>v!=='figure:1')
 const plain=node=>Object.keys(node).every(k=>['type','ratio','children','bands'].includes(k))
 return plain(t)&&notes?.type==='column'&&plain(notes)&&!notes.bands&&notes.children.length===3&&
   notes.children.every(s=>typeof s==='string'&&/^(text|card):/.test(s))
}
function* evidenceRows(t){
 const [a,b,c]=t.children.find(v=>v!=='figure:1').children
 const figFirst=t.children[0]==='figure:1'
 for(const upper of [58,64,70])for(const image of [44,53,60]){
  const share=figFirst?image:100-image
  const top={type:'row',ratio:[share,100-share],children:figFirst?['figure:1',a]:[a,'figure:1']}
  const lower={type:'row',children:[b,c]}
  yield {...t,type:'column',ratio:[upper,100-upper],children:[top,lower]}
 }
}
export function validatePlanPages(doc,plan){
 if(plan){
  reviewPlan(plan,doc.pages.length)
  plan.pages.forEach((p,i)=>{
   const page=doc.pages[i]
   if(p.series&&JSON.stringify(p.series)!==JSON.stringify(page.table))throw Error('第 '+(i+1)+' 页图表数据与计划不同，请核实原值和单位')
   const refs=[page,...page.sections??[]].flatMap(block=>block.figures??[])
   if(typeof page.source!=='string'||p.source.trim()!==page.source.trim()||p.figure&&!refs.some(f=>f.id===p.figure))
    throw Error('第 '+(i+1)+' 页计划与文稿来源或图片不同，请先核对顺序')
  })
 }
}
export function fitResponse(doc,pack,plan){
 validatePlanPages(doc,plan)
 const {docs}=normalizeResponse(JSON.stringify(doc),pack,doc.pages.length)
 const assets=docs[0].value.assets
 const result=structuredClone(doc)
 let simpleRun=0
 const pages=result.pages.map((page,index)=>{
  const simple=plan&&page.layout==='compose'&&simpleSide(page.tree)
  simpleRun=simple?simpleRun+1:0
  const explore=simpleRun>=2
  if(page.layout!=='compose')return {page:index+1,skipped:true}
  const pics=Object.fromEntries((page.figures||[]).map(({id})=>[id,assets[id]]))
  const seen=new Set(),errors=new Set()
  let best,initial
  const example=plan&&designs(plan.pages[index].choice).find(r=>r.id===plan.pages[index].choice)?.example
  const selected=plan?.pages[index]
  const wantPlot=(selected?.series||selected?.choice==='series'||selected?.borrow==='series'||!!example&&JSON.stringify(example.tree).includes('"plot"'))&&compatibleSeries(page.table)&&!JSON.stringify(page.tree).includes('"plot"')
  const detail=selected?.insets&&page.figures?.length===1&&!page.tree.insets&&!page.tree.crops&&!page.tree.callouts&&!page.tree.zoom
  const measure=tree=>{
   const key=JSON.stringify(tree)
   if(seen.has(key))return
   seen.add(key)
   try{
    const [p]=layout(JSON.stringify({...doc,pages:[{...page,tree}],assets:pics}))
    const {space,issues,advice}=p.visual
    const font=Math.min(18,...p.items.filter(a=>a.id.startsWith('正文')).map(a=>a.size))
    const imageArea=issues.length?0:p.items.filter(a=>a.kind==='image'||a.kind==='detail').reduce((s,a)=>s+a.w*a.h,0)
    const imagePct=Math.round(imageArea/5184)
    const addedPlot=wantPlot&&p.items.some(a=>a.kind==='columns')
    // Above 16 pt, extra point size is worth less than preserving evidence.
    const reflow=!!explore&&tree.type==='column'
    const addedInsets=!!(detail&&tree.insets)
    const score=(addedInsets?15:0)+(reflow?6:0)+space.coveragePct-.45*(space.emptyHeightPct+space.emptyWidthPct)
     -4*Math.max(0,16-font)+Math.max(0,font-16)-1000*issues.length-3*p.warnings.length-advice.length
     +Math.min(25,imagePct)*.4+(addedPlot?8:0)
    const stats={...space,reflow,addedInsets,font,imagePct,addedPlot,issues,warnings:p.warnings,advice}
    if(initial&&!initial.issues.length&&!issues.length&&
      (imagePct<initial.imagePct*.75||font<Math.min(14,initial.font)))return
    if(reflow&&initial&&!initial.issues?.length&&(font<Math.min(15,initial.font)||imagePct<initial.imagePct*.85||space.coveragePct<initial.coveragePct-4||p.warnings.length>initial.warnings.length))return
    if(seen.size===1)initial=stats
    if(!best||score>best.score+1)best={tree,score,stats}
   }catch(e){errors.add(e.message)}
  }
  measure(page.tree)
  if(detail){
   const annotated={...page.tree,insets:selected.insets}
   measure(annotated)
   if(annotated.type==='row'&&annotated.children.length===2&&annotated.children.includes('figure:1')){
    for(const pct of [55,60,65,70]){
     const first=annotated.children[0]==='figure:1'?pct:100-pct
     measure({...annotated,ratio:[first,100-first]})
    }
   }
  }
  if(explore)for(const tree of evidenceRows(page.tree))measure(tree)
  if(wantPlot){
   for(const candidate of pairedPlots(page.tree))measure(candidate)
   for(const candidate of comparisonGrids(page.tree))measure(candidate)
  }
  for(let pass=0;pass<2;pass++){
   const start=best?.tree||page.tree
   for(const t of neighbors(start))measure(t)
   if(!best||start===best.tree)break
  }
  const changed=!!best&&best.tree!==page.tree
  if(best)page.tree=best.tree
  if(best?.stats.reflow)simpleRun=0
  return {page:index+1,ok:!!best&&!best.stats.issues.length,changed,tried:seen.size,
   detailReview:detail&&!best?.stats.addedInsets?([ ...errors ][0]||"选区未改善试排，请核实原图和区域"):undefined,before:initial??[...errors][0],after:best?.stats,errors:best?undefined:[...errors].slice(0,3)}
 })
 return {ok:pages.every(p=>p.ok||p.skipped),pages,result}
}
