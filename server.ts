import {randomUUID} from 'node:crypto'
import {projectStore} from './project.ts'
import {fileURLToPath} from 'node:url'
import http from 'node:http'
import fs from 'node:fs'
import {execFile} from 'node:child_process'
import {layout,render} from './engine.ts'
const session=randomUUID()
const project=projectStore(process.argv[2]==='--project'?process.argv[3]:process.cwd())
process.chdir(fileURLToPath(new URL('.',import.meta.url)))
const address='127.0.0.1:'+(process.env.DENSE_PORT||3782),url='http://'+address
http.createServer(async(req,res)=>{
 try{
 const u=req.url!
 if(req.headers.host!==address||req.headers.origin&&req.headers.origin!==url)throw Error('来源无效')
 res.setHeader('Cache-Control','no-store')
 res.setHeader('X-Content-Type-Options','nosniff')
 res.setHeader('X-Frame-Options','DENY')
 if(req.method==='GET'){
  const file=u==='/'?'index.html':u.slice(1)
  if(u==='/sync/plan'){
   if(req.headers['x-dense']!=='1')throw Error('请求无效')
   return res.end(JSON.stringify({session,...project.plan()}))
  }
  if(u==='/sync/status'||/^\/sync\/r\d+$/.test(u)){
   if(req.headers['x-dense']!=='1')throw Error('请求无效')
   res.setHeader('Content-Type','application/json')
   return res.end(JSON.stringify({session,...(u==='/sync/status'?project.status():project.snapshot(Number(u.slice(7))))}))
  }
  if(u==='/defense-example')return res.end(fs.readFileSync('examples/defense.json'))
  if(u==='/budget-example')return res.end(fs.readFileSync('examples/budget.json'))
  if(u==='/design')return res.end(fs.readFileSync('examples/design.md'))
  if(u==='/drawings'){
   const {ids,sample}=await import('./examples/gallery/drawings.mjs')
   return res.end(JSON.stringify(Object.fromEntries(ids.map(id=>[id,sample(id)]))))
  }
  if(u==='/flow')return res.end(fs.readFileSync('examples/flow.json'))
  if(u==='/health')return res.end(fs.readFileSync('examples/health.md'))
  if(u==='/example')return res.end(fs.readFileSync('examples/battery.md'))
  if(u==="/material")return res.end(fs.readFileSync("examples/material.json"))
  if(!/^(index.html|app.js|budget.js|sync.js|protocol.js|audit.js|planner.js|pdf(\.worker)?\.min\.mjs|cmaps\/[\w.-]+\.bcmap)$/.test(file))throw Error('无效路径')
  res.setHeader('Content-Type',file.endsWith('html')?'text/html;charset=utf-8':file.endsWith('js')?'text/javascript':'application/octet-stream')
  return res.end(fs.readFileSync('web/'+file))
 }
 if(req.method!=='POST'||req.headers['x-dense']!=='1')throw Error('请求无效')
 let parts=[],len=0
 for await(const b of req){len+=b.length;if(len>(u==='/sync/save'?28000000:14000000))throw Error('请缩短输入');parts.push(b)}
 const md=Buffer.concat(parts).toString()
 if(u==='/sync/save'||u==='/sync/request'||u==='/sync/plan'){
  const b=JSON.parse(md)
  if(b.session!==session)throw Error('项目连接已变化，请保存本地文稿并刷新')
  if(u==='/sync/plan')return res.end(JSON.stringify(project.savePlan(b.base,b.spec,'编辑器')))
  if(u==='/sync/request')return res.end(JSON.stringify(project.request(b.base,b.page,b.text)))
  if(typeof b.markdown!=='string')throw Error('缺少文稿')
  return res.end(JSON.stringify(project.commit(b.base,b.markdown,'编辑器')))
 }
 if(u!=='/preview'&&u!=='/export')throw Error('无效操作')
 const pages=layout(md)
 if(u==='/preview')return res.end(JSON.stringify(pages))
 if(u==='/export')return res.end(await render(pages))
 throw Error('无效操作')
 }catch(e){res.statusCode=e.current===undefined?400:409;res.end(e.message)}
}).listen(Number(address.split(':')[1]),'127.0.0.1',()=>{console.log(url);if(process.platform==='win32'&&!process.env.NO_BROWSER)execFile('explorer.exe',[url])})
