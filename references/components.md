# Dense-PPT 组件手册 0.7.3

从 100 页工程样例归纳九种阅读任务。先找证据，再决定图形。下方的整页版式只是快捷写法，组合布局可以从零绘制新的内容。示例全部使用虚构材料。

## 先定读图方式

| 任务 | 优先表达 | 参照 |
| --- | --- | --- |
| 时间与工况 | 对齐时间轴、状态和采样点 | T06、E09 |
| 响应与门限 | 有量纲的曲线、门限与原始读数 | T07、T29 |
| 位置与剖面 | 结构和测点共享位置基准 | T20、S38 |
| 空间场与偏差 | 基准图、局部证据、标尺 | T22、E32 |
| 原图与对读 | 同视场、同方向、同尺度 | T14、E20 |
| 路径与截面 | 剖面上叠加传播路径 | S10、E24 |
| 机构与包络 | 固定件、运动件与状态重影 | S15、E31 |
| 依赖与分配 | 分叉、汇合、资源占用 | E06、S31 |
| 覆盖与闭环 | 覆盖矩阵、缺证项及下一步 | E34、E35 |

## 先画主体，再配解释

路径、剖面、连接和测量序列可用 art，自绘图放在 tree.drawings 中，按 art:1 至 art:4 引用。图内局部坐标从左上角开始，程序按比例缩放。rect、ellipse 画器件和边界，line、dash、arrow、poly 画传播和轮廓，label 做局部标注。看图时先查读数和位置，再查层次、对齐和空白。

完整方法见 [百页图谱](atlas.md)、[工程绘图](drawing.md) 和 [递归组合](compose.md)。执行 node agent.ts designs S10 可看原生光路示意。T20 示范同轴曲线、S31 示范分支、E06 示范汇合、E34 示范矩阵、S38 示范图与剖面。不要把教学数据当成原文数据。

卡片用于相互独立、可单独阅读的内容。若每张卡都要重复同一段条件，把条件移到公共位置。若读者需要跨卡对数字，优先放表或图。若要来回找图中部位，优先用引线或局部窗。

## 页面协议

UTF-8 JSON。顶层使用 version、theme、pages 和可选的 assets。每页使用 title、summary、layout、sections。小节填写 heading 与 points。来源写入 source，插图通过 figures 中的 id 和 caption 引用 assets 内嵌的 PNG。已有 Markdown 可作为单页 markdown 字段单独使用。

普通强调用 **关键词**，有依据的优点用 ++改善++，重要问题用 ^^警示^^。严格检查使用字符串版本 0.7.3。旧版文档按兼容模式读取。

宿主 Agent 负责生成页面输入、检查原始证据和选择方案。排版工具在本机执行。

## 组合布局叶子

art:1 指向第一个绘图区。row 横排，column 纵排。每个容器用 children 放 2–4 项，ratio 按顺序给出相对比例，省略时横排等宽、纵排按内容测量。最多嵌套三层。text:1、card:1、strip:1、metric:1、steps:1 分别将第一节画成正文、卡片、横向条目、大数字或有序步骤。metric 把数值及单位放在 heading，steps 至少两点。figure:1 使用第一张页级图片。plot 可与 table 共用同一份数据绘制原生柱状图。table 和 bars 分别把页级表格画成表格或横条图。bars 用两列，第二列为同口径的非负数，单位放表头，至少一个正值。每个小节、图、表都要引用一次。

## 自动布局 · auto

自动布局 · 至少 1 个小节。先看内容关系，再试排。已有表格、原图和流程图优先保留。

```json
{
  "version": "0.7.3",
  "theme": "blue",
  "pages": [
    {
      "layout": "auto",
      "title": "记录复核",
      "summary": "每项复核结论均保留对应的原始记录。",
      "sections": [
        {
          "heading": "准备材料",
          "points": [
            "确认复核范围，整理原始记录与判据。"
          ]
        },
        {
          "heading": "核对记录",
          "points": [
            "按项目编号检查对应数据和判据。"
          ]
        },
        {
          "heading": "复核结果",
          "points": [
            "对存在分歧的记录进行交叉检查。"
          ]
        },
        {
          "heading": "归档报告",
          "points": [
            "将结论与证据索引一同保存。"
          ]
        }
      ]
    }
  ]
}
```

## 组合布局 · compose

组合布局 · 1–6 个小节。tree 递归分区，art 绘制工程图，figure 使用原图，plot/table 呈现读数，文字解释关键关系。

