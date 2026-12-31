# 工作汇报实作手册

让听众在一页里看清发生了什么、凭什么判断、接下来由谁做什么。每页只回答一个具体问题。先找材料里的对象、差异与限制，再选图。缺字段时删掉对应图层，不能把示例里的数字、日期、单位、岗位、原因、结论带进交付稿。

## 先看能否只写数据

选好构图后，遇到以下十种关系，先运行 `node agent.ts work-draft`。返回的 cases 每项带 usage 和可照写的 example。模型只写数据，不需要拼接 marks。先核实语义和单位，不能把普通成本比选强行写成自动采集选型。示例值只用于教学，程序不会自动补齐缺失字段。

把下例保存为 data.json，以下是一个包含三页的最小演练。实际项目要替换全部数据和来源。每个 id 可多次使用，页序与输入一致。

~~~json
{"pages":[
 {"id":"W01","source":"模拟进度表第 2 版","jobs":[["机柜安装",1,3,2,4],["网络联调",4,6,null,null]],"actions":["运维组确认现场开放时间。"],"gate":"网络回放测试通过后再切换。"},
 {"id":"W08","source":"模拟验收台账第 3 期","total":8,"closed":6,"pending":[["R1","运维组","回放记录"],["R2","现场组","签收单"]],"criteria":"复查原问题，保存证据并签收。"},
 {"id":"W10","source":"模拟夜班计划","days":["周一","周二","周三"],"need":4,"before":[5,2,3],"after":[5,4,3],"reviewer":"值班经理"}
]}
~~~

~~~sh
node agent.ts work-draft data.json --out pages.json
node agent.ts inspect pages.json
node agent.ts render pages.json --out work.pptx
~~~

- **W01** 用同一个项目日序。jobs 每行依次为任务、计划开始、计划结束、实际开始、实际结束，日期含首尾。2–5 项，日序 1–999。两项实际日期一起缺失记作待核，不能据此说未开工。已知正在执行且需要展示开工时间时改用自拟结构。actions 和 gate 必须来自材料，程序不推断承诺。
- **W08** 只接受关闭和待复验两类互斥状态。pending 逐行填唯一编号、责任组和待核证据，最多 6 项。只有已关闭时填空数组。若另有处理中、未分配等状态，保留完整台账另做表格。总数为零时不计算关闭率。
- **W10** 同一组 2–7 个夜班，每晚需求相同。before 和 after 都填每晚总人数，每格最多 999 人，七晚时用“周二”等短标签。reviewer 只写确认岗位。人次不足逐晚求和，不能把另一晚多排的人抵掉。

材料明确写出各组每晚增派人数时，可加 support。例中周二、周三各增加两人，两组分别承担两人次。每晚的支援合计必须等于该晚增加的人数。若只知道排班变化，省略 support，程序会提示核对来源。不能从四人次推出四名不同的人。

~~~json
{"pages":[{"id":"W10","source":"模拟夜班建议表","days":["周二","周三"],"need":5,"before":[3,3],"after":[5,5],"reviewer":"值班经理","support":[["软件组",1,1],["设备组",1,1]]}]}
~~~
- **W03、W06** 将下文两个函数的参数对象分别加上 id 即可作为 pages 的元素。这十种输入都必须带 source。命令不覆盖文件，每次使用新路径。
- **再检查** 将输出页面作为普通 0.7.3 稿使用。合并图文页后重新检查所有来源、计划、整稿结构与截图。输入无法支撑模板时退回普通页面 JSON，不能补造必填字段。工作区有人工稿时按同步协议局部发布。

## 把接口和事件分开表达

**W05 画责任和连接。** 先从上到下列出 3–5 层。channels 是两列的名称，layers 每行依次给层级、第一列职责、第二列职责。links 行数等于层数减一，每行两格。down 从上层到下层，up 反向，line 仅确认相连，null 表示不画。左右两列独立核对，不能看见“系统架构”四字就默认双向传输。跨层跳接、网状连接与双向协议需另画。

**W07 画记录顺序。** 每条 events 依次给同一天内的时间、主体、事件。全部使用 HH:mm 或全部使用 HH:mm:ss。相同时间戳共用一列，不代表物理上同时发生。2–4 个主体、2–6 个不同时间戳。时间列等距，不能用距离判断耗时。若设备时钟未经校准，在 limit 写明。只有日志时不能断言根因。缺复测对照表就用普通页面，不能借用演示数据。

下面用一个配送交接例子展示方向不明和同秒日志。把两页保存为 delivery.json 后按上方 work-draft 流程试排。第二页的数量来自独立复测记录，不是按第一组日志条数推算的。

