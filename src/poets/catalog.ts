// 名册编号固定。积分采用首版提案值。
export const POETS = [
  {number:101,id:'menghaoran',name:'孟浩然',pinyin:'mèng hào rán',score:260,series:'唐诗四友',move:'春晓啼鸟',element:'wind',color:'#ffb760',talent:'volt',line:'唐代山水田园诗人',voice:'小鸟叫醒春天！',work:'春晓',quote:'处处闻啼鸟',reading:'chù chù wén tí niǎo',stickers:['st-p2']},
  {number:102,id:'wangwei',name:'王维',pinyin:'wáng wéi',score:680,series:'唐诗四友',move:'诗中有画',element:'ink',color:'#63dbb4',talent:'breeze',line:'唐代诗人，也擅长绘画',voice:'青山入画！',work:'山居秋暝',quote:'明月松间照',reading:'míng yuè sōng jiān zhào',stickers:[]},
  {number:103,id:'dufu',name:'杜甫',pinyin:'dù fǔ',score:1500,series:'唐诗四友',move:'春夜喜雨',element:'leaf',color:'#9ade77',talent:'titan',line:'唐代诗人，被称为诗圣',voice:'春雨，护住新芽！',work:'春夜喜雨',quote:'好雨知时节',reading:'hǎo yǔ zhī shí jié',stickers:[]},
  {number:104,id:'libai',name:'李白',pinyin:'lǐ bái',score:3600,series:'唐诗四友',move:'银河落九天',element:'star',color:'#82dbff',talent:'blaze',line:'唐代诗人，被称为诗仙',voice:'提笔，写星河！',work:'行路难·其一',quote:'长风破浪会有时',reading:'cháng fēng pò làng huì yǒu shí',stickers:['st-p3','st-p4']},
  {number:105,id:'yangwanli',name:'杨万里',pinyin:'yáng wàn lǐ',score:450,series:'宋词四友',move:'小荷尖尖',element:'lotus',color:'#7fe486',talent:'volt',line:'南宋诗人，号诚斋',voice:'蜻蜓，来点水！',work:'小池',quote:'早有蜻蜓立上头',reading:'zǎo yǒu qīng tíng lì shàng tóu',stickers:['st-p5']},
  {number:106,id:'liqingzhao',name:'李清照',pinyin:'lǐ qīng zhào',score:1900,series:'宋词四友',move:'藕花惊鹭',element:'water',color:'#ffa0ba',talent:'breeze',line:'宋代词人，号易安居士',voice:'船桨一划，白鹭飞！',work:'如梦令·常记溪亭日暮',quote:'惊起一滩鸥鹭',reading:'jīng qǐ yī tān ōu lù',stickers:[]},
  {number:107,id:'xinqiji',name:'辛弃疾',pinyin:'xīn qì jí',score:2800,series:'宋词四友',move:'挑灯看剑',element:'fire',color:'#ffb047',talent:'blaze',line:'南宋词人，号稼轩',voice:'点亮万家灯火！',work:'西江月·夜行黄沙道中',quote:'稻花香里说丰年',reading:'dào huā xiāng lǐ shuō fēng nián',stickers:[]},
  {number:108,id:'sushi',name:'苏轼',pinyin:'sū shì',score:5200,series:'宋词四友',move:'大江东去',element:'surge',color:'#72acff',talent:'frost',line:'北宋文学家，号东坡居士',voice:'大江翻起千堆雪！',work:'水调歌头·明月几时有',quote:'千里共婵娟',reading:'qiān lǐ gòng chán juān',stickers:[]},
] as const;
export type Poet=typeof POETS[number];
export const poetFor=(id:string)=>POETS.find(p=>p.id===id);
export const speechText=(p:Poet,kind:'name'|'end')=>(kind==='name'?'我是'+p.name:p.quote)+'！';