```json
{
  "version": "0.7.3",
  "theme": "blue",
  "pages": [
    {
      "layout": "compose",
      "title": "复核发现两条缺失记录",
      "summary": "批次甲的缺失项均需回查原始记录。",
      "sections": [
        {
          "heading": "2 条",
          "points": [
            "批次甲尚未补齐的记录数。"
          ]
        },
        {
          "heading": "核对范围",
          "points": [
            "检查全部必填字段，按编号记录缺失项。"
          ]
        },
        {
          "heading": "复核步骤",
          "points": [
            "查阅原始记录。",
            "登记补录依据。"
          ]
        }
      ],
      "tree": {
        "type": "row",
        "ratio": [
          2,
          3
        ],
        "children": [
          "metric:1",
          {
            "type": "column",
            "children": [
              "text:2",
              "steps:3"
            ]
          }
        ]
      }
    }
  ]
}
```

## 并列分栏 · parallel

并列分栏 · 2–4 个小节。适合独立要点或同维度对比，不画顺序箭头。

```json
{
  "version": "0.7.3",
  "theme": "blue",
  "pages": [
    {
      "layout": "parallel",
      "title": "记录复核",
      "summary": "从完整性、一致性和可追溯性三个方面核对记录。",
      "sections": [
        {
          "heading": "完整性",
          "points": [
            "检查必填字段，列出缺少的记录。"
          ]
        },
        {
          "heading": "一致性",
          "points": [
            "核查同一项目的单位和取值口径。"
          ]
        },
        {
          "heading": "可追溯性",
          "points": [
            "保留原始文件编号和采集时间。"
          ]
        }
      ]
    }
  ]
}
```

## 并列卡片 · cards

并列卡片 · 2–4 个小节。适合多项概念定义。各节按同一顺序说明，公式放在底部。

```json
{
  "version": "0.7.3",
  "theme": "blue",
  "pages": [
    {
      "layout": "cards",
      "title": "记录复核",
      "summary": "从完整性、一致性和可追溯性三个方面核对记录。",
      "sections": [
        {
          "heading": "完整性",
          "points": [
            "检查必填字段，列出缺少的记录。",
            "记录缺失项对应的编号。"
          ]
        },
        {
          "heading": "一致性",
          "points": [
            "核查同一项目的单位和取值口径。",
            "统一单位后再比较数值。"
          ]
        },
        {
          "heading": "可追溯性",
          "points": [
            "保留原始文件编号和采集时间。",
            "从结论回查到原始记录。"
          ]
        }
      ]
    }
  ]
}
```

## 步骤流程 · process

步骤流程 · 2–4 个小节。前一步的输出供后一步使用。存在分支时改用流程图。

```json
{
  "version": "0.7.3",
  "theme": "blue",
  "pages": [
    {
      "layout": "process",
      "title": "记录复核",
      "summary": "每项复核结论均保留对应的原始记录。",
      "sections": [
        {
          "heading": "准备材料",
          "points": [
            "确认复核范围，整理原始记录与判据。"
          ]
        },
        {
          "heading": "核对记录",
          "points": [
            "按项目编号检查对应数据和判据。"
          ]
        },
        {
          "heading": "复核结果",
          "points": [
            "对存在分歧的记录进行交叉检查。"
          ]
        },
        {
          "heading": "归档报告",
          "points": [
            "将结论与证据索引一同保存。"
          ]
        }
      ]
    }
  ]
}
```

## 因果关系 · cause

因果关系 · 2–4 个小节。原文有明确因果依据时使用。不将相关性画成因果。

```json
{
  "version": "0.7.3",
  "theme": "blue",
  "pages": [
    {
      "layout": "cause",
      "title": "采样间隔影响峰值估计",
      "summary": "间隔过长时，采样可能遗漏短脉冲。",
      "sections": [
        {
          "heading": "采样间隔增大",
          "points": [
            "相邻采样点之间的时间变长。"
          ]
        },
        {
          "heading": "短时变化漏采",
          "points": [
            "短脉冲可能完全落在相邻采样点之间。"
          ]
        },
        {
          "heading": "峰值估计偏低",
          "points": [
            "仅依据观测样本计算的最大值可能低于真实峰值。"
          ]
        }
      ]
    }
  ]
}
```

## 四宫格 · grid

四宫格 · 4 个小节。四个相对独立且篇幅接近的文字模块。

