import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { aiDelayScaleForQuestion, createAiPlayer, createCoopAiPlayer } from '../src/core/battle/ai';
import { createCoopChoiceBattle } from '../src/core/battle/coop';
import { createChoiceBattle, getTimeLimit } from '../src/core/battle/engine';
import {
  effectiveTimeLimit,
  extraSecondsForQuestion,
  formatExplanationSnippet,
  questionCharLength,
  shouldAutoReadPrompt,
} from '../src/core/battle/pacing';
import { parseSettings } from '../src/core/platform/storage';
import { mulberry32 } from '../src/core/rng';
import {
  DEFAULT_CONFIG,
  type BattleQuestion,
  type ChoiceEntry,
  type ChoiceQuestion,
  type Question,
} from '../src/core/types';

function makeChoiceQ(prompt: string, options: [string, string, string, string], explanation?: string): ChoiceQuestion {
  return {
    id: 1,
    mode: 'choice',
    prompt,
    options,
    answerIndex: 0,
    entry: {
      id: 'q-test',
      difficulty: 'basic',
      prompt,
      answer: options[0],
      distractors: [options[1], options[2], options[3]],
      ...(explanation ? { explanation } : {}),
    },
  };
}

function makeWordQ(mode: Question['mode'], prompt: string, options: [string, string, string, string]): Question {
  return {
    id: 2,
    mode,
    prompt,
    options,
    answerIndex: 0,
    word: { en: mode === 'en2zh' ? prompt : options[0], zh: mode === 'en2zh' ? options[0] : prompt },
  };
}

describe('Q06 · 长题动态思考宽限（pacing.ts）', () => {
  it('questionCharLength 计算题干与 4 个选项去空白后的总字符数', () => {
    const q = makeChoiceQ('3 + 5 = ?', [' 8 ', '7', '9', '10']);
    // 去掉空格：'3+5=?'(5) + '8'(1) + '7'(1) + '9'(1) + '10'(2) = 10
    expect(questionCharLength(q)).toBe(10);
    expect(questionCharLength(null)).toBe(0);
    expect(questionCharLength(undefined)).toBe(0);
  });

  it('extraSecondsForQuestion 按 16 / 28 字阶梯返回 +0 / +2 / +4 秒', () => {
    // 16 字边界：12 + 4 = 16 -> 0s
    expect(extraSecondsForQuestion(makeChoiceQ('一二三四五六七八九十甲乙', ['1', '2', '3', '4']))).toBe(0);
    // 17 字边界：13 + 4 = 17 -> +2s
    expect(extraSecondsForQuestion(makeChoiceQ('一二三四五六七八九十甲乙丙', ['1', '2', '3', '4']))).toBe(2);
    // 28 字边界：24 + 4 = 28 -> +2s
    expect(extraSecondsForQuestion(makeChoiceQ('一二三四五六七八九十甲乙丙丁戊己庚辛壬癸子丑寅卯', ['1', '2', '3', '4']))).toBe(2);
    // 29 字边界：25 + 4 = 29 -> +4s
    expect(extraSecondsForQuestion(makeChoiceQ('一二三四五六七八九十甲乙丙丁戊己庚辛壬癸子丑寅卯辰', ['1', '2', '3', '4']))).toBe(4);
    expect(extraSecondsForQuestion(null)).toBe(0);
    expect(extraSecondsForQuestion(undefined)).toBe(0);
  });

  it('英文词条题保持既有定时节奏（+0s），不限时局（0）始终返回 0', () => {
    const enQ = makeWordQ('zh2en', '图书馆', ['library', 'mountain', 'hypothesis', 'evidence']);
    expect(questionCharLength(enQ)).toBeGreaterThanOrEqual(29);
    expect(extraSecondsForQuestion(enQ)).toBe(0);

    const longChoice = makeChoiceQ('下面哪一句话把春风吹拂柳枝的景象描写得最生动形象？', ['微风拂面', '春风如剪', '大雪纷飞', '烈日炎炎']);
    expect(effectiveTimeLimit(0, longChoice)).toBe(0);
    expect(effectiveTimeLimit(10, longChoice)).toBe(14);
  });
});

