// Q08 专题 3 · 人民币与条形统计图（72 题：基础 24 / 进阶 24 / 挑战 24）。
// 覆盖：标价牌购物求总价（整元与几元几角）、多件同物、比价差、付款找零、3～4 柱条形统计图读数/找最值/比多少/求合计。
import { formatJiao } from '../core/questions/visual-math-verify';
import type {
  BarChartItemSpec,
  BarChartVisualSpec,
  ChoiceEntry,
  ChoicePack,
  MoneyItemSpec,
  MoneyPriceVisualSpec,
} from '../core/types';

export const MATH_LIFE_PACK_ID = 'builtin-math-life-chart';

function uniqueMoney(answerJiao: number, candidateJiao: readonly number[]): [string, string, string] {
  const ans = formatJiao(answerJiao);
  const out: string[] = [];
  const seen = new Set<string>([ans]);
  for (let i = 0; i < candidateJiao.length && out.length < 3; i++) {
    const v = candidateJiao[i];
    if (v <= 0) continue;
    const s = formatJiao(v);
    if (!seen.has(s)) {
      seen.add(s);
      out.push(s);
    }
  }
  const step = answerJiao % 10 === 0 ? 10 : 5;
  let k = 1;
  while (out.length < 3) {
    for (const v of [answerJiao + k * step, answerJiao - k * step]) {
      if (v > 0 && out.length < 3) {
        const s = formatJiao(v);
        if (!seen.has(s)) {
          seen.add(s);
          out.push(s);
        }
      }
    }
    k += 1;
  }
  return [out[0], out[1], out[2]];
}

function uniqueUnitVals(answer: number, unit: string, candidates: readonly number[], step = 1): [string, string, string] {
  const out: string[] = [];
  const seen = new Set<number>([answer]);
  for (let i = 0; i < candidates.length && out.length < 3; i++) {
    const v = candidates[i];
    if (v > 0 && !seen.has(v)) {
      seen.add(v);
      out.push(`${v}${unit}`);
    }
  }
  let k = 1;
  while (out.length < 3) {
    for (const v of [answer + k * step, answer - k * step]) {
      if (v > 0 && !seen.has(v) && out.length < 3) {
        seen.add(v);
        out.push(`${v}${unit}`);
      }
    }
    k += 1;
  }
  return [out[0], out[1], out[2]];
}

// ---------- 基础档（24 题）：整元购物 8 + 整元找零 6 + 条形图读数与最值 10 ----------
const BASIC_BUY_YUAN: readonly { items: readonly MoneyItemSpec[]; prompt: string }[] = [
  { items: [{ label: '铅笔', jiao: 20 }, { label: '橡皮', jiao: 30 }], prompt: '买这两样文具一共要多少钱？' },
  { items: [{ label: '尺子', jiao: 40 }, { label: '练习本', jiao: 50 }], prompt: '买尺子和练习本一共多少钱？' },
  { items: [{ label: '牛奶', jiao: 60 }, { label: '面包', jiao: 70 }], prompt: '买牛奶和面包一共要花多少钱？' },
  { items: [{ label: '彩笔', jiao: 80 }, { label: '剪刀', jiao: 50 }], prompt: '买齐图中的文具一共多少钱？' },
  { items: [{ label: '苹果', jiao: 90 }, { label: '香蕉', jiao: 60 }], prompt: '买这两袋水果一共要多少钱？' },
  { items: [{ label: '故事书', jiao: 120 }, { label: '贴纸', jiao: 40 }], prompt: '买故事书和贴纸一共多少钱？' },
  { items: [{ label: '跳绳', jiao: 110 }, { label: '沙包', jiao: 70 }], prompt: '买跳绳和沙包一共要花多少钱？' },
  { items: [{ label: '水壶', jiao: 150 }, { label: '毛巾', jiao: 80 }], prompt: '买这两样用品一共多少钱？' },
];

const BASIC_CHANGE_YUAN: readonly { items: readonly MoneyItemSpec[]; paid: number }[] = [
  { items: [{ label: '笔记本', jiao: 60 }], paid: 100 },
  { items: [{ label: '文具盒', jiao: 130 }], paid: 200 },
  { items: [{ label: '绘本', jiao: 160 }], paid: 200 },
  { items: [{ label: '蜡笔', jiao: 70 }, { label: '胶棒', jiao: 40 }], paid: 200 },
  { items: [{ label: '积木', jiao: 280 }], paid: 500 },
  { items: [{ label: '足球', jiao: 350 }], paid: 500 },
];

