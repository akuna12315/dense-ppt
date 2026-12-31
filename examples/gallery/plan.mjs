import {ids as drawingIds,sample} from './drawings.mjs'
import {workCases,evidenceTree} from './work.mjs'
import {familyFor} from './families.mjs'
import {validateTree} from '../../web/protocol.js'
import {cases} from './index.mjs'
import fs from 'node:fs'
const read=file=>JSON.parse(fs.readFileSync(new URL(file,import.meta.url),'utf8'))
const atlas=read('atlas.json')
const rules={
 T06:/展开过程|连续帧|多帧|五帧|动作序列/,
 T08:/星野|星点|标定前后|分区残差/,
 T10:/传递路径|微振动|振源/,
 T15:/热像|热平衡|节点温度/,
 T22:/畸变|角点|棋盘格|对角.{0,12}光轴|光轴.{0,12}对角/,
 T34:/电池片|裂纹|暗区/,
 S07:/选址|地形剖面|光照时长/,
 S24:/影像融合|多光谱|农田/,
 E09:/排期冲突|资源冲突|工位占用/,
 E20:/焊点|气孔|切片对照/
}
const native=read('native.json').map(({id,page})=>({id,page,when:atlas.find(a=>a.id===id).note,
 avoid:'只借构图。没有对应的图片、数值或定位依据时不要复用示例字段。'}))
const series={id:'series',when:'至少两项同量纲、可比条件下的分类读数。先核对单位、分母和工况。',avoid:'不同物理量、独立上下界和精度极接近的读数宜保留表格。',page:{
 title:'两组样机的耗时随负载增加',summary:'同一测试脚本下，重载时两组的耗时差距扩大。',layout:'compose',
 sections:[{heading:'试验条件',points:['每组重复五轮，取中位数。']},{heading:'比较范围',points:['结果只覆盖本次脚本和负载档位。']}],
 table:[['耗时（ms）','甲组','乙组'],['轻载',12,14],['中载',19,23],['重载',28,37]],
 tree:{type:'row',ratio:[57,43],children:['plot',{type:'column',children:['table','text:1','text:2']}]}
}}
const drawingCases=drawingIds.map(id=>({id,when:familyFor(id).read,avoid:familyFor(id).guard,page:sample(id)}))
const drawingRules={
 S10:/折叠光路|光路|反射镜|分光|回程光束|光线追迹/,
 S31:/配电|母线|电源分配|支路|多路供电/,
 T20:/热管|测点.{0,10}温度|温度.{0,10}测点|升温曲线/,
 E06:/关键路径|并行任务|前置依赖|并行.{0,8}汇合/,
 E34:/依赖矩阵|耦合矩阵|双向耦合|迭代收敛/,
 S38:/拼缝|拼接误差|拼接.{0,8}剖面|探测器阵列|焦平面拼接/
}
const allCases=[...cases,...native,series,...drawingCases,...workCases]
export function designs(q=''){
 const key=q.trim().toLowerCase()
 if(key){
  const work=workCases.filter(c=>['工作汇报',c.id,c.category,c.name].some(s=>s.toLowerCase()===key))
  if(work.length)return work.map(({id,name,category,when,avoid,page})=>({id,name,route:category,note:when,guide:{name,read:category,draw:when,guard:avoid},example:page}))
 }
 return atlas.filter(r=>[r.id,r.name,r.route,r.note,familyFor(r.id).name].join(' ').toLowerCase().includes(key))
  .map(r=>{
   const {name,read,draw,guard}=familyFor(r.id)
   return {...r,guide:{name,read,draw,guard},example:allCases.find(c=>c.id===r.id)?.page}
  })
}
function related(text){
 const grams=s=>new Set([...s.matchAll(/(?=([一-鿿]{2}))/g)].map(m=>m[1]))
 const tokens=grams(text)
 return atlas.map(r=>{
  let score=0
  for(const word of grams(r.name))if(tokens.has(word))score+=3
  for(const word of grams(r.note))if(tokens.has(word))score++
  return {r,score}
 }).filter(o=>o.score>=3).sort((a,b)=>b.score-a.score).slice(0,2).map(o=>o.r)
}

