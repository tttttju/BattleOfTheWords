// Q02 旧档迁移表：将早期三科裸数字题号（c:1 ~ c:32）安全映射到全局命名空间 ID。
// 静态维护，避免 mastery.ts 反向依赖 src/data/* 造成循环引用。

const MATH_SUB_LEGACY_PROMPTS: Readonly<Record<string, string>> = {
  '52 − 18 = ?': 'math-sub-1',
  '63 − 29 = ?': 'math-sub-2',
  '71 − 26 = ?': 'math-sub-3',
  '82 − 45 = ?': 'math-sub-4',
  '94 − 57 = ?': 'math-sub-5',
  '46 − 28 = ?': 'math-sub-6',
  '73 − 38 = ?': 'math-sub-7',
  '61 − 47 = ?': 'math-sub-8',
  '55 − 19 = ?': 'math-sub-9',
  '83 − 66 = ?': 'math-sub-10',
  '92 − 35 = ?': 'math-sub-11',
  '34 − 17 = ?': 'math-sub-12',
  '32 − 7 = ?': 'math-sub-13',
  '41 − 6 = ?': 'math-sub-14',
  '53 − 8 = ?': 'math-sub-15',
  '62 − 9 = ?': 'math-sub-16',
  '70 − 4 = ?': 'math-sub-17',
  '84 − 7 = ?': 'math-sub-18',
  '92 − 5 = ?': 'math-sub-19',
  '24 − 8 = ?': 'math-sub-20',
  '15 − 9 = ?': 'math-sub-21',
  '43 − 5 = ?': 'math-sub-22',
  '304 − 178 = ?': 'math-sub-23',
  '402 − 167 = ?': 'math-sub-24',
  '503 − 286 = ?': 'math-sub-25',
  '607 − 348 = ?': 'math-sub-26',
  '704 − 259 = ?': 'math-sub-27',
  '806 − 478 = ?': 'math-sub-28',
  '905 − 687 = ?': 'math-sub-29',
  '600 − 287 = ?': 'math-sub-30',
  '501 − 263 = ?': 'math-sub-31',
  '700 − 456 = ?': 'math-sub-32',
};

const ZH_LANG_LEGACY_PROMPTS: Readonly<Record<string, string>> = {
  '「一行白鹭上青天」中，「行」读什么？': 'zh-lang-1',
  '「他重新读了一遍」中，「重」读什么？': 'zh-lang-2',
  '「今天的音乐真好听」中，「乐」读什么？': 'zh-lang-3',
  '「朝阳照进窗户」中，「朝」读什么？': 'zh-lang-4',
  '「不小心睡着了」中，「着」读什么？': 'zh-lang-5',
  '「这张纸太薄了」中，「薄」读什么？': 'zh-lang-6',
  '「他穿着一件白衬衫」中，「着」读什么？': 'zh-lang-7',
  '「她担心会迟到」中，「担」读什么？': 'zh-lang-8',
  '「我读到有趣的地方，忍不住笑了。」哪个词最贴切？': 'zh-lang-9',
  '大家一起出主意、想办法。哪个词最贴切？': 'zh-lang-10',
  '「教室十分安静」中，哪个词可以替换「安静」？': 'zh-lang-11',
  '明明已经画好了蛇，却又添了几只脚。这叫什么？': 'zh-lang-12',
  '小雨看书太入迷，连身旁的说话声都没听见。她在怎样地读？': 'zh-lang-13',
  '一个人说的话和做的事总能对得上。哪个词最贴切？': 'zh-lang-14',
  '「虽然下雨，（ ）比赛照常举行。」括号里填什么？': 'zh-lang-15',
  '「只有认真观察，（ ）能发现细节。」括号里填什么？': 'zh-lang-16',
  '「低头思故乡」直接写出了怎样的心情？': 'zh-lang-17',
  '「欲穷千里目，更上一层楼」中，「穷」是什么意思？': 'zh-lang-18',
  '「春风又绿江南岸」的「绿」在句中是什么意思？': 'zh-lang-19',
  '「野火烧不尽，春风吹又生」着重表现小草的什么特点？': 'zh-lang-20',
  '「疑是银河落九天」把眼前的什么想象成银河？': 'zh-lang-21',
  '「春眠不觉晓」中的「晓」指什么时候？': 'zh-lang-22',
  '「遥知不是雪，为有暗香来」是凭什么辨出梅花的？': 'zh-lang-23',
  '「不及汪伦送我情」中，「不及」是什么意思？': 'zh-lang-24',
};