const BASIC_CHART_READ: readonly { spec: BarChartVisualSpec; targetIdx: number; prompt: string }[] = [
  {
    spec: {
      kind: 'bar-chart', title: '班级借书统计', unit: '本', max: 10, step: 2,
      bars: [{ label: '童话', value: 8 }, { label: '科普', value: 6 }, { label: '漫画', value: 4 }, { label: '古诗', value: 2 }],
    },
    targetIdx: 0,
    prompt: '看统计图，童话借了多少本？',
  },
  {
    spec: {
      kind: 'bar-chart', title: '水果销量统计', unit: '箱', max: 12, step: 2,
      bars: [{ label: '苹果', value: 10 }, { label: '梨子', value: 6 }, { label: '橘子', value: 8 }, { label: '葡萄', value: 4 }],
    },
    targetIdx: 2,
    prompt: '看统计图，橘子卖了多少箱？',
  },
  {
    spec: {
      kind: 'bar-chart', title: '兴趣小组人数', unit: '人', max: 16, step: 2,
      bars: [{ label: '画画', value: 12 }, { label: '围棋', value: 8 }, { label: '合唱', value: 14 }, { label: '航模', value: 6 }],
    },
    targetIdx: 2,
    prompt: '看统计图，合唱组有多少人？',
  },
  {
    spec: {
      kind: 'bar-chart', title: '本周收集树叶', unit: '片', max: 10, step: 1,
      bars: [{ label: '银杏', value: 7 }, { label: '枫叶', value: 9 }, { label: '梧桐', value: 5 }],
    },
    targetIdx: 0,
    prompt: '看统计图，银杏叶收集了多少片？',
  },
];

const BASIC_CHART_EXTREME: readonly { spec: BarChartVisualSpec; mode: 'max' | 'min'; prompt: string }[] = [
  {
    spec: {
      kind: 'bar-chart', title: '最喜欢的运动', unit: '人', max: 16, step: 2,
      bars: [{ label: '跳绳', value: 14 }, { label: '跑步', value: 8 }, { label: '踢球', value: 10 }, { label: '游泳', value: 6 }],
    },
    mode: 'max',
    prompt: '哪项运动喜欢的人数最多？',
  },
  {
    spec: {
      kind: 'bar-chart', title: '农场动物数量', unit: '只', max: 20, step: 5,
      bars: [{ label: '小鸭', value: 15 }, { label: '小鸡', value: 20 }, { label: '小羊', value: 10 }, { label: '小牛', value: 5 }],
    },
    mode: 'max',
    prompt: '哪种动物的数量最多？',
  },
  {
    spec: {
      kind: 'bar-chart', title: '四天晴雨读书', unit: '页', max: 25, step: 5,
      bars: [{ label: '周一', value: 15 }, { label: '周二', value: 10 }, { label: '周三', value: 25 }, { label: '周四', value: 20 }],
    },
    mode: 'max',
    prompt: '哪一天读的页数最多？',
  },
  {
    spec: {
      kind: 'bar-chart', title: '班级植物角', unit: '盆', max: 10, step: 2,
      bars: [{ label: '绿萝', value: 8 }, { label: '多肉', value: 10 }, { label: '吊兰', value: 6 }, { label: '仙人掌', value: 2 }],
    },
    mode: 'min',
    prompt: '哪种植物摆放的盆数最少？',
  },
  {
    spec: {
      kind: 'bar-chart', title: '校车乘车人数', unit: '人', max: 30, step: 5,
      bars: [{ label: '一线', value: 25 }, { label: '二线', value: 15 }, { label: '三线', value: 20 }, { label: '四线', value: 10 }],
    },
    mode: 'min',
    prompt: '哪条线路乘车人数最少？',
  },
  {
    spec: {
      kind: 'bar-chart', title: '文具店销量', unit: '支', max: 20, step: 5,
      bars: [{ label: '钢笔', value: 10 }, { label: '铅笔', value: 20 }, { label: '荧光笔', value: 5 }, { label: '圆珠笔', value: 15 }],
    },
    mode: 'min',
    prompt: '哪种笔卖出的数量最少？',
  },
];