// Evidence properties come from the author. A keyword match suggests a case;
// it never establishes that a paper contains a relationship or a number.
const signals={
 roadmap:['同一问题分为多条可核实的方法与验证路径',/路线|验证链|分支|问题.*方法|方法.*验证|任务分解|验证路径|多条路径/],
 tracks:['至少两个区间，起止明确且单位一致',/并行时段|起止|时间轴|工期|排期|重叠区间|并行区间/],
 zoom:['已查看原图，同一图内有可清楚分开的局部细节',/局部|放大|细节|分区观察|局部对照|图像证据/],
 locate:['原图中有可定位的部件与职责',/定位|部件|结构图|分解图|阵列结构|链结构/],
 assembly:['沿用上页的同一底图，切换核对位置',/装配|同一底图|同图|连续标注/],
 pipeline:['前一步产出确实进入下一步',/步骤|传递|处理流程|过程|先后|流水线/],
 crossing:['曲线与精确读数共同判断是否达标',/曲线|趋势|门槛|阈值|达标|判据/],
 clusters:['多组样本的分布与对照指标可对应',/散点|分布|聚类|组间|多组样本/],
 riskmap:['明确给出了风险影响和可能性分级',/风险矩阵|概率分级|风险等级|影响分级/]
}
export const selectionGuide=cases.map(({id,avoid,page})=>({id,when:signals[id][0],avoid,needsImage:!!page.figures?.length,needsTable:!!page.table}))
function signature(t){
 if(typeof t==='string')return t.split(':')[0]
 if(!t||!Array.isArray(t.children))return ''
 return (t.insets?'insets':t.zoom?'zoom':t.callouts?'callouts':t.connect||'')+t.type+'('+t.children.map(signature).join(',')+')'
}
function workVariants(id){
 if(id==='W09')return [{count:0,tree:{type:'column',ratio:[78,22],children:['art:1','strip:1']}}]
 if(id!=='W02'&&id!=='W04')return []
 // Return only the unbound structures. Image IDs and facts belong to the author.
 return (id==='W02'?[0,1]:[0,1,2]).map(count=>({count,tree:evidenceTree(count)}))
}
// Inspect the evidence relationship, independently of exact column counts.
function designChecks(p,draft,entry){
 const notes=[],text=[p.question,p.evidence,p.relation].join(' ')
 const hasDetail=!!(draft.tree?.zoom||draft.tree?.insets||draft.tree?.crops?.some(Boolean))
 const ambiguous=!!draft.figures?.length&&/无.{0,6}坐标映射|无法对应|不能定位|无法映射|无对应关系|无位置映射/.test(text)
 const tree=signature(draft.tree)
 const expected=signature(entry?.page.tree)
 if(/同步|达标|合格|通过/.test(draft.title)&&!/(未|无|不|难|待).{0,4}(同步|达标|合格|通过)/.test(draft.title)&&
    /(?:无|没有|未给|缺少).{0,6}(?:阈值|容差|判据|验收标准)/.test(text+' '+JSON.stringify(draft.sections)))
  notes.push('标题可能强于证据。缺少验收判据时，优先给观测范围与最大差值。')
 if(draft.table?.length>2){
  const numbers=s=>new Set(String(s).match(/\d+(?:\.\d+)?/g)?.map(Number))
  const data=numbers(draft.table.slice(1).flatMap(r=>r.slice(1)).join(' '))
  const lead=numbers(draft.summary),body=numbers(JSON.stringify(draft.sections))
  if([...data].filter(n=>lead.has(n)&&body.has(n)).length>=3)
   notes.push('摘要、正文、表格至少三处数字重复。正文优先解释差异来源或判定条件，保留表格中的原值。')
 }
 if(ambiguous){
  if(hasDetail||draft.tree?.callouts)notes.push('抽样与图上位置可能没有对应关系，先核实映射再做定位。')
  else notes.push('抽样与图上位置未确认对应。保留全图和独立读数，不按样本编号裁图。')
 }else if(draft.figures?.length&&!hasDetail){
  if(/连续帧|[二三四五六多2-6]帧/.test(text))notes.push('连续帧共用一张图。确认各帧边界后可拆为独立裁剪，按时刻对齐读数。')
  else if(entry?.page.tree?.zoom||entry?.page.tree?.crops||/对角.{0,12}光轴|局部窗口|局部验收/.test(text))
   notes.push('成稿没有局部窗口。看图核实位置后可用 insets 展示定性细节，不从图像估算物理量。')
 }
 if((expected.includes('plot')||p.borrow==='series')&&!tree.includes('plot')){
  notes.push(!draft.table?'已选同量纲对照，请核实原始分类读数并写入 table 或说明放弃理由。':compatibleSeries(draft.table)?'案例的原生图表未保留。可用 fit-response --plan 试排同表图，核对系列量纲。':'表含判定文字、混合单位或缺少同量纲系列，保留表格，勿强制绘图。')
 }
 return notes
}
export function compatibleSeries(t){
 if(!Array.isArray(t)||t.length<3||t.length>7||!Array.isArray(t[0]))return false
 const [h,...rows]=t
 return h.length>=2&&h.length<=4&&/^.+[（(][^()（）]+[）)]$/.test(h[0])&&
  h.slice(1).every(v=>typeof v==='string'&&v.trim()&&!/[（(％%°℃]/.test(v))&&
  rows.every(r=>Array.isArray(r)&&r.length===h.length&&r.slice(1).every(v=>/^\d{1,6}(?:\.\d{1,5})?$/.test(String(v))))
}
export function reviewPlan(plan,count,drafts){
 if(!Array.isArray(plan?.pages)||!plan.pages.length||plan.pages.length>100||count!==undefined&&plan.pages.length!==count)
  throw Error('构图计划 pages 应有 '+(count??'1–100')+' 页')
 if(drafts&&drafts.length!==plan.pages.length)throw Error('计划与成稿页数不同')
 const used=new Set()
 const pages=plan.pages.map((p,i)=>{
  const fail=s=>{throw Error('第 '+(i+1)+' 页 · '+s)}
  if(!p||typeof p!=='object'||Object.keys(p).some(k=>!['source','question','evidence','relation','choice','reason','figure','advantage','borrow','reject','insets','series'].includes(k)))fail('计划仅写证据和构图，正文留待下一步')
  for(const k of ['source','question','evidence','relation','choice','reason'])
   if(typeof p[k]!=='string'||!p[k].trim())fail('缺少 '+k)
  if(p.figure!==undefined&&(typeof p.figure!=='string'||!p.figure.trim()))fail('figure 请用原图 ID')
  if(p.insets!==undefined){
   if(!p.figure)fail('insets 须绑定已查看的主图 figure')
   try{validateTree({type:'row',children:['figure:1','text:1'],insets:p.insets},1,1,false)}catch(e){fail(e.message)}
  }
  if(p.series!==undefined&&!compatibleSeries(p.series))fail('series 需要量名（单位）及 2–6 行同量纲分类数据')
  const entry=allCases.find(c=>c.id===p.choice)
  if(!entry&&p.choice!=='custom')fail('未知案例 '+p.choice+'，自拟构图请用 custom')
  if(entry?.page.figures?.length&&!p.figure)fail('该案例需要原图 ID，缺图请改选或自拟构图')
  if(entry)used.add(entry.id)
  const candidates=selectionGuide.filter(c=>(!c.needsImage||p.figure)&&signals[c.id][1].test(p.relation+' '+p.evidence)).map(c=>c.id)
  if(entry&&(rules[entry.id]||drawingIds.includes(entry.id)||workCases.includes(entry)||entry.id==='series'))candidates.push(entry.id)
  const advice=[]
  if(entry&&candidates.length&&!candidates.includes(entry.id))advice.push('核对材料是否满足所选案例条件，可比较 '+candidates.join('、'))
  if(i>=2&&entry&&plan.pages[i-1].choice===p.choice&&plan.pages[i-2].choice===p.choice)advice.push('连续三页同一案例，复核是否需同口径呈现')
  const draft=drafts?.[i]
  let actual
  if(draft){
   const tree=signature(draft.tree)
   const part=p.borrow
   if(part&&['zoom','locate','roadmap','tracks','pipeline'].includes(part)){
    const token=part==='locate'?'callouts':part==='pipeline'?'arrow':part
    if(!tree.includes(token)&&!(part==='pipeline'&&draft.tree?.connect))advice.push('未找到计划借用的 '+part+' 组件，请核对材料或说明变化')
   }
   actual=tree||draft.layout||'auto'
   if(p.insets&&JSON.stringify(p.insets)!==JSON.stringify(draft.tree?.insets))advice.push('局部选区与读图记录不一致。核实主图、坐标和放大效果。')
   if(p.series&&JSON.stringify(p.series)!==JSON.stringify(draft.table))advice.push('图表数据与选型记录不一致。逐项核对单位、分类和原值。')
   if(drawingIds.includes(p.choice)&&!draft.tree?.drawings?.length)advice.push('所选工程图未在成稿中出现，核对是否改用了材料原图或缺少绘制依据。')
   advice.push(...designChecks(p,draft,entry))
   if(!advice.length&&entry&&!rules[entry.id]&&tree!==signature(entry.page.tree)&&
      !workVariants(entry.id).some(v=>tree===signature(v.tree)&&v.count===(draft.figures?.length||0)))
    advice.push('与计划结构有变化，核对是否为证据或空间所需')
   const refsUsed=refs(draft.source||p.source)
   for(const f of draft.figures??[]){
    const match=/^p(\d+)_(?:plate)?\d+$/.exec(f.id)
    if(match&&refsUsed.length&&!refsUsed.includes(+match[1]))advice.push('图 '+f.id+' 的原图页未列入来源，请核实并补充 PDF p.'+match[1])
   }
   if(p.figure&&!draft.figures?.some(f=>f.id===p.figure))advice.push('计划原图未在本页使用')
  }
  return {page:i+1,choice:p.choice,candidates,advice,actual}
 })
 const deck=drafts?reviewDeck(drafts):undefined
 if(deck)for(const warning of deck.issues)for(const n of warning.revise)pages[n-1].advice.push(warning.message)
 return {ok:true,selected:[...used],pages,deck}
}

// First pass: rank evidence, without seeing a template choice or a finished page.
const relations={
 roadmap:/验证|复核|方案|方法|任务|路径|处置|原因|根因|对策|异常|修正|校准|test\w*|verif\w*|validation|calibrat\w*/gi,
 tracks:/起止|工期|重叠|时段|历时|时间线|持续|阶段|排期|时间轴|区间|from .{1,24} to |between .{1,20} and |during|duration|interval/gi,
 zoom:/局部|细节|放大|面板|阴影|异常点|图像|伪影|条纹|光晕|亮斑|标记|区域|panel|inset|region|marked|zoom|artifact|triangle/gi,
 locate:/定位|结构|部件|位置|标注|分解|特征|分区|装置|detector|position|located|component/gi,
 assembly:/装配|同一底图|同图|连续标注|安装|assembly/gi,
 pipeline:/流程|步骤|过程|采集|处理|输入|输出|先后|pipeline|process|sequence/gi,
 crossing:/曲线|趋势|门槛|阈值|达标|判据|测量值|预测|要求|精度|时间序列|curve|threshold|requirement|prediction/gi,
 clusters:/散点|分布|聚类|对照组|多组|样本|spread|distribution|scatter|cluster/gi,
 riskmap:/风险矩阵|概率分级|风险等级|影响分级|risk matrix|likelihood/gi
}
function refs(s){
 const pages=new Set()
 for(const [,list] of s.matchAll(/pp?\.\s*(\d+(?:\s*[-–—]\s*\d+)?(?:\s*[,，、]\s*\d+(?:\s*[-–—]\s*\d+)?)*)/gi)){
  for(const range of list.split(/[,，、]/)){
   const [start,end=start]=range.split(/[-–—]/).map(Number)
   if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start<1||end<start||end-start>500)throw Error('来源页码区间不合理')
   for(let j=start;j<=end;j++)pages.add(j)
  }
 }
 return [...pages]
}
export function recommendCases(input,materials=[],count){
 if(!Array.isArray(input?.pages)||!input.pages.length||input.pages.length>100||count!==undefined&&count!==input.pages.length)throw Error('证据页数不符')
 const needed=new Set()
 const pages=input.pages.map((p,i)=>{
  const fail=s=>{throw Error('第 '+(i+1)+' 页 · '+s)}
  if(!p||Object.keys(p).some(k=>!['source','question','evidence','relation','figure'].includes(k)))fail('先提交证据，不要提前选择案例或写正文')
  for(const k of ['source','question','evidence','relation',...('figure' in p?['figure']:[])])
   if(typeof p[k]!=='string'||!p[k].trim())fail('缺少 '+k)
  const ids=refs(p.source)
  const source=ids.map(n=>materials[n-1]?.text??materials[n-1]??'').join(' ')
  if(materials.length&&(!ids.length||ids.some(n=>n<1||n>materials.length)))fail('请标明材料中的 PDF p.页码')
  const imageOptions=ids.flatMap(page=>(materials[page-1]?.pictures??[])
   .filter(f=>typeof f?.id==='string'&&f.id.trim())
   .map(({id,caption,panels})=>({id,page,caption,...panels?{panels}:{}})))
  const local=p.question+' '+p.evidence+' '+p.relation
  const countHits=(s,re)=>Math.min(3,new Set((s.match(re)||[]).map(x=>x.toLowerCase())).size)
  const ranked=[]
  for(const c of selectionGuide){
   const pending=c.needsImage&&!p.figure
   if(pending&&(!imageOptions.length||c.id==='assembly'||!signals[c.id][1].test(p.relation)))continue
   if(pending&&c.id==='riskmap'&&!/概率|可能性|风险矩阵/.test(local))continue
   const re=relations[c.id]
   const relation=countHits(p.relation,re),facts=countHits(local,re),context=countHits(source,re)
   const chain=(p.relation.match(/→|->|=>/g)||[]).length>=2
   let score=relation*4+facts*2+context
   if(c.id==='roadmap'){
    const branching=/路线|分支|路径|多项|各自|分别|多组|分解|根因|多种/.test(p.relation)
    if(!branching&&!(chain&&facts)&&facts<2)continue
    if(branching)score+=3
   }
   if(c.id==='assembly'&&p.figure!==input.pages[i-1]?.figure)continue
   if(c.id==='tracks'){
    const spans=local.match(/\d+(?:\.\d+)?\s*(?:年|月|周|日|天|小时|分钟|秒|ms|s)?\s*(?:至|到|[-–—~])\s*\d+(?:\.\d+)?\s*(?:年|月|周|日|天|小时|分钟|秒|ms\b|s\b)/g)||[]
    if(spans.length>=2&&/计划|阶段|历时|窗口|时间|持续|并行|调度|排期/.test(local))score+=8
    else if(!/区间|起止|时段|时间轴|时间线|排期|工期/.test(local))continue
   }
   if(!facts&&context<2&&score<4)continue
   ranked.push({id:c.id,score,when:c.when,...pending?{requiresFigure:true}:{}})
  }
  if(p.figure||imageOptions.length)for(const c of native){
   if(!rules[c.id].test(local))continue
   if(c.page.table&&!/\d/.test(p.evidence))continue
   if(c.id==='E09'&&!ranked.some(v=>v.id==='tracks'))continue
   ranked.push({id:c.id,when:c.when,score:12,...!p.figure?{requiresFigure:true}:{}})
  }
  for(const c of drawingCases){
   if(drawingRules[c.id].test(local))ranked.push({id:c.id,score:15,when:c.when})
  }
  for(const c of workCases){
   if(c.match.test(local))ranked.push({id:c.id,score:c.match.test(p.relation)?19:14,when:c.when})
  }
  const readings=p.evidence.match(/\d+(?:\.\d+)?/g)||[]
  if(new Set(readings).size>=2&&/对比|对照|不同|各级|各组|比较|分布|测量|预测|分档|变化|增减|余量|趋势|基线|实测/.test(local))
   ranked.push({id:'series',score:9,when:series.when})
  const candidates=ranked.sort((a,b)=>b.score-a.score).slice(0,3)
  for(const c of candidates)needed.add(c.id)
  const actions=[]
  for(const c of candidates.filter(c=>drawingIds.includes(c.id)))actions.push(c.id+' · '+familyFor(c.id).draw+' '+familyFor(c.id).guard+' 示例为虚构数据，请按原材料重绘。')
  for(const c of workCases)if(candidates.some(v=>v.id===c.id)){
   actions.push(c.id+' · '+c.when+'。'+c.avoid+'。查 references/work.md 和 examples/gallery/work.mjs 的 '+c.id+'()，替换示例数据并重绘。')
   const variants=workVariants(c.id)
   if(c.id==='W09')actions.push('W09 可用 work-draft 生成纵向里程碑，按节点逐项核对日期、交付物和责任。')
   else if(variants.length){
    candidates.find(v=>v.id===c.id).variants=variants
    actions.push('原图与台账核对可用 workEvidence，按已核实的图片数 count 选树，配一张表和两个小节。完整稿见 examples/gallery/work-images.mjs。图号失配时回查，不可删图绕过。')
   }
  }
  for(const ref of related(local)){
   const f=familyFor(ref.id)
   const tip=f.name+' · '+f.read+' '+f.guard
   if(!actions.includes(tip))actions.push(tip)
  }
  if(imageOptions.some(f=>f.panels))actions.push('合图 panels 给出分图边界。先看全图和分图，再按图题选独立 ID，比较时可共用一栏解释。分图边界不是局部特征坐标。')
  if(candidates.some(c=>c.id==='zoom'))actions.push('实际打开原图和网格，核对两个可见细节。可用 insets 保留全图与局部窗。无法确认位置时保留原图。')
  if(candidates.some(c=>c.id==='locate'))actions.push('核对可见部件，尝试 callouts 将位置连到职责。与图无直接对应的段落用 null。')
  if(candidates.some(c=>c.id==='series'))actions.push('逐项核对同量纲分类数据，合适时将原值写到页级 table，tree 用 plot。另有原图时可分成图、原生图表、解释三块。')
  return {page:i+1,...actions.length?{actions}:{},materialPages:ids,...imageOptions.length?{imageOptions}:{},candidates,inspiration:related(local)}
 })
 return {ok:true,evidence:input.pages,pages,examples:allCases.filter(c=>needed.has(c.id))}
}
export function chooseCases(packet,choices){
 if(!Array.isArray(choices?.pages)||choices.pages.length!==packet.pages.length)throw Error('选择页数须与证据一致')
 const pages=packet.pages.map(({page,candidates,imageOptions},i)=>{
  const fail=s=>{throw Error('第 '+page+' 页 · '+s)}
  const d=choices.pages[i]
  if(!d||typeof d.reason!=='string'||d.reason.trim().length<6)fail('请说明选择理由和具体布局')
  if(d.choice==='custom'){
   const required=candidates.length?candidates.map(c=>c.id):['none']
   for(const id of required){
    const why=d.reject?.[id]
    if(typeof why!=='string'||why.trim().length<8||why.trim()===d.reason.trim())fail('custom 需在 reject.'+id+' 中说明具体不适用原因')
   }
   if(typeof d.advantage!=='string'||d.advantage.trim().length<8||[d.reason,...Object.values(d.reject)].some(s=>typeof s==='string'&&s.trim()===d.advantage.trim()))fail('custom 需用 advantage 独立说明相对候选的视觉优势和邻页区别，至少8字')
  }else if(!candidates.some(c=>c.id===d.choice))fail('请选择已返回完整示例的候选，或说明 custom 理由')
  if(d.borrow!==undefined&&!candidates.some(c=>c.id===d.borrow))fail('borrow 填局部借用的候选 ID')
  const original=packet.evidence[i].figure
  if(d.figure!==undefined&&d.figure!==original&&!imageOptions?.some(f=>f.id===d.figure))fail('请核实图号，补充图源页后重新推荐')
  if(original&&d.figure!==undefined&&d.figure!==original)fail('更换主图须更新证据并重新推荐')
  const figure=original??d.figure
  if(!figure&&candidates.some(c=>c.requiresFigure&&[d.choice,d.borrow].includes(c.id)))fail('先看原图，再在 choices 中填写已核实的 figure')
  return {...packet.evidence[i],...figure?{figure}:{},...d.insets!==undefined?{insets:d.insets}:{},...d.series!==undefined?{series:d.series}:{},choice:d.choice,reason:d.reason,...(d.choice==='custom'?{advantage:d.advantage,reject:d.reject}:{}),...(d.borrow?{borrow:d.borrow}:{})}
 })
 reviewPlan({pages},pages.length)
 return {pages}
}

