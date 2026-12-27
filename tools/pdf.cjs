const fs=require('node:fs'),path=require('node:path')
const root=path.join(__dirname,'..')
const pdf=path.join(root,'node_modules','pdfjs-dist')
for(const [src,dest] of [['build/pdf.min.mjs','pdf.min.mjs'],['build/pdf.worker.min.mjs','pdf.worker.min.mjs'],['cmaps','cmaps'],['LICENSE','pdfjs-LICENSE.txt']]){
 fs.cpSync(path.join(pdf,src),path.join(root,'web',dest),{recursive:true})
}
