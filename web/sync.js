// Only combine edits if page identities and order remain unambiguous.
export function mergePages(original,local,remote){
 const split=s=>{
  const keys=[],assets=[]
  const raw=s.replace(/^\[([\w-]+)\]: data:image\/png;base64,\S+\r?$/gm,m=>{assets.push(m);return ''})
  const theme=raw.match(/^<!-- theme:[\w-]+ -->/)?.[0]||''
  const pages=raw.slice(theme.length).trim().split(/^---\s*$/m).map(v=>v.trim())
  for(const p of pages)keys.push(p.match(/^# (.+)$/m)?.[1]||'')
  return {pages,theme,assets:assets.join('\n'),keys:JSON.stringify(keys),ok:keys.every(Boolean)&&new Set(keys).size===keys.length}
 }
 const [a,b,c]=[original,local,remote].map(split)
 if(!a.ok||a.keys!==b.keys||a.keys!==c.keys)return null
 function choose(x,y,z){return y===z||z===x?y:x===y?z:null}
 const theme=choose(a.theme,b.theme,c.theme),assets=choose(a.assets,b.assets,c.assets)
 const pages=a.pages.map((p,i)=>choose(p,b.pages[i],c.pages[i]))
 if(theme===null||assets===null||pages.includes(null))return null
 return [theme,pages.join('\n---\n'),assets].filter(Boolean).join('\n')+'\n'
}
export async function connect({$,getPage=()=>1,read,apply,save,valid,busy}){
 const info=$('syncInfo'),state=$('syncState'),bar=$('syncBar'),compare=$('compareRev')
 let baseline=read(),revision=0,session='',pending=null,active=false,last='',since=0
 bar.hidden=false
 const call=async(url,data)=>{
  const r=await fetch('/sync/'+url,{method:data?'POST':'GET',headers:{'X-Dense':'1'},body:data?JSON.stringify(data):undefined,cache:'no-store'})
  if(!r.ok)throw Error(await r.text())
  return r.json()
 }
 $('budgetOpen').syncPlan=async data=>{
  if(!session)throw Error('请先连接项目')
  const result=await call('plan',data?{...data,session}:undefined)
  if(!data&&session!==result.session)throw Error('服务已重启，请刷新')
  return result
 }
 function paint(s){
  $('budgetOpen').planRevision=s.planRevision
  $('budgetOpen').textContent='篇幅策划'+(s.planRevision?' · P'+s.planRevision:'')
  $('requestAgent').textContent='交给 Agent'+(s.waiting?' · 待办 '+s.waiting:'')
  info.textContent=s.project+' · R'+s.revision
  const a=s.activity
  $('syncJob').textContent=a?a.author+' · '+a.stage+' · '+a.percent+'%':s.revision?s.author+' · '+s.count+' 页':'等待首稿'
  $('syncMeter').hidden=!a
  if(a)$('syncMeter').value=a.percent
  $('prevRev').disabled=s.revision<1
 }
 function accepted(s){
  revision=s.revision
  baseline=read()
  compare.hidden=true;pending=null
  state.textContent='已同步 R'+revision
 }
 function conflict(other){
  pending=other
  compare.hidden=false
  state.textContent='版本冲突 · 已暂停自动保存，当前稿保留在编辑器'
 }
 async function tick(force=false){
  if(active)return
  active=true
  try{
   const s=await call('status')
   if(session&&session!==s.session)throw Error('服务已重启，请先保存本地文稿再刷新')
   session=s.session
   paint(s)
   if(busy()){state.textContent='正在编辑 · 暂停同步';return}
   if(pending){state.textContent='版本冲突 · 请对照两稿';return}
   if(s.revision>revision){
    const next=await call('r'+s.revision)
    if(next.session!==session||busy())return
    const mine=read()
    if(mine===baseline||mine.trim()===next.markdown.trim()){
     apply(next.markdown);accepted(next);return
    }
    const merged=revision&&valid()&&mergePages(baseline,mine,next.markdown)
    if(!merged){conflict(next);return}
    apply(merged)
    revision=next.revision;baseline=next.markdown
    state.textContent='已合并不同页修改，等待检查'
    return
   }
   const mine=read()
   if(mine===baseline&&(!force||revision)){
    state.textContent=revision?'已同步 R'+revision:'示例尚未发布 · 编辑后自动保存'
    return
   }
   if(!valid()){state.textContent='本机草稿 · 通过排版检查后保存';return}
   if(mine!==last){last=mine;since=Date.now()}
   if(!force&&Date.now()-since<600){state.textContent='有修改 · 等待保存';return}
   const res=await call('save',{base:revision,markdown:mine,session})
   revision=res.revision;baseline=mine
   state.textContent=read()===mine?'已保存 R'+revision:'正在编辑…'
  }catch(e){state.textContent='同步暂停 · '+e.message}
  finally{active=false}
 }
 $('requestAgent').onclick=async()=>{
  if(active||!revision||pending||read()!==baseline||!valid())return alert('请等当前稿同步后再提交')
  const page=getPage(),base=revision
  const text=prompt('R'+base+' · 第 '+page+' 页要怎么改？任务保存在项目中，由宿主 Agent 下次读取。')
  if(!text?.trim())return
  try{
   await call('request',{session,base,page,text})
   await tick()
  }catch(e){alert(e.message)}
 }
 $('saveRev').onclick=()=>tick(true)
 compare.onclick=()=>{
  $('localCopy').value=read()
  $('remoteCopy').value=pending.markdown
  $('remoteTitle').textContent='项目稿 R'+pending.revision
  $('compareBox').showModal()
 }
 $('cancelMerge').onclick=()=>$('compareBox').close()
 $('useRemote').onclick=()=>{
  save(read(),'本地冲突稿-R'+revision+'.md')
  apply(pending.markdown);accepted(pending);$('compareBox').close()
 }
 $('useMine').onclick=()=>{
  const merged=$('localCopy').value
  if(!merged.trim()||!/^<!-- theme:[\w-]+ -->/.test(merged)){state.textContent='请保留左侧主题标记';return}
  try{apply(merged)}catch(e){$('remoteTitle').textContent=e.message;return}
  revision=pending.revision;baseline=pending.markdown;pending=null
  compare.hidden=true;$('compareBox').close()
  state.textContent='等待验证后发布新版本'
 }
 $('prevRev').onclick=async()=>{
  try{
   const s=await call('status')
   const n=prompt('输入要下载的版本号（1 至 '+s.revision+'）',String(Math.max(1,s.revision-1)))
   if(!n)return
   if(!/^\d+$/.test(n)||+n<1||+n>s.revision)throw Error('版本号无效')
   const snapshot=await call('r'+Number(n))
   if(snapshot.session!==session)throw Error('请刷新后再试')
   save(snapshot.markdown,'项目稿-R'+n+'.md')
  }catch(e){state.textContent=e.message}
 }
 window.addEventListener('beforeunload',e=>{if(pending||read()!==baseline){e.preventDefault();e.returnValue=''}})
 await tick()
 return setInterval(()=>tick(),1000)
}
