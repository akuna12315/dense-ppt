# 用证据组织页面

[工作汇报实作手册](work.md) · 运行 `node agent.ts designs 工作汇报 --out work.json` 获取十个可执行案例，按编号如 W08 可单独导出。

先看 [100 页中的九类关系](atlas.md)。选择依据是读者需要追踪的对象与变化，不能靠场景名称决定构图。先画出主证据，再放解释、验证条件和例外。图像、路径、表格及文字在一页可以共存。

| 先问读者要做什么 | 起手画法 | 验收动作 |
| --- | --- | --- |
| 顺着光路、供电或任务依赖追踪 | 画主通道、分支和汇入点，再补结构与边界 | 逐段对照来源，检查交叉处是否误连 |
| 对照相同位置或时刻的测量值 | 一次定义坐标，重复使用同一变换 | 选两个测点，从实物位置追到曲线和表格 |
| 查看校正前后的变化 | 对齐视场和标尺，变化局部配全景 | 先确认同一对象，再比较差异 |
| 复核一个判断 | 读数与条件共列，突出限制结论的那一项 | 区分预测、测量、目标与未验证项 |

读 [绘图接口与案例](drawing.md) 后可自拟图形。组件只是可以复用的局部。即使选了案例，也允许重新组织子区、替换图种或删除无依据的装饰。

## 构图计划

1. 先读材料和原图，写 evidence.json。顶层为 pages，按页填写 source、question、evidence、relation，用图时加 figure（主图 ID）。此阶段不要写 choice、reason 或正文。
2. 运行 `node agent.ts recommend-cases evidence.json --assets pages.json --out packet.json`。pages.json 为按 PDF 物理页顺序排列的文本或带 text 字段的对象数组，使用 PDF p.1、p.2–4 引用。缺少全文时省略 --assets，仅按证据推荐。支持 PDF p.2, 13, 24–27。imageOptions 只列出处页内的图片。遇到 requiresFigure 必须先看图，选用或借用时在 choices.json 写明核实后的 figure。若插图与正文出处不同，先把插图页加入 source 再重新推荐。
3. 先看 packet.json 的逐页候选，再读 examples 中每种候选的完整页面、适用条件和误用风险。可在离线画廊按 ID 查看实图。对比后才写 choices.json，顶层 pages 顺序相同。每页填 choice 和 reason。选择 custom 时还要用 reject 对象逐一说明候选为什么不适用，键名为候选 ID；无候选时用 none。reason 写替代布局，advantage 至少八字，说明与候选、邻页相比的阅读优势。可用 borrow 标明局部借用的候选 ID。程序检查字段和长度，依据是否成立仍需作者判断。
4. 运行 `node agent.ts choose-cases packet.json --choices choices.json --out plan.json`。计划通过后再写正文。最后用 `node agent.ts plan-cases plan.json --draft draft.json` 对照实际结构，继续用 check-response 试排。保留原始候选包与选择理由以便复核。

独立新稿的命令示例见下方。把 CLI 路径换为当前技能目录的绝对路径。scan.local/pages.json 是 PDF 全文索引，images.local/figures.local.json 是原图包，draft.json 是完整页面稿。非 PDF 材料保留原始出处，无索引时省略推荐步骤的 --assets，无图时省略试排和导入步骤的 --assets。不要用占位数据补来源。

```sh
node "<skill>/agent.ts" recommend-cases evidence.json --assets scan.local/pages.json --out packet.json
# 读 packet.json 中的 examples，再写 choices.json
node "<skill>/agent.ts" choose-cases packet.json --choices choices.json --out plan.json
# 写出 draft.json 后全检。查看 deck 和 visual，修订后重新检查
node "<skill>/agent.ts" plan-cases plan.json --draft draft.json
node "<skill>/agent.ts" check-response draft.json --assets images.local/figures.local.json
node "<skill>/agent.ts" import-response draft.json --assets images.local/figures.local.json --out imported.local
```

