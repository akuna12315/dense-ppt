# 页面输入速查

普通页面使用一个一级标题、一句摘要、若干二级标题和分点。用单独一行的三个短横线分页。摘要与正文用双星号突出局部关键词。@ 行记录出处。可在文件首行写 `<!-- theme:blue -->`。blue 是白底蓝色主调，rmb 为合色，rmb50、rmb20、rmb10、rmb5、rmb1 为各面额配色，classic 为经典蓝绿。命令行不指定时使用 blue。

JSON 示例

```json
{"version":"0.7","theme":"rmb50","pages":[{"title":"复核记录分层","summary":"每条判断保留对应的证据索引。","layout":"layers","sections":[{"heading":"报告层","points":["按项目汇总结果与待确认项。"]},{"heading":"判读层","points":["关联适用判据和判读记录。"]},{"heading":"数据层","points":["保存原始记录及时间戳。"]}]}]}
```

- auto 自动判断。process 表达顺序，cause 表达因果，parallel 表达并列。grid 为四个并列小节，layers 和 timeline 为三至五个小节。后三种只支持文字小节。Markdown 在标题下一行写 `<!-- layout:grid -->` 即可固定。阶段按输入顺序排列。
- flow 的 mermaid 字段放不带代码围栏的流程图，见 examples/flow.json。仅支持简化 flowchart 或 graph 语法。图形、连线与文字可编辑。复杂语法先化简并核对分支。
- 数据页参考 examples/battery.md 的表格、原图引用和分析写法。table 为二维数组，首行为表头。figures 使用 id 与 caption，assets 字典按 id 存储 PNG data URI。原图必须来自用户材料。不同工况的结果不可直接合并。
- 将来源编号写在 source 字段，外部保留证据记录。各小节 points 可用字符串或含 text、emphasis、bullet 的对象。强调词必须出现在原句中。

## 原图与模型响应

单幅主图使用页面级 figures 和 auto。并列说明可自动试排为 figure。figure 是试排结果，不能作为 JSON 的 layout 值。模型只输出真实 id、caption 和页面字段，宿主使用 [import-response 说明](figure-reading.md) 绑定素材。数据图中必须区分加速比、总耗时与理想线，区分单位和来源。不得把正文的概括改写为未经核实的图中趋势。

## 三种文字强调

摘要与正文可用 `**普通重点**`、`++已验证的优势++`、`^^重要问题^^`，分别为蓝、绿、红。短语标记不可嵌套，单个标记不跨行。JSON 的 summary 和 points 中可直接用相同写法。图表数据保持原值，标记只写在说明文字中。旧主题 rmb100 自动使用白底蓝色。
`compose` 允许按比例嵌套分区，引用小节、原图与数据表。见[组件说明和示例](compose.md)。
