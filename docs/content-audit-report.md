# 内容质量自动审计报告（N04）

生成日期：2026-12-20 · 本报告由 `npm run content:audit` 自动生成；**自动检查不能替代教学审核**，语文与科学双人抽检清单见 [content-review-checklist.csv](content-review-checklist.csv)。

## 1. 覆盖范围总览

| 类别 | 数量 | 说明 |
|---|---:|---|
| 数学四选一 | 1345 题（10 包） | 独立反算校验通过 1345/1345，错误 0，未覆盖模板 0 |
| 认识钟表（含在数学内） | 144 题 | 钟面角度反算/文字模板通过 144/144，错误 0，未覆盖 0；整时小时覆盖 1、2、3、4、5、6、7、8、9、10；半时 1、2、3、4、7、8、9、10、11；五分格分钟 10、15、20、25、30、35、40、45、50；任意分钟 14 个 |
| 语文四选一 | 1613 题（7 包） | 已纳入自动审计 + 人工双人抽检表 |
| 科学四选一 | 216 题（9 包） | 已纳入自动审计 + 人工双人抽检表 |
| 四选一合计 | **3174 题**（26 包） | 覆盖全部内置四选一题库 |
| 英语核心词表 | 18 份 / 672 行 / **447 去重词** | 内嵌发音覆盖 447/447（100%）；词图覆盖 82/447（18.3%） |
| 剑桥分级词库（含扩展） | 5 级 / 1018 去重词 | 与核心词表合并后共 1156 个去重英文词 |

## 2. 自动检查汇总

| 检查项 | 数量 | 级别 | 说明 |
|---|---:|---|---|
| 数学答案反算不一致 (`math_mismatch`) | 0 | error | 阻塞级：标注答案与独立算式反算结果不同 |
| 钟面反算不一致 (`clock_mismatch`) | 0 | error | 阻塞级：钟面角度反算时刻与标注答案不同 |
| 钟表题未覆盖反算 (`clock_unparsed`) | 0 | info | 钟表文字题未命中反算模板或事实表 |
| 重复语义题干 (`duplicate_semantic`) | 0 | warn | 同学科内规范化题干重复 |
| 选项异常长短 (`option_length_anomaly`) | 1 | warn | 正确答案显著长于或短于全部干扰项 |
| 可疑绝对化表述 (`absolute_wording`) | 16 | warn | 语文/科学题干或答案含“一定/总是/唯一/绝对”等词 |
| 解析缺失 (`explanation_missing`) | 0 | warn | 缺少战后解析 |
| 解析与答案潜在冲突 (`explanation_mismatch`) | 1 | warn | 解析提及长干扰项却未出现答案，待复核 |
| 核心词表发音缺失 (`word_clip_missing`) | 0 | warn | 英语核心词条缺少内置 MP3 |
| 同词释义写法差异 (`word_meaning_conflict`) | 31 | info | 同一英文词在不同词表中文释义写法不同 |
| 缺少具体年级标签 (`missing_grade_tag`) | 14 | info | 题包级仅标“小学”，未细分到 1～6 年级（M2 待补） |
| 缺少技能标签 (`missing_skill_tag`) | 14 | info | 题包缺少显式 skillId / unit（M2 待补） |

## 3. 阻塞错误（Error）

无阻塞错误（数学反算全部一致）。

## 4. 自动标疑清单（Warn，共 18 条）