取导入结果 documents 中的 file 交给 inspect 和 render。按顺序执行每一步，未读案例不要直接生成选择文件。所有输出使用新路径。

仅有一个候选时，自拟构图的选择文件可以这样写。

```json
{"pages":[{"choice":"custom","reason":"保留完整原图，右侧列两组读数","advantage":"全景保留相对位置，读数可以直接横向比较","reject":{"zoom":"两处标记互相遮挡，无法单独裁出清晰细节"}}]}
```

## 复杂构图

按证据决定是否需要复杂构图。使用 `node agent.ts cases 复杂构图`，结合 [JSON 用法](compose.md) 试排。

- roadmap 展示从问题到方法再到验证的多条路径。可从已知的验证证据反推各列，不能为了凑成矩阵捏造中间步骤。
- tracks 把起止明确的区间画在同一数轴上。只有阶段顺序时使用普通时间线。
- zoom 同时保留原图和从同一原图裁出的细节。需要已验证的区域坐标。无法确认像素时改为普通图文解读。

## 图解案例的选择

先问读者需要在图上找到什么。使用 `node agent.ts cases 图解` 查找以下六个原创试验案例。示意图与数据均为虚构，禁止替代用户的证据。

| 材料 | 案例 ID | 需要保留的关系 |
|---|---|---|
| 装置原理与分解图 | locate | 每个部件有一个定位点，解读按图中位置排列 |
| 同一装置的复核项目 | assembly | 共用上一页底图、视角和尺寸，仅切换定位与任务 |
| 技术路线与阶段样本 | pipeline | 将中间结果放在对应的过程附近，箭头只表示真实的传递 |
| 趋势与验收表 | crossing | 图读趋势，表中保留门槛两侧的读数，文字解释采样限制 |
| 多组测量与模式选择 | clusters | 图表共用组号，保留样本离散和组均值的区别 |
| 风险清单与影响分级 | riskmap | 表和矩阵对应同一编号，再给处置及复查动作 |

遇到时间轴、多层路线或复杂示意图，优先保留有证据的原始图示。引线不能穿过无关的重点或盖住刻度。若无法同时做到清晰定位和文字可读，先按问题拆页。缺少可核对的精确数据时不要从低分辨率图读数填表。

## 查找完整页面

人可以下载并打开[离线画廊](../examples/gallery/index.html)，按复杂构图、图解筛选。点击缩略图后用左右键对照，下载的 JSON 可直接试排。预览来自 PowerPoint，页码按案例集顺序排列，单页重新导出时会从 1 开始。

Agent 在仓库根目录执行以下命令。无参数列出目录，查询词按标签、组件和文字匹配，普通查询最多返回三个候选，准确 ID 返回完整页面。无匹配时换用简短的证据关键词。此功能不调用外部模型。

```sh
node agent.ts cases
node agent.ts cases "局部放大"
node agent.ts cases zoom
node agent.ts cases zoom --out sample.json
node agent.ts inspect sample.json
node agent.ts render sample.json --out sample.pptx
```

只借用证据关系。例如同一张图需要看内部细节时可参考 zoom。需要讲部件职责时用 locate。只有数据区间时，检查是否适用 tracks。不要复制示例的虚构事实、图号或来源。单页导出含本地示例图，不能作为模型回稿直接提交。

### 维护预览

源数据在 examples/gallery/cases.json 和 assets.json。仅收录可公开的虚构材料。运行 `node examples/gallery/build.mjs deck <新目录>`，用 PowerPoint 将整套导出为同目录下按页码编号的 gallery-1.png、gallery-2.png 等 16:9 图片。逐页检查顺序、文字、图例和留白，再运行 `node examples/gallery/build.mjs html <该目录>` 更新离线页。引擎变化后也要重新出图。禁止使用私人项目截图。

## 01　同类指标并列定义

**适用范围**　两至四个独立概念，每个概念都有多条解释。读者需要横向比较同类信息。

**案例**　《电池状态指标定义》按 SOC、SOE、SOH 展开。三者分别衡量荷电状态、能量状态和健康状态。它们之间没有先后步骤。示例在 examples/battery.md 第三页。