describe('Q06 · 对战与合作引擎限时宽限 + AI 减速联动', () => {
  const shortEntries: ChoiceEntry[] = [
    { id: 's1', difficulty: 'basic', prompt: '3 + 4 = ?', answer: '7', distractors: ['6', '8', '9'] },
    { id: 's2', difficulty: 'basic', prompt: '5 + 2 = ?', answer: '7', distractors: ['6', '8', '9'] },
    { id: 's3', difficulty: 'basic', prompt: '6 + 3 = ?', answer: '9', distractors: ['7', '8', '10'] },
    { id: 's4', difficulty: 'basic', prompt: '8 - 2 = ?', answer: '6', distractors: ['4', '5', '7'] },
  ];
  const midEntries: ChoiceEntry[] = [
    { id: 'm1', difficulty: 'basic', prompt: '下面哪一个词语是描写春天的？', answer: '鸟语花香', distractors: ['冰天雪地', '烈日炎炎', '秋高气爽'] },
    { id: 'm2', difficulty: 'basic', prompt: '下列哪一个汉字的部首是三点水？', answer: '清澈', distractors: ['森林', '火焰', '高山'] },
    { id: 'm3', difficulty: 'basic', prompt: '下列哪一个动物属于哺乳动物？', answer: '海豚', distractors: ['青蛙', '蝴蝶', '麻雀'] },
    { id: 'm4', difficulty: 'basic', prompt: '一年之中白昼最长的是哪一天？', answer: '夏至', distractors: ['冬至', '春分', '秋分'] },
  ];
  const longEntries: ChoiceEntry[] = [
    {
      id: 'l1',
      difficulty: 'challenge',
      prompt: '把冰冷的果汁倒进干燥的玻璃杯里，过一会儿外壁出现小水珠，主要原因是？',
      answer: '空气中水蒸气遇冷液化',
      distractors: ['杯里果汁渗出来了', '空气遇冷直接结冰', '玻璃杯壁自己生水'],
      explanation: '空气里的水蒸气碰到冷杯壁会液化成小水珠，不是杯内液体渗出。',
    },
    {
      id: 'l2',
      difficulty: 'challenge',
      prompt: '图书馆原有三十六本科学绘本，上午借走十二本，下午又还回九本，现在有几本？',
      answer: '三十三本',
      distractors: ['三十二本', '三十四本', '三十五本'],
      explanation: '先减借走的 12 本剩 24 本，再加上还回的 9 本得 33 本。',
    },
    {
      id: 'l3',
      difficulty: 'challenge',
      prompt: '小明想在班会上劝大家爱护教室里的绿植，下面哪一种说法既礼貌又有说服力？',
      answer: '绿植让我们呼吸更清新，大家一起照顾它吧',
      distractors: '谁碰花盆我就告诉老师罚他值日一星期'.split('__').concat(['花草枯了反正学校还会再买不用管', '这盆绿植真难看早点搬走算了']) as [string, string, string],
    },
    {
      id: 'l4',
      difficulty: 'challenge',
      prompt: '在没有风的晴朗夜晚，树叶上常常会凝结出一颗颗晶莹的露珠，这是什么物态变化？',
      answer: '气体变成液体的液化',
      distractors: ['液体变成气体的蒸发', '固体变成液体的熔化', '液体变成固体的凝固'],
    },
  ];

  it('对战引擎：短题按基础限时超时，中长题 +2s，超长题 +4s，不限时局恒不超时', () => {
    const baseCfg = { ...DEFAULT_CONFIG, timePerQuestion: 10, feedbackMs: 100 };

    const shortEng = createChoiceBattle(shortEntries, baseCfg, mulberry32(1));
    shortEng.start(0);
    expect(getTimeLimit(shortEng.state.config, 'p1', shortEng.state.players.p1.question)).toBe(10);
    expect(shortEng.update(9999)).toEqual([]);
    expect(shortEng.update(10000).some(e => e.type === 'timeout' && e.player === 'p1')).toBe(true);

    const midEng = createChoiceBattle(midEntries, baseCfg, mulberry32(2));
    midEng.start(0);
    const midLimit = getTimeLimit(midEng.state.config, 'p1', midEng.state.players.p1.question);
    expect(midLimit).toBe(12);
    expect(midEng.update(11999)).toEqual([]);
    expect(midEng.update(12000).some(e => e.type === 'timeout' && e.player === 'p1')).toBe(true);

    const longEng = createChoiceBattle(longEntries, baseCfg, mulberry32(3));
    longEng.start(0);
    expect(getTimeLimit(longEng.state.config, 'p1', longEng.state.players.p1.question)).toBe(14);
    expect(longEng.update(13999)).toEqual([]);
    expect(longEng.update(14000).some(e => e.type === 'timeout' && e.player === 'p1')).toBe(true);

    const unlimitedEng = createChoiceBattle(longEntries, { ...baseCfg, timePerQuestion: 0 }, mulberry32(4));
    unlimitedEng.start(0);
    expect(getTimeLimit(unlimitedEng.state.config, 'p1', unlimitedEng.state.players.p1.question)).toBe(0);
    expect(unlimitedEng.update(60000)).toEqual([]);
  });

  it('合作引擎：超长四选一题在限时局获得 +4s 宽限，不限时局恒为 0', () => {
    const coopEng = createCoopChoiceBattle(
      longEntries,
      { ...DEFAULT_CONFIG, timePerQuestion: 8, feedbackMs: 100, demonDamage: 0 },
      mulberry32(7),
      9,
    );
    coopEng.start(0);
    expect(getTimeLimit(coopEng.state.config, 'p1', coopEng.state.players.p1.question)).toBe(12);
    expect(coopEng.update(11999).some(e => e.type === 'timeout')).toBe(false);
    expect(coopEng.update(12000).some(e => e.type === 'timeout' && e.player === 'p1')).toBe(true);

    const coopUnlimited = createCoopChoiceBattle(
      longEntries,
      { ...DEFAULT_CONFIG, timePerQuestion: 0, feedbackMs: 100, demonDamage: 0 },
      mulberry32(8),
      9,
    );
    coopUnlimited.start(0);
    expect(coopUnlimited.update(40000).some(e => e.type === 'timeout')).toBe(false);
  });

  it('AI 减速联动：总字数 ≥ 25 的中文长题倍率落在 1.15x ~ 1.25x，且实战延时同步放慢', () => {
    const q25 = makeChoiceQ('一二三四五六七八九十甲乙丙丁戊己庚', ['苹果', '香蕉', '西瓜', '橘子']); // 17 + 8 = 25
    const q40 = makeChoiceQ('把冰冷的果汁倒进干燥的玻璃杯里，外壁出现水珠原因是？', ['水蒸气遇冷液化', '果汁渗出来了', '空气直接结冰', '杯壁自己生水']);
    expect(aiDelayScaleForQuestion(q25, undefined, 'hard')).toBeCloseTo(1.15, 5);
    expect(aiDelayScaleForQuestion(q40, undefined, 'hard')).toBe(1.25);

    // 英语题保持稳定，不触发中文长题减速
    const enLong = makeWordQ('zh2en', '环境与可持续发展', ['environment', 'sustainable', 'development', 'conservation']);
    expect(aiDelayScaleForQuestion(enLong, 'zh2en', 'hard')).toBeLessThanOrEqual(1);

    const duelEng = createChoiceBattle(longEntries, { ...DEFAULT_CONFIG, timePerQuestion: 0 }, mulberry32(9));
    duelEng.start(0);
    const duelAi = createAiPlayer('hard', () => 0);
    // hard minMs=1200, scale=1.25 -> 1500ms
    expect(duelAi.step(duelEng.state, 1499)).toBeNull();
    expect(duelAi.step(duelEng.state, 1500)).not.toBeNull();

    const coopEng = createCoopChoiceBattle(longEntries, { ...DEFAULT_CONFIG, timePerQuestion: 0 }, mulberry32(10), 9);
    coopEng.start(0);
    const coopAi = createCoopAiPlayer('normal', () => 0);
    // normal minMs=2000, scale=1.25 -> 2500ms
    expect(coopAi.step(coopEng.state, 2499)).toBeNull();
    expect(coopAi.step(coopEng.state, 2500)).not.toBeNull();
  });
});

