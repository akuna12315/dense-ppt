// The host supplies semantic decisions. This allocator never adds factual claims.
export const budgetRoles={intro:'开场',background:'背景',method:'方法',result:'结果',action:'建议',summary:'总结'}
export const budgetAudiences={expert:'技术同行',manager:'管理层',general:'非专业听众'}
export const budgetGoals={defense:'研究答辩',decision:'方案决策',progress:'进展汇报',training:'技术培训'}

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
   return {claim,evidence:p.evidence?text(p.evidence,name+'证据',500):''}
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
 const max=topics.reduce((n,t)=>n+(t.locked??t.points.length),0)
 const reserved=topics.reduce((n,t)=>n+(t.locked??0),0)
 if(!max)fail('所有章节都被排除，请至少保留一页')
 if(reserved>200)fail('锁定页数超过 200 页上限')
 const pages=spec.pages??Math.min(max,200,Math.max(recommended,reserved))
 if(pages<reserved)fail('已锁定 '+reserved+' 页，超出总预算 '+(reserved-pages)+' 页，请解锁或增加总页数')
 if(pages>max)fail('当前最多可分配 '+max+' 页，还缺 '+(pages-max)+' 个独立观点，请补充或解锁章节')
 const counts=topics.map(t=>t.locked??0)
 // Cover distinct topics first. Further seats use descending marginal priority.
 for(let free=pages-reserved;free>0;free--){
  let best=-1,value=-1
  topics.forEach((t,i)=>{
   if(t.locked!==null||counts[i]>=t.points.length)return
   const score=counts[i]===0?100+scores[i]:scores[i]/(counts[i]+1)
   if(score>value){best=i;value=score}
  })
  counts[best]++
 }
 const outline=[],omitted=[],warnings=[]
 if(pages!==recommended)warnings.push('按时长建议 '+recommended+' 页，本次安排 '+pages+' 页')
 const chapters=topics.map((t,i)=>{
  const count=counts[i],start=outline.length+1
  if(!count)omitted.push({name:t.name,reason:t.locked===0?'指定不讲':'预算不足',points:t.points.length})
  for(let j=0;j<count;j++){
   const all=t.points.slice(Math.floor(j*t.points.length/count),Math.floor((j+1)*t.points.length/count))
   const [main,...support]=all.slice(0,4)
   const reserve=all.slice(4)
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
 return {spec,recommended,pages,seconds:used,chapters,outline,omitted,warnings}
}

export function budgetDraft(plan){
 return plan.outline.map(o=>{
  const pts=[o,...o.support],c=plan.chapters.find(c=>c.name===o.chapter)
  const title=c.pages===1?c.name:c.name+' · '+(o.page-c.start+1)+' / '+c.pages
  const lines=['# '+title,'> '+o.claim]
  if(pts.some(p=>!p.evidence))throw Error('第 '+o.page+' 页缺少支撑内容，请先补充证据')
  if(pts.some(p=>p.evidence))lines.push('## 支撑依据',...pts.filter(p=>p.evidence).map(p=>'- '+p.evidence))
  if(o.support.length)lines.push('## 相关判断',...o.support.map(p=>'- '+p.claim))
  return {budgetPage:o.page,kind:o.chapter+' · '+o.seconds+' 秒',md:lines.join('\n'),refs:pts.map(p=>p.evidence).filter(Boolean)}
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
