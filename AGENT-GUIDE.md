# Dense-PPT 1.0.0-rc.1 · 宿主 Agent 调用指南

第一次接手请先读 [开发交接与 Qwen 使用指南](docs/HANDOFF.md) 第 3 至 6 节。

宿主负责读材料、决定每页观点和证据、写页面输入、审阅候选并判断何时修改。Dense-PPT 在本机执行确定性排版、检查和文件生成。工具无需模型配置、API 密钥、浏览器或后台进程。

首次安装和 PDF 输入见 [安装说明](docs/INSTALL.md)。先用 [T11](docs/LOCAL-TEST.md) 的同一任务进行独立宿主验收，区分宿主模型表现与排版工具的结构检查。

## 放入工作区

解压 Skill 包，保留完整的 dense-ppt 目录。若宿主支持技能目录，将该文件夹置于宿主配置的技能搜索路径并按宿主要求重新加载。若宿主可读文件并执行本地命令，也可将其放在项目的 tools 目录，要求宿主先读 dense-ppt/SKILL.md。运行环境需要 Node.js 24.12 或更新的兼容版本。首次使用先在项目根目录运行 npm ci。

这是通用文件型 Skill 和命令行工具。当前未提供特定宿主的插件安装器或 MCP 服务。未在 DeepSeek Harness 实机验证自动发现。

## 给宿主的一条试用指令

> 请读取工作区 tools/dense-ppt/SKILL.md，使用它处理 tools/dense-ppt/examples/design.md。先试排并检查候选，确认三页依次适合四宫格、分层架构和时间轴，再导出一份可编辑的三页 PPTX。保留源稿并说明仍需复核的内容。

## 命令行自测

在解压出的 dense-ppt 目录运行下列命令。也可在其他目录使用 agent.ts 的绝对路径，输入输出路径相对于调用者当前目录。

```sh
node agent.ts components
node agent.ts components cards
node agent.ts inspect examples/design.md
node agent.ts render examples/design.md --out output/demo.pptx
```

如需指定候选，在试排后创建 picks.json。例如 `{"1":1}` 表示第 1 页采用候选 1，即第二个方案，其他页沿用首选。只选实际返回的编号。

```sh
node agent.ts render examples/design.md --choices picks.json --out output/revised.pptx
```

## 调用约定

- 输入支持 Markdown、页面 JSON 或受支持的 Mermaid 流程图。用单个短横线替换文件名可从标准输入读取 UTF-8 文稿。不要把密钥、原始二进制文件或用户原始文本当成命令拼接。
- components 读取组件定义。inspect 仅输出诊断，不写文件。render 需要 --out 指定新的 .pptx 路径。已存在时拒绝覆盖。
- 每次调用标准输出为一条 JSON，成功时退出码 0，失败时退出码 1，错误包含 ok=false 和 error。请单独读取标准错误，避免混入运行时提醒。
- pages 中的 candidates 给出可用编号、字号、留白和相对分数。fixed 表示原图、图表或指定版式已锁定。warnings 和 review 可有待复核项，ok 仅代表排版执行成功。
- 网页是可选的人工编辑器。选择“JSON / Mermaid”可追加最小语法示例、检查源稿、导出组件手册。网页与命令行均不连接模型。
