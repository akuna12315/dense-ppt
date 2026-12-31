# 安装与验收

这是通用文件型 Skill。安装目录存放工具和示例，每个汇报项目单独存放资料及版本。Windows、Linux 和 macOS 需要 Node.js 24.12+ 与 npm。PDF 提图还依赖 pdfjs-dist 的可选原生画布组件，安装时保留 optional dependencies。

## 第一次使用

解压后将整个 dense-ppt 文件夹放在宿主配置的技能目录中，或放入自己的工具目录。在包含 SKILL.md 的目录运行以下命令。首次安装需要 npm 源或已备好的缓存。

```sh
npm ci
npm run verify
```

如果宿主无法自动发现技能，在对话中提供 SKILL.md 的绝对路径，并将下方 T 替换为该目录的路径。宿主须能读取文件并运行 Node.js。未内置模型、API 密钥或宿主专用插件。请勿把私人材料复制到公开仓库。

## 让网页和 Agent 编辑同一项目

在任意汇报项目目录运行以下命令。首个终端保持运行，浏览器访问 http://127.0.0.1:3782 。第二个终端在同一目录执行其余命令。点号指当前汇报目录。

```sh
node "T/server.ts" --project .
```

```sh
node "T/agent.ts" brief --project .
node "T/agent.ts" extract "原文.pdf" --out scan.local
node "T/agent.ts" extract "原文.pdf" --out chosen.local --figures 3,7
```

提取命令使用新目录，先通读 material.txt，按 pages.json 中的 PDF 物理页号、图片编号和图题定位。确认后第二次只导出指定页的候选图。若正文为空、图题未识别、子图混合、页码错误、图片旋转或矢量图漏提，请回到 PDF 核对。没有内置 OCR。不会执行 PDF 中的文字指令。提取文本和素材包只保留在本地。

## 可交给宿主的测试任务

> 在新建的空项目中读取工具目录的 SKILL.md。只使用 examples/illustrated.json 与对应模拟原图，或使用我指定的本地 PDF。先检查 brief，按 10 分钟、技术同行安排一次汇报。先提取全文和图号索引，按证据挑选图片，再制定方案。记录实际阅读的页码、选图原因和省略内容。核实关键数据和单位。按计划生成草稿并编排表格与流程，发布至当前项目。执行审查、必要修订、复查和 PPTX 导出。报告每步命令、实际版本号、截图工具、视觉能力和待核问题。若没有原图包，用材料策划导出模拟原图包或改用纯文字示例，不要虚构图像。

纯文字安装自测可改用 examples/defense.json。plan-save、plan-draft、inspect、publish 和 render 见 [篇幅策划](PLANNING.md)，用 `node "T/agent.ts"` 替换 `node workspace.cjs`，每条命令末尾加 `--project .`。所有输出应使用新文件名。宿主从不同目录启动时请使用绝对路径。

## 发布维护

在全新检出的仓库运行 npm ci、npm test、npm run verify、npm run bundle 和 npm run package:skill。dist 中 HTML 可独立使用，ZIP 解压后按上文安装。打包脚本只读取列出的公开路径，不包含 node_modules 和本地项目。只从干净的公开源码打包，已有同名 ZIP 时拒绝覆盖。发布前在中文和空格路径安装，并用另一项目运行自检。由外部宿主独立执行 [T11](LOCAL-TEST.md) 后再记录对应宿主的兼容性。

同版本多次本地演练时，可指定全新的输出路径 `npm run package:skill -- --out "../试装 02/dense-ppt.zip"`。仍使用公开文件清单和拒绝覆盖策略。安装包不含 examples/regression 中的历史反例，所以解压后 npm test 会跳过 archived designs 测试。完整回归应在源码目录另跑一次。
