import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import {once} from 'node:events'
import {spawn,spawnSync} from 'node:child_process'
import JSZip from 'jszip'
import {layout,render} from './engine.ts'
// String-based fixture edits expect LF. Raw Windows input is covered separately below.
const readFixture=(file:string)=>fs.readFileSync(file,'utf8').replace(/\r\n?/g,'\n')
const md=readFixture('examples/battery.md')
test('native shapes and values',async()=>{
 const zip=await JSZip.loadAsync(await render(layout(md)))
 const one=await zip.file('ppt/slides/slide1.xml').async('string')
 const two=await zip.file('ppt/slides/slide2.xml').async('string')
 assert.match(one,/rightArrow/);assert.match(two,/0.6000/);assert.match(two,/1.8000/);assert.equal(two.match(/<p:pic>/g)?.length,2)
})
test('one page reflows independently',()=>{
 let a=layout(md),b=layout(md.replace('逐时计算','逐时计算'+'扩写'.repeat(18)))
 assert.notDeepEqual(a[0],b[0]);assert.deepEqual(a[1],b[1])
})
test('failed export preserves file',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'dense-')),out=path.join(dir,'deck')
 try{
 fs.writeFileSync(out+'.pptx','previous')
 fs.writeFileSync(out+'.md',md.replace('电极电势。','文'.repeat(1000)))
 const r=spawnSync(process.execPath,['cli.ts',out+'.md','--out',out])
 assert.equal(r.status,1);assert.equal(fs.readFileSync(out+'.pptx','utf8'),'previous')
 assert.match(fs.readFileSync(out+'.diagnostics.json','utf8'),/拆分/)
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
})
test('local HTTP, preview and export only',{timeout:12000},async()=>{
 const child=spawn(process.execPath,['server.ts'],{env:{...process.env,NO_BROWSER:'1',DENSE_PORT:'39781'}})
 try{
 await once(child.stdout,'data')
 const base='http://127.0.0.1:39781'
 for(const u of ['/','/pdf.min.mjs','/pdf.worker.min.mjs','/example','/app.js'])assert.equal((await fetch(base+u)).status,200)
 const post=(u,body)=>fetch(base+u,{method:'POST',headers:{'X-Dense':'1'},body})
 assert.equal((await fetch(base+'/planner.js')).status,200)
 for(const route of ['/draft','/plan','/choose'])assert.equal((await post(route,md)).status,400)
 assert.equal((await fetch(base+'/config')).status,400)
 assert.equal((await(await post('/preview',md)).json()).length,4)
 const tree=JSON.stringify({version:'0.7.3',pages:[componentSample('compose')]})
 const view=await(await post('/preview',tree)).json()
 assert.deepEqual(view,JSON.parse(JSON.stringify(layout(tree))))
 const ppt=await JSZip.loadAsync(await(await post('/export',tree)).arrayBuffer())
 assert.match(await ppt.file('ppt/slides/slide1.xml')!.async('string'),/步骤2_1/)
 assert.equal((await(await post('/export',md)).arrayBuffer()).byteLength>10000,true)
 }finally{child.kill()}
})
const chartMd=md.replace('# 混合模型','<!-- columns -->\n# 混合模型')
test('table default and column validation',()=>{
 assert.ok(layout(md)[1].items.some(i=>i.kind==='table'))
 assert.throws(()=>layout(chartMd.replace('2.3000','缺失')),/非负数/)
 assert.throws(()=>layout(chartMd.replace('预测误差（%）','预测误差')),/单位/)
 assert.equal(chartMd.replace('<!-- columns -->\n',''),md)
})
test('chart axes, ticks, units and series',async()=>{
 const zip=await JSZip.loadAsync(await render(layout(chartMd)))
 const xml=await zip.file(/charts\/chart\d+.xml$/)[0].async('string')
 for(const s of ['<c:catAx>','<c:valAx>','预测误差（%）','误差指标','<c:v>0.85</c:v>','<c:majorUnit','<c:barDir val="col"'])assert.ok(xml.includes(s),s)
 assert.equal(xml.match(/majorTickMark val="out"/g)?.length,2)
})
test('rule selection and local overrides',()=>{
 const all=layout(md)
 assert.deepEqual(all.map(p=>p.mode),['process','comparison','parallel','cause'])
 assert.equal(all[2].items.filter(i=>i.kind==='rightArrow').length,0)
 assert.equal(all[3].items.filter(i=>i.kind==='rightArrow').length,2)
 const manual=layout(md.replace('# 工况变化影响','<!-- layout:parallel -->\n# 工况变化影响'))
 assert.deepEqual(manual.slice(0,3),all.slice(0,3))
 assert.equal(manual[3].mode,'parallel')
 assert.equal(manual[3].items.some(i=>i.id==='说明正文'),true)
})
test('long columns reflow into rows without losing text',()=>{
 const txt='工况'.repeat(80)
 const p=layout('# 分析\n> 概要\n## 单项\n'+txt+'\n## 另一项\n结果\n## 第三项\n输入\n## 第四项\n观察')[0]
 assert.equal(p.arrangement,'rows')
 assert.equal(p.items.find(i=>i.id==='正文0').text.replaceAll('\n',''),txt)
})
test('compact table and grid checks',async()=>{
 const pages=layout(md)
 assert.ok(pages.every(p=>p.grid.maxRows<=2&&p.grid.maxCols<=2&&!p.warnings.length))
 assert.equal(pages[1].visual.issues.length,0)
 assert.equal(pages[1].visual.images.length,2)
 assert.ok(pages[1].visual.advice.length>0)
 const zip=await JSZip.loadAsync(await render(pages))
 const xml=await zip.file('ppt/slides/slide2.xml').async('string')
 const rows=[...xml.matchAll(/<a:tr h="(\d+)"/g)]
 assert.equal(rows.length,4)
 assert.ok(rows.every(r=>Number(r[1])/12700<=19.5))
 for(const mode of [md,chartMd])assert.equal(layout(mode)[1].items.filter(a=>a.id==='图下结论').length,1)
})
test('warn about questions and sparse text',()=>{
 assert.equal(layout('# 为什么\n> 结论\n## 观察\n样本')[0].warnings.length,2)
})
test('lead box, rich text and separate original figures',async()=>{
 const all=layout(md)
 for(const p of all){
  assert.ok(!p.items.some(a=>a.id==='主题'))
  assert.ok(p.backdrop.some(a=>a.id==='结论底色'))
  assert.ok(p.items.find(a=>a.id==='摘要').size>17)
 }
 const zip=await JSZip.loadAsync(await render(all))
 const xml=await zip.file('ppt/slides/slide2.xml').async('string')
 assert.match(xml,/13578B/)
 assert.match(xml,/平均绝对误差降低 25.0%/)
 assert.doesNotMatch(xml,/\*\*|动态工况下的模型验证/)
 assert.equal(zip.file(/ppt\/media\/.*\.png$/).length,3)
 assert.throws(()=>layout(md.replace('(car3)','(unknown)')),/缺少原图/)
})
test('illustrated page uses a left text column and paired plots above a shared conclusion',()=>{
 for(const source of [md,chartMd]){
  const page=layout(source)[1],images=page.items.filter(a=>a.kind==='image')
  const summary=page.items.find(a=>a.id==='图下结论')
  const evidence=page.items.find(a=>a.kind==='table'||a.kind==='columns')
  assert.ok(page.items.filter(a=>a.id.startsWith('正文')).every(a=>a.x+a.w<=320))
  assert.ok(evidence.x>=330&&evidence.w>580)
  assert.ok(images.every(a=>a.x>=evidence.x&&a.y>=evidence.y+evidence.h&&a.y+a.h<summary.y))
  assert.ok(images[0].x+images[0].w<images[1].x&&Math.abs(images[0].y-images[1].y)<1)
  assert.equal(summary.w,evidence.w)
 }
})
import {scanPages,sources,localPlan,validatePlan,asMarkdown,fitPage,evidencePage,evidenceContext,imageBoxes} from './web/planner.js'
const sample=JSON.parse(fs.readFileSync('examples/material.json','utf8'))
test('continuous table columns merge across two source pages',()=>{
 const row=(y,v,offset=0)=>v.map((str,i)=>({str,width:40,transform:[1,0,0,1,30+i*90+offset,y]}))
 const docs=[{height:800,page:8,items:[...row(130,['方法','误差(%)','RMSE(%)']),...row(90,['A','2.10','1.00'])]},{height:800,page:9,items:row(720,['B','1.20','0.70'])}]
 const [t]=scanPages(docs).tables
 assert.deepEqual(t.rows[2],['RMSE','1.00','0.70']);assert.equal(t.to,9)
 docs[1].items=row(720,['B','1.20','0.70'],35);assert.equal(scanPages(docs).tables.length,0)
})
test('source IDs, unsupported amounts, units and absent references',()=>{
 const list=sources('【PDF 第 7 页】\n本次验证共计20辆汽车。\n前30%用于训练。\n其余记录用于验证。')
 const proposal=localPlan(list,1);validatePlan(proposal,list,1)
 proposal[0].summary='验证共计200辆汽车。';assert.throws(()=>validatePlan(proposal,list,1),/数值/)
 proposal[0].summary='前30用于训练';proposal[0].ids=[2];assert.throws(()=>validatePlan(proposal,list,1),/数值/)
 proposal[0].ids=[99];assert.throws(()=>validatePlan(proposal,list,1),/编号/)
})
test('offline paper plan and evidence export',async()=>{
 const list=sources(sample.text),plans=validatePlan(localPlan(list,3),list,3)
 for(const plan of plans)assert.ok((await fitPage(asMarkdown(plan,list),layout)).length)
 const page=evidencePage(sample.tables[0],[],'','',evidenceContext(list))
 assert.match(page,/25.0%/);assert.match(page,/30%/);assert.equal(layout(page)[0].mode,'comparison')
})
test('fit retries split at section boundaries and keep all content',async()=>{
 const input='# 试验方案\n> 测试\n'+['第一项','第二项','第三项','第四项','第五项','第六项','第七项','第八项'].map(t=>'## '+t+'\n'+t+'内容'.repeat(105)).join('\n')+'\n@ 原文页'
 const result=await fitPage(input,layout)
 assert.ok(result.length>1)
 assert.equal(result.map(x=>x.md).join('').match(/内容/g).length,840)
 assert.ok(result.every(x=>x.md.includes('@ 原文页')))
})
test('PDF graphics state bounds',()=>{
 const box=imageBoxes({fnArray:[1,2,3,4],argsArray:[[],[200,0,0,100,40,80],[],[]]},{save:1,transform:2,paintImageXObject:3,restore:4},600,800)
 assert.deepEqual(box,[{x:40,top:620,w:200,h:100}])
})
test('flow uses four native cards, three large arrows and the source plot',async()=>{
 const p=layout(md)[0]
 assert.equal(p.arrangement,'cards')
 assert.equal(new Set(p.backdrop.filter(a=>a.id.startsWith('步骤卡')).map(a=>a.color)).size,4)
 const arrows=p.items.filter(a=>a.kind==='rightArrow')
 assert.equal(arrows.length,3)
 assert.ok(arrows.every(a=>a.w>=26&&a.h>=20))
 const xml=await (await JSZip.loadAsync(await render([p]))).file('ppt/slides/slide1.xml').async('string')
 assert.equal(xml.match(/<p:pic>/g).length,1)
 assert.equal(xml.match(/prst="rightArrow"/g).length,3)
 assert.match(xml,/0.8000/)
})
test('flow only, paired figures and parallel override',()=>{
 const pure=md.split('![模拟循环')[0]
 assert.equal(layout(pure)[0].arrangement,'cards')
 const paired=md.replace(/<!-- inset -->[\s\S]*?\n@ 演示数据/,'@ 演示数据').replace('![模拟循环','![同图验证](cycle)\n![模拟循环').replace(/^\+ .*$/gm,'')
 assert.equal(layout(paired)[0].items.filter(a=>a.kind==='image').length,2)
 assert.ok(!layout('<!-- layout:parallel -->\n'+md)[0].items.some(a=>a.kind==='rightArrow'))
})
import {additions,addSentence} from './web/planner.js'
test('arrow placement and hidden references in every slide',async()=>{
 const pages=layout(md),zip=await JSZip.loadAsync(await render(pages))
 for(const [i,p] of pages.entries()){
  assert.ok(p.source)
  const xml=await zip.file('ppt/slides/slide'+(i+1)+'.xml').async('string')
  assert.doesNotMatch(xml,/演示数据 · 虚构算例|来源：|论文第|name="来源"/)
 }
 const p=pages[3],start=p.items.find(v=>v.id==='小标题0').y
 for(const a of p.items.filter(v=>v.kind==='rightArrow'))assert.equal(a.y+a.h/2,(start+443)/2)
})
test('density excludes decorations, compares draft to verified table',()=>{
 const a=layout(md.replace(/<!-- inset -->[\s\S]*?\n@ 演示数据/,'+ 误差更高。\n@ 演示数据'))[0]
 const b=layout(md)[0]
 const zone=p=>p.regions.find(r=>r.name==='图旁解读')
 assert.ok(zone(a).advice&&zone(a).fill<35)
 assert.equal(zone(b).values,6)
 assert.ok(!zone(b).advice&&zone(b).fill>zone(a).fill)
 assert.ok(!b.backdrop.some(v=>v.id.startsWith('图解卡')))
})
test('supplement cites the excerpt and does not repeat it',()=>{
 const page='# 容量估计\n> 电池容量\n## 电池充电记录\n- 每月汇总充电记录。'
 const list=sources('【第 8 页】\n电池充电记录覆盖 29 个月。\n温度传感器每秒采样。')
 const region=layout(page)[0].regions
 const [hit]=additions(page,region,list)
 const next=addSentence(page,hit)
 assert.match(next,/覆盖 29 个月。\n@ 第 8 页/)
 assert.equal(additions(next,region,list).length,0)
})
import {inkBounds} from './web/planner.js'
test('semantic cues flag restatements while preserving numbers and direction',()=>{
 const page=layout('# 预测验证\n> 模型对比\n## 误差\n- 混合模型的平均绝对误差下降了22%。\n- 结果表明混合模型的MAE降低22%。\n- 混合模型的MAE降低12%。\n- 混合模型的MAE提高22%。\n- 混合模型的MAE未降低22%。')[0]
 const r=page.regions[0]
 assert.equal(r.repeats.length,1)
 assert.equal(r.points,4)
 assert.ok(r.distinct<r.fill)
 assert.match(r.advice,/重复/)
 assert.equal(additions('## 误差\n混合模型',page.regions,[]).length,0)
})
test('white and transparent margins are excluded without deleting interior whitespace',()=>{
 const rgba=new Uint8ClampedArray(100*80*4).fill(255)
 assert.equal(inkBounds(rgba,100,80),null)
 rgba.fill(0,0,4)
 assert.equal(inkBounds(rgba,100,80),null)
 for(const k of [20*100+10,59*100+89])rgba[k*4]=0
 assert.deepEqual(inkBounds(rgba,100,80),{x:.1,y:.25,w:.8,h:.5})
})
import {figureTitle,rankPictures,chooseVariant,layoutOptions,methodContrast} from './web/planner.js'
test('caption follows the image column and subfigure ID',()=>{
 const box={x:100,top:40,w:180,h:100}
 const items=['（a）车辆1','（b）车辆2'].map((str,i)=>({str,width:60,transform:[1,0,0,1,142+200*i,240]}))
 assert.equal(figureTitle(box,items,400),'（a）车辆1')
 assert.equal(figureTitle({...box,x:300},items,400),'（b）车辆2')
 const figures=items.map((s,i)=>({caption:s.str,id:i,page:8}))
 assert.equal(rankPictures(figures,'车辆 2 在相同路段完成验证',[8])[0].f.id,1)
 assert.deepEqual(rankPictures(figures,'车辆 12 在相同路段完成验证',[8]),[])
 assert.deepEqual(rankPictures(figures,'车辆 2 在相同路段完成验证',[19]),[])
})
test('flow does not imply causal links between compared methods',async()=>{
 const src='# 三种方法对比\n> 采样误差导致偏差。\n## 方法一\n使用温度。\n## 方法二\n使用电压。'
 const options=layoutOptions(src)
 assert.ok(options.every(o=>layout(o.md)[0].mode==='parallel'))
 const chosen=await chooseVariant([...options,{md:'invalid',bonus:500}],layout)
 assert.equal(chosen.errors.length,1)
 assert.equal(chosen.valid.length,2)
 const flow=layoutOptions(src.replace('三种方法对比','处理流程'))
 assert.equal(layout(flow[0].md)[0].mode,'process')
})
test('table anchors matching methods and rejects unrelated series',()=>{
 const d=JSON.parse(fs.readFileSync('examples/material.json','utf8')),s=sources(d.text)
 const plan=methodContrast(s,d.tables[0])
 assert.equal(plan.sections.length,3)
 validatePlan([plan],s,1)
 d.tables[0].rows[0][1]='其他模型'
 assert.equal(methodContrast(s,d.tables[0]),null)
})
import {gradedRuns,scoreContrast} from './web/planner.js'
test('native bullets use a hanging indent and one symbol per list item',async()=>{
 const doc='# 试验\n> 结论\n## 检查\n- ◆ 记录**输入**。核对单位。\n- ✓ 关闭设备。\n- ➢ 再次观察。\n- ■ 标记图例。'
 const z=await JSZip.loadAsync(await render(layout(doc)))
 const xml=await z.file('ppt/slides/slide1.xml').async('string')
 assert.equal(xml.match(/<a:buChar /g).length,4)
 for(const mark of '◆✓➢■')assert.ok(xml.includes('buChar char="'+mark+'"'))
 assert.ok(xml.includes('marL="177800" indent="-177800"'))
 assert.doesNotMatch(xml,/name="正文0点/)
})
test('paired tables and charts remain native and nonoverlapping',async()=>{
 const source=fs.readFileSync('examples/health.md','utf8')
 const pages=layout(source)
 assert.equal(pages.length,3)
 for(const p of pages){assert.equal(p.arrangement,'paired');assert.ok(p.regions.every(r=>r.blank<=2&&r.fill>=35))}
 const zip=await JSZip.loadAsync(await render(pages))
 for(const i of [1,2,3]){
  const xml=await zip.file('ppt/slides/slide'+i+'.xml').async('string')
  assert.equal((xml.match(i===3?/<p:pic>/g:/<a:tbl>/g)||[]).length,2)
  assert.ok(xml.includes('<a:buChar char="◆"/>'))
 }
})
test('graded runs need a complete grid and identify a reversal',()=>{
 const items=[]
 const add=(fields,y)=>fields.forEach((str,j)=>items.push({str,width:20,transform:[1,0,0,1,50*j,y]}))
 add(['表3.5异常分数'],700);add(['健康','无','0.21','0.00','0.00','0.00'],680)
 let y=660
 for(const [i,kind] of ['退磁','卡滞','磨损'].entries())for(const level of ['50%','100%']){
  add([kind,level,'2.0',...(i===1&&level==='50%'?['0.42','0.37','0.00']:['0','0','0'].map((v,j)=>i===j?'0.98':'0.00'))],y);y-=20
 }
 const d=gradedRuns({page:65,items})
 assert.match(scoreContrast(d),/卡滞的最高分项/)
 assert.equal(gradedRuns({page:65,items:items.slice(0,-1)}),null)
})
import {parseFlow,documentText,pageDocument} from './web/protocol.js'
const jsonExample=fs.readFileSync('examples/flow.json','utf8')
test('JSON, Markdown, branch and return link round trip',async()=>{
 const draft=documentText(jsonExample)
 const p=layout(jsonExample)
 assert.deepEqual(layout(JSON.stringify(pageDocument(draft))),p)
 assert.equal(p.length,2)
 assert.deepEqual(p.map(q=>q.items.filter(a=>a.kind==='flowNode').length),[7,5])
 const file=await JSZip.loadAsync(await render(p))
 for(const [i,count] of [6,5].entries()){
  const xml=await file.file('ppt/slides/slide'+(i+1)+'.xml').async('string')
  assert.equal(xml.match(/<p:cxnSp>/g).length,count)
  assert.equal(xml.match(/<a:stCxn /g).length,count)
  assert.equal(xml.match(/<a:endCxn /g).length,count)
  assert.match(xml,/prst="diamond"/)
  assert.doesNotMatch(xml,/<p:pic>/)
  if(i)assert.match(xml,/prstDash val="dash"/)
 }
})
test('standalone flow directions, chains and unsupported syntax',()=>{
 for(const dir of ['TB','TD','LR','RL','BT']){
  const page=layout('graph '+dir+';A(准备) --> B[测试] --> C((结束))')[0]
  assert.equal(page.items.filter(q=>q.kind==='flowEdge').length,2)
 }
 assert.throws(()=>parseFlow('flowchart LR\nA --> A'),/自环/)
 assert.throws(()=>parseFlow('flowchart LR\nA --> B\nclick A "url"'),/第 3 行/)
 assert.throws(()=>layout('{"pages":[{"title":"测试","layout":"flow"}]}'),/mermaid/)
 const raw=fs.readFileSync('examples/health.md','utf8')
 assert.deepEqual(layout(JSON.stringify(pageDocument(raw))),layout(raw))
})
test('model diagram numbers require references',()=>{
 const p={mode:'process',title:'用例评审',summary:'录入后评审',ids:[1],sections:[{heading:'提交',points:[{text:'录入后评审',ids:[1]}]}],mermaid:'graph LR\nA[提交] --> B[等待99秒]'}
 assert.throws(()=>validatePlan([p],sources('录入后评审用例。'),1),/99/)
 p.mermaid='graph LR\nA[提交] --> B[评审]'
 assert.equal(layout(asMarkdown(p,sources('录入后评审用例。')))[0].mode,'flow')
})
test('structured table is editable and process draft offers flow alternative',()=>{
 const src=JSON.stringify({pages:[{title:'误差比较',summary:'测点比较',sections:[{heading:'数据',points:['同期采集。']}],table:[['偏差（%）','甲','乙'],['均值',1,2]]}]})
 assert.equal(layout(src)[0].items.find(x=>x.kind==='table').cells[1][2],'2')
 assert.ok(layoutOptions('# 试验流程\n> 按顺序执行。\n## 准备\n连接设备。\n## 核对\n确认参数。').some(v=>v.md.includes('mermaid')))
})

import {palettes,themeData,splitTheme} from './web/protocol.js'
test('配色随 JSON 和 Markdown 往返，兼容旧稿',()=>{
 const doc={...JSON.parse(jsonExample),theme:'rmb50'}
 assert.equal(pageDocument(documentText(JSON.stringify(doc))).theme,'rmb50')
 assert.equal(layout(md)[0].theme,'classic')
 assert.throws(()=>splitTheme('<!-- theme:bad -->\n# 测试'),/未知配色/)
})
test('所有主题的标题、正文和强调文本对比度至少为 4.5',()=>{
 const lum=(c:string)=>[0,2,4].reduce((s,i,j)=>{
  const v=parseInt(c.slice(i,i+2),16)/255
  return s+[.2126,.7152,.0722][j]*(v<=.04045?v/12.92:((v+.055)/1.055)**2.4)
 },.05)
 for(const key of Object.keys(palettes)){
  const {map,mark,ink,paper,accents}=themeData(key)
  for(const h of accents.slice(1,5))assert.ok(lum('FFFFFF')/lum(h)>=4.5,key+' '+h)
  for(const bg of [paper,'EAF5F3','EAF1F8','E9F3F8','E7F4F5','E5F5EF','E1F3F0'])
   for(const fg of [mark,ink])assert.ok(lum(map[bg]||bg)/lum(fg)>=4.5,key+' '+bg+' '+fg)
 }
})
test('导出同步图表和文字颜色，保留原始示例插图',async()=>{
 const pages=layout('<!-- theme:rmb -->\n'+chartMd)
 const z=await JSZip.loadAsync(await render(pages))
 const chart=await z.file(/charts[/]chart[0-9]+[.]xml$/)[0].async('string')
 assert.match(chart,/20695D/)
 assert.match(chart,/13578B/)
 assert.match(await z.file('ppt/slides/slide1.xml')!.async('string'),/13578B/)
 const im=pages[0].items.find(a=>a.kind==='image')!
 assert.ok(Buffer.from(im.data.split(',')[1],'base64').equals(await z.file('ppt/media/image-1-1.png')!.async('nodebuffer')))
})

const sample6=readFixture('examples/design.md')
test('四项校核互相独立，系统分层和阶段计划按各自结构排版',()=>{
 const pages=layout(sample6)
 assert.deepEqual(pages.map(p=>p.arrangement),['grid','layers','timeline'])
 assert.ok(pages.every(p=>p.regions.length===4&&!p.items.some(a=>a.kind==='rightArrow')))
 for(const p of pages)assert.equal(p.items.filter(a=>a.bullet).length,p.arrangement==='grid'?12:8)
 assert.equal(layout(sample6.replace('测试细则校核','测试流程'))[0].mode,'process')
})
test('JSON 强制版式往返、主题与文字完整性',async()=>{
 const doc=pageDocument(sample6)
 doc.pages.forEach((p,i)=>p.layout=['grid','layers','timeline'][i])
 const raw=documentText(JSON.stringify(doc))
 assert.deepEqual(pageDocument(raw).pages.map(p=>p.layout),['grid','layers','timeline'])
 const pages=layout(raw)
 const z=await JSZip.loadAsync(await render(pages))
 for(const [i,p] of pages.entries()){
  const xml=await z.file('ppt/slides/slide'+(i+1)+'.xml')!.async('string')
  assert.match(xml,/buChar/);assert.match(xml,/13578B/)
  for(const a of p.items.filter(a=>a.bullet))assert.ok(xml.replace(/<[^>]*>/g,'').includes(a.text.replaceAll('\n','')))
 }
})
test('固定版式拒绝无效内容，不丢弃素材',()=>{
 const doc=pageDocument(sample6)
 const p=doc.pages[0];p.layout='grid'
 const run=()=>layout(JSON.stringify(doc))
 p.sections.pop();assert.throws(run,/4 个小节/)
 p.layout='layers';p.sections[0].formula='A + B';assert.throws(run,/仅支持文字/)
 delete p.sections[0].formula;p.sections[0].points=['正文'.repeat(290)];assert.throws(run,/拆页/)
})

import {decideLayout,assetManifest,chooseRequest} from './web/planner.js'
const slides7=splitTheme(sample6).body.split('\n---\n')
test('原始 CRLF 文稿直接试排，保留三页首选版式和四页图文内容',async()=>{
 const windows=(file:string)=>fs.readFileSync(file,'utf8').replace(/\r?\n/g,'\r\n')
 const design=windows('examples/design.md'),battery=windows('examples/battery.md')
 for(const raw of [design,battery])assert.ok(raw.includes('\r\n---\r\n'))
 const {report}=await selectPages(design)
 assert.deepEqual(report.map(p=>p.candidates[0].name),['四宫格','分层架构','时间轴'])
 const pages=layout(battery)
 assert.equal(pages.length,4)
 assert.deepEqual(pages,layout(md))
})
test('白底覆盖全部配色，湖蓝主调包含分区辅助色',async()=>{
 for(const theme of Object.keys(palettes)){
  const z=await JSZip.loadAsync(await render(layout('<!-- theme:'+theme+' -->\n'+slides7[0])))
  const xml=await z.file('ppt/slides/slide1.xml')!.async('string')
  assert.match(xml,/<p:bg>[^]*?val="FFFFFF"[^]*?<\/p:bg>/)
  if(theme==='blue')for(const rgb of ['223D65','10575B','693A82','834519'])assert.ok(xml.includes(rgb))
 }
})
test('试排候选由本地排版确定，模型仅能选已有结果，失败回退',async()=>{
 assert.equal(slides7.length,3)
 for(const [i,md] of slides7.entries()){
  const local=await decideLayout(md,[],layout)
  assert.equal(local.pick.name,['四宫格','分层架构','时间轴'][i])
  assert.ok(local.valid.length>=2)
  const ai=await decideLayout(md,[],layout,async q=>{
   assert.ok(q.candidates.every(c=>c.font>0))
   return {index:1,reason:'对应内容关系',md:'恶意改稿'}
  })
  assert.equal(ai.pick.md,local.valid[1].md)
  assert.match(ai.pick.note,/外部选版/)
  const fallback=await decideLayout(md,[],layout,async()=>({index:22,reason:'无效'}))
  assert.equal(fallback.pick.md,local.pick.md)
  assert.match(fallback.pick.note,/本地试排/)
 }
})
test('保留专用图文页，候选只包含图题和已测量指标',async()=>{
 const page=documentText(jsonExample).split('\n---\n')[0]
 const result=await decideLayout(page,[],layout,()=>{throw Error('不要调用')})
 assert.equal(result.pick.md,page)
 const q=chooseRequest(slides7[0]+'\n[p]: data:image/png;base64,xyz',result)
 assert.ok(!JSON.stringify(q).includes('base64'))
})
test('素材索引关联页码、单位和实际使用页，排除位图内容',()=>{
 const m=assetManifest('a.pdf',[{title:'误差（%）',from:2,to:3,rows:[['值']]}],[{id:'x',caption:'电压（V）',page:2,data:'bytes'}],[{md:'![图](x)'}])
 assert.deepEqual(m.figures[0].slides,[1]);assert.deepEqual(m.tables[0].units,['%'])
 assert.ok(!JSON.stringify(m).includes('bytes'))
})

import {selectPages} from './select.ts'
test('Skill 逐页挑选，保留指定版式和源文件内容',async()=>{
 const preview=await selectPages(sample6)
 assert.deepEqual(preview.report.map(p=>p.candidates[0].name),['四宫格','分层架构','时间轴'])
 const selected=await selectPages(sample6,{'1':1})
 assert.equal(layout(selected.markdown)[0].arrangement,'cards')
 assert.equal((await selectPages(selected.markdown)).markdown.trim(),selected.markdown.trim())
 assert.equal((await selectPages(jsonExample)).report[0].fixed,true)
 await assert.rejects(()=>selectPages(sample6,{'1':-1}),/候选不存在/)
})

test('蓝色强调、绿色优点和红色警示在所有主题中保持一致',async()=>{
 const pages=Object.keys(palettes).map(k=>layout('<!-- theme:'+k+' -->\n# 结果判读\n> **误差**++下降++，但^^峰值低估^^。\n## 验证\n- 需要复核。')[0])
 const z=await JSZip.loadAsync(await render(pages))
 for(const [i,p] of pages.entries()){
  assert.equal(p.items.find(a=>a.id==='摘要').text,'误差下降，但峰值低估。')
  const xml=await z.file('ppt/slides/slide'+(i+1)+'.xml')!.async('string')
  for(const [text,color] of [['误差','13578B'],['下降','087049'],['峰值低估','B12732']]){
   const run=xml.match(/<a:r>.*?<\/a:r>/g)?.find(r=>r.includes('<a:t>'+text+'</a:t>'))
   assert.ok(run?.includes(color),p.theme+' '+text)
  }
 }
})
test('普通数字表和关键词无自动红绿评价',async()=>{
 const p=layout('<!-- theme:blue -->\n'+md)[1]
 const z=await JSZip.loadAsync(await render([p]))
 const xml=await z.file('ppt/slides/slide1.xml')!.async('string')
 const table=xml.match(/<a:tbl>.*?<\/a:tbl>/s)?.[0]
 assert.ok(table?.includes('163F70')&&!/B12732|087049|A32839/.test(table))
 assert.equal(themeData('rmb100').key,'blue')
})

import {structureReview} from './web/planner.js'
const definitions=md.split(/^---\s*$/m)[2].trim()
test('设计案例 01 · 并列指标三行对齐，公式同线，无方向暗示',async()=>{
 const p=layout(definitions)[0]
 assert.equal(p.arrangement,'cards')
 assert.equal(p.mode,'parallel')
 assert.equal(p.alignedRows,3)
 for(const suffix of ['','分项1','分项2']){
  const ys=[0,1,2].map(i=>p.items.find(a=>a.id==='正文'+i+suffix)!.y)
  assert.equal(new Set(ys).size,1)
 }
 const formulas=p.items.filter(a=>a.id.startsWith('关系式'))
 assert.equal(formulas.length,3)
 assert.equal(new Set(formulas.map(a=>a.y)).size,1)
 assert.ok(formulas.every(a=>a.size>=15))
 assert.equal(structureReview(p).shortTails,0)
 const z=await JSZip.loadAsync(await render([p]))
 const xml=await z.file('ppt/slides/slide1.xml')!.async('string')
 assert.doesNotMatch(xml,/rightArrow/)
 assert.equal(xml.match(/<a:buChar/g)?.length,9)
})
test('定义页保留分栏备选，模型误判流程时也不会串联概念',async()=>{
 const r=await decideLayout(definitions,[],layout,null,'process')
 assert.equal(r.pick.name,'并列卡片')
 assert.ok(r.valid.some(v=>v.name==='分栏'))
 assert.ok(r.valid.every(v=>!layout(v.md)[0].items.some(a=>a.kind==='rightArrow')))
 const doc=await selectPages(definitions,{'1':1})
 assert.equal(layout(doc.markdown)[0].arrangement,'columns')
})
test('不齐的分点保留原文，超长公式可回退到宽行',()=>{
 const p=layout(definitions.replace('- 电流测量','- 核对初始值。\n- 电流测量'))[0]
 assert.equal(p.alignedRows,0)
 assert.ok(p.items.some(a=>a.text?.includes('核对初始值')))
 const wideInput=definitions.replace('当前可用容量\n-', '当前可用容量（考虑当前温度及对应工作状态下的可用容量）\n-')
 assert.match(wideInput,/对应工作状态/)
 const wide=layout(wideInput)[0]
 assert.ok(wide.items.some(a=>a.text?.replaceAll('\n','').includes('对应工作状态')))
})
test('结构检查识别单字尾行，普通分栏不获得标题栏加分',()=>{
 const p=layout('<!-- layout:parallel -->\n'+definitions)[0]
 assert.equal(structureReview(p).bars,0)
 const a=p.items.find(a=>a.bullet)!
 a.text='测试换行\n量。'
 assert.ok(structureReview(p).shortTails>0)
})

import {components,componentSample,componentManual} from './web/protocol.js'

test('组件手册所有示例可直接预览及导出',async()=>{
 const samples=[...componentManual().matchAll(/```json\n([\s\S]*?)\n```/g)].map(m=>JSON.parse(m[1]))
 assert.equal(samples.length,12)
 const pages=samples.flatMap(doc=>layout(JSON.stringify(doc)))
 assert.deepEqual(samples.map(d=>d.pages[0].layout),Object.keys(components))
 const z=await JSZip.loadAsync(await render(pages))
 assert.equal(z.file(/^ppt\/slides\/slide\d+\.xml$/).length,12)
})
test('严格版式检查包含页码、小节位置及修正建议',()=>{
 const run=p=>documentText(JSON.stringify({version:'0.7.3',pages:[componentSample('flow'),p]}))
 const g=componentSample('grid')
 g.sections.pop();assert.throws(()=>run(g),/第 2 页.*4 个小节/)
 const c=componentSample('cards')
 c.sections[1].points='输入错误';assert.throws(()=>run(c),/第 2 页.*sections\[1\].points/)
 assert.throws(()=>run({...componentSample('auto'),aside:'丢失字段'}),/未知页面字段/)
 assert.throws(()=>run({...componentSample('comparison'),table:null}),/table/)
 assert.throws(()=>run({...componentSample('cards'),mermaid:'graph LR'}),/使用 flow/)
})

test('宿主从独立工作目录用标准输入试排、选版、生成，拒绝覆盖',()=>{
 const temp=fs.mkdtempSync(path.join(os.tmpdir(),'dense-agent-'))
 try{
  const call=(args,input=sample6)=>{
   const p=spawnSync(process.execPath,[path.resolve('agent.ts'),...args],{cwd:temp,input,encoding:'utf8'})
   const r=JSON.parse(p.stdout)
   assert.equal(p.status,r.ok?0:1)
   return r
  }
  assert.equal(call(['components']).components.length,12)
  const probe=call(['inspect','-'])
  assert.equal(probe.pages[0].candidates[0].name,'四宫格')
  assert.equal(fs.readdirSync(temp).length,0)
  fs.writeFileSync(path.join(temp,'选择.json'),'{"1":1}')
  const args=['render','-','--choices','选择.json','--out','成果 1.pptx']
  const r=call(args)
  assert.equal(r.pages[0].arrangement,'cards')
  assert.deepEqual(r.pages.slice(1).map(p=>p.arrangement),['layers','timeline'])
  const data=fs.readFileSync(r.file)
  assert.equal(data.subarray(0,2).toString(),'PK')
  assert.match(call(args).error,/已存在/)
  assert.ok(fs.readFileSync(r.file).equals(data))
  assert.equal(call(['inspect','-'],'{"pages":[]}').ok,false)
 }finally{fs.rmSync(temp,{recursive:true,force:true})}
})
test('项目不包含模型网络客户端或密钥配置',()=>{
 for(const f of ['server.ts','web/app.js','web/planner.js','web/index.html','agent.ts','bundle.cjs','cli.ts']){
  assert.doesNotMatch(fs.readFileSync(f,'utf8'),/MODEL_URL|MODEL_KEY|MODEL_NAME|chat\/completions|requestModel|sendModel|connTest|模型设置/)
 }
})

import {projectStore} from './project.ts'
import {mergePages,connect} from './web/sync.js'
test('不同页面可合并，标题、同页或主题冲突必须保留副本',()=>{
 const a=sample6,b=a.replace('遗漏步骤','漏项'),c=a.replace('原始码值','原始编码')
 const combined=mergePages(a,b,c)
 assert.ok(combined?.includes('漏项')&&combined?.includes('原始编码'))
 assert.equal(mergePages(a,b,a.replace('遗漏步骤','遗漏环节')),null)
 assert.equal(mergePages(a,b,c.replace('测试平台分层','平台职责')),null)
 assert.equal(mergePages(a,a.replace('theme:blue','theme:rmb'),a.replace('theme:blue','theme:rmb10')),null)
})
test('项目版本只追加，拒绝过期保存及错误文稿',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'project-store-'))
 try{
  const store=projectStore(dir)
  assert.equal(store.status().revision,0)
  assert.equal(store.commit(0,sample6).revision,1)
  assert.throws(()=>store.commit(0,md),/版本冲突/)
  assert.throws(()=>store.commit(1,'invalid'))
  assert.equal(store.status().revision,1)
  assert.throws(()=>store.progress(0,'旧进度',50),/版本冲突/)
  store.progress(1,'检查版式',60)
  assert.equal(store.status().activity.percent,60)
  store.commit(1,md)
  assert.equal(store.status().activity,null)
  assert.ok(store.snapshot(1).markdown.includes('测试细则校核'))
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
})
test('网页同步与独立 Agent 进程往返，进度、冲突、检出、导出',{timeout:45000},async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'共享 稿件-'))
 const tool=path.resolve('agent.ts'),server=path.resolve('server.ts')
 const child=spawn(process.execPath,[server,'--project',dir],{env:{...process.env,NO_BROWSER:'1',DENSE_PORT:'39782'},cwd:os.tmpdir()})
 const orig={fetch:global.fetch,setInterval:global.setInterval,window:global.window}
 let poll,draft='示例',isValid=true,backup=''
 const els={},$=k=>els[k]??={close(){},showModal(){}}
 const agent=(...args)=>{
  const p=spawnSync(process.execPath,[tool,...args,'--project',dir],{cwd:dir,encoding:'utf8'})
  return JSON.parse(p.stdout)
 }
 try{
  await once(child.stdout,'data')
  global.fetch=(u,init)=>orig.fetch('http://127.0.0.1:39782'+u,init)
  global.window={addEventListener(){}}
  global.setInterval=f=>{poll=f;return 1}
  await connect({$,read:()=>draft,apply:m=>draft=m,save:m=>backup=m,valid:()=>isValid,busy:()=>false})
  global.setInterval=orig.setInterval
  assert.equal(agent('status').revision,0)
  assert.equal((await fetch('/sync/status')).status,400)
  assert.equal((await fetch('/sync/plan')).status,400)
  const access=$('budgetOpen').syncPlan
  assert.equal((await access()).planRevision,0)
  assert.equal((await access({base:0,spec:demoSpec()})).planRevision,1)
  assert.equal(agent('plan-show').pages,6)
  assert.equal(agent('plan-save',path.resolve('examples/defense.json'),'--base','1').planRevision,2)
  await assert.rejects(access({base:1,spec:demoSpec()}),/方案冲突/)
  assert.equal((await access()).pages,16)
  assert.equal(agent('status').revision,0)
  fs.writeFileSync(path.join(dir,'draft.md'),sample6)
  assert.equal(agent('publish','draft.md','--base','0').revision,1)
  agent('progress','核对版式','--percent','65','--base','1')
  await poll()
  assert.match(draft,/测试细则校核/)
  assert.match($('syncJob').textContent,/65%/)
  const oldPrompt=global.prompt
  try{global.prompt=()=> '精简第一页标题';await $('requestAgent').onclick()}finally{global.prompt=oldPrompt}
  assert.equal(agent('brief').tasks[0].text,'精简第一页标题')
  assert.match($('requestAgent').textContent,/待办 1/)
  draft=draft.replace('测试细则校核','人工复核记录')
  await $('saveRev').onclick()
  assert.equal(agent('status').revision,2)
  assert.match(agent('checkout').markdown,/人工复核记录/)
  assert.equal(agent('publish','draft.md','--base','1').current,2)
  const out=agent('render','--base','2','--out','final.pptx')
  assert.equal(out.revision,2)
  const z=await JSZip.loadAsync(fs.readFileSync(out.file))
  assert.match(await z.file('ppt/slides/slide1.xml').async('string'),/人工复核记录/)
  await poll()
  assert.match($('syncJob').textContent,/100%/)
  draft=draft.replace('人工复核记录','本地修改')
  agent('publish','draft.md','--base','2')
  await poll()
  assert.equal($('compareRev').hidden,false)
  assert.match(draft,/本地修改/)
  $('compareRev').onclick()
  $('useRemote').onclick()
  assert.match(backup,/本地修改/)
  assert.match(draft,/测试细则校核/)
  isValid=false;draft='半段文字';await $('saveRev').onclick()
  assert.equal(agent('status').revision,3)
  assert.match(agent('checkout','--revision','2').markdown,/人工复核记录/)
 }finally{
  global.fetch=orig.fetch;global.setInterval=orig.setInterval;global.window=orig.window
  child.kill();fs.rmSync(dir,{recursive:true,force:true})
 }
})

