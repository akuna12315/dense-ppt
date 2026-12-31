// Ship only reviewed, public files. Never recurse into a user's project folder.
const fs=require('node:fs'),path=require('node:path'),JSZip=require('jszip')
const root=path.resolve(__dirname,'..')
const version=require('../package.json').version
const files=`
LICENSE NOTICE AGENTS.md docs/HANDOFF.md README.md AGENT-GUIDE.md SKILL.md SYNC.md
package.json package-lock.json start.cmd agent.ts editor.ts engine.ts extract.ts
project.ts review.ts select.ts server.ts cli.ts workspace.cjs verify.cjs bundle.cjs test.ts
tools/pdf.cjs tools/package.cjs tools/response.mjs tools/guide.mjs tools/proof.mjs
references/work.md examples/gallery/work.mjs examples/gallery/work-images.mjs examples/gallery/plan.mjs examples/gallery/families.mjs examples/gallery/pen.mjs examples/gallery/drawings.mjs references/atlas.md references/drawing.md examples/gallery/native.json examples/gallery/atlas.json tools/fit.mjs
examples/gallery/cases.json examples/gallery/assets.json examples/gallery/index.mjs examples/gallery/index.html examples/gallery/build.mjs examples/gallery/work-draft.mjs examples/gallery/library-report.json examples/gallery/work-mixed.mjs
web/app.js web/audit.js web/budget.js web/index.html web/planner.js web/protocol.js web/sync.js
references/components.md references/compose.md references/design-cases.md references/pages.md references/sync.md
docs/PLANNING.md docs/REVIEW.md docs/LOCAL-TEST.md docs/INSTALL.md
example.json material.md examples/battery.md examples/budget.json examples/defense.json
examples/design.md examples/flow.json examples/flow.md examples/health.md
examples/figure-reading/compare.mjs examples/figure-reading/build.mjs examples/figure-reading/groups.mjs references/figure-reading.md
examples/illustrated.json examples/material.json examples/review.md examples/review.mmd examples/selection.json
`.trim().split(/\s+/)
async function pack(){
 const args=process.argv.slice(2)
 if(args.length&&(args.length!==2||args[0]!=='--out'||!args[1].toLowerCase().endsWith('.zip')))throw Error('用法：node tools/package.cjs [--out 新文件.zip]')
 const file=args.length?path.resolve(args[1]):path.join(root,'dist','dense-ppt-'+version+'.zip')
 const archive=new JSZip()
 for(const file of files){
  const abs=path.join(root,file)
  if(!fs.lstatSync(abs).isFile()||fs.realpathSync(abs)!==path.join(fs.realpathSync(root),file))throw Error('拒绝非普通文件 '+file)
  const text=fs.readFileSync(abs,'utf8').replace(/\r\n?/g,'\n')
  archive.file('dense-ppt/'+file,file.endsWith('.cmd')?text.replace(/\n/g,'\r\n'):text,{createFolders:false,date:new Date('2000-01-01T00:00:00Z')})
 }
 const bytes=await archive.generateAsync({type:'nodebuffer',compression:'DEFLATE'})
 const check=await JSZip.loadAsync(bytes,{checkCRC32:true})
 if(Object.keys(check.files).length!==files.length)throw Error('文件数量不符')
 fs.mkdirSync(path.dirname(file),{recursive:true})
 fs.writeFileSync(file,bytes,{flag:'wx'})
 console.log(JSON.stringify({version,file,files:files.length,bytes:bytes.length}))
}
pack().catch(e=>{console.error(e.message);process.exitCode=1})
