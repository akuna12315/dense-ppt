import fs from 'node:fs'
import path from 'node:path'

// Never render untrusted URLs. Grid copies are for visual inspection only.
export async function guide(input,out,selection){
 const {figures}=JSON.parse(fs.readFileSync(input,'utf8').replace(/^\uFEFF/,''))
 if(!Array.isArray(figures)||!figures.length||figures.length>200)throw Error('需要 1–200 幅图的图包')
 const ids=selection?selection.split(','):figures.map(f=>f.id)
 if(new Set(ids).size!==ids.length)throw Error('图号重复')
 const images=ids.map(id=>{
  const matches=figures.filter(f=>f.id===id)
  if(!id||matches.length!==1)throw Error('图号不存在或不唯一 '+id)
  const f=matches[0]
  if(typeof f.data!=='string'||f.data.length>12000000||!/^data:image\/png;base64,[a-z0-9+/]+=*$/i.test(f.data))throw Error('仅接受 PDF 提取的 PNG 或 PNG 图包 '+id)
  const b=Buffer.from(f.data.slice(f.data.indexOf(',')+1),'base64')
  if(b.length<33||b.subarray(0,8).toString('hex')!=='89504e470d0a1a0a'||b.readUInt32BE(16)*b.readUInt32BE(20)>16000000)throw Error('无效或过大 PNG '+id)
  return {f,b}
 })
 const {createCanvas,loadImage}=await import('@napi-rs/canvas')
 fs.mkdirSync(out)
 const index=[]
 for(const {f,b} of images){
  const im=await loadImage(b)
  const scale=Math.min(3,1240/Math.max(im.width,im.height))
  const w=Math.round(im.width*scale),h=Math.round(im.height*scale)
  const canvas=createCanvas(w+80,h+60),ctx=canvas.getContext('2d')
  ctx.fillStyle='#10253e'
  ctx.fillRect(0,0,w+80,h+60)
  ctx.translate(40,30)
  ctx.drawImage(im,0,0,w,h)
  ctx.font='bold 14px Arial'
  ctx.textAlign='center'
  ctx.textBaseline='middle'
  for(const vertical of [true,false]){
   const length=vertical?w:h
   for(let i=0;i<=100;i+=length<340?20:10){
    const p=Math.round(i*length/100)
    ctx.fillStyle='#ffffff'
    for(const edge of [-16,(vertical?h:w)+16])ctx.fillText(String(i),vertical?p:edge,vertical?edge:p)
    if(i===0||i===100)continue
    ctx.beginPath()
    ctx.moveTo(vertical?p:0,vertical?0:p)
    ctx.lineTo(vertical?p:w,vertical?h:p)
    ctx.setLineDash([4,5])
    for(const [color,line] of [['#08213588',2],['#55f5ffcc',1]]){
     ctx.lineWidth=line
     ctx.strokeStyle=color
     ctx.stroke()
    }
   }
  }
  const stem=String(index.length+1).padStart(3,'0')
  const item={id:f.id,page:f.page,caption:f.caption,width:im.width,height:im.height,original:stem+'.png',guide:stem+'-grid.png'}
  if(Array.isArray(f.panels))item.panels=f.panels.map(({id,rect})=>({id,rect}))
  fs.writeFileSync(path.join(out,item.original),b,{flag:'wx'})
  fs.writeFileSync(path.join(out,item.guide),canvas.toBuffer('image/png'),{flag:'wx'})
  index.push(item)
 }
 fs.writeFileSync(path.join(out,'index.json'),JSON.stringify(index,null,2),{flag:'wx'})
 return {ok:true,out,count:index.length,index:'index.json'}
}