**优先方案**

- 采用深蓝标题栏和编号划分概念，每栏保留一条辅助色细线。用白底和浅底卡片保持组内联系。
- 按定义、估算方法、适用限制的相同顺序组织各栏。分点数一致时，每一行按各栏中最高的一项确定行高。使用原生项目符号。
- 公式放在卡片底部，统一基线和字号。优先尝试 16 磅，最小 13 磅。共同算例横跨三栏，正文页脚不放出处。
- 绝不因列与列相邻而添加箭头。箭头仅说明实际顺序、因果或传递关系。

**备选及例外**　只有少量文字、公式过长或信息量差异明显时，比较简单分栏、宽行与拆页。各栏分点数不相等时，保留全部内容，避免凭空补点。技术路线页仍可用步骤卡片和居中箭头。

**如何验证**　在网页打开模拟电池第三页，切换并列分栏与并列卡片。用本页试排查看候选，分区检查可见结构记录。命令行查看 diagnostics.json 中的 structure。bars 是独立标题栏数，alignedRows 是对齐行数，formulaSize 是最小公式字号，shortTails 是去掉常见标点后只剩一两个字符的正文尾行数。

**评分边界**　只有实际生成了独立标题栏且没有流程箭头的概念页才获得结构加分。对齐和清晰公式继续加分。短尾行扣分。字号、留白、溢出和重复内容仍单独检查。结构分是启发式比较值，无法验证各行含义是否真正一致，智能体需要逐行核查原文。

## 02　单页速讲，一幅主图回答一个问题

适合一分钟组会。参考 [corner.py 单页案例](figure-reading.md)。图保留完整坐标和图例，旁边用两到三组短句串起用途、图中位置和可验证的发现。每组小标题给出观察对象，正文指出看哪里、看到了什么。方图与正文左右并排，宽图优先用整行。去掉重复标题、空卡片和无依据的“意义重大”。

## 03　多页精讲，逐步定位证据

参考 [corner.py 四页案例](figure-reading.md)。先给完整图与用途，再讲定位方法，接着追踪一个局部，最后固定一个比较条件并说明结论边界。新材料可替换为不同原图和合适的文字页。每翻一页都要增加可核查的新信息。不要为凑页反复贴同一张完整图。

### 选型时保留读图和数据记录

- 逐页阅读 packet 中的 actions。imageOptions 内的 panels 只表示 PDF 合图中原始分图的矩形（百分比），按图题核实顺序和内容。比较两个分图可直接用各自 id。全景里的微小特征宜使用独立窗口。
- 看过原图和网格后，允许在 choices 相应页填 `"figure":"图号","insets":[{"label":"局部甲","rect":[12,15,15,14]},{"label":"局部乙","rect":[63,51,15,14]}]`。坐标仅示范格式，按实际图内区域重测。草稿用一张原图的 compose，fit-response --plan 将尝试加入记录的放大窗。检查 addedInsets、detailReview 和截图。若已有局部窗或引线，先核实原有标注再处理差异。引用的图被替换后须重新定位。
- 看到 series 候选先判断是否存在真正可比的分类值。核实后可在 choices 中填 `"series":[["耗时（ms）","测量值"],["轻载",12],["重载",28]]`，在稿件 table 原样复制，tree 使用 plot。示例数据不可作为证据。fit-response --plan 会核对数组一致性。需要兼看读数和趋势时可配原表。只有异量纲清单、范围、测量条件不一致或仅有近似曲线时，保留文字或原图，写明原因。
- 图文连续多页时按证据选择主次。比如单图加三个独立小节可用下列结构，左上说明试验对象，右上给原图，下面两列对照现象和影响。不得据此分拆有严格先后顺序的步骤。

```json
{"type":"column","ratio":[62,38],"children":[{"type":"row","ratio":[42,58],"children":["text:1","figure:1"]},{"type":"row","children":["card:2","card:3"]}]}
```
