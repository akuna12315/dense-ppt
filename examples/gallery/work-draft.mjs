import {scheduleReview,monthlyDowntime,monthlyMetric,processChange,milestonePlan,acquisitionOptions,closureReview,staffingReview,workEvidence,layerReview,layersExample,incidentReview,incidentExample} from './work.mjs'

// Standalone examples are separate from the input. Never merge defaults into real data.
const routes={
 W01:[scheduleReview,'项目第几天，含首尾。每项为名称、计划开始、计划结束、实际开始、实际结束。后两格均为 null 表示缺完整实绩。',{
  jobs:[['现场勘察',1,3,2,3],['电路改造',3,6,4,8],['交接验收',7,9,null,null]],
  actions:['现场组确认复测窗口。','验收组核对通电记录。'],gate:'安全检查与通电测试通过后再交接。'}],
 W03:[monthlyDowntime,'同一年 2–6 个递增月份，停机单位小时。缺测月份整体省略，不补零。',{
  months:[1,2,4,5],hours:[20,23,17,12]}],
 W06:[acquisitionOptions,'2–4 项，每项为方案名、万元、周、是否自动采集。预算与自动采集均为硬约束。',{
  budget:30,options:[['分区接入',28,3,true],['更换终端',35,4,true],['手工录入',5,1,false]]}],
 W08:[closureReview,'仅限已关闭、待复验两种互斥状态。列出全部待验项，每项为唯一编号、责任组、待核证据。',{
  total:18,closed:15,pending:[['E01','现场组','签字记录'],['E02','设备组','复测日志'],['E03','运维组','告警截图']],
  criteria:'逐项复测，由原检查人签字后关闭。'}],
 W10:[staffingReview,'2–7 个夜班，按列填写原排班、拟调配人数和统一的每晚需求。',{
  days:['周一','周二','周三','周四'],before:[4,3,3,4],after:[4,4,3,4],need:4,reviewer:'值班经理'}],
 W04:[processChange,'前后分别给出 2–5 个步骤，三列表格含核对项与两版数据，提供核验口径。',{
  title:'预约取书减少一次到馆登记',summary:'读者到馆前已在线确认，现场凭借阅码直接取书。',
  before:['收到通知','窗口登记','核对书号','取书'],after:['线上确认','扫码取书'],
  table:[['核对项','原流程','新流程'],['现场登记','1 次','0 次'],['核对凭证','证件','借阅码'],['取书地点','服务台','自助柜']],
  checks:['核对同一分馆的预约取书记录。','人工代办业务仍在服务台处理。']}],
 W09:[milestonePlan,'按日期升序提供 3–5 行，每行填日期、阶段任务、交付物、责任组和验收条件。',{
  steps:[['2026-07-01','设备点检','点检表','设备组','无漏项'],['2026-07-08','借还测试','测试报告','服务组','账实相符'],['2026-07-10','试开放','值班表','馆务组','岗位有人值守']],
  contingency:'借还测试未通过时推迟开放，保留服务台人工借还。'}],
 W02:[null,'逐项状态核查，images 填一幅已核实的现场图或明确传空数组。',{
  title:'南区分馆仍需复核回执',summary:'三家分馆中两家通过复核，南区仍缺异常退回记录。',
  images:[],table:[['分馆','核对项','状态'],['东区','借阅回执','通过'],['西区','归还回执','通过'],['南区','异常退回','待复核']],
  sections:[{heading:'待补材料',points:['南区补交退回记录与受理时间。']},{heading:'签收条件',points:['核对回执编号和借阅单一致后再签收。']}]}],
 W05:[layerReview,'两列职责，3–5 个层级。每个相邻边界按列给 down、up、line 或 null，方向未核实不画箭头。',layersExample],
 W07:[incidentReview,'同日事件按时间升序提供，每项为时间、主体、事件。同一列表示相同记录时间，另给复测表和验证边界。',incidentExample]
}
const metricExample={metric:'到馆人次',unit:'人次',months:[1,2,3,4],values:[3200,3100,3900,4060],scope:'统计同一馆区闸机入馆次数，重复到访计多次。'}
export function workGuide(){
 return Object.entries(routes).map(([id,[,usage,data]])=>({id,usage,example:{id,source:'虚构教学数据，须替换',...structuredClone(data)},
  ...id==='W03'?{metricExample:{id,source:'虚构教学数据，须替换',...structuredClone(metricExample)}}:{}}))
}
export function workDraft(input,plan){
 if(!input||Object.keys(input).length!==1||!Array.isArray(input.pages)||input.pages.length<1||input.pages.length>100)
  throw Error('输入仅含 pages 数组，1–100 页。运行 work-draft 查看示例。')
 if(plan&&(!Array.isArray(plan.pages)||plan.pages.length!==input.pages.length))throw Error('计划与输入页数不一致')
 const pages=input.pages.map((p,i)=>{
  try{
   if(p&&Object.hasOwn(p,'page')){
    if(Object.keys(p).length!==1||!p.page||typeof p.page.source!=='string'||!p.page.source.trim()||
     !p.page.title||!Array.isArray(p.page.sections)||'assets' in p.page||'markdown' in p.page)
     throw Error('普通页只填 page，内含带 source 的完整结构化页面，图号由宿主绑定')
    return structuredClone(p.page)
   }
   if(plan&&p?.id!==plan.pages[i]?.choice)throw Error('数据页编号与计划不同，应为 '+plan.pages[i]?.choice+'，请核对页序')
   if(['W02','W04'].includes(p?.id)&&Object.hasOwn(p,'images')){
    const {id,images,...content}=p
    return workEvidence(id,content,images)
   }
   if(p?.id==='W02')throw Error('W02 需要 images，有图给出引用，确认无图后传 []')
   if(!p||typeof p.id!=='string'||!Object.hasOwn(routes,p.id))throw Error('id 请选择 '+Object.keys(routes).join('、'))
   const [build,,schema]=p.id==='W03'&&Object.hasOwn(p,'metric')?[monthlyMetric,null,metricExample]:routes[p.id]
   const allowed=['id','source',...Object.keys(schema)]
   const extra=Object.keys(p).filter(k=>!allowed.includes(k)&&!(p.id==='W10'&&k==='support')&&!(p.id==='W08'&&k==='weekly'))
   const missing=allowed.filter(k=>!Object.hasOwn(p,k))
   if(extra.length||missing.length)throw Error([extra.length?'未知字段 '+extra.join('、'):'',missing.length?'缺少 '+missing.join('、'):''].filter(Boolean).join('，'))
   return build(p)
  }catch(e){throw Error('第 '+(i+1)+' 页 · '+e.message)}
 })
 return {version:'0.7.3',theme:'blue',pages}
}
