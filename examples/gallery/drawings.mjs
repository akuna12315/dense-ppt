// Fictional training cases. No raster backgrounds, project constants or measurements.
import {pen,trace,matrix,navy,blue,teal,orange,grey,rule,pale,white} from './pen.mjs'
const section=(heading,...points)=>({heading,points})
const row=(ratio,...children)=>({type:'row',ratio,children})
const col=(ratio,...children)=>({type:'column',ratio,children})
const page=(title,summary,tree,drawings,sections,table)=>({title,summary,layout:'compose',tree:{...tree,drawings:drawings.map(p=>p.d)},sections,table,source:'虚构教学样例，仅用于演示构图'})
const colors=['E7F2FA','BFDDEA','7ABBCF','3087AA','175383']
export function sample(id){
 if(id==='S10'){
  const p=pen(620,275),{box,line,arrow,poly,label,band}=p
  band(0,0,620,'折叠光路   /   侧视示意，非等比例')
  box(0,30,620,245,'F2F7FB')
  box(33,52,517,9,'A0B6C8');box(33,238,517,9,'A0B6C8')
  for(const x of [62,122,182,242,302,362,422]){
   poly([[x,61],[x+12,61],[x+6,74]],grey);poly([[x,238],[x+12,238],[x+6,225]],grey)
  }
  box(489,72,14,65,navy);box(489,157,14,65,navy)
  box(130,115,10,65,teal)
  poly([[140,116],[489,84],[489,125],[140,145]],'C5DEF4')
  poly([[140,150],[489,170],[489,210],[140,179]],'C5DEF4')
  for(const [i,a] of [84,99,113,182,196,210].entries()){
   const v=116+i*12.5
   arrow([[15,a],[489,a]],blue,1.35)
   arrow([[489,a],[140,v]],teal,1.6)
   line([[140,v],[563,147]],orange,1.6)
  }
  box(564,125,8,44,orange)
  label(62,146,'入射光',16,blue);label(136,198,'次镜',16,teal)
  label(532,91,'主镜',16);label(573,194,'焦面',16,orange)
  label(306,260,'中心开孔为回程光束保留通道',14,grey)
  return page('折叠光路如何把焦面移到主镜后方','光束经主镜和次镜两次反射，从主镜中心开孔引出。图中颜色区分传播阶段。',
   col([70,30],row([70,30],'art:1','text:1'),row([50,50],'card:2','card:3')),[p],[
   section('沿光线读图','蓝线表示平行入射光，绿色表示主镜反射光。','橙线穿过主镜开孔，在后方焦面汇聚。'),
   section('安装接口','后置探测器避开前端入射口，装调时须检查焦面位置。'),
   section('验证边界','图示仅表达拓扑，不能从线段角度推算焦距或像差。')])
 }
 if(id==='T20'){
  const p=pen(575,390),{band,box,label,line,dot,arrow}=p
  band(0,0,575,'测点位置与升温过程   /   示范数据')
  box(25,66,521,39,'DAE6EE',grey);box(26,67,155,37,'F8D0B3');box(392,67,153,37,'ACD6EC')
  for(const [x,t] of [[100,'蒸发段'],[287,'输运段'],[468,'冷凝段']])label(x,47,t,16)
  arrow([[68,85],[510,85]],orange,2.6)
  for(let j=0;j<6;j++){
   const x=60+j*90
   dot(x,105,5,navy);label(x,121,'T'+(j+1),13)
  }
  const xs=[0,20,40,60,80,100,120]
  const v=[[20,31,39,44,46,47,47],[20,25,32,38,42,44,45],[20,21,25,31,37,40,42]]
  label(82,155,'温度 / ℃',15);label(162,155,'T1',14,orange);label(217,155,'T3',14,blue);label(271,155,'T6',14,teal)
  for(const [x,c] of [[132,orange],[187,blue],[241,teal]])line([[x,155],[x+14,155]],c,3)
  trace(p,[59,184,482,153],xs,[[orange,v[0]],[blue,v[1]],[teal,v[2]]],[20,30,40,50])
  label(298,378,'时间 / s',14)
  return page('热管冷端升温滞后，端间温差先增后减','在示例采样点中，两端最大温差为 **14 ℃**，到 120 s 时缩小至 **5 ℃**。',
   row([65,35],'art:1',col([34,35,31],'table','text:1','text:2')),[p],[
   section('从位置到曲线','T1 代表蒸发段，T3 位于输运段，T6 靠近冷端。'),
   section('判断范围','等间隔采样只能确定记录内的峰值，不能确定连续时间峰值。')],
   [['时刻 / s','T1 / ℃','T6 / ℃','温差 / ℃'],...[0,2,3,6].map(i=>[xs[i],v[0][i],v[2][i],v[0][i]-v[2][i]])])
 }
 if(id==='S31'){
  const p=pen(580,350),{band,box,label,line,arrow,dot,poly}=p
  band(0,0,580,'供电拓扑   /   光照工况')
  for(const x of [38,66,94,122])for(const y of [53,74,95])box(x,y,26,19,blue)
  label(91,133,'太阳阵列',15)
  for(let i=0;i<4;i++){box(412+i*27,58,22,52,pale,teal,2);box(418+i*27,53,10,5,teal);box(415+i*27,77,16,30,teal)}
  label(462,133,'储能单元',15)
  box(223,55,130,59,pale,navy,1.5);label(288,84,'功率调节器',17)
  arrow([[152,84],[220,84]],blue,2.5);arrow([[356,84],[406,84]],teal,2.5)
  label(382,66,'充电',13,teal);arrow([[288,114],[288,166]],blue,3)
  box(18,170,544,31,navy);label(290,185,'直流母线    28 V    /    额定容量  800 W',17,white)
  for(const [i,t,v] of [[0,'平台',120],[1,'热控',180],[2,'通信',140],[3,'载荷',260]]){
   const x=80+140*i
   dot(x,201,4,teal);line([[x,201],[x,219]],teal)
   box(x-12,219,24,10,white,teal,2)
   arrow([[x,229],[x,254]],teal,2)
   box(x-57,257,114,73,pale);label(x,278,t,16);label(x,309,v+' W',20,i===3?orange:blue)
  }
  return page('载荷是母线最大用电支路','示例工况下四路负载共 **700 W**，占额定容量的 **87.5%**。图中功率为母线侧读数。',
   row([65,35],'art:1',col([48,52],'table','text:1')),[p],[section('100 W 余量','额定容量减去同时工作的支路功率。','尚未计入开机浪涌。放行前须核对峰值电流与支路保护曲线。')],
   [['支路','功率 / W','占额定容量'],['平台',120,'15%'],['热控',180,'22.5%'],['通信',140,'17.5%'],['载荷',260,'32.5%']])
 }
 if(id==='E06'){
  const p=pen(890,220),{band,label,box,arrow}=p
  band(0,0,890,'总装前置条件   /   三条任务并行，橙色为关键路径')
  const node=(x,y,t,u,k)=>{box(x,y,144,48,k?'FFF0E1':pale,k?orange:blue,1.4);label(x+72,y+14,t,16,k?orange:navy);label(x+72,y+35,u,13,grey)}
  node(5,97,'接口冻结','第 0 天',true)
  for(const [j,t,v] of [[0,'结构验收',4],[1,'电测复核',7],[2,'软件装载',5]]){
   const y=36+61*j,c=j===1?orange:blue
   node(244,y,t,v+' 天',j===1)
   arrow(j===1?[[149,121],[240,121]]:[[149,121],[194,121],[194,y+24],[240,y+24]],c,2)
   arrow(j===1?[[388,121],[486,121]]:[[388,y+24],[439,y+24],[439,121],[486,121]],c,2)
  }
  node(490,97,'整机总装','3 天',true);arrow([[634,121],[740,121]],orange,2.5)
  node(743,97,'联合测试','2 天',true)
  return page('电测复核决定最早总装时间','三个并行任务全部完成后才能总装。按示例工期计算，无等待时最早在第 **12 天**完成联合测试。',
   col([56,44],'art:1',row([41,30,29],'table','text:1','text:2')),[p],[
   section('先盯电测','电测需要 7 天，比软件多 2 天。提前完成软件不会缩短总工期。'),
   section('变更影响','若电测延后 1 天，且下游时长不变，联测结束日也会顺延 1 天。')],
   [['任务','耗时 / 天','可用时差 / 天'],['结构验收',4,3],['电测复核',7,0],['软件装载',5,2]])
 }
 if(id==='E34'){
  const p=pen(440,315),q=pen(440,315)
  p.band(0,0,440,'输入依赖矩阵   /   行接收，列提供')
  const names=['结构','热控','光学','控制']
  for(let i=0;i<4;i++){p.label(128+i*82,55,names[i]);p.label(42,96+i*52,names[i])}
  matrix(p,[87,70,328,208],[[0,3,1,1],[2,0,1,0],[3,2,0,2],[1,0,2,0]],[0,3],colors)
  p.label(221,299,'0 无依赖     1 弱     2 中     3 强',15)
  q.band(0,0,440,'每轮最大相对变化   /   %')
  const series=[[blue,[18,11,7,4,2,1]],[teal,[12,10,8,6,4,2]],[orange,[15,13,9,7,3,2]]]
  trace(q,[50,88,360,166],[1,2,3,4,5,6],series,[0,5,10,15,20])
  for(const [i,t] of ['质量','温度','视轴'].entries()){
   q.line([[54+i*120,55],[80+i*120,55]],series[i][0],3);q.label(107+i*120,55,t,14)
  }
  q.label(230,297,'迭代轮次',15)
  return page('结构与热控双向耦合，三项变化逐轮收窄','示例第六轮中，质量、温度和视轴的最大相对变化分别降至 **1%、2%、2%**。',
   col([72,28],row([50,50],'art:1','art:2'),row([50,50],'card:1','card:2')),[p,q],[
   section('矩阵读法','结构计算依赖热控输入，热控也需要结构参数，需双向更新。'),
   section('停止条件','变化减小只说明方案趋稳。是否停止迭代还要核对各自的验收限值。')])
 }
 if(id==='S38'){
  const p=pen(610,390),{band,label,box,dot,line}=p
  band(0,0,610,'探测器拼缝与亮度剖面   /   示例数据')
  for(let j=0;j<2;j++)for(let i=0;i<4;i++){
   const x=61+i*132,y=45+j*57
   box(x,y,126,53,navy)
   for(let k=0;k<13;k++)dot(x+6+(k*37+i*13)%114,y+4+(k*23+j*7)%45,k%3===0?1.6:.8,'9CBCD4')
   label(x+63,y+25,'D'+(i+4*j+1),16,white)
  }
  for(const x of [190,322,454])line([[x,43],[x,328]],orange,1.2,'dash')
  label(98,183,'亮度 / DN',14)
  for(const [i,c,t] of [[0,orange,'校正前'],[1,teal,'校正后']]){
   line([[355+i*122,181],[380+i*122,181]],c,3);label(415+i*122,181,t,14,c)
  }
  trace(p,[58,212,528,116],[0,1,2,3,4,5,6,7,8],[[orange,[99,98,88,99,91,98,90,99,98]],[teal,[99,99,98,99,98,99,98,99,99]]],[85,90,95,100])
  label(317,374,'横向采样位置   /   等间隔编号',14)
  return page('三个拼缝处的亮度低谷在校正后减弱','以参考亮度 100 DN 计算，拼缝处最大偏差从 **12 DN** 降至 **2 DN**。阵列图仅示意位置。',
   row([68,32],'art:1',col([38,31,31],'table','text:1','text:2')),[p],[
   section('位置核对','橙色虚线将三条竖向拼缝与下方的采样点对齐。'),
   section('验收范围','示例只覆盖一个横向剖面。其他行及不同亮度下的偏差仍需检查。')],
   [['位置','校正前','校正后'],['2',88,98],['4',91,98],['6',90,98]])
 }
}
export const ids=['S10','T20','S31','E06','E34','S38']