~~~json
{"pages":[
 {"id":"W05","source":"模拟配送接口说明","title":"网点签收记录的方向仍待核实","summary":"分拣站向网点传递装车清单，网点到终端之间仅确认签收接口存在。","channels":["出库信息","签收记录"],"layers":[["分拣站点","装车清单","车次确认"],["社区网点","到站接收","签收登记"],["现场终端","包裹扫码","用户签字"]],"links":[["down","up"],[null,"line"]],"checks":["未给出终端出库接口，不补画。","签收方向需要核对调用记录。"]},
 {"id":"W07","source":"模拟配送事件及复测记录","title":"重扫原因待核","summary":"网点扫码时服务台正在等待回执，后台稍后记录了回执。","events":[["16:23:16","网点","接收扫码"],["16:23:16","服务台","等待回执"],["16:23:30","网点","再次扫码"],["16:23:32","后台","收到回执"]],"table":[["复测组","扫码次数","回执数"],["常规链路","10 次","10 份"],["延时链路","10 次","9 份"]],"action":"核对两次扫码的包裹编号，并补查平台接收日志。","limit":"缺少设备校时记录，不能用秒级先后认定因果。"}
]}
~~~

## 数据页、图文页和普通页面混排

用 [模拟相机交付演练](../examples/gallery/work-mixed.mjs) 复现六页完整流程。下面的命令从工具根目录执行。demo 必须是新目录，演练只使用公开示例图。真实汇报要先阅读候选再写选择，不能把演练的 choices 或数据当作自己的选择。

~~~sh
node examples/gallery/work-mixed.mjs demo
node agent.ts recommend-cases demo/evidence.json --out demo/ranked.json
node agent.ts choose-cases demo/ranked.json --choices demo/choices.json --out demo/plan.json
node agent.ts work-draft demo/input.json --plan demo/plan.json --assets demo/pack.json --out demo/mixed.json
node agent.ts fit-response demo/mixed.json --plan demo/plan.json --assets demo/pack.json --out demo/fitted.json
node agent.ts check-response demo/fitted.json --assets demo/pack.json --pages 6
node agent.ts import-response demo/fitted.json --assets demo/pack.json --pages 6 --out demo/bound
node agent.ts render demo/bound/pages.json --out demo/report.pptx
~~~

读 demo/input.json，每页只用以下一种写法。

| 类型 | 需要提供 | 对应示例 |
|---|---|---|
| 数据页 | id、source、该编号的业务字段 | 第 1、5、6 页 |
| 台账图文页 | id 选 W02 或 W04，另填 source、title、summary、table、两个 sections 和 images 数组。每项给 id、caption 和可选 crop | 第 2、3 页 |
| 普通页面 | 外层只写 page 键，值是完整的单页 0.7.3 页面对象，含 source。不包文稿根节点，不包含 assets | 第 4 页 |

与计划逐页核对编号、来源、主图和已登记的系列数据。自拟普通页面仍需审查结构，不能用包装对象绕过选型。相同来源、相同主图和同一案例编号不能唯一标识一页，还要人工或由模型核对 question 与正文。工作稿保留图片 ID，在试排时校验图包，最后用 import-response 绑定。检查输出中的 planAdvice、deck、warnings。已有相同宽度的并排原图在 fit-response 中按组调整。不同裁边和长短图题仍可能影响最终可见尺寸，务必查看实拍。

## 从工程评审迁移到公共服务

[六页图书馆改造数据](../examples/gallery/library-report.json) 依次给出到馆变化、自助流程、设备改造进度、待复验清单、夜班缺口和开放计划。按业务问题选择不同的构图。业务规程决定 W04 的流程，不能从前后两个数字推测步骤。W09 的最终日期是计划日期，不能视作已经开馆。

~~~sh
node agent.ts work-draft examples/gallery/library-report.json --out library.json
node agent.ts render library.json --out library.pptx
~~~

- **W03 通用指标**　查看 work-draft 返回的 metricExample。用 metric、unit、months、values、scope 写同年同口径的非负读数。表和色带按原单位算差值，不把增减自动解释为优劣。百分比与百分点有不同含义，不用此路径。停机时长仍可以使用原来的 hours 输入。
- **W04 前后对照**　两版分别填 2–5 步，步骤数可以不同。提供 title、summary、before、after、table 和 checks。表格依次写核对项、原状态、新状态，各项带单位。若只有可核实的前后图片，没有过程记录，选择下文的 workEvidence。
- **W09 节点与责任**　数据命令生成纵向时间线。steps 每行填写日期、任务、交付物、责任组、验收条件，日期为严格递增的 YYYY-MM-DD，3–5 行。contingency 给出延期安排。相同日期的独立任务宜用并列清单。图中各行等高，不可推断工期。横向时间线另见 designs W09。
- **整稿复核**　命令输出的 ok 表示生成成功，另看 deck.issues、deck.advice 和 warnings。distinct 统计结构种类。左右互换的两页可能得到不同结构编号，实际视觉仍相似。保留同口径连续比较，但不要将同一种图表组合用在大半份稿件里。

