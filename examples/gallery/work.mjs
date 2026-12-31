// Adapt one function at a time. Only the returned page goes into the deck.
import {pen,blue,teal,navy,orange,white,rule,pale,grey,trace,matrix} from './pen.mjs'
const row=(ratio,...children)=>({type:'row',ratio,children})
const col=(ratio,...children)=>({type:'column',ratio,children})
const note=(heading,...points)=>({heading,points})
const page=(title,summary,tree,g,table,...sections)=>({
 title,summary,layout:'compose',source:'虚构车间教学数据，交付前全部替换',
 tree:{...tree,drawings:[g.d]},table,sections
})
// Alternating bands share a common axis. Anchors and text are separate shapes.
function strip(g,y,names,colors,linked=false,w=600,x=0,h=52){
 const dx=w/names.length
 names.forEach((s,i)=>{
  const a=x+i*dx
  g.box(a+2,y,dx-20,h,colors[i])
  g.label(a+dx/2-8,y+h/2,s,16,white)
  if(linked&&i<names.length-1)g.arrow([[a+dx-17,y+h/2],[a+dx-1,y+h/2]],grey,2)
 })
}
const short=(s,len)=>typeof s==='string'&&s.length<=len&&s.trim()===s&&s.length>0&&!/[|\r\n]/.test(s)
export function scheduleReview({jobs,source,actions,gate}){
 requireSource(source)
 if(!Array.isArray(jobs)||jobs.length<2||jobs.length>5)throw Error('jobs 需要 2–5 项任务')
 const day=v=>Number.isInteger(v)&&v>=1&&v<=999
 for(const [i,r] of jobs.entries()){
  if(!Array.isArray(r)||r.length!==5||!short(r[0],6)||!day(r[1])||!day(r[2])||r[1]>r[2]||
     !(r[3]===null&&r[4]===null||day(r[3])&&day(r[4])&&r[3]<=r[4]))
   throw Error('jobs 第 '+(i+1)+' 项填名称、计划起止、实际起止（项目第几天），无完整实绩时后两项均填 null')
 }
 if(new Set(jobs.map(r=>r[0])).size!==jobs.length)throw Error('任务名称不能重复')
 if(!Array.isArray(actions)||!actions.length||actions.length>2||!actions.every(s=>short(s,45))||!short(gate,60))
  throw Error('actions 需要一至两句安排，gate 填写放行条件')
 const days=jobs.flatMap(r=>r.slice(1)).filter(v=>v!==null)
 const start=Math.min(...days),end=Math.max(...days),span=end-start+1
 const g=pen(600,330),dx=468/span,x=d=>122+(d-start)*dx
 g.band(0,0,600,'项目日序   /   每行上方为计划，下方为实绩，含首尾日')
 const stride=Math.ceil(span/12)
 for(let d=start;d<=end;d+=stride){
  g.label(Math.min(580,x(d)+Math.min(dx/2,16)),49,d,14)
  g.line([[x(d),63],[x(d),286]],rule,1)
 }
 const rh=222/jobs.length
 jobs.forEach(([name,a,b,c,d],i)=>{
  const y=65+(i+.5)*rh
  g.label(58,y,name,16)
  g.box(x(a),y-16,dx*(b-a+1),13,'B9D6EB')
  if(d!==null){
   if(c<=b)g.box(x(c),y+2,dx*(Math.min(d,b)-c+1),13,teal)
   if(d>b){const late=Math.max(c,b+1);g.box(x(late),y+2,dx*(d-late+1),13,orange)}
  }
 })
 g.label(300,309,'橙色为超出计划的工作日，缺少实绩的任务只画计划',15,grey)
 const done=jobs.filter(r=>r[4]!==null),late=done.filter(r=>r[4]>r[2])
 const title=late.length?late.length+' 项任务晚于计划完成':!done.length?'各项任务尚缺完整实绩':done.length===jobs.length?'各项任务均按期或提前完成':'已核任务均未晚于计划'
 const summary=jobs.length+' 项任务中，**'+done.length+' 项**有完整实绩。'+(late.length?'最长延期 '+Math.max(...late.map(r=>r[4]-r[2]))+' 天。':'比较依据为计划和实际结束日。')
 const share=Math.min(57,10*(jobs.length+1))
 return {...page(title,summary,col([81,19],row([64,36],'art:1',col([share,100-share],'table','text:1')),'strip:2'),g,
 [['任务','计划日','实际日'],...jobs.map(([name,a,b,c,d])=>[name,a+'–'+b,d===null?'待核':c+'–'+d])],
 note('下一步安排',...actions),note('放行条件',gate)),source}
}
export function W01(){
 return scheduleReview({jobs:[['点位核对',1,3,1,3],['网关接线',3,6,3,6],['接口联调',5,8,6,10],['数据回放',10,12,null,null]],
 actions:['现场组先确认停机窗口，平台组保留上轮数据快照。','两组共同核对回放记录。'],
 gate:'回放通过后再确定试运行日期。在现场窗口确认前，仍以原计划为对照基准。',source:'虚构车间项目排期记录'})
}
export function W02(){
 const g=pen(560,354)
 g.band(0,0,560,'接入拓扑   /   每行一条产线，示意图不表示现场位置')
 ;['产线','控制器','边缘网关','接入平台'].forEach((s,i)=>g.label(64+i*142,53,s,16))
 ;['一线','二线','三线','四线'].forEach((s,i)=>{
  const y=74+i*68,ready=i<3,c=ready?teal:orange
  strip(g,y,[s,'PLC',ready?'在线':'待接线',ready?'已接入':'待验证'],[navy,blue,c,c],false,568,0,46)
  for(let j=1;j<=3;j++)g.line([[142*j-17,y+23],[142*j+2,y+23]],j>1?c:grey,2,!ready&&j>1?'dash':'line')
 })
 return page('三条产线接入，四线等待停机','已接入 **36 台**，剩余设备集中在四线。虚线表示待接通链路。',row([62,38],'art:1',col([53,47],'table','text:1')),g,
 [['产线','设备数','已接入'],['一线',12,12],['二线',12,12],['三线',12,12],['四线',12,0]],
 note('四线切换条件','班组确认停机后，电气组再接线。','恢复生产前逐点对照控制器读数，并验证断线告警。'))
}
// All numbers in these two examples are non-negative with at most two decimals.
const reading=n=>Number.isFinite(n)&&n>=0&&n<=9999&&Number(n.toFixed(2))===n
function axisStep(max,count){
 if(!max)return 1
 const unit=10**Math.floor(Math.log10(max/count))
 return Number(([1,2,2.5,5,10].find(k=>k*unit*count>=max-1e-9)*unit).toPrecision(8))
}
const ticks=(step,n)=>Array.from({length:n+1},(_,i)=>Number((step*i).toPrecision(8)))
function requireSource(source){
 if(typeof source!=='string'||!source.trim())throw Error('请提供来源 source')
}
export function monthlyMetric({months,values,source,metric,unit,scope},downtime=false){
 requireSource(source)
 if(!short(metric,6)||!short(unit,4)||!short(scope,50)||/[％%]/.test(unit+metric))
  throw Error('请给出六字以内指标名、四字以内单位和可比口径。百分比需另算百分点')
 if(!Array.isArray(months)||months.length<2||months.length>6||
  !Array.isArray(values)||values.length!==months.length||
  !Array.from(months).every((m,i)=>Number.isInteger(m)&&m>=1&&m<=12&&(!i||m>months[i-1]))||
  !Array.from(values).every(reading))throw Error('需同一年 2–6 个递增月份与对应非负读数，缺测请省去该月，保留至多两位小数')
 const g=pen(540,398),step=axisStep(Math.max(...values),5)
 const first=months[0],last=months.at(-1),missing=last-first+1!==months.length
 const xs=Array.from({length:last-first+1},(_,i)=>first+i)
 const measure=metric.endsWith(unit)?metric:metric+'（'+unit+'）'
 g.band(0,0,540,'月度'+measure)
 trace(g,[65,58,441,186],xs,[],ticks(step,5))
 const at=i=>[65+441*(months[i]-first)/(last-first),244-186*values[i]/(5*step)]
 const delta=values.slice(1).map((v,i)=>months[i+1]===months[i]+1?Number((v-values[i]).toFixed(2)):null)
 delta.forEach((v,i)=>{if(v!==null)g.line([at(i),at(i+1)],blue,2.6)})
 values.forEach((_,i)=>g.dot(...at(i),4,blue,white,.8))
 g.label(278,293,missing?'月份   ·   缺测月份不连线，不作插值':'月份   ·   各点为当月读数',16,grey)
 g.band(0,316,540,'相邻月份变化   /   本月减上月，单位为'+unit)
 const width=540/delta.length
 delta.forEach((v,i)=>{
  const x=i*width,shade=!downtime||v===null||v===0?pale:v>0?'FCE9DF':'DAF1EE'
  g.box(x,348,width-2,48,shade)
  g.label(x+width/2,359,months[i+1]+' 月',14)
  g.label(x+width/2,382,v===null?'上月缺测':(v>0?'+':'')+v,16,!downtime?navy:v>0?orange:v<0?teal:navy)
 })
 const diff=Number((values.at(-1)-values[0]).toFixed(2))
 const change=diff===0?'持平':(diff>0?'增加':'减少')+Math.abs(diff)+' '+unit
 const title=values.every(v=>v===values[0])?'已记录月份'+metric+'相同':diff===0?'首末月'+metric+'相同':
  last+'月'+metric+(diff>0?'高于':'低于')+first+'月'
 const summary=first+' 月 **'+values[0]+' '+unit+'**，'+last+' 月 **'+values.at(-1)+' '+unit+'**，首末月相比'+change+'。'
 const share=Math.max(37,(months.length+1)*8)
 return {...page(title,summary,row([39,61],col([share,100-share],'table','text:1'),'art:1'),g,
 [['月份',measure],...months.map((m,i)=>[m,values[i]])],
 note('解读范围',missing?'月份不连续，表内仅列有记录的月份。':'按月汇总，比较窗口共 '+months.length+' 个月。',scope)),source}
}
export function monthlyDowntime({months,hours,source}){
 return monthlyMetric({months,values:hours,source,metric:'停机时长',unit:'小时',scope:'停机时长不能直接说明故障率，还需核对开机时长和设备数量。'},true)
}
export function W03(){
 return monthlyDowntime({months:[1,2,3,4,5,6],hours:[42,40,39,31,27,24],source:'虚构车间停机月报'})
}
export function processChange({source,title,summary,before,after,table,checks}){
 requireSource(source)
 if(!short(title,25)||!short(summary,60)||![before,after].every(r=>Array.isArray(r)&&r.length>=2&&r.length<=5&&r.every(t=>short(t,6))))
  throw Error('填简短标题和摘要，before、after 分别需要 2–5 个真实步骤，每步最多六字')
 if(!Array.isArray(table)||table.length<3||table.length>6||!table.every(r=>Array.isArray(r)&&r.length===3&&r.every(v=>short(v,14)))||
    !Array.isArray(checks)||!checks.length||checks.length>2||!checks.every(t=>short(t,48)))
  throw Error('table 含三列表头和 2–5 行前后核对数据（含单位的文字），checks 写 1–2 条核验说明')
 const g=pen(860,174)
 ;[before,after].forEach((a,i)=>{
  const y=9+i*86
  g.label(55,y+30,i?'新流程':'原流程',19,i?teal:blue)
  strip(g,y,a,a.map((t,j)=>j===a.length-1?navy:i?teal:blue),true,735,125,60)
 })
 return {...page(title,summary,col([48,52],'art:1',row([62,38],'table','text:1')),g,table,note('核验方式',...checks)),source}
}
export function W04(){
 return processChange({source:'虚构车间巡检记录',title:'移动巡检省去两次抄录',summary:'班组共用现场记录，交班时直接核对未处理的工单。',
 before:['现场记录','抄至班组本','录入台账','交班核对'],after:['扫码点检','异常派单','处理回填','交班确认'],
 table:[['核对项','纸单','移动端'],['每班抄录','两次','零次'],['每班交接','18 分钟','7 分钟'],['查找异常','逐本查阅','按工单检索']],
 checks:['同一班组改造前后各观察五个工作日，比较平均交班用时。','异常仍由接班人确认，系统保留处理痕迹。']})
}
// Each link describes one adjacent boundary and one channel. null is
// deliberately distinct from an interface whose direction is unknown.
export function layerReview({source,title,summary,channels,layers,links,checks}){
 requireSource(source)
 if(!short(title,25)||!short(summary,60)||!Array.isArray(checks)||!checks.length||checks.length>2||!checks.every(t=>short(t,48)))
  throw Error('填写标题、摘要和 1–2 条 checks 说明')
 if(!Array.isArray(channels)||channels.length!==2||!channels.every(t=>short(t,5))||channels[0]===channels[1])
  throw Error('channels 需要两个不同的通道名')
 if(!Array.isArray(layers)||layers.length<3||layers.length>5||
   !layers.every(r=>Array.isArray(r)&&r.length===3&&r.every((v,i)=>short(v,i?8:5)))||
   new Set(layers.map(r=>r[0])).size!==layers.length)
  throw Error('layers 填 3–5 个不同层级，每行依次为层名和两项职责')
 const directions=new Map([['down','下行'],['up','上行'],['line','方向待核'],[null,'未标注']])
 if(!Array.isArray(links)||links.length!==layers.length-1||
   !links.every(r=>Array.isArray(r)&&r.length===2&&r.every(v=>directions.has(v))))
  throw Error('links 每对相邻层填一行，按两列分别给 down、up、line 或 null')
 const g=pen(568,394),step=326/layers.length,centers=[233,457]
 g.band(0,0,120,'层级')
 channels.forEach((s,j)=>g.band(122+j*224,0,222,s,j?teal:blue))
 const center=i=>31+(i+.5)*step
 layers.forEach(([layer,a,b],i)=>{
  const y=center(i),h=step-24
  g.box(0,y-h/2,120,h,navy)
  g.label(14,y,i+1,14,white)
  g.line([[27,y-h/2+6],[27,y+h/2-6]],grey,1)
  g.label(73,y,layer,16,white)
  ;[a,b].forEach((s,j)=>{
   const x=centers[j],c=j?teal:blue
   g.box(x-111,y-h/2,222,h,j?'E9F5F3':pale)
   g.label(x,y,s,17,c)
   if(!i)return
   const direction=links[i-1][j],pair=[[x,center(i-1)+h/2+1],[x,y-h/2-1]]
   if(direction==='line')g.line(pair,grey,2)
   else if(direction)g.arrow(direction==='up'?pair.reverse():pair,c,2.5)
  })
 })
 const states=links.flat()
 const legend=[states.includes('line')?'无箭头线表示方向待核':'',states.includes(null)?'空白表示未标注连接':''].filter(Boolean)
 g.label(284,376,legend.join('，')||'按箭头方向读取，上下位置对应左侧层级',15,grey)
 const table=[['相邻层',...channels],...links.map(([a,b],i)=>[(i+1)+' 与 '+(i+2),directions.get(a),directions.get(b)])]
 const share=table.length*10
 return {...page(title,summary,row([60,40],'art:1',col([share,100-share],'table','text:1')),g,table,note('接口核查',...checks)),source}
}
export const layersExample={
 title:'现场缓存数据，平台统一派单',summary:'网络中断时先保留本地数据。恢复后按最后确认序号补传。',
 channels:['任务指令','现场记录'],
 layers:[['管理平台','任务编排','班组看板'],['服务层','消息路由','工单存储'],['边缘层','协议转换','本地缓存'],['现场层','设备控制器','采集终端']],
 links:[['down','up'],['down','up'],['down','up']],
 checks:['先核对网关最后确认的序号，再从下一条记录补传。','服务端按工单编号去重，核对缺号后再关闭告警。']
}
export function W05(){
 return layerReview({...layersExample,source:'虚构车间系统接口记录'})
}
export function acquisitionOptions({budget,options,source}){
 requireSource(source)
 if(!reading(budget)||!Array.isArray(options)||options.length<2||options.length>4||
  !Array.from(options).every(r=>Array.isArray(r)&&r.length===4&&typeof r[0]==='string'&&
    r[0].trim()===r[0]&&r[0].length>0&&r[0].length<=6&&reading(r[1])&&reading(r[2])&&typeof r[3]==='boolean')||
  new Set(options.map(r=>r[0])).size!==options.length)
  throw Error('需非负预算和 2–4 个不同方案，每项为短名称（最多六字）、万元、周、是否自动采集（布尔值），数字最多两位小数')
 const g=pen(500,382)
 const eligible=([,cost,,automatic])=>automatic&&cost<=budget
 const passed=options.filter(eligible),n=passed.length
 const stepX=axisStep(Math.max(budget,...options.map(r=>r[1])),4)
 const stepY=axisStep(Math.max(...options.map(r=>r[2])),4)
 const X=v=>68+v*390/(stepX*4),Y=v=>234-v*140/(stepY*4)
 const points=options.map(([,cost,weeks])=>[X(cost),Y(weeks)])
 // Point labels are row numbers. Switch to aligned bars for coincident or close points.
 const close=points.some(([x,y],i)=>points.slice(0,i).some(([a,b])=>Math.abs(x-a)<40&&Math.abs(y-b)<48))
 if(close){
  g.band(0,0,500,'成本与周期分列   /   两列分别从零起算')
  g.label(137,51,'投入 / 万元',15);g.label(371,51,'周期 / 周',15)
  for(const [x,s] of [[50,stepX],[284,stepY]]){
   for(let j=0;j<=2;j++){
    const u=x+j*91
    g.line([[u,74],[u,246]],rule,1)
    g.label(u,263,Number((j*2*s).toPrecision(8)),13)
   }
  }
  options.forEach((r,i)=>{
   const y=74+(i+.5)*170/options.length,c=eligible(r)?teal:blue
   g.label(21,y,i+1,16)
   for(const [x,w] of [[50,182*r[1]/(4*stepX)],[284,182*r[2]/(4*stepY)]]){
    if(w>=1)g.box(x,y-7,w,14,c)
    else g.line([[x+w,y-7],[x+w,y+7]],c,1)
   }
  })
  const lim=50+182*budget/(4*stepX)
  g.line([[lim,68],[lim,246]],orange,2,'dash')
 }else{
  g.band(0,0,500,'成本与实施周期   /   编号对应左表')
  ticks(stepY,4).forEach(v=>{
   const y=Y(v)
   g.label(32,y,v,13);g.line([[68,y],[458,y]],rule,1)
  })
  ticks(stepX,4).forEach(v=>g.label(X(v),251,v,13))
  g.line([[68,Y(stepY*4)],[68,234],[458,234]],grey,1)
  g.label(56,49,'周期 / 周',14);g.label(250,278,'投入 / 万元',15)
  const limit=X(budget)
  g.line([[limit,Y(stepY*4)],[limit,234]],orange,2,'dash')
  points.forEach(([x,y],i)=>{
   const c=eligible(options[i])?teal:blue
   g.dot(x,y,7,c)
   g.box(x-11,y-29,22,20,white)
   g.label(x,y-19,i+1,15,c)
  })
 }
 g.band(0,301,500,'橙色虚线为预算上限   /   绿色为满足两项约束的方案')
 const span=500/options.length
 options.forEach((r,i)=>{
  const [,cost,,automatic]=r,pass=eligible(r)
  g.box(i*span,332,span-2,48,pass?teal:pale)
  g.label((i+.5)*span,356,(i+1)+' · '+(pass?'满足':cost>budget?(automatic?'超预算':'两项未达'):'非自动'),15,pass?white:navy)
 })
 const title=!n?'暂无方案满足两项约束':n===1?passed[0][0]+'满足两项约束':n+' 个方案满足两项约束'
 const summary='预算上限 **'+budget+' 万元**，且必须自动采集。共核对 '+options.length+' 项，'+n+' 项满足。'
 return {...page(title,summary,row([44,56],col([48,52],'table','text:1'),'art:1'),g,
 [['方案','万元','周','自动'],...options.map(([name,cost,weeks,automatic],i)=>[(i+1)+' '+name,cost,weeks,automatic?'是':'否'])],
 note('评审边界','预算按不超过上限计算。周期只作比较，不作为淘汰条件。',
 n===0?'所有备选均有缺口，需补充方案或重新确认约束。':n===1?'只有一个方案符合初筛条件，采购前仍需核对报价范围。':'多项满足要求。尚未约定排序规则，保留全部可行方案。')),source}
}
export function W06(){
 return acquisitionOptions({budget:120,options:[['手工采集',25,1,false],['加装网关',100,4,true],['整体更换',185,7,true]],source:'虚构车间改造比选表'})
}
// Equal timestamps share a column. Positions encode sequence, not duration.
// No causal edges are inferred from log order.
export function incidentReview({source,title,summary,events,table,action,limit}){
 requireSource(source)
 if(!short(title,25)||!short(summary,60)||!short(action,48)||!short(limit,48))
  throw Error('填写简短标题、摘要、处置 action 和验证边界 limit')
 if(!Array.isArray(events)||events.length<3||events.length>12)throw Error('events 需要 3–12 条事件')
 const times=[],actors=[],seen=new Set()
 for(const [i,r] of events.entries()){
  if(!Array.isArray(r)||r.length!==3||typeof r[0]!=='string'||!/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(r[0])||
   !short(r[1],6)||!short(r[2],6)||i&&(r[0]<times.at(-1)||r[0].length!==times[0].length))
   throw Error('events 第 '+(i+1)+' 条需按同日时间顺序填写 HH:mm 或 HH:mm:ss、主体和事件，时间精度必须相同')
  const [time,actor]=r
  if(seen.has(time+actor))throw Error('同一主体同一时刻有多项记录，请核实后合并或提高时间精度')
  seen.add(time+actor)
  if(!times.includes(time))times.push(time)
  if(!actors.includes(actor))actors.push(actor)
 }
 if(times.length<2||times.length>6||actors.length<2||actors.length>4)
  throw Error('泳道图适用 2–6 个时刻和 2–4 个主体，超出时按事件阶段分组')
 if(!Array.isArray(table)||table.length<3||table.length>5||
   !table.every(r=>Array.isArray(r)&&r.length===3&&r.every(v=>short(v,10))))
  throw Error('table 填三列表头和 2–4 行已核实的复测记录')
 const g=pen(860,221),dx=736/times.length,dy=162/actors.length
 g.band(0,0,860,'事件记录   /   同列为相同时间戳，间隔不表示时长，空白处无对应记录')
 const X=i=>122+dx*(i+.5),Y=i=>58+dy*(i+.5)
 times.forEach((t,i)=>{
  g.label(X(i),43,t,15)
  g.line([[X(i),56],[X(i),220]],rule,1,'dash')
 })
 actors.forEach((a,i)=>{
  const y=Y(i)
  g.box(0,y-dy/2+2,118,dy-4,navy)
  g.label(59,y,a,16,white)
  g.line([[122,y],[858,y]],rule,1)
 })
 events.forEach(([t,a,s])=>{
  const i=actors.indexOf(a),x=X(times.indexOf(t)),y=Y(i),w=Math.min(dx-10,154)
  g.box(x-w/2,y-16,w,32,i%2?teal:blue)
  g.label(x,y,s,15,white)
 })
 return {...page(title,summary,col([57,43],'art:1',row([38,31,31],'table','text:1','text:2')),g,table,
  note('处置措施',action),note('验证边界',limit)),source}
}
export const incidentExample={
 title:'重试触发同一请求重复派单',summary:'两次请求缺少共用标识，服务端分别写入工单。修复后按请求编号去重。',
 events:[['09:01','客户端','首次发送'],['09:02','服务端','接收'],['09:02','工单库','写入 A'],['09:04','客户端','超时重试'],['09:05','服务端','再次接收'],['09:05','工单库','写入 B']],
 table:[['回放','提交','生成工单'],['修复前','2 次','2 张'],['修复后','100 次','1 张']],
 action:'客户端重试沿用原编号，服务端写入前检查唯一约束。',limit:'已验证单机连续重试，跨节点并发仍需补测。'
}
export function W07(){
 return incidentReview({...incidentExample,source:'虚构派单事件记录与复测报告'})
}
// A count tree encodes membership only. Widths never stand for a percentage.
function closureHeader(total,closed,pending,weekly){
 const g=pen(900,150),open=pending.length
 const rate=Math.round(1000*closed/total)/10
 const display=rate===100?'大于 99.9%':closed&&rate===0?'小于 0.1%':rate+'%'
 g.band(0,0,420,'本期工单去向    /    按编号去重')
 g.box(0,38,136,110,pale)
 g.label(68,70,'登记工单',17)
 g.label(68,111,total+' 项',22)
 for(const [y,color,label] of [[38,teal,'已关闭  '+closed+' 项'],[98,orange,'待复验  '+open+' 项']]){
  g.arrow([[162,93],[162,y+25],[189,y+25]],color,2)
  g.box(193,y,227,50,color)
  g.label(306,y+25,label,19,white)
 }
 g.line([[136,93],[162,93]],grey,2)
 if(weekly){
  g.band(440,0,460,'周末未关闭工单数（项）   /   同一批次')
  const hi=Math.max(...weekly.map(r=>r[1])),dx=394/(weekly.length-1)
  const pts=weekly.map(([,n],i)=>[474+dx*i,109-53*n/hi])
  g.line([[446,109],[895,109]],rule,1)
  g.line(pts,blue,2.5)
  pts.forEach(([x,y],i)=>{
   const color=i===pts.length-1?orange:blue
   g.dot(x,y,4,color,white,1)
   g.label(x,y-16,weekly[i][1],15,color)
   g.label(x,134,'第 '+weekly[i][0]+' 周',14)
  })
 }else{
  const groups=new Map()
  for(const r of pending)groups.set(r[1],(groups.get(r[1])||0)+1)
  g.band(440,0,460,'待复验工单分布    /    按责任组统计')
  if(groups.size===1||groups.size===open){
   g.box(440,38,460,110,pale)
   g.label(670,72,groups.size===1?pending[0][1]:groups.size+' 个责任组',20)
   g.label(670,115,groups.size===1?'待核证据共涉及 '+open+' 张工单':'每组各有 1 张待复验工单',16,orange)
   return {g,display}
  }
  const cols=groups.size>3?2:1,w=460/cols,h=110/Math.ceil(groups.size/cols)
  ;[...groups].forEach(([name,count],i)=>{
   const x=440+i%cols*w,y=38+Math.floor(i/cols)*h
   g.box(x,y,w-2,h-2,pale)
   g.label(x+(w-50)/2,y+h/2,name,cols===2?14:17)
   g.box(x+w-52,y,50,h-2,'FDEBDD')
   g.label(x+w-27,y+h/2,count+' 项',15,orange)
  })
 }
 return {g,display}
}
export function closureReview({total,closed,pending,source,criteria,weekly}){
 requireSource(source)
 if(![total,closed].every(v=>Number.isSafeInteger(v)&&v>=0&&v<=999999)||closed>total)
  throw Error('total 和 closed 需要非负整数，关闭数不能超过总数')
 if(!Array.isArray(pending)||pending.length>6||closed+pending.length!==total)
  throw Error('已关闭数 + 待复验清单长度必须等于总数，最多列 6 项，其他状态请另用完整台账')
 if(!pending.every(r=>Array.isArray(r)&&[3,5].includes(r.length)&&r.length===pending[0].length&&r.every(t=>short(t,12)))||
   new Set(pending.map(r=>r[0])).size!==pending.length)throw Error('pending 每项须有唯一编号、责任组和待核证据。可统一追加问题、期限，每格 1–12 字')
 if(!short(criteria,75))throw Error('criteria 填写有据可查的关闭条件')
 const open=pending.length
 if(weekly!==undefined){
  if(!open||!Array.isArray(weekly)||weekly.length<2||weekly.length>6||weekly.some((r,i)=>
   !Array.isArray(r)||r.length!==2||!r.every(Number.isSafeInteger)||r[0]<1||r[0]>53||
   i&&r[0]!==weekly[i-1][0]+1||r[1]<0||r[1]>total)||weekly.at(-1)[1]!==open)
   throw Error('weekly 仅用于仍有待复验项的同批台账，填 2–6 个连续的 [周序号,周末未关闭数]，末值须等于待复验数')
 }
 if(!open){
  const title=total?'本期登记问题均已关闭':'本期没有登记问题'
  const summary=total?'本期登记的 **'+total+' 项**均已关闭，结论限于本次台账范围。':'登记总数为零，**不计算关闭率**。仍需核对检查覆盖范围。'
  return {title,summary,layout:'compose',source,tree:col([42,58],'table',row([50,50],'text:1','text:2')),
   table:[['核查项','台账记录','解读范围'],['登记总数',total+' 项','按工单编号去重'],['已关闭',closed+' 项','只统计已验收项'],['关闭率',total?'100%':'不适用',total?'已关闭数除以总数':'分母为零']],
   sections:[note('关闭条件',criteria),note('复核重点',total?'抽查验收记录与原工单的对应关系，核对是否存在重复关闭。':'区分未开展检查与检查后无问题，须查看实际检查记录。','确认检查对象、检查时段和台账范围一致。')]}
 }
 const {g,display}=closureHeader(total,closed,pending,weekly)
 const title=closed?total+' 项整改中仍有 '+open+' 项待复验':open+' 项整改全部待复验'
 const summary='本期关闭率 **'+display+'**。只完成修复的工单不计入关闭。'
 const table=pending[0].length===5?[['编号','问题','责任组','期限','待核证据'],
  ...pending.map(([id,team,evidence,issue,due])=>[id,issue,team,due,evidence])]:[['编号','责任组','待核证据'],...pending]
 if(open===1){
  const fields=table[0].map((key,i)=>[key,table[1][i]])
  table.splice(0,2,['待复验工单','台账记录'],...fields)
 }
 const share=Math.min(44,24+(table.length-1)*4)
 return {...page(title,summary,col([39,share,61-share],'art:1','table','strip:1'),g,table,
 note('关闭条件',criteria)),source}
}
export function W08(){
 return closureReview({total:32,closed:28,weekly:[[5,32],[6,26],[7,19],[8,12],[9,7],[10,4]],
 pending:[['R01','采集组','补传日志与缺失率','离线记录未补传','6 月 7 日'],['R02','平台组','去重前后记录','重试生成重复单','6 月 8 日'],['R03','测试组','异常回放报告','断电恢复漏报','6 月 9 日'],['R04','运维组','校时前后截图','设备时钟偏移','6 月 9 日']],
 criteria:'责任组提交证据后，由测试负责人复核原故障场景，复验通过再关闭工单。',source:'虚构车间整改台账'})
}
// Dates are labels on an ordered checklist, not a duration scale.
export function milestonePlan({source,steps,contingency}){
 requireSource(source)
 if(!Array.isArray(steps)||steps.length<3||steps.length>5||!short(contingency,65))
  throw Error('steps 需 3–5 个里程碑，contingency 写明延期安排')
 for(const [i,r] of steps.entries()){
  if(!Array.isArray(r)||r.length!==5||typeof r[0]!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(r[0])||
   !Number.isFinite(Date.parse(r[0]))||new Date(r[0]).toISOString().slice(0,10)!==r[0]||
   (i&&r[0]<=steps[i-1][0])||!r.slice(1).every((v,j)=>short(v,[7,8,6,12][j])))
   throw Error('里程碑第 '+(i+1)+' 行需递增的有效日期 YYYY-MM-DD、节点、交付物、责任组、验收条件')
 }
 const g=pen(900,302)
 const columns=[['计划日期',85],['阶段任务',265],['交付物',440],['责任组',595],['验收条件',785]]
 g.box(0,0,900,36,navy)
 columns.forEach(([t,x])=>g.label(x,18,t,17,white))
 const dy=262/steps.length
 steps.forEach((r,i)=>{
  const y=39+dy*(i+.5)
  g.box(0,y-dy/2,900,dy-2,i%2?white:pale)
  g.box(665,y-dy/2,235,dy-2,i%2?'E7F4F4':'D9EEEE')
  r.forEach((v,j)=>g.label(columns[j][1],y,v,j===1?18:16,j===1?blue:j===4?teal:navy))
 })
 const center=i=>39+dy*(i+.5)
 g.line([[165,center(0)],[165,center(steps.length-1)]],blue,3)
 steps.forEach((_,i)=>g.dot(165,center(i),7,blue,white,1.5))
 const last=steps.at(-1)
 const [,month,day]=last[0].split('-').map(Number)
 return {...page('计划'+month+'月'+day+'日'+last[1],'共安排 **'+steps.length+' 个节点**。'+last[3]+'负责提交'+last[2]+'，验收时核对「'+last[4]+'」。',col([78,22],'art:1','strip:1'),g,undefined,
  note('延期安排',contingency)),source}
}
export function W09(){
 const g=pen(860,168)
 const steps=[['7 月 1 日','四线点检','点位清单'],['7 月 8 日','联调回放','回放报告'],['7 月 15 日','班组演练','交接记录'],['7 月 22 日','试运行评审','签字意见']]
 g.arrow([[32,82],[832,82]],blue,4)
 steps.forEach(([date,step,item],i)=>{
  const x=109+i*211
  g.label(x,16,date,17);g.label(x,48,step,19,blue);g.dot(x,82,9,teal)
  g.box(x-90,111,180,47,pale);g.label(x,134,item,18)
 })
 return page('四线验收后再定全厂试运行','每周检查一项交付物。时间轴是 **计划**，最后一次评审决定是否放行。',col([45,55],'art:1',row([58,42],'table','text:1')),g,
 [['牵头组','检查对象','放行条件'],['电气','点位','无漏接'],['平台','补传','无重复'],['班组','交接','无遗漏'],['项目办','评审','各组签字']],
 note('延期处理','若回放发现缺号，先由平台组复核网关缓存，暂停后续演练。','四线通过后再安排其余产线，保留原值班表作为回退方案。'))
}
// A replaceable, data-only entry point. Keep downstream claims in sync.
export function shiftMap(days,rows,need){
 if(!Array.isArray(days)||days.length<2||days.length>7||!Array.isArray(rows)||rows.length!==2||
  !days.every(d=>short(d,5))||new Set(days).size!==days.length||
  rows.some(r=>!Array.isArray(r)||r.length!==days.length||r.some(n=>!Number.isSafeInteger(n)||n<0))||
  !Number.isSafeInteger(need)||need<1)throw Error('需要 2–7 天的两行非负整数人数和正整数需求')
 if(Math.max(need,...rows.flat())>999||days.some(d=>d.length*days.length>26))throw Error('热图每格最多 999 人，日期过长请缩为月日或星期')
 const g=pen(550,329),dx=420/days.length
 g.band(0,0,550,'夜班在岗人数   /   每晚至少 '+need+' 人')
 days.forEach((d,i)=>g.label(108+dx*(i+.5),62,d,16))
 matrix(g,[108,87,420,122],rows,[0,Math.max(need,...rows.flat())],['EEF4FC','D8EBF7','A6D4EB','317CAD','16517E'])
 ;['现排班','调配后'].forEach((s,i)=>{
  g.label(53,117+61*i,s,16)
  rows[i].forEach((n,j)=>{if(n<need)g.box(110+dx*j,89+61*i,dx-5,56,'none',orange,3)})
 })
 g.label(53,234,'净调整',16)
 g.label(53,277,'仍缺',16)
 rows[1].forEach((n,j)=>{
  const delta=n-rows[0][j],gap=Math.max(0,need-n),x=108+dx*j
  g.box(x,214,dx-1,40,delta?'DCF1EF':pale)
  g.label(x+dx/2,234,delta>0?'+'+delta:delta,16,delta?teal:grey)
  g.box(x,257,dx-1,40,gap?'FDEBDD':pale)
  g.label(x+dx/2,277,gap,16,gap?orange:grey)
 })
 g.label(275,316,'橙框表示人数不足，净调整为拟排人数减现排人数',15,grey)
 return g.d
}
export function staffingReview({days,before,after,need,source,reviewer,support}){
 requireSource(source)
 if(!short(reviewer,16))throw Error('reviewer 填写负责确认排班的岗位')
 const rows=[before,after],g={d:shiftMap(days,rows,need)}
 const gap=r=>r.map(n=>Math.max(0,need-n))
 const sum=a=>a.reduce((x,y)=>x+y,0)
 const deficits=rows.map(gap),[a,b]=deficits.map(sum)
 const unfilled=days.filter((_,i)=>deficits[1][i]>0)
 const title=b?'拟调配后有 '+unfilled.length+' 晚人手不足':a?'拟调配后各晚均满足需求':'两版排班均满足需求'
 const summary='按每晚 '+need+' 人测算，缺口由 **'+a+' 人次** 变为 **'+b+' 人次**。不跨班次抵扣。'
 const values=(name,f)=>[name,...deficits.map(f)]
 const added=after.map((n,i)=>Math.max(0,n-before[i]))
 let check=sum(added)?'核对增排 '+sum(added)+' 人次的来源。':'核对岗位与轮休。'
 if(support!==undefined){
  if(!Array.isArray(support)||!support.length||support.length>3||support.some(r=>!Array.isArray(r)||r.length!==days.length+1||!short(r[0],6)||r.slice(1).some(n=>!Number.isSafeInteger(n)||n<0)||!r.slice(1).some(Boolean))||new Set(support.map(r=>r[0])).size!==support.length)
   throw Error('support 填 1–3 个不重复的支援组，每行先写组名，再逐晚列出拟增派人数')
  added.forEach((n,i)=>{if(sum(support.map(r=>r[i+1]))!==n)throw Error(days[i]+'支援合计应为 '+n+' 人，请核对拟增排人数')})
  check='确认拟支援安排，'+support.map(([name,...ns])=>name+' '+sum(ns)+' 人次').join('、')+'。'
 }
 return {...page(title,summary,col([76,24],row([58,42],'art:1','table'),'strip:1'),g,
 [['核查项','现排班','拟调配'],['排班人次',...rows.map(sum)],values('缺员夜数',d=>d.filter(Boolean).length),values('缺口人次',sum),values('单晚最大缺口',d=>Math.max(...d)),['达标夜数',...deficits.map(d=>d.filter(n=>!n).length)],['超出需求人次',...rows.map(r=>sum(r.map(n=>Math.max(0,n-need))))]],
 note('排班复核',(b?'仍缺人手：'+(unfilled.length===days.length?'全部夜班':unfilled.join('、'))+'。':'各晚人数达标。')+'请'+reviewer+check)),source}
}
export function W10(){
 return staffingReview({days:['周一','周二','周三','周四','周五'],before:[5,3,3,5,5],after:[5,5,5,5,5],need:5,
 source:'虚构车间夜班安排',reviewer:'项目经理',support:[['软件组',0,1,1,0,0],['设备组',0,1,1,0,0]]})
}
// The author selects verified images. No assets or executable strings travel
// in the model response. normalizeResponse binds each id against the local pack.
export function workEvidence(id,content,images=[]){
 if(!['W02','W04'].includes(id))throw Error('仅支持 W02 现场状态或 W04 前后核对')
 if(!content||Object.keys(content).some(k=>!['title','summary','source','sections','table'].includes(k))||
    !['title','summary','source'].every(k=>typeof content[k]==='string'&&content[k].trim())||
    !Array.isArray(content.sections)||content.sections.length!==2||
    !Array.isArray(content.table)||content.table.length<2)
  throw Error('填写 title、summary、source、两节 sections 和含表头的 table，勿传旧图或旧布局')
 if(!Array.isArray(images)||images.length>(id==='W02'?1:2))throw Error('W02 最多一幅现场图，W04 最多两幅对照图')
 const figures=images.map((f,i)=>{
  if(!f||Object.keys(f).some(k=>!['id','caption','crop'].includes(k))||
     !['id','caption'].every(k=>typeof f[k]==='string'&&f[k].trim()))
   throw Error('第 '+(i+1)+' 幅图需 id 和 caption，可选 crop')
  return {id:f.id,caption:f.caption}
 })
 const crops=images.map(f=>f.crop??null)
 if(figures.length===2&&figures[0].id===figures[1].id&&JSON.stringify(crops[0])===JSON.stringify(crops[1]))
  throw Error('同一原图对照须指定不同的已核实区域')
 const tree=evidenceTree(figures.length,content.table.length)
 if(crops.some(c=>c!==null))tree.crops=crops
 return {...content,layout:'compose',tree,...figures.length?{figures}:{}}
}
export function evidenceTree(count,rows=4){
 if(![0,1,2].includes(count))throw Error('图数只能为 0、1 或 2')
 if(!count){
  // Never add fabricated topology, timestamps or a placeholder photo.
  const share=Math.max(36,Math.min(64,rows*10))
  return col([share,100-share],'table',row([50,50],'text:1','text:2'))
 }
 return count===1
  ?row([52,48],'figure:1',col([40,30,30],'table','text:1','text:2'))
  :col([68,32],row([32,32,36],'figure:1','figure:2','table'),row([50,50],'text:1','text:2'))
}
export const workCases=[
 [W01,'项目进展','排期偏差',/排期偏差|进度偏差|工期延误|计划与实际|延期|超期|联调晚/,'计划与实绩共轴，标出延期终点','只有截止日就列节点，不反推开工日'],
 [W02,'项目进展','接入状态',/产线接入|接入进度|已接入|待接入|接入状态|设备接入|(?:装配|部件|设备|逐件)(?:检查|复核|验收)(?:清单|状态|进度)/,'按对象核对状态，现场图与部件清单并排。接入链路明确时可用拓扑','没有位置依据只画逻辑连接'],
 [W03,'工作总结','月度趋势',/月度趋势|停机时长|逐月|按月汇总|月度变化|到馆人次|月度客流/,'同年停机小时数可用 monthlyDowntime({months,hours,source})，其他同口径非负月值见 work-draft 的 metricExample','缺测处分段，不由先后关系推断因果'],
 [W04,'工作总结','流程改造',/流程改造|流程前后|改造前后|纸质巡检|移动巡检|交接班|(?:校正|调整|整改|优化)前后(?:对照|对比|比较)/,'两条流程上下对齐，或使用同口径前后图配台账','只有结果就比较指标，不补造过程'],
 [W05,'技术方案','分层架构',/分层架构|平台调度|边缘层|边缘网关|断网补传|分层职责|上下行接口|接口方向/,'按层放职责，分列指令和数据','未知方向用无箭头连线'],
 [W06,'技术方案','方案比选',/方案比选|改造选型|备选方案|成本与周期|预算上限/,'预算与自动采集均为硬约束时用 acquisitionOptions({budget,options,source})，周期只比较','未提供权重不算总分，条件不同要改判据'],
 [W07,'问题整改','事件复盘',/事件复盘|重复派单|重复派发|请求重试|故障时序|事件泳道|事件时间线|多方日志/,'按主体分泳道，底部对照回放结果','未验证原因写假设，等距示意不代表耗时'],
 [W08,'问题整改','整改复验',/整改复验|待复验|整改台账|整改进度|关闭率|问题闭环/,'分流按去重数量计算，待验编号逐一落表','状态重叠改清单，已修复不能计作已关闭'],
 [W09,'后续计划','里程碑',/里程碑|试运行计划|分阶段验收|交付节点|放行条件/,'横向节点配交付物，或用 work-draft 生成纵向节点与责任表','无日期只画阶段，计划不写成实绩'],
 [W10,'后续计划','排班缺口',/排班|夜班缺口|人力调配|夜班人手|轮班|调配两人/,'用 shiftMap 以共同色阶对照两版排班','无人力基线就列岗位，区分人数和人次']
].map(([build,category,name,match,when,avoid])=>({id:build.name,category,name,match,when,avoid,page:build()}))