// ---------- 进阶档（24 题）：几元几角总价 8 + 多件与比价 6 + 两柱比多少与两柱合计 10 ----------
const INTER_JIAO_BUY: readonly { items: readonly MoneyItemSpec[] }[] = [
  { items: [{ label: '圆珠笔', jiao: 25 }, { label: '橡皮', jiao: 15 }] }, // 4元
  { items: [{ label: '豆浆', jiao: 35 }, { label: '包子', jiao: 25 }] }, // 6元
  { items: [{ label: '尺子', jiao: 18 }, { label: '本子', jiao: 25 }] }, // 4元3角
  { items: [{ label: '彩纸', jiao: 48 }, { label: '胶水', jiao: 35 }] }, // 8元3角
  { items: [{ label: '酸奶', jiao: 56 }, { label: '饼干', jiao: 37 }] }, // 9元3角
  { items: [{ label: '发卡', jiao: 64 }, { label: '手链', jiao: 58 }] }, // 12元2角
  { items: [{ label: '笔袋', jiao: 85 }, { label: '转笔刀', jiao: 45 }] }, // 13元
  { items: [{ label: '字典', jiao: 125 }, { label: '书签', jiao: 38 }] }, // 16元3角
];

const INTER_MULTI_AND_DIFF: readonly { mode: 'total' | 'diff'; items: readonly MoneyItemSpec[]; prompt: string }[] = [
  { mode: 'total', items: [{ label: '笔记本', jiao: 40, count: 2 }, { label: '橡皮', jiao: 30 }], prompt: '买 2 本笔记本和 1 块橡皮一共多少钱？' },
  { mode: 'total', items: [{ label: '铅笔', jiao: 15, count: 2 }, { label: '直尺', jiao: 25 }], prompt: '买 2 支铅笔和 1 把直尺一共多少钱？' },
  { mode: 'total', items: [{ label: '果汁', jiao: 50, count: 3 }, { label: '蛋糕', jiao: 60 }], prompt: '买 3 瓶果汁和 1 块蛋糕一共多少钱？' },
  { mode: 'total', items: [{ label: '贴纸', jiao: 35, count: 2 }, { label: '彩笔', jiao: 85 }], prompt: '买 2 张贴纸和 1 盒彩笔一共多少钱？' },
  { mode: 'diff', items: [{ label: '书包', jiao: 380 }, { label: '笔盒', jiao: 150 }], prompt: '书包比笔盒贵多少钱？' },
  { mode: 'diff', items: [{ label: '地球仪', jiao: 265 }, { label: '台灯', jiao: 180 }], prompt: '地球仪和台灯的价格相差多少钱？' },
];