```json
{
  "version": "0.7.3",
  "theme": "blue",
  "pages": [
    {
      "layout": "grid",
      "title": "记录复核要素",
      "summary": "每项复核结论均保留对应的原始记录。",
      "sections": [
        {
          "heading": "准备材料",
          "points": [
            "确认复核范围，整理原始记录与判据。"
          ]
        },
        {
          "heading": "核对记录",
          "points": [
            "按项目编号检查对应数据和判据。"
          ]
        },
        {
          "heading": "复核结果",
          "points": [
            "对存在分歧的记录进行交叉检查。"
          ]
        },
        {
          "heading": "归档报告",
          "points": [
            "将结论与证据索引一同保存。"
          ]
        }
      ]
    }
  ]
}
```

## 分层架构 · layers

分层架构 · 3–5 个小节。系统层级和职责自上而下排列。只用文字小节。

```json
{
  "version": "0.7.3",
  "theme": "blue",
  "pages": [
    {
      "layout": "layers",
      "title": "记录复核",
      "summary": "报告结论通过判据关联到原始数据。",
      "sections": [
        {
          "heading": "报告层",
          "points": [
            "汇总复核结果，列出未决项目。"
          ]
        },
        {
          "heading": "判读层",
          "points": [
            "逐项比对观测值和适用判据。"
          ]
        },
        {
          "heading": "数据层",
          "points": [
            "保存原始记录及其版本号。"
          ]
        }
      ]
    }
  ]
}
```

## 时间轴 · timeline

时间轴 · 3–5 个小节。按原文时间顺序排列。阶段间距不表示持续时间。

```json
{
  "version": "0.7.3",
  "theme": "blue",
  "pages": [
    {
      "layout": "timeline",
      "title": "记录复核",
      "summary": "复核计划分为准备、检查和归档三个阶段。",
      "sections": [
        {
          "heading": "第一阶段",
          "points": [
            "确定复核项目范围，冻结资料版本。"
          ]
        },
        {
          "heading": "第二阶段",
          "points": [
            "核对数据，登记缺失项。"
          ]
        },
        {
          "heading": "第三阶段",
          "points": [
            "汇总复核结果，归档证据。"
          ]
        }
      ]
    }
  ]
}
```

## 分支流程图 · flow

分支流程图 · 0–3 个小节。需要 mermaid 字符串，可附至多三个解释小节。

```json
{
  "version": "0.7.3",
  "theme": "blue",
  "pages": [
    {
      "layout": "flow",
      "title": "记录复核",
      "summary": "缺失记录先补齐，完整记录进入复核。",
      "sections": [
        {
          "heading": "复核依据",
          "points": [
            "必填字段齐全后再进入复核。"
          ]
        }
      ],
      "mermaid": "flowchart LR\nA[检查记录] --> B{完整？}\nB -->|是| C[进入复核]\nB -->|否| D[补齐记录]"
    }
  ]
}
```

## 数据对比 · comparison

数据对比 · 至少 1 个小节。需要 table。首行是表头，后接 1–4 行数据、1–3 个系列。

```json
{
  "version": "0.7.3",
  "theme": "blue",
  "pages": [
    {
      "layout": "comparison",
      "title": "记录复核",
      "summary": "示例中，乙批次缺失的记录更少。",
      "sections": [
        {
          "heading": "统计口径",
          "points": [
            "示例数据按批次统计，单位为条。"
          ]
        }
      ],
      "table": [
        [
          "记录数（条）",
          "甲",
          "乙"
        ],
        [
          "完整",
          18,
          19
        ],
        [
          "缺失",
          2,
          1
        ]
      ]
    }
  ]
}
```

## 双栏证据 · paired

双栏证据 · 2 个小节。每节各放一张表，或各放一幅图。两侧证据类型一致。

```json
{
  "version": "0.7.3",
  "theme": "blue",
  "pages": [
    {
      "layout": "paired",
      "title": "记录复核",
      "summary": "示例中，两个批次均有记录缺失。",
      "sections": [
        {
          "heading": "批次甲",
          "points": [
            "甲批次仍有两条缺失记录。"
          ],
          "table": [
            [
              "状态",
              "条数"
            ],
            [
              "完整",
              18
            ],
            [
              "缺失",
              2
            ]
          ]
        },
        {
          "heading": "批次乙",
          "points": [
            "乙批次仍有一条缺失记录。"
          ],
          "table": [
            [
              "状态",
              "条数"
            ],
            [
              "完整",
              19
            ],
            [
              "缺失",
              1
            ]
          ]
        }
      ]
    }
  ]
}
```