| 类型 | 学科 | 题包 | 题号 | 详情 |
|---|---|---|---|---|
| `absolute_wording` | chinese | `builtin-chinese-grade-4` (四年级) | `zh-word-in-context-「她做事总是留有余地」的「余地」指？` | 含绝对化表述「总是」，需人工核对科学/语文严谨性：“「她做事总是留有余地」的「余地」指？” → “回旋空间” |
| `absolute_wording` | chinese | `builtin-chinese-grade-5` (五年级) | `zh-idioms-in-context-他做事总是虎头蛇尾，刚坚持两天就放弃了。该用？` | 含绝对化表述「总是」，需人工核对科学/语文严谨性：“他做事总是虎头蛇尾，刚坚持两天就放弃了。该用？” → “半途而废” |
| `absolute_wording` | chinese | `builtin-chinese-grade-5` (五年级) | `zh-idioms-in-context-遇到不懂的词语，他马上翻字典查明白，绝不敷衍。该用？` | 含绝对化表述「绝不」，需人工核对科学/语文严谨性：“遇到不懂的词语，他马上翻字典查明白，绝不敷衍。该用？” → “追根究底” |
| `explanation_mismatch` | chinese | `builtin-chinese-grade-5` (五年级) | `zh-sentence-core-缩句：满头白发的爷爷仔细地修理木凳。` | 解析提及干扰项「修理木凳」但未直接包含答案「爷爷修理木凳」，建议人工复核 |
| `absolute_wording` | chinese | `builtin-chinese-grade-5` (五年级) | `zh-character-description-用了哪种人物描写？我暗暗下定决心，一定要把字练工整。` | 含绝对化表述「一定」，需人工核对科学/语文严谨性：“用了哪种人物描写？我暗暗下定决心，一定要把字练工整。” → “心理描写” |
| `absolute_wording` | chinese | `builtin-chinese-grade-5` (五年级) | `zh-reading-inference-窗玻璃上结了一层厚厚的冰花。室外气温一定？` | 含绝对化表述「一定」，需人工核对科学/语文严谨性：“窗玻璃上结了一层厚厚的冰花。室外气温一定？” → “在零度以下” |
| `absolute_wording` | chinese | `builtin-chinese-grade-5` (五年级) | `zh-rhetorical-devices-主要用了什么修辞？向日葵总是笑眯眯地仰望着太阳。` | 含绝对化表述「总是」，需人工核对科学/语文严谨性：“主要用了什么修辞？向日葵总是笑眯眯地仰望着太阳。” → “拟人” |
| `absolute_wording` | chinese | `builtin-chinese-grade-6` (六年级) | `zh-sentence-errors-这句有什么问题？我们一定要爱护公共财物和环境卫生。` | 含绝对化表述「一定」，需人工核对科学/语文严谨性：“这句有什么问题？我们一定要爱护公共财物和环境卫生。” → “搭配不当” |
| `absolute_wording` | chinese | `builtin-chinese-grade-6` (六年级) | `zh-sentence-errors-这句有什么问题？他一贯从不迟到，偶尔迟到一两次。` | 含绝对化表述「从不」，需人工核对科学/语文严谨性：“这句有什么问题？他一贯从不迟到，偶尔迟到一两次。” → “前后矛盾” |
| `absolute_wording` | chinese | `builtin-chinese-grade-6` (六年级) | `zh-sentence-errors-这句有什么问题？我估计他一定能拿到冠军。` | 含绝对化表述「一定」，需人工核对科学/语文严谨性：“这句有什么问题？我估计他一定能拿到冠军。” → “前后矛盾” |
| `absolute_wording` | science | `builtin-science-life` (动物与植物) | `builtin-science-life-4` | 含绝对化表述「一定」，需人工核对科学/语文严谨性：“种子发芽一定需要的条件是？” → “水分” |
| `absolute_wording` | science | `builtin-science-electric` (电与磁) | `builtin-science-electric-6` | 含绝对化表述「总是」，需人工核对科学/语文严谨性：“指南针的小磁针静止时，一端总是指向？” → “南方” |
| `absolute_wording` | science | `builtin-science-force` (力与运动) | `builtin-science-force-1` | 含绝对化表述「总是」，需人工核对科学/语文严谨性：“熟透的苹果总是落向地面，是受什么力？” → “重力” |
| `absolute_wording` | science | `builtin-science-space` (地球与太阳系) | `builtin-science-space-3` | 含绝对化表述「唯一」，需人工核对科学/语文严谨性：“地球唯一的天然卫星是？” → “月球” |
| `absolute_wording` | science | `builtin-science-space` (地球与太阳系) | `builtin-science-space-6` | 含绝对化表述「总是」，需人工核对科学/语文严谨性：“每天早晨太阳总是从哪个方向升起？” → “东方” |
| `absolute_wording` | science | `builtin-science-light-sound` (光与声音) | `builtin-science-light-sound-17` | 含绝对化表述「总是」，需人工核对科学/语文严谨性：“雷雨天总是先看到闪电后听到雷声，因为？” → “光速远大于声速” |
| `option_length_anomaly` | science | `builtin-science-material` (材料与化学变化) | `builtin-science-material-3` | 正确答案长度(2)显著短于全部干扰项(最短 5)：“没有” |
| `absolute_wording` | science | `builtin-science-material` (材料与化学变化) | `builtin-science-material-16` | 含绝对化表述「一定」，需人工核对科学/语文严谨性：“在一定量的水中不断加食盐，最终杯底留有盐粒，说明？” → “溶解是有一定限度的” |