import {edit} from './editor.ts'
test('局部改稿保留示例原图，拒绝旧版本、跨页和歧义替换',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'ppt-')),store=projectStore(dir)
 try{
  store.commit(0,md,'编辑器')
  const t=store.request(1,2,'调整标题')
  const f=path.join(dir,'e.json')
  const run=(action,edits)=>{
   fs.writeFileSync(f,JSON.stringify({base:1,edits}))
   return edit(store,action,f,new Map())
  }
  const op={page:2,find:'混合模型误差最低',replace:'混合模型的误差最低'}
  for(const bad of [{find:' '},{find:'#'},{replace:'新标题\n---\n# 拆页'},{page:0},{bad:true},{replace:'长'.repeat(600)}])
   await assert.rejects(run('patch',[{...op,...bad}]))
  const preview=await run('preview-patch',[op])
  assert.equal(preview.verifiedUnchanged,3)
  assert.equal(store.status().revision,1)
  assert.doesNotMatch(JSON.stringify(preview),/base64/)
  assert.throws(()=>store.resolve(1,t.id))
  await run('patch',[op])
  assert.equal(store.snapshot().markdown,store.snapshot(1).markdown.replace(op.find,op.replace))
  await assert.rejects(run('patch',[op]),/版本冲突/)
  assert.equal(store.tasks()[0].stale,true)
  assert.throws(()=>store.request(1,1,'任务'),/版本冲突/)
  store.resolve(2,t.id)
  assert.equal(store.status().waiting,0)
  assert.deepEqual((await edit(store,'diff',undefined,new Map([['--base','1']]))).changed.map(c=>c.page),[2])
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
})
import {review,area} from './review.ts'
test('按版本审稿不夹带图片，不把背景算成内容',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'review-'))
 try{
  const store=projectStore(dir)
  store.commit(0,md)
  const report=await review(store,new Map([['--base','1'],['--page','2']]))
  assert.equal(report.pages.length,1)
  assert.equal(report.pages[0].image,null)
  assert.equal(report.visualReviewed,false)
  assert.doesNotMatch(JSON.stringify(report),/base64/)
  assert.equal(area({items:[{kind:'rect',x:0,y:0,w:960,h:540}]}).topLeft,100)
  assert.equal(area({items:[{kind:'table',x:0,y:0,w:480,h:270}]}).topLeft,0)
  assert.equal(store.status().revision,1)
  await assert.rejects(review(store,new Map([['--base','0']])),/版本冲突/)
  await assert.rejects(review(store,new Map([['--base','1'],['--page','9']])),/页码无效/)
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
})
import {compareReview} from './review.ts'
test('改版前后对照仅返回诊断，页序不明确时拒绝自动配对',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'compare-')),store=projectStore(dir)
 try{
  store.commit(0,md)
  store.commit(1,chartMd)
  const compare=(n:string,page='2')=>compareReview(store,new Map([['--base','1'],['--revision',n],['--page',page]]))
  const result=compare('2')
  assert.equal(result.pages.length,1)
  assert.equal(result.pages[0].page,2)
  assert.equal(result.visualReviewed,false)
  assert.doesNotMatch(JSON.stringify(result),/base64/)
  assert.throws(()=>compare('2','0'),/页码/)
  assert.throws(()=>compare('1'),/递增/)
  store.commit(2,md.replace('混合模型误差最低','不同题目'))
  assert.throws(()=>compare('3'),/标题/)
  assert.equal(store.status().revision,3)
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
})
test('对照报告列出新增与消除的提示',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'issues-')),s=projectStore(dir)
 try{
  const short='# 复核结果\n> 结论\n## 记录\n样本'
  const full=sample6.split(/^---/m)[0].replace('测试细则校核','复核结果')
  s.commit(0,short);s.commit(1,full);s.commit(2,short)
  const diff=(a,b)=>compareReview(s,new Map([['--base',a],['--revision',b]])).pages[0]
  assert.ok(diff('1','2').cleared.length>0)
  assert.deepEqual(diff('1','2').cleared,diff('2','3').added)
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
})

