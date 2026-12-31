// Accept complete page documents only. Never execute prose or repair truncated JSON.
import {documentText} from '../web/protocol.js'

export function normalizeResponse(raw,pack={figures:[]},expectedPages) {
 if(expectedPages!==undefined&&(!Number.isInteger(expectedPages)||expectedPages<1||expectedPages>100))
  throw Error('--pages 需要 1 至 100 的整数')
 const text=raw.replace(/^\uFEFF/,'').trim()
 let values,format='json'
 try{values=[JSON.parse(text)]}
 catch{
  const blocks=[...text.matchAll(/^[ \t]*```(?:json)?[ \t]*\r?\n([\s\S]*?)^[ \t]*```[ \t]*\r?$/gim)]
  if(!blocks.length||blocks.length>(expectedPages??2)||[...text.matchAll(/^[ \t]*```/gm)].length!==2*blocks.length)
   throw Error('需要完整 JSON。请返回一份文稿或 brief、talk 两份文稿，残缺或混杂的代码块无法导入')
  values=blocks.map(m=>JSON.parse(m[1]))
  format='fenced'
 }
 const isDoc=v=>v?.version==='0.7.3'&&Array.isArray(v.pages)&&v.pages.length
 if(expectedPages!==undefined){
  if(values.length===expectedPages&&values.every(p=>p?.title&&Array.isArray(p.sections)&&!('pages' in p))){
   values=[{version:'0.7.3',theme:'blue',pages:values}]
   format='page-blocks'
  }
  if(values.length!==1||!isDoc(values[0])||values[0].pages.length!==expectedPages)
   throw Error('需要一份 '+expectedPages+' 页文稿或相同数量的独立单页对象')
 }
 let entries
 if(values.length===1&&isDoc(values[0]))entries=[['pages',values[0]]]
 else if(values.length===1&&values[0]?.brief&&values[0]?.talk&&
         Object.keys(values[0]).every(key=>['brief','talk','version','theme'].includes(key))){
  const pair=values[0]
  for(const key of ['version','theme'])if(key in pair&&[pair.brief,pair.talk].some(d=>d[key]!==pair[key]))
   throw Error('外层 '+key+' 与文稿不一致，请仅保留 brief 和 talk')
  entries=[['brief',pair.brief],['talk',pair.talk]]
 }else if(values.length===2&&values.every(isDoc)&&values.filter(d=>d.pages.length===1).length===1){
  entries=values.map(d=>[d.pages.length===1?'brief':'talk',d])
 }else throw Error('文稿数量或结构不明确，拒绝自动选稿。请指定 brief、talk 或只返回一份 0.7.3 页面 JSON')
 const pics=new Map()
 for(const p of pack.figures){
  if(!p?.id||pics.has(p.id))throw Error('原图 id 缺失或重复')
  pics.set(p.id,p.data)
 }
 const docs=entries.map(([name,doc])=>{
  if(!isDoc(doc)||name==='brief'&&doc.pages.length!==1||name==='talk'&&doc.pages.length<2)
   throw Error(name+' 需要 0.7.3 结构化页面，brief 为单页，talk 为多页')
  if('assets' in doc)throw Error('模型不得提供 assets，请用 --assets 绑定本地原图')
  documentText(JSON.stringify(doc))
  const ids=new Set()
  for(const [index,page] of doc.pages.entries()){
   if('markdown' in page)throw Error('导入模型响应仅支持结构化页面 JSON')
   for(const block of [page,...page.sections??[]])for(const f of block.figures??[]){
    if(!pics.has(f.id)||!pics.get(f.id))throw Error(name+' 第 '+(index+1)+' 页缺少原图 '+f.id+'，请核对 --assets 与素材 id')
    ids.add(f.id)
   }
  }
  const assets=Object.fromEntries([...ids].map(id=>[id,pics.get(id)]))
  const value={...doc,assets}
  documentText(JSON.stringify(value))
  return {name,value}
 })
 return {format,docs}
}

