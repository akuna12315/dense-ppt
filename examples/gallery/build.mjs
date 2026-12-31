// Run from the repository root. Only package reviewed synthetic PowerPoint exports.
import fs from 'node:fs'
import path from 'node:path'
import {layout,render} from '../../engine.ts'
import {cases,documentFor,matchCases} from './index.mjs'

const [mode,dir]=process.argv.slice(2)
if(!dir||!['deck','html'].includes(mode))throw Error('node examples/gallery/build.mjs deck|html <directory>')
fs.mkdirSync(dir,{recursive:true})
const docs=cases.map(documentFor)
const deck={version:'0.7.3',theme:'blue',pages:cases.map(c=>c.page),assets:Object.assign({},...docs.map(d=>d.assets))}
if(mode==='deck'){
 fs.writeFileSync(path.join(dir,'gallery.pptx'),await render(layout(JSON.stringify(deck))),{flag:'wx'})
}else{
 const entries=cases.map((c,i)=>{
  const png=fs.readFileSync(path.join(dir,'gallery-'+(i+1)+'.png'))
  if(png.toString('ascii',1,4)!=='PNG'||png.readUInt32BE(16)*9!==png.readUInt32BE(20)*16)throw Error(c.id+' 需要 16:9 PNG')
  return {...c,n:i+1,src:'data:image/png;base64,'+png.toString('base64')}
 })
 const embed=obj=>JSON.stringify(obj).replaceAll('<','\\u003c')
 const html=`<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Dense-PPT · 页面案例</title>
<style>
*{box-sizing:border-box}body{margin:auto;width:min(94%,1420px);background:#f0f3f7;color:#152d47;font:16px/1.6 "Microsoft YaHei",sans-serif}
header{padding:36px 0 14px}small{color:#096d71;letter-spacing:.07em;font-weight:bold}h1{font-size:34px;margin:4px 0}p{margin:4px 0;color:#435971}
nav,footer{display:flex;align-items:center;gap:8px;flex-wrap:wrap}nav{padding:12px 0 20px}button,input{font:inherit;border-radius:6px;background:white;color:inherit;border:1px solid #d6dee7;padding:7px 14px}button{cursor:pointer}button:hover,button:focus-visible{border-color:#007677}button[aria-pressed=true],#save{background:#123856;color:white}
input{margin-left:auto;width:min(100%,360px)}main{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,390px),1fr));gap:22px;margin-bottom:50px}
main button{max-width:700px;overflow:hidden;text-align:left;padding:0 0 16px;display:flex;flex-direction:column;align-items:start}
img{display:block;width:100%}main img{border-bottom:1px solid #e1e6ee;margin-bottom:14px}main span,main small{padding:0 16px}main span{margin-top:5px}
dialog{width:min(97%,1120px);padding:16px;border:none;border-radius:8px;color:inherit}dialog::backdrop{background:#0b213cd9}
dialog img{max-height:62vh;object-fit:contain;background:#eff3f7}footer{margin:10px 0}#save{margin-left:auto}pre{overflow:auto;background:#eef4fa;padding:16px}
@media(max-width:800px){input{margin:0;width:100%}button{padding:5px 9px}}
</style>
<header><small>DENSE-PPT　 /　 DESIGN LIBRARY</small><h1>页面案例库 · 精选版</h1>
<p>按要回答的问题选构图。点击预览查看用法与 JSON。全部为虚构教学数据，图片来自 PowerPoint 实际导出。</p></header>
<nav><input type="search" aria-label="查找案例" placeholder="试试 技术路线、放大、排期、曲线"></nav>
<main></main>
<dialog><img alt="案例大图"><footer><button id="back">上一页</button><button id="next">下一页</button><small></small><button id="save">下载 JSON</button><button id="close">关闭</button></footer><p></p><p></p><details><summary>查看页面结构</summary><pre></pre></details></dialog>
<script>
${matchCases.toString()}
const entries=${embed(entries)},assets=${embed(deck.assets)}
const $=s=>document.querySelector(s),modal=$('dialog'),nav=$('nav'),input=$('input')
let filter='全部',list=[],pos=0
function add(parent,tag,text){
 const el=document.createElement(tag)
 el.textContent=text
 parent.append(el)
 return el
}
for(const name of ['全部',...new Set(entries.map(e=>e.group))]){
 const b=add(nav,'button',name)
 nav.insertBefore(b,input)
 b.onclick=()=>{filter=name;draw()}
}
function label(e){return String(e.n).padStart(2,'0')+'　'+e.group+'　/　'+e.id}
function draw(){
 for(const b of nav.querySelectorAll('button'))b.setAttribute('aria-pressed',b.textContent===filter)
 const pool=entries.filter(e=>filter==='全部'||e.group===filter)

 list=matchCases(pool,input.value)
 const main=$('main')
 main.replaceChildren()
 if(!list.length)add(main,'p','没有匹配项，请换个关键词或切换到全部。')
 list.forEach((e,i)=>{
  const b=add(main,'button',''),img=add(b,'img','')
  img.src=e.src;img.alt=e.page.title
  add(b,'small',label(e));add(b,'span',e.use)
  b.onclick=()=>{modal.showModal();show(i)}
 })
}
function show(i){
 pos=(i+list.length)%list.length
 const e=list[pos]
 $('dialog img').src=e.src
 $('footer small').textContent=label(e)
 $('dialog p').textContent=e.use
 $('dialog p+p').textContent='注意　'+e.avoid
 $('pre').textContent=JSON.stringify(e.page,null,2)
 $('details').open=false
 modal.scrollTop=0
}
$('#close').onclick=()=>modal.close()
$('#back').onclick=()=>show(pos-1)
$('#next').onclick=()=>show(pos+1)
modal.onkeydown=e=>{if(e.key==='ArrowLeft')show(pos-1);if(e.key==='ArrowRight')show(pos+1)}
$('#save').onclick=()=>{
 const e=list[pos],doc={version:'0.7.3',theme:'blue',pages:[e.page]}
 if(e.page.figures)doc.assets=Object.fromEntries(e.page.figures.map(f=>[f.id,assets[f.id]]))
 const a=document.createElement('a')
 a.href=URL.createObjectURL(new Blob([JSON.stringify(doc,null,2)],{type:'application/json'}))
 a.download=e.id+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}
input.oninput=draw
draw()
</script></html>`
 fs.writeFileSync(new URL('index.html',import.meta.url),html+'\n')
}