import {planBudget,budgetDraft,extractTopics} from './web/budget.js'
const demoSpec=()=>JSON.parse(readFixture('examples/budget.json'))
test('篇幅自动分配守住时长、章节和观点容量',()=>{
 for(const minutes of [1,3,5,10,15,30,60]){
  const p=planBudget({...demoSpec(),minutes})
  assert.equal(p.pages,p.outline.length)
  assert.ok(p.pages<=7)
  assert.equal(p.chapters[0].pages,1)
  assert.equal(p.outline.reduce((n,o)=>n+o.seconds,0),minutes*60)
  assert.equal(p.chapters.reduce((n,o)=>n+o.seconds,0),minutes*60)
  assert.deepEqual(p.outline.map(o=>o.page),Array.from({length:p.pages},(_,i)=>i+1))
 }
})
test('听众、目的与章节优先级改变取舍，重复观点不拆成新页',()=>{
 const s=demoSpec()
 s.topics=s.topics.slice(1);s.pages=1
 s.topics.forEach(t=>t.priority=3)
 s.goal='defense'
 assert.equal(planBudget(s).outline[0].chapter,'校核方法')
 s.audience='manager';s.goal='decision'
 assert.equal(planBudget(s).outline[0].chapter,'修订效果')
 s.topics[2].priority=5
 assert.equal(planBudget(s).outline[0].chapter,'后续处理')
 s.topics[1].points.push(s.topics[0].points[0])
 assert.throws(()=>planBudget(s),/观点重复/)
})
test('锁定页数只重算其他章节，0 排除，预算冲突不放宽',()=>{
 const s=demoSpec();s.pages=5;s.topics[2].locked=2
 assert.deepEqual(planBudget(s).chapters.map(t=>t.pages),[1,1,2,1])
 s.topics[1].locked=0
 assert.throws(()=>planBudget(s),/还缺/)
 s.pages=4
 assert.equal(planBudget(s).omitted[0].name,'校核方法')
 s.pages=2
 assert.throws(()=>planBudget(s),/已锁定/)
 s.topics[1].locked=-1
 assert.throws(()=>planBudget(s),/锁定页数/)
})
test('提取保留页码线索，证据缺失时禁止生成空白草稿',()=>{
 const topics=extractTopics('【第 3 页】\r\n# 方法\r\n样本分组｜按时间切分\r\n# 结果\r\n结果稳定。峰值未越界。')
 assert.equal(topics[0].points[0].evidence,'按时间切分【第 3 页】')
 const p=planBudget({...demoSpec(),topics})
 assert.equal(budgetDraft(p).length,2)
 topics[1].points[0].evidence=''
 assert.throws(()=>budgetDraft(planBudget({...demoSpec(),topics})),/缺少支撑/)
})
test('密集章节保留备选观点并给出提醒',()=>{
 const s=demoSpec()
 s.topics=[{name:'验证',role:'result',points:s.topics.flatMap(t=>t.points)}]
 const p=planBudget({...s,pages:1})
 assert.equal(p.outline[0].reserve.length,3)
 assert.match(p.warnings.join(' '),/备选/)
 assert.equal(budgetDraft(p)[0].refs.length,4)
})
test('方案可独立保存，过期写入不覆盖人工修改',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'bud-')),s=projectStore(dir)
 try{
  assert.equal(s.plan().planRevision,0)
  s.savePlan(0,demoSpec())
  s.savePlan(1,{...demoSpec(),minutes:3},'编辑器')
  assert.throws(()=>s.savePlan(1,demoSpec()),/方案冲突/)
  assert.equal(s.plan().seconds,180)
  assert.equal(s.plan(1).seconds,300)
  assert.equal(s.status().revision,0)
  assert.equal(s.status().planRevision,2)
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
})
test('Agent 预演、发布方案、生成草稿和按预算发布，拒绝旧方案及错页',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'budget-'))
 const run=(...args)=>JSON.parse(spawnSync(process.execPath,[path.resolve('agent.ts'),...args,'--project',dir],{cwd:dir,encoding:'utf8'}).stdout)
 try{
  const spec=path.resolve('examples/budget.json')
  const p=run('plan',spec,'--out','p.json')
  assert.equal(p.pages,6)
  assert.equal(run('plan-show').planRevision,0)
  assert.equal(run('plan-save','p.json','--base','0').planRevision,1)
  assert.equal(run('plan-draft','--plan','1','--out','draft.md').pages,6)
  assert.equal(run('publish',path.resolve('example.json'),'--base','0','--plan','1').ok,false)
  assert.equal(run('publish','draft.md','--base','0','--plan','1').count,6)
  run('plan-save',spec,'--base','1')
  assert.equal(run('render','--base','1','--plan','1','--out','stale.pptx').ok,false)
  assert.ok(!fs.existsSync(path.join(dir,'stale.pptx')))
  assert.equal(run('brief').planRevision,2)
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
})
test('同一答辩素材随时间缩放，保留结论和两组验证，草稿可排版',()=>{
 const spec=JSON.parse(readFixture('examples/defense.json'))
 for(const [minutes,pages] of [[5,5],[10,11],[15,16]]){
  const result=planBudget({...spec,minutes})
  assert.equal(result.pages,pages)
  assert.equal(result.chapters.filter(c=>c.role==='result'&&c.pages>0).length,2)
  assert.equal(result.outline.at(-1).chapter,'结论和边界')
  assert.equal(layout(budgetDraft(result).map(p=>p.md).join('\n---\n')).length,pages)
 }
})

