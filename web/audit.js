import {matchSourceFigure} from './planner.js'

// Keep source offsets for edits. Only report short excerpts, never image data.
function auditSources(md){
 const lines=md.split('\n'),parts=[[]],assets=new Map()
 for(const [index,raw] of lines.entries()){
  const text=raw.trim()
  const asset=text.match(/^\[([\w-]+)\]: (data:image\/png;base64,\S+)$/)
  if(asset){assets.set(asset[1],asset[2]);continue}
  if(text==='---'){parts.push([]);continue}
  parts.at(-1).push({text,index})
 }
 return {lines,parts,assets}
}
const auditText=s=>s.replace(/\*\*|\+\+|\^\^|\s/g,'').replace(/[。；]$/,'')
const excerpt=s=>s.length>70?s.slice(0,69)+'…':s

export function auditDeck(md,pages,plan=null){
 const {parts,assets}=auditSources(md)
 if(parts.length!==pages.length)throw Error('文稿与预览页数不一致，请重新检查')
 const issues=[],seen=new Map(),pictures=new Map(),duplicates=[]
 const add=(page,code,message,related=0)=>issues.push({page,code,message,...(related?{related}:{})})
 if(plan&&plan.pages!==pages.length)add(1,'page-count','方案 '+plan.pages+' 页，文稿 '+pages.length+' 页，暂停逐页比对')
 if(plan)for(const gap of plan.gaps||[])add(gap.page,'dependency','方案缺少前置依据 '+gap.id+' · '+excerpt(gap.missing))
 for(const [i,lines] of parts.entries()){
  const page=i+1,p=pages[i],refs=[],visible=[],sectionText=new Map()
  let section=0,flow=false
  const note=(kind,text)=>{
   const key=kind+auditText(text)
   if(!seen.has(key))seen.set(key,page)
   else if(seen.get(key)!==page)add(page,'repeat','与第 '+seen.get(key)+' 页重复的'+kind+' · '+excerpt(text),seen.get(key))
  }
  note('标题',p.title)
  for(const [j,{text,index}] of lines.entries()){
   if(/^\x60\x60\x60/.test(text)){flow=!flow;continue}
   if(flow||!text||/^(?:@ |<!--|\[.*\]:)/.test(text))continue
   if(text.startsWith('## '))section++
   const ref=text.match(/^!\[(.+?)\]\(([\w-]+)\)$/)
   if(ref){
    const [,caption,id]=ref,data=assets.get(id)
    refs.push({caption,id,section})
    if(data){
     const prior=pictures.get(data)
     if(prior){
      const same=auditText(prior.caption)===auditText(caption)
      add(page,same?'same-figure':'caption-change','与第 '+prior.page+' 页复用同图'+(same?'，请核对是否需要重复展示':'，图题不同 · '+excerpt(prior.caption)+' / '+excerpt(caption)),prior.page)
     }else pictures.set(data,{page,caption})
    }
    continue
   }
   visible.push(auditText(text.replace(/^(?:##?|[-+>!~=^%]) /,'')))
   if(section)sectionText.set(section,(sectionText.get(section)||'')+' '+text)
   if(/^> /.test(text))note('结论',text.slice(2))
   if(/^[-+] /.test(text)&&auditText(text.slice(2)).length>=12)note('要点',text.slice(2))
   if(section&&/^- .+/.test(text)&&lines[j-1]?.text===text&&lines[j-1].index===index-1){
    const following=lines.slice(j+1).find(l=>l.text)?.text
    if(!following||/^(?:[-+@!^~=|#%]|<!--)/.test(following))duplicates.push({index,page,text})
    add(page,'adjacent','连续重复要点 · '+excerpt(text.slice(2)))
   }
  }
  // Shared conclusions can discuss one of several plots. Match their titles
  // together, but check each column independently on a paired slide.
  const checks=p.arrangement==='paired'||refs.length<2?refs:[{id:'group',caption:refs.map(f=>f.caption).join(' ')}]
  for(const f of checks){
   const body=p.arrangement==='paired'?sectionText.get(f.section)||'':visible.join(' ')
   const match=matchSourceFigure('#'+f.id,body,[{...f,page}])
   if(!match.f)add(page,'figure-text',excerpt(f.caption)+' · '+match.reason)
  }
  for(const message of p.warnings)add(page,'layout',message)
  for(const r of p.regions)if(r.advice)add(page,'region',r.name+' · '+r.advice)
  if(plan?.pages===pages.length){
   const o=plan.outline[i]
   for(const point of [o,...o.support]){
    if(!visible.some(t=>t.includes(auditText(point.claim))))add(page,'claim','未匹配计划判断原句，核对是否改写 · '+excerpt(point.claim))
    if(!point.evidence||!visible.some(t=>t.includes(auditText(point.evidence))))add(page,'evidence','待核对计划依据 · '+excerpt(point.evidence||point.claim))
    if(point.figure){
     const id=point.figure.match(/#([\w-]+)/)?.[1]
     const number=point.figure.match(/(?:图|fig(?:ure)?\.?)\s*(\d+(?:[-.]\d+)*)/i)?.[1]
     const found=refs.some(f=>id?f.id===id||f.id.endsWith('_'+id):number?f.caption.match(/(?:图|fig(?:ure)?\.?)\s*(\d+(?:[-.]\d+)*)/i)?.[1]===number:auditText(f.caption)===auditText(point.figure))
     if(!found)add(page,'planned-figure','未确认计划原图 · '+excerpt(point.figure))
    }
   }
  }
 }
 return {issues,duplicates,planRevision:plan?.planRevision||0,visualReviewed:false}
}

export async function trialRevision(md,pages,plan,preview){
 const before=auditDeck(md,pages,plan),{lines,parts}=auditSources(md)
 const changes=[],skipped=[]
 const candidates=new Map()
 for(const d of before.duplicates){
  if(!candidates.has(d.page))candidates.set(d.page,[])
  candidates.get(d.page).push(d)
 }
 const font=p=>Math.min(18,...p.items.filter(a=>a.kind==='text'&&a.id.startsWith('正文')&&!a.marker).map(a=>a.size))
 const issuesFor=(r,n)=>r.issues.filter(x=>x.page===n)
 const regression=(a,b)=>b.some(issue=>!a.some(old=>old.code===issue.code&&old.message===issue.message))
 const drops=new Set(),cards=new Set()
 for(const [i,part] of parts.entries()){
  const page=i+1,p=pages[i],dups=candidates.get(page)||[]
  const original=issuesFor(before,page)
  const pinned=part.some(l=>/^<!-- (?:cards|rows|layout:parallel) -->$/.test(l.text))
  const plain=p.mode==='parallel'&&['rows','cards','columns'].includes(p.arrangement)&&!part.some(l=>/^(?:\||!\[|\x60\x60\x60|<!-- (?!theme:|(?:cards|rows|layout:parallel) -->$))/.test(l.text))
  const tryCards=plain&&!pinned&&['rows','columns'].includes(p.arrangement)&&original.some(x=>['region','layout'].includes(x.code))
  if(!dups.length&&!tryCards)continue
  if(!plain){skipped.push({page,reason:'保留固定版式、图表或有序内容'});continue}
  const remove=new Set(dups.map(d=>d.index))
  const body=part.filter(l=>!remove.has(l.index)).map(l=>lines[l.index]).join('\n')
  const title=part.find(l=>l.text.startsWith('# '))
  let best=original.length,choice=null
  for(const card of [false,true]){
   if(card&&(!tryCards||!title))continue
   if(!card&&!dups.length)continue
   const text=card?body.replace(/^([ \t]*# )/m,'<!-- cards -->\n$1'):body
   try{
    const next=await preview(text)
    if(next.length!==1||next[0].mode!==p.mode||font(next[0])<font(p))continue
    if((card&&next[0].arrangement!=='cards')||(pinned&&next[0].arrangement!==p.arrangement))continue
    const checked=auditDeck(text,next)
    const prior=original.filter(x=>!['repeat','claim','evidence','planned-figure','dependency','page-count'].includes(x.code))
    if(regression(prior,checked.issues)||checked.issues.length>=prior.length||checked.issues.length>=best)continue
    best=checked.issues.length;choice={card}
   }catch{ /* The original page is retained when a candidate fails layout. */ }
  }
  if(!choice){skipped.push({page,reason:'无法在保持字号和内容关系的同时减少问题'});continue}
  for(const d of dups)drops.add(d.index)
  if(choice.card)cards.add(title.index)
  changes.push({page,removed:dups.map(d=>excerpt(d.text.slice(2))),cards:choice.card})
 }
 const proposed=lines.flatMap((line,i)=>drops.has(i)?[]:cards.has(i)?['<!-- cards -->',line]:[line]).join('\n')
 const next=changes.length?await preview(proposed):pages
 if(next.length!==pages.length||next.some((p,i)=>p.title!==pages[i].title||p.mode!==pages[i].mode))throw Error('修订后页数、标题或内容关系变化，已停止')
 const after=auditDeck(proposed,next,plan)
 if(changes.length&&(after.issues.length>=before.issues.length||next.some((_,i)=>regression(issuesFor(before,i+1),issuesFor(after,i+1)))))throw Error('复查发现新增问题或没有改善，已停止')
 return {markdown:proposed,changes,skipped,before:before.issues,after:after.issues,visualReviewed:false}
}
