# 内容质量自动审计报告（N04）

生成日期：2027-01-02 · 本报告由 `npm run content:audit` 自动生成；**自动检查不能替代教学审核**，语文与科学双人抽检清单见 [content-review-checklist.csv](content-review-checklist.csv)。

## 1. 覆盖范围总览

| 类别 | 数量 | 说明 |
|---|---:|---|
| 数学四选一 | 1665 题（13 包） | 独立反算校验通过 1665/1665，错误 0，未覆盖模板 0 |
| 认识钟表（含在数学内） | 192 题 | 钟面角度反算/文字模板通过 192/192，错误 0，未覆盖 0；整时小时覆盖 1、2、3、4、5、6、7、8、9、10；半时 1、2、3、4、7、8、9、10、11；五分格分钟 10、15、20、25、30、35、40、45、50；任意分钟 14 个 |
| 语文四选一 | 1637 题（7 包） | 已纳入自动审计 + 人工双人抽检表 |
| 科学四选一 | 324 题（9 包） | 已纳入自动审计 + 人工双人抽检表 |
| 四选一合计 | **3626 题**（29 包） | 覆盖全部内置四选一题库 |
| 英语核心词表 | 19 份 / 760 行 / **529 去重词** | 内嵌发音覆盖 529/529（100%）；词图覆盖 225/529（42.5%） |
| 剑桥分级词库（含扩展） | 5 级 / 1018 去重词 | 与核心词表合并后共 1156 个去重英文词 |

## 2. 自动检查汇总

| 检查项 | 数量 | 级别 | 说明 |
|---|---:|---|---|
| 跨包重复题号 (`duplicate_choice_id`) | 0 | error | 阻塞级：内置四选一题号全局必须唯一 |
| 裸数字题号 (`bare_numeric_choice_id`) | 0 | error | 阻塞级：禁止内置四选一题使用纯数字 ID |
| 数学答案反算不一致 (`math_mismatch`) | 0 | error | 阻塞级：标注答案与独立算式反算结果不同 |
| 钟面反算不一致 (`clock_mismatch`) | 0 | error | 阻塞级：钟面角度反算时刻与标注答案不同 |
| 可视化数学反算不一致 (`visual_mismatch`) | 0 | error | 阻塞级：SVG 可视化数学题反算结果与标注答案不同 |
| 钟表题未覆盖反算 (`clock_unparsed`) | 0 | info | 钟表文字题未命中反算模板或事实表 |
| 题池容量过小 (`pack_pool_too_small`) | 0 | warn | 题包总题量低于 20 题 |
| 题干词根泄露 (`stem_char_leak`) | 0 | warn | 叠词/仿写等题型题干实词单向泄露至正确答案 |
| 重复语义题干 (`duplicate_semantic`) | 0 | warn | 同学科内规范化题干重复 |
| 选项异常长短 (`option_length_anomaly`) | 0 | warn | 正确答案显著长于或短于全部干扰项 |
| 可疑绝对化表述 (`absolute_wording`) | 9 | warn | 语文/科学题干或答案含“一定/总是/唯一/绝对”等词 |
| 解析缺失 (`explanation_missing`) | 0 | warn | 缺少战后解析 |
| 解析与答案潜在冲突 (`explanation_mismatch`) | 0 | warn | 解析提及长干扰项却未出现答案，待复核 |
| 核心词表发音缺失 (`word_clip_missing`) | 0 | warn | 英语核心词条缺少内置 MP3 |
| 同词释义写法差异 (`word_meaning_conflict`) | 0 | info | 同一英文词在不同词表中文释义写法不同 |
| 缺少具体年级标签 (`missing_grade_tag`) | 0 | info | 题包级仅标“小学”，未细分到 1～6 年级（M2 待补） |
| 缺少技能标签 (`missing_skill_tag`) | 0 | info | 题包缺少显式 skillId / unit（M2 待补） |

## 3. 阻塞错误（Error）

