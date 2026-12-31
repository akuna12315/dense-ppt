import fs from 'node:fs'

const read=name=>JSON.parse(fs.readFileSync(new URL(name,import.meta.url),'utf8'))
export const cases=read('cases.json')
const assets=read('assets.json')
export function documentFor(entry){
 const figures=entry.page.figures||[]
 return {version:'0.7.3',theme:'blue',pages:[entry.page],...(figures.length?{assets:Object.fromEntries(figures.map(({id})=>{
  if(!Object.hasOwn(assets,id))throw Error('缺少示例图 '+id)
  return [id,assets[id]]
 }))}:{})}
}

// Shared by the offline gallery and CLI. Keep this function self-contained.
export function matchCases(entries,query=''){
 const q=query.toLowerCase().trim()
 if(!q)return entries
 const exact=entries.find(c=>c.id===q)
 if(exact)return [exact]
 const words=q.split(/[^\p{L}\p{N}]+/u).filter(Boolean)
 return entries.map(c=>{
  const labels=[c.group,...c.tags,c.page.layout,...(c.page.tree?JSON.stringify(c.page.tree).match(/[a-z]+(?=:|")/g)||[]:[])]
  const keys=new Set(labels.filter(s=>!['type','children','ratio'].includes(s)))
  const score=[...keys].reduce((sum,s)=>sum+(q.includes(s)?5:0),0)+words.reduce((sum,w)=>
   sum+(c.id.includes(w)||[...keys].some(s=>s.includes(w))?3:c.page.title.includes(w)||c.use.includes(w)?1:0),0)
  return {c,score}
 }).filter(x=>x.score).sort((a,b)=>b.score-a.score||Number(b.c.group==='图解')-Number(a.c.group==='图解')).map(x=>x.c)
}

export function browse(query,output){
 const matches=matchCases(cases,query)
 const exact=matches.find(c=>c.id===query?.toLowerCase().trim())
 if(output){
  if(!exact)throw Error('导出需要准确的案例 ID')
  fs.writeFileSync(output,JSON.stringify(documentFor(exact),null,2)+'\n',{flag:'wx'})
 }
 return {ok:true,synthetic:true,total:matches.length,cases:matches.slice(0,query&&!cases.some(c=>c.group===query)?3:cases.length)
  .map(({id,group,tags,use,avoid,page})=>({id,group,tags,title:page.title,use,avoid,structure:page.tree||page.layout,...(exact?{page}:{})})),output}
}
