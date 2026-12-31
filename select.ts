// Local layout trials for a host agent. Nothing is sent over the network.
import {layout} from './engine.ts'
import {documentText,splitTheme} from './web/protocol.js'
import {decideLayout,chooseRequest} from './web/planner.js'
export async function selectPages(input:string,choices:Record<string,number>={}){
 const {body,theme='blue'}=splitTheme(documentText(input))
 const assets:string[]=[]
 const source=body.replace(/^\[[\w-]+\]: data:image\/png;base64,\S+\r?$/gm,line=>{assets.push(line);return ''}).trim().split(/^---\s*$/m)
 const report:any[]=[],selected:string[]=[]
 for(const key of Object.keys(choices))if(!/^[1-9]\d*$/.test(key)||Number(key)>source.length)throw Error('选版页码无效 '+key)
 const data='\n'+assets.join('\n')
 for(const [i,raw] of source.entries()){
  const md=raw.trim(),page=i+1,index=choices[String(page)]??0
  const fixed=/^<!-- (?:compose .+|cards|rows|layout:\w+|paired|inset|columns) -->/m.test(md)||/^(?:\||!\[|```mermaid)/m.test(md)
  if(fixed){
   if(index!==0)throw Error('第 '+page+' 页为固定版式')
   let p
   try{p=layout(md+data)[0]}
   catch(e){throw Error((e as Error).message.replace(/^第 1 页 · /,'第 '+page+' 页 · '))}
   report.push({page,title:p.title,fixed:true,name:p.arrangement,warnings:p.warnings})
   selected.push(md);continue
  }
  const result=await decideLayout(md,[],layout,null)
  if(!Number.isInteger(index)||!result.valid[index])throw Error('第 '+page+' 页候选不存在 '+result.errors.join(' / '))
  const q=chooseRequest(md,result)
  report.push({page,title:md.match(/^# (.*)/m)?.[1],index,candidates:q.candidates,errors:result.errors})
  selected.push(result.valid[index].md)
 }
 const markdown='<!-- theme:'+theme+' -->\n'+selected.join('\n---\n')+data
 layout(markdown)
 return {markdown,report}
}