## 5. 年级与技能缺标签基线（共 28 条，供 M2 补齐）

| 类型 | 学科 | 题包 | 说明 |
|---|---|---|---|
| `missing_grade_tag` | math | `builtin-math-subtraction` (退位减法) | 题包仅标注泛化年级“小学”，尚未拆到具体年级（1～6 年级） |
| `missing_skill_tag` | math | `builtin-math-subtraction` (退位减法) | 题包缺少显式 skillId / unit 知识点标签 |
| `missing_grade_tag` | math | `builtin-math-add-subtract` (加减法综合) | 题包仅标注泛化年级“小学”，尚未拆到具体年级（1～6 年级） |
| `missing_skill_tag` | math | `builtin-math-add-subtract` (加减法综合) | 题包缺少显式 skillId / unit 知识点标签 |
| `missing_grade_tag` | math | `builtin-math-multiply-divide` (乘除法基础) | 题包仅标注泛化年级“小学”，尚未拆到具体年级（1～6 年级） |
| `missing_skill_tag` | math | `builtin-math-multiply-divide` (乘除法基础) | 题包缺少显式 skillId / unit 知识点标签 |
| `missing_grade_tag` | math | `builtin-math-clock` (认识钟表) | 题包仅标注泛化年级“小学”，尚未拆到具体年级（1～6 年级） |
| `missing_skill_tag` | math | `builtin-math-clock` (认识钟表) | 题包缺少显式 skillId / unit 知识点标签 |
| `missing_grade_tag` | chinese | `builtin-chinese-language` (字词与古诗) | 题包仅标注泛化年级“小学”，尚未拆到具体年级（1～6 年级） |
| `missing_skill_tag` | chinese | `builtin-chinese-language` (字词与古诗) | 题包缺少显式 skillId / unit 知识点标签 |
| `missing_grade_tag` | science | `builtin-science-state-changes` (物态变化) | 题包仅标注泛化年级“小学”，尚未拆到具体年级（1～6 年级） |
| `missing_skill_tag` | science | `builtin-science-state-changes` (物态变化) | 题包缺少显式 skillId / unit 知识点标签 |
| `missing_grade_tag` | science | `builtin-science-life` (动物与植物) | 题包仅标注泛化年级“小学”，尚未拆到具体年级（1～6 年级） |
| `missing_skill_tag` | science | `builtin-science-life` (动物与植物) | 题包缺少显式 skillId / unit 知识点标签 |
| `missing_grade_tag` | science | `builtin-science-electric` (电与磁) | 题包仅标注泛化年级“小学”，尚未拆到具体年级（1～6 年级） |
| `missing_skill_tag` | science | `builtin-science-electric` (电与磁) | 题包缺少显式 skillId / unit 知识点标签 |
| `missing_grade_tag` | science | `builtin-science-force` (力与运动) | 题包仅标注泛化年级“小学”，尚未拆到具体年级（1～6 年级） |
| `missing_skill_tag` | science | `builtin-science-force` (力与运动) | 题包缺少显式 skillId / unit 知识点标签 |
| `missing_grade_tag` | science | `builtin-science-space` (地球与太阳系) | 题包仅标注泛化年级“小学”，尚未拆到具体年级（1～6 年级） |
| `missing_skill_tag` | science | `builtin-science-space` (地球与太阳系) | 题包缺少显式 skillId / unit 知识点标签 |
| `missing_grade_tag` | science | `builtin-science-light-sound` (光与声音) | 题包仅标注泛化年级“小学”，尚未拆到具体年级（1～6 年级） |
| `missing_skill_tag` | science | `builtin-science-light-sound` (光与声音) | 题包缺少显式 skillId / unit 知识点标签 |
| `missing_grade_tag` | science | `builtin-science-body` (人体与健康) | 题包仅标注泛化年级“小学”，尚未拆到具体年级（1～6 年级） |
| `missing_skill_tag` | science | `builtin-science-body` (人体与健康) | 题包缺少显式 skillId / unit 知识点标签 |
| `missing_grade_tag` | science | `builtin-science-material` (材料与化学变化) | 题包仅标注泛化年级“小学”，尚未拆到具体年级（1～6 年级） |
| `missing_skill_tag` | science | `builtin-science-material` (材料与化学变化) | 题包缺少显式 skillId / unit 知识点标签 |
| `missing_grade_tag` | science | `builtin-science-weather` (天气与水循环) | 题包仅标注泛化年级“小学”，尚未拆到具体年级（1～6 年级） |
| `missing_skill_tag` | science | `builtin-science-weather` (天气与水循环) | 题包缺少显式 skillId / unit 知识点标签 |

