import { INPUT_BOX } from '../battle/active-answer';
import { guardian } from '../progression/guardians';
import { POINTS } from '../progression/glory';
import { COMFORT_ZONE_MIN_ACC, COMFORT_ZONE_MIN_ANSWERED, TIER_BASE_POINTS } from '../learning/tier';
import { PARTY_EVERY, COSTUME_STEP, type World } from '../progression/festival';
import { FUSION_COST, FUSION_HITS } from '../battle/coop';
import { AWAKEN, GROWTH } from '../battle/awakening';
import { DAILY_GOAL, MASTERED_BOX } from '../learning/mastery';
import { TANG_REWARDS } from '../progression/tang-growth';
import { COLOR_LEVELS, MAX_LEVEL, REWARDS, TROPHIES, XP_PER_LEVEL } from '../progression/collection';
import { SHARDS_PER_SYNTH } from '../progression/unlocks';
import { STICKERS } from '../../data/unlock-catalog';
import type { ScreenName } from '../../app';
import { DEFAULT_CONFIG, HP_PRESETS, SUBJECT_LABELS, type CharacterId, type PlayMode } from '../types';
import { PLAY_LABELS, QUESTION_LABELS, REVIEW_MIN } from '../battle/modes';
import { SKIP_COST } from '../battle/engine';
import { ACTION_KEYS, ANSWER_KEYS } from '../platform/shortcuts';
import { GUARD_HP, GUARD_MS, HERO_TRAITS, trait } from '../battle/heroes';
import { COOP_AMBUSH_INTERVAL_MS, COOP_ENRAGED_INTERVAL_MS, COOP_RAGE_MAX, COOP_SMASH_HITS } from '../battle/coop';
import { createDragon, DRAGON_STAGES } from '../battle/dragon';
import { FOREST, FOREST_ACCURACY } from '../modes/forest';
import { CAMP_LIMITS, CAMP_GAME } from '../modes/forest-camp';
import { BLESSINGS, BOSS_TRAITS, DAILY_CLIMATES, WEEKLY_STAMP_GOAL, WEEKLY_CHEST_SPARKS } from '../modes/spark-run';
import { TRIAL_STEPS } from '../modes/trial';
import { readKey, writeKey } from '../platform/kv';
import { FEAT_ADV_RULES, FEAT_CAMP, FEAT_COLLECTION, FEAT_COOP, FEAT_EXPEDITION, FEAT_TEACHER } from '../platform/features';
import { RENDER_MODES, RENDER_MODE_LABELS } from '../platform/render-mode';

export interface GuideCard {
  world?: World;
  level?: number;
  name: string;
  text: string;
  art: CharacterId | 'dragon' | 'chest' | 'demon';
}
interface Lesson {
  name: string;
  title: string;
  steps: string[];
  cards: GuideCard[];
}
const short = createDragon('short');
const long = createDragon('long');
const config = DEFAULT_CONFIG;

