import type { WordEntry } from '../core/types';
import { CAMBRIDGE_LEVELS } from './cambridge';
import {
  createWordCatalog,
  type WordGradeDefinition,
  type WordTopicDefinition,
} from './study-catalog';

/** 行格式：英文|中文，便于逐册核对词目。 */
function parse(raw: string): WordEntry[] {
  return raw
    .trim()
    .split('\n')
    .map((line) => {
      const parts = line.trim().split('|');
      return { en: parts[0], zh: parts[1] };
    });
}

/** 全库统一的儿童友好标准释义（清除括号注释后用于一二年级剑桥词目归一，保证跨表 0 冲突）。 */
const CANONICAL_ZH: Readonly<Record<string, string>> = {
  arm: '手臂',
  bag: '书包',
  bathroom: '卫生间',
  brother: '兄弟',
  chicken: '鸡肉；鸡',
  clock: '时钟',
  cook: '烹饪；厨师',
  cow: '奶牛',
  desk: '课桌',
  draw: '画画',
  duck: '鸭子',
  eraser: '橡皮',
  father: '爸爸；父亲',
  fly: '飞；苍蝇',
  foot: '脚',
  grandfather: '爷爷',
  grandmother: '奶奶',
  hungry: '饥饿的',
  lamp: '台灯',
  man: '男人',
  mother: '妈妈；母亲',
  orange: '橙子；橙色',
  picture: '图画',
  play: '玩耍',
  sheep: '绵羊',
  sing: '唱歌',
  sister: '姐妹',
  table: '桌子',
  walk: '走；散步',
  windy: '有风的',
  woman: '女人',
};

function normalizeZh(en: string, zh: string): string {
  const key = en.trim().toLowerCase();
  if (Object.prototype.hasOwnProperty.call(CANONICAL_ZH, key)) {
    return CANONICAL_ZH[key];
  }
  return zh.replace(/（[^）]*）|\([^)]*\)/g, '').trim();
}

/** 一、二年级从已校验的剑桥词库按主题重组。发音和词图按英文词键复用。 */
function cambridgeWords(levelIndex: number, topicIndex: number): WordEntry[] {
  return CAMBRIDGE_LEVELS[levelIndex].topics[topicIndex].words.map((word) => ({
    en: word.en,
    zh: normalizeZh(word.en, word.zh),
  }));
}

const topic = (id: string, name: string, words: WordEntry[]): WordTopicDefinition => ({ id, name, words });