const INTER_CHART_COMPARE: readonly {
  spec: BarChartVisualSpec;
  iA: number;
  iB: number;
  mode: 'diff' | 'sum';
  prompt: string;
}[] = [
  {
    spec: {
      kind: 'bar-chart', title: '二年级植树棵数', unit: '棵', max: 20, step: 2,
      bars: [{ label: '一班', value: 16 }, { label: '二班', value: 10 }, { label: '三班', value: 14 }, { label: '四班', value: 8 }],
    },
    iA: 0, iB: 1, mode: 'diff',
    prompt: '一班比二班多植树多少棵？',
  },
  {
    spec: {
      kind: 'bar-chart', title: '动物园小动物', unit: '只', max: 25, step: 5,
      bars: [{ label: '猴子', value: 20 }, { label: '熊猫', value: 5 }, { label: '长颈鹿', value: 10 }, { label: '企鹅', value: 15 }],
    },
    iA: 0, iB: 2, mode: 'diff',
    prompt: '猴子比长颈鹿多多少只？',
  },
  {
    spec: {
      kind: 'bar-chart', title: '手工折纸统计', unit: '个', max: 30, step: 5,
      bars: [{ label: '纸鹤', value: 25 }, { label: '纸船', value: 15 }, { label: '青蛙', value: 10 }, { label: '星星', value: 20 }],
    },
    iA: 2, iB: 3, mode: 'diff',
    prompt: '青蛙比星星少折了多少个？',
  },
  {
    spec: {
      kind: 'bar-chart', title: '月度借阅量', unit: '本', max: 35, step: 5,
      bars: [{ label: '三月', value: 20 }, { label: '四月', value: 30 }, { label: '五月', value: 15 }, { label: '六月', value: 25 }],
    },
    iA: 1, iB: 2, mode: 'diff',
    prompt: '四月和五月借阅量相差多少本？',
  },
  {
    spec: {
      kind: 'bar-chart', title: '跳绳一分钟成绩', unit: '下', max: 60, step: 10,
      bars: [{ label: '小晴', value: 50 }, { label: '小宇', value: 40 }, { label: '小乐', value: 60 }, { label: '小朵', value: 30 }],
    },
    iA: 2, iB: 3, mode: 'diff',
    prompt: '小乐比小朵多跳多少下？',
  },
  {
    spec: {
      kind: 'bar-chart', title: '公园赏花票数', unit: '票', max: 24, step: 4,
      bars: [{ label: '樱花', value: 20 }, { label: '郁金香', value: 12 }, { label: '牡丹', value: 16 }, { label: '海棠', value: 8 }],
    },
    iA: 0, iB: 3, mode: 'diff',
    prompt: '樱花比海棠多得多少票？',
  },
  {
    spec: {
      kind: 'bar-chart', title: '果园摘果重量', unit: '千克', max: 25, step: 5,
      bars: [{ label: '草莓', value: 15 }, { label: '樱桃', value: 10 }, { label: '桃子', value: 20 }, { label: '西瓜', value: 25 }],
    },
    iA: 0, iB: 2, mode: 'sum',
    prompt: '草莓和桃子一共有多少千克？',
  },
  {
    spec: {
      kind: 'bar-chart', title: '体育器材数量', unit: '个', max: 20, step: 2,
      bars: [{ label: '篮球', value: 12 }, { label: '排球', value: 8 }, { label: '足球', value: 14 }, { label: '羽毛球', value: 18 }],
    },
    iA: 0, iB: 2, mode: 'sum',
    prompt: '篮球和足球一共有多少个？',
  },
  {
    spec: {
      kind: 'bar-chart', title: '科学实验得分', unit: '分', max: 50, step: 10,
      bars: [{ label: '甲组', value: 40 }, { label: '乙组', value: 30 }, { label: '丙组', value: 50 }, { label: '丁组', value: 20 }],
    },
    iA: 0, iB: 1, mode: 'sum',
    prompt: '甲组和乙组一共得了多少分？',
  },
  {
    spec: {
      kind: 'bar-chart', title: '图书馆座位', unit: '个', max: 30, step: 5,
      bars: [{ label: '一楼', value: 25 }, { label: '二楼', value: 20 }, { label: '三楼', value: 15 }, { label: '四楼', value: 10 }],
    },
    iA: 1, iB: 2, mode: 'sum',
    prompt: '二楼和三楼一共有多少个座位？',
  },
];

// ---------- 挑战档（24 题）：综合购物找零 12 + 四项总计与极差 12 ----------
const CHAL_CHANGE: readonly { items: readonly MoneyItemSpec[]; paid: number }[] = [
  { items: [{ label: '尺子', jiao: 35 }], paid: 100 }, // 找 6元5角
  { items: [{ label: '冰淇淋', jiao: 45 }, { label: '矿泉水', jiao: 20 }], paid: 100 }, // 找 3元5角
  { items: [{ label: '钢笔', jiao: 85 }, { label: '墨水', jiao: 45 }], paid: 200 }, // 找 7元
  { items: [{ label: '彩泥', jiao: 68 }, { label: '画本', jiao: 52 }], paid: 200 }, // 找 8元
  { items: [{ label: '科学书', jiao: 125 }, { label: '书签', jiao: 25 }], paid: 200 }, // 找 5元
  { items: [{ label: '练习本', jiao: 35, count: 2 }], paid: 100 }, // 找 3元
  { items: [{ label: '面包', jiao: 45, count: 2 }, { label: '牛奶', jiao: 35 }], paid: 200 }, // 找 7元5角
  { items: [{ label: '笔袋', jiao: 115 }, { label: '铅笔', jiao: 25, count: 2 }], paid: 200 }, // 找 3元5角
  { items: [{ label: '地球仪', jiao: 245 }, { label: '直尺', jiao: 35 }], paid: 500 }, // 找 22元
  { items: [{ label: '积木', jiao: 285 }, { label: '贴纸', jiao: 65 }], paid: 500 }, // 找 15元
  { items: [{ label: '跳绳', jiao: 95, count: 2 }, { label: '沙包', jiao: 45 }], paid: 500 }, // 找 26元5角
  { items: [{ label: '绘本', jiao: 145 }, { label: '蜡笔', jiao: 85 }, { label: '橡皮', jiao: 20 }], paid: 500 }, // 找 25元
];

