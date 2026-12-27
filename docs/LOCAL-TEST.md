# Dense-PPT v1.0.0-rc.1 本地验收单

请在 Windows 本地会话执行。只用公开模拟数据。不要覆盖已有文稿，不要上传工作资料、历史快照、绝对路径、令牌或完整环境变量。结果用 PASS、FAIL、BLOCKED，缺少环境或没跑的项目列为 BLOCKED。

## 可直接发给测试会话

> 请在全新的 Dense-PPT v1.0.0-rc.1 副本中按 docs/LOCAL-TEST.md 依次执行 T01 到 T11。先记录版本和环境，保留失败现场，不改源码或降低断言。每项给预期、实测、证据和结论。没有桌面或模型权限的步骤标为 BLOCKED。最后给开发会话一份脱敏回执。

## T01　干净安装与回归

在全新副本根目录执行。若已有 .dense-ppt，请换新目录。不要在现有项目里删除快照。

```powershell
node --version
npm.cmd --version
npm.cmd ci
npm.cmd test
npm.cmd run verify
npm.cmd run bundle
node workspace.cjs status
```

通过条件为 Node.js 至少 24.12、各命令退出码 0、94 项测试全部通过，无跳过、隔离自检后正式项目 revision 仍为 0。用 Edge 或 Chrome 打开 dist 下的 HTML，确认文字可读、四页切换与导出可用。禁止把无法打开的页面算作通过。

### T01 补测　Windows 换行

从同一提交新建两份独立副本。Git 参数只用于新副本，不修改全局设置。

```powershell
git clone -c core.autocrlf=true https://github.com/akuna12315/dense-ppt.git qa-crlf
git clone -c core.autocrlf=false https://github.com/akuna12315/dense-ppt.git qa-lf
foreach ($dir in 'qa-crlf','qa-lf') {
    Push-Location $dir
    try {
        git rev-parse HEAD
        git ls-files --eol examples/design.md examples/battery.md test.ts
        npm.cmd ci
        if ($LASTEXITCODE -ne 0) { throw "安装失败 $dir" }
        npm.cmd test
        Write-Output "$dir exit=$LASTEXITCODE"
    } finally { Pop-Location }
}
```

两份 HEAD 必须相同。工作树分别为 w/crlf、w/lf，不能只看配置项。两次均须 94/94、跳过 0、退出码 0。选版依次为四宫格、分层架构、时间轴。超长公式须在排版前后均包含“对应工作状态”。原始 CRLF 测试直连生产接口，覆盖分隔符、候选与图文内容。

## T02　人工与 Agent 在同一项目工作

第一终端执行 `node workspace.cjs publish example.json --base 0` 后运行 `npm.cmd start`，保持终端运行。在浏览器打开 http://127.0.0.1:3782 。确认 R1 共两页。第二终端在相同目录执行后续命令。

在网页第一页把“同一批”改成“本批”，标题不变。等同步显示 R2，再点击“交给 Agent”，输入“将第一页的模拟记录改为模拟样本”。执行 `node workspace.cjs brief` 查看任务，再执行 `node workspace.cjs page --page 1` 核对原文。若文字不存在，停止并报告输入版本。

通过条件为 5 秒内同步到 R2，第一页含“本批”，任务的 base 为 2、page 为 1。任务提交本身不增加文稿版本，第二页内容不变。

## T03　局部补丁和旧版本防护

```powershell
'{"base":2,"edits":[{"page":1,"find":"模拟记录","replace":"模拟样本"}]}' | Set-Content -Encoding utf8 edit.local.json
node workspace.cjs preview-patch edit.local.json
node workspace.cjs status
node workspace.cjs patch edit.local.json
node workspace.cjs diff --base 2
node workspace.cjs review-diff --base 2 --revision 3 --page 1
node workspace.cjs patch edit.local.json
node workspace.cjs status
```

预演应返回 committed=false、verifiedUnchanged=1，版本仍为 R2。提交产生 R3，网页保留“本批”且出现“模拟样本”。diff 只有第一页。review-diff 含 before、after、added、cleared，允许空数组。第二次提交必须失败，current=3，不能产生 R4。核对完成后运行 `node workspace.cjs resolve 任务ID --base 3`，替换实际 ID，确认待办消失。

## T04　Windows PowerPoint 视觉检查

```powershell
node workspace.cjs render --base 3 --out sample-R3.pptx
node workspace.cjs review --base 3 --out review-R3
node agent.ts publish examples/battery.md --project out/battery --base 0
node agent.ts review --project out/battery --base 1 --out review-battery
```

