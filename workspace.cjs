const path=require('node:path'),{spawnSync}=require('node:child_process')
const root=__dirname,skill=__dirname
const args=process.argv.slice(2)
const open=args[0]==='open'
if(args.includes('--project'))throw Error('项目固定为 workspace.cjs 所在目录')
const cmd=open?['server.ts','--project',root]:['agent.ts',...args,...(args[0]==='components'?[]:['--project',root])]
cmd[0]=path.join(skill,cmd[0])
const r=spawnSync(process.execPath,cmd,{cwd:root,stdio:'inherit'})
if(r.error)throw r.error
process.exitCode=r.status??1