const selectionSpec=()=>JSON.parse(readFixture('examples/selection.json'))
test('末尾必讲项与合并项同页，保留证据和原图线索，备用材料不占正文',()=>{
 const p=planBudget(selectionSpec()),draft=budgetDraft(p)
 assert.deepEqual(p.chapters.map(c=>c.pages),[1,1])
 assert.deepEqual(p.backup.map(b=>b.reason),['指定备用或同组备用','页内容量不足'])
 assert.deepEqual(p.gaps,[])
 assert.equal(p.figures[0].page,2)
 assert.equal(p.outline[1].support.at(-2).id,'mae')
 assert.ok(draft[1].refs.includes(p.figures[0].figure))
 assert.match(draft[1].md,/0.20 个百分点/)
 assert.doesNotMatch(draft[1].md,/第三个月|模拟材料图/)
 assert.deepEqual(planBudget(p.spec),p)
})
test('前置依赖递归保护，必讲和手工锁定冲突时停止',()=>{
 const s=selectionSpec()
 s.topics.unshift({name:'抽样',role:'method',points:[{id:'base',claim:'同一批记录',evidence:'仅取同一批次'}]})
 s.topics[1].points[0].needs=['base']
 assert.throws(()=>planBudget(s),/超出总预算/)
 s.pages=3
 assert.equal(planBudget(s).outline[0].id,'base')
 s.topics[0].locked=0
 assert.throws(()=>planBudget(s),/至少需要/)
 delete s.topics[0].locked
 s.topics[0].points[0].keep='backup'
 assert.throws(()=>planBudget(s),/被标为备用/)
})
test('依赖缺失可审查但不能生成草稿或按方案发布',()=>{
 const s=selectionSpec(),dir=fs.mkdtempSync(path.join(os.tmpdir(),'gap-'))
 s.topics[1].points[3].keep='auto'
 s.topics[0].locked=0
 try{
  const store=projectStore(dir),p=store.savePlan(0,s)
  assert.equal(p.gaps[0].id,'window')
  assert.throws(()=>budgetDraft(p),/缺少前置依据/)
  const md=path.join(dir,'draft.md')
  fs.writeFileSync(md,budgetDraft(planBudget(selectionSpec())).map(o=>o.md).join('\n---\n'))
  const r=spawnSync(process.execPath,['agent.ts','publish',md,'--base','0','--plan','1','--project',dir],{encoding:'utf8'})
  assert.match(r.stdout,/缺少前置依据/)
  assert.equal(store.status().revision,0)
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
})
test('拒绝重复、前向、自引用和非法编号',()=>{
 for(const [id,needs] of [['window',[]],['first',['mae']],['first',['first']],['a b',[]]]){
  const s=selectionSpec()
  Object.assign(s.topics[0].points[1],{id,needs})
  assert.throws(()=>planBudget(s),/编号|前置/)
 }
})
test('合并组最多四项，不能跨章或被拆开凑页数',()=>{
 const s=selectionSpec(),pts=s.topics[1].points
 pts[0].join=true
 assert.throws(()=>planBudget(s),/首项/)
 pts[0].join=false
 pts.slice(1).forEach(p=>p.join=true)
 assert.throws(()=>planBudget(s),/四项/)
 pts[2].join=false
 s.pages=4
 assert.throws(()=>planBudget(s),/最多可分配/)
 s.pages=3
 assert.deepEqual(planBudget(s).outline.map(o=>o.support.length),[0,1,2])
})
test('不同页数下材料完整归类，必讲不会进入备用',()=>{
 for(let n=1;n<=20;n++){
  const points=Array.from({length:n},(_,i)=>({claim:'判断'+i,evidence:'证据'+i,keep:i%5===0?'must':'auto',join:i%3!==0}))
  const topics=[{name:'对照',role:'result',points}]
  for(let pages=1;pages<=Math.ceil(n/3);pages++){
   let p
   try{p=planBudget({...selectionSpec(),pages,topics})}catch(e){assert.match(e.message,/超出总预算/);continue}
   const visible=p.outline.flatMap(o=>[o,...o.support])
   assert.equal(p.outline.length,pages)
   assert.ok(p.outline.every(o=>!o.join&&o.support.length<=3))
   assert.ok(!p.backup.some(b=>b.keep==='must'))
   assert.equal(visible.length+p.backup.length,n)
   assert.equal(new Set([...visible,...p.backup].map(x=>x.claim)).size,n)
  }
 }
})

import {matchSourceFigure,sourceCrop,sourcePack,illustrateDraft} from './web/planner.js'
import {PNG} from 'pngjs'
const picturePlan=()=>planBudget(JSON.parse(readFixture('examples/illustrated.json')))
const demoPics=()=>[...md.matchAll(/^\[(car\d+)\]: (data:image\/png;base64,\S+)/gm)].map(m=>({page:3,id:m[1],caption:'车辆 '+m[1].slice(3),data:m[2]}))
test('明确图号不误配近似编号，重号时按来源页消歧',()=>{
 const figures=[{id:'x',page:2,caption:'图 2 误差'},{id:'y',page:7,caption:'Fig. 2 误差'},{id:'z',page:3,caption:'图 20 误差'}]
 assert.match(matchSourceFigure('图 2','',figures).reason,/多张/)
 assert.equal(matchSourceFigure('第 7 页 图 2','',figures).f.id,'y')
 assert.equal(matchSourceFigure('图 2','',figures.slice(2)).f,undefined)
 assert.equal(matchSourceFigure('图 2','#x',[{...figures[0],caption:'第 2 页 · 图 2'}]).f,undefined)
 assert.equal(matchSourceFigure('#x','见图 20',figures).f,undefined)
})
test('同号图的对象、温度和指标冲突需要核图',()=>{
 const figures=[{id:'src',page:1,caption:'图 8 车辆 12 在 25℃ 下 SOC 的 RMSE'}]
 for(const body of ['车辆 1','-25°C','SOE','MAE'])assert.match(matchSourceFigure('图8',body,figures).reason,/不一致/)
 assert.equal(matchSourceFigure('图8','车辆 12，25°C，SOC 的 RMSE',figures).f.id,'src')
})
test('裁边保留近白色刻度和保护边距，空白图不插入',()=>{
 const rgba=new Uint8Array(100*100*4).fill(255)
 assert.throws(()=>sourceCrop(rgba,100,100),/空白/)
 rgba[4*(100*10+10)]=254
 rgba[4*(100*80+80)]=0
 assert.deepEqual(sourceCrop(rgba,100,100),{x:5,y:5,width:81,height:81})
 rgba[0]=rgba[rgba.length-2]=0
 assert.equal(sourceCrop(rgba,100,100),null)
})
test('原图包拒绝重复编号和不含 PNG 的索引',()=>{
 const [f]=demoPics()
 assert.throws(()=>sourcePack([f,f]),/重复/)
 assert.throws(()=>sourcePack([{...f,data:undefined}]),/PNG/)
 assert.throws(()=>sourcePack([{...f,caption:'图\n---'}]),/图题/)
})
test('排版失败、重复引用均保留文字和可追溯原因',async()=>{
 const p=picturePlan(),draft=budgetDraft(p),before=draft[0].md
 const fail=await illustrateDraft(p,draft,demoPics(),data=>({data}),()=>false)
 assert.equal(fail.assets.size,0)
 assert.equal(draft[0].md,before)
 assert.match(fail.report[0].reason,/未完整/)
 p.outline[0].support[0].figure='#car1'
 p.outline[0].support[0].evidence='车辆 1'
 const once=await illustrateDraft(p,draft,demoPics(),data=>({data}),()=>true)
 assert.equal(once.assets.size,1)
 assert.match(once.report[1].reason,/已使用/)
})
test('Agent 从原图包裁边，双栏配图随文稿写入 PPTX，源包不变',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'pics-'))
 try{
  const plan=projectStore(dir).savePlan(0,picturePlan().spec)
  const figures=demoPics(),pic=PNG.sync.read(Buffer.from(figures[0].data.split(',')[1],'base64'))
  const padded=new PNG({width:pic.width+300,height:pic.height+300})
  padded.data.fill(255);PNG.bitblt(pic,padded,0,0,pic.width,pic.height,150,150)
  figures[0].data='data:image/png;base64,'+PNG.sync.write(padded).toString('base64')
  const pack=JSON.stringify({figures})
  fs.writeFileSync(path.join(dir,'pack.json'),pack)
  const r=spawnSync(process.execPath,[path.resolve('agent.ts'),'plan-draft','--project',dir,'--plan',String(plan.planRevision),'--assets','pack.json','--out','draft.md'],{cwd:dir,encoding:'utf8'})
  assert.equal(r.status,0,r.stdout)
  const result=JSON.parse(r.stdout)
  assert.ok(result.media[0].crop.x>0)
  assert.ok(result.media.every(m=>m.inserted))
  assert.equal(fs.readFileSync(path.join(dir,'pack.json'),'utf8'),pack)
  const draft=fs.readFileSync(path.join(dir,'draft.md'),'utf8')
  assert.match(draft,/<!-- paired -->/)
  const deck=layout(draft)
  assert.equal(deck.length,1)
  assert.equal(deck[0].items.filter(x=>x.kind==='image').length,2)
  assert.ok(deck[0].items.filter(x=>x.kind==='image').every(x=>x.h>207))
  const zip=await JSZip.loadAsync(await render(deck))
  assert.equal((await zip.file('ppt/slides/slide1.xml').async('string')).match(/<p:pic>/g).length,2)
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
})

import {auditDeck,trialRevision} from './web/audit.js'
import {revise} from './review.ts'
const reviewPage=md.split('\n---\n')[2].trim()
const repeatedBullet=reviewPage.split('\n').find(s=>s.startsWith('- **剩余电荷量'))!
const repeatedPage=reviewPage.replace(repeatedBullet,repeatedBullet+'\n'+repeatedBullet)

test('整稿审查标出跨页重复，保留总结内容和不同数字',async()=>{
 const a='# 实验范围\n> 两组同窗验证\n## 数据\n- 每辆车使用同一批次的 24 个月记录。'
 const b=a.replace('实验范围','结论')
 const raw=[a,b,b.replace('24','12').replace('结论','边界')].join('\n---\n')
 const r=await trialRevision(raw,layout(raw),null,layout)
 assert.ok(r.before.some(x=>x.code==='repeat'&&x.page===2&&x.related===1&&x.message.includes('24')))
 assert.ok(!r.before.some(x=>x.page===3&&x.code==='repeat'&&x.message.includes('12')))
 assert.equal(r.markdown,raw)
})
test('同一张原图换编号和图题仍可追溯，双图共用结论不误报',()=>{
 const [pic]=demoPics()
 const raw=['# 对照\n> 车辆 1 的容量损失增加\n## 验证\n- 车辆 1 的误差较低。\n![车辆 1](a)',
 '# 另一个工况\n> 车辆 1 的容量损失增加\n## 验证\n- 车辆 1 的误差较低。\n![车辆 3](b)'].join('\n---\n')+'\n[a]: '+pic.data+'\n[b]: '+pic.data
 const r=auditDeck(raw,layout(raw))
 assert.ok(r.issues.some(x=>x.code==='caption-change'&&x.related===1))
 assert.ok(r.issues.some(x=>x.code==='figure-text'&&x.page===2))
 assert.doesNotMatch(JSON.stringify(r),/base64/)
 assert.ok(!auditDeck(md,layout(md)).issues.some(x=>x.code==='figure-text'))
})
test('计划按页检查判断、依据和指定原图，页数错位暂停比对',()=>{
 const plan=picturePlan(),draft=budgetDraft(plan)[0].md
 const plain=auditDeck(draft,layout(draft),plan).issues
 assert.equal(plain.filter(x=>x.code==='planned-figure').length,2)
 assert.ok(!plain.some(x=>['claim','evidence'].includes(x.code)))
 const changed=draft.replace(plan.outline[0].claim,'另一判断').replace(plan.outline[0].evidence,'待核实')
 const issues=auditDeck(changed,layout(changed),plan).issues
 for(const code of ['claim','evidence'])assert.ok(issues.some(x=>x.code===code))
 const longer=changed+'\n---\n'+reviewPage
 const mismatch=auditDeck(longer,layout(longer),plan).issues
 assert.ok(mismatch.some(x=>x.code==='page-count'))
 assert.ok(!mismatch.some(x=>x.code==='claim'))
})
test('修订仅删同节连续重复项，保留原图、主题及所有其他页',async()=>{
 const raw='<!-- theme:blue -->\n'+md.replace(repeatedBullet,repeatedBullet+'\n'+repeatedBullet)
 const r=await trialRevision(raw,layout(raw),null,layout)
 assert.equal(r.markdown,'<!-- theme:blue -->\n'+md)
 assert.deepEqual(r.changes.map(c=>c.page),[3])
 assert.ok(r.after.length<r.before.length)
 const again=await trialRevision(r.markdown,layout(r.markdown),null,layout)
 assert.equal(again.changes.length,0)
})
test('有序版式、续行、试排失败均保留原稿',async()=>{
 for(const input of ['<!-- layout:process -->\n'+repeatedPage,repeatedPage.replace(repeatedBullet+'\n'+repeatedBullet,repeatedBullet+'\n'+repeatedBullet+'\n补充条件。')]){
  assert.equal((await trialRevision(input,layout(input),null,layout)).markdown,input)
 }
 assert.equal((await trialRevision(repeatedPage,layout(repeatedPage),null,()=>{throw Error('越界')})).markdown,repeatedPage)
})
test('预演不写项目，修订生成新版本，无变化时不追加，拒绝过期稿',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'revise-')),s=projectStore(dir)
 try{
  s.commit(0,repeatedPage)
  const opts=new Map([['--base','1']])
  const preview=await revise(s,opts)
  assert.equal(preview.applied,false)
  assert.equal(s.status().revision,1)
  const result=await revise(s,opts,true)
  assert.equal(result.revision,2)
  assert.equal(result.applied,true)
  assert.deepEqual(result.before,preview.before)
  assert.deepEqual(result.after,(await review(s,new Map([['--base','2']]))).issues)
  assert.ok(s.snapshot(1).markdown.includes(repeatedPage))
  await assert.rejects(revise(s,opts,true),/版本冲突/)
  assert.equal((await revise(s,new Map([['--base','2']]),true)).revision,2)
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
})
test('审稿与修订拒绝过期方案，预算不符禁止应用',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'review-plan-')),s=projectStore(dir)
 try{
  s.commit(0,repeatedPage);s.savePlan(0,selectionSpec())
  const opts=new Map([['--base','1'],['--plan','1']])
  assert.equal((await revise(s,opts)).blocked,true)
  await assert.rejects(revise(s,opts,true),/页数/)
  s.savePlan(1,selectionSpec())
  await assert.rejects(review(s,opts),/方案已变化/)
  await assert.rejects(revise(s,opts,true),/方案已变化/)
  assert.equal(s.status().revision,1)
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
})
test('未锁定的分栏可试排卡片，已发布的版式标记只读保留',async()=>{
 const raw=readFixture('examples/review.md')
 const trial=await trialRevision(raw,layout(raw),null,layout)
 assert.equal(trial.changes[0].cards,true)
 assert.equal(trial.changes[1].removed.length,1)
 assert.equal(trial.markdown.replace('<!-- cards -->\n',''),raw.replace(repeatedBullet+'\n'+repeatedBullet,repeatedBullet))
 const selected=(await selectPages(raw)).markdown
 const locked=await trialRevision(selected,layout(selected),null,layout)
 assert.equal(locked.changes.length,1)
 assert.equal(locked.markdown,selected.replace(repeatedBullet+'\n'+repeatedBullet,repeatedBullet))
})
test('Agent 命令行整稿审查、试改、提交、复查形成独立版本',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'revision-cli-'))
 const run=(...args)=>JSON.parse(spawnSync(process.execPath,['agent.ts',...args,'--project',dir],{encoding:'utf8'}).stdout)
 try{
  assert.equal(run('publish','examples/review.md','--base','0').revision,1)
  const a=run('review','--base','1')
  assert.ok(a.issues.some(i=>i.code==='adjacent'))
  assert.equal(run('revise-preview','--base','1').revision,1)
  const result=run('revise','--base','1')
  assert.equal(result.revision,2)
  assert.equal(result.applied,true)
  assert.equal(run('revise','--base','1').ok,false)
  assert.deepEqual(run('review','--base','2').issues,result.after)
  assert.ok(run('review-diff','--base','1','--revision','2').pages[1].cleared.some(x=>x.includes('连续重复要点')))
  assert.equal(run('revise','--base','2').applied,false)
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
})