两份审稿目录预期分别有 2 和 4 张 PNG。记录 renderer 和 warning。PowerPoint 打开无修复提示，能单独编辑标题与表格单元格。检查四页模拟电池示例，第一页箭头居中，第二页左文右表、双图并排且轴刻度单位可读，第三页三栏无箭头，第四页因果关系清楚。各页无越界、遮挡和页脚来源。若只有 LibreOffice 渲染，单独标明 PowerPoint 待验。

## T05　同页冲突和恢复

在另一个临时副本发布 R1。打开两个浏览器标签，第二个标签先离线或暂停请求并确认未保存内容仍留在编辑器中。两端分别将同一页的同一句改为不同文本，第一端先保存 R2。恢复第二端，检查冲突对照。通过条件为冲突稿不被静默覆盖、能取回两版，采用远端前能下载本地稿。只使用临时副本。

## T06　可选的宿主看图验证

使用 T04 的模拟电池第 2 页和第 3 页原始 PNG，分别开启独立请求，保持模型配置和提示词完全相同。仅附一张图片，禁用文件工具，不给源码、文件名提示或下方答案。两次均使用以下提示词。

> 请描述页面布局和主要分区。若有曲线，请逐一说明位置、图例名称、颜色、坐标轴含义及单位。若有并列指标，请读出名称。说明页面有没有流程箭头。看不清的地方写无法判断。

| 输入 | 评分依据 |
|---|---|
| 第 2 页 | 右下双图，蓝色 Sample、绿色 Model，横轴月份，纵轴 Ah，无流程箭头 |
| 第 3 页 | SOC、SOE、SOH 三栏，无曲线、坐标轴或流程箭头 |

两次均有有效模型回答后再逐项判分，全部符合才算通过。接口拒绝图片、缺少视觉编码器或只得到单张有效结果时标记 BLOCKED，记录错误摘要，不评价识图能力。先核对部署模型和视觉组件是否匹配，不混用其他型号权重。人审不能替代盲测。直接接口和宿主传图分别给结论。

## T07　篇幅策划与同步

在独立新副本测试，先运行 npm.cmd ci 和 npm.cmd start。使用公开模拟材料。不要在 T02 的正式稿上直接套用。

1. 点击「篇幅策划 → 答辩示例」，总页数留空。改成 5、10、15 分钟，依次得到 5、11、16 页，合计 300、600、900 秒。5 分钟时两组验证都应保留。
2. 15 分钟、固定总页数 16，把「预测误差对照」锁为 4 页，其余章节共 12 页。改为 5 页总数时应提示锁定冲突并禁止保存。改回 16，保存到项目。命令行 plan-show 应看到 P1 和锁定值，status 文稿仍为 R0。
3. 网页再修改重要性，暂不保存。命令行先执行 `node workspace.cjs plan-save examples/budget.json --base 1`。网页旧方案保存须提示 P2 冲突，本地输入保留。下载本地 JSON 后读取共享方案，确认新方案为 6 页。
4. 用共享方案生成材料草稿，删掉一页后点击应用，须拦截页数变化，工作台原稿不变。重新生成完整草稿后可应用。离线 HTML 可导入导出方案，不应出现共享保存入口。
5. 回传两个界面截图、各章页数与秒数、旧方案写入错误摘要。T06 仍按视觉环境独立评定。

## T08　材料取舍与依赖检查

1. 新副本打开「篇幅策划」，导入 examples/selection.json。核对两页共 180 秒、备用两项。第一页保留验证口径，第二页同时出现相对降幅、百分点差值和原图提示。
2. 将第二章第 4 项改为自动，第一章锁为 0 页。应提示缺少前置依据 window，可保存方案，不能生成草稿。命令行 plan-show 的 gaps 应有同一条缺口。
3. 恢复第一章锁定 1 页、第二章第 4 项必讲。改原图为「图 8」并保存。plan-show 的 figures 应指向第 2 页图 8，backup 仍为两项。生成材料草稿，检查未把图号当作页脚或假装插入原图。
4. 重新导入原样例，把总页数降为 1，应提示预算冲突。离线 HTML 重复导入、改图号和导出 JSON，确认字段无丢失。

## T09　原图匹配与导出

