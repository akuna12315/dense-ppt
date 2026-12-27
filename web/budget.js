// The host supplies semantic decisions. This allocator never adds factual claims.
export const budgetRoles={intro:'开场',background:'背景',method:'方法',result:'结果',action:'建议',summary:'总结'}
export const budgetAudiences={expert:'技术同行',manager:'管理层',general:'非专业听众'}
export const budgetGoals={defense:'研究答辩',decision:'方案决策',progress:'进展汇报',training:'技术培训'}

// A group is indivisible. Dependencies must precede their consumers, so a
// single reverse pass also protects indirect prerequisites without recursion.
function prepareSelection(topics,fail){
 const groups=topics.map(()=>[]),byId=new Map(),ordered=[]
 for(const [i,t] of topics.entries()){
  for(const p of t.points){
   if(p.id&&byId.has(p.id))fail('观点编号重复：'+p.id)
   if(p.join&&!groups[i].length)fail(t.name+' 的首项不能并入上一项')
   const g=p.join?groups[i].at(-1):{items:[],required:false,backup:false,needs:new Set()}
   if(!p.join){groups[i].push(g);ordered.push(g)}
   g.items.push(p)
   if(g.items.length>4)fail(t.name+' 合并后超过每页四项')
   if(p.keep==='must')g.required=true
   if(p.keep==='backup')g.backup=true
   for(const id of p.needs??[]){
    const prev=byId.get(id)
    if(!prev)fail('缺少前置观点 '+id+'，请检查编号和讲述顺序')
    if(prev!==g)g.needs.add(prev)
   }
   if(p.id)byId.set(p.id,g)
  }
 }
 for(const g of ordered.reverse())if(g.required){
  if(g.backup)fail('必讲内容或前置依据被标为备用：'+g.items[0].claim)
  for(const prev of g.needs)prev.required=true
 }
 return groups.map((gs,i)=>{
  const available=gs.filter(g=>!g.backup),min=packGroups(available.filter(g=>g.required)).length
  const {locked,name}=topics[i]
  if(locked!=null&&locked<min)fail(name+' 的必讲内容及前置依据至少需要 '+min+' 页，请调整锁定')
  if(locked>available.length)fail(name+' 合并并排除备用后最多可分配 '+available.length+' 页')
  return {available,min,max:available.length}
 })
}

function packGroups(groups){
 const pages=[]
 for(const g of groups){
  if(!pages.length||pages.at(-1).length+g.items.length>4)pages.push([])
  pages.at(-1).push(...g.items)
 }
 return pages
}

function selectPagesForTopic(groups,count){
 // Preserve the original balanced allocation when every point fits separately.
 if(groups.every(g=>g.items.length===1)&&groups.length<=count*4){
  return Array.from({length:count},(_,i)=>groups.slice(Math.floor(i*groups.length/count),Math.floor((i+1)*groups.length/count)).map(g=>g.items[0]))
 }
 const selected=new Set(groups.filter(g=>g.required))
 for(const g of groups){
  if(g.required)continue
  selected.add(g)
  if(packGroups(groups.filter(x=>selected.has(x))).length>count)selected.delete(g)
 }
 const keep=groups.filter(g=>selected.has(g))
 const pages=packGroups(keep)
 // Split only at group boundaries when the requested count exceeds the minimum.
 while(pages.length<count){
  const at=pages.findIndex(page=>page.some(p=>!p.join&&p!==page[0]))
  const page=pages[at],cut=page.findLastIndex(p=>!p.join)
  pages.splice(at+1,0,page.splice(cut))
 }
 return pages
}