import {extractPdf} from './extract.ts'
test('嵌套 Form 坐标合成并在结束后恢复',()=>{
 const ops={save:1,restore:2,transform:3,paintFormXObjectBegin:4,paintFormXObjectEnd:5,paintImageXObject:6}
 const boxes=imageBoxes({fnArray:[3,4,3,6,5,3,6],argsArray:[[1,0,0,1,10,20],[[.5,0,0,.5,40,80]],[300,0,0,200,0,0],[],[],[200,0,0,100,0,0],[]]},ops,600,800)
 assert.deepEqual(boxes,[{x:50,top:600,w:150,h:100},{x:10,top:680,w:200,h:100}])
})
function tinyPdf(){
 const commands='BT /F1 14 Tf 15 250 Td (Chapter One) Tj ET\nq 120 0 0 90 20 60 cm /Pic Do Q\n'
 const objects=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Count 1 /Kids [3 0 R] >>',
 '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 320 320] /Resources << /Font << /F1 4 0 R >> /XObject << /Pic 6 0 R >> >> /Contents 5 0 R >>',
 '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
 '<< /Length '+commands.length+' >>\nstream\n'+commands+'endstream',
 '<< /Type /XObject /Subtype /Image /Width 2 /Height 2 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Length 12 >>\nstream\nABCDEFGHIJKL\nendstream']
 let data='%PDF-1.4\n',xref='xref\n0 7\n0000000000 65535 f \n'
 objects.forEach((obj,i)=>{xref+=String(data.length).padStart(10,'0')+' 00000 n \n';data+=(i+1)+' 0 obj\n'+obj+'\nendobj\n'})
 return data+xref+'trailer\n<< /Size 7 /Root 1 0 R >>\nstartxref\n'+data.length+'\n%%EOF\n'
}
test('本地 PDF 全文索引、指定页导图、已有目录保护',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'论文 提取-')),pdf=path.join(dir,'论文.pdf'),out=path.join(dir,'scan')
 try{
  fs.writeFileSync(pdf,tinyPdf())
  const scan=await extractPdf(pdf,out)
  assert.equal(scan.pages,1)
  assert.equal(scan.detected,1)
  assert.match(fs.readFileSync(path.join(out,'material.txt'),'utf8'),/Chapter One/)
  assert.equal(fs.existsSync(path.join(out,'figures.local.json')),false)
  await assert.rejects(extractPdf(pdf,out),/已存在/)
  await assert.rejects(extractPdf(pdf,out+'2','2'),/超出/)
  await assert.rejects(extractPdf(pdf,out+'2','1-2'),/逗号/)
  const run=spawnSync(process.execPath,['agent.ts','extract',pdf,'--figures','1','--out',out+'2'],{encoding:'utf8'})
  assert.equal(JSON.parse(run.stdout).exported,1,run.stdout)
  const f=sourcePack(JSON.parse(fs.readFileSync(path.join(out+'2','figures.local.json'),'utf8')).figures).figures[0]
  assert.equal(f.id,'p1_1')
  assert.equal(PNG.sync.read(Buffer.from(f.data.split(',')[1],'base64')).width,240)
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
})
import {normalizeResponse} from './tools/response.mjs'

function figureFixture(width=180,height=180,n=3){
 const data='data:image/png;base64,'+PNG.sync.write(new PNG({width,height})).toString('base64')
 const sections=Array.from({length:n},(_,i)=>({heading:'观察位置'+(i+1),points:['保留第 **'+(i+1)+'** 组的采样区间。','以相同口径核对各组观测值。']}))
 const page={layout:'auto',title:'各组观测差异',summary:'各组使用同一批样本。',source:'PDF p.2',sections,figures:[{id:'real_1',caption:'观测原图'}]}
 return {paper:{version:'0.7.3',theme:'blue',pages:[page]},data,pack:{figures:[{id:'real_1',data}]}}
}
test('单张原图自动分区，原始比例、强调、定位、正文和图题均保留',async()=>{
 for(const ratio of [1,2]){
  const {paper,data}=figureFixture(180*ratio)
  const input=JSON.stringify({...paper,assets:{real_1:data}})
  const p=layout(input)[0],pic=p.items.find(i=>i.kind==='image')!
  assert.equal(p.arrangement,'figure')
  assert.ok(Math.abs(pic.w/pic.h-ratio)<1e-8&&pic.w*pic.h>960*540*.20)
  assert.equal(pic.data,data)
  assert.equal(p.regions.length,4)
  assert.equal(p.items.filter(i=>/^正文/.test(i.id)).length,6)
  assert.ok(p.items.find(i=>i.id==='正文0')!.runs.flat().some(r=>r.strong&&r.text==='1'))
  assert.equal(p.items.find(i=>i.id==='图题0')?.text,'观测原图')
  const result=await selectPages(input)
  assert.equal(layout(result.markdown)[0].arrangement,'figure')
  assert.equal((await JSZip.loadAsync(await render([p]))).file(/ppt\/media\/.*\.png$/).length,1)
 }
})
test('自动图文不改写显式卡片、流程、双图或指定项目符号',()=>{
 const {paper,data}=figureFixture()
 const p=paper.pages[0]
 const get=()=>layout(JSON.stringify({...paper,assets:{real_1:data}}))[0]
 for(const k of ['cards','process','parallel']){
  p.layout=k
  assert.equal(get().arrangement,'cards')
 }
 p.layout='auto'
 p.figures.push({...p.figures[0],caption:'第二张原图'})
 assert.equal(get().items.filter(i=>i.kind==='image').length,2)
 p.figures.pop()
 p.sections[0].points[0]='◆ 位置核验'
 assert.equal(get().items.find(i=>i.id==='正文0')?.bullet,'◆')
})
test('超量配图页区分小节数量、标题宽度、正文行数，试排报告真实页码',async()=>{
 const {paper,data}=figureFixture()
 const p=structuredClone(paper.pages[0])
 paper.pages.push(p)
 const get=()=>selectPages(JSON.stringify({...paper,assets:{real_1:data}}))
 p.sections[1].points=['同一工况下验证观测记录。'.repeat(80)]
 await assert.rejects(get(),/第 2 页.*观察位置2.*精简约 \d+ 行/)
 p.sections[1].heading='过长的小标题'.repeat(11)
 await assert.rejects(get(),/第 2 页.*小标题/)
 p.sections.push(p.sections[0],p.sections[0])
 await assert.rejects(get(),/第 2 页.*5 个小节/)
})
test('模型响应兼容单稿、嵌套双稿、双围栏和 CRLF，按引用绑定原图',()=>{
 const {paper,pack,data}=figureFixture()
 const talk={...paper,pages:[...paper.pages,...paper.pages]}
 const fenced=v=>'```json\r\n'+JSON.stringify(v)+'\r\n```'
 const single=normalizeResponse(JSON.stringify(paper),pack)
 assert.equal(single.docs[0].name,'pages')
 for(const v of [JSON.stringify({brief:paper,talk}),fenced({version:'0.7.3',theme:'blue',brief:paper,talk}),'说明\r\n'+fenced(talk)+'\r\n速讲稿\r\n'+fenced(paper)+'\r\n完成']){
  const {docs}=normalizeResponse(v,pack)
  assert.equal(docs.length,2)
  assert.deepEqual(docs.find(d=>d.name==='brief').value.pages,paper.pages)
  assert.deepEqual(docs.find(d=>d.name==='talk').value.assets,{real_1:data})
 }
})
test('模型响应不得混入伪造素材、歧义稿、截断或含未知字段的内容',()=>{
 const {paper,pack}=figureFixture()
 const one=JSON.stringify(paper),f='```json\n'+one+'\n```\n'
 assert.throws(()=>normalizeResponse(one),/缺少原图/)
 for(const input of [f+f,f+'```json\n{',one.slice(0,-1),JSON.stringify({...paper,assets:{}}),JSON.stringify({...paper,bogus:1})])
  assert.throws(()=>normalizeResponse(input,pack))
})
test('仅按指定页数合并完整单页代码块，保留小节数约束',()=>{
 const {paper,pack}=figureFixture()
 const page=paper.pages[0]
 const block=p=>'```json\n'+JSON.stringify(p)+'\n```\n'
 const raw=block(page)+block({...page,title:'第二页'})+block({...page,title:'第三页'})
 assert.throws(()=>normalizeResponse(raw,pack))
 assert.throws(()=>normalizeResponse(raw,pack,4))
 assert.throws(()=>normalizeResponse(raw+block({...page,layout:'grid'}),pack,4),/第 4 页/)
 const result=normalizeResponse(raw,pack,3)
 assert.equal(result.format,'page-blocks')
 assert.equal(result.docs[0].value.pages[2].title,'第三页')
})
test('组合布局三层嵌套、分区审稿与快照回读保留结构',async()=>{
 const p=componentSample('compose')
 p.sections.push({heading:'条件',points:['统一输入条件。']})
 p.tree.children[1].children[0]={type:'row',children:['card:2','strip:4']}
 const input=JSON.stringify({version:'0.7.3',pages:[p]})
 const result=await selectPages(input)
 assert.equal(result.report[0].fixed,true)
 const [a]=layout(result.markdown)
 assert.equal(a.arrangement,'compose')
 assert.equal(a.regions.length,4)
 assert.deepEqual(layout(JSON.stringify(pageDocument(result.markdown)))[0],a)
 assert.ok(a.items.some(x=>x.id==='步骤2_1'))
})
test('相近双栏共用列线，同排标题对齐，文字组可取消无填充框',async()=>{
 const p=componentSample('compose')
 p.sections=['甲','乙','丙','丁'].map((heading,i)=>({heading,points:[i===3?'测量结果与误差范围。'.repeat(4):'测量结果。']}))
 const run=(enabled:boolean)=>layout(JSON.stringify({version:'0.7.3',pages:[{...p,tree:{
  type:'column',align:enabled,children:[[4,5],[1,1]].map((ratio,i)=>({
   type:'row',ratio,frame:enabled,children:['text:'+(2*i+1),'text:'+(2*i+2)]
  }))
 }}]}))
 const [a]=run(true),[b]=run(false)
 const title=(page:typeof a,i:number)=>page.items.find(x=>x.id==='小标题'+i)!
 assert.equal(title(a,1).x,title(a,3).x)
 assert.equal(title(a,2).y,title(a,3).y)
 assert.notEqual(title(b,1).x,title(b,3).x)
 assert.equal(b.backdrop.filter(x=>x.outline).length,0)
 const zip=await JSZip.loadAsync(await render([a]))
 const xml=await zip.file('ppt/slides/slide1.xml')!.async('string')
 assert.equal(xml.match(/文字组边框[^]*?<\/a:prstGeom><a:noFill\/>/g)?.length,2)
})
test('要点数不同的卡片正文首行共用起点',()=>{
 const p=componentSample('cards')
 p.sections=['甲','乙','丙','丁'].map((heading,i)=>({heading,points:['测量范围。','误差来源。','复核条件。'].slice(0,i+1)}))
 const [a]=layout(JSON.stringify({version:'0.7.3',pages:[p]}))
 const starts=a.items.filter(x=>/^正文\d$/.test(x.id)).map(x=>x.y)
 assert.equal(starts.length,4)
 assert.equal(new Set(starts).size,1)
})
test('组合布局拒绝漏项、重用、深层嵌套、错误比例和超长正文',()=>{
 const p=componentSample('compose')
 const run=(tree:any)=>layout(JSON.stringify({version:'0.7.3',pages:[{...p,tree}]}))
 assert.throws(()=>run('text:1'),/所有小节/)
 assert.throws(()=>run({...p.tree,ratio:[0,1]}),/ratio/)
 assert.throws(()=>run({...p.tree,children:['metric:1','text:1']}),/重复引用/)
 assert.throws(()=>run({...p.tree,children:['figure:1','text:1']}),/找不到/)
 const col=(child:any)=>({type:'column',children:[child,'text:2']})
 assert.throws(()=>run(col(col(col(col('text:1'))))),/三层/)
 p.sections[1].points=['长句'.repeat(200)]
 assert.doesNotThrow(()=>run(p.tree))
 p.tree.children[1].ratio=[1,1]
 assert.throws(()=>run(p.tree),/children.*精简/)
 delete p.tree.children[1].ratio
 p.sections[1].points=['长句'.repeat(400)]
 assert.throws(()=>run(p.tree),/children.*精简/)
})
test('组合布局输出可编辑原图、表格与等比例条形',async()=>{
 const {data}=figureFixture()
 const p={...componentSample('compose'),sections:[{heading:'同一窗口',points:['两批数据统一采集。']}],figures:[{id:'real_1',caption:'记录原图'}],table:[['项目','件数'],['甲',20],['乙',10]],tree:{type:'row',children:['figure:1',{type:'column',children:['table','text:1']}]}}
 const raw=()=>JSON.stringify({version:'0.7.3',pages:[p],assets:{real_1:data}})
 const pages=layout(raw())
 const z=await JSZip.loadAsync(await render(pages))
 const xml=await z.file('ppt/slides/slide1.xml')!.async('string')
 assert.match(xml,/<a:tbl>/);assert.match(xml,/<p:pic>/)
 p.tree.children[1].children[0]='bars'
 const bars=layout(raw())[0].items.filter(a=>a.id.startsWith('条形'))
 assert.equal(bars[0].w,2*bars[1].w)
 p.table[1][1]=-1
 assert.throws(()=>layout(raw()),/非负/)
})
test('check-response 一次返回多页错误、保留成功页且不写文件',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'dense-check-'))
 try{
  const p=componentSample('compose')
  const doc={version:'0.7.3',pages:[p,{...p,tree:'text:1'},{...p,tree:{...p.tree,ratio:[1]}}]}
  const file=path.join(dir,'reply.json')
  fs.writeFileSync(file,JSON.stringify(doc))
  const check=()=>spawnSync(process.execPath,[path.resolve('agent.ts'),'check-response',file,'--pages','3'],{cwd:dir,encoding:'utf8'})
  const raw=check(),r=JSON.parse(raw.stdout)
  assert.equal(raw.status,1)
  assert.equal(r.failures,2)
  assert.equal(r.pages[0].arrangement,'compose')
  assert.match(r.pages[1].error,/所有小节/)
  assert.match(r.pages[2].error,/ratio/)
  fs.writeFileSync(file,JSON.stringify({...doc,pages:[p,p,p]}))
  const repeated=check()
  assert.equal(repeated.status,0)
  assert.match(JSON.parse(repeated.stdout).pages[2].visual.advice.join(),/构图重复/)
  assert.deepEqual(fs.readdirSync(dir),['reply.json'])
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
})
test('纵排按实际子项分配，明确比例优先，科学图题方括号保留',()=>{
 const p=componentSample('compose')
 p.tree={type:'column',children:['text:1','strip:2']}
 p.sections=[{heading:'上下文',points:['核对记录。'.repeat(18)]},{heading:'限制',points:['仅适用于甲批。']}]
 const doc=()=>JSON.stringify({version:'0.7.3',pages:[p]})
 const [first]=layout(doc())
 assert.ok(first.regions[0].h>first.regions[1].h)
 p.tree.ratio=[1,1]
 const [second]=layout(doc())
 assert.equal(second.regions[0].h,second.regions[1].h)
 const {paper,data}=figureFixture()
 paper.pages[0].figures[0].caption='[Ne II] 谱线'
 const [fig]=layout(JSON.stringify({...paper,assets:{real_1:data}}))
 assert.ok(fig.items.some(a=>a.text==='[Ne II] 谱线'))
 paper.pages[0].figures[0].caption='伪造](id)![内容'
 assert.throws(()=>documentText(JSON.stringify(paper)),/图题/)
})
test('递归表格按内容定列宽，允许长单词及短数字并存',()=>{
 const p=componentSample('compose')
 p.tree={type:'row',children:['text:1','table']}
 p.sections=p.sections.slice(0,1)
 p.table=[['项目','值','单位'],['DataProcessingPipeline',12,'秒']]
 const t=layout(JSON.stringify({version:'0.7.3',pages:[p]}))[0].items.find(v=>v.kind==='table')!
 assert.ok(t.widths[0]>t.widths[1])
 assert.ok(Math.abs(t.widths.reduce((a,b)=>a+b)-t.w)<.01)
})
test('总览页报告重复、编排说明与层级问题，保留原文',()=>{
 const p=componentSample('compose')
 p.summary='在连续六个月的在轨调试期间实测仪器响应，评估任务风险。'
 p.sections=['报告范围','对照口径','证据基础','总体结论'].map((heading,i)=>({heading,points:[i?'对照组响应稳定。':'在连续六个月的在轨调试期间实测仪器响应。']}))
 p.tree={type:'column',children:['strip:1',{type:'row',children:['card:2','card:3']},'text:4']}
 const [a]=layout(JSON.stringify({version:'0.7.3',pages:[p]}))
 assert.equal(a.visual.role,'总览')
 assert.match(a.visual.issues.join(),/重复/)
 assert.match(a.visual.issues.join(),/报告本身/)
 assert.match(a.visual.advice.join(),/混用/)
 assert.ok(a.backdrop.some(x=>x.id==='结论强调3'))
 assert.ok(a.items.some(x=>x.id==='正文0'&&x.text?.includes('六个月')))
})
test('短卡片上下空白给出建议但不阻塞',()=>{
 const p=componentSample('cards')
 p.sections=['测量','结果','限制'].map(heading=>({heading,points:['只比较同一批样本。','控制光照条件。']}))
 const [a]=layout(JSON.stringify({version:'0.7.3',pages:[p]}))
 assert.match(a.visual.advice.join(),/上下空白/)
 assert.equal(a.visual.issues.length,0)
})
test('混排文字、卡片和横条共用首行，并暴露试排行数',()=>{
 const p=componentSample('compose')
 p.tree={type:'row',children:['text:1','card:2','strip:3']}
 p.sections=['样本','对照','条件'].map((heading,i)=>({heading,points:[i?'样本条件一致。':'在相同环境下对照各组样本。'.repeat(5)]}))
 const [a]=layout(JSON.stringify({version:'0.7.3',pages:[p]}))
 assert.equal(a.visual.rows[0].offsetPt,0)
 assert.ok(a.visual.rows[0].lines[0]>3)
 assert.match(a.visual.advice.join(),/正文行数/)
 assert.equal(new Set(a.items.filter(x=>/^小标题\d$/.test(x.id)).map(x=>x.y)).size,1)
})
test('独占整行的居中小图须重排，改为图旁解读可通过',()=>{
 const {paper,data}=figureFixture(360,180)
 const check=(tree:any)=>layout(JSON.stringify({...paper,assets:{real_1:data},pages:[{...paper.pages[0],layout:'compose',tree}]}))[0].visual
 const row={type:'row',children:['text:1','card:2','strip:3']}
 const bad=check({type:'column',ratio:[2,3],children:['figure:1',row]})
 assert.match(bad.issues.join(),/单图独占整行/)
 const mid=check({type:'column',ratio:[31,69],children:[row,'figure:1']})
 assert.ok(mid.images[0].alone)
 assert.ok(mid.images[0].widthPct>=52&&mid.images[0].widthPct<68,String(mid.images[0].widthPct))
 assert.match(mid.issues.join(),/左右留白/)
 const good=check({type:'row',children:['figure:1',{...row,type:'column'}]})
 assert.equal(good.images[0].alone,false)
 assert.equal(good.issues.length,0)
})
test('双行图题按实际行高为原图留出空间',()=>{
 const {paper,data}=figureFixture()
 const caption='采样时段与对照组的变化趋势及重复观测区间'.repeat(2)
 paper.pages[0].figures[0].caption=caption
 const p=layout(JSON.stringify({...paper,assets:{real_1:data}}))[0]
 const c=p.items.find(a=>a.id==='图题0')!,img=p.items.find(a=>a.kind==='image')!
 assert.equal(p.arrangement,'figure')
 assert.equal(c.runs.length,2)
 assert.equal(c.text.replaceAll('\n',''),caption)
 assert.ok(img.y>=c.y+c.h+9.9)
})