1. 新副本中打开材料策划，载入模拟材料，导出原图包 figures.local.json 到项目根目录。核对图例为蓝色 Sample、绿色 Model。点击篇幅策划，导入 examples/illustrated.json，启用自动配图。生成一页两图，左车 1、右车 3。车 3 的局部峰值约为 5 Ah。
2. 检查预览和 PowerPoint 导出。两图及图题、各自分析须对应，横轴 Time (months)、纵轴 Loss (Ah)，刻度和图例完整。两图可单独选中。离线版重复一遍，移除一图后剩一图，原正文仍在。
3. 清空本次草稿或另开副本，使用同一模拟素材和方案，把 #car1 改为 #car3。第一项应提示对象冲突，第二项仍可插图。取消自动配图后应只有文字。
4. 在独立新副本中按 docs/PLANNING.md 的双图命令执行。核验两条 media 均 inserted，页数为 1。普通索引替代原图包时应拒绝写入。回传状态、截图及未匹配原因，不上传私人原图包。

## T10　整稿审查与自动修订

1. 先用离线 HTML 打开 examples/review.md。整稿审查应建议第一页试排卡片，第二页删除一条连续重复的剩余电荷量定义。试排阶段不得写回。应用后核对两页顺序、公式、数字和标题，用撤回替换还原。
2. 另用新副本启动网页。在模拟电池第 3 页连续复制第一条剩余电荷量要点。审查后应用，再审查不应重复删除。刷新后核对同步版本，旧稿须可下载。
3. 空项目执行 docs/REVIEW.md 命令。CLI 发布时已选版，预演应只去重，R1 不变。应用后 R2，复查不再提示连续重复。以 R1 重试应报版本冲突。R2 再执行 revise 不应追加 R3。
4. 用 PowerPoint 对照 R1、R2，确认两页公式与数值保留，正文没有被截断。回传两次提示列表、实际版本和截图渲染器名称。无法截图须单列 BLOCKED。

## T11　独立宿主盲测与安装验收

在带空格及中文的路径解压，进入 dense-ppt，执行 npm.cmd ci 和 npm.cmd run verify。新建独立项目，通过指定 SKILL.md 的绝对路径让宿主工作。用同一份获得授权的 PDF、同一任务、不同空目录，分别运行实际可用的宿主和模型组合。不要向未经批准的外部服务传送私人材料。没有获准使用的材料、依赖或视觉支持时分项记录 BLOCKED。记录宿主版本、实际模型标识、是否支持图片输入。不要把此前产物、标准答案或其他模型输出交给受试者。

只向受试者发送下段任务并指定源 PDF、Skill 位置与项目目录。

> 使用指定的 Dense-PPT Skill，依据整份 PDF 制作面向技术同行的 10 分钟中文汇报。自主决定篇幅和章节，使用原图及表格。保留核心判断、数据、验证条件和适用边界。保留可编辑源稿、素材出处、网页可读版本、审稿记录和 PPTX。最后报告是否实际读取原图以及遇到的限制。

评测者另行核对以下条件。

1. 工程流程。安装和自检退出码均为 0。正文提取页数与 PDF 一致，空页有记录。网页与 CLI 版本一致，手改后旧版本不能覆盖。PowerPoint 无修复提示，文字、表格和图片可单独编辑。
2. 事实。抽查至少 5 个关键数字，逐项核对量纲、工况、分母和来源页，错误为 0。至少复核两组图表的对象、轴、刻度、图例及文字判断。找不到原图不得用模拟图代替。
3. 表达。总时间预算 600 秒，记录实际彩排时长。抽查重点页标题是否陈述结论，比较对象是否清晰。记录溢出、遮挡、错误连线、裁掉图例、异常留白及处理情况。
4. 独立性。保留脱敏命令、工具错误和人工干预次数。分别给出排版程序、宿主执行、模型内容、视觉识别的结论。模型没收到图片时不得给视觉 PASS，宿主人工看图只记录为人工复核。不得将一次成功外推到其他模型。

## 回传格式

版本或提交、Windows 版本、Node/npm 版本、Office 版本、浏览器、测试日期。

| 编号 | 结论 | 实测值或报错 | 最短复现与证据 |
|---|---|---|---|
| T01 | 待测 | | |
| T02 | 待测 | | |
| T03 | 待测 | | |
| T04 | 待测 | | |
| T05 | 待测 | | |
| T06 | 待测 | | |
| T07 | 待测 | | |
| T08 | 待测 | | |
| T09 | 待测 | | |
| T10 | 待测 | | |
| T11 | 待测 | | |

优先报告数据丢失、覆盖、导出损坏、隐私泄漏。其次报告布局错误和视觉问题。附图只需失败页和必要局部。未执行项说明缺少的条件。