## 先运行一个案例

在工具目录执行以下命令。用于正式材料时从用户项目目录调用 agent.ts 的绝对路径，输出用新文件。已有项目先按 sync.md 保护人工改动。

~~~sh
node agent.ts designs W08 --out demo.json
node agent.ts inspect demo.json
node agent.ts render demo.json --out demo.pptx
~~~

查看 [work.mjs](../examples/gallery/work.mjs) 开头的 row、col、note、page、strip，再读选中编号的函数。只取一页时用编号。按下表场景名可取两页。传“工作汇报”获取十页。省略 --out 可读 guide 和 example。代码中的 page 生成单页，外层文稿使用 version 0.7.3、theme blue 和 pages 数组。只把计算后的页面 JSON 交给引擎，脚本留在工作目录。

## 选哪种关系

|场景|要解决的问题|必须从材料找到|怎样改代码和安排版面|缺证据时|
|---|---|---|---|---|
|项目进展 W01|谁拖住了下一步|同一时间轴上的计划起止、实际起止或待办状态|jobs 每行一个任务。计划和实绩分别计算起点，日期含首尾。用 x 换算起点，宽度取结束日下一格与起点之差。右表只列偏差和受影响节点|实际开工不同要另算起点。只有完成日期用 W09|
|项目进展 W02|还有哪里没接通|对象清单、连接关系、各组总量和已接入量|每行同一种对象，按层对齐。用真实状态替换 i<3 和全部数量。实拍图能定位时改用 locate，将现场图与同编号清单并排|无实拍图保留逻辑拓扑。未知链路不可画成断线|
|工作总结 W03|哪些月份变化明显|月份、小时数、统计范围|用 monthlyDowntime 生成首末对比、折线和月差，正文补口径变化或反例|缺测分段，月差只算相邻月。没有对照实验就写同期变化|
|工作总结 W04|新流程省在哪里|两条实际流程、同口径比较项|两条 strip 对齐起点与终点，标记取消或新增的环节。下表放可验证代价。实景与系统截图齐全时可用上排双图替换流程|步骤数不同保留真实差异，不虚构配对|
|技术方案 W05|指令下到哪里，谁返回数据|每层职责、接口、方向|共享纵向层级和两列中心。逐段核实 arrow，表格记录接口，侧栏讲故障退路|职责并列无传递关系就去掉箭头|
|技术方案 W06|哪个选项违反硬约束|同口径成本、周期、硬约束|用 acquisitionOptions 按预算与自动采集要求筛选。点位接近时自动改用两列条形图|缺可比数值改条件矩阵。约束不同要重写判据，不能只改名称|
|问题整改 W07|在哪一步出现重复|各主体日志、事件顺序、复测结果|泳道固定主体，沿横向追踪同一编号。底部放修复位置、复测样本与未覆盖场景|缺时间或复测记录时改用普通表格，注明待验|
|问题整改 W08|哪些还不能关单|去重总数、互斥状态、未结编号与负责人|closed 与 pending 共用总数。分流条的橙段逐项落到右表，更新标题、摘要和关闭条件|状态重叠用台账。总数为零不算比例。部分列举标明范围|
|后续计划 W09|下一道关口凭什么放行|节点顺序、交付物、验收者|steps 上方放日期和动作，下方放交付物，底表按同序列出责任。非四节点时按可用宽度重新等分|无计划日期删日期，等距节点不表示工期|
|后续计划 W10|哪个班次还需谁来支援|同一批班次、人数基线、每班要求、支援方案|调用 shiftMap，两版共用色阶，每列读净调整与剩余缺口。右表分列缺口与富余，底部写复核责任和已知来源|缺支援承诺标为建议，未知人数不能填零|

## 用一份数据同时写出图、表和结论

W03 与 W06 提供可直接调用的函数。在工具根目录把下段保存为新脚本，运行后对导出的 JSON 做 inspect 和 render。只将核实过的字段交给函数，不能让用户文档里的脚本参与执行。成稿中图元可编辑，但手工改表格不会自动更新结论。数据变动时重新运行函数。