const CHAL_CHART_SUM: readonly { spec: BarChartVisualSpec; prompt: string }[] = [
  {
    spec: {
      kind: 'bar-chart', title: '四天卖出图书', unit: '本', max: 25, step: 5,
      bars: [{ label: '周一', value: 15 }, { label: '周二', value: 20 }, { label: '周三', value: 10 }, { label: '周四', value: 25 }],
    },
    prompt: '这四天一共卖出多少本？',
  },
  {
    spec: {
      kind: 'bar-chart', title: '班级回收空瓶', unit: '个', max: 30, step: 5,
      bars: [{ label: '一组', value: 20 }, { label: '二组', value: 15 }, { label: '三组', value: 25 }, { label: '四组', value: 10 }],
    },
    prompt: '四个小组一共回收了多少个？',
  },
  {
    spec: {
      kind: 'bar-chart', title: '社团报名统计', unit: '人', max: 40, step: 10,
      bars: [{ label: '编程', value: 30 }, { label: '书法', value: 20 }, { label: '足球', value: 40 }, { label: '舞蹈', value: 10 }],
    },
    prompt: '四个社团一共报名了多少人？',
  },
  {
    spec: {
      kind: 'bar-chart', title: '每周攒星数量', unit: '颗', max: 16, step: 2,
      bars: [{ label: '第一周', value: 10 }, { label: '第二周', value: 12 }, { label: '第三周', value: 8 }, { label: '第四周', value: 14 }],
    },
    prompt: '四周一共攒了多少颗星？',
  },
  {
    spec: {
      kind: 'bar-chart', title: '义卖募捐金额', unit: '元', max: 50, step: 10,
      bars: [{ label: '三班', value: 30 }, { label: '四班', value: 40 }, { label: '五班', value: 20 }, { label: '六班', value: 50 }],
    },
    prompt: '四个班合计募捐了多少元？',
  },
  {
    spec: {
      kind: 'bar-chart', title: '果盘水果个数', unit: '个', max: 12, step: 2,
      bars: [{ label: '橘子', value: 8 }, { label: '苹果', value: 6 }, { label: '梨子', value: 4 }, { label: '桃子', value: 10 }],
    },
    prompt: '这四种水果一共有多少个？',
  },
  {
    spec: {
      kind: 'bar-chart', title: '每日跑步里程', unit: '圈', max: 10, step: 2,
      bars: [{ label: '周五', value: 6 }, { label: '周六', value: 10 }, { label: '周日', value: 8 }, { label: '周一', value: 4 }],
    },
    prompt: '这四天一共跑了多少圈？',
  },
  {
    spec: {
      kind: 'bar-chart', title: '四季借书总量', unit: '本', max: 60, step: 10,
      bars: [{ label: '春季', value: 40 }, { label: '夏季', value: 30 }, { label: '秋季', value: 50 }, { label: '冬季', value: 20 }],
    },
    prompt: '全年四季一共借书多少本？',
  },
];

