import { CHARACTERS } from '../../characters';
import { colorArt } from '../../data/color-art';
import { COLOR_LEVELS } from './collection';
import { loadCharacterPreset } from './custom-character';
import type { BuiltinCharacterId, CharacterId } from '../types';
import type { CharacterPresetId } from '../../data/character-presets';

export { COLOR_LEVELS };

export interface ColoringCard {
  id: string;
  level: number;
  title: string;
  heroName: string;
  words: readonly string[];
  art: string;
}

// 首张为问候，第三张取英雄大招名。新增英雄必须提供其余三张的主题和两个标志词。
type Series = [play: string, adventure: string, crown: string, noun: string, motif: string];
const themes: Record<BuiltinCharacterId | CharacterPresetId, Series> = {
  menghaoran: ['春日初醒','背包踏青','百鸟花冠','bird 鸟','hat 帽子'],
  wangwei: ['画笔与山水','背画远行','青山入画','brush 毛笔','mountain 山'],
  dufu: ['草堂读书','雨后新苗','草堂之盾','book 书','rain 雨'],
  libai: ['提笔望月','小舟远行','星河长卷','moon 月亮','star 星星'],
  yangwanli: ['荷塘观察','追蜻蜓','荷花盛开','leaf 叶子','dragonfly 蜻蜓'],
  liqingzhao: ['花间读书','追白鹭','荷叶小舟','basket 篮子','boat 小船'],
  xinqiji: ['灯下读书','提灯登山','天灯飞舞','lantern 灯笼','hill 山丘'],
  sushi: ['尝点心','泛舟江上','赤壁明月','wave 海浪','cake 糕点'],
  blaze: ['火花派对','火山探险','烈焰拳王','fire 火','fist 拳头'],
  frost: ['雪花飞舞','冰原之旅','冰雪之冠','ice 冰','snow 雪'],
  volt: ['闪电赛跑','雷云探险','雷霆冠军','lightning 闪电','thunder 雷声'],
  titan: ['钢铁训练','机械城之行','钢铁之王','steel 钢','power 力量'],
  sprout: ['春风游戏','花园探险','春日花冠','leaf 叶子','spring 春天'],
  nova: ['星星接力','星空旅行','星河使者','star 星星','sky 天空'],
  tide: ['水花游戏','海岛之旅','乘浪冠军','water 水','wave 海浪'],
  breeze: ['风中起舞','云上旅行','天空舞王','wind 风','dance 跳舞'],
  dune: ['沙地打滚','沙丘寻宝','流沙勇士','sand 沙子','roll 滚动'],
  ink: ['涂鸦时光','水墨山河','妙笔大师','ink 墨水','paint 画画'],
  chime: ['叮当乐队','森林音乐会','金铃乐手','bell 铃铛','music 音乐'],
  luna: ['追萤火虫','月夜漫游','月光守护者','moon 月亮','light 光'],
  wukong: ['云上翻跟头','重回花果山','齐天大圣','monkey 猴子','stick 棍子'],
  bajie: ['快乐耕田','云中农场','天蓬元帅','pig 猪','rake 耙子'],
  wujing: ['河边练武','流沙河之行','护法勇士','river 河流','bead 珠子'],
  bailong: ['踏浪玩水','飞越云海','云端龙王','dragon 龙','cloud 云'],
  tieshan: ['扇来凉风','穿越火焰山','铁扇公主','fan 扇子','wind 风'],
  bullking: ['大力挑战','山间历险','平天大圣','bull 公牛','axe 斧头'],
  erlang: ['天眼寻踪','云端巡游','天庭神将','eye 眼睛','spear 长枪'],
  nezha: ['风火追逐','东海奇遇','莲花小将','wheel 轮子','lotus 莲花'],
  jingwei: ['衔石练习','飞越大海','填海英雄','bird 鸟','stone 石头'],
  kui: ['单脚跳跳','流波山之旅','雷鸣鼓王','drum 鼓','jump 跳跃'],
  luwu: ['九尾摇摇','昆仑巡山','昆仑之主','tail 尾巴','mountain 山'],
  bifang: ['火羽起舞','穿越火云','神火之翼','feather 羽毛','fire 火'],
  dijiang: ['拍手游戏','天山舞会','天山舞王','wing 翅膀','dance 跳舞'],
  bo: ['草地奔跑','山谷冲刺','独角勇士','horn 角','run 跑'],
  huan: ['学唱百声','回音山谷','百声歌王','cat 猫','voice 声音'],
  luoyu: ['跃出水面','江海飞行','飞鱼之王','fish 鱼','wing 翅膀'],
  tuantuan: ['巨大的瓜子','森林拳击赛','星耀拳王','hamster 仓鼠','glove 手套'],
  paopao: ['吹泡泡','雨林探险','彩虹法师','frog 青蛙','bubble 泡泡'],
  tangtang: ['糖果派对','甜蜜王国','糖果之冠','fox 狐狸','candy 糖果'],
  dou: ['功夫练习','竹林挑战','功夫大师','panda 熊猫','bamboo 竹子'],
  bao: ['恐龙踏步','远古探险','机甲龙王','dinosaur 恐龙','roar 吼叫'],
  shark: ['冲浪比赛','深海寻宝','巨浪冠军','shark 鲨鱼','wave 海浪'],
  falcon: ['喷气竞速','高空探险','天空之王','falcon 猎鹰','fly 飞翔'],
  zero: ['变形时间','未来之城','机甲之王','robot 机器人','change 变化'],
  dream: ['彩虹跳跃','星河漫游','幻梦骑士','unicorn 独角兽','rainbow 彩虹'],
  fang: ['月下练习','月夜巡林','银甲狼王','wolf 狼','moon 月亮'],
  stripe: ['小虎快跑','丛林探险','烈焰虎王','tiger 老虎','stripe 条纹'],
  jade: ['开屏舞会','翡翠花园','百鸟之冠','peacock 孔雀','feather 羽毛'],
  azure: ['云间嬉戏','海上寻珠','东方龙王','dragon 龙','sea 大海'],
  vermilion: ['展翅起舞','火焰山谷','浴火神鸟','fire 火','wing 翅膀'],
  basalt: ['岩石训练','雪山探险','山岳守护者','shell 壳','rock 岩石'],
  emperor: ['星光游戏','银河远征','星辰帝王','dragon 龙','star 星星'],
  pixiu: ['发现宝藏','云上寻宝','金瑞神兽','gold 黄金','coin 硬币'],
  qilin: ['莲花跳跳','祥云仙境','金莲瑞兽','lotus 莲花','cloud 云'],
  baize: ['读书时光','天书奇遇','万灵智者','book 书','read 阅读'],
  jiuwei: ['尾巴游戏','月下寻梦','幻月之冠','fox 狐狸','tail 尾巴'],
  suanni: ['小狮练声','烈焰山谷','神火狮王','lion 狮子','fire 火'],
  xiezhi: ['神角练习','山间巡查','正义之冠','horn 角','judge 裁判'],
  diting: ['听听铃声','回声探险','神听守卫','ear 耳朵','bell 铃铛'],
  yinglong: ['展翼练习','雷云穿梭','天翼龙王','dragon 龙','wing 翅膀'],
  otter: ['拾贝时光','海岛寻宝','金贝船长','otter 水獭','shell 贝壳'],
  pearl: ['泡泡舞会','海底宫殿','珍珠公主','octopus 章鱼','pearl 珍珠'],
  penguin: ['快乐滑冰','冰川探险','冰羽骑士','penguin 企鹅','ice 冰'],
  crab: ['双钳拍拍','海上航行','破浪船长','crab 螃蟹','claw 钳子'],
  'tang-cat': ['飞行探险家','晶翼骑士','十二星盘','cat 猫','star 星星'],
};