describe('Q06 · 低龄自动朗读题干策略与持久化', () => {
  it('仅在开启 autoReadPrompt、未静音、非听力模式、非 AI 侧的四选一中文题干触发', () => {
    const zhQ = makeChoiceQ('「小鸟」的「鸟」是第几声？', ['第三声', '第一声', '第二声', '第四声']);
    const enQ = makeWordQ('en2zh', 'apple', ['苹果', '香蕉', '书桌', '时钟']);

    expect(shouldAutoReadPrompt({ autoReadPrompt: true, muted: false, question: zhQ, player: 'p1' })).toBe(true);
    expect(shouldAutoReadPrompt({ autoReadPrompt: true, muted: false, question: zhQ, player: 'p2', isAiP2: false })).toBe(true);
    expect(shouldAutoReadPrompt({ autoReadPrompt: false, muted: false, question: zhQ, player: 'p1' })).toBe(false);
    expect(shouldAutoReadPrompt({ autoReadPrompt: undefined, muted: false, question: zhQ, player: 'p1' })).toBe(false);
    expect(shouldAutoReadPrompt({ autoReadPrompt: true, muted: true, question: zhQ, player: 'p1' })).toBe(false);
    expect(shouldAutoReadPrompt({ autoReadPrompt: true, muted: false, question: zhQ, player: 'p2', isAiP2: true })).toBe(false);
    expect(shouldAutoReadPrompt({ autoReadPrompt: true, muted: false, question: zhQ, player: 'p2', isSolo: true })).toBe(false);
    expect(shouldAutoReadPrompt({ autoReadPrompt: true, muted: false, question: enQ, player: 'p1' })).toBe(false);
    expect(shouldAutoReadPrompt({ autoReadPrompt: true, muted: false, question: zhQ, player: 'p1', listening: true })).toBe(false);
  });

  it('settings.autoReadPrompt 读写持久化且旧档缺省保持关闭', () => {
    expect(parseSettings(null).autoReadPrompt).toBeUndefined();
    expect(parseSettings(JSON.stringify({ autoReadPrompt: true })).autoReadPrompt).toBe(true);
    expect(parseSettings(JSON.stringify({ autoReadPrompt: false })).autoReadPrompt).toBe(false);
    expect(parseSettings(JSON.stringify({ autoReadPrompt: 'yes' })).autoReadPrompt).toBeUndefined();
  });
});

