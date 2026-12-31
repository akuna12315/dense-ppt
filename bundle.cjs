const fs=require('fs'),path=require('path'),read=f=>fs.readFileSync(f,'utf8')
let modules=[],seen=new Map()
function pack(f){
 if(seen.has(f)) return seen.get(f)
 let id=modules.length;seen.set(f,id);modules.push('')
 const body=read(f).replace(/require\(['"]([^'"]+)['"]\)/g,(_,name)=>{
 if(name==='lie')return 'Promise'
 if(name==='package.json')return '{}'
 if(name==='stream')return 'undefined'
 if(name==='readable-stream')name=path.resolve('node_modules/jszip/lib/readable-stream-browser.js')
 return 'req('+pack(require.resolve(name,{paths:[path.dirname(f)]}))+')'
 })
 modules[id]='function(module,exports,req){\n'+body+'\n}'
 return id
}
pack(require.resolve('jszip'))
let zip='const JSZip=(()=>{let cache={},mods=['+modules.join(',')+'];function req(i){if(!cache[i]){let m=cache[i]={exports:{}};mods[i](m,m.exports,req)}return cache[i].exports}return req(0)})();'
let ppt=read('node_modules/pptxgenjs/dist/pptxgen.es.js').replace("import JSZip from 'jszip';", '').replace('export { PptxGenJS as default };','')
let engine=require('node:module').stripTypeScriptTypes(read('engine.ts')).replace(/^import .*$/m,'').replaceAll('export ','').replace("'nodebuffer'","'blob'")
const moduleData=f=>fs.readFileSync(f).toString('base64')
const embedded='const pdfUrl=b=>URL.createObjectURL(new Blob([Uint8Array.from(atob(b),c=>c.charCodeAt(0))],{type:"text/javascript"}));\n'
const {ids,sample}=require('./examples/gallery/drawings.mjs')
const artJSON=JSON.stringify(Object.fromEntries(ids.map(id=>[id,sample(id)])))
let app=read('web/app.js').split("if(typeof location!=='undefined'&&location.hostname===")[0].replace(/^import .*$/m,'').replace(/const get=[\s\S]*?function save/,()=> 'const get=async url=>url==="/drawings"?'+JSON.stringify(artJSON)+':url==="/defense-example"?'+JSON.stringify(read('examples/defense.json'))+':url==="/budget-example"?'+JSON.stringify(read('examples/budget.json'))+':url==="/design"?'+JSON.stringify(read('examples/design.md'))+':url==="/flow"?'+JSON.stringify(read('examples/flow.json'))+':url==="/health"?'+JSON.stringify(read('examples/health.md'))+':url==="/material"?'+JSON.stringify(read('examples/material.json'))+':'+JSON.stringify(read('examples/battery.md'))+'\nasync function post(url,body){const p=layout(body);return url==="/export"?render(p):JSON.stringify(p)}\nfunction save')
 .replace("const pdf=await import('./pdf.min.mjs');pdf.GlobalWorkerOptions.workerSrc='/pdf.worker.min.mjs'",()=> "const pdf=await import(pdfUrl('"+moduleData('web/pdf.min.mjs')+"'));pdf.GlobalWorkerOptions.workerSrc=pdfUrl('"+moduleData('web/pdf.worker.min.mjs')+"')")
 .replace("cMapUrl:'/cmaps/',cMapPacked:true,","")
let html=read('web/index.html').split('<script type="module"')[0].replace('<small>1.0.0-rc.1','<small>1.0.0-rc.1 · 离线版')
const code=read('web/budget.js').replaceAll('export ','')+'\n'+read('web/protocol.js').replaceAll('export ','')+'\n'+read('web/planner.js').replace(/^import .*$/m,'').replaceAll('export ','')+'\n'+read('web/audit.js').replace(/^import .*$/m,'').replaceAll('export ','')+'\n'+zip+'\n'+ppt+'\n'+engine+'\n'+embedded+app
fs.mkdirSync('dist',{recursive:true})
const notices=read('web/pdfjs-LICENSE.txt')+['pptxgenjs/LICENSE','pako/LICENSE','jszip/LICENSE.markdown','setimmediate/LICENSE.txt'].map(n=>read('node_modules/'+n)).join('\n')
fs.writeFileSync('dist/Dense-PPT-v1.0.0-rc.1.html',html+'<script type="module">\n'+code.replace(/<\/script/gi,'<\\/script')+'\n</script><template>'+notices.replaceAll('<','&lt;')+'</template></html>')
