# Dense-PPT

[工作汇报实作手册](references/work.md) · 运行 `node agent.ts designs 工作汇报 --out work.json` 获取十个可执行案例，按编号如 W08 可单独导出。

[离线页面案例库](examples/gallery/index.html)　下载 HTML 后可搜索、放大预览并保存单页 JSON。Agent 可直接运行 `node agent.ts cases "技术路线"`，详见[案例使用方法](references/design-cases.md)。案例使用虚构数据。

**新会话从这里开始**　[开发交接与 Qwen 使用指南](docs/HANDOFF.md)包含职责分工、可复制任务、输入样例、项目同步和代码导航。

用 Markdown、页面 JSON 和 Mermaid 流程图制作可编辑的中文技术汇报。Agent 提炼观点和选择版式，HTML 工作台支持手动微调。两端共用一份有版本记录的项目稿。

**v1.0.0-rc.1** 已加入本地 PDF 全文索引、指定页原图提取和独立 Skill 打包。见[安装步骤](docs/INSTALL.md)、[整稿审查](docs/REVIEW.md)与[宿主验收](docs/LOCAL-TEST.md)。当前发布候选已验证通用命令行，第三方宿主兼容性需单独验收。

[工程图绘制与数据示例](references/drawing.md)　运行 `node agent.ts designs --out samples.json` 导出六页自包含样稿，运行 `node agent.ts render samples.json --out samples.pptx` 生成可编辑演示文稿。

新稿可在 Windows 上用 PowerPoint [渲染多种候选并由宿主看图选择](references/compose.md#候选实拍)。`proof` 输出逐页候选图，`pick-proof` 保存所选的可编辑稿及选择记录。

读图助手支持 `agent.ts extract-plates` 保留分图并提取合图候选，`agent.ts figure-guide` 另存原图与百分比网格预览。使用方法见 [SKILL.md](SKILL.md#长材料的篇幅策划)。合图按几何位置推测，使用前应核对源页。

## 论文图解案例

[一张图的单页速讲与四页精讲](references/figure-reading.md)展示如何定位证据、按讲述时间取舍、保留可编辑标记。包含两份样例的本地重建方法。单图自动图文分区已进入共用引擎。模型原始响应可经 agent.ts import-response 导入并绑定原图，再按文稿分别试排。

## 从 PDF 开始

先索引全文，按 pages.json 中的 PDF 物理页码选择原图。以下第二条命令以包含第 3、7 页的材料为例。每次输出指定新目录。

```sh
node workspace.cjs extract paper.pdf --out scan.local
node workspace.cjs extract paper.pdf --out figures.local --figures 3,7
```

宿主阅读 material.txt，核对图题和原始数值，按[篇幅策划](docs/PLANNING.md)写出方案。plan-draft 可传 --assets figures.local/figures.local.json。图片只取位图候选，文字提取不含 OCR。请在独立工作目录处理私有文档。

## 快速开始

需要 Node.js 24.12+ 和 npm。首次安装需要访问 npm 或可用镜像。生成、审稿与网页编辑均可在本机完成。核心无需模型凭据。

```sh
npm ci
npm run verify
npm start
```

访问 http://127.0.0.1:3782 。Windows 安装依赖后也可双击 start.cmd。空项目显示内置示例，编辑或点击“立即同步”后才写入项目。已有文稿时先检查当前版本。

## 先试篇幅策划

在网页点击「篇幅策划 → 答辩示例」，或运行 `node workspace.cjs plan examples/defense.json`。同一批模拟材料按 5、10、15 分钟分别安排 5、11、16 页。每页保留判断、证据和时间，未入选的章节单独列出。先保存方案，再决定是否写入正式文稿。

## 让 Agent 接手

安装 [dense-ppt 技能](docs/INSTALL.md) 后，下面这句话就能发起任务。

> 用 dense-ppt 把这份报告做成 20 页技术汇报，重点讲验证方法、实测结果和剩余风险。

技能负责提取证据、阅读候选、比较自拟布局、整稿试排和导出。已有稿只需说明修改范围。

让能读写本地文件并执行 Node.js 的宿主读取 [SKILL.md](SKILL.md)。已有项目先读 brief。以下演练使用全新目录，首次发布前确认 revision 为 0。

```sh
node workspace.cjs brief
node workspace.cjs publish example.json --base 0
node workspace.cjs page --page 1
node workspace.cjs review --base 1
node workspace.cjs render --base 1 --out demo.pptx
```

用网页改动一页正文并等到同步显示 R2，再执行下列命令。两版的页数、标题和顺序需一致，标题须唯一。

```sh
node workspace.cjs diff --base 1
node workspace.cjs review-diff --base 1 --revision 2 --page 1
```

added 和 cleared 分别列出新增与消除的结构提示。诊断只衡量排版，不能判断图文论证。review 加上 `--out review-R2` 可在新目录输出审稿材料，需要 Windows PowerPoint 或 PATH 中可用的 soffice 和 pdftoppm。只有具备看图权限的宿主实际审阅后才能报告视觉结论。

## 交付和开发

- [共享项目、版本冲突与按页修改](SYNC.md) · [组件语法](references/components.md) · [本地验收任务](docs/LOCAL-TEST.md)
- [电池状态示例](examples/battery.md) · [流程图输入](examples/flow.md) · [结构化页面](example.json)
- `npm test` 运行测试。请串行运行，集成测试会临时监听本机端口。
- `npm run bundle` 生成 dist 下的单文件 HTML，可离线编辑与导出。共享项目同步需要本机服务。
- 工作台源稿与导出的 PowerPoint 文件各自独立。请保留 .dense-ppt 目录。快照可能包含完整原图，请勿提交私有稿件及审稿输出。
- 本项目原创代码按 [Apache-2.0](LICENSE) 分发。依赖各自保留原许可。npm 安装后由 tools/pdf.cjs 从 pdfjs-dist 复制浏览器资源和许可证。package.json 中 private 防止误发 npm，不影响 GitHub 源码使用。

## 按材料选构图和试排

运行 node agent.ts designs 热像 检索设计说明，node agent.ts designs T15 查看含示例的构图。[100 页设计索引](references/atlas.md)按九类关系组织。10 个图文案例与 6 个[原生绘图案例](references/drawing.md)配有可执行示例。示例图片需按原图编号绑定。推荐流程在 recommend-cases 的 inspiration 返回相关说明，符合材料条件时在 candidates 返回可选案例。

新建稿可执行 node agent.ts fit-response draft.json --assets figures.local.json --out trial.json，比较同一批证据在不同宽高比例下的试排结果。仅对 compose 试排，不覆盖已有文件。追加 --plan plan.json 时，根据所选案例为可比较表格试排同源柱图，保留原表。正文和证据不变。局部放大可用 insets，需先看图核实选区。coveragePct 表示近似占用率，不能替代视觉或事实核验。非组合页仍须 check-response 和预览。

## 组合布局

[递归分区与组件用法](references/compose.md)介绍如何在同一页组合大数字、横条图、表格、原图和文字。运行 node agent.ts components compose 查看 JSON 示例。用 node agent.ts check-response draft.json 逐页检查模型文稿，不写项目文件。
