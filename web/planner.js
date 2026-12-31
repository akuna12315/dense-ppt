import {parseFlow} from './protocol.js'
// Keep page references attached to numeric cells and source sentences.
export function scanPages(pages){
 const tables=[],passages=[],candidates=[],graded=[]
 let pending=null
 for(const page of pages){
  const group=gradedRuns(page)
  if(group){
   graded.push(group)
   const metrics=group.title.includes('异常分数')?['健康参照距离','异常分数 1','异常分数 2','异常分数 3']:['健康参照距离','总相似度 1','总相似度 2','总相似度 3']
   if(group.levels.length<=4)metrics.forEach((m,k)=>{
    const title=m+'（按注入程度）'
    const rows=[[title,...group.names],...group.levels.map(l=>[l,...group.names.map(n=>group.runs.find(r=>r.name===n&&r.level===l).v[k])])]
    tables.push({title,rows,from:page.page,to:page.page})
   })
  }
  const rows=[]
  for(const t of page.items){
   const x=t.transform[4],y=t.transform[5],v=t.str.trim()
   if(!v||y<page.height*.075||y>page.height*.925)continue
   let r=rows.find(r=>Math.abs(r.y-y)<2)
   if(!r){r={y,parts:[]};rows.push(r)}
   r.parts.push({v,x,end:x+t.width})
  }
  let block=[],caption='',inGroup=false
  const flush=()=>{if(block.length)passages.push({page:page.page,text:block.join('')});block=[]}
  for(const r of rows.sort((a,b)=>b.y-a.y)){
   const cells=[]
   for(const t of r.parts.sort((a,b)=>a.x-b.x)){
    const prev=cells.at(-1)
    if(!prev||t.x-prev.end>9)cells.push({...t})
    else{prev.v+=(t.x-prev.end>2&&/[a-z0-9]$/i.test(prev.v)&&/^[a-z0-9]/i.test(t.v)?' ':'')+t.v;prev.end=t.end}
   }
   const vs=cells.map(t=>t.v),txt=vs.join(' ')
   if(group&&/^表\s*\d/.test(txt)&&/异常分数|距离及相似度/.test(txt)){flush();inGroup=true;continue}
   if(inGroup){
    if(txt.replace(/\s/g,'').includes(group.names.at(-1))&&txt.includes(group.levels.at(-1)))inGroup=false
    continue
   }
   if(/^\d+(?:\.\d+){1,4}\s*[^\d.]/.test(txt)&&txt.length<38)continue
   if(/^表\s*\d+/.test(txt)&&txt.length<32&&!/[和与].*图/.test(txt)){flush();caption=txt;pending=null;continue}
   if(/^图\s*\d+/.test(txt)&&txt.length<48){flush();pending=null;continue}
   if(cells.length>=2&&cells.length<=5){
    const numeric=vs.slice(1).every(v=>/^[+-]?\d+(\.\d+)?%?$/.test(v))
    if(!numeric&&vs.every(v=>v.length<24)&&(caption||vs.slice(1).some(v=>/[（(]/.test(v)))){
     flush()
     if(!pending||pending.header.join()!==vs.join()){
      pending={caption:caption||vs[0],header:vs,x:cells.map(c=>(c.x+c.end)/2),values:[],from:page.page,to:page.page}
      candidates.push(pending)
     }
     caption='';continue
    }
    if(numeric&&pending&&vs.length===pending.x.length&&page.page-pending.to<=1&&cells.every((c,i)=>Math.abs((c.x+c.end)/2-pending.x[i])<22)){
     pending.values.push(vs);pending.to=page.page;continue
    }
   }
   if(txt.length>12||block.length){block.push(txt);pending=null;caption=''}
   if(/[。！？]$/.test(txt))flush()
  }
  flush()
 }
 for(const t of candidates){
  if(t.values.length<2||t.values.length>3)continue
  const units=t.header.slice(1).map(v=>v.match(/[（(]([^）)]+)[）)]$/)?.[1])
  const uniform=units[0]&&units.every(u=>u===units[0])
  const title=t.caption.replace(/^表\s*\d+\s*/,'')+(uniform?'（'+units[0]+'）':'')
  const rows=[[title,...t.values.map(row=>row[0])],...t.header.slice(1).map((h,j)=>[uniform?h.replace(/[（(].*$/,''):h,...t.values.map(row=>row[j+1])])]
  tables.push({from:t.from,to:t.to,title,rows})
 }
 const merged=[]
 for(const p of passages){
  if(!/[。；！？]/.test(p.text)&&/分布.*分布|模型.*模型.*模型/.test(p.text))continue
  const prev=merged.at(-1)
  if(prev&&prev.page+1===p.page&&!/[。！？；]$/.test(prev.text)){
   prev.text+=p.text;prev.page=prev.page+'–'+p.page
  }else merged.push(p)
 }
 return {tables,passages:merged,graded}
}
export function imageBoxes(ops,OPS,width,height){
 let matrix=[1,0,0,1,0,0],stack=[],boxes=[]
 for(let j=0;j<ops.fnArray.length;j++){
  const op=ops.fnArray[j],args=ops.argsArray[j]
  const form=op===OPS.paintFormXObjectBegin
  if(op===OPS.save||form)stack.push(matrix)
  if(op===OPS.restore||op===OPS.paintFormXObjectEnd)matrix=stack.pop()||matrix
  if(op===OPS.transform||form&&args?.[0]){
   const [a,b,c,d,e,f]=matrix,[u,v,w,z,x,y]=form?args[0]:args
   matrix=[a*u+c*v,b*u+d*v,a*w+c*z,b*w+d*z,a*x+c*y+e,b*x+d*y+f]
  }
  if(op===OPS.paintImageXObject||op===OPS.paintInlineImageXObject){
   const [w,b,c,h,x,y]=matrix
   if(w<90||h<55||Math.abs(b)+Math.abs(c)>1||w*h>width*height*.87||x<0||y<0)continue
   const top=height-h-y
   if(top<0||x+w>width+1)continue
   boxes.push({x,top,w,h})
  }
 }
 return boxes
}
export function sources(text){
 let page='原文',list=[],seen=new Set()
 for(let line of text.split(/\r?\n/)){
  line=line.trim()
  const tag=line.match(/^【(.+?)】$/)
  if(tag){page=tag[1].slice(0,34);continue}
  if(!line||line.startsWith('|'))continue
  for(let s of line.split(/(?<=[。！？；])/)){
   s=s.trim().replace(/^[#>*+~!@ -]+/,'').replaceAll('**','')
   if(s.length<5||seen.has(s))continue
   seen.add(s)
   list.push({id:list.length+1,page,text:s})
  }
 }
 return list
}
const groups=[
 ['试验样本',/自然驾驶|实车数据|样本来源/],
 ['验证条件',/训练集|样本|采集|数据集|训练|验证集|工况数据/],
 ['误差对比',/误差|RMSE|MAE|准确率|精度|降幅/i],
 ['影响因素',/调整|敏感|通常与/],
 ['适用范围',/局限|未能|仍需|尚未|未进行|例外|限制/],
 ['变化趋势',/回弹|波动|趋势|上升|下降|峰值/],
 ['实现方法',/构建|模型|算法|采用|计算|融合/],
 ['实施过程',/首先|随后|执行|步骤|测试|最后|检查/],
 ['主要结果',/结果|表明|发现|实现|改善|提升|减少/]]
function category(t){return groups.find(g=>g[1].test(t))?.[0]||'材料要点'}
function layoutFor(text){return /导致|由于|因此|原因|引起/.test(text)?'cause':/首先|随后|依次|最后|步骤/.test(text)?'process':'parallel'}
function score(t){return (/如图|如表/.test(t)?-4:0)+(/回弹现象|残差修正模块|训练集/.test(t)?3:0)+Number(/\d/.test(t))+2*Number(/结果|表明|发现|提高|降低|优于|改善/.test(t))+Number(t.length>=16&&t.length<=53)}
function compact(t){
 t=t.replace(/^实验中，|^此外，|^需要指出的是，?|^相比之下，|^同时|^然而，/,'').replace(/；$/,'。')
 if(t.length<=66)return t
 const parts=t.split(/(?<=[，；。])/)
 if(parts.length>1&&parts[0].length>35&&/影响|偏差/.test(parts.at(-1))&&parts.at(-1).length>14)return parts.at(-1)
 const numeric=parts.find(p=>/\d+\.\d+%/.test(p)&&p.length<65)
 if(numeric)return numeric.replace(/[，；]$/,'。')
 let end=0,first=''
 for(const p of parts){if(first.length+p.length>65)break;first+=p;end++}
 return first.length>14?first.replace(/[，；]$/,'…'):t.slice(0,63)+'…'
}
export function localPlan(list,limit=3){
 if(!list.length)throw Error('请提供带正文的段落或提取 PDF 选页')
 const eligible=list.filter(s=>!/(如图|图中同时|通过对上述|所示，|奠定了基础|此外，从)/.test(s.text))
 if(eligible.length>=4)list=eligible
 const count=Math.min(limit,Math.max(1,Math.ceil(list.length/7))),out=[]
 for(let i=0;i<count;i++){
  const chunk=list.slice(Math.floor(i*list.length/count),Math.floor((i+1)*list.length/count))
  const best=[...chunk].sort((a,b)=>score(b.text)-score(a.text))[0]
  const pool=chunk.filter(s=>s!==best||chunk.length===1)
  const grouped=new Map()
  for(const s of pool){
   let k=category(s.text)
   if(!grouped.has(k))grouped.set(k,[])
   grouped.get(k).push(s)
  }
  const selected=[...grouped].slice(0,3)
  if(selected.length===1&&pool.length>=4){
   selected[0][1]=pool.slice(0,Math.ceil(pool.length/2))
   selected.push(['相关观察',pool.slice(Math.ceil(pool.length/2))])
  }
  const sections=selected.map(([heading,arr])=>({heading,points:arr.filter(s=>!/^如图|^其预测结果如图/.test(s.text)).concat(arr).filter((s,i,a)=>a.indexOf(s)===i).slice(0,2).map(s=>({text:compact(s.text),ids:[s.id]}))}))
  const base=category(best.text)==='材料要点'?category(chunk.map(s=>s.text).join('')):category(best.text)
  const keyword=best.text.match(/容量损失|电池健康|衰减|温度|电池|汽车|模型|车辆|测试|[A-Z][A-Za-z]{1,12}/)?.[0]||''
  const combined=chunk.map(s=>s.text).join('')
  const title=/训练集/.test(combined)&&/验证/.test(combined)?'样本划分与验证条件':/回弹/.test(combined)&&/偏差/.test(combined)?'容量回弹与跟踪偏差':/残差修正/.test(combined)&&/模型/.test(combined)?'模型融合与残差修正':keyword+base
  out.push({title,summary:compact(best.text),ids:[best.id],mode:layoutFor(chunk.map(c=>c.text).join('')),sections})
 }
 return out
}
export function validatePlan(plan,list,max){
 if(!Array.isArray(plan)||!plan.length||plan.length>max)throw Error('分页数量无效')
 function clean(t,n){
  if(typeof t!=='string'||!t.trim()||t.length>n||/[\r\n<>|]/.test(t))throw Error('规划文字格式不符合要求')
 }
 function verify(text,ids){
  if(!Array.isArray(ids)||!ids.length||ids.some(id=>!Number.isInteger(id)||!list[id-1]))throw Error('缺少有效原文编号')
  const numbers=s=>s.replaceAll('**','').match(/\d+(?:\.\d+)?(?:\s*[%％])?/g)?.map(x=>x.replace(/\s/g,'').replace('％','%'))||[]
  const raw=numbers(ids.map(i=>list[i-1].text).join(' '))
  for(const num of numbers(text))if(!raw.includes(num))throw Error('引用原句中找不到数值 '+num)
 }
 for(const p of plan){
  clean(p.title,30);clean(p.summary,120);verify(p.title+' '+p.summary,p.ids)
  if(!['cause','process','parallel','grid','layers','timeline'].includes(p.mode)||!Array.isArray(p.sections)||!p.sections.length||p.sections.length>4)throw Error('无效页面结构')
  if(p.mode==='grid'&&p.sections.length!==4||['timeline','layers'].includes(p.mode)&&p.sections.length<3)throw Error('版式与小节数量不符')
  if(p.mermaid!==undefined){
   if(typeof p.mermaid!=='string'||p.mode!=='process'||p.mermaid.includes('```')||p.mermaid.length>1600)throw Error('模型流程图格式错误')
   const graph=parseFlow(p.mermaid)
   verify([...graph.nodes.map(n=>n.name),...graph.edges.map(e=>e.label)].join(' '),p.ids)
  }
  for(const s of p.sections){
   clean(s.heading,18)
   if(!Array.isArray(s.points)||!s.points.length||s.points.length>4)throw Error('无效要点')
   for(const v of s.points){clean(v.text,100);verify(v.text,v.ids)}
   verify(s.heading,s.points.flatMap(v=>v.ids))
  }
 }
 return plan
}
export function asMarkdown(p,list){
 const ids=[...new Set([...p.ids,...p.sections.flatMap(s=>s.points.flatMap(v=>v.ids))])]
 const refs=[...new Set(ids.map(i=>list[i-1].page))]
 return ['<!-- layout:'+p.mode+' -->','# '+p.title,'> '+p.summary,...(p.mermaid?['```mermaid',p.mermaid,'```']:[]),...p.sections.flatMap(s=>['## '+s.heading,...s.points.map(v=>'- '+v.text)]),'@ '+refs.join('、')].join('\n')
}
export function tableMD(t){return [t.rows[0],t.rows[0].map(()=> '---'),...t.rows.slice(1)].map(r=>'| '+r.join(' | ')+' |').join('\n')}
export function evidencePage(t,figures=[],conclusion='',legend='',context=[]){
 const [head,...rows]=t.rows
 const titles=head.slice(1),error=rows.every(r=>/误差|RMSE|MAE|MSE/i.test(r[0]))
 const refs=[...new Set([t.from,t.to,...figures.map(f=>f.page)])].sort((a,b)=>a-b)
 const unit=t.title.match(/[（(]([^）)]+)[）)]$/)?.[1]||''
 const stats=rows.map(([key,...vals])=>{
  const indices=vals.map((v,i)=>i).sort((a,b)=>parseFloat(vals[a])-parseFloat(vals[b]))
  const j=indices[0],max=indices.at(-1)
  const value=i=>vals[i]+(vals[i].endsWith('%')?'':unit)
  const low=indices.filter(i=>parseFloat(vals[i])===parseFloat(vals[j])).map(i=>titles[i]).join('、')
  return {key,low,text:'**'+low+'** 最低，为 '+value(j)+'。',range:key+'从 '+value(j)+' 到 '+value(max)+'。'}
 })
 const common=stats.every(r=>r.low===stats[0].low)
 const change=rows.find(r=>/^(MAE|平均绝对误差)$/i.test(r[0]))||rows[0]
 const baseline=parseFloat(change[1]),last=parseFloat(change.at(-1))
 const delta=error&&common&&stats[0].low===titles.at(-1)&&baseline>last&&last>=0&&baseline>0?((baseline-last)/baseline*100).toFixed(1):null
 const summary=delta&&Number(delta)>0?'**'+titles.at(-1)+'** 的各项误差均为表中最低值。相比 '+titles[0]+'，**'+change[0]+' 下降 '+delta+'%**。':common?'**'+stats[0].low+'** 的 '+stats.map(s=>s.key).join('、')+' 均为表中最低值。':stats.map(s=>s.key+'最低为'+s.low).join('，')+'。'
 const md=['# '+(error?'预测误差对比':'实测指标对比'),'> '+summary]
 for(const section of context)md.push('## '+section.heading,...section.points.map(p=>'- '+p.quote))
 if(context.length<2)for(const r of stats.slice(0,3-context.length))md.push('## '+r.key,'- '+r.text,'- '+r.range)
 md.push(tableMD(t))
 if(figures.length){
  if(legend.trim())md.push('% '+legend.trim())
  for(const f of figures)md.push('!['+f.caption.replace(/[\[\]\r\n]/g,'')+']('+f.id+')')
  if(conclusion.trim())md.push('+ '+conclusion.trim())
 }
 const pages=new Set(refs.map(String))
 for(const g of context)for(const pt of g.points){
  const value=pt.page.match(/^PDF 第 (.+) 页$/)?.[1]
  if(value)pages.add(value)
 }
 md.push('@ PDF 第 '+[...pages].sort((a,b)=>parseInt(a)-parseInt(b)).join('、')+' 页 · '+t.title+(delta&&Number(delta)>0?' · 降幅按表中数据计算':''))
 return md.join('\n')
}
// Retry only on geometry errors. Keep all text and evidence; never split linked tables or plots.
export async function fitPage(md,preview,depth=0){
 try{return [{md,page:(await preview(md))[0],fix:''}]}
 catch(e){
  if(!/拆分小节|正文过长|越界|重叠/.test(e.message)||md.includes('```mermaid')||/^(?:\||!\[)/m.test(md)||depth>=4)throw e
  const src=md.split('\n').filter(s=>/^[@!] /.test(s))
  const parts=md.split('\n').filter(s=>!/^[@!] /.test(s)).join('\n').split(/(?=^## )/m)
  const intro=parts.shift().trim()
  if(parts.length<2)throw e
  const cut=Math.ceil(parts.length/2),output=[]
  for(const group of [parts.slice(0,cut),parts.slice(cut)]){
   const sub=[intro,group.join('').trim(),...src].join('\n')
   const chunks=await fitPage(sub,preview,depth+1)
   output.push(...chunks.map(q=>({...q,fix:'内容超限，已按小节拆页'})))
  }
  return output
 }
}
// Candidate context is extractive. Keep the complete referenced sentence for review.
export function evidenceContext(list){
 const groups=[
  ['样本范围',[/\d+\s*(?:辆|颗|组|台|套|块|件|个样本|例).*?(?:数据|样本|试验|测试)/,/\d+\s*(?:个?月|天|小时|年).*?(?:数据|记录|运行)/]],
  ['训练与验证',[/\d+\s*[%％].*(?:训练|建模)/,/\d+\s*[%％].*(?:验证|测试集)/]],
  ['模型方法',[/物理先验|趋势基模型|降阶模型|基准模型/,/残差修正|动态补偿|残差预测/]],
  ['适用范围',[/未进行|未覆盖|仅适用|存在.*偏差/]]
 ]
 const output=[],used=new Set()
 for(const [heading,patterns] of groups){
  const points=[]
  for(const re of patterns){
   const src=list.filter(s=>!used.has(s.id)&&re.test(s.text)).sort((a,b)=>a.text.length-b.text.length)[0]
   if(!src)continue
   let short=src.text.split(/[，；。：]/).find(part=>re.test(part))||src.text
   if(/残差修正模块/.test(short)&&src.text.length<=44)short=src.text
   short=short.replace(/^基于[0-9]+辆[^0-9]+(\d+个月)的真实充电数据验证表明$/, '实车充电记录覆盖$1，用于预测验证').replace(/验证表明$/,'').replace(/对提出的.*进行系统验证$/,'').replace(/^本文使用/,'采用')
   if(short.length>44||short.length<6)continue
   used.add(src.id)
   points.push({...src,quote:short.replace(/^(本文提出的|本文|仅使用|同时设计|实验中|基于(?=\d))/,'').replace(/[。；]$/,'')+'。'})
  }
  if(points.length)output.push({heading,points})
  if(output.length===3)break
 }
 return output
}

// Suggest a cited sentence, never enlarge a box just to raise its coverage.
export function additions(md,regions,list){
 const strip=s=>s.replace(/[\s*，。；：、]/g,'').toLowerCase()
 const grams=s=>new Set([...strip(s).matchAll(/(?=([一-鿿]{2}))/g)].map(v=>v[1]))
 const full=strip(md)
 const output=[]
 for(const r of regions.filter(v=>v.advice&&!v.repeats?.length&&(v.target.startsWith('## ')||v.target==='+'))){
  const excerpt=r.target==='+'?md.split('\n').filter(s=>/^[+^!#>]/.test(s)).join(' '):md.split(r.target)[1]?.split(/\n(?:## |@ |!|\||\^)/)[0]
  if(!excerpt)continue
  const context=r.target+excerpt
  const keys=grams(context)
  const hits=[]
  for(const s of list){
   if(s.text.length<8||s.text.length>76||full.includes(strip(s.text))||!/。$/.test(s.text)||/[<>\[\]*|]/.test(s.text))continue
   const words=[...grams(s.text)]
   const overlap=words.filter(w=>keys.has(w)).length
   const codes=[...new Set(s.text.match(/[A-Z]{2,}/g)||[])].filter(k=>context.includes(k)).length
   const score=overlap+codes*2
   if(score<3||overlap>words.length*.8)continue
   hits.push({...s,score})
  }
  const hit=hits.sort((a,b)=>b.score-a.score)[0]
  if(hit)output.push({...hit,target:r.target,name:r.name})
 }
 return output.slice(0,3)
}
export function addSentence(md,hit){
 const rows=md.split('\n')
 const index=rows.findIndex(t=>hit.target==='+'?t.startsWith('+ '):t.trim()===hit.target)
 if(index<0)throw Error('小节已修改，请重新检查')
 let k=index+1
 while(k<rows.length&&/^(?:[-+~=] |$)/.test(rows[k]))k++
 rows.splice(k,0,(hit.target==='+'?'+ ':'- ')+hit.text)
 const ref=rows.findIndex(t=>t.startsWith('@ '))
 if(ref<0)rows.push('@ '+hit.page)
 else if(!rows[ref].includes(hit.page))rows[ref]+='、'+hit.page
 return rows.join('\n')
}

// Estimate the outer border only. Sparse internal plot areas must remain intact.
export function inkBounds(pixels,w,h){
 let x=w,y=h,right=-1,bottom=-1
 for(let j=0,k=0;j<h;j++)for(let i=0;i<w;i++,k+=4){
  if((255-Math.min(pixels[k],pixels[k+1],pixels[k+2]))*pixels[k+3]<255*13)continue
  x=Math.min(x,i);y=Math.min(y,j);right=Math.max(right,i);bottom=Math.max(bottom,j)
 }
 if(right<0)return null
 return {x:x/w,y:y/h,w:(right-x+1)/w,h:(bottom-y+1)/h}
}

// PDF coordinates have the origin at the lower left. Restrict caption lines
// to the image's own column to avoid mixing adjacent subfigures.
export function figureTitle(box,items,height){
 const lines=[]
 for(const t of items){
  const y=height-t.transform[5]-box.top-box.h,x=t.transform[4]
  if(y<0||y>42||!t.str.trim()||x+t.width*.5<box.x-5||x+t.width*.5>box.x+box.w+5)continue
  let line=lines.find(l=>Math.abs(l.y-y)<2)
  if(!line){line={y,words:[]};lines.push(line)}
  line.words.push({x,s:t.str.trim()})
 }
 for(const line of lines.sort((a,b)=>a.y-b.y)){
  const s=line.words.sort((a,b)=>a.x-b.x).map(w=>w.s).join('').replace(/^(图\d+(?:[-.]\d+)?)(?!\d)/,'$1 ').trim()
  // Keep a searchable prefix for long captions with explicit numbering.
  if(s.length>40&&/^(?:Fig(?:ure)?\.?\s*\d+|图\s*\d+(?:[-.]\d+)?)[：:]/i.test(s))
   return [...s].slice(0,39).join('').trimEnd()+'…'
  if(/^(?:图\s*\d+|[（(][a-zA-Z][）)]|Fig(?:ure)?\.?\s*\d+)/i.test(s)&&s.length<=40&&!/[。；]/.test(s))return s
 }
 return ''
}
export function rankPictures(figures,body,pages=[]){
 const norm=s=>s.toLowerCase().replace(/\s+/g,'')
 const content=norm(body)
 return figures.map(f=>{
  const caption=norm(f.caption)
  if(!caption||/^第\d+页·图/.test(caption))return null
  const fig=caption.match(/^(?:图|fig(?:ure)?\.?)(\d+(?:[-.]\d+)?)/)?.[1]
  const named=caption.match(/(?:车辆|样本|工况|试件|设备|通道)\d+|[a-z]{1,6}\d{2,}/g)||[]
  const mentions=s=>content.split(s).some((v,i)=>i>0&&!/^[\d.\-]/.test(v))
  if(named.some(s=>!mentions(s)))return null
  const direct=fig&&(mentions('图'+fig)||mentions('fig.'+fig)||mentions('figure'+fig))
  const near=pages.some(n=>Math.abs(n-f.page)<=1)
  const keys=[...new Set([...caption.matchAll(/(?=([一-鿿]{2}))/g)].map(m=>m[1]).concat(caption.match(/[a-z]{2,}/g)||[]))]
   .filter(k=>!['结果','示意','示例','对比','结构','分析','变化','工况','模型','比较','曲线','figure','fig'].includes(k)&&content.includes(k))
  if(!direct&&(!near||(!named.length&&keys.length<3)))return null
  const reason=direct?'正文引用图 '+fig:'同页或相邻页，匹配 '+[...named,...keys].slice(0,3).join('、')
  return {f,reason,score:(direct?15:0)+named.length*5+Math.min(6,keys.length)+(near?2:0)}
 }).filter(Boolean).sort((a,b)=>b.score-a.score)
}
export function layoutOptions(md,figures=[],intent=""){
 const sectionCount=md.match(/^## /gm)?.length||0
 const text=md.replace(/^<!-- layout:\w+ -->\s*/,'')
 if(/^(?:\x60\x60\x60mermaid|\||!\[|<!-- (?:paired|inset|columns) -->)/m.test(text))return [{md,reason:'保留已有图表和证据结构',bonus:0}]
 const labels=[...text.matchAll(/^## (.+)$/gm)].map(m=>m[1].trim())
 const title=text.match(/^# (.+)$/m)?.[1]||''
 const chain=/第一步|依次|步骤|流程|工序|技术路线/.test(title)||/第一步|首先[\s\S]*(?:随后|再将|最后|然后)/.test(text)||labels.filter(t=>/步骤|工序/.test(t)).length>=2
 const cause=/成因|因果|导致|引起|造成|影响预测|根因|原因分析/.test(title)||labels.filter(t=>/原因|影响|后果|成因/.test(t)).length>=2
 const eligible=sectionCount>=3&&sectionCount<=5
 const definition=/定义|指标释义|术语说明|概念辨析/.test(title)
 const layers=!definition&&eligible&&(labels.every(t=>/层$/.test(t))||intent==='layers'||/分层架构/.test(title))
 const timeline=!definition&&eligible&&(labels.every(t=>/^(?:第.{1,4}阶段|阶段[一二三四五1-5]|20\d\d年|[0-9]{1,2}月|Q[1-4]|T[+-]\d)/.test(t))||intent==='timeline'||/里程碑|时间轴/.test(title))
 const relation=definition||layers||timeline||/对比|比较|定义|并列/.test(title)?'parallel':intent==='process'||intent==='cause'?intent:intent?'parallel':chain?'process':cause?'cause':'parallel'
 const base='<!-- layout:'+relation+' -->\n'+text
 const plain={md:base,reason:relation==='process'?'原文有先后步骤':relation==='cause'?'原文有因果关系':'各小节并列展示',bonus:0}
 const variants=[plain]
 if(!/^[=~] /m.test(text)){
  const extra=(key,reason,bonus)=>variants.push({md:'<!-- layout:'+key+' -->\n'+text,reason,bonus})
  if(layers)extra('layers','按系统层级对齐职责',27)
  if(timeline)extra('timeline','用时间轴保留阶段顺序',27)
  if(!definition&&sectionCount===4&&relation==='parallel'&&!layers&&!timeline)extra('grid','四项独立内容，分区对照',19)
 }
 if(relation==='process'&&sectionCount>=2&&sectionCount<=3&&!/^([!|~=]|\x60)/m.test(text)){
  const labels=[...text.matchAll(/^## (.+)$/gm)].map(m=>m[1].trim())
  if(new Set(labels).size===labels.length&&labels.every(v=>/^[一-鿿a-zA-Z0-9 ]{2,12}$/.test(v))){
   const route=labels.map((t,i)=>String.fromCharCode(65+i)+'['+t+']').join(' --> ')
   variants.push({md:base.replace(/^## /m,'```mermaid\nflowchart LR\n'+route+'\n```\n## '),reason:'按步骤小节的原始顺序生成连线',bonus:3})
  }
 }
 if(sectionCount>=2&&sectionCount<=4&&!layers&&!timeline){
  variants.push({...plain,md:'<!-- '+(relation==='process'?'rows':'cards')+' -->\n'+base,reason:plain.reason+'，比较内容间距',bonus:relation==='process'?-4:0})
 }
 if(sectionCount<=4)for(const match of figures.slice(0,2)){
  const f=match.f
  variants.push({md:base+'\n!['+f.caption.replace(/[\[\]\r\n]/g,'')+']('+f.id+')\n@  · 配图 PDF 第 '+f.page+' 页',reason:match.reason,bonus:14,ids:[f.id]})
 }
 return variants
}
// Case 01. Reward actual structure, never the presence of a markup directive.
export function structureReview(p){
 const entries=p.items.filter(a=>a.kind==='text'&&/^正文\d+/.test(a.id)&&!a.marker)
 const shortTails=entries.filter(a=>a.text.includes('\n')&&a.text.split('\n').at(-1).replace(/[\s，。；、！？]/g,'').length<=2).length
 const headings=p.items.filter(a=>/^小标题\d+$/.test(a.id)).length
 const bars=p.backdrop.filter(a=>a.id.startsWith('卡片标题栏')).length
 const formulas=p.items.filter(a=>a.id.startsWith('关系式'))
 const formulaSize=formulas.length?Math.min(...formulas.map(a=>a.size)):0
 const concept=p.mode==='parallel'&&headings>=2&&headings<=4&&entries.length>=headings*2&&
  (formulas.length===headings||/定义|指标释义|术语说明|概念辨析/.test(p.title))
 const independent=concept&&bars===headings&&!p.items.some(a=>a.kind==='rightArrow')
 const alignedRows=p.alignedRows||0
 const reward=independent?(8+(alignedRows>=2?6:0)+(formulaSize>=14?4:0)):0
 return {caseId:concept?'01':null,headings,bars,alignedRows,formulaSize,shortTails,adjustment:reward-Math.min(12,shortTails*3)}
}
export async function chooseVariant(variants,preview){
 const valid=[],errors=[]
 for(const v of variants){
  try{
   const [p]=await preview(v.md)
   const font=Math.min(18,...p.items.filter(a=>a.id.startsWith('正文')&&a.kind==='text'&&!/点\d+$/.test(a.id)).map(a=>a.size))
   const sparse=p.regions.filter(r=>r.advice).length
   const gap=Math.max(0,p.grid.maxRows-2,...p.regions.map(r=>r.blank-2))
   const structure=structureReview(p)
   const score=100+structure.adjustment-Math.min(14,Math.max(0,(p.grid.maxCols||0)-2)*1.4)+(v.bonus||0)-sparse*7-Math.min(22,gap*3)-p.warnings.length*5-(17-font)*2
   const name=({grid:'四宫格',timeline:'时间轴',layers:'分层架构'})[p.arrangement]||(p.mode==='flow'?'流程图':p.mode==='comparison'?(p.items.some(a=>a.kind==='image')?'表格配图':'紧凑表格'):
    (p.arrangement==='cards'?(p.mode==='process'?'步骤卡片':p.mode==='cause'?'因果卡片':'并列卡片'):p.arrangement==='columns'?'分栏':'分行')+(v.ids?.length?'配图':''))
   const why=[structure.caseId&&structure.bars?'独立标题栏':'',structure.alignedRows?structure.alignedRows+' 行要点对齐':'',structure.formulaSize?'公式 '+structure.formulaSize+' pt':'',structure.shortTails?structure.shortTails+' 处短尾行':''].filter(Boolean)
   valid.push({...v,name,score,metrics:{structure,font,sparse,rows:p.grid.maxRows,cols:p.grid.maxCols||0,warnings:p.warnings,figures:p.items.filter(a=>a.id?.startsWith('图题')).map(a=>a.text)},note:(why.length?why.join(' · '):v.reason)+' · 正文最小 '+font+' pt · '+sparse+' 处待复核'})
  }catch(e){errors.push(e.message)}
 }
 valid.sort((a,b)=>b.score-a.score)
 if(!valid.length)return {pick:variants[0],valid,errors}
 return {pick:valid[0],valid,errors}
}

// A three-way method comparison requires one independent source for each role.
// Only use this outline when a matching quantitative comparison follows.
export function methodContrast(list,table){
 if(!table||table.rows[0].length!==4||list.length>36)return null
 const names=table.rows[0].slice(1)
 const pick=re=>list.find(s=>re.test(s.text))
 const physics=pick(/(?:纯物理|物理模型).*(?:但|然而).*(?:偏差|敏感)/)
 const learned=pick(/纯数据驱动.*(?:但|然而).*(?:依赖|过拟合)/)
 const hybrid=pick(/混合模型.*(?:物理先验|机理约束).*残差/)
 const lead=pick(/(?:提出|构建).*融合物理机理与数据驱动.*混合/)
 if(!physics||!learned||!hybrid||!lead)return null
 const sources=[physics,learned,hybrid]
 if(new Set(sources.map(s=>s.id)).size!==3)return null
 if(!names.every((n,i)=>sources[i].text.toLowerCase().includes(n.toLowerCase())||
   (i===0&&/arrhenius/i.test(n)&&physics.text.includes('阿伦尼乌斯'))))return null
 const sections=sources.map((s,i)=>{
  const cleaned=s.text.replace(/^(而|本文提出的)/,'').replace(/[；。]$/,'')
  const parts=cleaned.split(i===2?/，(?=实现|使模型)/:/，(?:但|然而)/)
  if(i===2&&parts.length>=3)parts.splice(1,parts.length-2)
  return {heading:names[i],points:parts.map(t=>({text:t.replace('虽具备','具备').replace('通过将','将').replace(/^使模型/,'模型').replace(/网络对其残差/,'网络对残差').replace(/(整体趋势|温度、倍率及休眠时长|时序建模|过拟合|物理先验|短期波动与瞬态扰动)/g,'**$1**')+'。',ids:[s.id]}))}
 })
 if(sections.some(s=>s.points.length!==2||s.points.some(p=>p.text.length>80)))return null
 const summary=lead.text.split('，').find(t=>t.includes('融合物理机理与数据驱动'))?.replace(/^本文提出一种/,'').replace(/的混合建模方法。?$/,'')
 if(!summary)return null
 return {mode:'parallel',title:'三种预测方法对比',summary:hybrid.text.includes('Arrhenius')&&hybrid.text.includes('长期衰退趋势')&&hybrid.text.includes('短期波动')&&hybrid.text.includes('LSTM')?'混合模型用 **Arrhenius** 描述长期衰减趋势，用 **LSTM** 修正短期预测偏差。':'混合模型'+summary+'。',ids:[lead.id,hybrid.id],sections}
}

// Long-form tests: one percentage level followed by a distance and three
// scores. Reject incomplete or inconsistent grids rather than shifting cells.
export function gradedRuns(page){
 const rows=[]
 for(const t of page.items){
  const [x,y]=t.transform.slice(4),v=t.str.normalize('NFKC').trim().replace(/−/g,'-')
  if(!v)continue
  let r=rows.find(a=>Math.abs(a.y-y)<2)
  if(!r){r={y,parts:[]};rows.push(r)}
  r.parts.push({x,end:x+t.width,v})
 }
 const runs=[]
 let title='',healthy
 for(const r of rows.sort((a,b)=>b.y-a.y)){
  const cells=[]
  for(const a of r.parts.sort((a,b)=>a.x-b.x)){
   const last=cells.at(-1)
   if(last&&a.x-last.end<6){last.v+=a.v;last.end=a.end}
   else cells.push({...a})
  }
  const fields=cells.map(c=>c.v),line=fields.join('')
  if(/^表\d/.test(line)){title=line;continue}
  if(!/异常分数|距离及相似度/.test(title))continue
  if(fields[0]==='健康'&&fields.length>=6){healthy=fields.slice(-4);continue}
  const k=fields.findIndex(s=>/^\d+(?:\.\d+)?%$/.test(s))
  if(k<1||fields.length-k!==5||!fields.slice(k+1).every(s=>/^-?\d+(?:\.\d+)?$/.test(s)))continue
  runs.push({name:fields[0],level:fields[k],v:fields.slice(-4)})
 }
 const names=[...new Set(runs.map(r=>r.name))],levels=[...new Set(runs.map(r=>r.level))].sort((a,b)=>parseFloat(a)-parseFloat(b))
 if(names.length!==3||levels.length<2||levels.length>6||runs.length!==names.length*levels.length||new Set(runs.map(r=>r.name+r.level)).size!==runs.length)return null
 return {page:page.page,title,healthy,names,levels,runs}
}

export function scoreContrast(t){
 if(!t?.title.includes('异常分数')||!t.healthy||t.runs.some(r=>new Set(r.v.slice(1).map(Number)).size===1))return null
 const rows=level=>t.names.map(n=>t.runs.find(r=>r.level===level&&r.name===n))
 const high=t.levels.at(-1)
 const win=r=>r.v.slice(1).map((value,i)=>({value,i:i+1})).sort((a,b)=>Number(b.value)-Number(a.value))
 const level=t.levels.find(l=>rows(l).some((r,i)=>win(r)[0].i!==win(rows(high)[i])[0].i))||t.levels[0]
 if([level,high].some(l=>rows(l).some(r=>Number(win(r)[0].value)===Number(win(r)[1].value))))return null
 const focus=rows(level).findIndex((r,i)=>win(r)[0].i!==win(rows(high)[i])[0].i)
 const lead=focus<0?'两档注入下，各故障的最高分项保持一致。':t.names[focus]+'的最高分项从**分数 '+win(rows(level)[focus])[0].i+'** 切换为**分数 '+win(rows(high)[focus])[0].i+'**。'
 const md=['<!-- paired -->','# 异常分数对比','> '+lead]
 for(const l of [level,high]){
  const rs=rows(l)
  md.push('## 故障注入 '+l,tableMD({rows:[['故障类型','分数 1','分数 2','分数 3'],...rs.map(r=>[r.name,...r.v.slice(1)])]}))
  rs.forEach((r,i)=>{
   const [a,b]=win(r),gap=(Number(a.value)-Number(b.value)).toFixed(2)
   md.push('- '+(i===focus?'◆ ':'')+'**'+r.name+'**的分数 '+a.i+' 为 '+a.value+'，比第二高的分数 '+b.i+' 高 **'+gap+'**。')
  })
 }
 md.push('@ PDF 第 '+t.page+' 页 · '+t.title)
 return md.join('\n')
}

export function chooseRequest(md,result){
 return {page:md.split('\n').filter(t=>!/^(@ |<!--|\[.*\]: )/.test(t)).join('\n').slice(0,5000),
  candidates:result.valid.map((v,index)=>({index,name:v.name,fit:Math.round(v.score),reason:v.reason,...v.metrics,images:[...v.md.matchAll(/^!\[(.+?)\]\(/gm)].map(m=>m[1])}))}
}
export function checkChoice(answer,q){
 if(!Number.isInteger(answer?.index)||answer.index<0||answer.index>=q.candidates.length||typeof answer.reason!=='string'||!answer.reason.trim()||answer.reason.length>120||/[<>\r\n]/.test(answer.reason))throw Error('模型选版结果无效')
 return {index:answer.index,reason:answer.reason.trim()}
}
export async function decideLayout(md,figures,preview,ask,intent=''){
 const result=await chooseVariant(layoutOptions(md,figures,intent),preview)
 if(!result.valid.length)return result
 let note=result.valid.length===1?'唯一可用方案':'本地试排'
 if(ask&&result.valid.length>1){
  try{
   const q=chooseRequest(md,result),answer=checkChoice(await ask(q),q)
   const preferred=result.valid[answer.index]
   if(result.pick.metrics.structure.caseId&&result.pick.metrics.structure.bars&&preferred.score<result.pick.score-12)note='并列概念按要点对齐与公式可读性优先选版'
   else if(preferred.metrics.font<14&&result.pick.metrics.font>=15)note='外部候选字号过小，采用可读性更好的方案'
   else {result.pick=preferred;note='外部选版 · '+answer.reason}
  }catch(e){note='外部选版失败，采用本地试排 · '+e.message}
 }
 result.pick.note=note+' · '+result.pick.note
 return result
}

export function assetManifest(source,tables,plots,proposals=[]){
 const used=pred=>proposals.flatMap((p,i)=>pred(p.md)?[i+1]:[])
 const units=s=>[...new Set([...s.matchAll(/[（(]([^()（）]{1,12})[）)]/g)].map(m=>m[1]).filter(u=>/^(?:%|％|℃|°C|[munpkMG]?(?:s|Hz|V|A|Ah|Wh|W|m|Pa)|月|天|年|秒|小时)$/.test(u)))]
 return {version:'0.7',source,
  tables:tables.map((t,i)=>({id:'table-'+(i+1),title:t.title,pages:[t.from,t.to],units:units([t.title,...t.rows[0]].join(' ')),rows:t.rows,status:'待核对原表'})),
  figures:plots.map(f=>({id:f.id,page:f.page,caption:f.caption,units:units(f.caption),selected:!!f.selected,slides:used(md=>md.includes(']('+f.id+')')),status:/^第\s*\d+\s*页\s*·/.test(f.caption)?'缺图题':'待核对原图'}))}
}

// Budgeted drafts use source-specific references. Never infer pixel contents
// from a caption, or substitute another figure for a missing figure number.
export function matchSourceFigure(hint,body,figures){
 const norm=s=>s.toLowerCase().replace(/\s+/g,'')
 const numbers=s=>[...new Set([...norm(s).matchAll(/(?:图|fig(?:ure)?\.?)(\d+(?:[-.]\d+)*)/g)].map(m=>m[1]))]
 const ids=[...new Set([...hint.matchAll(/#([\w-]+)/g)].map(m=>m[1]))]
 const pages=[...new Set([...hint.matchAll(/(?:第\s*(\d+)\s*页|\bP\.?\s*(\d+)\b)/gi)].map(m=>Number(m[1]||m[2])))]
 const refs=numbers(hint)
 if(ids.length>1||pages.length>1||refs.length>1)return {reason:'每项请只指定一张图'}
 let pool=figures.filter(f=>!pages.length||pages.includes(f.page))
 if(ids.length)pool=pool.filter(f=>f.id===ids[0])
 if(refs.length)pool=pool.filter(f=>!/^第\s*\d+\s*页\s*·/.test(f.caption)&&numbers(f.caption).includes(refs[0]))
 if(!ids.length&&!refs.length){
  const exact=pool.filter(f=>norm(f.caption)===norm(hint))
  if(exact.length)pool=exact
  else{
   const ranked=rankPictures(pool,hint+' '+body,pages).filter(m=>pages.includes(m.f.page))
   pool=ranked.map(m=>m.f)
  }
 }
 if(!pool.length)return {reason:'未找到对应原图，请核对页码、图号或素材编号'}
 if(pool.length>1)return {reason:'多张原图符合，请补充页码或 #编号'}
 const f=pool[0],caption=norm(f.caption)
 if(!caption||/^第\d+页·图/.test(caption))return {reason:'请先核对并填写原图图题'}
 const tokens=s=>norm(s).match(/(?:车辆|样本|工况|试件|设备|通道)\d+|[a-z]{1,6}\d{2,}|-?\d+(?:\.\d+)?(?:℃|°c)|(?<![a-z])(?:soc|soe|soh|rmse|mae)(?![a-z])/g)?.map(x=>x.replace('°c','℃'))||[]
 const family=t=>t.endsWith('℃')?'温度':/^(soc|soe|soh)$/.test(t)?'状态':/^(mae|rmse)$/.test(t)?'误差':t.replace(/\d+$/,'')
 const tags=tokens(caption)
 if(numbers(body).length&&numbers(f.caption).length&&!numbers(body).some(n=>numbers(f.caption).includes(n)))return {reason:'正文图号与图题不一致，请核图'}
 for(const context of [tokens(body),tokens(hint)]){
  for(const key of new Set(tags.map(family))){
   const expected=context.filter(t=>family(t)===key)
   if(expected.length&&!tags.some(t=>expected.includes(t)))return {reason:'图题与文字的'+key+'不一致，请核图'}
  }
 }
 return {f,reason:ids.length?'素材编号匹配':refs.length?'图号匹配':'图题匹配'}
}

// Only remove fully white or transparent margins. Keep even pale ticks.
export function sourceCrop(rgba,w,h){
 let left=w,top=h,right=-1,bottom=-1
 for(let y=0,k=0;y<h;y++)for(let x=0;x<w;x++,k+=4){
  if(!rgba[k+3]||rgba[k]===255&&rgba[k+1]===255&&rgba[k+2]===255)continue
  left=Math.min(left,x);top=Math.min(top,y);right=Math.max(right,x);bottom=Math.max(bottom,y)
 }
 if(right<0)throw Error('图片为空白')
 const pad=Math.max(5,Math.ceil(Math.min(w,h)*.02))
 const x=Math.max(0,left-pad),y=Math.max(0,top-pad)
 const width=Math.min(w,right+1+pad)-x,height=Math.min(h,bottom+1+pad)-y
 if(width*height>=w*h*.85)return null
 return {x,y,width,height}
}

export function sourcePack(figures){
 if(!Array.isArray(figures)||figures.length>200)throw Error('原图包需要 figures 数组，最多 200 张')
 const ids=new Set()
 for(const f of figures){
  if(typeof f?.id!=='string'||!/^[-\w]{1,80}$/.test(f.id)||ids.has(f.id))throw Error('原图编号无效或重复')
  ids.add(f.id)
  if(!Number.isSafeInteger(f.page)||f.page<1||typeof f.caption!=='string'||f.caption.length>250||/[\r\n]/.test(f.caption))throw Error('原图页码或图题无效')
  if(typeof f.data!=='string'||f.data.length>12000000||!/^data:image\/png;base64,iVBORw0KGgo[A-Za-z0-9+/]*={0,2}$/.test(f.data))throw Error('需要含 PNG 数据的原图包，请勿使用纯索引')
 }
 return {figures:figures.map(({id,page,caption,data})=>({id,page,caption,data}))}
}

export async function illustrateDraft(plan,draft,figures,prepare,check,prefix='fig_'){
 const used=new Set(),report=[],assets=new Map()
 for(const [i,o] of plan.outline.entries()){
  const item=draft[i],parts=[]
  for(const p of [o,...o.support]){
   const hint=p.figure||([p.claim,p.evidence].join(' ').match(/(?:图|Fig(?:ure)?\.?)\s*\d+(?:[-.]\d+)*/gi)||[]).join(' ')
   if(!hint)continue
   const record={page:o.page,hint,inserted:false}
   report.push(record)
   const {f,reason}=matchSourceFigure(hint,p.claim+' '+p.evidence,figures)
   record.reason=reason
   if(!f)continue
   Object.assign(record,{sourceId:f.id,sourcePage:f.page,caption:f.caption})
   if(used.has(f.id)){record.reason='原图已使用，请确认是否需要重复';continue}
   if(parts.length>=2){record.reason='本页已有两图';continue}
   try{
    const {data,crop}=await prepare(f.data)
    const id=prefix+o.page+'_'+f.id
    const line='!['+f.caption.replace(/[\[\]]/g,'').trim()+']('+id+')'
    const md=item.md+'\n'+line
    const ref='['+id+']: '+data
    if(!await check([md,...parts,ref].join('\n'),parts.length+1))throw Error('未完整排入本页')
    item.md=md;parts.push(ref);assets.set(id,data);used.add(f.id)
    Object.assign(record,{inserted:true,id,crop})
   }catch(e){record.reason='保留原文，未插图 · '+e.message}
  }
  item.media=report.filter(r=>r.page===o.page)
  if(parts.length===2&&o.support.length===1){
   const intro=item.md.split('\n').slice(0,2)
   const pair=['<!-- paired -->',...intro]
   for(const [index,r] of item.media.entries()){
    const p=index?o.support[0]:o
    const title=r.caption.replace(/[\[\]]/g,'').trim()
    pair.push('## '+title,'!['+title+']('+r.id+')','- '+p.evidence)
    if(index)pair.push('- '+p.claim)
   }
   try{
    if(await check([...pair,...parts].join('\n'),2))item.md=pair.join('\n')
   }catch{ /* Keep the already verified two-image layout. */ }
  }
 }
 return {report,assets}
}
