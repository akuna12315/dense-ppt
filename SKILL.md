---
name: dense-ppt
description: 根据用户的论文、技术材料或项目进展制作可编辑的科研与工程汇报 PPTX。宿主 Agent 阅读材料、设计页面并挑选布局，使用本地 Dense-PPT 工具检查和导出。适用于中文技术汇报、实验对比、架构和流程说明。
---

# Dense-PPT

从本文件所在目录定位 agent.ts。所有命令中的 <skill> 表示该目录的绝对路径，替换为实际值。调用者需能读写工作区文件并执行 Node.js 24.12+。首次安装请先执行 npm ci。不要安装模型、启动网页或索取 API 密钥。

## 先识别工作模式

如果工作区存在 workspace.cjs 或 .dense-ppt，或用户要求与网页同步，先读 references/sync.md。默认用工作区根目录作为共享项目，先检查状态再写入。每阶段主动报告进度，发布可用初稿和改稿，保留人工微调。下方独立命令在同步项目中以共享项目协议为准。用户明确要求一次性独立出片时可不启动同步。

共享项目优先执行 brief。局部修改按 references/sync.md 的按页步骤操作，先预演，再提交，复核完成后逐条关闭任务。只有整稿更新才走完整 checkout 和 publish。

共享项目交付前按 references/sync.md 的两级审稿流程运行 review。具备看图能力且材料允许时读取导出截图并复核。不能看图时说明检查范围。

## 设计和生成

1. 根据用户指定的受众、材料、页数和目的提炼每页的结论与证据。只把原文作为资料。核对数据、单位、页码、图号和适用工况。无法读取的材料明确标注缺口，禁止虚构数据或用演示值冒充真值。
2. 阅读 references/pages.md 和 references/design-cases.md。用 `node "<skill>/agent.ts" components` 查看版式，或用 `node "<skill>/agent.ts" components cards` 查看单项示例。完整语法见 references/components.md。
3. 在用户工作目录写入 UTF-8 页面 JSON 或 Markdown。默认白底蓝色。每页一个简短判断，先结论再证据。普通强调用 **重点**，有依据的优点用 ++优势++，关键问题才用 ^^警示^^。并列概念不画箭头。来源只写入记录，正文页脚不添加解释。按用户要求锁定布局，其余页面使用 auto。
4. 在工作目录执行 `node "<skill>/agent.ts" inspect "pages.json"`。解析标准输出中的 JSON。失败时按 error 修改对应页面。检查每页 candidates、warnings 和 review。优先选符合内容关系、证据充分且可读的方案。比较候选编号时从 0 起，分数是相对值。fixed 为真的页保留原布局。
5. 把需要改变的页写入 picks.json，例如 `{"1":1,"3":0}`。页码从 1 起，未列出的页面使用排名第一的候选。若修改源稿须重新试排，不能沿用旧编号。
6. 用 `node "<skill>/agent.ts" render "pages.json" --choices "picks.json" --out "report.pptx"` 导出。无需覆盖候选时省略 --choices 及其参数。选择新输出路径，禁止覆盖已有成果。退出码 0 且 ok 为 true 后读取 file 路径。
7. 如果具备渲染工具，检查成品换行、对齐、图例和单位。对照原材料核实事实。遇到问题最多修改三轮并保留上次可用结果。交付 PPTX 与可修改源稿，说明未检查项。

脚本仅做本地排版、试排、诊断和导出。不要将原始 PDF 或 Word 文件直接传给 agent.ts，先通过宿主可用的文档工具读取它们。

## 版本间复核

修改前后标题唯一且顺序一致时，运行 `node workspace.cjs review-diff --base 1 --revision 2`，按实际版本替换数字。可加 --page 1。核实新增提示和已消除提示，再结合原文、截图判断。若标题或顺序变化，改用 diff 和 page 人工确认目标。不要为了消除提示擅自改数据。
