// Smoke test in a separate project. Never open the user's .dense-ppt directory.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path')
const {execFileSync}=require('node:child_process'),assert=require('node:assert/strict')
const src=__dirname
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'Dense PPT 验收-'))
function run(...args){
 const output=execFileSync(process.execPath,[path.join(src,'agent.ts'),...args,'--project',dir],{cwd:dir,encoding:'utf8'})
 const r=JSON.parse(output)
 assert.ok(r.ok)
 return r
}
try{
 assert.equal(run('publish',path.join(__dirname,'example.json'),'--base','0').revision,1)
 const page=run('page','--page','1')
 assert.equal(page.title,'测试记录复核要点')
 fs.writeFileSync(path.join(dir,'edit.json'),JSON.stringify({base:1,edits:[{page:1,find:page.title,replace:'测试记录复核'}]}))
 const draft=run('preview-patch','edit.json')
 assert.equal(draft.verifiedUnchanged,1)
 assert.equal(run('status').revision,1)
 assert.equal(run('patch','edit.json').revision,2)
 assert.deepEqual(run('diff','--base','1').changed.map(x=>x.page),[1])
 assert.equal(run('review','--base','2').pages.length,2)
 run('render','--base','2','--out','check.pptx')
 assert.equal(fs.readFileSync(path.join(dir,'check.pptx')).subarray(0,2).toString(),'PK')
 console.log('通过：发布、读取、预演、单页修改、版本比对、结构审稿、PPTX 导出。未修改正式项目。')
}finally{fs.rmSync(dir,{recursive:true,force:true})}