const hamsterWords = [
  ['hamster 仓鼠', 'glove 手套'],
  ['seed 种子', 'nut 坚果'],
  ['roll 滚动', 'fast 快的'],
  ['rabbit 兔子', 'squirrel 松鼠'],
  ['crown 王冠', 'cup 奖杯'],
];

export function coloringCards(hero: CharacterId): ColoringCard[] {
  // 自定义槽位可能换成上传照片，不能根据基础英雄推断当前图案。
  const key = hero === 'pet-p1' || hero === 'pet-p2' ? loadCharacterPreset(hero)?.id : hero;
  if (!key || !themes[key]) return [];
  const [play, adventure, crown, noun, motif] = themes[key];
  const heroName = key === 'tang-cat' ? '小猫糖糖' : CHARACTERS[key].nameZh;
  const titles = [
    key === 'tang-cat' ? '飞鱼好朋友' : '你好，' + heroName,
    play,
    key === 'tang-cat' ? '月牙守护者' : CHARACTERS[key].superZh,
    adventure,
    crown,
  ];
  const vocabulary = key === 'tuantuan' ? hamsterWords : [
    [noun, 'hello 你好'], [motif, 'play 玩耍'], [noun, motif],
    [noun, 'adventure 冒险'], [motif, 'champion 冠军'],
  ];
  return COLOR_LEVELS.map((level, index) => ({
    id: key + '-' + level, level, title: titles[index], heroName,
    words: vocabulary[index], art: colorArt(key, index),
  }));
}