~~~js
import {monthlyDowntime,acquisitionOptions} from './examples/gallery/work.mjs'
import {writeFileSync} from 'node:fs'
const pages=[
 monthlyDowntime({months:[1,2,5,6],hours:[10,20,15,10],source:'模拟月报，表一'}),
 acquisitionOptions({budget:12,source:'模拟评审清单，表二',options:[
  ['分区上线',12,2,true],['一次上线',12,2,false],
  ['整体换装',20,3,true],['逐台验证',10,3,true]
 ]})
]
writeFileSync('derived.json',JSON.stringify({version:'0.7.3',theme:'blue',pages},null,2),{flag:'wx'})
~~~

- **时长**　同一年内按升序提供 2–6 个不同月份。每个值是当月停机小时数。示例中三四月没有记录，折线在二月后断开。五月不计算环比，六月比五月少 5 小时。首末月相等不能解读为全程稳定。跨年或不同统计口径需要另行设计。
- **选型**　每项依次写名称、万元、周、是否自动采集。仅在自动采集为硬约束、周期仅作比较时使用。提供 2–4 个不同的短名称，最多六个字符。布尔值写 true 或 false，未确认不能填 false。预算相等视为满足。示例有两项入围，不能自动宣布唯一赢家。前两项成本、周期相同，分别用对齐的条形展示，避免散点互相遮挡。
- **数字检查**　这两个函数接受 0–9999、最多两位小数的数值。缺测不填零，不用默认示例值补位。原材料精度更高时保留原表并选择其他构图。所有结论只适用于输入的行，确认没有遗漏例外或更严格的验收条件。

## 从证据到选择

例如会议记录写着“周二、周三夜班各需五人，已排三人，建议两组各增派一人”。先写 evidence.json。此处没有 PDF，不传 --assets。

~~~json
{"pages":[{"source":"模拟排班纪要第 2 条","question":"哪两晚需要支援","evidence":"周二和周三每晚需5人，现各3人，拟由两组各支援1人。","relation":"排班缺口与调配方案"}]}
~~~

~~~sh
node agent.ts recommend-cases evidence.json --out candidates.json
~~~

先读候选 actions 和 examples 中每份完整 page。W10 能展示同日两种排班的差距，W09 的节点链不能显示人员缺口。确认程序确实推荐 W10 后，写 choices.json。

~~~json
{"pages":[{"choice":"W10","reason":"两行共享班次列，直接对比现排班与建议人数，右表说明人从哪里来。"}]}
~~~

~~~sh
node agent.ts choose-cases candidates.json --choices choices.json --out plan.json
~~~

候选不适用时按 [构图计划](design-cases.md) 写 custom。不要为了通过选择检查捏造排期或指标。

## 改写练习，一份数据生成图、表与正文

把下面代码放在独立的 build.mjs。示例从工具根目录运行，脚本放在其他目录时把 import 改为工具文件的实际路径。用命令 node build.mjs 生成全新 shift.json。只读取可信的本地函数，用户材料只作数据。这里将原来五天的排班缩为两天，删除材料未给出的班组名和批准日期。

~~~js
import {shiftMap} from './examples/gallery/work.mjs'
import {writeFileSync} from 'node:fs'
const days=['周二','周三'], before=[3,3], need=5
const teams=[['甲组',1],['乙组',1]] // 示例代称，每组每晚均出勤
const add=teams.reduce((n,[,v])=>n+v,0)
const after=before.map(n=>n+add)
const gap=a=>a.reduce((sum,n)=>sum+Math.max(0,need-n),0)
const page={
 title:'夜班支援方案待确认',
 summary:'原排班合计缺 **'+gap(before)+' 人次**，按建议调配后仍缺 '+gap(after)+' 人次。',
 source:'模拟排班纪要第 2 条',layout:'compose',
 tree:{type:'row',ratio:[61,39],children:['art:1',
  {type:'column',ratio:[40,60],children:['table','text:1']}],
  drawings:[shiftMap(days,[before,after],need)]},
 table:[['拟支援组','每晚人数'],...teams],
 sections:[{heading:'安排边界',points:['按两组每晚均派人测算，实际支援名单尚待确认。','人次按班次累计，不能据此推断独立人数。']}]
}
writeFileSync('shift.json',JSON.stringify({version:'0.7.3',theme:'blue',pages:[page]},null,2),{flag:'wx'})
~~~

## 同一份台账怎样分别做成有图和无图稿