// 每篇的文案、演示数据一起参与更新提示。可配置的规则直接引用游戏数据。
export const LESSONS = {
  duel: {
    name: '上手练习', title: '答对出招，攒满自动放大招',
    steps: [
      `左一右二，各答各的，先打空对手血条就赢！连对 ${AWAKEN.ring} 题亮环、${AWAKEN.glow} 题发光、${AWAKEN.wings} 题展翼变身、${AWAKEN.guardian} 题召唤幻兽！`,
      `答对自动攻击，连对更强。答错或超时会给对手回 ${config.wrongHeal} 血，跳过自己扣 ${SKIP_COST} 血。打久了进入「决胜时刻」，伤害翻倍、不再回血。共用键盘时，左边 ${ANSWER_KEYS.p1.join('/')} 答题、${ACTION_KEYS.p1.speak} 重听、${ACTION_KEYS.p1.skip} 跳过，右边 ${ANSWER_KEYS.p2.join('/')} 答题、${ACTION_KEYS.p2.speak} 重听、${ACTION_KEYS.p2.skip} 跳过，按 Esc 暂停（家长中心可修改按键）。`,
      `答对 ${config.superCharge} 题或挨打攒满能量，大招自动释放，直接打掉 ${config.superDamage} 血！`,
    ], cards: [],
  },
  setup: {
    name: '选题开局', title: '一点开打，也能自由选题',
    steps: [
      `启动先选玩家：点名单上的名字、输入新名字，或选「游客」。进大厅后点右上角玩家名或左侧 P1 名牌可随时切换，点右侧 P2 名牌可选对手玩家。大厅顶部「继续今日修炼」会按你的进度自动安排复习、修炼或对战；也可以点「一个人打」「两个人打」直接开局，或点「选题·选角色」切换${Object.values(SUBJECT_LABELS).join('、')}。`,
      '点「选英雄」，认头像、看名字，给两边选角色。点「更多角色」选小猫奶糖，或点「上传自定义」。一个人玩，右边选 AI。两人速度不同，打开「亲子时间差」。',
      '点「开战！」开始。想歇一会儿就点暂停。下次点大厅的「一个人打 / 两个人打」会自动沿用上次题库和角色。',
    ], cards: [
      { name: '欢乐模式', text: `对局中点暂停，打开「欢乐模式」再继续。两边每答对 ${PARTY_EVERY} 题，随机出现一次惊喜！只在本局生效。`, art: 'sprout' },
      { name: '选玩法', text: Object.values(PLAY_LABELS).join('、') + '，都能换题。', art: 'frost' },
      { name: '对局长度', text: HP_PRESETS.map(p => p.name + '约 ' + p.minutes + ' 分钟').join('、') + '。', art: 'volt' },
      { name: '英语题型', text: Object.values(QUESTION_LABELS).join('、') + '；「拼读与句选」里还有自然拼读（72 题）与句中选词（96 题）。', art: 'sprout' },
      { name: '5 题摸底定级', text: '不知道选哪个年级？在选题页点「测一测适合哪一关」，30 秒做 5 题就能自动推荐适合的年级、题包和 AI 难度。', art: 'nova' },
      { name: '第一次玩', text: '试试一二年级词表或「动物」词表，时间选「不限时」。听力题可点喇叭重听，朗读时音乐和音效会变轻；答错时正解会亮绿框，结算错题卡直接看精简解析。', art: 'blaze' },
    ],
  },
  advanced: {
    name: '英雄技能', title: '满能量，三招选一招',
    steps: [
      '双人对战打开「英雄技能」，每位英雄会有不同本领；经典对战能量满后自动放大招，开启英雄技能后改为三招选一招。低年级题包可能只开放经典玩法。',
      `答对 ${config.superCharge} 题或挨打攒满能量后三选一：想马上出手就点「大招」（${ACTION_KEYS.p1.super}/${ACTION_KEYS.p2.super}）；有把握连对就点「强化」（${ACTION_KEYS.p1.boost}/${ACTION_KEYS.p2.boost}），接下来 ${config.boostQuestions} 次攻击打出 ${config.boostMultiplier} 倍伤害。`,
      `对手要放大招了？点「守护」（${ACTION_KEYS.p1.ward}/${ACTION_KEYS.p2.ward}），${GUARD_MS / 1000} 秒内最多挡下 ${GUARD_HP} 点伤害。出招后要重新攒能量。`,
    ], cards: (Object.keys(HERO_TRAITS) as CharacterId[]).map(art => ({ name: '英雄天赋', text: trait(art), art })),
  },
  coop: {
    name: PLAY_LABELS.coop, title: '一起打恶魔，合击多一击',
    steps: [
      `各答对一题自动合击，打满目标就赢，双方倒地就输。双人打恶魔时，合击 ${FUSION_COST} 次后各点一次手印（${ACTION_KEYS.p1.fusion}/${ACTION_KEYS.p2.fusion}），击掌合击再打 ${FUSION_HITS} 击！`,
      `恶魔每 ${COOP_AMBUSH_INTERVAL_MS / 1000} 秒主动出击，狂暴后只要 ${COOP_ENRAGED_INTERVAL_MS / 1000} 秒。答错、超时或跳过也会被反击。共用键盘时，左边按 ${ACTION_KEYS.p1.skip}、右边按 ${ACTION_KEYS.p2.skip} 跳过。`,
      `连对 ${COOP_RAGE_MAX} 题，下一题亮起时点「重击」（${ACTION_KEYS.p1.super}/${ACTION_KEYS.p2.super}），打出 ${COOP_SMASH_HITS} 击，还能打断恶魔蓄力！双人合作里如果右侧一直没人操作，稍等片刻点「让 AI 伙伴帮忙」就能请 AI 加入一起打。`,
    ], cards: [],
  },
  dragon: {
    name: PLAY_LABELS.dragon, title: '分工破盾，点亮巨龙核心',
    steps: [
      `短局全队共 ${short.left} 题，长局 ${long.left} 题。依次完成${DRAGON_STAGES.join('、')}。`,
      '先完成自己那份，就继续答题支援。答对能回血、打断蓄力，还不扣题数。',
      '盯住两人的血量和剩余题数！有人倒地，或剩下的题不够完成任务，就要重新挑战。',
    ], cards: DRAGON_STAGES.map((name,i) => ({
      name, art: 'dragon' as const,
      text: i === 2 ? `合力答对 ${short.goals[i]} 题，长局要 ${long.goals[i]} 题。谁答都算！`
        : `两人各答对 ${short.goals[i] / 2} 题。先完成的一方可以支援队友。`,
    })),
  },
  forest: {
    name: '星火远征', title: '单人或双人闯关，收集星星',
    steps: [
      `点「下一页」看新世界。选亮起的关卡，可切换「双人合作」或「单人闯关」，点「直接出发」开打，也可点「换题 / 换人」更换题库和英雄。共 ${FOREST.length} 关，每关都可以换题。`,
      `通关拿一星，解锁下一关。通关时正确率达到 ${FOREST_ACCURACY}% 再拿一星，完成挑战还能拿一星。`,
      '新首领打到一半会亮起火环！点通关的关卡补星。单人双人共用地图，重试不丢星。',
    ], cards: FOREST.map((stage,i): GuideCard => ({
      level: i, world: stage.world, name: (i+1) + ' · ' + stage.name,
      text: `双人：${stage.goal}（★ ${stage.challenge}）。单人：${stage.solo.goal}（★ ${stage.solo.challenge}）。`,
      art: stage.kind === 'dragon' || stage.kind === 'chest' ? stage.kind : 'demon',
    })),
  },
  story: {
    name: '探索故事', title: '找线索、换零件，再把货装好',
    steps: [
      '大厅点「星火远征」→「探索故事」→「去找营地」。先去邮筒读信，再去观景台点灯号牌。点「听」听英语，点「看图」数圆点。选白塔右边灯号相同的小屋，点「发信」。',
      `修理棚每次换一件，点「试一试」。灯没亮也能选一件装盒。小船最多 ${CAMP_LIMITS.boatSlots} 格，吊篮每篮 ${CAMP_LIMITS.basketSlots} 格，两篮同时出发。点货物再点船舱或吊篮放下，空手点已装货物能拿回，试跑不扣进度。`,
      `拿到新任务后翻到回信背面，试送 ${CAMP_GAME.parcel} 格整包，再点票放金币，随时可以返回。「继续探索」接着玩，「重新开始」保留营地回信。「这里有什么」列出可点目标，喇叭可重听，手记里看「伴玩记录」。卡住点「想一想」，护眼到时休息。`,
    ], cards: [],
  },
  review: {
    name: '错题复习', title: '再练一遍，记得更牢',
    steps: [
      '对战结束点「错词再练」或「错题再练」，针对错题再练 1～2 道同类题。先自己答，拼写或计算卡住可点「换成选择题」，再点「去掉两错」「看答案」。',
      `当前学科待复习题攒够 ${REVIEW_MIN} 道，大厅就会出现「今日复习」；结算页也会直接亮出本局前 3 道错题卡，点卡即可再练，高分完赛还会温和推荐下一关题包。`,
      '两人用不同名字。双方都有错题时选自己，只有一方错就直接练。有共同错题可点「一起练共同错题」，算作热身练习，不单独记入个人巩固。',
    ], cards: [
      { name: '错题巩固', text: '独立答对同类题才算真正掌握。用提示、看答案或听朗读找英文，都算辅助练习。想把全部星火修满？点大厅「继续今日修炼」或「每日修炼」。', art: 'blaze' },
      { name: '专练错题', text: '想留到下次练？在结算页把错题保存下来，开局时再选。', art: 'nova' },
      { name: '平衡难度', text: '两个人水平不一样？双人对战打开「平衡难度」，让需要巩固的一方多练旧题。', art: 'breeze' },
    ],
  },
  teacher: {
    name: '家长与工具', title: '换题、看进度、导出备份',
    steps: [
      '大厅右上角点「家长」，算对一题进入家长中心。可进「自选练习与规则」「词表管理」「题库管理」，在「音效设置」里也能一键开启「夜间轻音」（睡前轻柔音乐与音效，保留清晰朗读）。',
      '家长中心会自动做本机备份，「本机自动备份」里能恢复到某一天；点「导出进度备份」可把进度存成文件，换设备后在「恢复备份文件」里恢复。',
      '「报告与反馈」里还能导出不含姓名的匿名使用反馈，以及含真实姓名的教师成绩表（导出前会二次确认）；「本周战报」按孩子给出「已经稳固 / 正在混淆 / 明天做什么」三条行动建议，「看进度」可查看战绩与难题榜。',
    ], cards: [
      { name: '试玩顺序', text: TRIAL_STEPS.join(' → '), art: 'tide' },
      { name: '认识钟表与图形数学', text: '数学里除了 1～6 年级教材，还在「专题与自建」提供「认识钟表（含三上红秒针完整钟面）」「数轴与数感」「分数与图形」「购物与统计图」四套纯图形专题。', art: 'nova' },
      { name: '低龄自动朗读', text: '家长中心可开启「自动朗读题干（低年级推荐）」，一二年级识字不足也能听着题干独立玩；长题在限时局还会自动多给思考时间。', art: 'sprout' },
      { name: '护眼与声音', text: '护眼限时默认 20 分钟，家长中心里可以调整。朗读时音乐和音效会变轻，大招时背景音乐也会变轻。右上角可静音和全屏。只想关掉角色说话？去家长中心关闭「角色配音」。家长中心的「音效与背景音乐」里还能给大厅、对战、首领、学习和探索分别换背景音乐。', art: 'luna' },
      { name: '画面风格', text: `家长中心点「画面风格」，可选${RENDER_MODES.map(m => RENDER_MODE_LABELS[m]).join('、')}。随时可以切换，积分、解锁和进度都一样；开启省电流畅模式只减光效，不会关掉立体画风。现在团团已经立体登场，其他角色会陆续换上立体造型，换之前照常用平面画风出场。`, art: 'tuantuan' },
      { name: '对战快捷键', text: '家长中心点「对战快捷键」，可自定义双人答题、技能、朗读、击掌和跳过键位，冲突时自动互换，也能一键恢复默认。对战按 Esc 暂停，单人或挑战 AI 时也能用数字 1–4 答题。', art: 'volt' },
    ],
  },
  collection: {
    name: '收藏室', title: '和英雄一起升级',
    steps: [
      `打完对战或合作，每答对一题都会给本局英雄累计 1 题成长值。每答对 ${XP_PER_LEVEL} 题升一级，最高 ${MAX_LEVEL} 级。输赢都算！`,
      '在开局页选两个不同的名字，换边也能找回收藏。没填名字按左右座位分开记。AI 和试玩不计入。',
      '大厅点「收藏室」，选玩家和英雄。点造型能预览，解锁后自动展示。随时可以变回原貌，战斗力始终一样。',
    ], cards: [
      { name: '传说守护者', text: `选英雄 → 传说守护者，点系列挑伙伴。有翻页键时，两边各自翻。入门到挑战四档难度，答对一题分别加 ${TIER_BASE_POINTS[1]}/${TIER_BASE_POINTS[2]}/${TIER_BASE_POINTS[3]}/${TIER_BASE_POINTS[4]} 荣耀分，完成本局再加 ${POINTS.finish} 分。攒到 ${guardian('tuantuan')!.score} 分召唤${guardian('tuantuan')!.name}！`, art: 'tuantuan' },
      { name: '荣耀积分', text: `新题、复习和更高难度积分更高；已经练透的题反复刷分会慢慢变少。单局答满 ${COMFORT_ZONE_MIN_ANSWERED} 题且正确率达 ${Math.round(COMFORT_ZONE_MIN_ACC * 100)}% 时，结算页会弹出「下一级」直达下一组题。战报左上点「荣耀积分」看明细，连对 ${POINTS.combos.join('、')} 题各有奖励！每日修炼纠正待复习错题 +${POINTS.review} 分，拿星章再加 ${POINTS.daily} 分。`, art: 'dou' },
      { name: '英雄图鉴', text: '收藏室点系列名换组。进「英雄图鉴」，点头像或「听名字」试听，还能看连击变身和大招。点「免费练习」，答对攒能量，不记分。召唤可跳过。', art: 'paopao' },
      { name: '诗韵千年', text: '英雄图鉴翻到唐诗四友或宋词四友。点头像听名字，点「听名句」跟读。试试免费练习，不花荣耀分。点「看变身」换造型。', art: 'libai' },
      { name: '深海奇兵', text: `英雄图鉴点「深海奇兵」，选贝贝试试金贝拍浪！攒到 ${guardian('otter')!.score} 荣耀分就能带它出战。`, art: 'otter' },
      { name: '临时解锁全部英雄', text: '家长中心点「临时解锁全部英雄」，暂时开放所有英雄，重新打开页面后自动恢复。想保留进度，两人记得用不同名字！', art: 'emperor' },
      { name: '英雄成长', text: REWARDS.map(r => r.level + '级' + r.kind).join('、'), art: 'blaze' },
      { name: '英雄涂色卡', text: `英雄升到 ${COLOR_LEVELS.join('、')} 级，各得一张。收藏室选英雄，点「涂色卡」保存图片或打印。上传的角色没有卡片。`, art: 'tuantuan' },
      { name: '小猫奶糖', text: '选「更多角色」里的小猫奶糖，来收藏室点造型试穿！' + REWARDS.slice(1).map(r => r.level + '级' + TANG_REWARDS[r.id]).join('、'), art: 'nova' },
      { name: '奖杯墙', text: `一共 ${TROPHIES.length} 座奖杯，点奖杯看获得经历。「${TROPHIES[1].name}」要${TROPHIES[1].goal}。`, art: 'frost' },
      { name: '独角破盾', text: '开启英雄技能选獬豸，' + trait('xiezhi') + '。只破守护和冰盾。', art: 'xiezhi' },
      { name: '瑞兽报名字', text: '选英雄 → 传说守护者 → 上古瑞兽一或二。点头像听名字，再点再听，没解锁也能听！家长可在家长中心的教师工具中临时开放。轻量版使用设备自带普通话读名字，没有语音就看拼音。', art: 'pixiu' },
      { name: '貔貅换色', text: `攒到 ${guardian('pixiu')!.score} 荣耀分解锁貔貅。每升一级就换色！点“试试升级”先看看。`, art: 'pixiu' },
      { name: '本局收获', text: '结算时点英雄下方的等级，查看刚解锁的造型和奖杯。中途退出不会增加等级。', art: 'nova' },
      { name: '星灵成长', text: `完成第 1 局就领养小火狐！点「星灵」换伙伴。累计答对 ${GROWTH.slice(1).map(s => s.goal).join('、')} 题，你的星灵一起进化。`, art: 'sprout' },
      { name: '装扮屋', text: `点「装扮屋」穿上恐龙睡衣，每答对 ${COSTUME_STEP} 题再解锁一套。往下看，用星火换披萨、泡泡等命中特效！`, art: 'blaze' },
      { name: '我的徽章', text: `对战答对至少一题，单局小徽章就会存进收藏室！收藏室还能领养星灵伙伴、开星火宝箱集 ${STICKERS.length} 张贴纸和换场景主题。抽到重复不用管，攒满 ${SHARDS_PER_SYNTH} 张自动变新贴纸！`, art: 'volt' },
    ],
  },
  daily: {
    name: '每日修炼', title: '找回失落的星火',
    steps: [
      '大厅点「每日修炼」，点「换玩家」选名字。没写名字的玩家共用一张星图。',
      `先复习，再练开局页选的新题。每天答对 ${DAILY_GOAL} 道不同的新题或待复习题，得一枚星章。对局也算！`,
      `点星星看进度。答错变暗，点「再试一次」答对就恢复。按时复习积满 ${MASTERED_BOX} 颗星火能量才点亮。还没到复习时间时，提前练只当热身、不加能量。`,
    ], cards: [
      { name: '知识星球', text: '进每日修炼就能看到知识星球，选学科看变化，点「知识星座」看每颗星星。答对不同的题，种树、架桥、建书阁和观星台。点「去复习」练本区待复习题。', art: 'blaze' },
      { name: '自己来答', text: `点「手拼挑战」或「手算挑战」挑战当前题。复习积满 ${INPUT_BOX} 颗能量后，开始先填空再自己拼词或算数字。点删除修改，点确认交卷。`, art: 'blaze' },
    ],
  },
  clock: {
    name: '认识钟表', title: '认钟面三步：短针、长针、5 分钟',
    steps: [
      '钟面上短而粗的是时针，读几时；细而长的是分针，读几分。先看短针在哪两个数之间，再看长针指着几。',
      '长针指着几，就用几乘 5 分钟；指着两个数之间就数小格，1 小格是 1 分钟。8 时 30 分时，短针在 8 和 9 中间，不会停在 8 上不动。',
      '在「自选练习与规则」的数学里选「认识钟表」，可练基础、进阶、挑战三档（既有看钟面选时间，也有看时间选钟面四宫格）；一、二、三年级上册目录也有对应知识点。',
    ], cards: [],
  },
  'spark-run': {
    name: '星火奇遇', title: '5 分钟 3 关随机祝福大冒险',
    steps: [
      `大厅点「星火奇遇」进入，支持单人闯关或亲子双人合作，英语、数学、语文、科学都能打！每轮 3 关约 5 分钟，进度自动保存。`,
      `通关第 1 关和第 2 关都能翻牌三选一领星火祝福（共 ${BLESSINGS.length} 张）；第 2 关可走「星灵营地」回血并把一张祝福变成金色强化版，或冲刺零反击「黄金宝箱怪」。`,
      `第 3 关挑战带专属招式的大首领（共 ${BOSS_TRAITS.length} 位）。每天切换 ${DAILY_CLIMATES.length} 种「今日星火气候」，每周通关 ${WEEKLY_STAMP_GOAL} 天领 +${WEEKLY_CHEST_SPARKS} 星火与一定开出新贴纸的传说宝箱！`,
    ], cards: [
      { name: '破茧学习祝福', text: '把曾经答错的题变成必杀利器：「破茧暴击」「知错化盾」「灵感之眼」帮你去错、回血又翻倍打伤害！', art: 'blaze' },
      { name: '星灵亲自参战', text: '你装备的 6 只星灵都会在奇遇里释放专属参战技：小火狐连击助攻、云朵猫低血治愈、齿轮猫头鹰加思考时间、墨水兔划掉错项！', art: 'sprout' },
      { name: '命运岔路二选一', text: '第 2 关二选一：血少就去「星灵营地」回满血量并强化祝福，血多就去「黄金宝箱怪」零反击多拿星火宝箱！', art: 'chest' },
      { name: '组合加成与气候', text: '凑齐 2 张同类型祝福立刻激活「组合加成」；周日免费换一批祝福，周六必遇天空巨龙合击翻倍！', art: 'dragon' },
    ],
  },
} satisfies Record<string, Lesson>;
export type Topic = keyof typeof LESSONS;
export const TOPICS = Object.keys(LESSONS) as Topic[];