test('gallery entries are standalone pages with checked offline previews',async()=>{
 const {cases,documentFor}=await import('./examples/gallery/index.mjs')
 const html=readFixture('examples/gallery/index.html')
 const embedded=JSON.parse(html.match(/const entries=(\[.*\]),assets=/)![1])
 assert.equal(new Set(cases.map(c=>c.id)).size,cases.length)
 assert.equal(embedded.length,cases.length)
 for(const [i,c] of cases.entries()){
  const {src,n,...meta}=embedded[i]
  assert.equal(n,i+1)
  assert.match(src,/^data:image\/png;base64,iVBOR/)
  assert.deepEqual(meta,c)
  const [p]=layout(JSON.stringify(documentFor(c)))
  assert.deepEqual(p.visual.issues,[],c.id)
  assert.equal(p.visual.images.length,c.page.figures?.length||0)
 }
})

test('gallery queries select by evidence and only export exact IDs to new files',async()=>{
 const {browse}=await import('./examples/gallery/index.mjs')
 for(const [query,id] of [['局部放大','zoom'],['技术路线 任务分解','roadmap'],['多轨时间轴','tracks'],['风险矩阵','riskmap'],['部件定位','locate']]){
  const result=browse(query)
  assert.equal(result.cases[0].id,id)
  assert.ok(!result.cases[0].page)
 }
 assert.equal(browse('zznoresult').total,0)
 const file=path.join(fs.mkdtempSync(path.join(os.tmpdir(),'gallery-')),'sample.json')
 assert.throws(()=>browse('局部放大',file))
 browse('zoom',file)
 assert.throws(()=>browse('locate',file),/EEXIST/)
 assert.deepEqual(Object.keys(JSON.parse(readFixture(file)).assets),['camera'])
})

test('archived designs remain regression-only fixtures',{skip:!fs.existsSync('examples/regression/cases.json')},async()=>{
 const {cases:active}=await import('./examples/gallery/index.mjs')
 const cases=JSON.parse(readFixture('examples/regression/cases.json'))
 const assets=JSON.parse(readFixture('examples/regression/assets.json'))
 const doc=id=>({version:'0.7.3',theme:'blue',pages:[cases.find(c=>c.id===id).page],assets})
 for(const c of cases){
  assert.ok(!active.some(a=>a.id===c.id))
  assert.deepEqual(layout(JSON.stringify(doc(c.id)))[0].visual.issues,[])
 }
 const [pair]=layout(JSON.stringify(doc('pair')))
 assert.ok(pair.visual.space.coveragePct>40)
 assert.ok(pair.visual.space.emptyHeightPct<20)
 const sample=structuredClone(doc('handoff'))
 const page=sample.pages[0]
 delete page.table
 page.tree=page.tree.children[0]
 const [sparse]=layout(JSON.stringify(sample))
 assert.ok(sparse.visual.advice.some(a=>a.includes('连续空带')))
 assert.deepEqual(sparse.visual.issues,[])
 const [full]=layout(JSON.stringify(doc('handoff')))
 assert.ok(full.visual.space.coveragePct>sparse.visual.space.coveragePct)
 assert.equal(full.visual.advice.some(a=>a.includes('连续空带')),false)
})

test('callouts track the fitted image and remain grouped in PowerPoint',async()=>{
 const {cases,documentFor}=await import('./examples/gallery/index.mjs')
 const docs=['locate','assembly','pipeline'].map(id=>structuredClone(documentFor(cases.find(c=>c.id===id))))
 const slides=docs.map(d=>layout(JSON.stringify(d))[0])
 assert.deepEqual(slides[0].visual.figureBox,slides[1].visual.figureBox)
 const [x,y,w,h]=slides[0].visual.figureBox
 const pin=slides[0].visual.callouts[0]
 assert.equal(pin.x,x+w*59/100)
 assert.equal(pin.y,y+h*10/100)
 assert.equal(slides[2].items.filter(a=>a.kind==='rightArrow').length,2)
 const zip=await JSZip.loadAsync(await render(slides))
 const xml=await zip.file('ppt/slides/slide1.xml')!.async('string')
 assert.equal(xml.match(/<p:grpSp>/g)?.length,3)
 assert.ok(xml.includes('引线0-定位'))
 const tree=docs[0].pages[0].tree
 for(const bad of [[[1,2]],[[1,20],[3,10],[1,50]],[[1,5],[4,6],[0,80]],[[101,0],[10,50],[10,70]]]){
  tree.callouts=bad
  assert.throws(()=>layout(JSON.stringify(docs[0])),/callouts/)
 }
 docs[2].pages[0].tree.children[1].connect='unknown'
 assert.throws(()=>layout(JSON.stringify(docs[2])),/connect/)
})

test('roadmap preserves shared nodes and each unique link',async()=>{
 const {cases,documentFor}=await import('./examples/gallery/index.mjs')
 const doc=structuredClone(documentFor(cases.find(c=>c.id==='roadmap')))
 const [page]=layout(JSON.stringify(doc))
 assert.equal(page.items.filter(a=>a.id.startsWith('路径内容0_')).length,2)
 assert.equal(page.items.filter(a=>a.id.startsWith('路径连接')).length,12)
 doc.pages[0].table[2][1]=doc.pages[0].table[1][1]
 assert.equal(layout(JSON.stringify(doc))[0].items.filter(a=>a.id.startsWith('路径连接')).length,11)
})

test('tracks use a common time scale and reject unsupported spans',async()=>{
 const {cases,documentFor}=await import('./examples/gallery/index.mjs')
 const doc=structuredClone(documentFor(cases.find(c=>c.id==='tracks')))
 const [page]=layout(JSON.stringify(doc))
 const bars=page.backdrop.filter(a=>a.id.startsWith('时间条'))
 assert.equal(bars.length,5)
 assert.ok(Math.abs(bars[0].w-2*bars[3].w)<0.001)
 assert.ok(Math.abs(bars[1].x+bars[1].w-bars[3].x)<0.001)
 for(const value of ['-1','0','约三周','0.1']){
  doc.pages[0].table[1][2]=value
  assert.throws(()=>layout(JSON.stringify(doc)),/tracks/)
 }
})

test('zoom exports two genuine crops of the same source with corresponding boxes',async()=>{
 const {cases,documentFor}=await import('./examples/gallery/index.mjs')
 const doc=structuredClone(documentFor(cases.find(c=>c.id==='zoom')))
 const slides=layout(JSON.stringify(doc))
 const slide=slides[0]
 const [orig]=slide.items.filter(a=>a.kind==='image')
 const details=slide.items.filter(a=>a.kind==='detail')
 assert.equal(details.length,2)
 const zip=await JSZip.loadAsync(await render(slides))
 const xml=await zip.file('ppt/slides/slide1.xml')!.async('string')
 assert.equal(xml.match(/<p:pic>/g)?.length,3)
 assert.ok(xml.includes('<a:srcRect l="38000" t="19000" r="40000" b="67000"/>'))
 for(const [i,d] of details.entries()){
  assert.equal(d.data,orig.data)
  const b=slide.items.find(a=>a.id==='引线'+i+'-选区')!
  assert.ok(d.w>b.w&&Math.abs(d.w/d.h-b.w/b.h)<.001)
 }
 for(const bad of [[70,10,50,30],[-3,10,20,20],[10,50,20,25],[0,2,2,8]]){
  doc.pages[0].tree.zoom[0]=bad
  assert.throws(()=>layout(JSON.stringify(doc)),/zoom/)
 }
})

test('evidence planning precedes copy and compares later geometry without forcing a template',async()=>{
 const {reviewPlan,selectionGuide}=await import('./examples/gallery/plan.mjs')
 const {cases}=await import('./examples/gallery/index.mjs')
 assert.deepEqual(selectionGuide.map(x=>x.id),cases.map(x=>x.id))
 const page={source:'p.1',question:'哪个阶段可以并行',evidence:'两段有起止周数',relation:'并行区间',choice:'tracks',reason:'共用一条时间轴'}
 const plan={pages:[page]}
 assert.throws(()=>reviewPlan(plan,2),/2/)
 assert.throws(()=>reviewPlan({pages:[{...page,sections:[]}]}),/正文/)
 assert.throws(()=>reviewPlan({pages:[{...page,choice:'zoom'}]}),/原图/)
 assert.throws(()=>reviewPlan({pages:[{...page,choice:'unknown'}]}),/未知案例/)
 assert.deepEqual(reviewPlan(plan,1).pages[0].candidates,['tracks'])
 const draft=cases.find(x=>x.id==='tracks').page
 assert.equal(reviewPlan(plan,1,[draft]).pages[0].advice.length,0)
 assert.equal(reviewPlan(plan,1,[{layout:'cards'}]).pages[0].advice.length,1)
 assert.equal(reviewPlan({pages:[{...page,choice:'custom'}]},1).selected.length,0)
 assert.throws(()=>reviewPlan(plan,1,[]),/页数不同/)
})

test('evidence-only recommendations return complete deduplicated examples before decisions',async()=>{
 const {recommendCases,chooseCases}=await import('./examples/gallery/plan.mjs')
 const base={source:'PDF p.1',question:'哪几处不同',evidence:'观察两个亮斑',relation:'对照局部细节',figure:'fig1'}
 const packet=recommendCases({pages:[base,base]},[{text:'two marked regions'}],2)
 assert.equal(packet.pages[0].candidates[0].id,'zoom')
 assert.equal(packet.examples.filter(c=>c.id==='zoom').length,1)
 assert.ok(packet.examples[0].page.sections.length)
 assert.throws(()=>recommendCases({pages:[{...base,choice:'custom'}]}),/提前/)
 assert.throws(()=>recommendCases({pages:[base]},[{}],2),/页数/)
 const d={choice:'custom',reason:'按两组实测值做表格',advantage:'并排读数比放大模糊区域更可靠'}
 assert.throws(()=>chooseCases(packet,{pages:[d,d]}),/reject.zoom/)
 const reject=Object.fromEntries(packet.pages[1].candidates.map(c=>[c.id,'图像分辨率不足以确定局部位置']))
 assert.throws(()=>chooseCases(packet,{pages:[{...d,reject,advantage:''},d]}),/advantage/)
 const plan=chooseCases(packet,{pages:[{choice:'zoom',reason:'左右对应两组可见亮斑'},{...d,reject}]})
 assert.deepEqual(plan.pages.map(p=>p.choice),['zoom','custom'])
 assert.equal(plan.pages[0].source,base.source)
 assert.throws(()=>chooseCases(packet,{pages:[{...d,choice:'riskmap'},d]}),/候选/)
})
test('material ranking distinguishes parallel evidence, true intervals and causal paths',async()=>{
 const {recommendCases}=await import('./examples/gallery/plan.mjs')
 const run=(relation,evidence,figure)=>recommendCases({pages:[{question:'核对不同任务',source:'p.1',relation,evidence,...figure?{figure}:{}}]},[{text:'panels marked with triangles'}]).pages[0].candidates.map(c=>c.id)
 assert.ok(run('起止区间','并行任务 0–4 周、2–6 周').includes('tracks'))
 assert.ok(!run('仪器并行','两种工作模式').includes('tracks'))
 assert.ok(run('异常表现 → 根因 → 处置','多条验证路径').includes('roadmap'))
 assert.ok(run('图像对照','标记点','f').includes('zoom'))
 assert.ok(!run('图像对照','局部细节').includes('zoom'))
})

test('whole draft sees repeated motifs across batches, ratios and references',async()=>{
 const {reviewDeck}=await import('./examples/gallery/plan.mjs')
 const pages=Array.from({length:20},(_,i)=>({tree:{type:'row',ratio:[40+i,60-i],children:['figure:1','card:'+(i%3+1)]}}))
 const r=reviewDeck(pages)
 assert.equal(r.distinct,1)
 assert.equal(r.issues[0].revise.length,16)
 assert.ok(r.advice.length)
 assert.equal(reviewDeck(pages.slice(0,2)).ok,true)
 assert.equal(reviewDeck(pages.slice(0,3)).ok,false)
})
test('partial notes preserve their original section index and skip blank coordinates',async()=>{
 const {cases,documentFor}=await import('./examples/gallery/index.mjs')
 for(const id of ['zoom','locate']){
  const doc=structuredClone(documentFor(cases.find(c=>c.id===id)))
  const t=doc.pages[0].tree,pts=t.zoom||t.callouts
  pts[0]=null
  const slide=layout(JSON.stringify(doc))[0]
  assert.equal(slide.visual.callouts[0].section,2)
  assert.equal(slide.items.filter(x=>x.kind==='detail').length,id==='zoom'?1:0)
  await render([slide])
  pts.fill(null)
  assert.throws(()=>layout(JSON.stringify(doc)),/有效定位/)
 }
})