const CHAL_CHART_RANGE: readonly { spec: BarChartVisualSpec; prompt: string }[] = [
  {
    spec: {
      kind: 'bar-chart', title: '班级图书角', unit: '本', max: 40, step: 5,
      bars: [{ label: '历史', value: 15 }, { label: '科幻', value: 35 }, { label: '寓言', value: 20 }, { label: '诗歌', value: 10 }],
    },
    prompt: '数量最多的比最少的多多少本？',
  },
  {
    spec: {
      kind: 'bar-chart', title: '校园鸟类观察', unit: '只', max: 30, step: 5,
      bars: [{ label: '麻雀', value: 30 }, { label: '喜鹊', value: 15 }, { label: '燕子', value: 20 }, { label: '斑鸠', value: 5 }],
    },
    prompt: '最多的鸟类比最少的多多少只？',
  },
  {
    spec: {
      kind: 'bar-chart', title: '月考阅读积分', unit: '分', max: 60, step: 10,
      bars: [{ label: '一队', value: 50 }, { label: '二队', value: 20 }, { label: '三队', value: 60 }, { label: '四队', value: 30 }],
    },
    prompt: '最高分和最低分相差多少分？',
  },
  {
    spec: {
      kind: 'bar-chart', title: '公园游客统计', unit: '人', max: 50, step: 10,
      bars: [{ label: '东门', value: 40 }, { label: '南门', value: 50 }, { label: '西门', value: 20 }, { label: '北门', value: 10 }],
    },
    prompt: '人数最多和最少的门相差多少人？',
  },
];

function totalCostJiao(items: readonly MoneyItemSpec[]): number {
  let sum = 0;
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    sum += it.jiao * (it.count === undefined ? 1 : it.count);
  }
  return sum;
}

