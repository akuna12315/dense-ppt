import {documentText,flowGeometry,themeData,emphasisInk,colorPanels,splitTheme} from './web/protocol.js';import PptxGenJS from 'pptxgenjs';import JSZip from 'jszip'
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
function lines(str:string,w:number,size:number){
 str=plainText(str)
 let out:string[]=[],line='',used=0
 for(const token of str.match(/[a-zA-Z0-9.%]+|./gu)||[]){
  let dx=[...token].reduce((s,c)=>s+(c.charCodeAt(0)>127?1:/[A-Z]/.test(c)?.81:.61)*size,0)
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
function modeLabel(text:string){return /假设|例如/.test(text)?'计算示例':'偏差判读'}
function page(md:string,index:number,assets:Map<string,string>){
 const block=md.match(/^```mermaid[ \t]*\r?\n([\s\S]*?)\r?\n```[ \t]*\r?$/m)
 const flow=block?.[1].trim()
 if(block)md=md.replace(block[0],'')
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
 const chart=!paired&&table.length>0&&!inset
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
 const mode=paired?'parallel':chart?'comparison':specified?(specified==='timeline'?'process':'parallel'):requested||(concepts?'parallel':causal?'cause':ordered?'process':'parallel')
 const reason=paired?'双栏对照，证据和说明逐栏对应':chart?'检测到数据表，默认保留原始数值':requested?'已固定本页版式':causal?'标题或小节包含因果线索':ordered?'检测到过程或顺序线索':'未检测到先后关系，按并列内容展示'
 const n=sections.length
 const illustrated=figures.length>0
 if(figures.length>2||chart&&analysis.length>figures.length&&illustrated)throw Error('每页支持一至两图，图下共用一段分析')
 const isColumn=md.includes('<!-- columns -->')
 const top=items.find(a=>a.id==='rule')!.y+10,end=note?443:500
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
 let cards=false,alignedRows=0
 const illustratedFlow=!paired&&!chart&&figures.length>0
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
    const bytes=Uint8Array.from(atob(data.split(',')[1].slice(0,36)),v=>v.charCodeAt(0))
    const view=new DataView(bytes.buffer),ratio=view.getUint32(16)/view.getUint32(20)
    if(!Number.isFinite(ratio)||ratio<=0)throw Error('图片比例无效')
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
 if(!design&&!paired&&!chart&&n<=4&&(illustratedFlow||(concepts||mode==='process'||md.includes('<!-- cards -->'))&&!md.includes('<!-- rows -->')&&n>=2)){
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
     bullets('正文'+i,body[i],x+4,start+37+(available-heights[i]-(gap-4)*(split(body[i]).length-1))/2,w-10,f,gap,tops)
     shape('指标分隔'+i,x+10,start+cardH-37,w-20,1,c)
     label('关系式'+i,s.formula!,x+10,start+cardH-30,w-20,formulaSize!,c,true)
    }else if(split(body[i]).length===1&&!/^[•◆▪■□✓➢·] /.test(partsOf(body[i])[0]))label('正文'+i,split(body[i])[0],x+11,start+37+(cardH-37-lines(split(body[i])[0],w-22,f).length*f*1.38)/2,w-22,f,ink,false,20)
    else bullets('正文'+i,body[i],x+8,start+37+(cardH-37-heights[i])/2,w-18,f,4,tops)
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
     const abc='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
     let bits=0,count=0;const bytes:number[]=[]
     for(const c of data.split(',')[1].slice(0,36)){bits=(bits<<6)|abc.indexOf(c);count+=6;if(count>=8){count-=8;bytes.push((bits>>count)&255)}}
     const view=new DataView(Uint8Array.from(bytes).buffer)
     const ratio=view.getUint32(16)/view.getUint32(20)
     if(!Number.isFinite(ratio)||ratio<=0)throw Error('配图格式无效')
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
 if(illustratedFlow&&!cards)throw Error('配图卡片最多四步，请缩短标题或正文，或拆分为多页')
 let columns=false
 if(!design&&!paired&&!cards&&!chart&&!sections.some(s=>s.detail)&&mode!=='process'&&n>=2&&n<=4){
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
 if(!design&&!paired&&!columns&&!cards){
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
    const t=data.split(',')[1],abc='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
    let bits=0,count=0;const bytes:number[]=[]
    for(const c of t.slice(0,36)){bits=(bits<<6)|abc.indexOf(c);count+=6;if(count>=8){count-=8;bytes.push((bits>>count)&255)}}
    const view=new DataView(Uint8Array.from(bytes).buffer)
    const ratio=view.getUint32(16)/view.getUint32(20)
    if(!Number.isFinite(ratio)||ratio<=0)throw Error('配图格式无效')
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
 shape('bottom',28,507,904,1,rule)

 label('页码',String(index+1).padStart(2,'0'),898,511,32,12,teal,true)
 for(const [i,a] of items.entries()){
  if(a.x<0||a.y<0||a.x+a.w>960||a.y+a.h>540)throw Error(a.id+' 越界')
  for(const b of items.slice(0,i))if(a.x<b.x+b.w-.01&&b.x<a.x+a.w-.01&&a.y<b.y+b.h-.01&&b.y<a.y+a.h-.01)throw Error(a.id+' 与 '+b.id+' 重叠')
 }
 // Report empty bands within the content frame; ignore lines and decorative shapes.
 const visible=items.filter(i=>['table','text','columns','image','rightArrow'].includes(i.kind)&&i.id!=='页码'&&i.id!=='来源')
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
 const zones=design==='grid'?[[28,473],[487,932]]:paired?[[28,472],[488,932]]:cards?[[28,932]]:illustrated?[[28,316],[342,932]]:chart?[[28,380],[405,932]]:columns?sections.map((_,i)=>[28+i*919/n,28+(i+1)*919/n-15]):[[28,932]]
 if(illustrated)for(const a of visible)if(a.y>=end)bodyBoxes.push(a)
 const gaps=zones.map(([l,r])=>emptyBand(false,bodyBoxes.filter(a=>a.x>=l-1&&a.x<r&&a.y<end),top,end))
 const grid={rowPt:20,colPt:15,maxRows:+(Math.max(...gaps,emptyBand(false,visible,9,500))/20).toFixed(2),maxCols:+(emptyBand(true,bodyBoxes,28,932)/15).toFixed(2)}
 const regions:any[]=[],seenClaims:{name:string,text:string}[]=[]
 function region(name:string,x:number,y:number,w:number,h:number,target:string){
  if(h<1||w<1)return
  const subset=items.filter(a=>['text','image','table','columns'].includes(a.kind)&&a.x>=x-.5&&a.x<x+w-.5&&a.y>=y-.5&&a.y<y+h-.5&&!/点\d+$/.test(a.id))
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
 if(design){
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
 const warnings=[]
 if(grid.maxRows>2||grid.maxCols>2)warnings.push('正文留白超过两格，建议补充依据或合并页面')
 if(/[？?]|为什么|如何|什么问题|能否/.test(title)||title.length>14)warnings.push('建议用简短结论或术语作标题')
 const lead=items.find(a=>a.id==='摘要')!
 const backdrop:Item[]=[...panels,
  {kind:'rect',id:'结论底色',x:28,y:45,w:904,h:lead.h+12,color:'EAF5F3'},
  {kind:'rect',id:'结论标记',x:28,y:45,w:5,h:lead.h+12,color:teal}
 ]
 return {title,source,regions,backdrop,grid,warnings,mode,requested:requested||'auto',alignedRows,reason:concepts&&cards?'并列概念使用独立标题栏，保留要点和公式的对应关系':design?(specified?'已固定本页版式':design==='grid'?'四项并列内容':design==='layers'?'小节标题均表示层级':'检测到阶段或日期') :reason,arrangement:design|| (paired?'paired':cards?'cards':columns?'columns':'rows'),items}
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
   if(a.kind==='flowNode'||a.kind==='flowTag'){
    const tag=a.kind==='flowTag'
    slide.addText(tag?a.text:a.rows.join('\n'),{objectName:a.id,x:a.x/72,y:a.y/72,w:a.w/72,h:a.h/72,shape:tag?'rect':a.shape,fill:{color:tag?'FFFFFF':a.color},line:tag?{transparency:100}:{color:a.stroke,width:1.1},align:'center',valign:'middle',fontFace:'Microsoft YaHei',fontSize:tag?12:a.size,bold:true,color:tag?a.color:a.ink,margin:0,wrap:false,paraSpaceBefore:0,paraSpaceAfter:0,lineSpacing:(tag?12:a.size)*1.18})
    continue
   }
   const indent=a.bullet?14:0
   const box={x:(a.x-indent)/72,y:a.y/72,w:(a.w+indent)/72,h:a.h/72,objectName:a.id}
   if(a.kind==='image')slide.addImage({...box,data:a.data})
   else if(a.kind==='table'){
    const data=a.cells.map((row,i)=>row.map((text,j)=>({text,options:{bold:!i||!j||(!a.neutral&&j===row.length-1),color:!i?'FFFFFF':(!a.neutral&&j===row.length-1)?'00665F':'132E47',fill:{color:!i?'193E59':(!a.neutral&&j===row.length-1)?'E1F3F0':i%2?'FFFFFF':'F2F6F9'}}})))
    slide.addTable(data,{...box,colW:a.widths.map(w=>w/72),rowH:a.rh/72,margin:0,fontFace:'Microsoft YaHei',fontSize:13,align:'center',valign:'middle',border:{type:'solid',pt:0.6,color:'CDDDE5'},autoPage:false})
   }else if(a.kind==='columns'){
    slide.addChart(p.ChartType.bar,a.series,{...box,barDir:'col',barGrouping:'clustered',chartColors:a.colors,showLegend:true,legendPos:'t',legendFontSize:11,showValue:true,dataLabelPosition:'outEnd',dataLabelFormatCode:a.digits?'0.'+'0'.repeat(a.digits):'0',dataLabelFormatBold:false,dataLabelFormatFontSize:9,showCatAxisTitle:true,catAxisTitle:a.axisX,showValAxisTitle:true,valAxisTitle:a.axisY,valAxisTitleRotate:-90,catAxisTitleFontSize:11,valAxisTitleFontSize:11,catAxisLabelFontSize:11,valAxisLabelFontSize:10,catAxisLineShow:true,valAxisLineShow:true,catAxisLineColor:'365269',valAxisLineColor:'365269',catAxisMajorTickMark:'out',valAxisMajorTickMark:'out',valAxisMinVal:0,valAxisMaxVal:a.max,valAxisMajorUnit:a.step,valGridLine:{color:'D4E0E7',size:0.6}})
   }else if(a.kind==='text')slide.addText(a.runs.flatMap((line:any[],i:number)=>line.map((r,j)=>({text:r.text,options:{bold:r.strong||!!a.bold,color:r.strong?emphasisInk(r,a):a.color,breakLine:i<a.runs.length-1&&j===line.length-1}}))),{...box,fontFace:'Microsoft YaHei',fontSize:a.size,bold:a.bold,color:a.color,margin:0,wrap:false,valign:'middle',paraSpaceAfter:0,paraSpaceBefore:0,lineSpacing:a.size!*1.38})
   else slide.addShape(a.kind as any,{...box,fill:{color:a.color},line:{transparency:100}})
  }
 }
 // Keep a single DrawingML paragraph per point, including all styled runs.
 const zip=await JSZip.loadAsync(await p.write({outputType:'uint8array'}))
 for(const [i,page] of pages.entries()){
  const path='ppt/slides/slide'+(i+1)+'.xml'
  const symbols=new Map(page.items.filter(a=>a.bullet).map(a=>[a.id,a.bullet]))
  let xml=await zip.file(path)!.async('string')
  const ids=new Map([...xml.matchAll(/<p:cNvPr id="(\d+)" name="节点_([^"]+)"/g)].map(m=>[m[2],m[1]]))
  let seq=1+Math.max(1,...[...xml.matchAll(/<p:cNvPr id="(\d+)"/g)].map(m=>Number(m[1])))
  const emu=(v:number)=>Math.round(12700*v)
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