test('design atlas separates inspiration from executable cases',async()=>{
 const {designs,recommendCases,chooseCases}=await import('./examples/gallery/plan.mjs')
 assert.equal(new Set(designs().map(c=>c.id)).size,100)
 assert.equal(designs().filter(c=>c.example).length,16)
 const evidence={source:'PDF p.1',question:'哪处温差最大',relation:'热平衡试验',evidence:'电子盒比预测高 4 ℃',figure:'a'}
 const packet=recommendCases({pages:[evidence]})
 assert.ok(packet.pages[0].inspiration.length)
 assert.ok(packet.examples.some(c=>c.id==='T15'))
 assert.equal(chooseCases(packet,{pages:[{choice:'T15',reason:'温度图和三处读数分别对照'}]}).pages[0].choice,'T15')
 assert.ok(!recommendCases({pages:[{...evidence,figure:undefined}].map(({figure,...rest})=>rest)}).examples.some(c=>c.id==='T15'))
})
test('native grouped chart and table share the same source',async()=>{
 const page={title:'复测误差',layout:'compose',summary:'乙组改善较多。',sections:[{heading:'复测',points:['两组使用相同测试窗口。']}],
  tree:{type:'row',children:['plot',{type:'column',children:['table','text:1']}],bands:true},
  table:[['误差（%）','首测','复测'],['甲',3,2],['乙',5,1]]}
 const run=()=>layout(JSON.stringify({version:'0.7.3',pages:[page]}))
 const zip=await JSZip.loadAsync(await render(run()))
 const slide=await zip.file('ppt/slides/slide1.xml').async('string')
 assert.match(slide,/<a:tbl>/);assert.match(slide,/<c:chart /)
 const chart=await zip.file(/^ppt\/charts\/chart\d+\.xml$/)[0].async('string')
 assert.match(chart,/<c:v>5<\/c:v>/);assert.doesNotMatch(chart,/Axis Title/)
 page.table[1][1]='3%'
 assert.throws(run,/非负数/)
})
test('native crops retain source and reject invalid rectangles',async()=>{
 const {designs}=await import('./examples/gallery/plan.mjs')
 const p=designs('T06')[0].example
 const png='data:image/png;base64,'+Buffer.from([137,80,78,71,13,10,26,10,0,0,0,13,73,72,68,82,0,0,6,136,0,0,3,173,8,2,0]).toString('base64')
 const d={version:'0.7.3',pages:[structuredClone(p)],assets:{T06:png}}
 const out=layout(JSON.stringify(d))[0]
 assert.equal(out.items.filter(a=>a.kind==='detail'&&a.data===png).length,5)
 d.pages[0].tree.crops[1]=[80,80,30,10]
 assert.throws(()=>layout(JSON.stringify(d)),/crops/)
})
test('search repairs a narrow panel without modifying input or content',async()=>{
 const {fitResponse}=await import('./tools/fit.mjs')
 const doc={version:'0.7.3',pages:[{title:'压力变化',layout:'compose',summary:'同一工况记录两轮读数。',sections:[{heading:'甲组',points:['记录第一轮压力。']},{heading:'乙组',points:['记录第二轮压力。']}],tree:{type:'row',ratio:[1,9],children:['text:1','text:2']}}]}
 const before=structuredClone(doc),r=fitResponse(doc)
 assert.equal(r.ok,true);assert.equal(r.pages[0].changed,true)
 assert.deepEqual(doc,before)
 r.result.pages[0].tree.ratio=[1,9]
 assert.deepEqual(r.result,doc)
})

test('plan review distinguishes local image evidence from unregistered samples',async()=>{
 const {reviewPlan,recommendCases,reviewDeck}=await import('./examples/gallery/plan.mjs')
 const evidence={source:'p.5',question:'比较位移',relation:'对角方向和光轴',figure:'pic',evidence:'箭长只用于定性判读'}
 assert.ok(recommendCases({pages:[evidence]}).pages[0].candidates.some(c=>c.id==='T22'))
 const draft={figures:[{id:'pic'}],title:'对角位移较大',sections:[{heading:'适用边界'}]}
 const check=(text,choice)=>reviewPlan({pages:[{...evidence,evidence:text,choice,reason:'试验说明与总图并排'}]},1,[draft]).pages[0].advice.join()
 assert.match(check(evidence.evidence,'T22'),/定性细节/)
 assert.match(check('三区与像素无已知坐标映射','E20'),/不按样本编号裁图/)
 assert.doesNotMatch(check('三区与像素无已知坐标映射','E20'),/insets/)
 assert.match(reviewDeck(Array(5).fill(draft)).advice.join(),/适用边界.*重复 5 页/)
})
test('plan-aware fit retains content and adds a chart only for compatible tables',async()=>{
 const {fitResponse}=await import('./tools/fit.mjs')
 const {compatibleSeries}=await import('./examples/gallery/plan.mjs')
 assert.equal(compatibleSeries([['光照（h）','结果'],['A','达标'],['B','未达标']]),false)
 assert.equal(compatibleSeries([['时间（s）','温度（℃）'],['A',3],['B',2]]),false)
 const png='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/aWQAAAAASUVORK5CYII='
 const page={layout:'compose',title:'测点温度',source:'p.1',summary:'同一窗口比较两组温度。',
 figures:[{id:'a',caption:'测点位置'}],sections:[{heading:'测温范围',points:['以三个节点为准。']}],
 table:[['温度（℃）','预测','实测'],['甲',10,15],['乙',20,22],['丙',23,25]],
 tree:{type:'row',ratio:[43,57],children:[{type:'column',children:['figure:1','text:1']},'table']}}
 const plan={pages:[{source:'p.1',question:'温差',relation:'热平衡',figure:'a',evidence:'测点',reason:'表图联合',choice:'T15'}]}
 const doc={version:'0.7.3',pages:[page]},pack={figures:[{id:'a',data:png}]}
 assert.equal(fitResponse(doc,pack).pages[0].after.addedPlot,false)
 const run=fitResponse(doc,pack,plan)
 assert.ok(run.pages[0].after.addedPlot)
 assert.deepEqual({...run.result.pages[0],tree:page.tree},page)
 assert.match(JSON.stringify(run.result.pages[0].tree),/"table"/)
 plan.pages[0].source='p.2'
 assert.throws(()=>fitResponse(doc,pack,plan),/来源/)
})
test('independent detail windows crop the source without binding text sections',async()=>{
 const data='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/aWQAAAAASUVORK5CYII='
 const tree={type:'row',ratio:[60,40],children:['figure:1','text:1'],insets:[{rect:[2,4,16,16],label:'左上'},{rect:[75,75,16,16],label:'右下'}]}
 const doc={version:'0.7.3',assets:{img:data},pages:[{layout:'compose',title:'局部差异',summary:'同一底图检查两处。',sections:[{heading:'现象',points:['核对可见区域。']}],figures:[{id:'img',caption:'原始阵列'}],tree}]}
 const run=()=>layout(JSON.stringify(doc))
 assert.equal(run()[0].items.filter(a=>a.kind==='detail').length,2)
 const zip=await JSZip.loadAsync(await render(run()))
 const xml=await zip.file('ppt/slides/slide1.xml').async('string')
 assert.equal(xml.match(/<a:srcRect /g)?.length,2)
 tree.insets[1].rect=[10,10,15,15]
 assert.throws(run,/相互覆盖/)
 tree.insets[1].rect=[90,90,15,15]
 assert.throws(run,/insets/)
})

import {plateCandidates} from './extract.ts'
test('long numbered caption and separate columns of joined panels',()=>{
 const cap=(x,str)=>({str,transform:[1,0,0,1,x,75],width:200})
 const left=cap(10,'Fig. 2: A full width caption which runs well past forty chars')
 const right=cap(220,'Fig. 3: Another test')
 const pictures=[10,220].flatMap(x=>[10,112].map(top=>({id:x+'_'+top,box:{x,top,w:200,h:100}})))
 const plates=plateCandidates(pictures,[left,right],300,3)
 assert.deepEqual(plates.map(f=>f.parts),[['10_112','10_10'],['220_112','220_10']])
 assert.match(plates[0].caption,/^Fig\. 2: .*…$/)
 assert.equal(plateCandidates(pictures,[cap(10,'Figure 2 shows something.')],300,3).length,0)
 assert.equal(plateCandidates(pictures,[left,{...cap(10,'text'),transform:[1,0,0,1,10,189]}],300,3).length,0)
})
test('guide keeps source bytes separate and rejects missing IDs',async t=>{
 const {guide}=await import('./tools/guide.mjs')
 const {PNG}=await import('pngjs')
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'图窗 '))
 t.after(()=>fs.rmSync(dir,{recursive:true,force:true}))
 const file=path.join(dir,'input.json'),out=path.join(dir,'guide')
 const bytes=PNG.sync.write(new PNG({width:180,height:120}))
 fs.writeFileSync(file,JSON.stringify({figures:[{id:'../demo',data:'data:image/png;base64,'+bytes.toString('base64')}]}))
 await assert.rejects(guide(file,out,'invalid'),/图号/)
 await guide(file,out)
 assert.deepEqual(fs.readFileSync(path.join(out,'001.png')),bytes)
 assert.equal(PNG.sync.read(fs.readFileSync(path.join(out,'001-grid.png'))).width,620)
 await assert.rejects(guide(file,out),/EEXIST/)
})

test('image options require explicit confirmation across PDF page lists',async()=>{
 const {recommendCases,chooseCases,reviewPlan}=await import('./examples/gallery/plan.mjs')
 const page={source:'PDF p.1, 3–4，6',question:'观察什么',relation:'局部细节',evidence:'目标的局部细节'}
 const docs=Array.from({length:6},()=>({text:''}))
 docs[5].pictures=[{id:'p6_1',caption:'局部'}]
 const packet=recommendCases({pages:[page]},docs)
 assert.deepEqual(packet.pages[0].materialPages,[1,3,4,6])
 assert.ok(packet.pages[0].candidates.some(c=>c.id==='zoom'&&c.requiresFigure))
 const pick={choice:'zoom',reason:'查看两个明确的局部特征'}
 assert.throws(()=>chooseCases(packet,{pages:[pick]}),/先看原图/)
 assert.throws(()=>chooseCases(packet,{pages:[{...pick,figure:'p2_1'}]}),/核实图号/)
 const plan=chooseCases(packet,{pages:[{...pick,figure:'p6_1'}]})
 assert.equal(plan.pages[0].figure,'p6_1')
 const draft={source:'PDF p.1, 4',figures:[{id:'p6_1'}]}
 assert.ok(reviewPlan(plan,1,[draft]).pages[0].advice.some(s=>s.includes('原图页')))
 assert.throws(()=>recommendCases({pages:[{...page,source:'p.1, 8'}]},docs),/页码/)
})

test('numeric comparison works without a figure and guards planned data',async()=>{
 const {recommendCases,chooseCases}=await import('./examples/gallery/plan.mjs')
 const {fitResponse}=await import('./tools/fit.mjs')
 const packet=recommendCases({pages:[{question:'两种负载耗时如何变化',source:'p.1',relation:'不同负载对照',evidence:'甲组12和28毫秒，乙组14和37毫秒'}]})
 const {page}=packet.examples.find(c=>c.id==='series')
 const plan=chooseCases(packet,{pages:[{choice:'series',reason:'同量纲时间按负载分别对比',series:page.table}]})
 const doc={version:'0.7.3',pages:[{...structuredClone(page),source:'p.1'}]}
 const measured=layout(JSON.stringify(doc))
 assert.ok(measured[0].items.some(a=>a.kind==='columns'))
 assert.ok(fitResponse(doc,undefined,plan).ok)
 doc.pages[0].table[1][1]=30
 assert.throws(()=>fitResponse(doc,undefined,plan),/原值/)
})
test('fit uses verified windows only on their planned source',async()=>{
 const {fitResponse}=await import('./tools/fit.mjs')
 const data='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/aWQAAAAASUVORK5CYII='
 const doc={version:'0.7.3',pages:[{layout:'compose',source:'p.2',title:'图内细节',summary:'比较左右两处。',sections:[{heading:'现象',points:['核对两处可见区域。']}],figures:[{id:'a',caption:'原始阵列'}],tree:{type:'row',ratio:[60,40],children:['figure:1','text:1']}}]}
 const insets=[{rect:[5,5,18,18],label:'左上'},{rect:[72,72,18,18],label:'右下'}]
 const plan={pages:[{choice:'zoom',question:'哪里不同',relation:'局部细节',reason:'查看两角',evidence:'两角',source:'p.2',figure:'a',insets}]}
 const pack={figures:[{id:'a',data}]}
 const trial=fitResponse(doc,pack,plan)
 assert.ok(trial.pages[0].after.addedInsets)
 assert.deepEqual(trial.result.pages[0].tree.insets,insets)
 assert.equal(doc.pages[0].tree.insets,undefined)
 plan.pages[0].figure='b'
 assert.throws(()=>fitResponse(doc,pack,plan),/来源/)
})

test('proof compares native charts and requires an explicit visual choice',async()=>{
 const {alternatives,selectPages}=await import('./tools/proof.mjs')
 const {createHash}=await import('node:crypto')
 const p={title:'循环时长',summary:'两组在相同条件下测量。',layout:'compose',
  sections:[{heading:'条件',points:['在相同温度下测试。']}],
  table:[['耗时（秒）','实测'],['甲',22],['乙',35]],tree:{type:'row',children:['table','text:1']}}
 const doc={version:'0.7.3',theme:'blue',pages:[p],assets:{}}
 const options=alternatives(doc,0).map(({tree},j)=>({tree,id:'ABCD'[j]}))
 const graph=options.find(o=>JSON.stringify(o.tree)?.includes('"plot"'))
 assert.ok(graph)
 const m={source:createHash('sha256').update(JSON.stringify(doc)).digest('hex'),pages:[{page:1,options}]}
 assert.throws(()=>selectPages(doc,m,{}),/看图/)
 const picks={1:{pick:graph.id,reason:'比较分类柱高与原始读数'}}
 const result=selectPages(doc,m,picks)
 assert.deepEqual(result.pages[0].table,p.table)
 assert.deepEqual(result.pages[0].tree,graph.tree)
 assert.notEqual(result.pages[0].tree,p.tree)
 assert.throws(()=>selectPages({...doc,theme:'classic'},m,picks),/源稿/)
})
test('proof does not flatten ordered processes',async()=>{
 const {alternatives}=await import('./tools/proof.mjs')
 const p={title:'处理顺序',summary:'先采集再校验。',layout:'compose',
 sections:[{heading:'采集',points:['记录原始读数。']},{heading:'校验',points:['检查采集结果。']}],
 tree:{type:'row',connect:'arrow',children:['card:1','card:2']}}
 assert.equal(alternatives({version:'0.7.3',pages:[p],assets:{}},0).length,1)
})

test('all engineering references have one reading guide, six drawings export as editable shapes',async()=>{
 const {families}=await import('./examples/gallery/families.mjs')
 const {ids,sample}=await import('./examples/gallery/drawings.mjs')
 const {designs,chooseCases,recommendCases}=await import('./examples/gallery/plan.mjs')
 const refs=families.flatMap(f=>f.ids)
 assert.equal(refs.length,100)
 assert.deepEqual(refs.sort(),designs().map(x=>x.id).sort())
 const raw=JSON.stringify({version:'0.7.3',theme:'blue',pages:ids.map(sample)})
 const pages=layout(raw)
 assert.equal(pages.length,6)
 assert.ok(pages.every(p=>p.items.some(i=>i.kind==='drawing')&&!p.visual.issues.length))
 const z=await JSZip.loadAsync(await render(pages))
 for(let i=1;i<=6;i++){
  const xml=await z.file('ppt/slides/slide'+i+'.xml').async('string')
  assert.ok(xml.includes('工程图0_'))
  assert.doesNotMatch(xml,/<p:pic>/)
  assert.ok((xml.match(/<p:sp>/g)||[]).length>=20)
 }
 const packet=recommendCases({pages:[{source:'p.1',question:'负载',evidence:'整机四路供电',relation:'母线与支路'}]})
 const plan=chooseCases(packet,{pages:[{choice:'S31',reason:'母线与支路形成两层分配'}]})
 assert.equal(plan.pages[0].choice,'S31')
 assert.equal(readFixture('references/components.md'),componentManual())
})
test('drawing bounds and typed marks are enforced before rendering',async()=>{
 const {drawingParts}=await import('./web/protocol.js')
 const {pen,trace,matrix}=await import('./examples/gallery/pen.mjs')
 const p=pen(500,300)
 const run=()=>drawingParts(p.d)
 p.label(100,100,'文字',15)
 p.label(102,102,'碰撞',15)
 assert.throws(run,/相撞/)
 p.d.marks.pop()
 p.arrow([[30,10],[510,10]])
 assert.throws(run,/图内点列/)
 p.d.marks.pop()
 p.box(1,2,20,30,'red')
 assert.throws(run,/RGB/)
 assert.throws(()=>trace(p,[30,20,300,100],[1,2],[['125697',[1,9]]],[0,2]),/范围/)
 assert.throws(()=>matrix(p,[0,0,50,50],[[1,null]],[0,2],['123456']),/越界/)
 const example=readFixture('references/drawing.md').match(/```json\n([\s\S]*?)\n```/)[1]
 assert.equal(layout(example).length,1)
 const page=JSON.parse(example)
 page.pages[0].tree.children=['art:2','text:1']
 assert.throws(()=>layout(JSON.stringify(page)),/编号/)
})

test('work examples support recommendation, selection and native export',async()=>{
 const {designs,recommendCases,chooseCases,reviewPlan}=await import('./examples/gallery/plan.mjs')
 const {shiftMap}=await import('./examples/gallery/work.mjs')
 const work=designs('工作汇报')
 assert.equal(work.length,10)
 assert.equal(designs('工作总结').length,2)
 const evidence={pages:work.map(c=>({source:'教学记录',question:c.route,evidence:c.example.summary,relation:c.name}))}
 const packet=recommendCases(evidence)
 for(const [i,c] of work.entries()){
  assert.equal(designs(c.id)[0].example.title,c.example.title)
  assert.ok(packet.pages[i].candidates.some(v=>v.id===c.id),c.id)
  assert.ok(packet.examples.some(v=>v.id===c.id))
 }
 const plan=chooseCases(packet,{pages:work.map(c=>({choice:c.id,reason:c.guide.draw}))})
 assert.ok(reviewPlan(plan).ok)
 const pages=layout(JSON.stringify({version:'0.7.3',theme:'blue',pages:work.map(c=>c.example)}))
 assert.ok(pages.every(p=>p.items.some(i=>i.kind==='drawing')&&!p.visual.issues.length))
 const z=await JSZip.loadAsync(await render(pages))
 for(let i=1;i<=10;i++){
  const xml=await z.file('ppt/slides/slide'+i+'.xml').async('string')
  assert.match(xml,/<a:tbl>/)
  assert.match(xml,/工程图0_/)
  assert.doesNotMatch(xml,/<p:pic>/)
 }
 assert.throws(()=>shiftMap(['甲','乙'],[[1,null],[2,2]],2),/非负整数/)
 assert.throws(()=>shiftMap(['甲','乙'],[[1],[2,2]],2),/非负整数/)
})