export function planBudget(input){
 const fail=s=>{throw Error(s)}
 const number=(v,min,max,label)=>Number.isInteger(v)&&v>=min&&v<=max?v:fail(label+'须为 '+min+' 至 '+max+' 的整数')
 const text=(v,label,max)=>typeof v==='string'&&v.trim()&&v.length<=max&&!/[\r\n]/.test(v)?v.trim():fail(label+'须为 1–'+max+' 字的单行文本')
 const pick=(v,labels)=>typeof v==='string'&&Object.hasOwn(labels,v)?v:fail('未知类别，请选 '+Object.keys(labels).join(' / '))
 const minutes=number(input.minutes,1,240,'时长')
 const audience=pick(input.audience,budgetAudiences),goal=pick(input.goal,budgetGoals)
 if(!Array.isArray(input.topics)||!input.topics.length||input.topics.length>80)fail('需要 1–80 个章节')
 const names=new Set(),claims=new Set()
 const topics=input.topics.map((t,i)=>{
  const name=text(t.name,'第 '+(i+1)+' 章名称',50)
  if(names.has(name))fail('章节名重复：'+name)
  names.add(name)
  const role=pick(t.role,budgetRoles)
  const priority=number(t.priority??3,1,5,name+'重要性')
  if(!Array.isArray(t.points)||!t.points.length||t.points.length>200)fail(name+' 需要 1–200 个观点')
  const points=t.points.map(p=>{
   const claim=text(p.claim,name+'观点',240)
   if(claim.includes('｜'))fail('观点中不能含有分隔符 ｜')
   if(claims.has(claim))fail('观点重复：'+claim.slice(0,35))
   claims.add(claim)
   const point={claim,evidence:p.evidence?text(p.evidence,name+'证据',500):''}
   const identifier=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,40}$/.test(v)?v:fail('编号只允许 1–40 位字母、数字、下划线和短横线')
   if(p.id!=null)point.id=identifier(p.id)
   if(p.keep!=null)point.keep=pick(p.keep,{auto:1,must:1,backup:1})
   if(p.join!=null&&typeof p.join!=='boolean')fail('join 必须是布尔值')
   if(p.join)point.join=true
   if(p.needs!=null){
    if(!Array.isArray(p.needs)||p.needs.length>20)fail('needs 应为最多 20 个前置编号的数组')
    point.needs=[...new Set(p.needs.map(identifier))]
   }
   if(p.figure)point.figure=text(p.figure,'原图定位',160)
   return point
  })
  const locked=t.locked==null?null:number(t.locked,0,points.length,name+'锁定页数')
  return {name,role,priority,locked,points}
 })
 const spec={minutes,audience,goal,pages:input.pages==null?null:number(input.pages,1,200,'总页数'),topics}
 const pace={expert:55,manager:45,general:65}[audience]*{defense:1,progress:.9,decision:1,training:1.25}[goal]
 const recommended=Math.max(1,Math.round(minutes*60/pace))
 const emphasis={defense:['method','result'],progress:['result','action'],decision:['action','result'],training:['background','method']}[goal]
 const interest={expert:['method'],manager:['action','result'],general:['background']}[audience]
 const scores=topics.map(t=>t.priority*(emphasis.includes(t.role)?1.6:1)*(interest.includes(t.role)?1.4:1))
 const selection=prepareSelection(topics,fail)
 const max=topics.reduce((n,t,i)=>n+(t.locked??selection[i].max),0)
 const counts=topics.map((t,i)=>t.locked??selection[i].min)
 const reserved=counts.reduce((a,b)=>a+b,0)
 if(!max)fail('所有章节都被排除，请至少保留一页')
 if(reserved>200)fail('锁定页数超过 200 页上限')
 const pages=spec.pages??Math.min(max,200,Math.max(recommended,reserved))
 if(pages<reserved)fail('必讲及章节已锁定 '+reserved+' 页，超出总预算 '+(reserved-pages)+' 页，请解锁或增加总页数')
 if(pages>max)fail('当前最多可分配 '+max+' 页，还缺 '+(pages-max)+' 个独立观点，请补充或解锁章节')
 // Cover distinct topics first. Further seats use descending marginal priority.
 for(let free=pages-reserved;free>0;free--){
  let best=-1,value=-1
  topics.forEach((t,i)=>{
   if(t.locked!==null||counts[i]>=selection[i].max)return
   const score=counts[i]===0?100+scores[i]:scores[i]/(counts[i]+1)
   if(score>value){best=i;value=score}
  })
  counts[best]++
 }
 const outline=[],omitted=[],warnings=[]
 if(pages!==recommended)warnings.push('按时长建议 '+recommended+' 页，本次安排 '+pages+' 页')
 const chapters=topics.map((t,i)=>{
  const count=counts[i],start=outline.length+1
  const {available}=selection[i]
  if(!count)omitted.push({name:t.name,reason:t.locked===0?'指定不讲':!available.length?'全章备用':'预算不足',points:t.points.length})
  const selected=count?selectPagesForTopic(available,count):[]
  const visible=new Set(selected.flat())
  const overflow=available.flatMap(g=>g.items).filter(p=>!visible.has(p))
  for(let j=0;j<count;j++){
   const all=selected[j]
   const [main,...support]=all
   const reserve=j===count-1?overflow:[]
   const page=outline.length+1
   if(reserve.length)warnings.push('第 '+page+' 页有 '+reserve.length+' 个备选观点未放入草稿')
   if(all.length===1&&main.evidence.length<55&&main.evidence)warnings.push('第 '+page+' 页证据较短，请核对原图或考虑合页')
   if([main,...support].some(p=>!p.evidence))warnings.push('第 '+page+' 页有观点待补证据')
   outline.push({page,chapter:t.name,...main,support,reserve,seconds:0})
  }
  return {name:t.name,role:t.role,weight:+scores[i].toFixed(2),pages:count,start:count?start:null,end:count?outline.length:null,seconds:0}
 })
 const costs={intro:25,background:50,method:75,result:80,action:55,summary:40}
 const total=chapters.reduce((n,c)=>n+c.pages*costs[c.role],0)
 let cost=0,used=0
 for(const c of chapters){
  for(let i=0;i<c.pages;i++){
   cost+=costs[c.role]
   const seconds=Math.round(cost*minutes*60/total)-used
   if(!seconds)fail('时长不足，请减少页数或增加时长')
   outline[c.start+i-1].seconds=seconds
   c.seconds+=seconds;used+=seconds
  }
 }
 if(outline.some(o=>o.seconds<15))warnings.push('部分页面少于 15 秒，请确认讲述节奏')
 const shown=new Map(),backup=[],figures=[],gaps=[]
 for(const o of outline)for(const p of [o,...o.support]){
  shown.set(p.claim,o.page)
  if(p.figure)figures.push({page:o.page,claim:p.claim,figure:p.figure})
 }
 const ids=new Map()
 for(const [i,t] of topics.entries()){
  const eligible=new Set(selection[i].available.flatMap(g=>g.items))
  for(const p of t.points){
   if(p.id)ids.set(p.id,p)
   const page=shown.get(p.claim)
   if(!page){
    const reason=!eligible.has(p)?'指定备用或同组备用':t.locked===0?'指定不讲':!counts[i]?'预算不足':'页内容量不足'
    backup.push({chapter:t.name,...p,reason})
   }else for(const id of p.needs??[]){
    const prev=ids.get(id)
    if(!shown.has(prev.claim))gaps.push({page,claim:p.claim,id,missing:prev.claim})
   }
  }
 }
 for(const g of gaps)warnings.push('第 '+g.page+' 页缺少前置依据 '+g.id+'：'+g.missing)
 return {spec,recommended,pages,seconds:used,chapters,outline,omitted,backup,figures,gaps,warnings}
}

