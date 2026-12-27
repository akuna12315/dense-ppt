# 整稿审查与自动修订

网页预览区下方点击「整稿审查」。点击问题页标题可以定位到编辑器。审查读取当前工作稿，联网工作台同时读取共享项目最新保存的篇幅方案。离线 HTML 不读取共享方案。试排不会写回，点击「应用修订」后走原有同步流程，仍可用「撤回替换」。审查期间如果文稿或共享方案更新，请重新审查。

## Agent 操作

以下命令在安装依赖后的空项目运行，使用故意重复了一项的模拟材料。已有项目先查 status，不要覆盖用户稿。

```sh
node workspace.cjs publish examples/review.md --base 0
node workspace.cjs review --base 1
node workspace.cjs revise-preview --base 1
node workspace.cjs revise --base 1
node workspace.cjs review --base 2
node workspace.cjs review-diff --base 1 --revision 2
```

- review 返回 issues 和逐页布局。加 --out review-R2 可将该版本导出并尝试截图，须指定新目录。--page 2 可限制输出。默认的 visualReviewed 为 false，程序没有识别图片像素或判断事实真伪。
- revise-preview 返回 before、changes、skipped、after，不保存。revise 重新试排并核对版本，只有发生修改才追加版本。以 applied 和 revision 为准。版本冲突时重新读取并预演。
- 使用篇幅方案时，在 review、revise-preview、revise 后追加 --plan 1，将 1 替换为当前方案号。核对计划的判断和证据原句，查找素材编号或图号。页数不符时暂停逐页比对。页数冲突或声明的依赖缺口会阻止写入。无方案的稿件可省略此参数。
- review-diff 按相同页序和唯一标题配对，列出消除与新增的问题，不对历史版本套用当前计划。

## 修订边界

只有并列文字页允许自动修改。同一小节相邻且完全相同的单行项目可保留一份。未锁定的分栏或分行可试排卡片。保留原有显式版式、图片、表格、流程及顺序。只有问题数减少、没有新增问题、正文最小字号未下降且标题、页数、内容关系不变才采用。没有通过的候选保留原稿。

跨页同标题、同结论、重复要点、同图异名、图题与对象或指标冲突只提示。相同原图按内嵌数据识别，重新编码或裁剪后可能无法匹配。两栏各有一图时分别检查，共用一段结论时按组核对。计划原句被改写或证据改成图表时可能提示未匹配。人工或宿主应回查来源、量纲、图例、工况和结论边界。对比结论与总结页可保留必要重复。