const SCI_STATE_LEGACY_PROMPTS: Readonly<Record<string, string>> = {
  '冰块变成液态水，这个过程叫什么？': 'sci-state-1',
  '水在冰格里结成冰，发生了什么变化？': 'sci-state-2',
  '湿毛巾晾干时，水主要发生了什么变化？': 'sci-state-3',
  '空气中的水蒸气变成小水滴，叫什么？': 'sci-state-4',
  '雪花落到温暖的手心后化成水，叫什么？': 'sci-state-5',
  '下面哪一种是水的气态？': 'sci-state-6',
  '下面哪一种是水的固态？': 'sci-state-7',
  '清晨草叶上的露珠主要是哪种状态的水？': 'sci-state-8',
  '冷饮杯外壁的小水珠主要来自哪里？': 'sci-state-9',
  '同样湿的布，摊开更快干，增加了什么？': 'sci-state-10',
  '有风时湿衣服更快干，风带走了什么？': 'sci-state-11',
  '冬天朝冷玻璃哈气，白雾主要是什么？': 'sci-state-12',
  '阳光下小水洼逐渐变浅，水主要去哪了？': 'sci-state-13',
  '煮水时锅盖内侧出现水滴，最直接的原因是什么？': 'sci-state-14',
  '熔化后的蜡烛油冷却变硬，属于哪种变化？': 'sci-state-15',
  '同样条件下，哪一项通常能使水蒸发更快？': 'sci-state-16',
  '湿布放密闭盒里变干，盒壁现水珠，经历了？': 'sci-state-17',
  '只研究水温对蒸发的影响，两份水该怎么放？': 'sci-state-18',
  '等量水装浅盘和窄口杯放同处，哪个先干？': 'sci-state-19',
  '密封袋里的冰块全熔成水，总质量怎样变？': 'sci-state-20',
  '冬天进温暖房间眼镜起雾，原因是什么？': 'sci-state-21',
  '杯里的冰先化成水，几天后干了，发生了？': 'sci-state-22',
  '湿布敷皮肤觉得发凉，水蒸发时发生了？': 'sci-state-23',
  '擦干冷饮杯壁后又冒水珠，最合理的解释？': 'sci-state-24',
};

const PROMPT_TO_NEW_ID: Readonly<Record<string, string>> = {
  ...MATH_SUB_LEGACY_PROMPTS,
  ...ZH_LANG_LEGACY_PROMPTS,
  ...SCI_STATE_LEGACY_PROMPTS,
};

const BARE_CHOICE_KEY_RE = /^c:(\d+)$/;

/**
 * 尝试将旧版裸数字四选一键（`c:1` ~ `c:32`）映射到新的全局唯一题号。
 * 无法确定归属时返回 null（保留原键只读，避免误并或污染新题统计）。
 */
export function resolveLegacyBareChoiceId(
  key: string,
  src?: string,
  prompt?: string,
): string | null {
  const m = BARE_CHOICE_KEY_RE.exec(key);
  if (!m) return null;
  const num = Number(m[1]);
  if (!Number.isInteger(num) || num < 1) return null;

  if (src === 'builtin-math-subtraction' && num <= 32) return 'math-sub-' + num;
  if (src === 'builtin-chinese-language' && num <= 24) return 'zh-lang-' + num;
  if (src === 'builtin-science-state-changes' && num <= 24) return 'sci-state-' + num;

  if (prompt) {
    const mapped = PROMPT_TO_NEW_ID[prompt.trim()];
    if (mapped) return mapped;
  }
  return null;
}
