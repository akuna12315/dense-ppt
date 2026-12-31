import {drawingParts,validateTree,documentText,flowGeometry,themeData,emphasisInk,colorPanels,splitTheme} from './web/protocol.js';import PptxGenJS from 'pptxgenjs';import JSZip from 'jszip'
type Item={ [key:string]:any,kind:string,id:string,x:number,y:number,w:number,h:number,color:string,text?:string,size?:number,bold?:boolean}
type Section={heading:string,body:string,formula?:string,detail?:string}
const ink='132E47',teal='007D78',slate='354F65',rule='D3E0E6'
function toneParts(s:string){
 const parts:{text:string,tone:string}[]=[]
 let offset=0
 for(const m of s.matchAll(/(\+\+|\^\^)([^\n]+?)\1/g)){
  parts.push({text:s.slice(offset,m.index),tone:''},{text:m[2],tone:m[1]==='++'?'positive':'alert'})
  offset=m.index!+m[0].length
 }
 parts.push({text:s.slice(offset),tone:''})
 return parts
}
function plainText(s:string){return toneParts(s).map(p=>p.text).join('').replaceAll('**','')}
function estimatedWidth(str:string,size:number){
 return [...str].reduce((s,c)=>s+(c.charCodeAt(0)>127?1:/[A-Z]/.test(c)?.81:.61)*size,0)
}
function lines(str:string,w:number,size:number){
 str=plainText(str)
 let out:string[]=[],line='',used=0
 for(const token of str.match(/[a-zA-Z0-9.%]+|./gu)||[]){
  const dx=estimatedWidth(token,size)
  if(dx>w)throw Error('单词过长，请分行 '+token.slice(0,16))
  if(used+dx>w){
   const prev=Array.from(line)
   if(prev.length>1&&(/^[，。！？、；：）】》]/.test(token)||/[（《【]$/.test(line))){
    const tail=line.match(/[a-zA-Z0-9.%]+$/)?.[0]||prev.at(-1)!;prev.splice(-tail.length)
    if(prev.length){out.push(prev.join(''));line=tail;used=tail.length*size*(tail.charCodeAt(0)>127?1:.65)}else{out.push(line);line='';used=0}
   }else{out.push(line);used=0;line=''}
  }
  line+=token;used+=dx
 }
 return [...out,line]
}
function compareClaims(a:string,b:string){
 const clean=(s:string)=>s.normalize('NFKC').toLowerCase().replace(/均方根误差/g,'rmse').replace(/平均绝对误差/g,'mae').replace(/下降|减小|减少/g,'降低').replace(/增大|上升|增加/g,'提高').replace(/与(.{1,16}?)相比/g,'相比$1').replace(/结果表明|实验显示|可以看出|可以发现|由此可知|这说明|的|了|为|是/g,'').replace(/[\s，。！；、,:]/g,'')
 const x=clean(a),y=clean(b)
 if(!x||!y)return false
 if(x===y)return true
 if(Math.min(x.length,y.length)<8)return false
 const anchors=(s:string)=>JSON.stringify(s.match(/[a-z]+|[+−-]?\d+(?:\.\d+)?%?|不|未|无|非|仅|可能|低于|高于|降低|提高|超过|前|后|正|负|不同|最大|最小/g)||[])
 if(anchors(x)!==anchors(y))return false
 const pairs=(s:string)=>new Set(Array.from(s.slice(1),(_,i)=>s.slice(i,i+2)))
 const l=pairs(x),r=pairs(y)
 return 2*[...l].filter(t=>r.has(t)).length/(l.size+r.size)>=.84
}
function pictureRatio(data:string){
 const bytes=Uint8Array.from(atob(data.slice(data.indexOf(',')+1,data.indexOf(',')+37)),c=>c.charCodeAt(0))
 if(bytes.length<24)throw Error('配图格式无效')
 const view=new DataView(bytes.buffer),ratio=view.getUint32(16)/view.getUint32(20)
 if(!Number.isFinite(ratio)||ratio<=0)throw Error('配图格式无效')
 return ratio
}
function modeLabel(text:string){return /假设|例如/.test(text)?'计算示例':'偏差判读'}
function page(md:string,index:number,assets:Map<string,string>){
 const block=md.match(/^```mermaid[ \t]*\r?\n([\s\S]*?)\r?\n```[ \t]*\r?$/m)
 const flow=block?.[1].trim()
 if(block)md=md.replace(block[0],'')
 const treeMark=md.match(/^<!-- compose (.+) -->\r?$/m)
 if(treeMark){
  if(flow||md.match(/^<!-- compose /gm)!.length!==1)throw Error('组合布局不能混用多棵树或流程图')
  md=md.replace(treeMark[0],'')
 }
 const paired=md.includes('<!-- paired -->'),pictureSlots:number[]=[],halves:string[][][]=[[],[]]
 const figures:{caption:string,data:string}[]=[]
 let legend=''

 let topic='',analysis:string[]=[],note='',title='',summary='',source='',sections:Section[]=[],table:string[][]=[]
 for(const raw of md.split('\n')){
  const s=raw.trim()
  if(!s||s==='<!-- paired -->'||s==='<!-- cards -->'||s==='<!-- rows -->'||s==='<!-- inset -->'||s==='<!-- columns -->'||/^<!-- layout:(process|parallel|cause|grid|layers|timeline) -->$/.test(s))continue
  const figure=s.match(/^!\[(.+?)\]\(([\w-]+)\)$/)
  if(figure){
   const data=assets.get(figure[2])
   if(!data)throw Error('缺少原图 '+figure[2])
   pictureSlots.push(sections.length);figures.push({caption:figure[1],data});continue
  }
  if(s.startsWith('% ')){legend=s.slice(2);continue}
  if(s.startsWith('# ')&&!title)title=s.slice(2)
  else if(s.startsWith('> '))summary+=s.slice(2)
  else if(s.startsWith('= ')&&sections.length)sections.at(-1)!.formula=s.slice(2)
  else if(s.startsWith('~ ')&&sections.length)sections.at(-1)!.detail=s.slice(2)
  else if(s.startsWith('^ '))topic=s.slice(2)
  else if(s.startsWith('+ '))analysis.push(s.slice(2))
  else if(s.startsWith('! '))note+=s.slice(2)
  else if(s.startsWith('@ '))source+=s.slice(2)
  else if(s.startsWith('## '))sections.push({heading:s.slice(3),body:''})
  else if(s.startsWith('|')&&s.endsWith('|')){
   const row=s.slice(1,-1).split('|').map(t=>t.trim())
   if(paired&&(sections.length<1||sections.length>2))throw Error('每张表放在对应小节内')
   if(!row.every(c=>/^:?-+:?$/.test(c)))(paired?halves[sections.length-1]:table).push(row)
  }else if(sections.length&&!s.startsWith('#'))sections.at(-1)!.body+=(s.startsWith('- ')?'\n':'')+s
  else throw Error('无法识别文稿行 '+s.slice(0,25))
 }
 if(flow&&!title)title='流程图'
 if(!title||(!flow&&(!summary||!sections.length))||sections.some(s=>!s.body))throw Error('需要标题、摘要及带正文的小节')
 const items:Item[]=[]
 function shape(id:string,x:number,y:number,w:number,h:number,color:string,kind='rect'){
  items.push({kind,id,x,y,w,h,color})
 }
 function wrapText(id:string,text:string,w:number,size:number){
  const normal=lines(text,w,size)
  // Keep the measured line count. PowerPoint includes extra advance at a
  // paragraph break, so prefer a clause boundary with a little room to spare.
  if(treeMark&&/^正文/.test(id)&&normal.length===2&&w>=size*10){
   const value=normal.join(''),safe=w-size*.28
   const clauses=[...value.matchAll(/[，。；！？：]/gu)]
    .map(m=>m.index+1)
    .filter(i=>i>=5&&value.length-i>=5)
    .sort((a,b)=>Math.abs(2*a-value.length)-Math.abs(2*b-value.length))
   for(const i of clauses){
    const pair=[value.slice(0,i),value.slice(i)]
    if(pair.every(s=>estimatedWidth(s,size)<=safe))return pair
   }
   if(estimatedWidth(normal[0],size)>safe&&
      (value.match(/[a-zA-Z0-9.%]+|./gu)||[]).every(t=>estimatedWidth(t,size)<=safe)){
    const inset=lines(text,safe,size)
    if(inset.length===2&&inset[1].length>3)return inset
   }
  }
  if(/^正文/.test(id)&&normal.length>1&&normal.at(-1)!.length<=3){
   const prev=normal.at(-2)!,tail=normal.at(-1)!
   for(let k=5;k<=prev.length-5;k++){
    const cut=prev.length-k
    if(/^[，。？！；：、）》】]/.test(prev[cut])||/[（《【]$/.test(prev[cut-1]))continue
    if(/[a-zA-Z0-9]/.test(prev[cut-1])&&/[a-zA-Z0-9]/.test(prev[cut]))continue
    if(/[\uDC00-\uDFFF]/.test(prev[cut]))continue
    if(lines(prev.slice(cut)+tail,w,size).length===1)normal.splice(-2,2,prev.slice(0,cut),prev.slice(cut)+tail)
    break
   }
  }
  if(id!=='图下结论'||normal.length!==2)return normal
  const sentences=text.split(/(?<=。)/).filter(Boolean)
  if(sentences.length===2&&sentences.every(t=>lines(t,w,size).length===1))
   return sentences.map(plainText)
  return normal
 }
 function label(id:string,text:string,x:number,y:number,w:number,size:number,color=ink,bold=false,max=1){
  const arr=wrapText(id,text,w,size)
  if(arr.length>max)throw Error(id+' 文字过长，请缩短或拆页')
  // Resolve emphasis against plain text, then split it at the same lines for SVG and DrawingML.
  const marks:string[]=[]
  let boldOn=false
  for(const chunk of toneParts(text)){
   chunk.text.split('**').forEach((part,i)=>{
    if(i)boldOn=!boldOn
    for(let j=0;j<part.length;j++)marks.push(chunk.tone||(boldOn?'normal':''))
   })
  }
  if(!marks.some(Boolean)&&!bold&&/^(正文|分析|说明正文)/.test(id)){
   const match=text.match(/\d+(?:\.\d+)?\s*(?:%|Ah|Wh|个月|秒|倍|辆)|[A-Z][A-Za-z0-9]{1,12}/)
   if(match)marks.fill('normal',match.index!,match.index!+match[0].length)
  }
  let offset=0
  const runs=arr.map(line=>{
   const parts:{text:string,strong:boolean,tone:string}[]=[]
   for(const c of line){
    const tone=marks[offset]||'',strong=!!tone;offset+=c.length
    if(parts.at(-1)?.tone===tone)parts.at(-1)!.text+=c
    else parts.push({text:c,strong,tone})
   }
   return parts
  })
  items.push({kind:'text',id,runs,text:arr.join('\n'),x,y,w,h:arr.length*size*1.38,color,size,bold})
 }
 shape('accent',0,0,960,3,teal)
 label('标题',title,28,7,904,25,ink,true)
 const fs=lines(summary,866,18.5).length>2?17:18.5
 if(summary)label('摘要',summary,48,51,866,fs,ink,false,2)
 shape('rule',28,items.at(-1)!.y+items.at(-1)!.h+6,904,0.7,'B0D6D2')
 const inset=md.includes('<!-- inset -->')
 if(inset&&(figures.length!==1||table.length<2||table.length>5||table[0].length<2||table[0].length>4||table.some(r=>r.length!==table[0].length||r.includes(''))))throw Error('图旁表需要一张图、2 至 4 列、1 至 4 行数据')
 const chart=!treeMark&&!paired&&table.length>0&&!inset
 if(analysis.length&&!chart&&!figures.length)throw Error('表下分析需要表格')
 if(note&&chart){analysis.push(note);note=''}
 if(chart)for(const s of sections)if(s.detail)s.body=s.detail+'\n'+s.body
 const requested=md.match(/^<!-- layout:(process|parallel|cause|grid|layers|timeline) -->\s*$/m)?.[1]
 const subject=title+' '+sections.map(s=>s.heading).join(' ')
 const causal=/为什么|导致|成因|影响预测|原因分析|原因与|因果|引发/.test(subject)
 const ordered=/步骤|流程|工序|依次/.test(title)||/依次|先后|首先/.test(summary)||/降阶|第一步|首先|然后|最后|接着|依次|准备阶段/.test(subject)||sections.filter(s=>/步骤|工序|流程/.test(s.heading)).length>=2
 const specified=['grid','layers','timeline'].includes(requested||'')?requested:''
 const plain=!paired&&!chart&&!flow&&!figures.length&&!legend&&!topic&&!sections.some(s=>s.detail||s.formula)&&!/^<!-- (cards|rows|columns) -->/m.test(md)
 if(specified&&!plain)throw Error('四宫格、分层架构和时间轴仅支持文字小节，请移除冲突标记或选择自动布局')
 const autoDesign=plain&&!/定义|指标释义|概念辨析|术语说明/.test(title)&&!requested&&sections.length>=3&&sections.length<=5?
  sections.every(s=>/层$/.test(s.heading))?'layers':
  sections.every(s=>/^(?:第.{1,4}阶段|阶段[一二三四五1-5]|20\d\d年|[0-9]{1,2}月|Q[1-4]|T[+-]\d)/.test(s.heading))?'timeline':
  sections.length===4&&!causal&&!ordered&&Math.max(...sections.map(s=>s.body.length))<=Math.min(...sections.map(s=>s.body.length))*3+30?'grid':'':''
 let design=specified||autoDesign
 const conceptTitle=/定义|指标释义|概念辨析|术语说明/.test(title)
 const concepts=!requested&&!paired&&!chart&&!figures.length&&!flow&&sections.length>=2&&sections.length<=4&&!md.includes('<!-- rows -->')&&
  (conceptTitle||(!ordered&&!causal&&sections.every(s=>s.formula)))&&sections.every(s=>split(s.body).length>=2)
 const mode=treeMark?'compose':paired?'parallel':chart?'comparison':specified?(specified==='timeline'?'process':'parallel'):requested||(concepts?'parallel':causal?'cause':ordered?'process':'parallel')
 const reason=paired?'双栏对照，证据和说明逐栏对应':chart?'检测到数据表，默认保留原始数值':requested?'已固定本页版式':causal?'标题或小节包含因果线索':ordered?'检测到过程或顺序线索':'未检测到先后关系，按并列内容展示'
 const n=sections.length
 const illustrated=figures.length>0
 if(figures.length>(treeMark?6:2)||chart&&analysis.length>figures.length&&illustrated)throw Error('每页支持一至两图，图下共用一段分析')
 const isColumn=md.includes('<!-- columns -->')
 let top=items.find(a=>a.id==='rule')!.y+10
 const end=note?443:500
 if(note){
  shape('noteRule',28,450,904,1,rule)
  label('说明标签',modeLabel(note),28,465,100,15,teal,true)
  label('说明正文',note,139,455,793,14,ink,false,2)
 }
 function partsOf(body:string){
  return body.split(/^- /m.test(body)?/\n/:/\n|(?<=[。！？；])/).map(x=>x.trim().replace(/^- +/,'')).filter(Boolean)
 }
 function split(body:string){return partsOf(body).map(t=>t.replace(/^[•◆▪■□✓➢·] +/,''))}
 function measure(body:string,w:number,f:number){
  const points=split(body)
  return points.map(t=>lines(t,w-14,f).length*f*1.38).reduce((a,b)=>a+b,0)+Math.max(0,points.length-1)*4
 }
 function bullets(id:string,body:string,x:number,y:number,w:number,f:number,gap=4,aligned:number[]=[]){
  const rawPoints=partsOf(body)
  split(body).forEach((t,j)=>{
   if(aligned[j]!=null)y=aligned[j]
   const symbol=rawPoints[j].match(/^([•◆▪■□✓➢·]) +/)?.[1]||(mode==='process'?'➢':/^分析/.test(id)?'◆':'•')
   label(id+'点'+j,symbol,x,y+Math.max(0,(f-12)*.52),13,12,teal,true)
   items.at(-1)!.marker=true
   label(id+(j?'分项'+j:''),t,x+14,y,w-14,f,ink,false,22)
   items.at(-1)!.bullet=symbol
   y+=items.at(-1)!.h+gap
  })
  return y-gap
 }
 const panels:Item[]=[]
 if(flow){
  if(n>3||chart||figures.length||note||analysis.length||legend||sections.some(s=>s.formula||s.detail))throw Error('流程图可搭配最多三个说明小节，请将表格和配图另起一页')
  const vertical=/^\s*(?:flowchart|graph)\s+(?:TB|TD|BT)/im.test(flow)
  const regions:any[]=[],warnings:string[]=[]
  const rect={x:30,y:top+7,w:n&&vertical?494:900,h:end-top-12}
  const gap=14,w=vertical?380:(904-gap*(n-1))/Math.max(1,n)
  let f=17
  const need=(size:number)=>{
   const hs=sections.map(s=>measure(s.body,w-18,size)+49)
   return n?(vertical?hs.reduce((a,b)=>a+b)+gap*(n-1):Math.max(...hs)):0
  }
  while(f>13&&need(f)>(vertical?end-top:end-top-161))f-=.5
  if(need(f)>(vertical?end-top:end-top-161))throw Error('流程图说明过长，请缩短或拆页')
  const area=vertical?end-top:Math.max(need(f),n?133:0)
  if(n&&!vertical)rect.h-=area+14
  const graphic=flowGeometry(flow,rect,lines)
  items.push(...graphic)
  const stats=(name:string,target:string,r:any,content:any[])=>{
   const fill=Math.min(100,Math.round(100*content.reduce((v,a)=>v+a.w*a.h,0)/(r.w*r.h)))
   const spans=content.map(a=>[a.y,a.y+a.h]).sort((a,b)=>a[0]-b[0])
   let last=r.y,empty=0
   for(const [u,v] of spans){empty=Math.max(empty,u-last);last=Math.max(last,v)}
   const blank=+(Math.max(empty,r.y+r.h-last)/20).toFixed(1)
   const diagram=target==='\x60\x60\x60mermaid'
   regions.push({...r,name,target,fill,distinct:fill,blank,repeats:[],points:diagram?0:content.length,values:0,plots:diagram?1:0,advice:!diagram&&blank>2?'精简说明区或补充依据':''})
  }
  stats('流程节点','\x60\x60\x60mermaid',rect,graphic.filter(a=>a.kind==='flowNode'))
  let yy=vertical?top:end-area
  const extra=n&&vertical?(end-top-need(f))/n:0
  sections.forEach((s,i)=>{
   const x=vertical?552:28+i*(w+gap),h=vertical?measure(s.body,w-18,f)+49+extra:area
   panels.push({kind:'rect',id:'说明底色'+i,x,y:yy,w,h,color:i%2?'ECF6F5':'EDF3F9'})
   label('小标题'+i,s.heading,x+10,yy+5,w-20,16,ink,true)
   shape('分隔'+i,x+10,yy+31,w-20,1,teal)
   const start=items.length
   bullets('正文'+i,s.body,x+8,yy+38,w-18,f)
   stats(s.heading,'## '+s.heading,{x,y:yy+34,w,h:h-34},items.slice(start).filter(a=>!a.marker))
   if(vertical)yy+=h+gap
  })
  shape('bottom',28,507,904,1,rule)
  label('页码',String(index+1).padStart(2,'0'),898,511,32,12,teal,true)
  if(summary)panels.push({kind:'rect',id:'结论底色',x:28,y:45,w:904,h:items.find(a=>a.id==='摘要')!.h+12,color:'EAF5F3'},{kind:'rect',id:'结论标记',x:28,y:45,w:5,h:items.find(a=>a.id==='摘要')!.h+12,color:teal})
  const count=graphic.filter(a=>a.kind==='flowNode').length
  return {title,source,backdrop:panels,items,regions,mode:'flow',requested:'auto',arrangement:'flow',warnings,grid:{maxRows:Math.max(...regions.map(r=>r.blank))},reason:'Mermaid · '+count+' 个节点，'+graphic.filter(a=>a.kind==='flowEdge').length+' 条连线'}
 }

 const cells:{x:number,y:number,w:number,h:number}[]=[]
 const treeBoxes:{name:string,x:number,y:number,w:number,h:number,target:string}[]=[]
 const conclusion=/^(总体|核心|主要|综合|关键|最终)?(结论|判断|发现|结论与建议|小结)$/
 const meta=/^(报告范围|评价范围|对照口径|证据基础|报告结构|汇报范围|报告口径|汇报内容|评价口径)$/
 const framing=sections.filter(s=>meta.test(s.heading)).length
 const role=framing>=2||/总览|概览|概况|总体表现|性能总体/.test(title)?'总览':figures.length?'图证':table.length?'对比':/结论|总结|展望/.test(title)?'总结':'说明'
 const visual={role,images:[] as any[],rows:[] as any[],issues:[] as string[],advice:[] as string[]}
 function compareRow(ids:number[],path:string){
  const groups=ids.map(i=>items.filter(a=>a.id==='正文'+i||a.id.startsWith('正文'+i+'分项')))
  if(groups.length<2||groups.some(g=>!g.length))return
  const starts=groups.map(g=>g[0].y),counts=groups.map(g=>g.reduce((n,a)=>n+a.text!.split('\n').length,0))
  const offset=Math.round(Math.max(...starts)-Math.min(...starts))
  visual.rows.push({path,sections:ids.map(i=>i+1),lines:counts,offsetPt:offset})
  if(offset>4)visual.advice.push(path+' 正文起点差 '+offset+' pt，缩短高标题或增加该排高度')
  if(Math.max(...counts)-Math.min(...counts)>2)visual.advice.push(path+' 正文行数 '+counts.join('/')+'，优先给长栏增加宽度或精简长句，不要补空话')
 }
 let cards=false,alignedRows=0,columns=false,reading:{rx:number}|undefined
 const figureZones:{x:number,y:number,w:number,h:number}[]=[]
 if(treeMark){
  const tree=JSON.parse(treeMark[1])
  validateTree(tree,n,figures.length,table.length>0)
  // When text and cards share a grid, align their inside edges as well
  // as their outside edges. The same inset is used during measurement.
  const leaves=(t:any):string[]=>typeof t==='string'?[t]:t.children.flatMap(leaves)
  const parts=leaves(tree)
  const ratioFor=(i:number)=>{
   const crop=tree.crops?.[i]
   return pictureRatio(figures[i].data)*(crop?crop[2]/crop[3]:1)
  }
  const mixed=parts.some(k=>k.startsWith('card:'))&&parts.some(k=>k.startsWith('text:'))
  const uniformRows=tree.type==='column'&&tree.children.filter((t:any)=>t.type==='row'&&t.children.length===2)
  const splitGrid=uniformRows&&uniformRows.length>=2
  const focus=(i:number)=>conclusion.test(sections[i].heading)
  if(note||legend||analysis.length||topic||sections.some(s=>s.formula||s.detail)||requested||paired||inset||isColumn||/^<!-- (?:cards|rows) -->/m.test(md))throw Error('组合布局与旧版式标记冲突')
  function textMetrics(type:string,i:number,w:number,fail:(msg:string)=>never){
   const s=sections[i],pts=split(s.body),step=type==='steps',strip=type==='strip',card=type==='card'
   if(step&&pts.length<2)fail('steps 至少需要两个有序要点')
   const pad=card||mixed&&w>=300&&!strip?15:strip?10:6,inside=w-pad*2
   const side=strip?Math.min(210,inside*.29):0
   const inset=pad+side+(step?38:0),bw=w-pad-inset
   if(bw<100)fail('正文过窄，建议改用 text')
   const hw=strip?side-14:inside
   const size=(type==='metric'?[42,36,31,26,22]:[20,18,17,16]).find(f=>lines(s.heading,hw,f).length===1)
   if(!size)return fail(s.heading+' 标题过长，请缩短或增宽')
   const hh=size*1.38,gap=step?12:7
   const need=(f:number)=>pts.reduce((total,t)=>total+lines(t,bw,f).length*f*1.38,0)+(pts.length-1)*gap
   const header=strip?0:hh+10
   return {s,pts,step,strip,card,pad,inset,bw,hw,size,hh,gap,need,header}
  }
  // A short side label cannot share a baseline with stacked headings. In a
  // mixed row use the stacked form for both measurement and final placement.
  function rowChild(node:any,i:number){
   const child=node.children[i]
   return node.type==='row'&&typeof child==='string'&&child.startsWith('strip:')&&
    node.children.some((c:any)=>typeof c==='string'&&/^(text|card|steps|metric):/.test(c))
    ?child.replace('strip:','text:'):child
  }
  const spacing=(node:any)=>node.type==='column'?12:node.callouts||node.zoom?48:node.connect?36:18
  function minHeight(node:any,w:number,f:number,path:string):number{
   if(w<136)throw Error(path+' · 空间不足，请增大比例或减少分区')
   if(typeof node==='string'){
    const [type,ref]=node.split(':'),i=Number(ref)-1
    if(type==='art')return 120
    if(type==='plot')return 155
    if(type==='bars')return 34+28*(table.length-1)
    if(type==='roadmap'||type==='tracks')return 45+38*(table.length-1)
    if(type==='table')return Math.max(61,21*table.length)
    if(type==='figure'){
     const pic=figures[i],r=ratioFor(i)
     return Math.ceil(Math.max(88,88/r,Math.sqrt(23000/r))+9+lines(pic.caption,w,14).length*14*1.38)
    }
    const m=textMetrics(type,i,w,msg=>{throw Error(path+' · '+msg)})
    return Math.max(61,Math.ceil(m.header+m.need(f)+(m.card?20:8)))
   }
   const row=node.type==='row',weights:number[]=node.ratio||node.children.map(()=>1)
   const sum=weights.reduce((a,b)=>a+b),gap=spacing(node)*(weights.length-1)
   const heights=weights.map((weight,i)=>minHeight(rowChild(node,i),row?(w-gap)*weight/sum:w,f,path+'.children['+i+']'))
   if(row)return Math.max(...heights)
   return gap+(node.ratio?Math.max(...heights.map((v,i)=>v*sum/weights[i])):heights.reduce((a,b)=>a+b))
  }
  function place(node:any,x:number,y:number,w:number,h:number,path:string){
   const fail=(msg:string):never=>{throw Error(path+' · '+msg)}
   if(w<136||h<61)fail('空间不足，请增大比例或减少分区')
   if(typeof node!=='string'){
    const horizontal=node.type==='row',gap=spacing(node)
    const weights:number[]=node.ratio||node.children.map(()=>1)
    const sum=weights.reduce((a,b)=>a+b,0),span=(horizontal?w:h)-gap*(weights.length-1)
    let sizes=weights.map(v=>span*(v/sum))
    if(!horizontal&&!node.ratio){
     for(const f of [17,16,15,14,13]){
      const mins=weights.map((_,i)=>minHeight(node.children[i],w,f,path+'.children['+i+']'))
      const remaining=span-mins.reduce((a,b)=>a+b)
      if(remaining<0)continue
      // Share surplus in proportion to measured content instead of inflating a short footnote.
      sizes=mins.map(m=>m*span/(span-remaining))
      break
     }
    }
    const start=items.length
    let offset=0
    weights.forEach((weight,i)=>{
     const size=sizes[i]
     if(node.connect&&i)shape('流程连接'+path+'-'+i,x+offset-gap+5,y+h/2-10,gap-10,20,teal,'rightArrow')
     // Reserve inset width only for notes with an actual crop.
     const inset=node===tree.children[1]&&tree.zoom?.[i]?Math.min(168,w*.43):0
     place(rowChild(node,i),(horizontal?x+offset:x)+inset,horizontal?y:y+offset,(horizontal?size:w)-inset,horizontal?h:size,path+'.children['+i+']')
     offset+=size+gap
    })
    // A drawing and the first table of an adjacent stack often have matching
    // header bands. Anchor their visible tops inside their own allocated cells.
    if(horizontal&&node.align!==false&&!node.connect&&node.children.length===2){
     const children=node.children
     const artIndex=children.findIndex((v:any)=>typeof v==='string'&&v.startsWith('art:'))
     const other=children[1-artIndex]
     if(artIndex>=0&&(other==='table'||(other?.type==='column'&&other.align!==false&&other.children[0]==='table'))){
      const art=items.slice(start).find(a=>a.kind==='drawing'&&a.id==='工程图'+(Number(children[artIndex].split(':')[1])-1))
      const tab=items.slice(start).find(a=>a.kind==='table')
      if(art&&tab&&art.h>=.72*h){
       const top=Math.min(art.y,tab.y)
       // Do not leave a short standalone table stranded above a large gap.
       if(other!=='table'||tab.h>=.72*h)art.y=tab.y=top
      }
     }
    }
    const plain=node.children.every((v:any)=>typeof v==='string'&&v.startsWith('text:'))
    const ids:number[]=weights.map((_,i)=>rowChild(node,i))
     .filter(v=>typeof v==='string'&&/^(text|card|metric|steps):/.test(v)).map(v=>Number(v.split(':')[1])-1)
    if(horizontal&&ids.length>1){
     const groups=ids.map(key=>items.slice(start).filter(a=>a.id==='小标题'+key||a.id.startsWith('正文'+key)||a.id.startsWith('步骤'+key+'_')))
     const head=Math.min(...groups.map(g=>g[0].y))
     const body=head+Math.max(...groups.map(g=>g[1].y-g[0].y))
     for(const group of groups){
      const bottom=Math.max(...group.slice(1).map(a=>a.y+a.h))
      const shift=Math.min(body-group[1].y,Math.max(0,y+h-4-bottom))
      group[0].y=head
      for(const a of group.slice(1))a.y+=shift
     }
     compareRow(ids,path)
    }
    if(plain&&!node.connect&&node.frame!==false){
     panels.push({kind:'rect',id:'文字组边框'+path,x:x-2,y:y-2,w:w+4,h:h+4,color:'B6CAD9',outline:true})
     let at=0
     for(const [i,size] of sizes.slice(0,-1).entries()){
      at+=size+gap
      panels.push({kind:'rect',id:'文字组分隔'+path+'-'+i,x:horizontal?x+at-gap/2:x+9,y:horizontal?y+9:y+at-gap/2,w:horizontal?.7:w-18,h:horizontal?h-18:.7,color:'D1DFE8'})
     }
    }
    return
   }
   const [type,ref]=node.split(':'),i=Number(ref)-1
   const zone=(name:string,target:string)=>treeBoxes.push({x,y,w,h,name,target})
   if(type==='art'){
    const drawing=tree.drawings[i],parts=drawingParts(drawing),[W,H]=drawing.size
    const k=Math.min(w/W,h/H)
    if(parts.some((p:any)=>p.kind==='label'&&p.size*k<9.95))fail('绘图字号小于 10 pt，请扩大图区或精简标注')
    if(W*H*k*k<w*h*.45)fail('绘图与容器比例差异过大，请改分区或画布宽高')
    items.push({kind:'drawing',id:'工程图'+i,x:x+(w-W*k)/2,y:y+(h-H*k)/2,w:W*k,h:H*k,k,parts,color:ink})
    zone('工程图'+(i+1),'art:'+ref)
    return
   }
   if(type==='figure'){
    const {data,caption}=figures[i],ratio=ratioFor(i),crop=tree.crops?.[i]
    if(tree.insets){
     // Inset labels belong to the image, not the neighboring text sections.
     const slots=tree.insets.length,cell=(h-10*(slots-1))/slots
     const aspect=Math.max(...tree.insets.map((a:any)=>ratio*a.rect[2]/a.rect[3]))
     const rail=Math.min(w*.35,Math.max(128,(cell-27)*aspect+2))
     const span=w-rail-14
     const cap=lines(caption,span,14).length*14*1.38
     const iw=Math.min(span,(h-cap-8)*ratio),ih=iw/ratio
     if(Math.min(iw,ih)<120||iw*ih<36000)fail('insets 需要更大的全图区')
     const px=x+(span-iw)/2,py=y+(h-cap-8-ih)/2
     items.push({kind:'image',id:'原图0',data,x:px,y:py,w:iw,h:ih,color:ink})
     label('图题0',caption,x,py+ih+8,span,14,ink,true,2)
     for(const [j,detail] of tree.insets.entries()){
      const [u,v,dw,dh]=detail.rect,W=iw*dw/100,H=ih*dh/100
      const c=['12648A','AA5014','007866'][j],lx=x+w-rail,ly=y+j*(cell+10)
      const scale=Math.min((rail-2)/W,(cell-27)/H)
      if(scale<1.1||Math.min(W,H)*scale<48||lines(detail.label,rail-6,14).length>1)
       fail('insets '+(j+1)+' 无法清晰放大，缩短标签、缩小选区或增大图片区')
      const fw=W*scale,fh=H*scale
      items.push({kind:'rect',id:'取景框'+j,x:px+iw*u/100,y:py+ih*v/100,w:W,h:H,color:c,outline:true,strokeWidth:2.6})
      items.push({kind:'detail',id:'细节窗'+j,data,crop:detail.rect,x:lx+(rail-fw)/2,y:ly+(cell-27-fh)/2,w:fw,h:fh,color:ink})
      panels.push({kind:'rect',id:'细节标签底'+j,x:lx,y:ly+cell-23,w:rail,h:23,color:c})
      label('细节标签'+j,detail.label,lx+4,ly+cell-22,rail-6,14,'FFFFFF',true)
     }
     zone('全景与局部','![')
     return
    }
    const cap=lines(caption,w,14).length*14*1.38
    const iw=Math.min(w,(h-cap-8)*ratio),ih=iw/ratio
    if(Math.min(iw,ih)<88||iw*ih<23000)fail('原图 '+ref+' 显示过小，请扩大区域，当前 '+Math.round(iw)+' × '+Math.round(ih)+' pt，分区 '+Math.round(w)+' × '+Math.round(h)+' pt')
    const sy=y+(h-ih-cap-8)/2
    items.push({kind:crop?'detail':'image',crop,id:'原图'+i,data,x:x+(w-iw)/2,y:sy,w:iw,h:ih,color:ink})
    label('图题'+i,caption,x,sy+ih+8,w,14,ink,true,2)
    zone('原图'+ref,'![')
    return
   }
   if(type==='roadmap'||type==='tracks'){
    const [head,...rows]=table
    if(w<510||rows.length<2||rows.length>6||table.some(r=>r.length!==head.length||r.some(t=>!t.trim())))fail(type+' 需要足够宽度、表头和 2–6 行完整数据')
    const tones=['185482','00796E','8F501B','634893','23596F','146856']
    const panel=(id:string,X:number,Y:number,W:number,H:number,color:string)=>panels.push({kind:'rect',id,x:X,y:Y,w:W,h:H,color})
    const cell=(id:string,t:string,X:number,Y:number,W:number,H:number,color:string,bold=false)=>{
     const f=[17,16,15,14,13].find(f=>lines(t,W-16,f).length*f*1.38<=H-6)
     if(!f)return fail(type+' 的「'+t+'」过长，请缩短或扩大区域')
     const count=lines(t,W-16,f).length
     label(id,t,X+8,Y+(H-count*f*1.38)/2,W-16,f,color,bold,count)
    }
    if(type==='roadmap'){
     if(head.length<3||head.length>4||h<36+rows.length*38)fail('roadmap 需要 3–4 列，建议通栏放置并增加高度')
     const cw=(w-34*(head.length-1))/head.length,rh=(h-36)/rows.length
     head.forEach((title,j)=>{
      const X=x+j*(cw+34)
      panel('路径栏'+j,X,y,cw,30,ink)
      cell('路径名'+j,title,X,y,cw,30,'FFFFFF',true)
      for(let i=0;i<rows.length;){
       let end=i+1
       while(end<rows.length&&rows[i][j]===rows[end][j])end++
       const Y=y+36+i*rh,H=(end-i)*rh-6,key=j+'_'+i
       panel('路径底'+key,X,Y,cw,H,j===0?'DCEAF5':j===head.length-1?'DDF1EC':'EFF3F7')
       panel('路径标记'+key,X,Y,4,H,j===0?tones[0]:j===head.length-1?tones[1]:'8298AA')
       cell('路径内容'+key,rows[i][j],X,Y,cw,H,j===head.length-1?tones[1]:ink,j===0)
       i=end
      }
      if(j)rows.forEach((r,i)=>{
       // Consecutive identical edges represent one relation.
       if(i&&r[j]===rows[i-1][j]&&r[j-1]===rows[i-1][j-1])return
       let last=i+1
       while(last<rows.length&&r[j]===rows[last][j]&&r[j-1]===rows[last][j-1])last++
       shape('路径连接'+j+'_'+i,X-29,y+33+(i+last)*rh/2-8,24,16,tones[j-1],'rightArrow')
      })
     })
     zone('技术路线','|')
    }else{
     if(head.length!==4||h<45+rows.length*32)fail('tracks 需要任务、开始、结束、阶段四列及足够高度')
     const spans=rows.map(([name,a,b,stage])=>{
      if(![a,b].every(s=>/^-?\d+(\.\d+)?$/.test(s)&&Number.isFinite(+s))||+a>=+b)fail('tracks 起止须为同单位数值，结束大于开始')
      return {name,a:+a,b:+b,stage}
     })
     const lo=Math.min(...spans.map(s=>s.a)),hi=Math.max(...spans.map(s=>s.b))
     if(!Number.isFinite(hi-lo))fail('tracks 数值范围过大')
     const left=Math.min(216,w*.29),width=w-left-28,rh=(h-44)/rows.length
     const at=(t:number)=>x+left+(t-lo)/(hi-lo)*width
     const ticks=[...new Set(spans.flatMap(s=>[s.a,s.b]))].sort((a,b)=>a-b)
     cell('轨道表头',head[0]+' / '+head[1],x,y,left-32,32,ink,true)
     ticks.forEach((v,j)=>{
      if(j&&at(v)-at(ticks[j-1])<54||String(v).length>6)fail('tracks 刻度过密，请换用相对时间或调整跨度')
      const X=at(v)
      panel('刻度线'+j,X,y+35,1,h-35,'BCD1DD')
      label('时间刻度'+j,String(v),X-String(v).length*4.4,y+6,51,14,slate,true)
     })
     spans.forEach(({name,a,b,stage},i)=>{
      const Y=y+42+i*rh,W=at(b)-at(a),H=Math.min(42,rh-8)
      cell('轨道任务'+i,name,x,Y,left-14,rh,ink,true)
      panel('时间条'+i,at(a),Y+(rh-H)/2,W,H,tones[i])
      cell('轨道阶段'+i,stage,at(a),Y+(rh-H)/2,W,H,'FFFFFF',true)
     })
     zone('多轨时间轴','|')
    }
    return
   }
   if(type==='plot'){
    const [head,...rows]=table
    if(w<320||h<155)fail('plot 至少需要 320 × 155 pt，请增加图区宽高')
    if(head.length<2||head.length>4||rows.length<2||rows.length>6||
      !/^.+[（(][^()（）]+[）)]$/.test(head[0])||head.some(t=>!t.trim())||
      rows.some(r=>r.length!==head.length||!r[0].trim()||r.slice(1).some(t=>!/^\d{1,6}(?:\.\d{1,5})?$/.test(t))))
     fail('plot 首格填量名（单位），其余为同单位系列名，2–6 行分类和 1–3 列非负数')
    const labels=rows.map(r=>r[0])
    if(new Set(labels).size!==rows.length||labels.some(t=>lines(t,(w-62)/rows.length,11).length>1)||
       head.slice(1).some(t=>lines(t,(w-40)/(head.length-1)-18,11).length>1))
     fail('plot 分类需唯一，请缩短分类或系列名')
    const values=rows.flatMap(r=>r.slice(1)),peak=Math.max(...values.map(Number))||1
    const base=10**Math.floor(Math.log10(peak/4))
    const step=Number((base*[1,2,2.5,5,10].find(v=>v*base>=peak/5)!).toPrecision(8))
    const ticks=Math.ceil(peak*1.18/step),digits=Math.max(...values.map(v=>v.split('.')[1]?.length||0))
    const series=head.slice(1).map((name,j)=>({name,labels,values:rows.map(r=>Number(r[j+1]))}))
    items.push({kind:'columns',id:'同源柱状图',x,y,w,h,axisX:'',axisY:head[0],color:ink,series,
     colors:['245A91',teal,'C77A21'],step,ticks,max:step*ticks,digits})
    zone('同源柱状图','|')
    return
   }
   if(type==='table'||type==='bars'){
    const [head,...rows]=table,k=head.length
    if(k<2||k>5||!rows.length||rows.length>6||table.some(r=>r.length!==k||r.includes('')))fail('表格需 2–5 列、1–6 行数据且字段齐全')
    if(type==='table'){
     const rh=Math.min(39,h/table.length)
     // Compute minimum unwrapped width per column. Equal widths waste space on short labels.
     const minima=head.map((_,j)=>Math.max(36,...table.map(r=>
      10+Math.ceil([...r[j]].reduce((sum,c)=>sum+13*(c.charCodeAt(0)>127?1:/[A-Z]/.test(c)?.81:.61),0))
     )))
     const extra=w-minima.reduce((a,b)=>a+b)
     if(rh<21||extra<0)fail('表格过挤，至少需 '+(w-extra)+' × '+(table.length*21)+' pt，当前 '+Math.floor(w)+' × '+Math.floor(h)+' pt，请缩短单元格或加大区域')
     const widths=minima.map(v=>v+extra/k)
     items.push({kind:'table',id:'对照表',x,y:y+(h-rh*table.length)/2,w,h:rh*table.length,rh,widths,cells:table,color:ink,neutral:true})
    }else{
     const values=rows.map(r=>Number(r[1])),max=Math.max(...values)
     if(k!==2||!max||rows.some(r=>!/^\d{1,9}(?:\.\d{1,6})?$/.test(r[1])))fail('bars 需要两列，第二列为非负数且至少一个正值')
     const rh=Math.min(66,(h-34)/rows.length),left=Math.min(154,w*.33),span=w-left-96
     if(rh<28||span<90)fail('条形图区域太小')
     const sy=y+(h-34-rh*rows.length)/2
     label('表题',head.join('  /  '),x,sy,w,17,ink,true)
     rows.forEach(([key,value],j)=>{
      const cy=sy+34+(j+.5)*rh,bar=span*(values[j]/max)
      label('类别'+j,key,x,cy-10.35,left-6,15,slate)
      if(bar>0)shape('条形'+j,x+left,cy-8,bar,16,'16698F')
      label('数值'+j,value,x+left+bar+8,cy-11.04,88,16,ink,true)
     })
    }
    zone(type==='bars'?'条形图':'对照表','|')
    return
   }
   const {s,pts,step,strip,card,pad,inset,bw,hw,size,hh,gap,need,header}=textMetrics(type,i,w,fail)
   const bx=x+inset
   const font=[18,17,16,15,14,13].find(f=>header+need(f)<=h-(card?20:8))
   if(!font){
    const rows=Math.max(0,Math.floor((h-header-(card?20:8)-gap*(pts.length-1))/(13*1.38)))
    return fail(s.heading+' 正文过长，请精简或增大该区域。当前最多约 '+rows+' 行，每行约 '+Math.floor(bw/14)+' 个汉字，每条要点另起一行')
   }
   const sy=y+(h-header-need(font))/2
   if(focus(i)&&w>=800&&!card){
    panels.push({kind:'rect',id:'结论强调'+i,x,y,w,h,color:'EAF5F3'})
    shape('结论竖线'+i,x,y,4,h,teal)
   }
   if(card)panels.push({kind:'rect',id:'组合卡'+i,x,y,w,h,color:'EDF4F9'})
   if(card||strip)shape('分区线'+i,x,y,card?4:w,card?h:1,card?teal:rule)
   label('小标题'+i,s.heading,x+pad,strip?y+(h-hh)/2:sy,hw,size,type==='metric'?teal:'13578B',true)
   let cy=sy+header
   pts.forEach((t,j)=>{
    if(step)label('步骤'+i+'_'+j,String(j+1).padStart(2,'0'),x+pad,cy,34,font,teal,true)
    label('正文'+i+(j?'分项'+j:''),t,bx,cy,bw,font,ink,false,22)
    cy+=items.at(-1)!.h+gap
   })
   zone(s.heading,'## '+s.heading)
  }
  // Snap near-coincident tracks in adjacent rows. Try a shared grid, then honour
  // the original widths if the common boundary cannot fit all content.
  function snap(node:any):boolean{
   if(typeof node==='string')return false
   let changed=false
   for(const c of node.children)if(snap(c))changed=true
   if(node.type!=='column'||node.align===false)return changed
   const rows=node.children.filter((c:any)=>c.type==='row'&&c.align!==false)
   if(rows.length<2||!rows.every((r:any)=>r.children.length===2))return changed
   const shares=rows.map((r:any)=>r.ratio?r.ratio[0]/(r.ratio[0]+r.ratio[1]):.5)
   const spread=Math.max(...shares)-Math.min(...shares)
   const textRows=rows.every((r:any)=>r.children.every((v:any)=>typeof v==='string'&&/^(text|metric|card|steps):/.test(v)))
   if(spread<.001||spread>(textRows?.105:.065))return changed
   const mean=shares.reduce((a:number,b:number)=>a+b,0)/shares.length
   for(const r of rows)r.ratio=[mean,1-mean]
   return true
  }
  const candidate=JSON.parse(treeMark[1]),base=items.length
  if(snap(candidate)){
   try{place(candidate,28,top,904,end-top,'tree')}
   catch{
    items.length=base;panels.length=0;treeBoxes.length=0
    visual.rows.length=0;visual.advice.length=0
    place(tree,28,top,904,end-top,'tree')
   }
  }else place(tree,28,top,904,end-top,'tree')
  if(tree.bands){
   // Use the final heading positions, after adjacent columns have aligned.
   for(const [i,s] of sections.entries()){
    if(!parts.some(k=>k==='text:'+(i+1)||k==='card:'+(i+1)))continue
    const heading=items.find(a=>a.id==='小标题'+i)!
    const box=treeBoxes.find(a=>a.target==='## '+s.heading&&heading.x>=a.x&&heading.x<a.x+a.w&&heading.y>=a.y&&heading.y<a.y+a.h)!
    const bandY=Math.max(box.y,heading.y-2)
    panels.push({kind:'rect',id:'证据栏'+i,x:box.x,y:bandY,w:box.w,h:heading.h+4,color:'193E59'})
    heading.color='FFFFFF'
   }
  }
  if(tree.callouts||tree.zoom){
   const pic=items.find(a=>a.id==='原图0')!
   const edge=treeBoxes[0].x+treeBoxes[0].w+48
   const marks=(tree.callouts||tree.zoom).map((point:number[]|null,i:number)=>{
    if(point===null)return null
    const [u,v,w,h]=point
    const index=Number(tree.children[1].children[i].split(':')[1])-1
    const title=items.find(a=>a.id==='小标题'+index)!
    if(tree.zoom){
     const box=treeBoxes[i+1],W=pic.w*w/100,H=pic.h*h/100
     const scale=Math.min((box.x-edge-12)/W,(box.h-8)/H)
     if(scale<1.1||Math.min(W,H)*scale<45)throw Error('zoom['+i+'] 局部图过小或未放大，请缩小选区或增大右栏')
     const cy=box.y+box.h/2
     items.push({kind:'detail',id:'局部图'+i,data:pic.data,color:ink,crop:[u,v,w,h],x:edge,y:cy-H*scale/2,w:W*scale,h:H*scale})
     return {x:pic.x+pic.w*u/100+W,y:pic.y+pic.h*v/100+H/2,to:cy,section:index+1,W,H,scale}
    }
    return {x:pic.x+pic.w*u/100,y:pic.y+pic.h*v/100,to:title.y+title.h/2,section:index+1}
   }).filter(Boolean)
   // Use the actual fitted bitmap, not its containing column. Upward
   // leaders turn in reading order; downward ones turn in reverse order.
   const colors=['076985','A44514','14765E','63479B']
   for(const [i,m] of marks.entries()){
    if(i&&m.y-marks[i-1].y<16)throw Error('callouts 定位点纵向间距不足 16 pt，请减少标注或放大原图')
    const c=colors[i],lane=edge-39+9*(m.to<=m.y?i:marks.length-i-1)
    const id='引线'+i+'-'
    if(tree.zoom)items.push({kind:'rect',id:id+'选区',x:m.x-m.W,y:m.y-m.H/2,w:m.W,h:m.H,outline:true,color:c})
    for(const pad of [1,0]){
     const color=pad?'FFFFFF':c,t=1.7+2*pad
     shape(id+'横'+pad,m.x,m.y-t/2,lane-m.x+t/2,t,color)
     shape(id+'纵'+pad,lane-t/2,Math.min(m.y,m.to)-t/2,t,Math.abs(m.to-m.y)+t,color)
     shape(id+'末'+pad,lane,m.to-t/2,edge-5-lane,t,color)
    }
    shape(id+'外圈',m.x-6,m.y-6,12,12,'FFFFFF')
    shape(id+'定位',m.x-4,m.y-4,8,8,c)
    shape(id+'端点',edge-9,m.to-3,6,6,c)
    items.find(a=>a.id==='小标题'+(m.section-1))!.color=c
   }
   Object.assign(visual,{callouts:marks,figureBox:[pic.x,pic.y,pic.w,pic.h]})
  }
  if(splitGrid&&tree.children.some((t:any)=>typeof t==='string'&&t.startsWith('strip:')))
   visual.advice.push('通栏侧标题与双栏分界不齐，优先将通栏拆为同宽双栏，或改为统一的上下标题')
  if(tree.type==='column'&&tree.children.some((v:any)=>typeof v==='string'&&v.startsWith('strip:'))&&
     tree.children.some((v:any)=>v.type==='row')&&tree.children.some((v:any)=>typeof v==='string'&&v.startsWith('text:')))
   visual.advice.push('上中下混用横条、并列区和散文，建议统一两端样式或将结论前置')
  for(const [i,s] of sections.entries()){
   const b=items.filter(a=>a.id==='正文'+i||a.id.startsWith('正文'+i+'分项'))
   if(b.length&&b.every(a=>a.w>760&&a.runs?.length===1&&plainText(a.text||'').length*(a.size||16)<a.w*.48))
    visual.advice.push(s.heading+' 的短句单独占满整行，考虑与同类证据并排')
   if(focus(i)&&parts.some(k=>k.startsWith('card:'))&&parts.includes('text:'+(i+1)))
    visual.advice.push('结论的层级应高于辅助卡片，建议把具体判断放进标题或摘要')
  }
 }else{
 if(design){
  const grid=design==='grid',axis=design==='timeline'
  const valid=grid?n===4:n>=3&&n<=5
  const gap=grid?14:10,h=(end-top-gap*(grid?1:n-1))/(grid?2:n)
  const shift=grid?0:Math.max(0,148-Math.max(...sections.map(s=>s.heading.length))*17)
  const w=grid?445:(axis?678:684)+shift
  const f=valid&&[17,16,15,14,13.5].find(f=>sections.every(s=>lines(s.heading,grid?393:164-shift,17).length===1&&measure(s.body,w-(grid?28:0),f)<=h-(grid?54:14)))
  if(!f){
   if(specified)throw Error(!valid?(grid?'四宫格需要 4 个小节':'分层架构与时间轴需要 3 至 5 个小节'):'当前版式放不下，请缩短小节标题、精简要点或拆页')
   design=''
  }else{
   const colors=['204664','225D77','1D707A','08796F','204664'],fills=['EAF1F8','E9F3F8','E7F4F5','E5F5EF','EAF1F8']
   const panel=(id:string,x:number,y:number,w:number,h:number,color:string)=>panels.push({kind:'rect',id,x,y,w,h,color})
   const twin=!grid&&h>=f*2.76+14&&sections.every(s=>split(s.body).length===2&&split(s.body).every(t=>lines(t,(w-28)/2-14,f).length===2))
   if(axis)panel('时间线',219-shift,top+h/2,3,end-top-h,rule)
   sections.forEach((s,i)=>{
    const x=28+(grid?i%2*459:0),y=top+(grid?Math.floor(i/2):i)*(h+gap),c=colors[i]
    const bx=grid?x+14:(axis?242:232)-shift,by=grid?y+41:y,bw=grid?w-28:w,bh=grid?h-41:h
    if(grid){
     panel('底板'+i,x,y,w,h,fills[i])
     panel('栏目'+i,x,y,w,36,c)
     label('小标题'+i,s.heading,x+14,y+6,393,17,'FFFFFF',true)
    }else if(axis){
     panel('节点'+i,213-shift,y+h/2-7,15,14,c)
     panel('阶段'+i,231-shift,y,701+shift,h,fills[i])
     label('小标题'+i,s.heading,33,y+h/2-12,164-shift,17,c,true)
    }else{
     panel('层级'+i,x,y,185-shift,h,c)
     panel('职责'+i,213-shift,y,719+shift,h,fills[i])
     label('小标题'+i,s.heading,40,y+h/2-12,164-shift,17,'FFFFFF',true)
    }
    const extra=bh-measure(s.body,bw,f),k=split(s.body).length,g=Math.min(9,extra/(k+1))
    const pair=partsOf(s.body),half=(bw-28)/2
    if(twin){
     panel('分界'+i,bx+half+13,by+12,1,bh-24,rule)
     pair.forEach((t,j)=>bullets('正文'+i+(j?'分项1':''),'- '+t,bx+j*(half+28),by+(bh-f*2.76)/2,half,f))
    }else bullets('正文'+i,s.body,bx,by+(extra-g*(k-1))/2,bw,f,4+g)
    cells.push({x:bx,y:by,w:bw,h:bh})
   })
  }
 }

 const illustratedFlow=!paired&&!chart&&figures.length>0
 // Try the original figure beside its explanations before committing to a card strip.
 // Measure the same strings at the same widths that label() will actually render.
 const canRead=illustratedFlow&&figures.length===1&&!requested&&mode==='parallel'&&n>=1&&n<=4&&
  !legend&&!topic&&!analysis.length&&!note&&!inset&&!isColumn&&!/^<!-- (cards|rows) -->/m.test(md)&&
  !sections.some(s=>s.detail||s.formula||partsOf(s.body).some(t=>/^[•◆▪■□✓➢·] /.test(t)))

 function readingLayout(){
  if(!canRead)return
  const {caption,data}=figures[0],ratio=pictureRatio(data)
  const subLines=lines(summary,892,16).length
  if(subLines>2||lines(title,892,27).length!==1)return
  const y0=106+(subLines-1)*23,limit=493
  const groups=sections.map(s=>split(s.body))
  // Reserve space for bold runs and PowerPoint's mixed-script font metrics.
  const bodyWidth=(w:number)=>w*.955
  const widths=[275,295,315,335,355,375,395,415,435,455,475,495,515,535,555,575,595]
  function trySize(width:number,size:number,below:boolean){
   const rx=34+width+29,rw=926-rx,side=n-Number(below)
   const captionRows=lines(caption,rw,15).length
   if(captionRows>2)return
   const hs=sections.map((s,i)=>{
    const w=i<side?width:rw
    if(lines(s.heading,w,18).length>1)return Infinity
    return 18*1.38+5+groups[i].reduce((h,t)=>h+lines(t,bodyWidth(w),size).length*size*1.38+3,-3)
   })
   const spare=limit-y0-hs.slice(0,side).reduce((a,b)=>a+b,0)
   if(spare<11*(side-1))return
   const gap=side>1?Math.min(44,spare/(side-1)):0
   const avail=limit-y0-captionRows*15*1.38-10-(below?hs[side]+24:0)
   const iw=Math.min(rw,avail*ratio),ih=iw/ratio
   if(iw<145||ih<115)return
   return {width,size,rx,rw,side,hs,gap,captionRows,y:y0+(spare-gap*(side-1))/2,
    cy:y0+(avail-ih)/2,iw,ih,score:iw*ih*size**2.4}
  }
  let best:ReturnType<typeof trySize>
  for(const below of n>=3?[true,false]:[false]){
   for(const w of widths)for(const size of [16.5,16,15.5,15,14.5,14]){
    const trial=trySize(w,size,below)
    if(!trial)continue
    if(!best||trial.score>best.score)best=trial
    break
   }
  }
  if(!best)return
  const {width,size,rx,rw,side,hs,gap,cy,iw,ih}=best
  // A full-width panorama may already have a better home below short cards.
  const cardW=(904-10*(n-1))/n
  if(sections.every(s=>lines(s.heading,cardW-54,13).length===1)&&lines(caption,904,15.5).length===1){
   for(const f of [17,16,15.5,15,14.5,14,13.5,13,12.5]){
    const h=Math.max(...sections.map(s=>measure(s.body,cardW-18,f)))+58
    if(h>end-top-212)continue
    const imageH=end-top-Math.max(Math.min(137,end-top-212),h)-37
    if(iw*ih<1.2*Math.min(904,imageH*ratio)**2/ratio)return
    break
   }
  }
  top=y0
  items.length=0
  label('标题',title,34,12,892,27,'102B49',true)
  label('摘要',summary,34,59,892,16,slate,false,2)
  shape('rule',34,top-14,892,.9,'CCDCE6')
  let y=best.y
  for(const [i,s] of sections.entries()){
   const x=i<side?34:rx,w=i<side?width:rw
   if(i===side)y=limit-hs[i]
   figureZones.push({x,y,w,h:hs[i]})
   label('小标题'+i,s.heading,x,y,w,18,['165ABD','AF4817','007C79','385785'][i],true)
   y+=18*1.38+5
   for(const [j,t] of groups[i].entries()){
    label('正文'+i+(j?'分项'+j:''),t,x,y,bodyWidth(w),size,'233B54',false,22)
    items.at(-1)!.w=w
    y+=items.at(-1)!.h+3
   }
   y+=gap-3
  }
  label('图题0',caption,rx,cy,rw,15,ink,true,2)
  items.push({id:'原图0',kind:'image',data,color:ink,x:rx+(rw-iw)/2,y:cy+best.captionRows*15*1.38+10,w:iw,h:ih})
  return {rx}
 }
 reading=readingLayout()
 if(paired){
  if(n!==2||note||legend||analysis.length||sections.some(s=>s.detail||s.formula)||!(figures.length===2&&pictureSlots.join()==='1,2'&&!halves.some(a=>a.length)||!figures.length&&halves.every(t=>t.length>=2)))throw Error('双栏证据页需要两个小节，每节一幅图或每节一张表')
  shape('栏间线',479.5,top,1,end-top,rule)
  // Grow both plots together only when the larger captions still fit at 17 pt.
  const textH=Math.max(...sections.map(s=>measure(s.body,444,17)))
  const mediaH=figures.length?Math.max(207,Math.min(249,Math.floor(end-top-55-textH-6))):Math.max(...halves.map(t=>t.length))*19.5
  sections.forEach((s,i)=>{
   const x=28+460*i,w=444,c=i?'00726D':'204965',y=top+42
   panels.push({kind:'rect',id:'栏题底'+i,x,y:top,w,h:33,color:c})
   label('小标题'+i,s.heading,x+12,top+4,w-24,17,'FFFFFF',true)
   if(figures.length){
    const data=figures[i].data
    const ratio=pictureRatio(data)
    const iw=Math.min(w,mediaH*ratio),ih=iw/ratio
    items.push({id:'原图'+i,kind:'image',data,color:ink,x:x+(w-iw)/2,y:y+(mediaH-ih)/2,w:iw,h:ih})
   }else{
    const cells=halves[i],k=cells[0].length
    if(k<2||k>6||cells.length>8||cells.some(r=>r.length!==k))throw Error('双栏表支持 2 至 6 列，最多 7 行数据')
    const widths=[115,...Array(k-1).fill((w-115)/(k-1))]
    if(cells.some(r=>r.some((v,j)=>!v||lines(v,widths[j]-5,13).length>1)))throw Error('双栏表存在空值或字段过长')
    items.push({id:'对照表'+i,kind:'table',x,y,w,h:19.5*cells.length,rh:19.5,color:ink,cells,widths,neutral:true})
   }
   const by=y+mediaH+(figures.length?13:22)
   shape('图文分隔'+i,x,by-7,w,1,rule)
   const f=[17,16.5,16,15.5,15,14.5,14,13].find(v=>measure(s.body,w,v)<=end-by)
   if(!f)throw Error('请精简双栏说明文字')
   bullets('正文'+i,s.body,x,by,w,f,4+Math.min(9,(end-by-measure(s.body,w,f))/Math.max(1,split(s.body).length-1)))
  })
 }
 if(!reading&&!design&&!paired&&!chart&&n<=4&&(illustratedFlow||(concepts||mode==='process'||md.includes('<!-- cards -->'))&&!md.includes('<!-- rows -->')&&n>=2)){
  const directed=mode!=='parallel',gap=directed?36:10,w=(904-gap*(n-1))/n
  const dark=['204664','225D77','1D707A','08796F'],light=['EAF1F8','E9F3F8','E7F4F5','E5F5EF']
  const box=(id:string,x:number,y:number,w:number,h:number,color:string)=>panels.push({kind:'rect',id,x,y,w,h,color})
  const formulaSize=!illustratedFlow&&sections.every(s=>s.formula)?[16,15.5,15,14.5,14,13.5,13].find(f=>sections.every(s=>lines(s.formula!,w-20,f).length===1)):undefined
  const strip=!!formulaSize
  const body=sections.map(s=>[s.detail,s.body,strip?'':s.formula].filter(Boolean).join('\n'))
  const head=[17,16,15,14,13].find(v=>sections.every(s=>lines(s.heading,w-54,v).length===1))
  const cap=illustratedFlow?end-top-(figures.length===2?196:212):end-top
  for(const f of [strip&&!directed?17.5:strip?18:17,17,16,15.5,15,14.5,14,13.5,13,12.5]){
   const heights=body.map(b=>measure(b,strip?w-10:w-18,f))
   if(concepts&&!md.includes('<!-- cards -->')&&(f<14||sections.some(s=>s.formula)&&!strip))break
   const rows=body.map(split)
   const same=!directed&&!illustratedFlow&&rows[0].length>=2&&rows.every(r=>r.length===rows[0].length)
   const rowH=same?rows[0].map((_,j)=>Math.max(...rows.map(r=>lines(r[j],w-(strip?24:32),f).length))*f*1.38):[]
   const need=rowH.reduce((a,b)=>a+b,0)
   const h=same?need+8*(rowH.length-1)+(strip?100:62):Math.max(...heights)+(strip?106:58)
   if(!head||h>cap)continue
   const cardH=strip?Math.min(cap,h+38):illustratedFlow?Math.max(h,Math.min(137,cap)):Math.min(cap,h+28)
   const start=illustratedFlow?top:top+(end-top-cardH)/2
   const tops:number[]=[]
   if(same){
    const free=cardH-(strip?74:37)-need
    const spacing=Math.min(30,(free-20)/(rowH.length-1))
    let y=start+37+(free-spacing*(rowH.length-1))/2
    for(const hh of rowH){tops.push(y);y+=hh+spacing}
    alignedRows=tops.length
   }
   const bodyStart=start+37+((strip?cardH-78:cardH-37)-Math.max(...heights))/2
   sections.forEach((s,i)=>{
    const x=28+i*(w+gap),c=dark[i]
    box('步骤卡'+i,x,start,w,cardH,light[i])
    box('卡片标题栏'+i,x,start,w,37,c)
    label('编号'+i,String(i+1).padStart(2,'0'),x+10,start+7,28,16,'FFFFFF',true)
    label('小标题'+i,s.heading,x+43,start+7,w-54,head,'FFFFFF',true)
    if(i&&directed)shape('arrow'+i,x-32,start+cardH/2-12,28,24,c,'rightArrow')
    if(strip){
     const available=cardH-78
     const gap=Math.max(4,Math.min(35,4+(available-heights[i]-18)/Math.max(1,split(body[i]).length-1)))
     bullets('正文'+i,body[i],x+4,bodyStart,w-10,f,same?gap:4,tops)
     shape('指标分隔'+i,x+10,start+cardH-37,w-20,1,c)
     label('关系式'+i,s.formula!,x+10,start+cardH-30,w-20,formulaSize!,c,true)
    }else if(split(body[i]).length===1&&!/^[•◆▪■□✓➢·] /.test(partsOf(body[i])[0]))label('正文'+i,split(body[i])[0],x+11,bodyStart,w-22,f,ink,false,20)
    else bullets('正文'+i,body[i],x+8,bodyStart,w-18,f,4,tops)
   })
   cards=true
   if(illustratedFlow){
    const base=start+cardH+12,one=figures.length===1
    const side=one&&(inset||analysis.length>0)
    const span=side?545:one?904:444
    const bottom=end-(legend?21:0)
    const extra=side?0:analysis.reduce((a,t)=>a+lines(t,904,14).length*19.32+4,0)
    const imageH=bottom-base-25-extra
    if(imageH<115)throw Error('请精简图注或减少小节')
    figures.forEach(({caption,data},i)=>{
     const x=28+i*(span+16)
     label('图题'+i,caption,x,base,span,15.5,ink,true)
     const ratio=pictureRatio(data)
     const iw=Math.min(span,imageH*ratio),ih=iw/ratio
     items.push({id:'原图'+i,kind:'image',data,color:ink,x:x+(span-iw)/2,y:base+25+(imageH-ih)/2,w:iw,h:ih})
    })
    if(side){
     label('图读标题',topic||'结果分析',594,base,338,15.5,ink,true)
     let y=base+28
     if(inset){
      const rh=19.5,widths=[128,...Array(table[0].length-1).fill(210/(table[0].length-1))]
      table.forEach(r=>r.forEach((v,j)=>{if(lines(v,widths[j]-7,13).length>1)throw Error('请精简图旁表字段 '+v)}))
      items.push({kind:'table',id:'图旁表',x:594,y,w:338,h:table.length*rh,color:ink,cells:table,widths,rh})
      y+=table.length*rh+11
     }
     if(analysis.length){
      const txt=analysis.join('\n')
      const font=[17,16,15.5,15,14.5,14,13.5,13].find(f=>measure(txt,338,f)+6*(split(txt).length-1)<=bottom-y)
      if(!font)throw Error('请缩短图旁说明')
      bullets('分析',txt,594,y,338,font,10)
     }
    }else{
     let y=bottom-extra
     analysis.forEach((t,i)=>{label('分析'+i,t,28,y,904,14,ink,false,4);y+=items.at(-1)!.h+4})
    }
    if(legend)label('图例',legend,28,end-19,904,12,slate)
   }
   break
  }
 }
 if(illustratedFlow&&!cards&&!reading){
  if(n>4)throw Error('配图页有 '+n+' 个小节，最多四个。请合并同类项或拆页')
  const w=(904-(mode==='parallel'?10:36)*(n-1))/n
  const titleOverflow=sections.find(s=>lines(s.heading,w-54,13).length>1)
  if(titleOverflow)throw Error('配图页小标题「'+titleOverflow.heading+'」无法放入一行，请缩短标题')
  const cap=end-top-(figures.length===2?196:212)-58
  const parts=sections.map(s=>({name:s.heading,h:measure([s.detail,s.body,s.formula].filter(Boolean).join('\n'),w-18,12.5)}))
  const largest=parts.sort((a,b)=>b.h-a.h)[0]
  throw Error('配图页「'+largest.name+'」内容过长，卡片区还需精简约 '+Math.max(1,Math.ceil((largest.h-cap)/(12.5*1.38)))+' 行。请合并重复分点或拆分为多页，保留图号和必要条件')
 }

 if(!reading&&!design&&!paired&&!cards&&!chart&&!sections.some(s=>s.detail)&&mode!=='process'&&n>=2&&n<=4){
  const gap=mode==='cause'?30:15,w=(904-gap*(n-1))/n
  for(const f of [17,16.5,16,15.5,15,14.5,14,13.5,13,12.5]){
   if(sections.some(s=>s.formula&&lines(s.formula,w,13.5).length>1))break
   const heights=sections.map(s=>measure(s.body,w,f)+(s.formula?46:0))
   if(Math.max(...heights)>end-top-38||Math.max(...heights)>Math.min(...heights)*2+30||sections.some(s=>lines(s.heading,w,17).length>1))continue
   sections.forEach(({heading,body},i)=>{
    const x=28+i*(w+gap)
    if(i&&mode==='cause')shape('arrow'+i,x-27,(top+end)/2-10,24,20,teal,'rightArrow')
    if(i&&mode!=='cause')shape('sep'+i,x-7.5,top+31,0.7,end-top-31,rule)
    label('小标题'+i,heading,x,top,w,17,ink,true)
    shape('headLine'+i,x,top+28,w,1.5,teal)
    const formula=sections[i].formula
    if(formula){
     shape('formulaRule'+i,x,end-40,w,1,rule)
     label('关系式'+i,formula,x,end-32,w,13.5,teal,true)
    }
    const count=split(body).length
    const padding=Math.min(24,(end-top-37-heights[i])/(count+1))
    bullets('正文'+i,body,x,top+37+padding,w,f,4+Math.min(35.9,(end-top-37-heights[i]-padding+10)/Math.max(1,count)))
   })
   columns=true
   break
  }
 }
 if(!reading&&!design&&!paired&&!columns&&!cards){
  for(const s of sections)if(s.formula)s.body+='\n'+s.formula
  const w=illustrated?288:chart?351:681
  let y=top
  const sizes=illustrated?[16,15.5,15,14.5,14,13.5,13,12]:[17,16.5,16,15.5,15,14.5,14,13.5,13,12.5,12]
  const calc=(f:number)=>sections.map(s=>Math.max(measure(s.body,w,f)+(chart?26:0),!chart&&s.detail?26+lines(s.detail,198,14).length*19.32:0))
  const f=sizes.find(v=>calc(v).reduce((a,b)=>a+b,0)+12*(n-1)<=end-top)
  if(!f)throw Error('正文过长，请拆分小节「'+sections.slice().sort((a,b)=>b.body.length-a.body.length)[0].heading+'」')
  const hs=calc(f),spare=end-top-hs.reduce((a,b)=>a+b,0)
  const inside=n>1?Math.min(19,Math.max(0,(spare-20*(n-1))/Math.max(1,sections.reduce((c,s)=>c+split(s.body).length-1,0)))):5
  const gap=Math.min(32,(spare-inside*sections.reduce((c,s)=>c+split(s.body).length-1,0))/Math.max(1,n-1))
  sections.forEach(({heading,body},i)=>{
   if(i)shape('sep'+i,28,y-gap/2,chart?w:904,.7,rule)
   if(chart){
    label('小标题'+i,heading,28,y,w,16,teal,true)
    bullets('正文'+i,body,illustrated?31:28,y+26,w,f,4+inside)
   }else{
    if(mode!=='parallel'){
     label('编号'+i,String(i+1).padStart(2,'0'),28,y,32,16,teal,true)
     shape('arrow'+i,215,y+(hs[i]+Math.min(4,inside)*(split(body).length-1)-21)/2,27,21,teal,'rightArrow')
    }
    label('小标题'+i,heading,mode==='parallel'?28:62,y,mode==='parallel'?190:138,16,ink,true,2)
    if(sections[i].detail)label('步骤说明'+i,sections[i].detail!,28,y+26,198,14,slate,false,4)
    bullets('正文'+i,body,251,y,w,f,4+Math.min(4,inside))
   }
   y+=hs[i]+gap+inside*(split(body).length-1)
  })
 }
 if(chart){
  const [header,...rows]=table,k=header.length-1
  if(k<1||k>3||!rows.length||rows.length>4||table.some(r=>r.length!==k+1||r.includes('')))throw Error('表格需 1–3 个系列，1–4 行，字段齐全')
  const values=rows.flatMap(r=>r.slice(1))
  const vertical=md.split(/\r?\n/).some(t=>t.trim()==='<!-- columns -->')
  const unit=header[0].match(/[（(]([^()（）]+)[）)]$/)?.[1]?.trim()
  const metric=header[0].replace(/[（(][^()（）]+[）)]$/,'').trim()
  const colors=['52718D','96AFC2',teal].slice(-k)
  const right=illustrated?342:405,span=932-right
  shape('divider',illustrated?329:391,top,1,end-top,rule)
  label('表题',header[0],right,top,span,16,ink,true)
  if(!vertical){
   const cells=[['指标',...header.slice(1)],...rows],widths=[143,...Array(k).fill((span-143)/k)]
   cells.forEach(row=>row.forEach((v,j)=>{if(lines(v,widths[j]-10,13).length>1)throw Error('表格内容过长 '+v)}))
   const rh=19.5
   items.push({kind:'table',id:'对比表',x:right,y:top+28,w:span,h:rh*cells.length,color:ink,cells,widths,rh})
  }else{
   if(!unit||!metric)throw Error('柱状图需要在表格左上角填写量名及单位，例如 预测误差（%）')
   if(values.some(v=>!/^\d{1,6}(\.\d{1,5})?$/.test(v)))throw Error('竖向柱状图需非负数值，单位统一写在表头')
   if(rows.some(r=>lines(r[0],434/rows.length,11).length>1)||header.slice(1).some(t=>lines(t,140,11).length>1))throw Error('请缩短分类或系列名称')
   const peak=Math.max(...values.map(Number))||1,base=10**Math.floor(Math.log10(peak/4))
   const step=Number((base*[1,2,2.5,5,10].find(v=>v*base>=peak/5)).toPrecision(8))
   const ticks=Math.ceil(peak*1.08/step),max=Number((step*ticks).toPrecision(8))
   const digits=Math.max(...values.map(v=>v.split('.')[1]?.length||0))
   const axisX=metric.includes('误差')?'误差指标':'指标类别',axisY=metric+'（'+unit+'）'
   const series=header.slice(1).map((name,j)=>({name,labels:rows.map(r=>r[0]),values:rows.map(r=>Number(r[j+1]))}))
   items.push({kind:'columns',id:'分组柱状图',x:right,y:top+26,w:span,h:illustrated?134:analysis.length?182:292,color:ink,colors,axisX,axisY,series,step,ticks,max,digits})
  }
  if(illustrated){
   const last=items.at(-1)!
   const base=last.y+last.h+10
   const w=figures.length===2?(span-14)/2:span
   const conclusion=analysis.join(' ')
   const font=15
   const linesUsed=conclusion?lines(conclusion,span,font).length:0
   if(linesUsed>3)throw Error('请将两图的共同结论精简至三行以内')
   const cy=end-linesUsed*font*1.38
   const legendY=cy-(conclusion?12:0)-(legend?19:0)
   const imageH=legendY-5-base-24
   if(imageH<112)throw Error('配图空间不足，请精简摘要或图下结论')
   if(legend)label('图例',legend,right,legendY,span,12,slate,false)
   if(conclusion){
    shape('figureRule',right,cy-7,span,1,rule)
    label('图下结论',conclusion,right,cy,span,font,ink,false,3)
   }
   figures.forEach(({caption,data},i)=>{
    const x=right+i*(w+14)
    label('图题'+i,caption,x,base,w,15,ink,true)
    const ratio=pictureRatio(data)
    const iw=Math.min(w,imageH*ratio),ih=iw/ratio
    items.push({id:'原图'+i,kind:'image',data,color:ink,x:x+(w-iw)/2,y:base+24+(imageH-ih)/2,w:iw,h:ih})

   })
  }else if(analysis.length){
   const v=items.at(-1)!,start=v.y+v.h+10,txt=analysis.join('\n')
   const f=[16,15.5,15,14.5,14,13.5,13,12.5,12,11.5].find(sz=>measure(txt,526,sz)<=end-start-26)
   if(!f)throw Error('分析文字过长，请拆分说明或切回表格')
   label('分析题','结果分析',405,start,526,16,teal,true)
   bullets('分析',txt,405,start+26,526,f,4+Math.min(7,(end-start-26-measure(txt,526,f))/Math.max(1,split(txt).length-1)))
  }
 }
 }
 shape('bottom',28,507,904,1,rule)

 label('页码',String(index+1).padStart(2,'0'),898,511,32,12,teal,true)
 for(const [i,a] of items.entries()){
  if(a.x<0||a.y<0||a.x+a.w>960||a.y+a.h>540)throw Error(a.id+' 越界')
  for(const b of items.slice(0,i)){
   if(a.id.startsWith('取景框')&&b.id==='原图0')continue
   const leader=a.id.match(/^引线\d+-/)?.[0]
   if(leader&&(b.id==='原图0'||b.id.startsWith(leader)))continue
   if(a.x<b.x+b.w-.01&&b.x<a.x+a.w-.01&&a.y<b.y+b.h-.01&&b.y<a.y+a.h-.01)throw Error(a.id+' 与 '+b.id+' 重叠')
  }
 }
 // Report empty bands within the content frame; ignore lines and decorative shapes.
 const visible=items.filter(i=>['drawing','table','text','columns','image','detail','rightArrow'].includes(i.kind)&&i.id!=='页码'&&i.id!=='来源')
 function emptyBand(horizontal:boolean,subset:Item[],lo:number,hi:number){
  let cursor=lo,biggest=0
  const spans=subset.map(a=>{
   const start=horizontal?a.x:a.y
   const used=horizontal&&a.text?Math.max(...a.text.split('\n').map(t=>[...t].reduce((n,c)=>n+(c.charCodeAt(0)>127?1:.57)*a.size!,0))):horizontal?a.w:a.h
   return [start,start+used]
  }).sort((a,b)=>a[0]-b[0])
  for(const [a,b] of spans){biggest=Math.max(biggest,a-cursor);cursor=Math.max(cursor,b)}
  return Math.max(biggest,hi-cursor)
 }
 const bodyBoxes=visible.filter(a=>a.y>=top&&a.y<end)
 const zones=treeMark?[[28,932]]:reading?[[28,reading.rx],[reading.rx,932]]:design==='grid'?[[28,473],[487,932]]:paired?[[28,472],[488,932]]:cards?[[28,932]]:illustrated?[[28,316],[342,932]]:chart?[[28,380],[405,932]]:columns?sections.map((_,i)=>[28+i*919/n,28+(i+1)*919/n-15]):[[28,932]]
 if(illustrated)for(const a of visible)if(a.y>=end)bodyBoxes.push(a)
 const gaps=zones.map(([l,r])=>emptyBand(false,bodyBoxes.filter(a=>a.x>=l-1&&a.x<r&&a.y<end),top,end))
 const grid={rowPt:20,colPt:15,maxRows:+(Math.max(...gaps,emptyBand(false,visible,9,500))/20).toFixed(2),maxCols:+(emptyBand(true,bodyBoxes,28,932)/15).toFixed(2)}
 const regions:any[]=[],seenClaims:{name:string,text:string}[]=[]
 function region(name:string,x:number,y:number,w:number,h:number,target:string){
  if(h<1||w<1)return
  const subset=items.filter(a=>['drawing','text','image','detail','table','columns'].includes(a.kind)&&a.x>=x-.5&&a.x<x+w-.5&&a.y>=y-.5&&a.y<y+h-.5&&!/点\d+$/.test(a.id))
  let used=0,values=0,plots=0
  const claims=new Set<string>(),repeats:any[]=[]
  let repeatedArea=0
  for(const a of subset){
   if(a.kind==='text'){
    const before=used,f=a.size!
    for(const line of a.text!.split('\n')){
     const width=[...line].reduce((sum,c)=>sum+f*(c.charCodeAt(0)>127?1:/[A-Z]/.test(c)?.76:.55),0)
     used+=Math.min(a.w,width)*f*1.38
    }
    if(!/标题|图题|编号|表题|标签/.test(a.id)){
     const sentences=split(a.text!.replaceAll('\n',''))
     let duplicateLength=0
     for(const t of sentences){
      const prev=seenClaims.find(v=>compareClaims(v.text,t))
      if(prev){repeats.push({first:prev.text,from:prev.name,again:t});duplicateLength+=t.length}
      else {claims.add(t);seenClaims.push({text:t,name})}
     }
     repeatedArea+=(used-before)*duplicateLength/Math.max(1,sentences.join('').length)
    }
   }else{
    used+=a.w*a.h
    if(a.kind==='table')values+=(a.cells.length-1)*(a.cells[0].length-1)
    else plots++
   }
  }
  const fill=Math.min(100,Math.round(100*used/(w*h)))
  const blank=+(emptyBand(false,subset,y,y+h)/20).toFixed(1)
  const distinct=Math.round((used-repeatedArea)*100/(w*h))
  const short=fill<35||blank>2
  const advice=repeats.length?'疑似重复，先核对条件和数值，再决定是否合并':short?(target==='+'?'合并重复结论，补充原图指标或缩小解读区':plots?'核对图片留白或调整图幅':'补充条件、数据或原图，材料不足时合并小节'):''
  regions.push({name,x,y,w,h,fill,distinct,repeats,blank,points:claims.size,values,plots,advice,target})
 }
 if(treeMark){
  for(const b of treeBoxes)region(b.name,b.x,b.y,b.w,b.h,b.target)
 }else if(reading){
  figureZones.forEach(({x,y,w,h},i)=>region(sections[i].heading,x,y,w,h,'## '+sections[i].heading))
  const cap=items.find(a=>a.id==='图题0')!,pic=items.find(a=>a.id==='原图0')!
  region('原图',cap.x,cap.y,cap.w,pic.y+pic.h-cap.y,'![')
 }else if(design){
  cells.forEach(({x,y,w,h},i)=>region(sections[i].heading,x,y,w,h,'## '+sections[i].heading))
 }else if(paired){
  sections.forEach((s,i)=>region(s.heading,28+i*460,top+36,444,end-top-36,'## '+s.heading))
 }else if(cards){
  const blocks=panels.filter(a=>a.id.startsWith('步骤卡'))
  blocks.forEach((a,i)=>region(sections[i].heading,a.x,a.y+37,a.w,a.h-37,'## '+sections[i].heading))
  const pic=items.find(a=>a.id==='图题0')
  if(pic){
   const right=items.find(a=>a.id==='图读标题')
   const bottom=end-(legend?21:0)
   if(right){
    region('原图',28,pic.y,545,bottom-pic.y,'![')
    region('图旁解读',594,pic.y+28,338,bottom-pic.y-28,'+')
   }else{
    const pics=items.filter(a=>a.kind==='image')
    pics.forEach((a,i)=>region('配图 '+(i+1),28+i*460,pic.y,pics.length===1?904:444,bottom-pic.y,'!['))
   }
  }
 }else if(columns){
  const gap=mode==='cause'?30:15,w=(904-gap*(n-1))/n
  sections.forEach((s,i)=>region(s.heading,28+i*(w+gap),top+30,w,end-top-30,'## '+s.heading))
 }else{
  sections.forEach((s,i)=>{
   const a=items.find(v=>v.id==='小标题'+i)!
   const b=items.find(v=>v.id==='sep'+(i+1))
   region(s.heading,28,a.y,chart?illustrated?291:351:904,(b?.y??end)-a.y,'## '+s.heading)
  })
  if(chart){
   const a=items.find(v=>['columns','table'].includes(v.kind))!
   region('数据对比',a.x,top,a.w,a.y+a.h-top,'|')
   const pics=items.filter(v=>v.kind==='image')
   const c=items.find(v=>v.id==='图下结论'||v.id==='分析题')
   pics.forEach((v,i)=>{
    const t=items.find(t=>t.id==='图题'+i)!
    region('原图 '+(i+1),t.x,t.y,t.w,(items.find(v=>v.id==='图例')?.y??c?.y??end)-t.y,'![')
   })
   if(c)region('结果分析',c.x,c.y,c.w,end-c.y,'+')
  }
 }
 if(note)region('正文案例',28,450,904,54,'! ')
 // Detect near-verbatim repetition using character bigrams. Keep short
 // technical terms and repeated measurements out of the blocking rule.
 const compact=(t:string)=>plainText(t).toLowerCase().replace(/[^\p{L}\p{N}]/gu,'')
 const leadText=compact(summary)
 if(leadText.length>=18)for(const s of sections){
  for(const point of split(s.body)){
   const t=compact(point)
   if(t.length<18||!/[一-鿿]{4}/.test(t))continue
   const pairs=new Set(Array.from({length:t.length-1},(_,j)=>t.slice(j,j+2)))
   if(pairs.size>=14&&[...pairs].filter(k=>leadText.includes(k)).length>=pairs.size*.88){
    visual.issues.push('“'+s.heading+'”正文与摘要近乎重复，请保留一处，另一处补充来源中的条件或证据')
    break
   }
  }
 }
 if(framing>=2&&framing*2>=sections.length)
  visual.issues.push('总览页过多篇幅用于介绍报告本身。请把核心发现前置，用实测证据替换报告范围、对照口径等说明')
 if(cards){
  compareRow(sections.map((_,i)=>i),'cards')
  const block=panels.find(a=>a.id==='步骤卡0')
  if(block&&!figures.length&&!table.length&&block.h<(end-top)*.65)
   visual.advice.push('卡片高度仅占正文区 '+Math.round(100*block.h/(end-top))+'%，上下空白较大。可把关键指标移到独立一排，配合下方证据与限制，避免重复摘要')
 }
 for(const card of panels.filter(a=>/^组合卡\d+$/.test(a.id))){
  const index=card.id.slice(3)
  const content=items.filter(a=>a.id==='小标题'+index||a.id==='正文'+index||a.id.startsWith('正文'+index+'分项'))
  if(!content.length)continue
  const used=Math.max(...content.map(a=>a.y+a.h))-Math.min(...content.map(a=>a.y))
  if(used<card.h*.5)visual.advice.push('第 '+(+index+1)+' 节卡片文字仅占卡高 '+Math.round(100*used/card.h)+'%，缩减卡高或与相关证据合并')
 }
 for(const pic of items.filter(a=>a.kind==='image'||a.kind==='detail'&&a.id.startsWith('原图'))){
  const widthPct=Math.round(pic.w/904*100),areaPct=Math.round(pic.w*pic.h/5184)
  const alone=!items.some(a=>a!==pic&&['drawing','text','image','detail','table','columns'].includes(a.kind)&&
   Math.min(a.y+a.h,pic.y+pic.h)-Math.max(a.y,pic.y)>2)
  const leftPct=Math.round((pic.x-28)/9.04),rightPct=Math.round((932-pic.x-pic.w)/9.04)
  visual.images.push({id:pic.id,widthPct,areaPct,alone,leftPct,rightPct})
  if(alone&&pic.w<904*.68&&Math.min(leftPct,rightPct)>=10)
   visual.issues.push(pic.id+' 单图独占整行却仅占正文宽度 '+widthPct+'%，左右留白 '+leftPct+'% / '+rightPct+'%。请让图与表或解读并排，或增高图区使实际图宽达到 68%。保留原图，不拉伸')
  else if(areaPct<10)visual.advice.push(pic.id+' 仅占全页 '+areaPct+'%，优先放大证据图或减少并列分区')
 }
 // Keep optional image and balance suggestions in visual.advice. A small
 // paired illustration alone does not constitute a page-level warning.
 const warnings=[...visual.issues]
 // Measure whitespace across the body, excluding title, captions above it
 // and decorative panels. Keep the old per-zone grid for diagnostics.
 const body=visible.filter(a=>a.y+a.h>top+1&&a.y<end&&!['标题','摘要'].includes(a.id))
 // A chart's category spacing is meaningful, just like a table's row spacing.
 const chartLabels=body.filter(a=>/^(表题|类别\d+|数值\d+)$/.test(a.id))
 if(chartLabels.length&&treeBoxes.some(b=>b.name==='条形图')){
  const x=Math.min(...chartLabels.map(a=>a.x)),y=Math.min(...chartLabels.map(a=>a.y))
  body.push({kind:'rect',id:'chart-area',x,y,w:Math.min(932,Math.max(...chartLabels.map(a=>a.x+a.w)))-x,
   h:Math.max(...chartLabels.map(a=>a.y+a.h))-y,color:ink})
 }
 const height=end-top
 const band=Math.round(100*emptyBand(false,body,top,end)/height)
 const gutter=Math.round(100*emptyBand(true,body,28,932)/904)
 // Union of occupied cells prevents overlapping labels from inflating coverage.
 const occupied=new Uint8Array(90*40)
 for(const a of body){
  const lines=a.kind==='text'&&a.text?a.text.split('\n'):['']
  const dy=a.h/lines.length
  lines.forEach((line,i)=>{
   const width=line&&a.size?Math.min(a.w,[...line].reduce((w,ch)=>w+(ch.charCodeAt(0)>127?1:.57)*a.size!,0)):a.w
   const x0=Math.max(0,Math.round((a.x-28)*90/904)),x1=Math.min(90,Math.round((a.x+width-28)*90/904))
   const y0=Math.max(0,Math.round((a.y+i*dy-top)*40/height)),y1=Math.min(40,Math.round((a.y+(i+1)*dy-top)*40/height))
   if(x1>x0)for(let y=y0;y<y1;y++)occupied.fill(1,y*90+x0,y*90+x1)
  })
 }
 const coverage=Math.round(100*occupied.reduce((n,v)=>n+v,0)/occupied.length)
 Object.assign(visual,{space:{coveragePct:coverage,emptyHeightPct:band,emptyWidthPct:gutter}})
 if(band>=30||gutter>=32||coverage<20||(coverage<25&&band>=22)){
  const message=band>=30?'正文有连续空带，占正文高度 '+band+'%，建议重新分配行高或合并短段':
   gutter>=32?'正文有连续空列，占正文宽度 '+gutter+'%，请检查列宽和证据位置':
   '正文内容估算覆盖 '+coverage+'%，建议补充有来源的证据或合并页面'
  warnings.push('正文存在大面积留白，建议复核证据与分区')
  visual.advice.push(message)
 }
 if(/[？?]|为什么|如何|什么问题|能否/.test(title)||title.length>14)warnings.push('建议用简短结论或术语作标题')
 const lead=items.find(a=>a.id==='摘要')!
 const backdrop:Item[]=reading?[]:[...panels,
  {kind:'rect',id:'结论底色',x:28,y:45,w:904,h:lead.h+12,color:'EAF5F3'},
  {kind:'rect',id:'结论标记',x:28,y:45,w:5,h:lead.h+12,color:teal}
 ]
 return {title,source,regions,backdrop,grid,warnings,visual,mode,requested:requested||'auto',alignedRows,reason:treeMark?'按内容分区，共 '+treeBoxes.length+' 个组件':reading?'保留整幅原图，按宽高比与正文行数分配图文空间':concepts&&cards?'并列概念使用独立标题栏，保留要点和公式的对应关系':design?(specified?'已固定本页版式':design==='grid'?'四项并列内容':design==='layers'?'小节标题均表示层级':'检测到阶段或日期') :reason,arrangement:treeMark?'compose':reading?'figure':design|| (paired?'paired':cards?'cards':columns?'columns':'rows'),items}
}
export function layout(md:string){
 const {body,theme='classic'}=splitTheme(documentText(md))
 md=body
 const assets=new Map<string,string>()
 md=md.replace(/^\[([\w-]+)\]: (data:image\/png;base64,[A-Za-z0-9+/=]+)\r?$/gm,(_,id,data)=>{assets.set(id,data);return ''})
 return md.trim().split(/^---\s*$/m).map((s,i)=>{try{return {...page(s,i,assets),theme}}catch(e){throw Error('第 '+(i+1)+' 页 · '+e.message)}})
}
export async function render(pages:ReturnType<typeof layout>){
 const p=new PptxGenJS()
 p.layout='LAYOUT_WIDE'
 p.author='Dense-PPT'
 for(const page of pages){
  const slide=p.addSlide()
  slide.background={color:themeData(page.theme).paper}
  for(const a of [...colorPanels(page),...page.items]){
   if(a.marker||a.kind==='flowEdge')continue
   if(a.kind==='drawing'){
    const k=a.k/72
    for(const [j,m] of a.parts.entries()){
     const x=a.x/72+m.x*k,y=a.y/72+m.y*k,objectName=a.id+'_'+j
     if(m.kind==='label'){
      const w=(m.width+m.size)*k,h=m.size*1.35*k
      slide.addText(m.text,{objectName,x:x-w/2,y:y-h/2,w,h,fontFace:'Microsoft YaHei',fontSize:m.size*a.k,margin:0,bold:true,align:'center',valign:'middle',wrap:false,paraSpaceAfter:0,color:m.ink})
      continue
     }
     const pts=m.points?.map(([u,v]:number[])=>({x:(u-m.x)*k,y:(v-m.y)*k}))
     if(m.kind==='poly')pts.push({close:true})
     slide.addShape(pts?'custGeom':m.kind,{objectName,x,y,w:Math.max(.0001,m.w*k),h:Math.max(.0001,m.h*k),points:pts,
      fill:m.fill==='NONE'?{type:'none'}:{color:m.fill},
      line:m.stroke==='NONE'?{transparency:100}:{color:m.stroke,width:m.line*a.k,dashType:m.kind==='dash'?'dash':'solid',endArrowType:m.kind==='arrow'?'triangle':undefined}})
    }
    continue
   }
   if(a.kind==='flowNode'||a.kind==='flowTag'){
    const tag=a.kind==='flowTag'
    slide.addText(tag?a.text:a.rows.join('\n'),{objectName:a.id,x:a.x/72,y:a.y/72,w:a.w/72,h:a.h/72,shape:tag?'rect':a.shape,fill:{color:tag?'FFFFFF':a.color},line:tag?{transparency:100}:{color:a.stroke,width:1.1},align:'center',valign:'middle',fontFace:'Microsoft YaHei',fontSize:tag?12:a.size,bold:true,color:tag?a.color:a.ink,margin:0,wrap:false,paraSpaceBefore:0,paraSpaceAfter:0,lineSpacing:(tag?12:a.size)*1.18})
    continue
   }
   const indent=a.bullet?14:0
   const box={x:(a.x-indent)/72,y:a.y/72,w:(a.w+indent)/72,h:a.h/72,objectName:a.id}
   if(a.kind==='image'||a.kind==='detail')slide.addImage({...box,data:a.data})
   else if(a.kind==='table'){
    const data=a.cells.map((row,i)=>row.map((text,j)=>({text,options:{bold:!i||!j||(!a.neutral&&j===row.length-1),color:!i?'FFFFFF':(!a.neutral&&j===row.length-1)?'00665F':'132E47',fill:{color:!i?'193E59':(!a.neutral&&j===row.length-1)?'E1F3F0':i%2?'FFFFFF':'F2F6F9'}}})))
    slide.addTable(data,{...box,colW:a.widths.map(w=>w/72),rowH:a.rh/72,margin:0,fontFace:'Microsoft YaHei',fontSize:13,align:'center',valign:'middle',border:{type:'solid',pt:0.6,color:'CDDDE5'},autoPage:false})
   }else if(a.kind==='columns'){
    slide.addChart(p.ChartType.bar,a.series,{...box,barDir:'col',barGrouping:'clustered',chartColors:a.colors,showLegend:true,legendPos:'t',legendFontSize:11,showValue:true,dataLabelPosition:'outEnd',dataLabelFormatCode:a.digits?'0.'+'0'.repeat(a.digits):'0',dataLabelFormatBold:false,dataLabelFormatFontSize:9,showCatAxisTitle:!!a.axisX,catAxisTitle:a.axisX,showValAxisTitle:true,valAxisTitle:a.axisY,valAxisTitleRotate:-90,catAxisTitleFontSize:11,valAxisTitleFontSize:11,catAxisLabelFontSize:11,valAxisLabelFontSize:10,catAxisLineShow:true,valAxisLineShow:true,catAxisLineColor:'365269',valAxisLineColor:'365269',catAxisMajorTickMark:'out',valAxisMajorTickMark:'out',valAxisMinVal:0,valAxisMaxVal:a.max,valAxisMajorUnit:a.step,valGridLine:{color:'D4E0E7',size:0.6}})
   }else if(a.kind==='text')slide.addText(a.runs.flatMap((line:any[],i:number)=>line.map((r,j)=>({text:r.text,options:{bold:r.strong||!!a.bold,color:r.strong?emphasisInk(r,a):a.color,breakLine:i<a.runs.length-1&&j===line.length-1}}))),{...box,fontFace:'Microsoft YaHei',fontSize:a.size,bold:a.bold,color:a.color,margin:0,wrap:false,valign:'middle',paraSpaceAfter:0,paraSpaceBefore:0,lineSpacing:a.size!*1.38})
   else if(a.outline)slide.addShape('rect',{...box,fill:{type:'none'},line:{color:a.color,width:a.strokeWidth??.8}})
   else slide.addShape(a.kind as any,{...box,fill:{color:a.color},line:{transparency:100}})
  }
 }
 // Keep a single DrawingML paragraph per point, including all styled runs.
 const zip=await JSZip.loadAsync(await p.write({outputType:'uint8array'}))
 for(const [i,page] of pages.entries()){
  const path='ppt/slides/slide'+(i+1)+'.xml'
  const symbols=new Map(page.items.filter(a=>a.bullet).map(a=>[a.id,a.bullet]))
  let xml=await zip.file(path)!.async('string')
  // Explicitly disable theme fills on editable text-group outlines.
  if(xml.includes('文字组边框'))xml=xml.replace(/<p:sp>[\s\S]*?<\/p:sp>/g,sp=>
   sp.includes('name="文字组边框')?sp.replace('</a:prstGeom><a:ln','</a:prstGeom><a:noFill/><a:ln'):sp)
  const ids=new Map([...xml.matchAll(/<p:cNvPr id="(\d+)" name="节点_([^"]+)"/g)].map(m=>[m[2],m[1]]))
  let seq=1+Math.max(1,...[...xml.matchAll(/<p:cNvPr id="(\d+)"/g)].map(m=>Number(m[1])))
  const emu=(v:number)=>Math.round(12700*v)
  for(const detail of page.items.filter(a=>a.kind==='detail')){
   const [u,v,w,h]=detail.crop
   const crop='<a:srcRect l="'+Math.round(u*1000)+'" t="'+Math.round(v*1000)+'" r="'+Math.round((100-u-w)*1000)+'" b="'+Math.round((100-v-h)*1000)+'"/>'
   xml=xml.replace(/<p:pic>[\s\S]*?<\/p:pic>/g,pic=>pic.includes('name="'+detail.id+'"')?
    pic.replace(/<a:srcRect[^>]*\/>/,'').replace('<a:stretch>',crop+'<a:stretch>'):pic)
   if(!xml.includes(crop))throw Error('局部图裁剪导出失败')
  }
  // Treat each leader as one movable group. Its child shapes stay editable.
  for(const pin of page.items.filter(a=>/^引线\d+-定位$/.test(a.id))){
   const prefix=pin.id.split('-')[0]+'-'
   const parts=page.items.filter(a=>a.id.startsWith(prefix))
   const x=Math.min(...parts.map(a=>a.x)),y=Math.min(...parts.map(a=>a.y))
   const w=Math.max(...parts.map(a=>a.x+a.w))-x,h=Math.max(...parts.map(a=>a.y+a.h))-y
   const off=' x="'+emu(x)+'" y="'+emu(y)+'"/>',ext=' cx="'+emu(w)+'" cy="'+emu(h)+'"/>'
   const xf='<a:xfrm><a:off'+off+'<a:ext'+ext+'<a:chOff'+off+'<a:chExt'+ext+'</a:xfrm>'
   const members:string[]=[]
   xml=xml.replace(/<p:sp>[\s\S]*?<\/p:sp>/g,sp=>{
    if(!sp.includes('name="'+prefix))return sp
    members.push(sp)
    return ''
   })
   if(members.length!==parts.length)throw Error('引线组件导出不完整')
   const group='<p:grpSp><p:nvGrpSpPr><p:cNvPr id="'+seq+++'" name="'+prefix+'组合"/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr>'+xf+'</p:grpSpPr>'+members.join('')+'</p:grpSp>'
   xml=xml.replace('</p:spTree>',group+'</p:spTree>')
  }
  for(const edge of page.items.filter(a=>a.kind==='flowEdge')){
   const xs=edge.pts.map((p:number[])=>p[0]),ys=edge.pts.map((p:number[])=>p[1])
   const x=Math.min(...xs),y=Math.min(...ys),w=Math.max(1,emu(Math.max(...xs)-x)),h=Math.max(1,emu(Math.max(...ys)-y))
   const steps=edge.pts.map(([u,v]:number[],i:number)=>{
    const tag=i?'lnTo':'moveTo'
    return '<a:'+tag+'><a:pt x="'+emu(u-x)+'" y="'+emu(v-y)+'"/></a:'+tag+'>'
   }).join('')
   if(!ids.has(edge.from)||!ids.has(edge.to))throw Error('流程图连线缺少目标节点')
   const shape='<p:cxnSp><p:nvCxnSpPr><p:cNvPr id="'+seq+++'" name="'+edge.id+'"/><p:cNvCxnSpPr><a:stCxn id="'+ids.get(edge.from)+'" idx="'+edge.fromIdx+'"/><a:endCxn id="'+ids.get(edge.to)+'" idx="'+edge.toIdx+'"/></p:cNvCxnSpPr><p:nvPr/></p:nvCxnSpPr><p:spPr><a:xfrm><a:off x="'+emu(x)+'" y="'+emu(y)+'"/><a:ext cx="'+w+'" cy="'+h+'"/></a:xfrm><a:custGeom><a:avLst/><a:gdLst/><a:ahLst/><a:cxnLst/><a:rect l="l" t="t" r="r" b="b"/><a:pathLst><a:path w="'+w+'" h="'+h+'" fill="none">'+steps+'</a:path></a:pathLst></a:custGeom><a:ln w="27940"><a:solidFill><a:srgbClr val="'+edge.color+'"/></a:solidFill><a:prstDash val="'+(edge.dashed?'dash':'solid')+'"/><a:tailEnd type="'+(edge.arrow?'triangle':'none')+'"/></a:ln></p:spPr></p:cxnSp>'
   xml=xml.replace('</p:spTree>',shape+'</p:spTree>')
  }

  const transformed=xml.replace(/<p:sp>[\s\S]*?<\/p:sp>/g,shape=>{
   const name=shape.match(/<p:cNvPr [^>]*name="([^"]+)"/)?.[1]
   const mark=name&&symbols.get(name)
   if(!mark)return shape
   const prop=shape.match(/<a:pPr[^>]*>[\s\S]*?<\/a:pPr>/)?.[0]
   if(!prop)throw Error('项目符号段落属性缺失')
   const style=prop.replace(/<a:pPr[^>]*>/,'<a:pPr marL="177800" indent="-177800">').replace('<a:buNone/>','<a:buClr><a:srgbClr val="007D78"/></a:buClr><a:buSzPts val="1200"/><a:buFont typeface="Segoe UI Symbol"/><a:buChar char="'+mark+'"/>')
   const rows=[...shape.matchAll(/<a:p>([\s\S]*?)<\/a:p>/g)].map(m=>(m[1].match(/<a:r>[\s\S]*?<\/a:r>/g)||[]).join('')).filter(Boolean)
   if(!rows.length||!style.includes('buChar'))throw Error('无法生成原生项目符号')
   return shape.replace(/<a:p>[\s\S]*<\/a:p>/,()=>'<a:p>'+style+rows.join('<a:br/>')+'</a:p>')
  })
  const {map}=themeData(page.theme)
  const recolor=(s:string)=>s.replace(/(<a:srgbClr val=")([A-F0-9]{6})"/g,(_,start,id)=>start+(map[id]||id)+'"')
  zip.file(path,recolor(transformed))
  if(page.items.some(a=>a.kind==='columns')){
   const rel=await zip.file('ppt/slides/_rels/slide'+(i+1)+'.xml.rels')!.async('string')
   for(const m of rel.matchAll(/Target="(?:\.\.|\/ppt)\/(charts\/chart\d+\.xml)"/g)){
    const file='ppt/'+m[1]
    zip.file(file,recolor(await zip.file(file)!.async('string')))
   }
  }
 }
 if(pages[0]?.theme!=='classic'&&pages.length){
  const palette=themeData(pages[0].theme)
  for(const file of zip.file(/^ppt\/theme\/theme\d+\.xml$/)){
   const src=await file.async('string')
   zip.file(file.name,src.replace(/<a:accent([1-6])>[\s\S]*?<\/a:accent\1>/g,(_,n)=>'<a:accent'+n+'><a:srgbClr val="'+palette.accents[Number(n)-1]+'"/></a:accent'+n+'>'))
  }
 }
 return zip.generateAsync({type:'nodebuffer',compression:'DEFLATE'})
}