// Evaluate the complete draft across import batches. Keep evidence order;
// annotations of the same source may deliberately preserve a common frame.
export function reviewDeck(drafts){
 const patterns=new Map(),issues=[],advice=[]
 const headings=new Map()
 for(const [i,page] of drafts.entries()){
  for(const h of new Set((page.sections||[]).map(s=>s.heading?.trim()).filter(Boolean))){
   if(!headings.has(h))headings.set(h,[])
   headings.get(h).push(i+1)
  }
 }
 for(const [heading,used] of headings){
  if(used.length>=Math.max(4,Math.ceil(drafts.length*.6)))
   advice.push('“'+heading+'”重复 '+used.length+' 页（'+used.join('/')+'）。检查是否把同一报告提纲套到每页。优先按对象、差异或测点组织，保留影响判断的限制；统一对照栏目可保留。')
 }
 const limit=Math.max(3,Math.ceil(drafts.length*.2))
 const sides=[],simple=[],artTables=[]
 for(const [i,p] of drafts.entries()){
  const t=p.tree
  // A decision strip above or below a dominant split does not change the main comparison.
  const main=t?.type==='column'&&t.children.length===2&&t.children.some(v=>typeof v==='string'&&v.startsWith('strip:'))
   ?t.children.find((v,k)=>v?.type==='row'&&t.ratio?.[k]>=65):t
  if(main?.type==='row'&&main.children.length===2&&main.children.some(v=>typeof v==='string'&&v.startsWith('art:'))&&
   main.children.some(v=>v==='table'||v?.type==='column'&&v.children.includes('table')))artTables.push(i+1)
  const key=signature(t)||[p.layout||'auto',p.sections?.length,p.figures?.length||0,!!p.table].join(':')
  if(!patterns.has(key))patterns.set(key,[])
  patterns.get(key).push(i+1)
  const side=t?.type==='row'&&t.children.length===2?t.children.findIndex(v=>typeof v==='string'&&v.startsWith('figure:')):-1
  sides.push(side)
  if(side>=0&&!t.insets&&!t.zoom&&!t.callouts&&!t.crops&&!p.table&&p.figures?.length===1)simple.push(i+1)
  if(side>=0&&i>=3&&sides.slice(-4).every(s=>s===side)&&sides[i-4]!==side)
   advice.push('第 '+(i-2)+'–'+(i+1)+' 页主图持续在'+(side?'右':'左')+'侧，可尝试图表联合、位置标注或上下分区。联读同一原图可保持一致')
 }
 if(simple.length>=Math.max(4,Math.ceil(drafts.length*.35)))
  advice.push('第 '+simple.join('/')+' 页都是单图配侧栏，左右翻转后仍然相似。优先试排主图与解释并排、下方跨栏对照，或经核实的定位与细节窗。')
 if(artTables.length>=Math.max(4,Math.ceil(drafts.length*.5)))
  advice.push('第 '+artTables.join('/')+' 页都用绘图配侧表。镜像换边仍然相似。可试上下流程对照或整宽里程碑，检查主图与表格是否重复。')
 for(const [pattern,pages] of patterns){
  const revise=[]
  let run=0,kept=0,last=0
  for(const n of pages){
   const p=drafts[n-1],prev=drafts[n-2]
   if((p.tree?.zoom||p.tree?.callouts)&&p.figures?.[0]?.id&&p.figures[0].id===prev?.figures?.[0]?.id&&signature(prev.tree)===pattern&&
     JSON.stringify(p.tree.zoom||p.tree.callouts)!==JSON.stringify(prev.tree.zoom||prev.tree.callouts))continue
   run=n===last+1?run+1:1
   if(run>=3||kept>=limit){revise.push(n);run=0}
   else kept++
   last=n
  }
  if(revise.length)issues.push({pattern,pages,revise,message:'第 '+pages.join('/')+' 页构图重复。优先重排 '+revise.join('/')+' 页。保留图与事实，按材料选对照表、部分引线、全图加放大窗、路径或上下组合。只改比例、换序号无效。'})
 }
 return {ok:!issues.length,limit,distinct:patterns.size,issues,advice}
}
