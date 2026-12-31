import { describe, expect, it } from 'vitest';
import { buildReviewList, mergeWordLists, importWordText, parseWordText, serializeWords, validateForBattle } from '../src/core/questions/wordlist';
import { SAMPLE_LISTS } from '../src/data/samples';

describe('parseWordText', () => {
  it('parses space / comma / colon / phrase / tab / chinese-first / T-shirt', () => {
    const text = [
      'hurt 伤害',
      'hurt,伤害',
      'hurt：伤害',
      'hardly ever 几乎从不',
      'look after 照顾；照看',
      'hurt\t伤害',
      '伤害 hurt',
      'T-shirt T恤衫',
    ].join('\n');
    const r = parseWordText(text);
    expect(r.errors).toEqual([]);
    expect(r.words.map((w) => w.en)).toEqual([
      'hurt',
      'hardly ever',
      'look after',
      'T-shirt',
    ]);
    expect(r.words[0].zh).toBe('伤害');
    expect(r.words[1]).toEqual({ en: 'hardly ever', zh: '几乎从不' });
    expect(r.words[2]).toEqual({ en: 'look after', zh: '照顾；照看' });
    expect(r.words[3]).toEqual({ en: 'T-shirt', zh: 'T恤衫' });
    expect(r.duplicates).toEqual(['hurt', 'hurt', 'hurt', 'hurt']);
  });

  it('parses each format alone', () => {
    expect(parseWordText('hurt 伤害').words).toEqual([{ en: 'hurt', zh: '伤害' }]);
    expect(parseWordText('hurt,伤害').words).toEqual([{ en: 'hurt', zh: '伤害' }]);
    expect(parseWordText('hurt：伤害').words).toEqual([{ en: 'hurt', zh: '伤害' }]);
    expect(parseWordText('hardly ever 几乎从不').words).toEqual([
      { en: 'hardly ever', zh: '几乎从不' },
    ]);
    expect(parseWordText('look after 照顾；照看').words).toEqual([
      { en: 'look after', zh: '照顾；照看' },
    ]);
    expect(parseWordText('hurt\t伤害').words).toEqual([{ en: 'hurt', zh: '伤害' }]);
    expect(parseWordText('伤害 hurt').words).toEqual([{ en: 'hurt', zh: '伤害' }]);
    expect(parseWordText('T-shirt T恤衫').words).toEqual([{ en: 'T-shirt', zh: 'T恤衫' }]);
  });

  it('skips empty lines and # comments', () => {
    const text = ['', '# 注释', '  # 也是注释', 'cat 猫', '   ', 'dog 狗'].join('\n');
    const r = parseWordText(text);
    expect(r.words).toEqual([
      { en: 'cat', zh: '猫' },
      { en: 'dog', zh: '狗' },
    ]);
    expect(r.errors).toEqual([]);
  });

  it('reports missing english / chinese', () => {
    const r = parseWordText('伤害\ncat\n   ：  \n');
    expect(r.words).toEqual([]);
    expect(r.errors.map((e) => e.reason)).toEqual(['缺英文', '缺中文', '缺英文']);
    expect(r.errors[0].line).toBe(1);
    expect(r.errors[1].line).toBe(2);
  });

  it('keeps first duplicate and records later originals', () => {
    const r = parseWordText('Cat 猫\ncat 猫咪\nCAT 小猫');
    expect(r.words).toEqual([{ en: 'Cat', zh: '猫' }]);
    expect(r.duplicates).toEqual(['cat', 'CAT']);
  });

  it('serializes as en tab zh', () => {
    expect(serializeWords([{ en: 'cat', zh: '猫' }, { en: 'dog', zh: '狗' }])).toBe(
      'cat\t猫\ndog\t狗',
    );
  });
});

describe('validateForBattle', () => {
  it('requires 4 unique english and 4 unique chinese', () => {
    const four = [
      { en: 'a', zh: '一' },
      { en: 'b', zh: '二' },
      { en: 'c', zh: '三' },
      { en: 'd', zh: '四' },
    ];
    expect(validateForBattle(four)).toBeNull();
    expect(validateForBattle(four.slice(0, 3))).toBe('至少要有 4 个不同英文和 4 个不同中文意思，才能出四选一');
    expect(
      validateForBattle([
        { en: 'a', zh: '一' },
        { en: 'b', zh: '一' },
        { en: 'c', zh: '三' },
        { en: 'd', zh: '四' },
      ]),
    ).toBe('至少要有 4 个不同英文和 4 个不同中文意思，才能出四选一');
  });
});