// 新界面和新玩法必须选定指引入口，避免新增功能后没有对应教程。
export const SCREEN_GUIDE: Record<ScreenName, Topic> = {
  daily: 'daily', home: 'duel', setup: 'setup', battle: 'duel', forest: 'forest', 'spark-run': 'spark-run', camp: 'story', trial: 'teacher',
  result: 'review', lists: 'teacher', packs: 'teacher', parent: 'teacher', user: 'setup',
};
const PLAY_GUIDE: Record<PlayMode | 'dragon', Topic> = { duel: 'duel', coop: 'coop', dragon: 'dragon' };
export function guideFor(mode: PlayMode | 'dragon', advanced: boolean, level?: number): Topic {
  if (mode === 'dragon') return 'dragon';
  if (level !== undefined) return 'forest';
  return advanced && mode === 'duel' ? 'advanced' : PLAY_GUIDE[mode];
}

const KEY = 'wordarena.guide.v1';
type Versions = Partial<Record<Topic, string>>;
function signature(lesson: Lesson): string {
  const text = JSON.stringify(lesson);
  let n = 0;
  for (let i = 0; i < text.length; i++) n = (Math.imul(n, 31) + text.charCodeAt(i)) | 0;
  return n.toString(36);
}
const current: Versions = {};
for (const id of TOPICS) current[id] = signature(LESSONS[id]);