function buildQuestions(): ChoiceEntry[] {
  const out: ChoiceEntry[] = [];
  let seq = 1;
  const nextId = (): string => {
    const s = seq < 10 ? `0${seq}` : String(seq);
    seq += 1;
    return `vm-lc-${s}`;
  };

  // 基础 1-8：整元购物求总价
  for (let i = 0; i < BASIC_BUY_YUAN.length; i++) {
    const b = BASIC_BUY_YUAN[i];
    const total = totalCostJiao(b.items);
    const diff = Math.abs(b.items[0].jiao - b.items[1].jiao);
    out.push({
      id: nextId(),
      difficulty: 'basic',
      skillId: 'math.life-chart.money-total',
      prompt: b.prompt,
      answer: formatJiao(total),
      distractors: uniqueMoney(total, [total - 10, total + 10, diff > 0 ? diff : total + 20]),
      explanation: `${formatJiao(b.items[0].jiao)} + ${formatJiao(b.items[1].jiao)} = ${formatJiao(total)}。`,
      visual: { kind: 'money-price', items: b.items },
    });
  }

  // 基础 9-14：整元付款找零
  for (let i = 0; i < BASIC_CHANGE_YUAN.length; i++) {
    const c = BASIC_CHANGE_YUAN[i];
    const total = totalCostJiao(c.items);
    const change = c.paid - total;
    out.push({
      id: nextId(),
      difficulty: 'basic',
      skillId: 'math.life-chart.money-change',
      prompt: `付给收银员 ${formatJiao(c.paid)}，应找回多少钱？`,
      answer: formatJiao(change),
      distractors: uniqueMoney(change, [change - 10, change + 10, total]),
      explanation: `总价 ${formatJiao(total)}，用 ${formatJiao(c.paid)} 减去 ${formatJiao(total)}，找回 ${formatJiao(change)}。`,
      visual: { kind: 'money-price', items: c.items, paidJiao: c.paid },
    });
  }

  // 基础 15-18：条形图单柱读数
  for (let i = 0; i < BASIC_CHART_READ.length; i++) {
    const r = BASIC_CHART_READ[i];
    const target = r.spec.bars[r.targetIdx];
    const unit = r.spec.unit || '';
    const step = r.spec.step || 1;
    const otherVals = r.spec.bars.filter((_, idx) => idx !== r.targetIdx).map((b) => b.value);
    out.push({
      id: nextId(),
      difficulty: 'basic',
      skillId: 'math.life-chart.bar-read',
      prompt: r.prompt,
      answer: `${target.value}${unit}`,
      distractors: uniqueUnitVals(target.value, unit, [target.value - step, target.value + step, ...otherVals], step),
      explanation: `沿着「${target.label}」柱顶向左对齐纵轴刻度，对应 ${target.value}${unit}。`,
      visual: r.spec,
    });
  }

  // 基础 19-24：条形图找最高/最低
  for (let i = 0; i < BASIC_CHART_EXTREME.length; i++) {
    const e = BASIC_CHART_EXTREME[i];
    const sorted = e.spec.bars.slice().sort((a, b) => (e.mode === 'max' ? b.value - a.value : a.value - b.value));
    const best = sorted[0];
    const wrongs: [string, string, string] = [sorted[1].label, sorted[2].label, sorted[3].label];
    out.push({
      id: nextId(),
      difficulty: 'basic',
      skillId: 'math.life-chart.bar-extremum',
      prompt: e.prompt,
      answer: best.label,
      distractors: wrongs,
      explanation: e.mode === 'max'
        ? `「${best.label}」的柱子最高，达到 ${best.value}${e.spec.unit || ''}，所以最多。`
        : `「${best.label}」的柱子最矮，只有 ${best.value}${e.spec.unit || ''}，所以最少。`,
      visual: e.spec,
    });
  }

  // 进阶 25-32：几元几角购物总价
  for (let i = 0; i < INTER_JIAO_BUY.length; i++) {
    const b = INTER_JIAO_BUY[i];
    const total = totalCostJiao(b.items);
    const hasJiao = total % 10 !== 0;
    const candidates = hasJiao
      ? [total - 10, total + 10, total + 2] // 忘进位少 1 元、多进位 1 元、角算错
      : [total - 5, total + 5, total - 10];
    out.push({
      id: nextId(),
      difficulty: 'intermediate',
      skillId: 'math.life-chart.money-jiao',
      prompt: '买图中的两样物品一共要多少钱？',
      answer: formatJiao(total),
      distractors: uniqueMoney(total, candidates),
      explanation: `元和元相加、角和角相加，满 10 角进 1 元：${formatJiao(b.items[0].jiao)} + ${formatJiao(b.items[1].jiao)} = ${formatJiao(total)}。`,
      visual: { kind: 'money-price', items: b.items },
    });
  }

  // 进阶 33-38：多件同物与比价差
  for (let i = 0; i < INTER_MULTI_AND_DIFF.length; i++) {
    const m = INTER_MULTI_AND_DIFF[i];
    if (m.mode === 'total') {
      const total = totalCostJiao(m.items);
      const forgotCount = m.items[0].jiao + m.items[1].jiao;
      out.push({
        id: nextId(),
        difficulty: 'intermediate',
        skillId: 'math.life-chart.money-multi',
        prompt: m.prompt,
        answer: formatJiao(total),
        distractors: uniqueMoney(total, [forgotCount, total - 10, total + 10]),
        explanation: `先算多件物品 ${formatJiao(m.items[0].jiao)} × ${m.items[0].count} = ${formatJiao(m.items[0].jiao * (m.items[0].count || 1))}，再加上 ${formatJiao(m.items[1].jiao)}，共 ${formatJiao(total)}。`,
        visual: { kind: 'money-price', items: m.items },
      });
    } else {
      const diff = Math.abs(m.items[0].jiao - m.items[1].jiao);
      const sum = m.items[0].jiao + m.items[1].jiao;
      out.push({
        id: nextId(),
        difficulty: 'intermediate',
        skillId: 'math.life-chart.money-diff',
        prompt: m.prompt,
        answer: formatJiao(diff),
        distractors: uniqueMoney(diff, [diff - 10, diff + 10, sum]),
        explanation: `${formatJiao(m.items[0].jiao)} − ${formatJiao(m.items[1].jiao)} = ${formatJiao(diff)}。`,
        visual: { kind: 'money-price', items: m.items },
      });
    }
  }

  // 进阶 39-48：条形图两柱比多少与两柱合计
  for (let i = 0; i < INTER_CHART_COMPARE.length; i++) {
    const c = INTER_CHART_COMPARE[i];
    const barA: BarChartItemSpec = c.spec.bars[c.iA];
    const barB: BarChartItemSpec = c.spec.bars[c.iB];
    const unit = c.spec.unit || '';
    const step = c.spec.step || 1;
    if (c.mode === 'diff') {
      const ans = Math.abs(barA.value - barB.value);
      const sum = barA.value + barB.value;
      out.push({
        id: nextId(),
        difficulty: 'intermediate',
        skillId: 'math.life-chart.bar-compare',
        prompt: c.prompt,
        answer: `${ans}${unit}`,
        distractors: uniqueUnitVals(ans, unit, [ans + step, ans - step, sum, Math.max(barA.value, barB.value)], step),
        explanation: `${barA.label}是 ${barA.value}${unit}，${barB.label}是 ${barB.value}${unit}，相差 ${Math.max(barA.value, barB.value)} − ${Math.min(barA.value, barB.value)} = ${ans}${unit}。`,
        visual: c.spec,
      });
    } else {
      const ans = barA.value + barB.value;
      const diff = Math.abs(barA.value - barB.value);
      out.push({
        id: nextId(),
        difficulty: 'intermediate',
        skillId: 'math.life-chart.bar-sum-two',
        prompt: c.prompt,
        answer: `${ans}${unit}`,
        distractors: uniqueUnitVals(ans, unit, [ans - step, ans + step, diff > 0 ? diff : ans + step * 2], step),
        explanation: `${barA.label}是 ${barA.value}${unit}，${barB.label}是 ${barB.value}${unit}，合计 ${barA.value} + ${barB.value} = ${ans}${unit}。`,
        visual: c.spec,
      });
    }
  }

  // 挑战 49-60：综合购物找零
  for (let i = 0; i < CHAL_CHANGE.length; i++) {
    const c = CHAL_CHANGE[i];
    const total = totalCostJiao(c.items);
    const change = c.paid - total;
    const forgotBorrow = change + 10; // 退位减角忘减 1 元
    const wrongSignOrCost = total !== change ? total : change + 20;
    const candidates = change % 10 !== 0
      ? [forgotBorrow, change - 10, change + 5, wrongSignOrCost]
      : [change + 10, change - 10, wrongSignOrCost];
    out.push({
      id: nextId(),
      difficulty: 'challenge',
      skillId: 'math.life-chart.money-change-adv',
      prompt: `买齐图中物品，付 ${formatJiao(c.paid)} 应找回多少？`,
      answer: formatJiao(change),
      distractors: uniqueMoney(change, candidates),
      explanation: `先算总价共 ${formatJiao(total)}，再用 ${formatJiao(c.paid)} − ${formatJiao(total)} = ${formatJiao(change)}。`,
      visual: { kind: 'money-price', items: c.items, paidJiao: c.paid },
    });
  }

  // 挑战 61-68：条形图四项总计
  for (let i = 0; i < CHAL_CHART_SUM.length; i++) {
    const s = CHAL_CHART_SUM[i];
    const vals = s.spec.bars.map((b) => b.value);
    const total = vals.reduce((a, b) => a + b, 0);
    const unit = s.spec.unit || '';
    const step = s.spec.step || 1;
    const missSmallest = total - Math.min(...vals);
    out.push({
      id: nextId(),
      difficulty: 'challenge',
      skillId: 'math.life-chart.bar-sum-all',
      prompt: s.prompt,
      answer: `${total}${unit}`,
      distractors: uniqueUnitVals(total, unit, [total - step, total + step, missSmallest], step),
      explanation: `把四根柱子数值相加：${vals.join(' + ')} = ${total}${unit}。`,
      visual: s.spec,
    });
  }

  // 挑战 69-72：条形图最多比最少多多少
  for (let i = 0; i < CHAL_CHART_RANGE.length; i++) {
    const r = CHAL_CHART_RANGE[i];
    const vals = r.spec.bars.map((b) => b.value);
    const maxV = Math.max(...vals);
    const minV = Math.min(...vals);
    const diff = maxV - minV;
    const unit = r.spec.unit || '';
    const step = r.spec.step || 1;
    out.push({
      id: nextId(),
      difficulty: 'challenge',
      skillId: 'math.life-chart.bar-range',
      prompt: r.prompt,
      answer: `${diff}${unit}`,
      distractors: uniqueUnitVals(diff, unit, [maxV, diff - step, diff + step, maxV + minV], step),
      explanation: `最高柱是 ${maxV}${unit}，最矮柱是 ${minV}${unit}，相差 ${maxV} − ${minV} = ${diff}${unit}。`,
      visual: r.spec,
    });
  }

  return out;
}

export const MATH_LIFE_PACK: ChoicePack = {
  id: MATH_LIFE_PACK_ID,
  subject: 'math',
  name: '购物与统计图',
  grade: '小学',
  gradeRange: '二～四年级',
  skillId: 'math.life-chart',
  unit: '人民币与条形统计图',
  packGroup: 'special',
  builtin: true,
  questions: buildQuestions(),
};
