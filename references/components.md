# Dense-PPT 组件手册 0.7.3

示例均为虚构的最小语法样例，内容精简时会提示留白。正式汇报排版见 examples/battery.md 和 examples/design.md。每个代码块是一份独立的页面文档。选择组件后先核对关系，再检查字号、图表单位和来源。

## 页面协议

UTF-8 JSON。顶层使用 version、theme、pages 和可选的 assets。每页使用 title、summary、layout、sections。小节填写 heading 与 points。来源写入 source，插图通过 figures 中的 id 和 caption 引用 assets 内嵌的 PNG。已有 Markdown 可作为单页 markdown 字段单独使用。

普通强调用 **关键词**，有依据的优点用 ++改善++，重要问题用 ^^警示^^。严格检查使用字符串版本 0.7.3。旧版文档按兼容模式读取。

宿主 Agent 负责生成页面输入、检查原始证据和选择方案。排版工具在本机执行。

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