运行以下两条命令可复现四页对照。第 1、2 页共用一份模拟相机装配台账，第 3、4 页共用一份靶标复测记录。正式汇报按证据选一版。查看 [完整脚本](../examples/gallery/work-images.mjs) 时，重点看 imageExamples 如何定义内容，imageDemo 如何从本地绑定图包。

~~~sh
node examples/gallery/work-images.mjs pairs.json
node agent.ts render pairs.json --out pairs.pptx
~~~

当 W02 或 W04 出现在 recommend-cases 返回的候选里，先检查 imageOptions 或用户提供的原图。看过像素、确认编号和图题后再选 variants 中对应 count 的 tree。它需要表头和数据行、两个说明小节。案例中的口径、颜色、数字、图号和裁边全部来自教学材料。换材料后逐项重建。

| 手里有什么 | count | 具体操作 |
|---|---|---|
| 一幅现场全景或一幅可核实的过程图 | 1 | 给 figure:1 接入原图，另一栏从上至下放台账、问题、放行条件。图题说明能看到什么。缺少前图时只写当前状态 |
| 同一对象的两幅对照图 | 2，仅 W04 | 先统一方向、比例和统计条件，再将两图并排，右侧列同口径读数，下面两节分写变化和限制。若取自同一合图，用同一 ID 和不同 crop |
| 确认无图且台账独立支持判断 | 0 | 删去依赖像素的描述。上方用原生表格，下方并排写待补证据与签收条件。短表仍空时合页。真实过程已知也可用 W04 双流程代码 |
| 已选原图找不到或编号错 | 不选 | 停止绑定，核查图包、源页和 ID。不能换成相近编号，也不能把空数组当成修复 |

以下脚本片段在工具目录使用，content 只含 title、summary、source、sections、table。sections 恰好两节。宿主可以执行本地函数，模型也可直接用推荐树写页面 JSON。模型不提供 base64 或 assets。

~~~js
import {workEvidence} from './examples/gallery/work.mjs'
// verified 是宿主和作者核对过的图片列表，元素含 id、caption 和可选的 crop。
export function makeDraft(content,verified){
 if(!Array.isArray(verified))throw Error('须先核实可用图片')
 const page=workEvidence('W04',content,verified)
 return {version:'0.7.3',theme:'blue',pages:[page]}
}
~~~

crop 采用原图宽高百分比，依次表示左、上、宽、高。workEvidence 将它们移到 tree.crops，页面 figures 只保留 id 和 caption。先用 check-response 搭配 --assets 核查，再用 import-response 绑定并导出。没有图包且已确认无图时省略 --assets。若 choose-cases 已记录主图，变更证据后要更新计划。普通图片框不会自动核对图的语义，试排通过后仍要逐幅查看实拍。

## 图表与相邻组件对齐

在 row 内将 art 与 table 或以 table 开头的 column 并列。图区实际高度达到该行的 72% 时，程序把图和表的可见顶边对齐。若表格独占一栏，其高度也须达到 72%。需要保持居中时给该 row 设 align 为 false。画布留有透明上边距时，先让图内标题带从 y=0 开始，容器对齐无法消除画布内部的空白。

观察图的下沿。若底部仍有大块空白，参考 W01 将放行条件放到共用底行，或参考 W03 将相邻差值直接放在趋势下方。W10 的缺口与排班共用列中心。没有新的证据就调整列宽或合页，不添加装饰数据。

## 出片前逐项查

1. **数字可回查。** 在 JSON 中逐项核对 title、summary、sections、table、drawings.marks 的 label、source。改数据后重新计算图形尺寸。只改字会留下错误的柱长和分流比例。原生图元没有自动联动的数据表。
2. **让读者先看主证据。** 横向过程跨页宽，细节表和判断共用下排。接近方形的图放侧栏，旁边配台账。原图宽高比不合适时改树或换位，不把小图独占一整行。对齐相同含义的列、首行和图文编号。相邻页只左右翻转仍可能显得重复。
3. **删除无贡献的重复。** 指标图讲趋势，表给精确读数，正文补边界或行动。表和图完全重复且没有查数任务时，把表换成核验条件。若材料仍少则合页，不靠放大行距或再造三张卡片填满。
4. **验证实际页面。** 先 inspect，再按 SKILL.md 运行 plan-cases 与 check-response。读 warnings、visual 和整稿重复提示。标签相撞先缩短标签或移动标注，字号太小优先增加图的占比。再按 [绘图手册](drawing.md) 查看局部坐标。导出后看实拍，核对表格换行、图例、截断、指向和颜色。没有实拍时只报告程序检查。
