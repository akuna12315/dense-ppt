// Run from the skill root: node examples/gallery/work-images.mjs
// Stdout is one self-contained deck. This example only uses public teaching data.
import fs from 'node:fs'
import {pathToFileURL} from 'node:url'
import {workEvidence} from './work.mjs'
import {normalizeResponse} from '../../tools/response.mjs'

export function imageExamples(){
 const inspection={
  title:'相机装配仍需复核读出板',summary:'镜头和焦面已完成复核。读出板缺少原始帧记录，暂不签收。',
  source:'虚构相机装配台账和部件清单，图为模拟示意',
  table:[['部件','检查项','状态'],['镜头','中心位置','已复核'],['焦面','安装间隙','已复核'],['读出板','行号连续','缺记录']],
  sections:[
   {heading:'待补证据',points:['补交带行号与时刻的原始帧。','保存首次上电记录，供异常复查。']},
   {heading:'签收条件',points:['复测确认逐行读出无缺号，再签收。','若有缺行，隔离对应批次并复查接插件。']}
  ]
 }
 const calibration={
  title:'校正后亮区收窄，边缘仍有偏差',summary:'同一靶标下，中心亮区由 **4 列** 缩至 **2 列**。边缘仍需独立复测。',
  source:'虚构靶标复测台账和采样记录，图为模拟示意',
  table:[['核对项','采样帧','校正帧'],['采样网格','8 × 8','8 × 8'],['中心亮区','4 列','2 列'],['靶标宽度','2 列','2 列'],['宽度偏差','+2 列','0 列'],['外侧偏差','可见','可见']],
  sections:[
   {heading:'中心变化',points:['按同一阈值统计中心亮区，校正后宽度与靶标相符。','宽度取自复测台账，未做亚像素估算。']},
   {heading:'边缘复核',points:['另采一组独立帧，检查外侧偏差能否重复出现。','未给边缘容差，暂不判定整幅合格。']}
  ]
 }
 const camera={id:'camera',caption:'相机分解示意，部件间距已拉开'}
 const before={id:'chain',caption:'采样帧 · 校正前',crop:[28.8,26.5,19.4,68.6]}
 const after={id:'chain',caption:'校正帧 · 同一靶标',crop:[54.25,26.5,19.4,68.6]}
 return [
  workEvidence('W02',inspection,[camera]),
  workEvidence('W02',{...inspection,source:'虚构相机装配台账和部件清单'}),
  workEvidence('W04',calibration,[before,after]),
  workEvidence('W04',{...calibration,source:'虚构靶标复测台账和采样记录'})
 ]
}
export function imageDemo(){
 const assets=JSON.parse(fs.readFileSync(new URL('assets.json',import.meta.url),'utf8'))
 const pack={figures:Object.entries(assets).map(([id,data])=>({id,data}))}
 const raw=JSON.stringify({version:'0.7.3',theme:'blue',pages:imageExamples()})
 return normalizeResponse(raw,pack,4).docs[0].value
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const output=process.argv[2],raw=JSON.stringify(imageDemo(),null,2)
 if(output)fs.writeFileSync(output,raw,{flag:'wx'})
 else process.stdout.write(raw)
}
