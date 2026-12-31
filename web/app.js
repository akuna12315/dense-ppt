import {trialRevision} from './audit.js';import {componentHelp,components,componentManual,componentSample,documentText,pageDocument,palettes,themeData,emphasisInk,colorPanels,splitTheme} from './protocol.js';import {sourcePack,sourceCrop,illustrateDraft,scoreContrast,methodContrast,figureTitle,rankPictures,structureReview,decideLayout,assetManifest,chooseVariant,layoutOptions,inkBounds,additions,addSentence,evidenceContext,imageBoxes,scanPages,sources,localPlan,validatePlan,asMarkdown,fitPage,evidencePage} from './planner.js';import {extractTopics,budgetRoles,budgetGoals,budgetAudiences,planBudget,budgetDraft} from './budget.js'
const $=id=>document.getElementById(id),edit=$('editor')
let pages=[],pos=0,seq=0,previous,doc,filename,timer
const get=async url=>(await fetch(url)).text()
async function post(url,body){
 const r=await fetch(url,{method:'POST',headers:{'X-Dense':'1'},body})
 if(!r.ok)throw Error(await r.text())
 return url==='/export'?r.blob():r.text()
}
function save(data,name){
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([data]));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)
}
let theme='blue'
function selectTheme(key){
 const t=themeData(key)
 key=t.key;theme=key
 $('theme').value=key
 $('inks').replaceChildren(...t.accents.map(c=>{
  const swatch=document.createElement('span');swatch.style.backgroundColor='#'+c;swatch.title='#'+c;return swatch
 }))
}
for(const [id,[name]] of Object.entries(palettes)){
 const opt=document.createElement('option');opt.value=id;opt.textContent=name;$('theme').append(opt)
}
selectTheme(theme)
$('theme').onchange=()=>{selectTheme($('theme').value);if(pages.length){for(const p of pages)p.theme=theme;show()}}
let images=new Map()
function unpack(md){
 return md.replace(/^\[([\w-]+)\]: (data:image\/png;base64,[A-Za-z0-9+/=]+)\r?$/gm,(_,id,data)=>{images.set(id,data);return ''}).trimEnd()
}
function packed(){
 const used=new Set([...edit.value.matchAll(/^!\[.+?\]\(([\w-]+)\)\s*$/gm)].map(m=>m[1]))
 return '<!-- theme:'+theme+' -->\n'+edit.value+'\n'+[...used].filter(id=>images.has(id)).map(id=>'\n['+id+']: '+images.get(id)).join('\n')
}
function insertFigure(data,caption){
 const parts=edit.value.split(/^---[ \t]*\r?$/m)
 if(!parts[pos])throw Error('请先选择页面。')
 const matches=[...parts[pos].matchAll(/^!\[.+?\]\([\w-]+\)/gm)]
 let target=-1
 if(matches.length>=2){
  const r=prompt('本页已有两图，输入 1 或 2 替换对应图片。请同时核对图注、图例与来源。')
  if(!['1','2'].includes(r))return
  target=Number(r)-1
 }
 const name=prompt('请填写图题。图注和来源可在文稿中修改。',caption)
 if(!name?.trim())return
 const id='plot'+Date.now(),line='!['+name.replace(/[\[\]\r\n]/g,'').trim()+']('+id+')'
 images.set(id,data)
 if(target>=0)parts[pos]=parts[pos].replace(matches[target][0],line)
 else parts[pos]=parts[pos].trimEnd()+'\n'+line+'\n'
 previous=edit.value;edit.value=parts.join('---');preview()
}
$('imageFile').onchange=async e=>{
 const file=e.target.files[0];e.target.value=''
 if(!file)return
 try{
  const bitmap=await createImageBitmap(file)
  const c=document.createElement('canvas'),k=Math.min(1,1600/Math.max(bitmap.width,bitmap.height))
  c.width=Math.round(bitmap.width*k);c.height=Math.round(bitmap.height*k)
  c.getContext('2d').drawImage(bitmap,0,0,c.width,c.height);bitmap.close()
  insertFigure(c.toDataURL(),file.name.replace(/\.[^.]*$/,''))
 }catch(err){$('status').textContent=err.message}
}
for(const [button,tag] of [['strong','**'],['positive','++'],['alertMark','^^']]){
 $(button).onclick=()=>{
  const a=edit.selectionStart,b=edit.selectionEnd,t=edit.value,word=t.slice(a,b)
  const line=t.slice(t.lastIndexOf('\n',a-1)+1,a)
  if(!word.trim()||word.includes('\n')||/^(?:\||!\[|@ |<!--)/.test(line)||/\*\*|\+\+|\^\^/.test(word)){
   $('status').textContent='请在摘要或正文中选中一个短语，不包含标记。';return
  }
  const from=t.slice(a-2,a),wrapped=a>=2&&['**','++','^^'].includes(from)&&t.slice(b,b+2)===from
  const mark=wrapped&&tag===from?'':tag
  const start=wrapped?a-2:a
  edit.setRangeText(mark+word+mark,start,wrapped?b+2:b,'end')
  edit.setSelectionRange(start+mark.length,start+mark.length+word.length);edit.focus();edit.oninput()
 }
}

function show(){
 pos=Math.max(0,Math.min(pos,pages.length-1))
 const p=pages[pos]
 if(!$('export').disabled)$('status').textContent=p.selectionNote||'已检查元素边界与重叠 · 预览字体以本机为准'
 const flags=p.regions.filter(r=>r.advice).length
 $('regions').textContent='分区检查'+(flags?' · '+flags+' 处建议':'')
 $('regions').disabled=false
 $('relation').hidden=p.mode==='compose'||p.mode==='flow'||p.mode==='comparison'||p.arrangement==='paired'
 $('relation').value=p.requested==='parallel'&&p.arrangement==='cards'?'cards':p.requested
 $('explain').textContent=p.reason+(['compose','flow','comparison'].includes(p.mode)?'':p.arrangement==='grid'?' · 四宫格':p.arrangement==='layers'?' · 分层架构':p.arrangement==='timeline'?' · 时间轴':p.arrangement==='figure'?' · 主图与解读':p.arrangement==='paired'?' · 双栏对照':p.arrangement==='cards'?(p.mode==='parallel'?' · 并列卡片'+(p.alignedRows?' · '+p.alignedRows+' 行对齐':''):' · 卡片框图'):p.arrangement==='columns'?' · 横向分栏':' · 纵向分行')+(p.warnings.length?' · '+p.warnings.join(' · '):'')
 $('imageLabel').hidden=p.mode==='flow'||p.arrangement==='paired'&&!p.items.some(a=>a.kind==='image')
 $('viewType').hidden=p.mode!=='comparison'
 $('viewType').disabled=p.arrangement==='compose'
 $('viewType').value=p.items.some(a=>a.kind==='columns')?'columns':'table'
 $('view').replaceChildren(drawSlide(p));$('count').textContent=(pos+1)+' / '+pages.length;$('mode').textContent=({compose:'组合布局',grid:'四宫格',layers:'分层架构',timeline:'时间轴'})[p.arrangement]||({process:'步骤流程',cause:'因果关系',parallel:'并列说明',comparison:'数据对比',flow:'流程图'})[p.mode]
}
function drawSlide(p){
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
 svg.setAttribute('viewBox','0 0 960 540')
 for(const a of [...colorPanels(p),...p.items]){
  const {x,y,w,h,size:s}=a
  function add(kind,props,str){
   const el=document.createElementNS(svg.namespaceURI,kind)
   Object.entries({...props,fill:a.outline?'none':'#'+a.color}).forEach(([k,v])=>el.setAttribute(k,v))
   if(str)el.textContent=str
   svg.append(el)
  }
  if(a.kind==='drawing'){
   const ns=svg.namespaceURI,k=a.k
   const part=(type,props,text)=>{
    const el=document.createElementNS(ns,type)
    for(const [key,value] of Object.entries(props))el.setAttribute(key,value)
    if(text)el.textContent=text
    svg.append(el)
   }
   for(const m of a.parts){
    const u=x+m.x*k,v=y+m.y*k
    if(m.kind==='label'){
     part('text',{x:u,y:v+m.size*k*.35,fill:'#'+m.ink,'font-weight':700,'font-size':m.size*k,'text-anchor':'middle'},m.text)
     continue
    }
    const style={fill:m.fill==='NONE'?'none':'#'+m.fill,stroke:m.stroke==='NONE'?'none':'#'+m.stroke,'stroke-width':m.line*k}
    if(m.points){
     const pts=m.points.map(([a,b])=>[x+a*k,y+b*k])
     part(m.kind==='poly'?'polygon':'polyline',{...style,points:pts.map(p=>p.join(',')).join(' '),'stroke-dasharray':m.kind==='dash'?'6 4':'none'})
     if(m.kind==='arrow'){
      const [a,b]=pts.at(-1),[c,d]=pts.at(-2)
      part('path',{fill:style.stroke,d:'M0 0L-7 -3L-7 3Z',transform:'translate('+a+' '+b+') rotate('+Math.atan2(b-d,a-c)*180/Math.PI+') scale('+k+')'})
     }
    }else if(m.kind==='rect')part('rect',{...style,x:u,y:v,width:m.w*k,height:m.h*k})
    else part('ellipse',{...style,cx:u+m.w*k/2,cy:v+m.h*k/2,rx:m.w*k/2,ry:m.h*k/2})
   }
   continue
  }
  if(a.kind==='flowEdge'){
   const last=a.pts.at(-1),prev=a.pts.at(-2)
   const dir=Math.atan2(last[1]-prev[1],last[0]-prev[0])*180/Math.PI
   add('path',{d:'M'+a.pts.map(p=>p.join(' ')).join(' L'),stroke:'#'+a.color,'stroke-width':2.2,'fill-opacity':0,'stroke-dasharray':a.dashed?'7 4':'none'})
   if(a.arrow)add('path',{d:'M0 0L-9 -4L-9 4Z',transform:'translate('+last.join(' ')+') rotate('+dir+')'})
   continue
  }
  if(a.kind==='flowTag'||a.kind==='flowNode'){
   const tag=a.kind==='flowTag',cx=x+w/2,cy=y+h/2,rows=tag?[a.text]:a.rows,size=tag?12:a.size
   const stroke=tag?'none':'#'+a.stroke
   if(a.shape==='diamond')add('path',{d:'M'+cx+' '+y+'L'+(x+w)+' '+cy+'L'+cx+' '+(y+h)+'L'+x+' '+cy+'Z',stroke})
   else if(a.shape==='ellipse')add('ellipse',{cx,cy,rx:w/2,ry:h/2,stroke})
   else if(!tag)add('rect',{x,y,width:w,height:h,rx:a.shape==='roundRect'?h/6:0,stroke})
   for(const [i,row] of rows.entries()){
    const t=document.createElementNS(svg.namespaceURI,'text')
    for(const [k,v] of Object.entries({x:cx,y:cy+(i-(rows.length-1)/2)*size*1.18+size*.35,fill:'#'+(tag?a.color:a.ink),'font-size':size,'text-anchor':'middle','font-weight':700}))t.setAttribute(k,v)
    t.textContent=row;svg.append(t)
   }
   continue
  }
  if(a.kind==='detail'){
   const viewport=document.createElementNS(svg.namespaceURI,'svg')
   const [u,v,cw,ch]=a.crop
   for(const [key,val] of Object.entries({x,y,width:w,height:h,viewBox:[u,v,cw,ch].join(' '),preserveAspectRatio:'none',overflow:'hidden'}))viewport.setAttribute(key,val)
   const im=document.createElementNS(svg.namespaceURI,'image')
   for(const [key,val] of Object.entries({width:100,height:100,href:a.data,preserveAspectRatio:'none'}))im.setAttribute(key,val)
   viewport.append(im);svg.append(viewport)
  }else if(a.kind==='image'){
   const im=document.createElementNS(svg.namespaceURI,'image')
   for(const [key,val] of Object.entries({x,y,width:w,height:h,href:a.data}))im.setAttribute(key,val)
   svg.append(im)
  }else if(a.kind==='table'||a.kind==='columns'){
   const layer=document.createElementNS(svg.namespaceURI,'g')
   if(a.kind==='columns')layer.setAttribute('transform','translate('+x+' '+y+') scale('+(w/522)+' '+(h/300)+') translate(-401 -185)')
   svg.append(layer)
   function draw(tag,attrs,text){
    const n=document.createElementNS(svg.namespaceURI,tag)
    for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v)
    if(text!==undefined)n.textContent=text
    layer.append(n)
   }
   const rect=(x,y,width,height,c,b='none')=>draw('rect',{x,y,width,height,fill:'#'+c,stroke:b})
   const txt=(v,x,y,size=11,c='163950',bold=false,angle=0)=>draw('text',{x,y,'font-size':size,'font-weight':bold?700:400,'text-anchor':'middle','dominant-baseline':'central',fill:'#'+c,transform:'rotate('+angle+' '+x+' '+y+')'},v)
   if(a.kind==='table'){
    a.cells.forEach((row,i)=>{let xx=x;row.forEach((v,j)=>{
     const last=!a.neutral&&j===row.length-1,ww=a.widths[j]
     rect(xx,y+i*a.rh,ww,a.rh,!i?'193E59':last?'E1F3F0':i%2?'FFFFFF':'F2F6F9','#CDDDE5')
     txt(v,xx+ww/2,y+(i+.5)*a.rh,13,!i?'FFFFFF':last?'00665F':'132E47',!i||!j||last)
     xx+=ww
    })})
   }else{
    const left=469,bottom=427,H=197,W=440,k=a.series.length,group=W/a.series[0].labels.length,bw=Math.min(43,group*.84/k)
    for(let i=0;i<=a.ticks;i++){
     let yy=bottom-H*i/a.ticks
     rect(left-5,yy,W+5,1,i?'D4E0E7':'365269');rect(left-5,yy,6,1,'365269')
     txt(String(Number((i*a.step).toPrecision(8))),442,yy,10)
    }
    rect(left,230,1,H,'365269')
    txt(a.axisY,411,328,11,'163950',true,-90);txt(a.axisX,689,471,11,'163950',true)
    a.series.forEach((series,j)=>{
     rect(426+j*166,196,11,11,a.colors[j]);txt(series.name,501+j*166,201,11)
     series.values.forEach((v,i)=>{
      const cx=left+group*(i+.5),bx=cx+(j-(k-1)/2)*bw,hh=H*v/a.max
      if(!j){rect(cx,bottom,1,5,'365269');txt(series.labels[i],cx,446)}
      rect(bx-bw*.45,bottom-hh,bw*.9,hh,a.colors[j])
      txt(v.toFixed(a.digits),bx,bottom-hh-9,Math.min(10,bw*1.55/v.toFixed(a.digits).length))
     })
    })
   }
  }else if(a.text)a.runs.forEach((row,i)=>{
   const t=document.createElementNS(svg.namespaceURI,'text')
   for(const [k,v] of Object.entries({x,y:y+s*(1.03+i*1.38),'font-size':s,'font-family':'Microsoft YaHei,Noto Sans CJK SC,sans-serif'}))t.setAttribute(k,v)
   for(const run of row){
    const span=document.createElementNS(svg.namespaceURI,'tspan')
    span.setAttribute('fill',run.strong?'#'+emphasisInk(run,a):'#'+a.color)
    span.setAttribute('font-weight',run.strong||a.bold?'700':'400')
    span.textContent=run.text;t.append(span)
   }
   svg.append(t)
  })
  else if(a.kind==='rightArrow')add('path',{transform:'translate('+x+' '+y+') scale('+w/28+' '+h/24+')',d:'M0 6H16V0L28 12 16 24V18H0Z'})
  else if(a.outline)add('rect',{x,y,width:w,height:h,stroke:'#'+a.color,'stroke-width':a.strokeWidth??.8})
  else add('rect',{x,y,width:w,height:h})
 }
 const t=themeData(p.theme)
 svg.style.backgroundColor='#'+t.paper
 if(svg.querySelectorAll)for(const el of svg.querySelectorAll('[fill],[stroke]')){
  for(const attr of ['fill','stroke']){
   const v=el.getAttribute(attr)
   if(v&&v.startsWith('#')&&t.map[v.slice(1)])el.setAttribute(attr,'#'+t.map[v.slice(1)])
  }
 }
 return svg
}
const picker=$('paletteView')
$('paletteClose').onclick=()=>picker.close()
picker.onclose=()=>$('paletteGrid').replaceChildren()
$('compareThemes').onclick=()=>{
 if(!pages[pos]||$('export').disabled)return
 const p=pages[pos]
 $('paletteTitle').textContent='第 '+(pos+1)+' 页配色对比 · 点击应用到整套'
 $('paletteGrid').replaceChildren(...Object.keys(palettes).map(key=>{
  const card=document.createElement('button')
  card.textContent=palettes[key][0]+(key===theme?'  ✓ 当前':'')
  card.setAttribute('aria-pressed',String(key===theme))
  card.append(drawSlide({...p,theme:key}))
  card.onclick=()=>{$('theme').value=key;$('theme').onchange();picker.close()}
  return card
 }))
 picker.showModal()
}
const scans=new Map()
async function scanPlot(data){
 if(scans.has(data))return scans.get(data)
 const img=new Image()
 img.src=data;await img.decode()
 const width=img.naturalWidth,height=img.naturalHeight
 const scale=Math.min(1,1600/Math.max(width,height))
 const canvas=document.createElement('canvas')
 const w=canvas.width=Math.max(1,Math.round(width*scale)),h=canvas.height=Math.max(1,Math.round(height*scale))
 const ctx=canvas.getContext('2d');ctx.drawImage(img,0,0,w,h)
 const bounds=inkBounds(ctx.getImageData(0,0,w,h).data,w,h)
 if(scans.size>=12)scans.delete(scans.keys().next().value)
 scans.set(data,bounds)
 return bounds
}
async function inspectDeck(raw){
 const deck=JSON.parse(raw)
 if(typeof Image==='undefined')return deck
 for(const p of deck)for(const [index,pic] of p.items.filter(v=>v.kind==='image').entries()){
  const r=p.regions.find(v=>v.plots&&pic.x>=v.x-.5&&pic.x<v.x+v.w&&pic.y>=v.y-.5&&pic.y<v.y+v.h)
  if(!r)continue
  try{
   const b=await scanPlot(pic.data)
   const coverage=b?b.w*b.h:0
   r.border=Math.round(100*(1-coverage))
   r.plotIndex=index;r.bounds=b
   r.distinct=Math.max(0,r.distinct-Math.round(100*pic.w*pic.h*(1-coverage)/(r.w*r.h)))
   if(!b)r.advice='未检出明显图形，请核对原图或替换'
   else if(r.border>=24||r.distinct<35)r.advice='图外白边较宽，请预览裁边并核对刻度和图例'
  }catch{r.advice='无法分析图片白边，请核对原图'}
 }
 return deck
}
async function trimPreview(p,r,part,base,button){
 const data=p.items.filter(a=>a.kind==='image')[r.plotIndex].data
 const ref=[...part.matchAll(/^!\[.+?\]\(([\w-]+)\)/gm)][r.plotIndex]
 if(!ref||images.get(ref[1])!==data)return
 const img=new Image();img.src=data;await img.decode()
 const b=r.bounds,canvas=document.createElement('canvas')
 const W=img.naturalWidth,H=img.naturalHeight
 const margin=Math.max(4,Math.ceil(.012*Math.min(W,H)))
 const x=Math.max(0,Math.floor(b.x*W)-margin),y=Math.max(0,Math.floor(b.y*H)-margin)
 canvas.width=Math.min(W,Math.ceil((b.x+b.w)*W)+margin)-x
 canvas.height=Math.min(H,Math.ceil((b.y+b.h)*H)+margin)-y
 canvas.getContext('2d').drawImage(img,-x,-y)
 const result=canvas.toDataURL('image/png')
 const box=node3('div');box.className='trimBox'
 const after=node3('img');after.src=result
 const accept=action('确认裁边',async()=>{
  if(pages[pos]!==p||!edit.value.slice(base).startsWith(part))return
  const id='trim'+Date.now(),at=base+ref.index+ref[0].lastIndexOf('(')+1
  const next=edit.value.slice(0,at)+id+edit.value.slice(at+ref[1].length)
  images.set(id,result)
  try{
   await post('/preview',packDraft(next))
   if(pages[pos]!==p||!edit.value.slice(base).startsWith(part))return
   previous=edit.value;edit.value=next;$('regionView').close();await preview()
  }catch(e){box.append(node3('p',e.message))}
 })
 box.append(img,after,node3('span','左为原图，右为裁边效果。请核对坐标、单位和图例。'),accept)
 button.replaceWith(box)
}

