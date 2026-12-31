// Geometry helpers for host-authored diagrams. All distances are local to a drawing.
// Inputs are data, not external code. Output is ordinary 0.7.3 JSON.
export const navy='173C63',blue='1767A1',teal='087F80',orange='C0551B',grey='55718C',rule='C7D9E8',pale='EEF5FA',white='FFFFFF'
export function pen(w,h){
 const d={size:[w,h],marks:[]}
 const put=(...args)=>{d.marks.push(args)}
 const box=(x,y,width,height,fill=pale,stroke='none',line=1)=>put('rect',x,y,width,height,fill,stroke,line)
 const dot=(x,y,r,fill=blue,stroke='none',line=1)=>put('ellipse',x-r,y-r,2*r,2*r,fill,stroke,line)
 const label=(x,y,text,size=15,color=navy)=>put('label',x,y,String(text),size,color)
 const line=(pts,color=blue,width=2,type='line')=>put(type,pts,color,width)
 const arrow=(pts,color=blue,width=2)=>line(pts,color,width,'arrow')
 const poly=(pts,fill,stroke='none',width=1)=>put('poly',pts,fill,stroke,width)
 const band=(x,y,w,text,c=navy)=>{box(x,y,w,27,c);label(x+w/2,y+13.5,text,15,white)}
 return {d,box,dot,label,line,arrow,poly,band,put}
}
// A true numeric abscissa, including irregular sampling. No smoothing or extrapolation.
export function trace(p,[x,y,w,h],xs,series,ticks){
 const lo=ticks[0],hi=ticks.at(-1)
 for(const a of [xs,ticks])if(a.length<2||a.some((v,i)=>!Number.isFinite(v)||i&&v<=a[i-1]))throw Error('坐标必须严格递增')
 const X=v=>x+w*(v-xs[0])/(xs.at(-1)-xs[0]),Y=v=>y+h*(hi-v)/(hi-lo)
 for(const v of ticks){p.line([[x,Y(v)],[x+w,Y(v)]],rule,1);p.label(x-24,Y(v),v,13,grey)}
 for(const v of xs)p.label(X(v),y+h+14,v,13,grey)
 p.line([[x,y],[x,y+h],[x+w,y+h]],grey,1)
 for(const [color,values] of series){
  if(values.length!==xs.length||values.some(v=>!Number.isFinite(v)||v<lo||v>hi))throw Error('曲线与坐标范围不一致')
  const pts=values.map((v,i)=>[X(xs[i]),Y(v)])
  p.line(pts,color,2.6)
  for(const [a,b] of pts)p.dot(a,b,3.5,color,white,.8)
 }
}
export function matrix(p,[x,y,w,h],values,range,palette,show=true){
 const [lo,hi]=range,dx=w/values[0].length,dy=h/values.length
 if(!(hi>lo)||!palette.length||!Number.isFinite(dx)||dx<2||dy<2)throw Error('矩阵范围或尺寸错误')
 values.forEach((row,i)=>{
  if(row.length!==values[0].length)throw Error('矩阵列数不一致')
  row.forEach((v,j)=>{
   if(!Number.isFinite(v)||v<lo||v>hi)throw Error('热图值越界')
   const k=Math.min(palette.length-1,Math.floor((v-lo)*palette.length/(hi-lo)))
   p.box(x+j*dx,y+i*dy,dx-1,dy-1,palette[k])
   if(show)p.label(x+(j+.5)*dx,y+(i+.5)*dy,v,14,k>=palette.length*.6?white:navy)
  })
 })
}
