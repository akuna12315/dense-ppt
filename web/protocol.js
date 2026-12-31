// Dense-PPT 0.5. The flow language is a data-only subset, never executable HTML.
export function parseFlow(src){
 const lines=src.trim().replace(/\r/g,'').split('\n').map((s,i)=>({s:s.trim(),i:i+1})).filter(l=>l.s&&!l.s.startsWith('%%'))
 const raw=lines.flatMap(({s,i})=>s.split(';').map(t=>({s:t.trim(),i}))).filter(l=>l.s)
 const h=raw.shift()?.s.match(/^(?:flowchart|graph)\s+(LR|TD|TB|RL|BT)$/i)
 if(!h)throw Error('首行应为 flowchart LR 或 flowchart TD 等方向声明')
 const nodes=new Map(),edges=[]
 for(const {s,i} of raw){
  const fail=msg=>{throw Error('Mermaid 第 '+i+' 行：'+msg)}
  let tail=s
  function node(){
   const m=tail.match(/^([\p{L}_0-9][\p{L}_0-9]*)(?:\s*(\[([^\]]+)\]|\{([^}]+)\}|\(\(([^)]+)\)\)|\(([^)]+)\)))?/u)
   if(!m)fail('需要节点编号，示例 A[采集信号]')
   tail=tail.slice(m[0].length).trim()
   const id=m[1],name=(m[3]||m[4]||m[5]||m[6]||id).trim().replace(/^"(.*)"$/,'$1').replace(/<br\s*\/?>/gi,'\n')
   if(!name||/[<>]/.test(name)||name.length>54)fail('请精简节点文字，不能包含 HTML')
   if(m[2]||!nodes.has(id))nodes.set(id,{id,name,shape:m[4]?'diamond':m[5]?'ellipse':m[6]?'roundRect':'rect'})
   return id
  }
  let from=node()
  while(tail){
   const m=tail.match(/^(-->|-\.->|---)(?:\s*\|([^|]+)\|)?\s*/)||tail.match(/^(--)\s+(.+?)\s+-->\s*/)
   if(!m)fail('暂不支持此语法：'+tail.slice(0,30))
   tail=tail.slice(m[0].length)
   const to=node(),label=(m[2]||'').trim().replace(/^"(.*)"$/,'$1')
   if(from===to||label.length>10)fail('不支持自环或超过十字的连线标签')
   if(edges.some(e=>e.from===from&&e.to===to))fail('两节点之间有重复连线')
   edges.push({from,to,label,dashed:m[1]==='-.->',arrow:m[1]!=='---'})
   from=to
  }
 }
 if(nodes.size<2||!edges.length||nodes.size>16||edges.length>24)throw Error('一页需要 2–16 个节点和 1–24 条连线')
 return {dir:h[1].toUpperCase(),nodes:[...nodes.values()],edges}
}
function single(value,field){
 if(typeof value!=='string'||!value.trim()||/[\r\n]/.test(value))throw Error(field+' 应为非空单行文字')
 return value.trim()
}
// Registry shared by the editor, protocol checks, agent documentation and planner.
export const components={
 auto:['自动布局',1,0,'先看内容关系，再试排。已有表格、原图和流程图优先保留。'],
 compose:['组合布局',1,6,'tree 递归分区，art 绘制工程图，figure 使用原图，plot/table 呈现读数，文字解释关键关系。'],
 parallel:['并列分栏',2,4,'适合独立要点或同维度对比，不画顺序箭头。'],
 cards:['并列卡片',2,4,'适合多项概念定义。各节按同一顺序说明，公式放在底部。'],
 process:['步骤流程',2,4,'前一步的输出供后一步使用。存在分支时改用流程图。'],
 cause:['因果关系',2,4,'原文有明确因果依据时使用。不将相关性画成因果。'],
 grid:['四宫格',4,4,'四个相对独立且篇幅接近的文字模块。'],
 layers:['分层架构',3,5,'系统层级和职责自上而下排列。只用文字小节。'],
 timeline:['时间轴',3,5,'按原文时间顺序排列。阶段间距不表示持续时间。'],
 flow:['分支流程图',0,3,'需要 mermaid 字符串，可附至多三个解释小节。'],
 comparison:['数据对比',1,0,'需要 table。首行是表头，后接 1–4 行数据、1–3 个系列。'],
 paired:['双栏证据',2,2,'每节各放一张表，或各放一幅图。两侧证据类型一致。']
}
export function componentHelp(key){
 const [name,min,max,why]=components[key]
 const count=max===min?min:max?min+'–'+max:'至少 '+min
 return name+' · '+count+' 个小节。'+why
}
export function componentSample(key){
 if(key==='compose')return {layout:key,title:'复核发现两条缺失记录',summary:'批次甲的缺失项均需回查原始记录。',sections:[
  {heading:'2 条',points:['批次甲尚未补齐的记录数。']},
  {heading:'核对范围',points:['检查全部必填字段，按编号记录缺失项。']},
  {heading:'复核步骤',points:['查阅原始记录。','登记补录依据。']}],
  tree:{type:'row',ratio:[2,3],children:['metric:1',{type:'column',children:['text:2','steps:3']}]}}
 const base=['准备材料','核对记录','复核结果','归档报告']
 const h={layers:['报告层','判读层','数据层'],timeline:['第一阶段','第二阶段','第三阶段'],cause:['采样间隔增大','短时变化漏采','峰值估计偏低'],cards:['完整性','一致性','可追溯性'],parallel:['完整性','一致性','可追溯性'],flow:['复核依据'],comparison:['统计口径'],paired:['批次甲','批次乙']}[key]||base
 const body={
 完整性:'检查必填字段，列出缺少的记录。',一致性:'核查同一项目的单位和取值口径。',可追溯性:'保留原始文件编号和采集时间。',
 报告层:'汇总复核结果，列出未决项目。',判读层:'逐项比对观测值和适用判据。',数据层:'保存原始记录及其版本号。',
 第一阶段:'确定复核项目范围，冻结资料版本。',第二阶段:'核对数据，登记缺失项。',第三阶段:'汇总复核结果，归档证据。',
 采样间隔增大:'相邻采样点之间的时间变长。',短时变化漏采:'短脉冲可能完全落在相邻采样点之间。',峰值估计偏低:'仅依据观测样本计算的最大值可能低于真实峰值。',
 准备材料:'确认复核范围，整理原始记录与判据。',核对记录:'按项目编号检查对应数据和判据。',复核结果:'对存在分歧的记录进行交叉检查。',归档报告:'将结论与证据索引一同保存。',
 复核依据:'必填字段齐全后再进入复核。',统计口径:'示例数据按批次统计，单位为条。',批次甲:'甲批次仍有两条缺失记录。',批次乙:'乙批次仍有一条缺失记录。'}
 const page={layout:key,title:key==='cause'?'采样间隔影响峰值估计':key==='grid'?'记录复核要素':'记录复核',summary:({cause:'间隔过长时，采样可能遗漏短脉冲。',comparison:'示例中，乙批次缺失的记录更少。',paired:'示例中，两个批次均有记录缺失。',layers:'报告结论通过判据关联到原始数据。',flow:'缺失记录先补齐，完整记录进入复核。',timeline:'复核计划分为准备、检查和归档三个阶段。',cards:'从完整性、一致性和可追溯性三个方面核对记录。',parallel:'从完整性、一致性和可追溯性三个方面核对记录。'})[key]||'每项复核结论均保留对应的原始记录。',sections:h.map((heading,i)=>({heading,points:[body[heading],...(key==='cards'?[['记录缺失项对应的编号。','统一单位后再比较数值。','从结论回查到原始记录。'][i]]:[])]}))}
 if(key==='comparison')page.table=[['记录数（条）','甲','乙'],['完整',18,19],['缺失',2,1]]
 if(key==='paired')page.sections.forEach((s,i)=>s.table=[['状态','条数'],['完整',18+i],['缺失',2-i]])
 if(key==='flow')page.mermaid='flowchart LR\nA[检查记录] --> B{完整？}\nB -->|是| C[进入复核]\nB -->|否| D[补齐记录]'
 return page
}
// Index references keep content editable in the existing source editor.
export function validateTree(tree,count,pictures,table){
 const used=new Set()
 const drawings=tree?.drawings??[]
 if(!Array.isArray(drawings)||drawings.length>4)throw Error('drawings 最多 4 幅')
 drawings.forEach(drawingParts)
 let plot=false,tableView=''
 if(tree?.insets!==undefined){
  if(pictures!==1||tree.zoom||tree.callouts||tree.crops||!Array.isArray(tree.insets)||tree.insets.length<2||tree.insets.length>3)
   throw Error('insets 需要一张全图、2–3 个已核对的局部，与 zoom、callouts、crops 互斥')
  const prior=[]
  for(const item of tree.insets){
   const r=item?.rect
   if(!Array.isArray(r)||r.length!==4||r.some(v=>!Number.isFinite(v)||v<0)||r[2]<3||r[3]<3||
     r[0]+r[2]>100||r[1]+r[3]>100||typeof item.label!=='string'||!item.label.trim()||
     item.label.length>8||/[<>\r\n]/.test(item.label)||Object.keys(item).some(k=>!['label','rect'].includes(k)))
     throw Error('insets 逐项填写 label（1–8 字）和图内百分比 rect [左,上,宽,高]')
   if(prior.some(a=>r[0]<a[0]+a[2]&&a[0]<r[0]+r[2]&&r[1]<a[1]+a[3]&&a[1]<r[1]+r[3]))
    throw Error('insets 局部窗口不得相互覆盖')
   prior.push(r)
  }
 }
 if(tree?.crops!==undefined){
  if(!pictures||!Array.isArray(tree.crops)||tree.crops.length!==pictures||tree.zoom||tree.callouts)
   throw Error('crops 与原图逐一对应，不能同时使用 zoom 或 callouts')
  for(const rect of tree.crops){
   if(rect===null)continue
   if(!Array.isArray(rect)||rect.length!==4||rect.some(v=>!Number.isFinite(v)||v<0)||
    rect[2]<3||rect[3]<3||rect[0]+rect[2]>100||rect[1]+rect[3]>100)
    throw Error('crops 使用图内 [左,上,宽,高] 百分比，宽高至少 3%')
  }
 }
 function visit(node,path,depth){
  const fail=msg=>{throw Error(path+' · '+msg)}
  if(typeof node==='string'){
   if(/^art:[1-4]$/.test(node)){
    if(+node.slice(4)>drawings.length||used.has(node))fail('绘图编号缺失或重复 '+node)
    used.add(node);return
   }
   if(node==='plot'){
    if(!table||plot)fail('plot 需要页级数据表且限一次')
    plot=true
    return
   }
   const m=/^(text|card|metric|steps|strip|figure):([1-6])$/.exec(node)
   const ref=m?(m[1]==='figure'?'figure':'section')+m[2]:'table'
   if(!m&&!['table','bars','roadmap','tracks'].includes(node))fail('组件应为 text:1、card:1、metric:1、strip:1、steps:1、figure:1、table、bars、roadmap 或 tracks')
   if(m?+m[2]>(m[1]==='figure'?pictures:count):!table)fail('找不到 '+node)
   if(ref==='table')tableView=node
   if(used.has(ref))fail('重复引用 '+node)
   used.add(ref)
   return
  }
  if(depth>=3)fail('最多嵌套三层容器')
  if(!node||!['row','column'].includes(node.type)||Object.keys(node).some(k=>!['type','children','ratio','frame','align','callouts','zoom','connect',...(depth?[]:['crops','bands','insets','drawings'])].includes(k)))fail('需要 row 或 column，使用 type、children、ratio、frame、align、callouts、connect')
  for(const k of ['frame','align','bands'])if(k in node&&typeof node[k]!=='boolean')fail(k+' 必须为布尔值')
  const {children,ratio}=node
  if(!Array.isArray(children)||children.length<2||children.length>4&&!(node.type==='row'&&children.length<=6&&children.every(v=>typeof v==='string'&&v.startsWith('figure:'))))fail('需要 2–4 个子项，纯图片行最多 6 项')
  if('connect' in node&&(node.type!=='row'||node.connect!=='arrow'))fail('connect 仅支持 row 的 arrow')
  if('callouts' in node||'zoom' in node){
   const [pic,notes]=children,pts=node.callouts??node.zoom
   if(depth||node.type!=='row'||children.length!==2||pic!=='figure:1'||notes?.type!=='column'||node.connect||
      !Array.isArray(notes.children)||!notes.children.every(c=>typeof c==='string'&&/^(text|card):[1-6]$/.test(c)))
    fail('callouts 需要根 row，左侧 figure:1，右侧 column 仅含 text 或 card')
   if(!Array.isArray(pts)||pts.length!==notes.children.length)fail('callouts 每个解读小节对应一个 [横向百分比,纵向百分比]')
   const active=pts.filter(p=>p!==null)
   if(!active.length)fail('callouts/zoom 至少保留一处有效定位')
   if('zoom' in node){
    if('callouts' in node||!Array.isArray(node.zoom)||pts.length>3)fail('zoom 支持 2–3 个局部框，与 callouts 互斥')
    active.forEach((p,i)=>{
     if(!Array.isArray(p)||p.length!==4||p.some(v=>!Number.isFinite(v)||v<0)||p[2]<3||p[3]<3||p[0]+p[2]>100||p[1]+p[3]>100)
      fail('zoom['+i+'] 请给原图内的 [左,上,宽,高] 百分数，宽高至少 3%')
     if(i&&p[1]<active[i-1][1]+active[i-1][3])fail('zoom 请从上至下排列互不相叠的区域')
    })
   }else active.forEach((p,i)=>{
    if(!Array.isArray(p)||p.length!==2||p.some(v=>!Number.isFinite(v)||v<0||v>100))fail('callouts['+i+'] 需要两个 0–100 的百分数')
    if(i&&p[1]<=active[i-1][1])fail('callouts 原图定位点请按从上到下顺序排列')
   })
  }
  if(ratio!==undefined&&(!Array.isArray(ratio)||ratio.length!==children.length||ratio.some(v=>!Number.isFinite(v)||v<=0||v>100)))fail('ratio 请为每个子项指定 0 到 100 之间的正数')
  children.forEach((child,i)=>visit(child,path+'.children['+i+']',depth+1))
 }
 visit(tree,'tree',0)
 if(plot&&tableView&&tableView!=='table')throw Error('plot 仅可与原始 table 共用数据')
 if(!count||count>6||pictures>6||used.size!==count+pictures+drawings.length+Number(table&&(!plot||used.has('table'))))throw Error('tree 必须恰好引用所有小节、图片及表格，最多 6 节、6 图')
}
function checkPage(p,strict){
 if(!p||typeof p!=='object'||Array.isArray(p))throw Error('页面应为对象')
 if('markdown' in p){
  if(typeof p.markdown!=='string'||!p.markdown.trim()||/^---\s*$/m.test(p.markdown))throw Error('markdown 应只包含一页')
  if(strict&&Object.keys(p).length>1)throw Error('markdown 不能与结构化字段混用')
  return
 }
 const key=p.layout||p.mode||'auto'
 if(typeof key!=='string'||!Object.hasOwn(components,key))throw Error('未知版式 '+key)
 if(strict){
  const extra=Object.keys(p).filter(k=>!'title summary layout mode tree sections mermaid table figures legend analysis source'.split(' ').includes(k))
  if(extra.length)throw Error('未知页面字段 '+extra.join('、'))
  if(p.layout&&p.mode&&p.layout!==p.mode)throw Error('layout 与 mode 冲突')
 }
 if(p.mermaid&&key!=='flow'&&key!=='auto'&&key!=='process')throw Error('流程图请使用 flow')
 if(key==='flow'&&!p.mermaid)throw Error('flow 缺少 mermaid')
 const sections=p.sections??[]
 if(!Array.isArray(sections))throw Error('sections 应为数组')
 const [name,min,max]=components[p.mermaid?'flow':key]
 if(strict&&(sections.length<min||max&&sections.length>max))throw Error(componentHelp(p.mermaid?'flow':key))
 if(key==='compose'){
  if(p.analysis?.length||p.legend||p.mermaid||sections.some(s=>s.formula||s.figures?.length||s.table))throw Error('compose 仅使用文字小节、页级 figures 和 table')
  validateTree(p.tree,sections.length,p.figures?.length||0,!!p.table)
 }else if('tree' in p)throw Error('tree 需要 layout:compose')
 if(key==='comparison'&&!p.table)throw Error('数据对比需要 table，含表头和数据行')
 if(p.analysis!=null&&!Array.isArray(p.analysis))throw Error('analysis 应为字符串数组')
 for(const [i,s] of sections.entries()){
  const prefix='sections['+i+']'
  if(!s||typeof s!=='object'||!Array.isArray(s.points)||!s.points.length)throw Error(prefix+'.points 需要非空数组')
  if(strict&&Object.keys(s).some(k=>!['heading','points','formula','figures','table'].includes(k)))throw Error(prefix+' 含未知字段')
  for(const [j,v] of s.points.entries()){
   if(typeof v==='string')continue
   if(strict&&v&&Object.keys(v).some(k=>!['text','emphasis','bullet'].includes(k)))throw Error(prefix+'.points['+j+'] 含未知字段')
   if(!v||typeof v.text!=='string'||v.emphasis!==undefined&&!Array.isArray(v.emphasis))throw Error(prefix+'.points['+j+'] 需要 text 和可选的 emphasis 数组')
  }
 }
 for(const s of [p,...sections]){
  if(s.figures!=null&&!Array.isArray(s.figures))throw Error('figures 应为数组')
  if(s.table!=null&&(!Array.isArray(s.table)||!s.table.every(r=>Array.isArray(r)&&r.every(c=>['number','string'].includes(typeof c)))))throw Error('table 应为二维数组，单元格只接受文字或数字')
 }
 if(strict){
  if(p.sections?.some(s=>s.formula)&&['grid','timeline','layers'].includes(key))throw Error(name+' 仅支持文字小节，请使用 cards 放置公式')
  if(!p.mermaid&&!p.summary)throw Error('缺少一句话结论 summary')
  if(key==='paired'&&(p.table||p.figures?.length))throw Error('双栏图表请分别写入两个小节')
  if(key!=='paired'&&sections.some(s=>s.table))throw Error('小节内的表格需要 paired，普通表格请写在页面级 table')
  if(p.table&&!['auto','comparison','compose'].includes(key))throw Error(name+' 与表格冲突，请改为 comparison')
  if(p.mermaid&&sections.length>3)throw Error('流程图最多三个说明小节')
 }
}