describe('SAMPLE_LISTS', () => {
  it('has 13 builtin lists with 14-20 unique words each', () => {
    expect(SAMPLE_LISTS).toHaveLength(13);
    for (const list of SAMPLE_LISTS) {
      expect(list.id.slice(0, 8)).toBe('builtin-');
      expect(list.builtin).toBe(true);
      expect(list.unit).toBe('主题精选');
      expect(list.createdAt).toBe(0);
      expect(list.words.length).toBeGreaterThanOrEqual(14);
      expect(list.words.length).toBeLessThanOrEqual(20);
      expect(validateForBattle(list.words)).toBeNull();
    }
    expect(SAMPLE_LISTS.map((l) => l.name)).toEqual([
      '动物',
      '颜色和数字',
      '水果和食物',
      '学校和文具',
      '身体和家人',
      '自然和天气',
      '日常动作',
      '家里和房间',
      '频率副词和日常',
      '常用动词短语',
      '常用形容词',
      '环境与可持续发展',
      '研究与论证',
    ]);
    const adv = SAMPLE_LISTS.find((l) => l.name === '频率副词和日常')!;
    const ens = adv.words.map((w) => w.en);
    for (const need of [
      'always',
      'usually',
      'often',
      'sometimes',
      'hardly ever',
      'never',
      'exercise',
      'homework',
      'weekday',
    ]) {
      expect(ens).toContain(need);
    }
  });
});

it('keeps missed words and supplements even four English words sharing a meaning', () => {
  const missed = ['fast', 'quick', 'rapid', 'swift'].map(en => ({ en, zh: '快' }));
  const source = missed.concat([{ en: 'slow', zh: '慢' }, { en: 'big', zh: '大' }, { en: 'small', zh: '小' }]);
  for (const targets of [missed.slice(0, 1), missed]) {
    const saved = buildReviewList(targets, source);
    expect(saved.slice(0, targets.length)).toEqual(targets);
    expect(validateForBattle(saved)).toBeNull();
  }
  expect(buildReviewList(source, source)).toEqual(source);
});

describe('文本词单导入', () => {
  it('读取带 BOM、表头、引号、逗号和转义引号的 CSV', () => {
    const text = '\uFEFFEnglish,Chinese\r\n"take off","起飞,脱下"\r\nsay,"说""你好"""';
    expect(parseWordText(importWordText(text, 'csv')).words).toEqual([
      { en: 'take off', zh: '起飞,脱下' }, { en: 'say', zh: '说"你好"' },
    ]);
  });
  it('报告格式错误的 CSV 行号', () => {
    expect(() => importWordText('en,zh\na,b,c', 'csv')).toThrow('第 2 行');
  });
  it('读取制表符与普通文本并保留解析错误行号', () => {
    expect(parseWordText(importWordText('英文\t释义\r\ncat\t猫', 'tsv')).words).toEqual([{ en: 'cat', zh: '猫' }]);
    expect(parseWordText(importWordText('cat 猫\ndog', 'txt')).errors[0].line).toBe(2);
  });
});

describe('合并词表', () => {
  it('忽略英文大小写和多余空格，保留首次出现的释义与顺序', () => {
    const first = { words: [{ en: ' Take off ', zh: '起飞' }] };
    const second = { words: [{ en: 'take  OFF', zh: '脱下' }, { en: 'fly', zh: '飞' }] };
    expect(mergeWordLists([first, second])).toEqual([{ en: 'Take off', zh: '起飞' }, { en: 'fly', zh: '飞' }]);
    expect(first.words[0].en).toBe(' Take off ');
    expect(mergeWordLists([])).toEqual([]);
  });

  it('有词表 id 时保留每个词的来源，供复习局取干扰项', () => {
    const merged = mergeWordLists([
      { id: 'list-a', words: [{ en: 'apple', zh: '苹果' }] },
      { id: 'list-b', words: [{ en: 'banana', zh: '香蕉' }] },
    ]);
    expect(merged).toEqual([
      { en: 'apple', zh: '苹果', src: 'list-a' },
      { en: 'banana', zh: '香蕉', src: 'list-b' },
    ]);
  });
});