export const ENGLISH_GRADE_DEFINITIONS: readonly WordGradeDefinition[] = [
  {
    id: 'builtin-english-grade-1',
    name: '一年级',
    unit: '启蒙词 · 动物、食物、学校、身体、家居、颜色',
    upper: [
      topic('animals', '动物', cambridgeWords(0, 2)),
      topic('food', '食物', cambridgeWords(0, 3)),
      topic('school', '学校与玩具', cambridgeWords(0, 5)),
    ],
    lower: [
      topic('body', '身体与人物', cambridgeWords(0, 0)),
      topic('home', '家居', cambridgeWords(0, 4)),
      topic('colours', '衣物与颜色', cambridgeWords(0, 6)),
    ],
  },
  {
    id: 'builtin-english-grade-2',
    name: '二年级',
    unit: '启蒙进阶 · 动作、家人、数字、自然、食物、时间',
    upper: [
      topic('actions', '动作', cambridgeWords(0, 7)),
      topic('family', '家人与朋友', cambridgeWords(0, 1)),
      topic('numbers', '数字', cambridgeWords(0, 11)),
    ],
    lower: [
      topic('nature', '自然与动物', cambridgeWords(1, 2)),
      topic('items', '食物与物品', cambridgeWords(1, 4)),
      topic('weather', '时间与天气', cambridgeWords(1, 8)),
    ],
  },
  {
    id: 'builtin-english-grade-3',
    name: '三年级',
    unit: 'PEP 三起 · 三年级词汇',
    upper: [
      topic('stationery', '学习用品', parse(`
pen|钢笔
pencil|铅笔
ruler|尺子
eraser|橡皮
crayon|蜡笔
bag|书包
book|书
pencil box|铅笔盒
school|学校`)),
      topic('colours', '颜色', parse(`
red|红色
green|绿色
yellow|黄色
blue|蓝色
black|黑色
brown|棕色
white|白色
orange|橙子；橙色`)),
      topic('body', '身体部位', parse(`
face|脸
ear|耳朵
eye|眼睛
nose|鼻子
mouth|嘴
arm|手臂
hand|手
head|头
body|身体
leg|腿
foot|脚`)),
      topic('animals', '动物', parse(`
duck|鸭子
pig|猪
cat|猫
bear|熊
dog|狗
elephant|大象
monkey|猴子
bird|鸟
tiger|老虎
panda|熊猫`)),
    ],
    lower: [
      topic('family', '家人', parse(`
father|爸爸；父亲
mother|妈妈；母亲
brother|兄弟
sister|姐妹
grandmother|奶奶
grandfather|爷爷
family|家庭
man|男人
woman|女人
dad|爸爸
mom|妈妈`)),
      topic('size', '外形', parse(`
fat|胖的
thin|瘦的
tall|高的
short|矮的
long|长的
small|小的
big|大的
giraffe|长颈鹿
tail|尾巴
children|孩子们`)),
      topic('toys', '方位与玩具', parse(`
on|在……上面
in|在……里面
under|在……下面
chair|椅子
desk|课桌
cap|帽子
ball|球
boat|小船
map|地图
box|盒子
bed|床`)),
      topic('fruit', '水果与数字', parse(`
pear|梨
apple|苹果
banana|香蕉
watermelon|西瓜
strawberry|草莓
grape|葡萄
fruit|水果
eleven|十一
twelve|十二
twenty|二十`)),
    ],
  },
  {
    id: 'builtin-english-grade-4',
    name: '四年级',
    unit: 'PEP 三起 · 四年级词汇',
    upper: [
      topic('classroom', '教室', parse(`
classroom|教室
window|窗户
blackboard|黑板
light|灯
picture|图画
door|门
computer|电脑
fan|风扇
wall|墙
floor|地板`)),
      topic('schoolbag', '书包', parse(`
schoolbag|书包
maths book|数学书
English book|英语书
Chinese book|语文书
storybook|故事书
candy|糖果
notebook|笔记本
toy|玩具
key|钥匙
lost|丢失的`)),
      topic('friends', '朋友', parse(`
strong|强壮的
friendly|友好的
quiet|安静的
hair|头发
shoe|鞋
glasses|眼镜
hat|帽子
long hair|长发
short hair|短发
his|他的
her|她的`)),
      topic('home', '家', parse(`
bedroom|卧室
living room|客厅
study|书房
kitchen|厨房
bathroom|卫生间
bed|床
phone|电话
table|桌子
sofa|沙发
fridge|冰箱`)),
    ],
    lower: [
      topic('school', '学校场所', parse(`
library|图书馆
playground|操场
garden|花园
art room|美术教室
computer room|计算机房
music room|音乐教室
teachers' office|教师办公室
first floor|一楼
second floor|二楼
next to|紧挨着`)),
      topic('time', '时间与作息', parse(`
breakfast|早餐
lunch|午餐
dinner|晚餐
get up|起床
go to school|去上学
go home|回家
go to bed|上床睡觉
o'clock|……点钟
hurry|赶快
now|现在`)),
      topic('weather', '天气', parse(`
cold|寒冷的
cool|凉爽的
warm|温暖的
hot|炎热的
sunny|晴朗的
windy|有风的
cloudy|多云的
snowy|下雪的
rainy|下雨的
outside|在外面`)),
      topic('farm', '农场', parse(`
tomato|西红柿
potato|土豆
carrot|胡萝卜
horse|马
cow|奶牛
sheep|绵羊
hen|母鸡
farm|农场
these|这些
those|那些`)),
    ],
  },
  {
    id: 'builtin-english-grade-5',
    name: '五年级',
    unit: 'PEP 三起 · 五年级词汇',
    upper: [
      topic('character', '性格', parse(`
old|年老的
young|年轻的
funny|滑稽的
kind|和善的
strict|严格的
polite|客气的
hard-working|勤奋的
helpful|有帮助的
clever|聪明的
shy|害羞的`)),
      topic('week', '一周安排', parse(`
Monday|星期一
Tuesday|星期二
Wednesday|星期三
Thursday|星期四
Friday|星期五
Saturday|星期六
Sunday|星期日
weekend|周末
often|经常
sometimes|有时`)),
      topic('food', '食物', parse(`
sandwich|三明治
salad|沙拉
hamburger|汉堡
ice cream|冰激凌
tea|茶
fresh|新鲜的
healthy|健康的
delicious|美味的
sweet|甜的
thirsty|口渴的`)),
      topic('ability', '能力', parse(`
sing|唱歌
dance|跳舞
cook|烹饪；厨师
swim|游泳
draw|画画
speak|说
party|聚会
wonderful|精彩的
learn|学习
next|下一个`)),
    ],
    lower: [
      topic('routine', '日常作息', parse(`
morning|早晨
exercises|体操
walk|走；散步
shopping|购物
dancing|跳舞
usually|通常
always|总是
late|晚的
after|在……之后
when|什么时候`)),
      topic('seasons', '季节', parse(`
spring|春天
summer|夏天
autumn|秋天
winter|冬天
season|季节
picnic|野餐
snowman|雪人
swimming|游泳
vacation|假期
because|因为`)),
      topic('months', '月份', parse(`
January|一月
February|二月
March|三月
April|四月
May|五月
June|六月
July|七月
August|八月
September|九月
October|十月
November|十一月
December|十二月`)),
      topic('festivals', '节日与日期', parse(`
holiday|假日
Christmas|圣诞节
Easter|复活节
birthday|生日
date|日期
calendar|日历
first|第一
second|第二
third|第三
twentieth|第二十`)),
    ],
  },
  {
    id: 'builtin-english-grade-6',
    name: '六年级',
    unit: 'PEP 三起 · 六年级词汇',
    upper: [
      topic('transport', '交通出行', parse(`
bike|自行车
bus|公共汽车
train|火车
plane|飞机
taxi|出租车
underground|地铁
traffic|交通
crossing|路口
helmet|头盔
hospital|医院
post office|邮局`)),
      topic('hobbies', '兴趣爱好', parse(`
hobby|爱好
chess|国际象棋
cartoon|动画片
puzzle|谜题
comic|漫画
club|俱乐部
join|加入
share|分享
collect|收集
violin|小提琴
skate|滑冰`)),
      topic('jobs', '职业梦想', parse(`
doctor|医生
nurse|护士
worker|工人
singer|歌手
actor|演员
artist|艺术家
engineer|工程师
astronaut|宇航员
fire fighter|消防员
factory|工厂
dream|梦；做梦`)),
      topic('feelings', '情绪表达', parse(`
happy|开心的
sad|难过的
afraid|害怕的
worried|担心的
excited|兴奋的
surprised|惊讶的
bored|无聊的
proud|自豪的
tired|疲倦的
ill|生病的
relax|放松`)),
    ],
    lower: [
      topic('changes', '比较与变化', parse(`
than|比
more|更多
most|最多
better|更好
best|最好
different|不同的
same|相同的
compare|比较
change|改变
before|在……之前
grow up|长大`)),
      topic('weekend', '周末活动', parse(`
cinema|电影院
film|电影
concert|音乐会
magazine|杂志
go shopping|去购物
visit|拜访
climb|攀爬
wash|洗
rest|休息
exercise|锻炼
park|公园`)),
      topic('travel', '旅行经历', parse(`
travel|旅行
trip|短途旅行
airport|机场
ticket|票
suitcase|行李箱
hotel|酒店
museum|博物馆
beach|海滩
photograph|照片
present|礼物
arrive|到达`)),
      topic('graduation', '毕业与中学', parse(`
graduate|毕业；毕业生
classmate|同班同学
friendship|友谊
remember|记得
goodbye|再见
subject|学科
science|科学
history|历史
geography|地理
exam|考试
hope|希望`)),
    ],
  },
];

const englishCatalog = createWordCatalog(ENGLISH_GRADE_DEFINITIONS);
for (let i = 0; i < englishCatalog.grades.length; i++) {
  const grade = englishCatalog.grades[i];
  grade.list.listGroup = 'grade';
  for (let j = 0; j < grade.terms.length; j++) {
    const term = grade.terms[j];
    term.list.listGroup = 'grade';
    for (let k = 0; k < term.topics.length; k++) {
      term.topics[k].list.listGroup = 'grade';
    }
  }
}

export const ENGLISH_STUDY_GRADES = englishCatalog.grades;
export const ENGLISH_GRADE_LISTS = ENGLISH_STUDY_GRADES.map(grade => grade.list);
export const englishStudyForList = englishCatalog.find;