无阻塞错误（数学反算全部一致）。

## 4. 自动标疑清单（Warn，共 9 条）

| 类型 | 学科 | 题包 | 题号 | 详情 |
|---|---|---|---|---|
| `absolute_wording` | chinese | `builtin-chinese-grade-4` (四年级) | `zh-word-in-context-「她做事总是留有余地」的「余地」指？` | 含绝对化表述「总是」，需人工核对科学/语文严谨性：“「她做事总是留有余地」的「余地」指？” → “回旋空间” |
| `absolute_wording` | chinese | `builtin-chinese-grade-5` (五年级) | `zh-idioms-in-context-他做事总是虎头蛇尾，刚坚持两天就放弃了。该用？` | 含绝对化表述「总是」，需人工核对科学/语文严谨性：“他做事总是虎头蛇尾，刚坚持两天就放弃了。该用？” → “半途而废” |
| `absolute_wording` | chinese | `builtin-chinese-grade-5` (五年级) | `zh-idioms-in-context-遇到不懂的词语，他马上翻字典查明白，绝不敷衍。该用？` | 含绝对化表述「绝不」，需人工核对科学/语文严谨性：“遇到不懂的词语，他马上翻字典查明白，绝不敷衍。该用？” → “追根究底” |
| `absolute_wording` | chinese | `builtin-chinese-grade-5` (五年级) | `zh-character-description-用了哪种人物描写？我暗暗下定决心，一定要把字练工整。` | 含绝对化表述「一定」，需人工核对科学/语文严谨性：“用了哪种人物描写？我暗暗下定决心，一定要把字练工整。” → “心理描写” |
| `absolute_wording` | chinese | `builtin-chinese-grade-5` (五年级) | `zh-reading-inference-窗玻璃上结了一层厚厚的冰花。室外气温一定？` | 含绝对化表述「一定」，需人工核对科学/语文严谨性：“窗玻璃上结了一层厚厚的冰花。室外气温一定？” → “在零度以下” |
| `absolute_wording` | chinese | `builtin-chinese-grade-5` (五年级) | `zh-rhetorical-devices-主要用了什么修辞？向日葵总是笑眯眯地仰望着太阳。` | 含绝对化表述「总是」，需人工核对科学/语文严谨性：“主要用了什么修辞？向日葵总是笑眯眯地仰望着太阳。” → “拟人” |
| `absolute_wording` | chinese | `builtin-chinese-grade-6` (六年级) | `zh-sentence-errors-这句有什么问题？我们一定要爱护公共财物和环境卫生。` | 含绝对化表述「一定」，需人工核对科学/语文严谨性：“这句有什么问题？我们一定要爱护公共财物和环境卫生。” → “搭配不当” |
| `absolute_wording` | chinese | `builtin-chinese-grade-6` (六年级) | `zh-sentence-errors-这句有什么问题？他一贯从不迟到，偶尔迟到一两次。` | 含绝对化表述「从不」，需人工核对科学/语文严谨性：“这句有什么问题？他一贯从不迟到，偶尔迟到一两次。” → “前后矛盾” |
| `absolute_wording` | chinese | `builtin-chinese-grade-6` (六年级) | `zh-sentence-errors-这句有什么问题？我估计他一定能拿到冠军。` | 含绝对化表述「一定」，需人工核对科学/语文严谨性：“这句有什么问题？我估计他一定能拿到冠军。” → “前后矛盾” |

## 5. 年级与技能缺标签基线（共 0 条，供 M2 补齐）

所有题包均已有年级与技能标签。

## 7. 语文、科学与钟面人工双人抽检表

已生成 [content-review-checklist.csv](content-review-checklist.csv)，共 **242 题**（语文 176 题、科学 36 题、钟面 30 题），包含所有自动标疑题以及按题包/难度分层的确定性抽检样本（每包 ≥10% 且至少 3 题）；钟面题重点目检时针偏移与小格清晰。