test('two-line report text wraps at a clause without losing emphasis or content',async()=>{
 const {W01}=await import('./examples/gallery/work.mjs')
 const page=W01()
 page.sections[0].points[0]='现场组先确认**停机窗口**，平台组保留上轮数据快照。'
 const [p]=layout(JSON.stringify({version:'0.7.3',theme:'blue',pages:[page]}))
 const item=p.items.find(a=>a.id==='正文0')!
 assert.equal(item.text,'现场组先确认停机窗口，\n平台组保留上轮数据快照。')
 assert.equal(item.runs!.length,2)
 assert.equal(item.runs![0].filter(r=>r.strong).map(r=>r.text).join(''),'停机窗口')
})

test('work drawings align to neighboring table tops and respect manual opt-out',async()=>{
 const {workCases,W02}=await import('./examples/gallery/work.mjs')
 const place=(pages:any[])=>layout(JSON.stringify({version:'0.7.3',theme:'blue',pages}))
 const pages=place(workCases.map(c=>c.page))
 for(const n of [1,2,3,5,6,8,10]){
  const p=pages[n-1],art=p.items.find(a=>a.kind==='drawing')!,table=p.items.find(a=>a.kind==='table')!
  assert.equal(art.y,table.y,'W'+n)
  assert.ok(art.x+art.w<=table.x||table.x+table.w<=art.x)
 }
 const manual=W02()
 manual.tree.align=false
 const [p]=place([manual])
 const art=p.items.find(a=>a.kind==='drawing')!,table=p.items.find(a=>a.kind==='table')!
 assert.ok(art.y-table.y>15)
 assert.equal(art.h,pages[1].items.find(a=>a.kind==='drawing')!.h)
})

test('work evidence keeps exact image references, separate crops and explicit no-image variants',async()=>{
 const {workEvidence}=await import('./examples/gallery/work.mjs')
 const {imageExamples,imageDemo}=await import('./examples/gallery/work-images.mjs')
 const {recommendCases,chooseCases,reviewPlan}=await import('./examples/gallery/plan.mjs')
 const {normalizeResponse}=await import('./tools/response.mjs')
 const sample=imageDemo()
 const pages=layout(JSON.stringify(sample))
 assert.deepEqual(pages.map(p=>p.items.filter(a=>a.kind==='image'||a.kind==='detail').length),[1,0,2,0])
 assert.ok(pages.every(p=>!p.visual.issues.length))
 const zip=await JSZip.loadAsync(await render(pages))
 const xml=await zip.file('ppt/slides/slide3.xml').async('string')
 assert.equal(xml.match(/<a:srcRect /g)?.length,2)
 assert.match(xml,/l="28800"/)
 assert.match(xml,/l="54250"/)
 for(const n of [2,4])assert.doesNotMatch(await zip.file('ppt/slides/slide'+n+'.xml').async('string'),/<p:pic>/)
 const wrong=imageExamples()
 wrong[0].figures[0].id='missing-camera'
 const pack={figures:Object.entries(sample.assets).map(([id,data])=>({id,data}))}
 assert.throws(()=>normalizeResponse(JSON.stringify({version:'0.7.3',theme:'blue',pages:wrong}),pack,4),/缺少原图 missing-camera/)
 const {title,summary,source,sections,table}=sample.pages[2]
 const f={id:'chain',caption:'同一原图'}
 assert.throws(()=>workEvidence('W04',{title,summary,source,sections,table},[f,f]),/不同的已核实区域/)
 const evidence={pages:[{source,question:'改造前后有何变化',evidence:summary,relation:'流程改造',figure:'chain'}]}
 const packet=recommendCases(evidence)
 const candidate=packet.pages[0].candidates.find(c=>c.id==='W04')
 assert.deepEqual(candidate.variants.map(v=>v.count),[0,1,2])
 const plan=chooseCases(packet,{pages:[{choice:'W04',reason:'对齐两次采样与表格对照'}]})
 const notes=reviewPlan(plan,1,[sample.pages[2]]).pages[0].advice
 assert.ok(!notes.some(t=>t.includes('与计划结构有变化')))
 assert.ok(reviewPlan(plan,1,[sample.pages[3]]).pages[0].advice.some(t=>t.includes('计划原图未在本页使用')))
})

test('monthly reporting derives claims and draws no segment across missing months',async()=>{
 const {monthlyDowntime}=await import('./examples/gallery/work.mjs')
 const source='模拟月报'
 const month=(hours:number[],months=hours.map((_,i)=>i+1))=>monthlyDowntime({months,hours,source})
 const increase=month([1.15,9.7])
 assert.equal(increase.source,source)
 assert.match(increase.title,/高于/)
 assert.match(increase.summary,/增加8\.55 小时/)
 assert.match(month([11,5]).title,/低于/)
 assert.match(month([0,0,0]).title,/已记录月份/)
 const gap=month([10,20,15,10],[1,2,5,6])
 assert.match(gap.title,/首末月/)
 const marks=gap.tree.drawings[0].marks
 assert.equal(marks.filter(m=>m[0]==='line'&&m[3]===2.6).length,2)
 assert.equal(marks.filter(m=>m[0]==='label'&&m[3]==='上月缺测').length,1)
 assert.deepEqual(gap.table.slice(1),[[1,10],[2,20],[5,15],[6,10]])
 assert.throws(()=>month([2,3],[4,4]),/递增/)
 assert.throws(()=>month([2,NaN]),/非负/)
 assert.throws(()=>month([2,-1]),/非负/)
})
test('budget comparisons respect ties, coincident measurements, failure and boundary values',async()=>{
 const {acquisitionOptions}=await import('./examples/gallery/work.mjs')
 const source='模拟评审'
 const opts=[['甲',10,2,true],['乙',10,2,false],['丙',12,3,true]]
 const choose=(budget:number,options=opts)=>acquisitionOptions({source,budget,options})
 assert.match(choose(9).title,/暂无/)
 assert.match(choose(10).title,/甲满足/)
 assert.match(choose(12).title,/2 个方案/)
 assert.equal(choose(12).table[2][3],'否')
 assert.match(JSON.stringify(choose(12).tree.drawings),/成本与周期分列/)
 assert.match(JSON.stringify(choose(12).sections),/保留全部/)
 assert.throws(()=>choose(10,[['甲',1,2,'否'],['乙',2,3,true]]),/布尔值/)
 assert.throws(()=>choose(10,[opts[0],opts[0]]),/不同方案/)
 const pages=[0,.01,1,10,100,9999].map(n=>choose(n,[['甲',0,n,true],['乙',n,n,false]]))
 const results=layout(JSON.stringify({version:'0.7.3',theme:'blue',pages}))
 assert.equal(results.length,6)
 assert.ok(results.every(p=>!p.visual.issues.length))
})

test('work-draft CLI uses the handbook JSON and rejects stale fields without writing',async()=>{
 const example=readFixture('references/work.md').match(/~~~json\n([\s\S]*?)\n~~~/)![1]
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'work-draft-'))
 const data=path.join(dir,'data.json'),out=path.join(dir,'pages.json')
 const run=()=>spawnSync(process.execPath,['agent.ts','work-draft',data,'--out',out],{encoding:'utf8'})
 const input=JSON.parse(example)
 fs.writeFileSync(data,JSON.stringify({pages:[{...input.pages[2],decision:'旧版周二说明'}]}))
 const wrong=run()
 assert.notEqual(wrong.status,0)
 assert.match(wrong.stdout+wrong.stderr,/未知字段 decision/)
 assert.ok(!fs.existsSync(out))
 fs.writeFileSync(data,example)
 assert.equal(run().status,0)
 const result=fs.readFileSync(out,'utf8')
 assert.equal(layout(result).length,3)
 assert.notEqual(run().status,0)
 assert.equal(fs.readFileSync(out,'utf8'),result)
})
test('project dates, closure counts and overnight gaps stay tied to the input',async()=>{
 const {workGuide,workDraft}=await import('./examples/gallery/work-draft.mjs')
 const pages=workGuide().map(r=>r.example)
 const [jobs,,,issues,duty]=pages
 const build=(v:any)=>workDraft({pages:[v]}).pages[0]
 assert.equal(layout(JSON.stringify(workDraft({pages}))).length,10)
 assert.throws(()=>build({...jobs,jobs:[['甲',1,3,1,null],['乙',1,2,2,2]]}),/实际起止/)
 assert.match(build({...jobs,jobs:[['甲',1,2,5,6],['乙',1,3,null,null]]}).summary,/最长延期 4 天/)
 assert.throws(()=>build({...issues,total:17}),/清单长度/)
 assert.throws(()=>build({...issues,pending:issues.pending.map(()=>issues.pending[0])}),/唯一编号/)
 const empty=build({...issues,total:0,closed:0,pending:[]})
 assert.match(empty.summary,/不计算关闭率/)
 assert.doesNotMatch(JSON.stringify(empty),/100%|NaN|Infinity/)
 assert.match(build({...issues,total:12,closed:12,pending:[]}).table[3][1],/100%/)
 const open=build({...issues,total:10000,closed:9999,pending:issues.pending.slice(0,1)})
 assert.doesNotMatch(JSON.stringify(open),/100%/)
 const p=build({...duty,before:[5,5,5,5],after:[5,4,4,3]})
 assert.match(p.summary,/1 人次/)
 assert.match(p.sections[0].points[0],/周四/)
 assert.doesNotMatch(JSON.stringify(p.sections),/周三/)
 assert.throws(()=>build({...duty,days:['周一','周一','周三','周四']}),/2–7/)
})

test('library fixture transfers service metrics without borrowing manufacturing claims',async()=>{
 const {workDraft}=await import('./examples/gallery/work-draft.mjs')
 const {reviewDeck}=await import('./examples/gallery/plan.mjs')
 const input=JSON.parse(readFixture('examples/gallery/library-report.json'))
 const doc=workDraft(input)
 const raw=JSON.stringify(doc)
 assert.doesNotMatch(raw,/停机|车间|控制器|网关|故障率|到馆人次（人次）/)
 assert.match(doc.pages[0].title,/6月到馆人次高于1月/)
 assert.match(doc.pages[0].summary,/1380 人次/)
 assert.match(doc.pages.at(-1).title,/7月15日夜间试开放/)
 assert.ok(layout(raw).every(p=>!p.visual.issues.length))
 const deck=reviewDeck(doc.pages)
 assert.equal(deck.distinct,6)
 assert.ok(deck.ok)
 // W08 now has a full-width register below the drawing, unlike W01 with its side table.
 const varied=reviewDeck([doc.pages[0],doc.pages[3],doc.pages[0],doc.pages[4]])
 assert.ok(!varied.advice.some(t=>t.includes('镜像换边')))
 const repeated=reviewDeck([doc.pages[0],doc.pages[2],doc.pages[0],doc.pages[4]])
 assert.ok(repeated.advice.some(t=>t.includes('镜像换边')))
 const [metric,flow,,,,plan]=input.pages
 const one=(v:any)=>workDraft({pages:[v]})
 assert.throws(()=>one({...metric,unit:'%'}),/百分点/)
 assert.throws(()=>one({...flow,after:['取书']}),/真实步骤/)
 for(const value of ['2026-02-30','2026-07-01','2025-01-01']){
  const steps=structuredClone(plan.steps)
  steps[1][0]=value
  assert.throws(()=>one({...plan,steps}),/递增的有效日期/)
 }
})

test('one mixed report keeps plan order, image IDs and equal crop sizes through ratio search',async()=>{
 const {mixedExercise}=await import('./examples/gallery/work-mixed.mjs')
 const {workDraft}=await import('./examples/gallery/work-draft.mjs')
 const {recommendCases,chooseCases,reviewPlan}=await import('./examples/gallery/plan.mjs')
 const {fitResponse,validatePlanPages}=await import('./tools/fit.mjs')
 const {normalizeResponse}=await import('./tools/response.mjs')
 const {input,evidence,choices,pack}=mixedExercise()
 const plan=chooseCases(recommendCases(evidence),choices)
 const doc=workDraft(input,plan)
 assert.deepEqual(doc.pages[3],input.pages[3].page)
 assert.equal(reviewPlan(plan,6,doc.pages).pages.flatMap(p=>p.advice).length,0)
 assert.throws(()=>workDraft({pages:input.pages.slice(1)},plan),/页数/)
 assert.throws(()=>workDraft({pages:input.pages.toReversed()},plan),/第 1 页/)
 const changed=structuredClone(doc)
 changed.pages[3].source='无关记录'
 assert.throws(()=>validatePlanPages(changed,plan),/第 4 页/)
 changed.pages[3].source=doc.pages[3].source
 changed.pages[1].figures=[]
 assert.throws(()=>validatePlanPages(changed,plan),/第 2 页/)
 assert.throws(()=>normalizeResponse(JSON.stringify(doc),{figures:[]},6),/缺少原图 camera/)
 const {ok,result}=fitResponse(doc,pack,plan)
 assert.ok(ok)
 assert.ok(!('assets' in result))
 const pair=result.pages[2].tree.children[0]
 assert.equal(pair.ratio[0],pair.ratio[1])
 assert.deepEqual(result.pages[2].tree.crops,doc.pages[2].tree.crops)
 const {docs}=normalizeResponse(JSON.stringify(result),pack,6)
 const slides=layout(JSON.stringify(docs[0].value))
 const pics=slides[2].items.filter(a=>a.kind==='detail')
 assert.equal(pics.length,2)
 assert.ok(Math.abs(pics[0].w-pics[1].w)<.01&&Math.abs(pics[0].y-pics[1].y)<.01)
 assert.ok(slides.every(s=>!s.visual.issues.length))
})

test('layer directions come from each individual boundary and event logs never imply causality',async()=>{
 const {workGuide,workDraft}=await import('./examples/gallery/work-draft.mjs')
 const sample=id=>workGuide().find(r=>r.id===id).example
 const one=v=>workDraft({pages:[v]}).pages[0]
 const data=sample('W05')
 const p=one({...data,links:[['down','up'],['line',null],[null,null]]})
 const arrows=p.tree.drawings[0].marks.filter(m=>m[0]==='arrow')
 assert.equal(arrows.length,2)
 assert.ok(arrows[0][1][0][1]<arrows[0][1][1][1])
 assert.ok(arrows[1][1][0][1]>arrows[1][1][1][1])
 assert.deepEqual(p.table[2],['2 与 3','方向待核','未标注'])
 assert.throws(()=>one({...data,links:[['up','up']]}),/相邻层/)
 assert.throws(()=>one({...data,links:[['up','?'],['up','up'],['down','up']]}),/相邻层/)
 const log=sample('W07')
 const events=[['16:01:00','现场','扫码'],['16:01:00','后台','待核'],['16:02:00','后台','登记']]
 const marks=one({...log,events}).tree.drawings[0].marks
 assert.equal(marks.filter(m=>m[0]==='arrow').length,0)
 const labels=marks.filter(m=>m[0]==='label'&&['扫码','待核','登记'].includes(m[3]))
 assert.equal(labels.length,3)
 assert.equal(labels[0][1],labels[1][1])
 assert.notEqual(labels[0][2],labels[1][2])
 assert.ok(labels[2][1]>labels[1][1])
 assert.throws(()=>one({...log,events:events.toReversed()}),/时间顺序/)
 assert.throws(()=>one({...log,events:[events[0],...events]}),/同一主体/)
 assert.throws(()=>one({...log,events:[['16:00','现场','到达'],...events]}),/时间精度/)
 assert.throws(()=>one({...sample('W02'),images:null}),/最多一幅/)
})

test('staffing validates proposed support per night even when totals match',async()=>{
 const {workDraft}=await import('./examples/gallery/work-draft.mjs')
 const data={id:'W10',days:['周一','周二','周三'],before:[5,2,3],after:[3,4,3],need:4,source:'模拟值班表',reviewer:'值班经理'}
 const build=(extra:any)=>workDraft({pages:[{...data,...extra}]}).pages[0]
 const p=build({support:[['甲组',0,1,0],['乙组',0,1,0]]})
 assert.deepEqual(p.table[1],['排班人次',10,10])
 assert.deepEqual(p.table[3],['缺口人次',3,2])
 assert.deepEqual(p.table.at(-1),['超出需求人次',1,0])
 assert.match(p.sections[0].points[0],/甲组 1 人次、乙组 1 人次/)
 assert.match(build({}).sections[0].points[0],/核对增排 2 人次的来源/)
 assert.throws(()=>build({support:[['甲组',1,1,0]]}),/周一支援合计应为 0/)
 assert.throws(()=>build({support:[['甲组',0,1,0],['甲组',0,1,0]]}),/不重复/)
 assert.throws(()=>build({support:[['甲组',0,2,null]]}),/拟增派人数/)
})