async function preview(){
 $('export').disabled=true
 const ticket=++seq
 try{
  const result=await inspectDeck(await post('/preview',packed()))
  if(ticket!==seq)return
  pages=result;for(const p of pages)p.theme=theme;show();$('status').setAttribute('role','status');$('status').textContent='已检查元素边界与重叠 · 预览字体以本机为准'
  $('compareThemes').disabled=$('export').disabled=$('json').disabled=false
 }catch(e){if(ticket===seq){$('status').setAttribute('role','alert');$('status').textContent=e.message+'（保留上次有效预览）';$('compareThemes').disabled=$('export').disabled=$('json').disabled=true}}
}
function replace(text){const doc=splitTheme(text);previous=packed();if(doc.theme)selectTheme(doc.theme);edit.value=unpack(doc.body);pos=0;preview()}
edit.oninput=()=>{$('regions').disabled=true;pos=edit.value.slice(0,edit.selectionStart).split(/^---[ \t]*\r?$/m).length-1;seq++;$('compareThemes').disabled=$('export').disabled=$('json').disabled=true;clearTimeout(timer);timer=setTimeout(preview,250)}
$('focusMode').onclick=()=>{
 const on=document.body.classList.toggle('large')
 $('focusMode').textContent=on?'返回编辑':'放大预览'
}
$('relation').onchange=()=>{
 const parts=edit.value.split(/^---[ \t]*\r?$/m)
 if(!parts[pos])return
 const v=$('relation').value
 parts[pos]=parts[pos].replace(/^<!-- (?:cards|rows) -->[ \t]*\r?\n/gm,'').replace(/^<!-- layout:(process|parallel|cause|grid|layers|timeline) -->[ \t]*\r?\n/gm,'')
 if(v==='cards')parts[pos]=parts[pos].replace(/^# /m,'<!-- cards -->\n<!-- layout:parallel -->\n# ')
 else if(v!=='auto')parts[pos]=parts[pos].replace(/^# /m,'<!-- layout:'+v+' -->\n# ')
 previous=edit.value;edit.value=parts.join('---');preview()
}
$('viewType').onchange=()=>{
 previous=edit.value
 const parts=edit.value.split(/^---[ \t]*\r?$/m)
 parts[pos]=parts[pos].replace(/^<!-- columns -->[ \t]*\r?\n/gm,'')
 if($('viewType').value==='columns')parts[pos]=parts[pos].replace(/^# /m,'<!-- columns -->\n# ')
 edit.value=parts.join('---')
 preview()
}
$('prev').onclick=()=>{if(pages.length){pos--;show()}}
$('next').onclick=()=>{if(pages.length){pos++;show()}}
$('save').onclick=()=>save(packed(),'slides.md')
$('json').onclick=()=>save(JSON.stringify(pages,null,2),'layout.json')
$('export').onclick=async()=>{try{save(await post('/export',packed()),'Dense-PPT.pptx')}catch(e){$('status').textContent=e.message}}
$('undo').onclick=()=>{if(previous!==undefined)replace(previous)}
$('sample').onclick=async()=>replace(await get('/example'))
async function importSource(raw){
 const md=documentText(raw)
 await post('/preview',md)
 replace(md)
}
$('md').onchange=async e=>{
 try{if(e.target.files.length)await importSource(await e.target.files[0].text())}
 catch(err){$('status').textContent='未替换现有文稿。'+err.message}
 e.target.value=''
}
$('designStart').onclick=async()=>{try{await importSource(await get('/design'))}catch(err){$('status').textContent=err.message}}
$('flowStart').onclick=async()=>{try{await importSource(await get('/flow'))}catch(err){$('status').textContent=err.message}}
$('sourceOpen').onclick=()=>{
 try{
  $('sourceText').value=JSON.stringify(pageDocument(packed()),null,2)
  $('sourceError').textContent=''
  $('sourceDialog').showModal()
 }catch(err){$('status').textContent=err.message}
}
for(const [k,[label]] of Object.entries(components)){
 const opt=document.createElement('option');opt.value=k;opt.textContent=label;$('component').append(opt)
}
const artLabels={S10:'折叠光路',T20:'热管测点与曲线',S31:'电源分配',E06:'关键路径',E34:'耦合矩阵与迭代',S38:'焦平面拼缝'}
for(const [id,label] of Object.entries(artLabels)){
 const opt=document.createElement('option');opt.value=id;opt.textContent='工程图 · '+label;$('component').append(opt)
}
$('component').value='compose'
$('component').onchange=()=>{
 const id=$('component').value
 $('componentHint').textContent=artLabels[id]?id+' · 可编辑工程绘图，示例数据为虚构。请按原始证据重建图形与文字。':componentHelp(id)
}
$('component').onchange()
$('exportGuide').onclick=()=>save(componentManual(),'Dense-PPT-components.md')
$('insertDemo').onclick=async()=>{
 const field=$('sourceText'),raw=field.value
 try{
  const doc=raw.trim()?pageDocument(raw):{version:'0.7.3',theme,pages:[]}
  const id=$('component').value
  doc.pages.push(artLabels[id]?JSON.parse(await get('/drawings'))[id]:componentSample(id))
  const data=JSON.stringify(doc,null,2)
  await post('/preview',documentText(data))
  if(field.value!==raw)return
  field.value=data;field.focus()
  const at=data.lastIndexOf('"title":')
  if(at>=0)field.setSelectionRange(at,at)
  $('sourceError').textContent='已追加到草稿第 '+doc.pages.length+' 页，尚未应用。'
 }catch(e){$('sourceError').textContent=e.message}
}
$('validateSource').onclick=async()=>{
 try{
  const data=documentText($('sourceText').value)
  const checked=JSON.parse(await post('/preview',data))
  $('sourceError').textContent='通过 · '+checked.length+' 页，'+checked.filter(p=>p.warnings.length).length+' 页存在版式建议。工作台未修改。'
 }catch(e){$('sourceError').textContent=e.message}
}
$('sourceClose').onclick=()=>$('sourceDialog').close()
$('sourceExample').onclick=async()=>{$('sourceText').value=await get('/flow')}
$('sourceApply').onclick=async()=>{
 try{await importSource($('sourceText').value);$('sourceDialog').close()}
 catch(err){$('sourceError').textContent=err.message}
}
$('sourceSave').onclick=async()=>{
 try{const doc=pageDocument($('sourceText').value);await post('/preview',documentText(JSON.stringify(doc)));save(JSON.stringify(doc,null,2),'dense-pages.json')}
 catch(err){$('sourceError').textContent=err.message}
}
let cropStart=null,cropBox=null
const canvas=$('pdfPage')
$('inspectPage').onclick=async()=>{
 try{
  if(!doc)throw Error('请先打开 PDF')
  const pg=await doc.getPage(+$('first').value),v=pg.getViewport({scale:2.4})
  if(v.width*v.height>20000000)throw Error('原页尺寸过大')
  canvas.width=v.width;canvas.height=v.height
  cropBox=null;canvas.hidden=false;$('cropFrame').hidden=true;$('takeCrop').hidden=false
  await pg.render({canvasContext:canvas.getContext('2d'),viewport:v}).promise
  $('error').textContent='在原页上拖出矩形，包含完整图例、坐标轴、刻度及单位。'
 }catch(e){$('error').textContent=e.message}
}
function coord(e){
 const r=canvas.getBoundingClientRect()
 return [Math.min(1,Math.max(0,(e.clientX-r.left)/r.width)),Math.min(1,Math.max(0,(e.clientY-r.top)/r.height))]
}
canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);cropStart=coord(e);cropBox=null}
canvas.onpointermove=e=>{
 if(!cropStart)return
 const [x,y]=coord(e),[a,b]=cropStart
 cropBox=[Math.min(x,a),Math.min(y,b),Math.abs(x-a),Math.abs(y-b)]
 const frame=$('cropFrame');frame.hidden=false
 ;['left','top','width','height'].forEach((key,i)=>frame.style[key]=cropBox[i]*100+'%')
}
canvas.onpointerup=e=>{canvas.onpointermove(e);cropStart=null}
$('takeCrop').onclick=()=>{
 try{
  if(!cropBox)throw Error('请先在页面上框选图片')
  const [x,y,w,h]=cropBox.map((v,i)=>Math.round(v*(i%2?canvas.height:canvas.width)))
  if(Math.min(w,h)<30)throw Error('选区过小')
  const c=document.createElement('canvas');c.width=w;c.height=h
  c.getContext('2d').drawImage(canvas,x,y,w,h,0,0,w,h)
  $('modal').close();insertFigure(c.toDataURL(),'PDF 第 '+$('first').value+' 页')
 }catch(e){$('error').textContent=$('status').textContent=e.message}
}

$('close').onclick=()=>$('modal').close()
$('smartPage').onclick=async()=>{
 const at=pos,old=edit.value,parts=old.split(/^---[ \t]*\r?$/m)
 if(!parts[at]||$('export').disabled)return
 const source=parts[at].trim()
 if(/^(?:<!-- compose |\x60\x60\x60mermaid|\||!\[|<!-- (?:paired|inset|columns) -->)/m.test(source)){
  $('status').textContent='本页使用图表专用布局，已保留原图与数据。';return
 }
 $('smartPage').disabled=true
 try{
  const md=source.replace(/^<!-- (?:cards|rows|layout:\w+) -->[ \t]*\r?\n/gm,'')
  const result=await decideLayout(md,[],async txt=>inspectDeck(await post('/preview',txt)),null)
  if(at!==pos||old!==edit.value)return
  if(!result.valid.length)throw Error('没有可用方案，原稿已保留。')
  const winner=result.pick
  parts[at]=(at?'\n':'')+winner.md+'\n'
  previous=packed();edit.value=parts.join('---')
  await preview()
  if(!$('export').disabled&&pos===at)$('status').textContent=pages[at].selectionNote=result.valid.length+' 个可用方案 · '+winner.name+' · '+winner.note
 }catch(e){$('status').textContent=e.message}finally{$('smartPage').disabled=false}
}
$('pdf').onchange=async e=>{
 const f=e.target.files[0];if(!f)return
 scanRows=[];graded=[];candidateTables=[];candidatePlots=[];displayAssets();doc=null;cropBox=null;canvas.hidden=$('cropFrame').hidden=$('takeCrop').hidden=true
 e.target.value='';filename=f.name;$('modal').showModal();$('info').textContent='读取中…';$('error').textContent=$('raw').value='';$('extract').disabled=true
 try{
 const pdf=await import('./pdf.min.mjs');pdf.GlobalWorkerOptions.workerSrc='/pdf.worker.min.mjs'
 pdfLib=pdf
 doc=await pdf.getDocument({data:await f.arrayBuffer(),cMapUrl:'/cmaps/',cMapPacked:true,isEvalSupported:false}).promise
 $('info').textContent=filename+' · 共 '+doc.numPages+' 页（文件页码）';$('first').value=$('last').value=1;$('extract').disabled=false
 }catch(e){$('error').textContent=e.message}
}
$('extract').onclick=async()=>{
 const control=$('extract')
 try{
  const a=+$('first').value,b=+$('last').value
  if(!Number.isInteger(a)||!Number.isInteger(b)||a<1||b<a||b>doc.numPages)throw Error('请检查页码')
  if(b-a>=40)throw Error('请每次选取不超过 40 页。')
  control.disabled=$('usePlan').disabled=true
  graded=[];candidateTables=[];candidatePlots=[];scanRows=[];$('raw').value=''
  const active=doc,blocks=[],plots=[]
  for(let i=a;i<=b;i++){
   $('error').textContent='正在提取 PDF 第 '+i+' 页'
   const page=await active.getPage(i),data=await page.getTextContent(),view=page.getViewport({scale:1})
   if(active!==doc)return
   blocks.push({page:i,height:view.height,items:data.items.filter(t=>t.str)})
   if(plots.length>=12||view.rotation||view.width*view.height>2400000)continue
   try{
    const boxes=imageBoxes(await page.getOperatorList(),pdfLib.OPS,view.width,view.height)
    if(!boxes.length)continue
    const surface=document.createElement('canvas'),v=page.getViewport({scale:2})
    surface.width=Math.ceil(v.width);surface.height=Math.ceil(v.height)
    await page.render({canvasContext:surface.getContext('2d'),viewport:v}).promise
    for(const [j,box] of boxes.entries()){
     if(plots.length>=12)break
     const c=document.createElement('canvas');c.width=Math.round(2*box.w);c.height=Math.round(2*box.h)
     c.getContext('2d').drawImage(surface,box.x*2,box.top*2,c.width,c.height,0,0,c.width,c.height)
     plots.push({page:i,id:'img'+Date.now()+'_'+i+'_'+j,caption:figureTitle(box,data.items,view.height)||'第 '+i+' 页 · 图 '+(j+1),data:c.toDataURL()})
    }
   }catch{ /* Text remains available for pages that cannot render. */ }
  }
  if(active!==doc)return
  const result=scanPages(blocks)
  assetSource=filename;graded=result.graded;candidateTables=result.tables;candidatePlots=plots;scanRows=blocks
  $('raw').value=result.passages.map(p=>'【PDF 第 '+p.page+' 页】\n'+p.text).join('\n')
  if(!$('raw').value) $('raw').value=blocks.map(p=>'【PDF 第 '+p.page+' 页】\n'+p.items.map(t=>t.str).join('')).join('\n')
  $('error').textContent='识别 '+result.tables.length+' 张数值表和 '+plots.length+' 张候选图。请在「策划选页」中核对。'
 }catch(e){$('error').textContent=e.message}finally{control.disabled=$('usePlan').disabled=false}
}
$('copy').onclick=()=>save($('raw').value,'excerpt.txt')
$('use').onclick=()=>{
 let out=[]
 for(const chunk of $('raw').value.split(/(?=【PDF 第 \d+ 页】)/)){
 const tag=chunk.match(/^【(.*?)】/)?.[1]||'原文'
 let chars=Array.from(chunk.replace(/^【.*?】/,'').replace(/\s+/g,' ').trim())
 while(chars.length){
 let parts=[]
 for(let j=0;j<3&&chars.length;j++){
 let n=chars.slice(0,80).join('').search(/[。！？]/)
 parts.push('## 段落 '+(j+1)+'\n'+chars.splice(0,n<0?80:n+1).join(''))
 }
 out.push('# 论文摘录\n> '+tag+' · 原文节选\n'+parts.join('\n')+'\n@ '+filename.slice(0,60))
 }
 }
 if(out.length){replace(out.join('\n---\n'));$('modal').close()}
}
let assetSource='',graded=[],proposals=[],candidateTables=[],candidatePlots=[],plannerBusy=false,scanRows=[],pdfLib
const dialog=$('planner')
function node3(type,text){
 const n=document.createElement(type)
 if(text!==undefined)n.textContent=text
 return n
}
function showPlan(){if(!dialog.open)dialog.showModal()}
function action(text,fn){const b=node3('button',text);b.onclick=fn;return b}
function planState(msg){$('feedback').textContent=msg}
function displayProposals(){
 $('sheets').replaceChildren()
 $('bpRelease').hidden=!activeBudget
 $('reviewHint').textContent=proposals.length?'共 '+proposals.length+' 页。展开原文核对依据，编辑后请重新检查。':'先生成文字方案，或用已提取的表格制作数据页。'
 proposals.forEach((item,i)=>{
  const card=node3('div');card.className='sheet'
  const bar=node3('div');bar.className='row'
  const title=node3('strong',(i+1)+'　'+item.kind)
  const move=d=>{if(i+d<0||i+d>=proposals.length)return;proposals.splice(i+d,0,...proposals.splice(i,1));displayProposals()}
  bar.append(title,action('↑',()=>move(-1)),action('↓',()=>move(1)),action('删除',()=>{proposals.splice(i,1);displayProposals()}))
  if(candidatePlots.length>=2&&!item.md.includes('```mermaid')&&!/^\||^!\[|^\+ /m.test(item.md)&&(item.md.match(/^## /gm)||[]).length===2){
   bar.append(action('双图分栏',async()=>{
    if(plannerBusy)return
    const pics=candidatePlots.filter(f=>f.selected)
    if(pics.length!==2||pics.some(f=>!f.caption.trim()))return planState('请勾选两张图并核对图题。按素材区顺序对应两个小节。')
    let k=0
    const before=item.md
    const changed='<!-- paired -->\n'+before.replace(/^<!-- .*? -->\s*/gm,'').replace(/^## .+$/gm,line=>{
     const f=pics[k++];images.set(f.id,f.data)
     return line+'\n!['+f.caption.replace(/[\[\]\r\n]/g,'')+']('+f.id+')'
    })
    try{
     await post('/preview',packDraft(changed))
     if(item.md!==before||!proposals.includes(item)||plannerBusy)return
     item.md=changed;item.choices=[];item.refs.push(...pics.map(f=>'PDF 第 '+f.page+' 页 · '+f.caption))
     displayProposals();await verifyAll(false)
    }catch(e){planState(e.message)}
   }))
  }
  if(candidatePlots.length&&!item.md.includes('```mermaid')&&!item.md.includes('<!-- paired -->')&&!/^\|/m.test(item.md))bar.append(action('加入所选图',()=>{
   const pics=candidatePlots.filter(f=>f.selected)
   if(!pics.length||pics.some(f=>!f.caption.trim()))return planState('请先勾选图片并填写图题。')
   if(/^!\[/m.test(item.md))return planState('本页已有图片，先删除文稿中的图片引用即可重新选择。')
   for(const f of pics){
    images.set(f.id,f.data)
    item.md+='\n!['+f.caption.replace(/[\[\]\r\n]/g,'')+']('+f.id+')'
    item.refs.push('PDF 第 '+f.page+' 页 · '+f.caption)
   }
   displayProposals();verifyAll(false)
  }))
  const field=node3('textarea');field.value=item.md;field.setAttribute('aria-label','第 '+(i+1)+' 页文稿')
  const state=node3('div',item.check||'待排版检查');state.className='muted'
  field.oninput=()=>{item.suggestions=[];item.md=field.value;item.check='已编辑，请核实原文与数字';state.textContent=item.check;planState('')}
  const details=node3('details');details.append(node3('summary','查看来源与证据（'+item.refs.length+'）'))
  for(const ref of item.refs)details.append(node3('p',ref))
  card.append(bar)
  for(const r of item.media||[]){
   const attached=r.inserted&&item.md.includes(']('+r.id+')')
   const info=node3('div',r.hint+' · '+(attached?'原页 '+r.sourcePage+' · '+r.reason+(r.crop?' · 已裁白边':'')+' · 请核对刻度、单位和图例':r.inserted?'已移除':r.reason))
   info.className='muted'
   if(attached){
    const thumb=node3('img');thumb.src=images.get(r.id);thumb.alt=r.caption
    thumb.style.cssText='display:block;max-width:100%;max-height:170px;margin:6px 0'
    info.append(thumb,action('移除此图',()=>{
     if(plannerBusy)return
     if(item.md.includes('<!-- paired -->')){
      const old=item.md.split('\n').filter(line=>line.startsWith('![')&&!line.endsWith(']('+r.id+')'))
      item.md=item.md.split('\n').filter(line=>!line.startsWith('![')&&line!=='<!-- paired -->').concat(old).join('\n')
     }else item.md=item.md.split('\n').filter(line=>!(line.startsWith('![')&&line.endsWith(']('+r.id+')'))).join('\n')
     displayProposals();verifyAll(false)
    }))
   }
   card.append(info)
  }
  if(item.choices?.length){
   const current=item.choices.find(v=>v.md===item.md)
   const reason=node3('div',current?current.name+' · '+current.note:'已手动修改，请核对版式')
   reason.className='muted'
   const chooser=node3('div');chooser.className='row'
   for(const v of item.choices){
    const button=action(v.name,()=>{
     if(plannerBusy||!item.choices.some(c=>c.md===item.md))return
     item.md=v.md;item.suggestions=[];displayProposals();verifyAll(false)
    })
    button.title=v.note;button.disabled=current===v||!current
    chooser.append(button)
   }
   for(const e of item.skipped||[])details.append(node3('p','未采用 · '+e))
   card.append(reason,chooser)
   field.oninput=((original)=>()=>{original();item.choices=[];chooser.replaceChildren();reason.textContent='已编辑，保留手动布局'})(field.oninput)
  }
  card.append(field,state,details);
  for(const hit of item.suggestions||[]){
   const row=node3('div');row.className='muted'
   row.append(node3('p',hit.name+' · '+hit.page+' · 候选原句　'+hit.text),action('补入此句并复查',async()=>{
    if(plannerBusy||!proposals.includes(item))return
    if(item.material!==$('material').value||field.value!==item.md||!item.suggestions.includes(hit))return planState('材料或文稿有变，请重新检查。')
    const before=item.md
    try{
     const changed=addSentence(before,hit)
     const [trial]=JSON.parse(await post('/preview',packDraft(changed)))
     if(before!==item.md||!proposals.includes(item)||plannerBusy)return
     if(!trial)throw Error('预览失败')
     item.md=changed;item.refs.push('补充依据 · '+hit.page+'　'+hit.text)
     item.suggestions=[];displayProposals();await verifyAll(false)
    }catch(e){planState('未改动文稿。'+e.message)}
   }))
   card.append(row)
  }
$('sheets').append(card)
 })
}
function displayAssets(){
 $('gradePage').hidden=!graded.some(t=>scoreContrast(t))
 $('matTable').replaceChildren();$('thumbs').replaceChildren()
 $('assetsBox').hidden=!candidateTables.length&&!candidatePlots.length
 $('chartConclusion').value=$('chartLegend').value=''
 $('matTable').hidden=$('addEvidence').hidden=!candidateTables.length
 candidateTables.forEach((t,i)=>{const o=node3('option',t.title+' · P'+t.from+'–'+t.to);o.value=i;$('matTable').append(o)})
 $('matTable').onchange=()=>{
  const t=candidateTables[Number($('matTable').value)]
  $('tableInfo').textContent=t?'原始数字按列提取，请对照原页。可选两张相关原图。':'勾选一至两张原图，再到右侧目标页点击“加入所选图”。'
 }
 $('matTable').onchange()
 for(const f of candidatePlots){
  const card=node3('div');card.className='thumb'
  const thumb=node3('img');thumb.src=f.data;thumb.alt=f.caption
  const pick=node3('input');pick.type='checkbox';pick.checked=!!f.selected
  pick.onchange=()=>{
   if(pick.checked&&candidatePlots.filter(v=>v.selected).length>=2){pick.checked=false;$('planNotes').textContent='一页最多两张图。';return}
   f.selected=pick.checked
  }
  const name=node3('input');name.type='text';name.value=f.caption;name.oninput=()=>f.caption=name.value
  card.append(thumb,pick,node3('span',' PDF 第 '+f.page+' 页 · #'+f.id),name);$('thumbs').append(card)
 }
}
async function prepareFigure(data){
 const img=new Image();img.src=data;await img.decode()
 const w=img.naturalWidth,h=img.naturalHeight
 if(w*h>12000000)throw Error('原图超过 1200 万像素')
 const c=document.createElement('canvas')
 c.width=w;c.height=h
 const ctx=c.getContext('2d');ctx.drawImage(img,0,0)
 const crop=sourceCrop(ctx.getImageData(0,0,w,h).data,w,h)
 if(!crop)return {data,crop}
 c.width=crop.width;c.height=crop.height
 ctx.drawImage(img,-crop.x,-crop.y)
 return {data:c.toDataURL(),crop}
}
$('assetPack').onclick=()=>{
 try{
  const pack=JSON.stringify(sourcePack(candidatePlots))
  if(new Blob([pack]).size>48000000)throw Error('原图包超过 48 MB，请缩小 PDF 提取范围')
  save(pack,'figures.local.json')
 }catch(e){planState(e.message)}
}
$('assetIndex').onclick=()=>save(JSON.stringify(assetManifest(assetSource,candidateTables,candidatePlots,proposals),null,2),'assets.json')
function packDraft(md){
 const ids=new Set([...md.matchAll(/^!\[.+?\]\(([\w-]+)\)/gm)].map(m=>m[1]))
 return md+'\n'+[...ids].filter(id=>images.has(id)).map(id=>'\n['+id+']: '+images.get(id)).join('\n')
}
async function verifyAll(apply=false){
 if(plannerBusy)return
 if(!proposals.length){planState('请先加入至少一页。');return}
 plannerBusy=true
 const before=JSON.stringify(proposals)
 try{
  const ready=[]
  for(const [i,item] of proposals.entries()){
   try{
    if(/^---\s*$/m.test(item.md))throw Error('每个编辑框只放一页。')
    const fit=await fitPage(item.md,async text=>inspectDeck(await post('/preview',packDraft(text))))
    for(const v of fit){
     const p=v.page,summary=[v.fix,({parallel:'并列',cause:'因果',process:'流程',comparison:'数据对比',flow:'流程图'})[p.mode],...p.warnings,...p.regions.filter(r=>r.advice).map(r=>r.name+'占用 '+r.fill+'% · '+r.advice)].filter(Boolean)
     ready.push({...item,md:v.md,suggestions:item.material===$('material').value?additions(v.md,p.regions,sources(item.material)):[],check:summary.join(' · ')})
    }
   }catch(e){throw Error('第 '+(i+1)+' 页 · '+e.message)}
  }
  if(JSON.stringify(proposals)!==before)throw Error('方案已修改，请重新检查。')
  const split=ready.length!==proposals.length
  if(activeBudget&&(ready.length!==activeBudget.pages||ready.some((item,i)=>item.budgetPage!==i+1))){
   throw Error('试排后共 '+ready.length+' 页，章节顺序或页数与计划不符。请精简、重新策划或解除约束。')
  }
  proposals=ready;displayProposals()
  if(split){planState('已自动拆为 '+ready.length+' 页，请检查后再应用。');return}
  const combined=packDraft(ready.map(v=>v.md.trim()).join('\n---\n'))
  const snapshot=JSON.stringify(proposals)
  const notes=(await inspectDeck(await post('/preview',combined))).filter(p=>p.warnings.length||p.regions.some(r=>r.advice)).length
  if(snapshot!==JSON.stringify(proposals))throw Error('方案已修改，请重新检查')
  planState('排版检查完成，'+notes+' 页有排版建议。请核实原文含义与结论。')
  if(apply){replace(combined);dialog.close()}
 }catch(e){planState(e.message)}finally{plannerBusy=false}
}
async function jointPlan(){
 if(plannerBusy)return
 const material=$('material').value,list=sources(material),table=candidateTables[Number($('matTable').value)]
 if(!list.length&&!table)return planState('请先导入材料。')
 const input=()=>JSON.stringify([$('material').value,$('limit').value,$('matTable').value,$('chartLegend').value,$('chartConclusion').value,candidatePlots.map(f=>[f.id,f.caption,f.selected]),proposals])
 const before=input()
 const tryPage=async md=>inspectDeck(await post('/preview',packDraft(md)))
 const used=new Set(),next=[],excluded=new Set()
 const pageNumbers=arr=>[...new Set(arr.flatMap(s=>(s.page.match(/\d+/g)||[]).map(Number)))]
 const decorate=(item,res)=>({...item,md:res.pick.md,choices:res.valid,skipped:res.errors,check:'待核对'})
 plannerBusy=true
 try{
  planState('正在核对图题并试排…')
  for(const f of candidatePlots)images.set(f.id,f.data)
  const manual=candidatePlots.filter(f=>f.selected)
  if(manual.some(f=>!f.caption.trim()))throw Error('请填写勾选图片的图题')
  let dataPage
  if(table){
   const nearby=list.filter(s=>pageNumbers([s]).some(k=>k>=table.from-1&&k<=table.to+1))
   const context=evidenceContext(nearby)
   const matches=rankPictures(candidatePlots,table.title+' '+nearby.map(s=>s.text).join(' '),[table.from,table.to])
   const figs=manual.length?manual:matches.slice(0,2).map(m=>m.f)
   const reason=manual.length?'使用已勾选原图':matches.slice(0,2).map(m=>m.reason).join('、')
   const variants=[{md:evidencePage(table,[],'','',context),reason:'定量对比保留表格原值'}]
   if(figs.length)variants.push({md:evidencePage(table,figs,manual.length?$('chartConclusion').value:'',manual.length?$('chartLegend').value:'',context),reason,ids:figs.map(f=>f.id),bonus:manual.length?60:20})
   const result=await chooseVariant(variants,tryPage)
   if(!result.valid.length)throw Error('数据页无法排版。'+result.errors[0])
   for(const id of result.pick.ids||[])used.add(id)
   for(const g of context)for(const p of g.points)excluded.add(p.id)
   const refs=['PDF 第 '+table.from+'–'+table.to+' 页 · '+table.title,...table.rows.map(r=>r.join(' · ')),...context.flatMap(g=>g.points.map(p=>p.page+' · '+p.text))]
   dataPage=decorate({kind:'数据对比',material,refs},result)
  }
  const contrast=methodContrast(list,table)
  const remaining=list.filter(s=>!excluded.has(s.id)&&!(/^(?:布，|这表明|为直观展示)|提供了$/.test(s.text))&&!(table&&/MAE|RMSE|均方根误差|平均绝对误差/.test(s.text)&&/\d+\.\d+%/.test(s.text)))
  if(remaining.length&&(!table||remaining.length>1)){
   const drafts=validatePlan(contrast?[contrast]:localPlan(remaining,Math.min(Number($('limit').value),Math.max(1,Math.floor(remaining.length/6)))),list,Number($('limit').value))
   for(const p of drafts){
    const ids=[...new Set([...p.ids,...p.sections.flatMap(s=>s.points.flatMap(v=>v.ids))])]
    const original=ids.map(i=>list[i-1])
    const refs=original.map(s=>'['+s.id+'] '+s.page+'　'+s.text)
    let md=asMarkdown(p,list)
    if(contrast){
     const mae=table.rows.find(row=>/^(?:平均绝对误差|MAE)$/i.test(row[0]))
     const rmse=table.rows.find(row=>/^(?:均方根误差|RMSE)$/i.test(row[0]))
     if(mae&&rmse&&/[（(]%[）)]/.test(table.title)&&[...mae.slice(1),...rmse.slice(1)].every(v=>/^\d+(?:\.\d+)?$/.test(v))){
      const peaks=table.rows.find(row=>/^最大(?:绝对)?误差$/.test(row[0]))
      const values=peaks?.slice(1).map(Number)||[]
      md=md.split('\n').map(line=>{
       const j=table.rows[0].indexOf(line.slice(3))
       if(!line.startsWith('## ')||j<1)return line
       const val=values[j-1],rank=values.filter(n=>n<val).length+1
       const comparison=peaks&&values.every(Number.isFinite)?'\n- '+peaks[0]+'为 **'+peaks[j]+'%**，在三种方法中'+(values.filter(v=>val===v).length>1?'并列第 '+rank:['最低','居中','最高'][rank-1])+'。':''
       return line+'\n= MAE '+mae[j]+'% · RMSE '+rmse[j]+'%'+comparison
      }).join('\n')
      refs.push(table.title+' · 统一按最大误差升序排名',...table.rows.map(r=>r.join(' · ')))
      md+=' · 表格 PDF 第 '+table.from+'–'+table.to+' 页'
     }
    }
    const pool=candidatePlots.filter(f=>!used.has(f.id)&&!f.selected)
    const ranked=rankPictures(pool,original.map(s=>s.text).join(' '),pageNumbers(original))
    if(!table&&manual.length&&!next.length)ranked.unshift(...manual.map(f=>({f,reason:'使用已勾选原图'})))
    const variants=layoutOptions(md,ranked)
    if(!table&&manual.length&&!next.length){
     const base=variants[0].md
     variants.push({md:base+manual.map(f=>'\n!['+f.caption.replace(/[\[\]\r\n]/g,'')+']('+f.id+')').join('')+'\n@  · 配图 PDF 第 '+manual.map(f=>f.page).join('、')+' 页',reason:'已勾选原图',bonus:60,ids:manual.map(f=>f.id)})
    }
    const result=await chooseVariant(variants,tryPage)
    for(const id of result.pick.ids||[])used.add(id)
    next.push(decorate({kind:'联合策划',material,refs},result))
   }
  }
  if(dataPage)next.push(dataPage)
  if(input()!==before)throw Error('输入已变更，请重新策划')
  if(!next.length)throw Error('没有可用内容')
  activeBudget=null;proposals=next
  displayProposals()
  $('planNotes').textContent='共试排 '+next.reduce((n,v)=>n+v.choices.length+v.skipped.length,0)+' 种方案，采用 '+used.size+' 张原图。未配图的页面可手动选择。切换方案后请核对图题与数据。'
 }catch(e){planState(e.message+'。原方案已保留。');return}finally{plannerBusy=false}
 await verifyAll(false)
}
$('jointRun').onclick=jointPlan
$('gradePage').onclick=async()=>{
 if(plannerBusy)return
 const t=graded.find(t=>scoreContrast(t))
 if(!t)return
 const md=scoreContrast(t)
 if(proposals.some(p=>p.md===md))return planState('方案中已有此对照页。')
 proposals.push({kind:'分档对照',md,refs:[t.title+' · 第 '+t.page+' 页',...t.runs.map(r=>[r.name,r.level,...r.v].join(' · '))]})
 displayProposals();await verifyAll(false)
}
$('healthExample').onclick=async()=>replace(await get('/health'))


async function runPlan(){
 if(plannerBusy)return
 const sentences=sources($('material').value),max=Number($('limit').value)
 if(!sentences.length){planState('请先输入材料。');return}
 plannerBusy=true
 try{
  planState('正在生成分页方案…')
  for(const f of candidatePlots)images.set(f.id,f.data)
  const snapshot=()=>JSON.stringify([$('material').value,candidatePlots.map(f=>[f.id,f.caption,f.selected]),proposals])
  const before=snapshot()
  const generated=localPlan(sentences,max)
  if(JSON.stringify(sentences)!==JSON.stringify(sources($('material').value)))throw Error('材料已变化，请重新策划')
  const next=[],used=new Set()
  for(const p of validatePlan(generated,sentences,max)){
   const ids=[...new Set([...p.ids,...p.sections.flatMap(s=>s.points.flatMap(v=>v.ids))])]
   const refs=['结论依据：'+p.ids.join('、'),...p.sections.map(s=>s.heading+'：'+s.points.map(v=>v.ids.join('+')).join('、')),...ids.map(id=>'['+id+'] '+sentences[id-1].page+'　'+sentences[id-1].text)]
   if(before!==snapshot())throw Error('材料或方案已变化，请重新策划')
   const md=asMarkdown(p,sentences)
   const cited=ids.map(id=>sentences[id-1])
   const ranked=rankPictures(candidatePlots.filter(f=>!used.has(f.id)),cited.map(t=>t.text).join(' '),cited.flatMap(t=>String(t.page).match(/\d+/g)||[]).map(Number))
   planState('正在试排第 '+(next.length+1)+' 页…')
   const res=await decideLayout(md,ranked,async text=>inspectDeck(await post('/preview',packDraft(text))),null,'')
   for(const id of res.pick.ids||[])used.add(id)
   next.push({md:res.pick.md,choices:res.valid,skipped:res.errors,material:$('material').value,refs,kind:'原文摘录'})
  }
  if(before!==snapshot())throw Error('材料或方案已变化，请重新策划')
  activeBudget=null;proposals=[...next,...proposals.filter(p=>p.kind==='数据对比')]
  displayProposals();planState('已核对引用编号及数值。离线摘录中的省略号表示原句节选。')
 }catch(e){planState(e.message+'。原方案已保留。');return}finally{plannerBusy=false}
 await verifyAll(false)
}
$('planOpen').onclick=showPlan
$('planClose').onclick=()=>dialog.close()
$('readPdf').onclick=()=>{$('pdf').click()}
$('localRun').onclick=()=>runPlan()
$('verifyPlan').onclick=()=>verifyAll(false)
$('applyPlan').onclick=()=>verifyAll(true)
$('planSave').onclick=()=>save(JSON.stringify({material:$('material').value,pages:proposals},null,2),'review.json')
$('usePlan').onclick=()=>{
 if(!$('raw').value.trim()&&!scanRows.length){$('error').textContent='先提取选页';return}
 activeBudget=null;proposals=[];displayProposals();$('material').value=$('raw').value
 $('modal').close();showPlan();displayAssets();planState('请先核对选文和图片，再生成文字页或添加数据页。')
}
$('addEvidence').onclick=()=>{
 const t=candidateTables[Number($('matTable').value)]
 if(!t)return
 const figs=candidatePlots.filter(f=>f.selected)
 if(figs.some(f=>!f.caption.trim())){planState('请为每张图填写图题。');return}
 for(const f of figs)images.set(f.id,f.data)
 const context=evidenceContext(sources($('material').value))
 const md=evidencePage(t,figs,$('chartConclusion').value,$('chartLegend').value,context)
 proposals.push({md,material:$('material').value,kind:'数据对比',refs:['PDF 第 '+t.from+'–'+t.to+' 页',...t.rows.map(r=>r.join(' · ')),...context.flatMap(g=>g.points.map(p=>p.page+' · '+p.text)),...figs.map(f=>'PDF 第 '+f.page+' 页 · '+f.caption)]})
 displayProposals();verifyAll(false)
}
$('demoText').onclick=async()=>{
 const demo=JSON.parse(await get('/material'))
 assetSource='内置模拟材料';$('material').value=demo.text;graded=[];candidateTables=demo.tables
 const library=await get('/example')
 candidatePlots=[...library.matchAll(/^\[(car\d+)\]: (data:image\/png;base64,\S+)/gm)].map(m=>({id:m[1],data:m[2],page:3,caption:m[1]==='car1'?'车辆 1｜容量损失平稳增加':'车辆 3｜容量损失出现局部峰值',selected:true}))
 activeBudget=null;proposals=[];displayProposals();displayAssets()
 $('chartLegend').value='蓝色 Sample 为模拟样本，绿色 Model 为预测曲线。'
 $('chartConclusion').value='模型能跟踪两辆车的**长期衰减趋势**。模型**低估了车辆 3 在第 18 个月附近的峰值**，但捕捉到了随后的回落。'
 planState('已载入模拟材料、示例表 和两张预选曲线。图例及曲线结论来自已核对示例。')
}

await $('sample').onclick()

$('material').oninput=e=>{
 if(!e.target.value.trim()||e.inputType==='insertFromPaste'){
  graded=[];candidateTables=[];candidatePlots=[];displayAssets()
 }
 if(proposals.length)planState('材料已修改。当前方案保留了旧原文，请重新策划或逐页核对。')
}
function inspectRegions(){
 const p=pages[pos],list=$('zones')
 if(!p)return
 list.replaceChildren()
 const start=[0,...Array.from(edit.value.matchAll(/^---[ \t]*\r?$/gm),m=>m.index+m[0].length)]
 const base=start[pos],part=edit.value.slice(base,start[pos+1]??edit.value.length)
 p.regions.forEach(r=>{
  const row=node3('div');row.className='areaRow'
  const title=node3('strong',r.name)
  const value=node3('span',r.fill+'%')
  const bar=node3('meter');bar.min=0;bar.max=100;bar.value=r.fill
  const info=node3('span','最大纵向空白 '+r.blank+' 行 · '+r.points+' 条文字 · '+r.values+' 个数据格 · '+r.plots+' 幅图')
  const jump=action('定位文稿',()=>{
   let hit=0;const at=part.split('\n').findIndex(s=>s.trimStart().startsWith(r.target)&&hit++===(r.plotIndex||0))
   const offset=at<0?0:part.split('\n').slice(0,at).reduce((a,b)=>a+b.length+1,0)
   $('regionView').close();edit.focus()
   const end=part.indexOf('\n',offset)
   edit.setSelectionRange(base+offset,base+(end<0?part.length:end))
   edit.scrollTop=Math.max(0,(edit.value.slice(0,base+offset).split('\n').length-3)*parseFloat(getComputedStyle(edit).lineHeight))
  })
  row.append(title,bar,value,info,jump)
  if(r.advice){const hint=node3('div',r.advice);hint.className='areaHint';row.append(hint)}
  if(r.repeats.length||r.border!=null){
   const lines=node3('div');lines.className='auditInfo'
   lines.append(node3('strong','去重、扣除图外白边后约 '+r.distinct+'%'+(r.border!=null?'　图片白边约 '+r.border+'%':'')))
   for(const pair of r.repeats){
    lines.append(node3('p',pair.from+'　'+pair.first),node3('p','相似句　'+pair.again))
   }
   if(r.bounds&&r.border>=5){
    const button=action('预览裁边',()=>trimPreview(p,r,part,base,button).catch(e=>lines.append(node3('p',e.message))))
    lines.append(button)
   }
   row.append(lines)
  }
  list.append(row)
 })
 const detail=structureReview(p)
 if(detail.caseId)list.append(node3('p','设计案例 01 · 并列概念　'+detail.bars+' 个独立标题栏 · '+detail.alignedRows+' 行要点对齐'+(detail.formulaSize?' · 公式 '+detail.formulaSize+' pt':'')+' · 短尾行 '+detail.shortTails+' 处'))
 if(p.source)list.append(node3('p','文稿来源（不导出到幻灯片）　'+p.source))
 $('regionView').showModal()
}
$('regions').onclick=inspectRegions
$('regionClose').onclick=()=>$('regionView').close()

$('bulletStyle').onchange=()=>{
 const mark=$('bulletStyle').value
 $('bulletStyle').value=''
 if(!mark)return
 const start=edit.value.lastIndexOf('\n',edit.selectionStart-1)+1
 const e=edit.value.indexOf('\n',Math.max(edit.selectionStart,edit.selectionEnd-1)),end=e<0?edit.value.length:e
 const str=edit.value.slice(start,end).replace(/^(- )(?:[•◆▪■□✓➢·] +)?/gm,(_,prefix)=>prefix+(mark==='auto'?'':mark+' '))
 if(str===edit.value.slice(start,end)){$('status').textContent='选中以 - 开头的要点行后设置项目符号。';return}
 previous=edit.value;edit.setRangeText(str,start,end,'select');edit.focus();edit.oninput()
}

// Keep the outline editable independently of the published deck.
let activeBudget=null
$('bpRelease').onclick=()=>{activeBudget=null;displayProposals();planState('已解除草稿的篇幅约束，共享方案未变。')}
{
 const box=$('budget'),open=$('budgetOpen')
 let model,revision=0,result,dirty=false,loaded=false
 function options(el,labels){
  for(const [value,name] of Object.entries(labels)){
   const opt=node3('option',name);opt.value=value;el.append(opt)
  }
 }
 function status(s){$('bpStatus').textContent=s}
 function duration(s){return Math.floor(s/60)+' 分 '+String(s%60).padStart(2,'0')+' 秒'}
 function update(){
  model.minutes=Number($('bpMinutes').value)
  model.pages=$('bpTotal').value===''?null:Number($('bpTotal').value)
  model.goal=$('bpGoal').value;model.audience=$('bpAudience').value
  const list=$('bpOutline')
  list.replaceChildren();$('bpCount').textContent=$('bpTime').textContent=''
  const rows=[...$('bpRows').children]
  rows.forEach(el=>el.querySelector('span').textContent='待分配')
  try{
   result=planBudget(model)
   $('bpCount').textContent=result.pages+' 页 · 建议 '+result.recommended+' 页'
   $('bpTime').textContent=duration(result.seconds)
   result.chapters.forEach((c,i)=>{
    rows[i].querySelector('span').textContent=c.pages?c.pages+' 页 · '+duration(c.seconds):'不讲'
   })
   const short=result.warnings.filter(s=>s.includes('证据较短'))
   $('bpWarnings').textContent=[...(short.length?[short.length+' 页证据较短，可补图或合页']:[]),...result.warnings.filter(s=>!s.includes('证据较短')),...result.omitted.map(o=>o.name+' · '+o.reason)].join(' / ')
   for(const o of result.outline){
    const item=node3('article')
    item.append(node3('small',String(o.page).padStart(2,'0')+'　'+o.chapter+'　·　'+o.seconds+' 秒'),node3('h4',o.claim),node3('p',o.evidence||'待补证据'))
    for(const p of o.support)item.append(node3('p','＋ '+p.claim+'　'+(p.evidence||'待补证据')))
    for(const p of [o,...o.support]){
     if(p.figure)item.append(node3('small','原图建议 · '+p.figure))
    }
    if(o.reserve.length){
     const spare=node3('details')
     spare.append(node3('summary','备选观点 '+o.reserve.length+' 条 · 未放入草稿'))
     for(const p of o.reserve)spare.append(node3('p',p.claim+'　'+p.evidence))
     item.append(spare)
    }
    list.append(item)
   }
   if(result.backup.length){
    const drawer=node3('details')
    drawer.append(node3('summary','备用材料 · '+result.backup.length+' 项（不占正文页数）'))
    for(const p of result.backup)drawer.append(node3('p',p.chapter+' · '+p.reason+'　'+p.claim+'　'+p.evidence+(p.figure?' · '+p.figure:'')))
    list.prepend(drawer)
   }
  }catch(e){result=null;$('bpWarnings').textContent=e.message}
  for(const id of ['bpUse','bpSave','bpDownload'])$(id).disabled=!result||(id==='bpUse'&&result.gaps.length>0)
 }
 function changed(){dirty=true;status('方案有修改');update()}
 function renderRows(expanded=-1){
  const root=$('bpRows');root.replaceChildren()
  model.topics.forEach((t,i)=>{
   const row=node3('details'),heading=node3('summary'),label=node3('b'),line=node3('div')
   row.open=i===expanded;line.className='bpLine'
   const name=node3('input'),role=node3('select'),priority=node3('input'),lock=node3('input')
   for(const [field,title] of [[name,'章名'],[role,'类型'],[priority,'重要性'],[lock,'锁定页数']]){
    field.title=title;field.setAttribute('aria-label',title);line.append(field)
   }
   priority.type=lock.type='number';priority.min='1';priority.max='5';lock.min='0';lock.placeholder='自动'
   options(role,budgetRoles);role.value=t.role;name.value=t.name;priority.value=t.priority;lock.value=t.locked??''
   const describe=()=>{label.textContent=(i+1)+'　'+t.name;label.style.fontSize='inherit'}
   describe();heading.append(node3('span'),label)
   const points=node3('div')
   function editPoints(){
    points.replaceChildren()
    t.points.forEach((p,k)=>{
     const box=node3('div'),bar=node3('div'),meta=node3('div')
     box.className='bpPoint';bar.className='bpBar';meta.className='bpMeta'
     const field=(type,title,value)=>{
      const el=node3(type)
      el.title=el.placeholder=title;el.setAttribute('aria-label',title)
      el.value=value??''
      return el
     }
     const keep=field('select','材料取舍')
     options(keep,{auto:'自动',must:'必讲',backup:'备用'});keep.value=p.keep??'auto'
     const join=field('select','合并方式')
     options(join,{single:'独立观点',join:'并入上一项'});join.value=p.join?'join':'single'
     const claim=field('input','判断',p.claim),evidence=field('textarea','证据',p.evidence)
     const id=field('input','编号',p.id),needs=field('input','依赖编号，逗号分隔',p.needs?.join(','))
     const figure=field('input','原图位置或图号',p.figure)
     bar.append(node3('b',String(k+1)),keep,join,action('删除',()=>{
      if(!p.join&&t.points[k+1]?.join)t.points[k+1].join=false
      t.points.splice(k,1);editPoints();changed()
     }))
     meta.append(id,needs,figure);box.append(bar,claim,evidence,meta)
     box.oninput=()=>{
      p.claim=claim.value;p.evidence=evidence.value;p.keep=keep.value;p.join=join.value==='join'
      p.id=id.value.trim()||undefined;p.figure=figure.value.trim()||undefined
      p.needs=needs.value.split(/[,，\s]+/).filter(Boolean)
     }
     points.append(box)
    })
   }
   if(row.open)editPoints()
   row.ontoggle=()=>{if(row.open&&!points.childElementCount)editPoints()}
   const paste=node3('textarea')
   paste.placeholder='批量追加，每行填写 判断｜证据'
   paste.setAttribute('aria-label','批量追加观点')
   paste.hidden=true
   const batch=action('批量追加',()=>{
    if(paste.hidden){paste.hidden=false;paste.focus();batch.textContent='确认追加';return}
    for(const line of paste.value.split(/\r?\n/).filter(s=>s.trim())){
     const at=line.indexOf('｜')
     t.points.push({claim:at<0?line:line.slice(0,at),evidence:at<0?'':line.slice(at+1)})
    }
    paste.value='';paste.hidden=true;batch.textContent='批量追加';editPoints();changed()
   })
   const add=action('添加观点',()=>{
    t.points.push({claim:'',evidence:''});editPoints();changed()
    points.lastChild.querySelector('input').focus()
   })
   const actions=node3('nav')
   function move(offset){
    if(!offset){model.topics.splice(i,1)}
    else if(model.topics[i+offset]){model.topics.splice(i,1);model.topics.splice(i+offset,0,t)}
    renderRows(i+offset);changed()
   }
   actions.append(node3('p','重要性 '+t.priority+' / 5　·　'+(t.locked==null?'自动分配':'已锁定 '+t.locked+' 页')),action('上移',()=>move(-1)),action('下移',()=>move(1)),action('移除',()=>move(0)))
   row.oninput=()=>{
    t.name=name.value;t.role=role.value;t.priority=Number(priority.value);t.locked=lock.value===''?null:Number(lock.value)
    describe();actions.firstChild.textContent='重要性 '+t.priority+' / 5　·　'+(t.locked==null?'自动分配':'已锁定 '+t.locked+' 页');changed()
   }
   row.append(heading,line,node3('p','依赖编号须在前文定义。并入上一项的观点共同取舍。'),points,add,batch,paste,actions)
   root.append(row)
  })
 }
 function fill(spec){
  model=structuredClone(spec)
  $('bpMinutes').value=model.minutes;$('bpTotal').value=model.pages??''
  $('bpAudience').value=model.audience;$('bpGoal').value=model.goal
  renderRows();update()
 }
 async function readPlan(){
  if(dirty&&!confirm('读取共享方案将替换未保存的策划，继续吗？'))return
  try{
   const old=JSON.stringify(model),r=await open.syncPlan()
   if(old!==JSON.stringify(model))return status('读取期间发生编辑，请重新读取')
   loaded=true;revision=r.planRevision;$('bpVersion').textContent='P'+revision
   if(revision){fill(r.spec);dirty=false;status('已读取 P'+revision)}
   else status('项目暂无方案，当前为本地草稿')
  }catch(e){status(e.message)}
 }
 async function show(){
  if(!model){
   options($('bpAudience'),budgetAudiences);options($('bpGoal'),budgetGoals)
   fill(JSON.parse(await get('/budget-example')))
   status('示例 · 复核记录')
  }
  $('bpRead').hidden=$('bpSave').hidden=!open.syncPlan
  box.showModal()
  if(open.syncPlan&&!dirty&&(!loaded||open.planRevision!==revision))await readPlan()
 }
 open.onclick=$('bpInside').onclick=show
 $('bpClose').onclick=()=>box.close()
 $('bpSettings').oninput=changed
 $('bpRead').onclick=readPlan
 $('bpSave').onclick=async()=>{
  const current=result
  try{
   const data=await open.syncPlan({base:revision,spec:current.spec})
   loaded=true
   revision=data.planRevision;dirty=current!==result
   $('bpVersion').textContent='P'+revision
   status('已保存 P'+revision+(dirty?'，仍有新修改':''))
  }catch(e){status(e.message)}
 }
 $('bpAdd').onclick=()=>{
  model.topics.push({name:'新章节 '+(model.topics.length+1),role:'result',priority:3,points:[]})
  renderRows(model.topics.length-1);changed();$('bpRows').lastChild.querySelector('input').focus()
 }
 $('bpFile').onchange=async e=>{
  try{
   const raw=JSON.parse(await e.target.files[0].text())
   const next=planBudget(raw.spec??raw)
   if(!dirty||confirm('替换当前未保存方案？')){fill(next.spec);changed()}
  }catch(e){status(e.message)}finally{e.target.value=''}
 }
 $('bpDownload').onclick=()=>save(JSON.stringify(result,null,2),'plan.json')
 $('bpDemo').onclick=async()=>{
  if(dirty&&!confirm('替换当前未保存的策划？'))return
  try{
   const spec=JSON.parse(await get('/defense-example'))
   fill(spec);changed();status('答辩示例 · 模拟数据')
  }catch(e){status(e.message)}
 }
 $('bpExtract').onclick=()=>{
  try{
   const material=$('material').value.trim()
   if(!material){box.close();showPlan();planState('请先粘贴材料或导入 PDF，再点「篇幅策划」提取。');$('material').focus();return}
   if(dirty&&!confirm('用材料替换当前未保存的章节？'))return
   model.topics=extractTopics(material)
   renderRows(0);changed();status('按标题或段落提取，请核对判断与证据')
  }catch(e){status(e.message)}
 }
 $('bpUse').onclick=async()=>{
  if(plannerBusy)return status('材料正在试排，请稍候')
  try{
   const current=result,draft=budgetDraft(current)
   const pool=candidatePlots
   const pictures=$('bpPictures').checked
   let embedded
   if(pictures){
    plannerBusy=true
    try{
     embedded=await illustrateDraft(current,draft,pool.map(f=>({...f})),prepareFigure,async(md,count)=>{
      const deck=JSON.parse(await post('/preview',md))
      return deck.length===1&&deck[0].items.filter(a=>a.kind==='image').length===count
     },'auto'+Date.now()+'_')
    }finally{plannerBusy=false}
    if(current!==result||pool!==candidatePlots||!box.open||pictures!==$('bpPictures').checked)return status('方案已修改，请重新生成')
   }
   if(proposals.length&&!confirm('替换材料策划中的草稿？工作台原稿会保留。'))return
   for(const [id,data] of embedded?.assets||[])images.set(id,data)
   activeBudget=result;proposals=draft;displayProposals()
   box.close();showPlan();await verifyAll(false)
  }catch(e){status(e.message)}
 }
}

{
 const box=$('auditBox'),body=$('auditBody'),state=$('auditState'),apply=$('auditApply')
 let run=0
 $('auditClose').onclick=()=>box.close()
 box.onclose=()=>{run++;apply.onclick=null}
 $('auditOpen').onclick=async()=>{
  const id=++run,original=packed()
  body.replaceChildren();apply.disabled=true;apply.onclick=null
  state.textContent='正在检查全文并试排修订稿…';box.showModal()
  const active=()=>box.open&&id===run&&original===packed()
  try{
   const access=$('budgetOpen').syncPlan
   const plan=access?await access():null
   const check=async md=>JSON.parse(await post('/preview',md))
   const deck=await check(original)
   const report=await trialRevision(original,deck,plan?.planRevision?plan:null,check)
   if(!active())throw Error('文稿已更新，请关闭后重新检查')
   body.append(node3('p',deck.length+' 页 · '+(plan?.planRevision?'对照共享方案 P'+plan.planRevision:'未对照共享方案')+' · 按文字与版面检查，图片内容仍需核实。'))
   if(!report.before.length)body.append(node3('p','当前规则未发现问题。'))
   for(const [i,p] of deck.entries()){
    const issues=report.before.filter(x=>x.page===i+1)
    if(!issues.length)continue
    const row=node3('section')
    row.append(action('第 '+(i+1)+' 页　'+p.title,()=>{
     if(!active())return
     box.close();pos=i
     if(!$('export').disabled)show()
     const start=[...edit.value.matchAll(/^# /gm)][i]?.index
     if(start!==undefined){edit.focus();edit.setSelectionRange(start,start)}
    }))
    for(const issue of issues)row.append(node3('p','• '+issue.message))
    const change=report.changes.find(c=>c.page===i+1)
    if(change){
     const msg=node3('p','拟修订 · '+[...change.removed.map(t=>'删除重复项「'+t+'」'),change.cards?'改为并列卡片':''].filter(Boolean).join('，'))
     msg.className='improved';row.append(msg)
    }
    for(const skip of report.skipped.filter(s=>s.page===i+1))row.append(node3('p','保留原页 · '+skip.reason))
    body.append(row)
   }
   const blocked=report.after.some(x=>['page-count','dependency'].includes(x.code))
   state.textContent=report.before.length+' 项提示 · '+(blocked?'先核对方案冲突':report.changes.length?'试排后剩 '+report.after.length+' 项，应用后可撤回':'没有可自动应用的修订')
   apply.disabled=blocked||!report.changes.length
   apply.onclick=async()=>{
    apply.disabled=true
    try{
     if(access&&(await access()).planRevision!==plan.planRevision)throw Error('共享方案已更新，请重新审查')
     if(!active())throw Error('文稿已更新，请重新审查')
     box.close();replace(report.markdown)
    }catch(e){state.textContent=e.message}
   }
  }catch(e){if(run===id)state.textContent=e.message}
 }
}
if(typeof location!=='undefined'&&location.hostname==='127.0.0.1'&&location.protocol==='http:'){
 const {connect}=await import('./sync.js')
 await connect({$,getPage:()=>pos+1,read:packed,valid:()=>!$('export').disabled,save,
 busy:()=>!!document.querySelector('dialog[open]'),
 apply:md=>{
  const keep=pos
  const doc=splitTheme(md)
  previous=packed()
  selectTheme(doc.theme||'blue');edit.value=unpack(doc.body)
  pos=keep;clearTimeout(timer);preview()
 }})
}
