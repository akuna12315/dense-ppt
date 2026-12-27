// Local text and bitmap extraction for a host agent. No network or model.
import fs from 'node:fs'
import path from 'node:path'
import {createRequire} from 'node:module'
import {imageBoxes,figureTitle} from './web/planner.js'

export async function extractPdf(input:string,out:string,selection=''){
 if(!input||!out)throw Error('需要 extract 原文.pdf --out 新目录，可加 --figures 3,5,8')
 if(fs.existsSync(out))throw Error('输出目录已存在，请指定新目录')
 if(selection&&!/^[1-9]\d*(,[1-9]\d*)*$/.test(selection))throw Error('原图页码用英文逗号分隔')
 const selected=new Set(selection?selection.split(',').map(Number):[])
 const pdf=await import('pdfjs-dist/legacy/build/pdf.mjs')
 const root=path.dirname(createRequire(import.meta.url).resolve('pdfjs-dist/package.json'))
 const resource=(name:string)=>path.join(root,name)+path.sep
 const task=pdf.getDocument({data:new Uint8Array(fs.readFileSync(input)),isEvalSupported:false,verbosity:0,
  cMapUrl:resource('cmaps'),cMapPacked:true,standardFontDataUrl:resource('standard_fonts'),wasmUrl:resource('wasm')})
 const pages=[],figures=[],warnings=[],empty=[]
 let bytes=0
 try{
  const doc=await task.promise
  if([...selected].some(n=>n>doc.numPages))throw Error('原图页码超出文档范围')
  for(let page=1;page<=doc.numPages;page++){
   const p=await doc.getPage(page)
   try{
    const view=p.getViewport({scale:1}),content=await p.getTextContent()
    const items=content.items.filter(t=>'str' in t)
    const text=items.map(t=>t.str+(t.hasEOL?'\n':'')).join('').trim()
    if(!text)empty.push(page)
    const boxes=view.rotation?[]:imageBoxes(await p.getOperatorList(),pdf.OPS,view.width,view.height)
    const pictures=boxes.map((box,i)=>({id:'p'+page+'_'+(i+1),page,caption:figureTitle(box,items,view.height)||'第 '+page+' 页 · 图 '+(i+1),box}))
    pages.push({page,text,pictures})
    if(!selected.has(page))continue
    if(!pictures.length){warnings.push('第 '+page+' 页无可提取位图，请核对矢量图、扫描页或旋转页面');continue}
    const v=p.getViewport({scale:2})
    if(v.width*v.height>12000000)throw Error('第 '+page+' 页画布过大')
    const factory=doc.canvasFactory
    const surface=factory.create(Math.ceil(v.width),Math.ceil(v.height))
    try{
     await p.render({canvasContext:surface.context,viewport:v}).promise
     for(const {box,id,caption} of pictures){
      const w=Math.round(box.w*2),h=Math.round(box.h*2)
      const crop=factory.create(w,h)
      try{
       crop.context.drawImage(surface.canvas,2*box.x,2*box.top,w,h,0,0,w,h)
       const data=crop.canvas.toDataURL('image/png')
       bytes+=data.length
       if(data.length>12000000||bytes>47000000||figures.length>=200)throw Error('原图包过大，请缩小选图范围')
       figures.push({page,id,caption,data})
      }finally{factory.destroy(crop)}
     }
    }finally{factory.destroy(surface)}
   }finally{p.cleanup()}
  }
 }finally{await task.destroy()}
 fs.mkdirSync(out)
 const write=(name:string,data:string)=>fs.writeFileSync(path.join(out,name),data,{flag:'wx'})
 write('pages.json',JSON.stringify(pages,null,2))
 write('material.txt',pages.map(p=>'【PDF 第 '+p.page+' 页】\n'+p.text).join('\n\n'))
 if(selection)write('figures.local.json',JSON.stringify({figures}))
 return {ok:true,dir:path.resolve(out),pages:pages.length,empty,detected:pages.reduce((n,p)=>n+p.pictures.length,0),exported:figures.length,warnings}
}