function known(): Versions | null {
  try {
    const stored = JSON.parse(readKey(KEY) || 'null');
    if (stored && typeof stored === 'object' && !Array.isArray(stored) &&
      Object.keys(stored).length && Object.values(stored).every(v => typeof v === 'string')) return stored;
  } catch { /* 损坏时作为首次打开 */ }
  return null;
}

export function guideUpdates(): Topic[] {
  const seen = known();
  return seen ? TOPICS.filter(id => seen[id] !== current[id]) : [];
}

const PARENT_GUIDE_SCREENS: ReadonlyArray<ScreenName> = ['parent', 'lists', 'packs', 'trial'];
function topicEnabled(id: Topic): boolean {
  if (id === 'story') return FEAT_CAMP && FEAT_EXPEDITION;
  if (id === 'coop' || id === 'dragon') return FEAT_COOP;
  if (id === 'advanced') return FEAT_ADV_RULES;
  if (id === 'forest') return FEAT_EXPEDITION;
  if (id === 'collection') return FEAT_COLLECTION;
  if (id === 'teacher') return FEAT_TEACHER;
  return true;
}
export function guideTopicsFor(screen: ScreenName): Topic[] {
  const base = PARENT_GUIDE_SCREENS.indexOf(screen) >= 0 ? TOPICS.slice() : TOPICS.filter(id => id !== 'teacher');
  return base.filter(topicEnabled);
}
export function guideUpdatesFor(screen: ScreenName): Topic[] {
  const allowed = guideTopicsFor(screen);
  return guideUpdates().filter(id => allowed.indexOf(id) >= 0);
}

export function viewTopic(id: Topic) {
  // 首次打开建立版本基线。后续只清除实际打开的篇目。
  const seen = known() ?? current;
  writeKey(KEY, JSON.stringify({ ...seen, [id]: current[id] }));
}