export function documentText(input){
 const str=input.trim().replace(/^\uFEFF/,'')
 if(/^(?:flowchart|graph)\s+/i.test(str))return '# 流程图\n```mermaid\n'+str+'\n```'
 if(!str.startsWith('{'))return str
 const doc=JSON.parse(str)
 if(doc.version!=null&&!/^0\.(?:5|6|7)(?:\.\d+)?$/.test(String(doc.version)))throw Error('页面协议版本不支持，请使用 0.7.3')
 const strict=doc.version==='0.7.3'
 if(strict){
  const extra=Object.keys(doc).filter(k=>!['version','theme','pages','assets'].includes(k))
  if(extra.length)throw Error('未知文档字段 '+extra.join('、'))
  if(doc.assets!==undefined&&(!doc.assets||Array.isArray(doc.assets)||typeof doc.assets!=='object'))throw Error('assets 应为图片字典')
 }
 if(!Array.isArray(doc.pages)||!doc.pages.length||doc.pages.length>100)throw Error('JSON 需要 pages 数组，含 1–100 页')
 const pages=doc.pages.map((p,i)=>{
  try{
   checkPage(p,strict)
   if(p.markdown)return p.markdown.trim()
   const layout=p.layout||p.mode||'auto'
   const out=['# '+single(p.title,'title')]
   if(p.summary)out.push('> '+single(p.summary,'summary'))
   if(['process','parallel','cause','grid','layers','timeline'].includes(layout))out.push('<!-- layout:'+layout+' -->')
   if(layout==='compose')out.push('<!-- compose '+JSON.stringify(p.tree)+' -->')
   if(layout==='cards')out.push('<!-- layout:parallel -->')
   if(['paired','cards'].includes(layout))out.push('<!-- '+layout+' -->')
   if(p.mermaid||layout==='flow'){
    if(typeof p.mermaid!=='string'||p.mermaid.includes('```'))throw Error('mermaid 需要不含代码围栏的流程图字符串')
    parseFlow(p.mermaid);out.push('```mermaid',p.mermaid.trim(),'```')
   }
   function media(obj){
    if(obj.table){
     if(!Array.isArray(obj.table)||obj.table.length<2)throw Error('table 需要表头和数据行')
     obj.table.forEach(row=>{
      if(!Array.isArray(row)||row.length!==obj.table[0].length||row.some(c=>/[|\n\r]/.test(String(c))))throw Error('表格字段不规范')
      out.push('| '+row.join(' | ')+' |')
     })
    }
    for(const f of obj.figures||[]){
     if(!/^[\w-]+$/.test(f.id)||/[\[\]]/.test(String(f.caption).replace(/\[[^\[\]\r\n]+\](?!\()/g,'')))throw Error('图片标识或图题有误')
     out.push('!['+single(f.caption,'caption')+']('+f.id+')')
    }
   }
   for(const s of p.sections||[]){
    out.push('## '+single(s.heading,'heading'))
    if(s.formula)out.push('= '+single(s.formula,'formula'))
    media(s)
    for(const v of s.points||[]){
     const symbol=typeof v==='string'?'':v.bullet||''
     if(symbol&&!/^[•◆▪■□✓➢·]$/.test(symbol))throw Error('项目符号无效')
     let t=single(typeof v==='string'?v:v.text,'point')
     for(const word of v.emphasis||[]){
      if(!word||!t.includes(word))throw Error('强调词不在正文中：'+word)
      t=t.replace(word,()=> '**'+word+'**')
     }
     out.push('- '+(symbol?symbol+' ':'')+t)
    }
   }
   media(p)
   if(p.legend)out.push('% '+single(p.legend,'legend'))
   for(const t of p.analysis||[])out.push('+ '+single(t,'analysis'))
   if(p.source)out.push('@ '+single(p.source,'source'))
   return out.join('\n')
  }catch(e){throw Error('JSON 第 '+(i+1)+' 页 · '+e.message)}
 })
 const assets=Object.entries(doc.assets||{}).map(([k,v])=>{
  if(!/^[\w-]+$/.test(k)||!/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(v))throw Error('图片须为内嵌 PNG')
  return '['+k+']: '+v
 })
 if(doc.theme!==undefined)themeData(doc.theme)
 return (doc.theme?'<!-- theme:'+doc.theme+' -->\n':'')+pages.join('\n---\n')+'\n'+assets.join('\n')
}
export function pageDocument(input){
 if(input.trim().startsWith('{')){documentText(input);return JSON.parse(input)}
 const assets={}
 const {theme,body}=splitTheme(documentText(input))
 const raw=body.replace(/^\[([\w-]+)\]: (data:image\/png;base64,[A-Za-z0-9+/=]+)\r?$/gm,(_,k,v)=>{assets[k]=v;return ''})
 const pages=raw.trim().split(/^---\s*$/m).map(text=>{
  const markdown=text.trim(),p={sections:[]}
  const block=markdown.match(/^```mermaid\s*\n([\s\S]*?)\n```/m)
  if(block){p.mermaid=block[1];p.layout='flow'}
  for(const line of markdown.replace(block?.[0]||'','').split('\n').map(t=>t.trim()).filter(Boolean)){
   if(line.startsWith('# '))p.title=line.slice(2)
   else if(line.startsWith('<!-- compose ')){p.layout='compose';p.tree=JSON.parse(line.slice(13,-4))}
   else if(line.startsWith('> '))p.summary=line.slice(2)
   else if(line.startsWith('## '))p.sections.push({heading:line.slice(3),points:[]})
   else if(line.startsWith('- ')&&p.sections.length)p.sections.at(-1).points.push(line.slice(2))
   else if(line.startsWith('@ '))p.source=line.slice(2)
   else if(/^<!-- layout:\w+ -->$/.test(line))p.layout=line.split(':')[1].split(' ')[0]
   else return {markdown}
  }
  return p.title?p:{markdown}
 })
 return {version:'0.7',...(theme?{theme}:{}),pages,assets}
}

export function flowGeometry(src,rect,wrap){
 const {dir,nodes,edges}=parseFlow(src),horizontal=['LR','RL'].includes(dir),rev=['RL','BT'].includes(dir)
 const byId=new Map(nodes.map(n=>[n.id,n]))
 const outgoing=n=>edges.filter(e=>e.from===n.id)
 const incoming=n=>edges.filter(e=>e.to===n.id)
 const order=[]
 function visit(n){
  if(n.visited)return
  n.visited=true;n.active=true
  for(const e of outgoing(n)){
   const next=byId.get(e.to)
   if(next.active)e.back=true
   else visit(next)
  }
  n.active=false;order.unshift(n)
 }
 nodes.filter(n=>!incoming(n).length).forEach(visit);nodes.forEach(visit)
 for(const n of order)n.level=Math.max(0,...incoming(n).filter(e=>!e.back).map(e=>byId.get(e.from).level+1))
 const levels=Array.from({length:1+Math.max(...nodes.map(n=>n.level))},(_,i)=>nodes.filter(n=>n.level===i))
 const jump=edges.filter(e=>byId.get(e.to).level-byId.get(e.from).level!==1)
 const W=horizontal?rect.w:rect.h,H=horizontal?rect.h:rect.w
 const lane=horizontal?33:64,avail=H-lane*jump.length
 const gap=horizontal?Math.max(47,...edges.map(e=>e.label.length*13+22)):Math.max(26,edges.some(e=>e.label)?36:26)
 const width=Math.min(horizontal?190:70,(W-gap*(levels.length-1))/levels.length)
 const step=levels.length===1?0:(W-width)/(levels.length-1)
 const maxCount=Math.max(...levels.map(l=>l.length))
 const height=Math.min(horizontal?80:jump.length?175:205,(avail-15*(maxCount-1))/maxCount)
 if(width<(horizontal?63:31)||height<(horizontal?34:72))throw Error('流程过密，请减少节点、缩短分支标签或更换方向')
 const point=(a,b)=>[rect.x+(horizontal?(rev?W-a:a):b),rect.y+(horizontal?b:(rev?W-a:a))]
 for(const [i,level] of levels.entries())for(const [j,n] of level.entries()){
  n.a=width/2+i*step;n.b=avail*(j+.5)/level.length
  const [cx,cy]=point(n.a,n.b)
  n.w=horizontal?width:height;n.h=horizontal?height:width
  n.x=cx-n.w/2;n.y=cy-n.h/2
  const diamond=n.shape==='diamond'
  n.kind='flowNode';n.key=n.id
  n.color=diamond?'FFF1D7':i===0?'173D5B':i===levels.length-1?'00766F':i%2?'E1F2F0':'E6EEF8'
  n.ink=diamond?'764200':n.color.startsWith('E')?'153B52':'FFFFFF'
  n.stroke=diamond?'C1842F':n.color.startsWith('E')?'579493':n.color
  for(const size of [18,17,16,15,14,13,12]){
   try{
    const rows=n.name.split('\n').flatMap(t=>wrap(t,diamond?n.w*.62:n.w-13,size))
    if(rows.length*size*1.18<=n.h*(diamond?.65:.94)){n.rows=rows;n.size=size;break}
   }catch{}
  }
  if(!n.rows)throw Error('请精简流程节点「'+n.name+'」或改变方向')
 }
 const tags=[],links=[]
 for(const [i,e] of edges.entries()){
  const a=byId.get(e.from),b=byId.get(e.to),k=jump.indexOf(e)
  let pts,tx,ty
  if(k!==-1){
   const outer=avail+lane*(k+.56)
   pts=[point(a.a,a.b+height/2),point(a.a,outer),point(b.a,outer),point(b.a,b.b+height/2)]
   ;[tx,ty]=point((a.a+b.a)/2,outer)
   if(horizontal)ty-=11;else tx+=18
  }else{
   const start=a.a+width/2,end=b.a-width/2
   const diverge=outgoing(a).length>1
   const mid=start+(end-start)*(diverge?.28:.72)
   pts=[point(start,a.b),point(mid,a.b),point(mid,b.b),point(end,b.b)]
   if(a.b===b.b)pts=[pts[0],pts[3]]
   ;[tx,ty]=point((start+end)/2,diverge?b.b:a.b)
   if(horizontal)ty+=b.b>a.b?13:-13;else tx+=(b.b<a.b?-1:1)*(e.label.length*6+8)
  }
  const fromIdx=k>=0?(horizontal?2:3):horizontal?(rev?1:3):(rev?0:2)
  const toIdx=k>=0?fromIdx:(fromIdx+2)%4
  links.push({...e,kind:'flowEdge',id:'连线'+i,pts,fromIdx,toIdx,color:e.dashed?'8D6326':'307875'})
  if(e.label){
   const w=e.label.length*12+6
   const tag={kind:'flowTag',id:'分支'+i,text:e.label,color:'204965',x:tx-w/2,y:ty-9,w,h:18}
   if(tag.x<rect.x||tag.x+w>rect.x+rect.w||tag.y<rect.y-3||tag.y+18>rect.y+rect.h+3)throw Error('分支标签过长或超出边界，请精简')
   tags.push(tag)
  }
 }
 for(const [i,t] of tags.entries()){
  if([...nodes,...tags.slice(0,i)].some(b=>t.x<b.x+b.w&&b.x<t.x+t.w&&t.y<b.y+b.h&&b.y<t.y+t.h))throw Error('连线标签「'+t.text+'」覆盖其他元素，请缩短标签或切换方向')
 }
 return [...links,...nodes.map(n=>({...n,id:'节点_'+n.id})),...tags]
}

// Inspired by banknote inks; intentionally darker for text on a projector.
export const palettes={
 blue:['湖蓝主调 · 人民币辅色','182F47','13578B','223D65','10575B','693A82','834519','AA803D','FFFFFF'],
 rmb:['人民币合色','263847','13578B','214F73','20695D','895334','693A82','B07A3C','FFFFFF'],
 rmb50:['50 元 · 青绿','1C3837','006557','184552','10575B','116A5F','416A49','AC8247','FFFFFF'],
 rmb20:['20 元 · 赭棕','423126','834519','54382F','70402D','8A5027','866029','AF8041','FFFFFF'],
 rmb10:['10 元 · 湖蓝','1C3349','13578B','223D65','244F7A','1E6282','256D73','558D9E','FFFFFF'],
 rmb5:['5 元 · 绛紫','352E45','693A82','443561','5D3E72','72487E','893F66','BA8868','FFFFFF'],
 rmb1:['1 元 · 橄榄','303A2A','456128','354A40','3B5843','50653A','666529','A58E50','FFFFFF'],
 classic:['经典蓝绿','132E47','006E69','204664','225D77','1D707A','08796F','C1842F','FFFFFF']
}
export function themeData(key){
 if(key==='rmb100')key='blue'
 if(!Object.hasOwn(palettes,key))throw Error('未知配色：'+key)
 const [label,ink,mark,a,b,c,d,gold]=palettes[key],paper='FFFFFF'
 const tint=(hex,f)=>[0,2,4].map(i=>Math.round(parseInt(hex.slice(i,i+2),16)*f+parseInt(paper.slice(i,i+2),16)*(1-f)).toString(16).padStart(2,'0')).join('').toUpperCase()
 const map={}
 const assign=(ids,value)=>ids.split(' ').forEach(id=>map[id]=value)
 if(key!=='classic'){
  assign('132E47 153B52 163950',ink)
  assign('354F65 365269',tint(ink,.89))
  assign('00665F 006E69 007D78',mark)
  assign('204664 204965 173D5B 193E59',a)
  assign('225D77 307875 00726D',b)
  assign('1D707A',c);assign('08796F 00766F',d)
  assign('EAF1F8 E6EEF8 EDF3F9',tint(a,.084))
  assign('E9F3F8 E1F2F0 ECF6F5',tint(b,.085))
  assign('E7F4F5',tint(c,.088));assign('E5F5EF',tint(d,.079))
  assign('D3E0E6 D4E0E7 CDDDE5',tint(ink,.22))
  assign('EAF5F3',tint(mark,.079));assign('E1F3F0',tint(mark,.11))
  assign('B0D6D2',tint(mark,.27));assign('F2F6F9',tint(a,.043))
  assign('579493',tint(b,.7));assign('FFF1D7',tint(gold,.16))
  assign('764200 8D6326',key==='rmb10'?'205375':'70441E')
  assign('C1842F',gold)
  assign('52718D',key==='rmb'?b:a);assign('96AFC2',gold)
 }
 if(key==='blue'){
  assign('132E47', '183658')
  assign('00665F',mark)
  assign('E1F3F0',tint(mark,.06))
  assign('52718D',b);assign('96AFC2',c);assign('007D78',mark)
  assign('EAF1F8 E9F3F8 E7F4F5 E5F5EF',tint(mark,.033))
  assign('EAF5F3',tint(mark,.064))
 }
 assign('00665F','163F70')
 assign('E1F3F0','ECF3FA')
 return {key,label,ink,mark,paper,map,accents:[mark,a,b,c,d,gold]}
}
export function colorPanels(page){
 if(page.theme!=='blue')return page.backdrop
 const accents=['007D78','225D77','1D707A','08796F','204664']
 return page.backdrop.flatMap(a=>{
  const m=/^(栏目|卡片标题栏|层级)(\d+)$/.exec(a.id)
  if(!m)return [a]
  const side=m[1]==='层级'
  return [{...a,color:'204664'},{...a,id:'区分色'+a.id,color:accents[Number(m[2])],x:side?a.x+a.w-6:a.x,y:side?a.y:a.y+a.h,w:side?6:a.w,h:side?a.h:4}]
 })
}
export function splitTheme(md){
 const tag=md.match(/^\s*<!--\s*theme:\s*([\w-]+)\s*-->[ \t]*\r?\n?/)
 if(!tag)return {body:md}
 themeData(tag[1])
 return {theme:tag[1],body:md.slice(tag[0].length)}
}

export function emphasisInk(run,item){
 if(item.color==='FFFFFF')return 'FFFFFF'
 return run.tone==='positive'?'087049':run.tone==='alert'?'B12732':'13578B'
}

export function componentManual(){
 return ['# Dense-PPT 组件手册 0.7.3','','从 100 页工程样例归纳九种阅读任务。先找证据，再决定图形。下方的整页版式只是快捷写法，组合布局可以从零绘制新的内容。示例全部使用虚构材料。','',
 '## 先定读图方式','','| 任务 | 优先表达 | 参照 |','| --- | --- | --- |',
 '| 时间与工况 | 对齐时间轴、状态和采样点 | T06、E09 |',
 '| 响应与门限 | 有量纲的曲线、门限与原始读数 | T07、T29 |',
 '| 位置与剖面 | 结构和测点共享位置基准 | T20、S38 |',
 '| 空间场与偏差 | 基准图、局部证据、标尺 | T22、E32 |',
 '| 原图与对读 | 同视场、同方向、同尺度 | T14、E20 |',
 '| 路径与截面 | 剖面上叠加传播路径 | S10、E24 |',
 '| 机构与包络 | 固定件、运动件与状态重影 | S15、E31 |',
 '| 依赖与分配 | 分叉、汇合、资源占用 | E06、S31 |',
 '| 覆盖与闭环 | 覆盖矩阵、缺证项及下一步 | E34、E35 |','',
 '## 先画主体，再配解释','','路径、剖面、连接和测量序列可用 art，自绘图放在 tree.drawings 中，按 art:1 至 art:4 引用。图内局部坐标从左上角开始，程序按比例缩放。rect、ellipse 画器件和边界，line、dash、arrow、poly 画传播和轮廓，label 做局部标注。看图时先查读数和位置，再查层次、对齐和空白。','',
 '完整方法见 [百页图谱](atlas.md)、[工程绘图](drawing.md) 和 [递归组合](compose.md)。执行 node agent.ts designs S10 可看原生光路示意。T20 示范同轴曲线、S31 示范分支、E06 示范汇合、E34 示范矩阵、S38 示范图与剖面。不要把教学数据当成原文数据。','',
 '卡片用于相互独立、可单独阅读的内容。若每张卡都要重复同一段条件，把条件移到公共位置。若读者需要跨卡对数字，优先放表或图。若要来回找图中部位，优先用引线或局部窗。','',
 '## 页面协议','','UTF-8 JSON。顶层使用 version、theme、pages 和可选的 assets。每页使用 title、summary、layout、sections。小节填写 heading 与 points。来源写入 source，插图通过 figures 中的 id 和 caption 引用 assets 内嵌的 PNG。已有 Markdown 可作为单页 markdown 字段单独使用。','','普通强调用 **关键词**，有依据的优点用 ++改善++，重要问题用 ^^警示^^。严格检查使用字符串版本 0.7.3。旧版文档按兼容模式读取。','','宿主 Agent 负责生成页面输入、检查原始证据和选择方案。排版工具在本机执行。','',
 '## 组合布局叶子','','art:1 指向第一个绘图区。row 横排，column 纵排。每个容器用 children 放 2–4 项，ratio 按顺序给出相对比例，省略时横排等宽、纵排按内容测量。最多嵌套三层。text:1、card:1、strip:1、metric:1、steps:1 分别将第一节画成正文、卡片、横向条目、大数字或有序步骤。metric 把数值及单位放在 heading，steps 至少两点。figure:1 使用第一张页级图片。plot 可与 table 共用同一份数据绘制原生柱状图。table 和 bars 分别把页级表格画成表格或横条图。bars 用两列，第二列为同口径的非负数，单位放表头，至少一个正值。每个小节、图、表都要引用一次。','',
 ...Object.keys(components).flatMap(k=>['## '+components[k][0]+' · '+k,'',componentHelp(k),'','```json',JSON.stringify({version:'0.7.3',theme:'blue',pages:[componentSample(k)]},null,2),'```',''])].join('\n')
}

// Local drawing coordinates only. Never parse SVG, HTML, URLs or executable content.
export function drawingParts(d){
 const bad=msg=>{throw Error('drawing · '+msg)}
 if(!d||!Array.isArray(d.size)||d.size.length!==2||!d.size.every(v=>Number.isFinite(v)&&v>=100&&v<=2000)||
    !Array.isArray(d.marks)||!d.marks.length||d.marks.length>300||Object.keys(d).some(k=>!['size','marks'].includes(k)))bad('需要 size [宽,高] 和 1–300 个 marks')
 const [W,H]=d.size,parts=[],labels=[]
 const color=c=>{if(typeof c!=='string'||!/^(?:[0-9a-f]{6}|none)$/i.test(c))bad('颜色用六位 RGB 或 none');return c.toUpperCase()}
 const valid=(x,y)=>Number.isFinite(x)&&Number.isFinite(y)&&x>=0&&x<=W&&y>=0&&y<=H
 for(const [i,m] of d.marks.entries()){
  const fail=msg=>bad('marks['+i+'] '+msg)
  if(!Array.isArray(m))fail('需要图元数组')
  const [kind,x,y,w,h,c,s,l]=m
  if(kind==='label'){
   if(m.length!==6||typeof w!=='string'||!w.trim()||w.length>70||/[<>\r\n]/.test(w)||!Number.isFinite(h)||h<10||h>72||!valid(x,y)||color(c)==='NONE')fail('label 需要中心 x,y、单行文字、字号和颜色')
   const width=[...w].reduce((n,a)=>n+(a.charCodeAt(0)>127?1:/[A-Z]/.test(a)?.73:.54)*h,0)
   const box={x:x-width/2,y:y-.6*h,w:width,h:h*1.2}
   if(!valid(box.x,box.y)||!valid(box.x+box.w,box.y+box.h))fail('文字越界 '+w)
   if(labels.some(b=>b.x<box.x+box.w&&box.x<b.x+b.w&&b.y<box.y+box.h&&box.y<b.y+b.h))fail('文字相撞 '+w)
   labels.push(box)
   parts.push({kind,x,y,text:w,size:h,ink:color(c),width})
  }else if(['rect','ellipse'].includes(kind)){
   if(m.length!==8||!valid(x,y)||!Number.isFinite(w)||!Number.isFinite(h)||w<=0||h<=0||!valid(x+w,y+h))fail('矩形或椭圆外框越界')
   parts.push({kind,x,y,w,h,fill:color(c),stroke:color(s),line:l})
  }else if(['line','arrow','dash','poly'].includes(kind)){
   const closed=kind==='poly'
   if(m.length!==(closed?5:4)||!Array.isArray(x)||x.length<(closed?3:2)||x.length>256||!x.every(p=>Array.isArray(p)&&p.length===2&&valid(...p)))fail('折线或多边形需要图内点列')
   const xs=x.map(p=>p[0]),ys=x.map(p=>p[1]),a=Math.min(...xs),b=Math.min(...ys)
   parts.push({kind,x:a,y:b,w:Math.max(...xs)-a,h:Math.max(...ys)-b,points:x,fill:closed?color(y):'NONE',stroke:color(closed?w:y),line:closed?h:w})
  }else fail('未知图元')
  const part=parts.at(-1)
  if(kind!=='label'&&(!Number.isFinite(part.line)||part.line<=0||part.line>15||part.fill==='NONE'&&part.stroke==='NONE'))fail('笔宽或颜色不合法')
 }
 return parts
}