export function budgetDraft(plan){
 if(plan.gaps?.length)throw Error('缺少前置依据 '+plan.gaps[0].id+'，请调整篇幅或恢复依据')
 return plan.outline.map(o=>{
  const pts=[o,...o.support],c=plan.chapters.find(c=>c.name===o.chapter)
  const title=c.pages===1?c.name:c.name+' · '+(o.page-c.start+1)+' / '+c.pages
  const lines=['# '+title,'> '+o.claim]
  if(pts.some(p=>!p.evidence))throw Error('第 '+o.page+' 页缺少支撑内容，请先补充证据')
  if(pts.some(p=>p.evidence))lines.push('## 支撑依据',...pts.filter(p=>p.evidence).map(p=>'- '+p.evidence))
  if(o.support.length)lines.push('## 相关判断',...o.support.map(p=>'- '+p.claim))
  return {budgetPage:o.page,kind:o.chapter+' · '+o.seconds+' 秒',md:lines.join('\n'),refs:pts.flatMap(p=>[p.evidence,p.figure].filter(Boolean))}
 })
}

// Conservative extraction for pasted paragraphs. Hosts can provide a curated spec instead.
export function extractTopics(material){
 const groups=[],seen=new Set()
 let group,source=''
 for(const raw of material.split(/\r?\n/)){
  const s=raw.trim()
  if(!s||/^\[.*\]: data:|^<!--|^---$|^\||^!\[|^@ /.test(s))continue
  if(/^【.*】$/.test(s)){source=s;continue}
  if(/^#{1,3}\s/.test(s)){
   group={name:s.replace(/^#+\s+/,''),points:[]};groups.push(group);continue
  }
  if(!group||(!group.name&&group.points.length>=5)){group={name:'',points:[]};groups.push(group)}
  const line=s.replace(/^[-*> ]+/,'').replaceAll('**','')
  if(!line)continue
  if(seen.has(line))throw Error('原文存在重复行，请合并或改写后再提取')
  seen.add(line)
  const at=line.indexOf('｜')
  const match=line.match(/^(.{3,100}?[。！？])(.+)$/u)
  const claim=at>=0?line.slice(0,at):match?match[1]:line
  const evidence=at>=0?line.slice(at+1):match?match[2]:''
  if(claim.length>240||evidence.length>450)throw Error('原文段落过长，请按独立判断分行，或由 Agent 先提炼')
  group.points.push({claim,evidence:evidence?evidence+source:''})
 }
 const topics=groups.filter(g=>g.points.length).map((g,i)=>{
  const name=g.name||'材料 '+(i+1)
  const role=/结论|总结/.test(name)?'summary':/建议|后续|计划/.test(name)?'action':/背景|现状|需求/.test(name)?'background':/方案|方法|模型|流程/.test(name)?'method':'result'
  return {...g,name,role,priority:role==='result'?4:3,locked:null}
 })
 if(!topics.length)throw Error('未找到可提取的正文')
 return topics
}