## 6. 英语同词释义差异（共 31 词）

| 单词 | 涉及词表 | 释义写法 |
|---|---|---|
| `arm` | `builtin-body-family,builtin-english-grade-1,builtin-english-grade-3` | 同一英文词在不同词表中中文释义写法不同：胳膊 / 手臂 |
| `bag` | `builtin-english-grade-1,builtin-english-grade-3,builtin-school` | 同一英文词在不同词表中中文释义写法不同：书包 / 包 |
| `bathroom` | `builtin-english-grade-1,builtin-english-grade-4` | 同一英文词在不同词表中中文释义写法不同：浴室 / 卫生间 |
| `brother` | `builtin-body-family,builtin-english-grade-2,builtin-english-grade-3` | 同一英文词在不同词表中中文释义写法不同：哥哥 / 兄弟 |
| `chicken` | `builtin-english-grade-1,builtin-food` | 同一英文词在不同词表中中文释义写法不同：鸡肉 / 鸡肉；鸡 |
| `clock` | `builtin-english-grade-1,builtin-home` | 同一英文词在不同词表中中文释义写法不同：时钟 / 钟 |
| `cook` | `builtin-english-grade-2,builtin-english-grade-5` | 同一英文词在不同词表中中文释义写法不同：烹饪；厨师 / 做饭 |
| `cow` | `builtin-animals,builtin-english-grade-1,builtin-english-grade-4` | 同一英文词在不同词表中中文释义写法不同：牛 / 奶牛 |
| `desk` | `builtin-english-grade-1,builtin-english-grade-3,builtin-school` | 同一英文词在不同词表中中文释义写法不同：课桌 / 书桌 |
| `draw` | `builtin-actions,builtin-english-grade-2,builtin-english-grade-5` | 同一英文词在不同词表中中文释义写法不同：画画 / 画 |
| `duck` | `builtin-animals,builtin-english-grade-1,builtin-english-grade-3` | 同一英文词在不同词表中中文释义写法不同：鸭 / 鸭子 |
| `eraser` | `builtin-english-grade-1,builtin-english-grade-3,builtin-school` | 同一英文词在不同词表中中文释义写法不同：橡皮 / 橡皮（英式 rubber） |
| `father` | `builtin-body-family,builtin-english-grade-2,builtin-english-grade-3` | 同一英文词在不同词表中中文释义写法不同：爸爸 / 父亲 |
| `fly` | `builtin-actions,builtin-english-grade-2` | 同一英文词在不同词表中中文释义写法不同：飞 / 苍蝇 |
| `foot` | `builtin-body-family,builtin-english-grade-1,builtin-english-grade-3` | 同一英文词在不同词表中中文释义写法不同：脚 / 脚（复数 feet） |
| `grandfather` | `builtin-body-family,builtin-english-grade-3` | 同一英文词在不同词表中中文释义写法不同：爷爷 / 祖父 |
| `grandmother` | `builtin-body-family,builtin-english-grade-3` | 同一英文词在不同词表中中文释义写法不同：奶奶 / 祖母 |
| `hungry` | `builtin-adjectives,builtin-english-grade-2` | 同一英文词在不同词表中中文释义写法不同：饥饿的 / 饿的 |
| `lamp` | `builtin-english-grade-1,builtin-home` | 同一英文词在不同词表中中文释义写法不同：台灯 / 灯 |
| `man` | `builtin-english-grade-1,builtin-english-grade-3` | 同一英文词在不同词表中中文释义写法不同：男人（复数 men） / 男人 |
| `mother` | `builtin-body-family,builtin-english-grade-2,builtin-english-grade-3` | 同一英文词在不同词表中中文释义写法不同：妈妈 / 母亲 |
| `orange` | `builtin-colors-numbers,builtin-english-grade-1,builtin-english-grade-3,builtin-food` | 同一英文词在不同词表中中文释义写法不同：橙色 / 橙子 |
| `picture` | `builtin-english-grade-1,builtin-english-grade-4` | 同一英文词在不同词表中中文释义写法不同：图片 / 图画 |
| `play` | `builtin-actions,builtin-english-grade-2` | 同一英文词在不同词表中中文释义写法不同：玩耍 / 玩 |
| `sheep` | `builtin-animals,builtin-english-grade-1,builtin-english-grade-4` | 同一英文词在不同词表中中文释义写法不同：羊 / 绵羊 |
| `sing` | `builtin-actions,builtin-english-grade-2,builtin-english-grade-5` | 同一英文词在不同词表中中文释义写法不同：唱歌 / 唱 |
| `sister` | `builtin-body-family,builtin-english-grade-2,builtin-english-grade-3` | 同一英文词在不同词表中中文释义写法不同：姐姐 / 姐妹 |
| `table` | `builtin-english-grade-1,builtin-english-grade-4,builtin-home` | 同一英文词在不同词表中中文释义写法不同：餐桌 / 桌子 |
| `walk` | `builtin-actions,builtin-english-grade-2,builtin-english-grade-5` | 同一英文词在不同词表中中文释义写法不同：走 / 散步 |
| `windy` | `builtin-english-grade-2,builtin-english-grade-4` | 同一英文词在不同词表中中文释义写法不同：有风的 / 多风的 |
| `woman` | `builtin-english-grade-1,builtin-english-grade-3` | 同一英文词在不同词表中中文释义写法不同：女人（复数 women） / 女人 |

## 7. 语文、科学与钟面人工双人抽检表

已生成 [content-review-checklist.csv](content-review-checklist.csv)，共 **240 题**（语文 175 题、科学 35 题、钟面 30 题），包含所有自动标疑题以及按题包/难度分层的确定性抽检样本（每包 ≥10% 且至少 3 题）；钟面题重点目检时针偏移与小格清晰。
