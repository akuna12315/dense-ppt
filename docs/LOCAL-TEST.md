# Dense-PPT v0.7.7 本地验收单

请在 Windows 本地会话执行。只用公开模拟数据。不要覆盖已有文稿，不要上传工作资料、历史快照、绝对路径、令牌或完整环境变量。结果用 PASS、FAIL、BLOCKED，缺少环境或没跑的项目列为 BLOCKED。

## 可直接发给测试会话

> 请在全新的 Dense-PPT v0.7.7 副本中按 docs/LOCAL-TEST.md 依次执行 T01 到 T06。先记录版本和环境，保留失败现场，不改源码或降低断言。每项给预期、实测、证据和结论。没有桌面或模型权限的步骤标为 BLOCKED。最后给开发会话一份脱敏回执。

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

通过条件为 Node.js 至少 24.12、各命令退出码 0、62 项测试全部通过、隔离自检后正式项目 revision 仍为 0。用 Edge 或 Chrome 打开 dist 下的 HTML，确认文字可读、四页切换与导出可用。禁止把无法打开的页面算作通过。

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

分别使用两张公开模拟页截图，在宿主中只提供图片，不提供源文件和答案。请模型指出图表位置、曲线颜色、横纵轴单位及有无流程箭头。第二页应能找到右侧两图、月份与安时、蓝色样本和绿色预测。第三页应识别三个并列指标和无流程箭头。对照截图逐项记录，不把服务返回 200 当成识别正确。宿主、模型接口与渲染器的结果分开报告。未经授权不切换到外部服务。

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

优先报告数据丢失、覆盖、导出损坏、隐私泄漏。其次报告布局错误和视觉问题。附图只需失败页和必要局部。未执行项说明缺少的条件。