describe('Q06 · 结算错题直览卡解析精简与界面守卫', () => {
  it('formatExplanationSnippet 按 ≤28 字截断并加 💡 前缀与省略号', () => {
    expect(formatExplanationSnippet(undefined)).toBe('');
    expect(formatExplanationSnippet('   ')).toBe('');

    const shortExp = '先算个位再向十位借一。';
    expect(formatExplanationSnippet(shortExp)).toBe('💡 ' + shortExp);

    const exact28 = '一二三四五六七八九十甲乙丙丁戊己庚辛壬癸子丑寅卯辰巳午未';
    expect(exact28.length).toBe(28);
    expect(formatExplanationSnippet(exact28)).toBe('💡 ' + exact28);

    const longExp = '空气中的水蒸气遇到冰冷的玻璃杯外壁后放热液化成小水珠，并不是杯内液体渗出。';
    const out = formatExplanationSnippet(longExp);
    expect(out.startsWith('💡 ')).toBe(true);
    expect(out.endsWith('…')).toBe(true);
    expect(out.slice('💡 '.length).length).toBeLessThanOrEqual(28);
  });

  it('battle.ts / battle.css / result.ts / result-modals.css / parent.ts 满足 Q06 体验与布局守卫', () => {
    const battleTs = readFileSync(resolve('src/ui/battle/battle.ts'), 'utf8');
    const battleCss = readFileSync(resolve('src/styles/battle.css'), 'utf8');
    const resultTs = readFileSync(resolve('src/ui/screens/result.ts'), 'utf8');
    const resultCss = readFileSync(resolve('src/styles/result-modals.css'), 'utf8');
    const parentTs = readFileSync(resolve('src/ui/screens/parent.ts'), 'utf8');

    // 倒计时与引擎同步 + 自动朗读接入 + 切题/作答/暂停停止
    expect(battleTs).toContain('getTimeLimit(params.config, p, state.question)');
    expect(battleTs).toContain('shouldAutoReadPrompt');
    expect(battleTs).toContain('stopAutoRead(');

    // 战中答错/超时 650ms 绿框亮正解 + 微标，且不改动默认 feedbackMs
    expect(battleTs).toContain('opt-reveal-correct');
    expect(battleTs).toContain('正解');
    expect(battleCss).toContain('.opt-reveal-correct');
    expect(battleCss).toContain('.academy .bt-root .bt-option.bt-answer.opt-reveal-correct');
    expect(battleCss).toContain('html.low-fx .bt-root .bt-option.bt-answer.opt-reveal-correct');

    // 结算页错题直览卡展示 explanation 且严守 576..732 纵深边界
    expect(resultTs).toContain('formatExplanationSnippet');
    expect(resultTs).toContain('sc-miss-preview-exp');
    expect(resultCss).toContain('.sc-miss-preview-exp');
    const previewTop = Number(resultCss.match(/\.sc-miss-preview\s*\{[^}]*top:\s*(\d+)px/)?.[1] || 0);
    const previewHeight = Number(resultCss.match(/\.sc-miss-preview\s*\{[^}]*height:\s*(\d+)px/)?.[1] || 0);
    expect(previewTop).toBeGreaterThanOrEqual(576);
    expect(previewTop + previewHeight).toBeLessThanOrEqual(732);

    // 家长中心自动朗读题干开关绑定 autoReadPrompt
    expect(parentTs).toContain('自动朗读题干（低年级推荐）');
    expect(parentTs).toContain('autoReadPrompt');
  });
});
