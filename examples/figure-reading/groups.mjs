// Retain the Dense-PPT shapes unchanged and group them in slide coordinates.
// The include rules target only the annotated layouts in this specimen.
const specs={
 2:[
  ['图1与六个定位框',/^(论文图1完整图|面板[0-5]边[0-3])$/,25],
  ['直方图位置',/^定位图0格[0-5]$/,6],
  ['联合分布位置',/^定位图1格[0-5]$/,6],
  ['同行比较位置',/^定位图2格[0-5]$/,6]
 ],
 3:[
  ['同列对照与局部放大',/^(原图第一列前两格|第一列共用横轴|定位框[12]-[0-3]|局部引线[12]|框内原图放大[12]|细节框[12]-[0-3])$/,22]
 ],
 4:[
  ['同行对比和零刻度',/^(最下行前两格|零刻度标记[0-2])$/,4]
 ]
}
export function groupExhibits(xml,n,mode){
 const rules=mode==='brief'?[specs[2][0]]:specs[n]
 if(!rules)return xml
 if(xml.includes('<p:grpSp>'))throw Error('Group only freshly rendered slides')
 const tags=/<p:(sp|pic)>[\s\S]*?<\/p:\1>/g
 const all=[...xml.matchAll(tags)].map(m=>{
  const id=m[0].match(/<p:cNvPr [^>]*name="([^"]+)"/)?.[1]
  const bounds=m[0].match(/<a:off x="(-?\d+)" y="(-?\d+)"\/>\s*<a:ext cx="(\d+)" cy="(\d+)"\/>/)
  if(!id||!bounds)throw Error('Missing geometry: '+id)
  const [x,y,w,h]=bounds.slice(1).map(Number)
  return {id,x,y,r:x+w,b:y+h,body:m[0],pos:m.index}
 })
 let seq=Math.max(...[...xml.matchAll(/<p:cNvPr id="(\d+)"/g)].map(m=>Number(m[1])))+1
 const swap=new Map()
 for(const [title,pattern,count] of rules){
  const chosen=all.filter(a=>pattern.test(a.id))
  if(chosen.length!==count)throw Error('Unexpected members of '+title)
  for(const e of chosen){
   if(swap.has(e.pos))throw Error('Member in multiple groups')
   swap.set(e.pos,'')
  }
  const x=Math.min(...chosen.map(a=>a.x)),y=Math.min(...chosen.map(a=>a.y))
  const w=Math.max(...chosen.map(a=>a.r))-x,h=Math.max(...chosen.map(a=>a.b))-y
  const off=' x="'+x+'" y="'+y+'"/>',ext=' cx="'+w+'" cy="'+h+'"/>'
  const transform='<a:xfrm><a:off'+off+'<a:ext'+ext+'<a:chOff'+off+'<a:chExt'+ext+'</a:xfrm>'
  swap.set(chosen[0].pos,'<p:grpSp><p:nvGrpSpPr><p:cNvPr id="'+seq+++'" name="'+title+'"/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr>'+transform+'</p:grpSpPr>'+chosen.map(a=>a.body).join('')+'</p:grpSp>')
 }
 return xml.replace(tags,(m,tag,pos)=>swap.get(pos)??m)
}
