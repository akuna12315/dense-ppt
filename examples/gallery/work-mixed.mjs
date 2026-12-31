// Prepare a public exercise. These fictional facts and choices belong together.
// Writes only into a fresh directory. No network access or external input.
import {imageExamples} from './work-images.mjs'
import fs from 'node:fs'
import path from 'node:path'
import {pathToFileURL} from 'node:url'

export function mixedExercise(){
 const [camera,,frames]=imageExamples()
 function illustrated(id,page){
  const {tree,figures,layout,...content}=page
  const images=figures.map((f,i)=>tree.crops?{...f,crop:tree.crops[i]}:f)
  return {id,...content,images}
 }
 const pages=[
  {id:'W01',source:'模拟相机验证进度表',jobs:[['装配检查',1,2,1,2],['靶标测试',3,5,3,6],['边缘复测',6,8,null,null],['整机转交',9,10,null,null]],
   actions:['测试组补采独立帧。','装配组补齐读出板记录。'],gate:'读出板记录完整且边缘偏差完成复核后，再讨论整机转交。'},
  illustrated('W02',camera),
  illustrated('W04',frames),
  {page:{title:'转交前需核对三类证据',summary:'读出板和边缘亮度分开复测。质量组先确认判据，再核对两组记录。',source:'模拟复核任务单',
   layout:'compose',tree:{type:'column',ratio:[62,38],children:['roadmap',{type:'row',children:['text:1','text:2']}]},
   table:[['待核对象','复核动作','比对依据','归档材料'],['读出板','重新上电并采集原始帧','帧内行号逐行连续','带时标的原始帧'],['边缘亮度','相同靶标下重复采样','外侧偏差与重复性','独立采样帧组'],['适用范围','核对边缘区域验收条款','确认容差和统计口径','签字版条款确认单']],
   sections:[{heading:'判定边界',points:['确认边缘容差前，只报告偏差与重复性，暂不判定整幅合格。']},
    {heading:'记录关联',points:['按样机编号与采样时刻关联两组原始帧，避免不同批次的记录混用。']}]}},
  {id:'W08',source:'模拟相机整改台账',total:11,closed:8,pending:[['A01','装配组','上电原始帧'],['T02','测试组','边缘复测记录'],['Q03','质量组','容差条款']],
   criteria:'责任组提交原始记录，质量组核查复测范围与验收条款，签字后关闭。'},
  {id:'W09',source:'模拟相机交付计划',steps:[['2026-09-02','读出复查','行号清单','装配组','逐行无缺号'],['2026-09-04','容差确认','条款确认单','质量组','明确边缘容差'],['2026-09-07','边缘复测','独立帧组','测试组','满足确认条款'],['2026-09-09','整机转交','转交单','项目组','三项均已关闭']],
   contingency:'未取得签字材料时保留样机，顺延转交日期。'}
 ]
 const tasks=[
  ['W01','哪项延迟','靶标测试晚一天，另两项无完整实绩','排期偏差','计划实绩分开，底部给出转交条件'],
  ['W02','还有什么没验收','镜头和焦面已核，读出板缺记录','装配复核状态','分解图与逐件台账并排核对','camera'],
  ['W04','校正前后亮区怎样变化','中心亮区从四列收窄至两列，边缘待复核','校正前后对照','同图取两个对应区域，右表核对读数','chain'],
  ['roadmap','怎样逐项验证','分别复核装配、边缘偏差和判据来源','多条验证路径','各自的复核动作与归档材料需要逐行对齐'],
  ['W08','还需哪些证据','登记十一项，八项关闭、三项待复验','整改复验','将剩余三项编号对应到责任组'],
  ['W09','什么时候转交','计划九月九日转交，必须全部关闭','里程碑','按日期配对验收条件和交付物']
 ]
 const evidence={pages:tasks.map(([,question,evidence,relation,,figure],i)=>({source:(pages[i].page??pages[i]).source,question,evidence,relation,...figure?{figure}:{}}))}
 const choices={pages:tasks.map(([choice,,,,reason])=>({choice,reason}))}
 const assets=JSON.parse(fs.readFileSync(new URL('assets.json',import.meta.url),'utf8'))
 const pack={figures:['camera','chain'].map(id=>({id,data:assets[id]}))}
 return {input:{pages},evidence,choices,pack}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const dir=process.argv[2]
 if(!dir)throw Error('请指定新的演练目录')
 const files=mixedExercise()
 fs.mkdirSync(dir)
 for(const [key,value] of Object.entries(files))
  fs.writeFileSync(path.join(dir,key+'.json'),JSON.stringify(value,null,2),{flag:'wx'})
}
