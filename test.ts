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
 assert.equal(samples.length,11)
 const pages=samples.flatMap(doc=>layout(JSON.stringify(doc)))
 assert.deepEqual(samples.map(d=>d.pages[0].layout),Object.keys(components))
 const z=await JSZip.loadAsync(await render(pages))
 assert.equal(z.file(/^ppt\/slides\/slide\d+\.xml$/).length,11)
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
  assert.equal(call(['components']).components.length,11)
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
