import type { ChoiceDifficulty, ChoiceEntry, Grade } from '../core/types';
import { ENGLISH_CLOZE_PACK } from './english-cloze';

export interface EnglishChoiceEntry extends ChoiceEntry {
  /** 关联离线语音词条（对应 src/assets/voice/ 中已有 MP3 文件名） */
  readonly audioWord?: string;
}

export interface EnglishChoicePack {
  readonly id: string;
  readonly subject: 'english';
  readonly name: string;
  readonly grade: Grade;
  readonly gradeRange: string;
  readonly skillId: string;
  readonly unit: string;
  readonly packGroup: 'special';
  readonly builtin: true;
  readonly questions: readonly EnglishChoiceEntry[];
}

type PhonicsRow = readonly [
  ChoiceDifficulty,
  string,
  string,
  readonly [string, string, string],
  string,
  string, // audioWord (verified offline MP3 in src/assets/voice/)
];

const PHONICS_ROWS: readonly PhonicsRow[] = [
  // ==================== basic（24 题）：CVC 拼读、首尾辅音、短元音词族 ====================
  ['basic', '哪个单词和 cat 属于同一个 -at 词族？', 'hat', ['dog', 'pen', 'sun'], 'cat 和 hat 都以 -at 结尾，同属 -at 押韵词族。', 'cat'],
  ['basic', '哪个单词和 hat 押韵（同 -at 词族）？', 'bat', ['cup', 'red', 'big'], 'hat 与 bat 都含有短音词族 -at，末尾读音相同。', 'hat'],
  ['basic', '哪个单词和 man 属于同一个 -an 词族？', 'fan', ['cat', 'bed', 'pig'], 'man 和 fan 都以 -an 结尾，同属 -an 词族。', 'man'],
  ['basic', '哪个单词和 cap 押韵（同 -ap 词族）？', 'map', ['bag', 'hen', 'box'], 'cap 和 map 都以 -ap 结尾，押同一个韵脚。', 'cap'],
  ['basic', '哪个单词和 pen 属于同一个 -en 词族？', 'hen', ['cat', 'dog', 'cup'], 'pen 和 hen 都以 -en 结尾，同属短元音 -en 词族。', 'pen'],
  ['basic', '哪个单词和 bed 押韵（同 -ed 词族）？', 'red', ['hat', 'six', 'sun'], 'bed 和 red 都以 -ed 结尾，元音和尾辅音相同。', 'bed'],
  ['basic', '哪个单词和 pig 属于同一个 -ig 词族？', 'big', ['pen', 'box', 'bus'], 'pig 和 big 都以 -ig 结尾，同属 -ig 词族。', 'pig'],
  ['basic', '哪个单词和 sun 属于同一个 -un 词族？', 'run', ['cat', 'red', 'dog'], 'sun 和 run 都以 -un 结尾，同属短元音 -un 词族。', 'sun'],
  ['basic', '单词 bag 的首辅音字母是哪一个？', 'b', ['d', 'p', 'g'], 'bag 由 b-a-g 拼成，首辅音字母是 b，发 /b/ 音。', 'bag'],
  ['basic', '单词 dad 的首辅音发音与哪个词相同？', 'dog', ['bag', 'pig', 'cat'], 'dad 和 dog 都以字母 d 开头，发 /d/ 音。', 'dad'],
  ['basic', '单词 fan 的首辅音发音与哪个词相同？', 'fat', ['van', 'pan', 'man'], 'fan 和 fat 都以字母 f 开头，发轻唇齿音 /f/。', 'fan'],
  ['basic', '单词 hen 的首辅音字母是哪一个？', 'h', ['n', 'm', 'b'], 'hen 由 h-e-n 拼成，首辅音字母是 h，发 /h/ 音。', 'hen'],
  ['basic', '单词 leg 的开头音与哪个词相同？', 'lake', ['red', 'big', 'pen'], 'leg 和 lake 都以字母 l 开头，发舌侧音 /l/。', 'leg'],
  ['basic', '单词 map 的首辅音发音与哪个词相同？', 'man', ['nap', 'cap', 'bat'], 'map 和 man 都以字母 m 开头，发双唇鼻音 /m/。', 'map'],
  ['basic', '单词 six 的首辅音字母是哪一个？', 's', ['z', 'x', 'c'], 'six 以字母 s 开头，首音发清擦音 /s/。', 'six'],
  ['basic', '单词 ten 的开头音与哪个词相同？', 'toy', ['pen', 'den', 'bed'], 'ten 和 toy 都以字母 t 开头，发 /t/ 音。', 'ten'],
  ['basic', '单词 cup 的尾辅音字母是哪一个？', 'p', ['b', 't', 'd'], 'cup 由 c-u-p 拼成，尾辅音字母是 p，发 /p/ 音。', 'cup'],
  ['basic', '单词 sad 的尾辅音发音与哪个词相同？', 'bed', ['bat', 'bag', 'bus'], 'sad 和 bed 都以字母 d 结尾，尾音同为 /d/。', 'sad'],
  ['basic', '单词 bus 的尾辅音字母是哪一个？', 's', ['z', 'x', 'c'], 'bus 以字母 s 结尾，发清音 /s/。', 'bus'],
  ['basic', '哪个单词中间发短元音 /æ/（如 cat）？', 'bag', ['bed', 'big', 'box'], 'bag 中的字母 a 处于闭音节，与 cat 同发短元音 /æ/。', 'bag'],
  ['basic', '哪个单词中间发短元音 /e/（如 bed）？', 'pen', ['cat', 'pig', 'cup'], 'pen 中的字母 e 处于闭音节，与 bed 同发短元音 /e/。', 'pen'],
  ['basic', '哪个单词中间发短元音 /ɪ/（如 pig）？', 'sit', ['hat', 'red', 'sun'], 'sit 中的字母 i 处于闭音节，与 pig 同发短元音 /ɪ/。', 'sit'],
  ['basic', '哪个单词中间发短元音 /ɒ/（如 hot）？', 'box', ['bus', 'big', 'bag'], 'box 中的字母 o 处于闭音节，与 hot 同发短元音 /ɒ/。', 'hot'],
  ['basic', '哪个单词中间发短元音 /ʌ/（如 sun）？', 'cup', ['cap', 'cat', 'cot'], 'cup 中的字母 u 处于闭音节，与 sun 同发短元音 /ʌ/。', 'cup'],

  // ==================== intermediate（24 题）：字母组合 ch/sh/th/ck/oo/ee/ea/ar/or 与长元音 ====================
  ['intermediate', '哪个单词含有发 /tʃ/ 音的字母组合 ch？', 'chair', ['shoe', 'thin', 'clock'], 'chair 开头的 ch 组合发 /tʃ/ 音。', 'chair'],
  ['intermediate', '哪个单词末尾含有字母组合 ch？', 'peach', ['fish', 'duck', 'dish'], 'peach 以 ch 结尾，发 /tʃ/ 音。', 'peach'],
  ['intermediate', '哪个单词开头含有发 /ʃ/ 的组合 sh？', 'shop', ['chair', 'thin', 'sock'], 'shop 开头的 sh 组合发 /ʃ/ 音。', 'shop'],
  ['intermediate', '哪个单词末尾含有发 /ʃ/ 的组合 sh？', 'fish', ['lunch', 'clock', 'mouth'], 'fish 末尾的 sh 组合发 /ʃ/ 音。', 'fish'],
  ['intermediate', '哪个单词开头含有字母组合 th？', 'three', ['tree', 'free', 'green'], 'three 以字母组合 th 开头，咬舌发清音 /θ/。', 'three'],
  ['intermediate', '哪个单词末尾含有发 /k/ 的组合 ck？', 'duck', ['fish', 'chair', 'dish'], 'duck 末尾的 ck 组合合并发一个 /k/ 音。', 'duck'],
  ['intermediate', '哪个单词中的字母组合 oo 发长音 /uː/？', 'moon', ['book', 'foot', 'cook'], 'moon 中的 oo 发长音 /uː/，其余三词 oo 发短音 /ʊ/。', 'moon'],
  ['intermediate', '哪个单词中的字母组合 oo 发短音 /ʊ/？', 'book', ['moon', 'spoon', 'cool'], 'book 中的 oo 发短音 /ʊ/，其余三词 oo 发长音 /uː/。', 'book'],
  ['intermediate', '哪个单词含有发长音 /iː/ 的组合 ee？', 'tree', ['bread', 'head', 'star'], 'tree 中的 ee 字母组合发长元音 /iː/。', 'tree'],
  ['intermediate', '哪个单词含有发长音 /iː/ 的组合 ea？', 'tea', ['bed', 'car', 'cup'], 'tea 中的 ea 字母组合发长元音 /iː/。', 'tea'],
  ['intermediate', '哪个单词含有字母组合 ar 发 /ɑː/？', 'star', ['fork', 'bird', 'boat'], 'star 中的 ar 组合发 /ɑː/（美式带卷舌）。', 'star'],
  ['intermediate', '哪个单词含有字母组合 or 发 /ɔː/？', 'horse', ['car', 'park', 'farm'], 'horse 中的 or 组合发 /ɔː/ 音。', 'horse'],
  ['intermediate', '哪个单词符合「a_e」长元音拼读规律？', 'cake', ['cat', 'cap', 'bag'], 'cake 符合 a_e 静音 e 结构，a 发字母本身音 /eɪ/。', 'cake'],
  ['intermediate', '哪个单词符合「i_e」长元音拼读规律？', 'bike', ['big', 'pig', 'sit'], 'bike 符合 i_e 静音 e 结构，i 发字母本身音 /aɪ/。', 'bike'],
  ['intermediate', '哪个单词符合「o_e」长元音拼读规律？', 'nose', ['hot', 'box', 'hop'], 'nose 符合 o_e 静音 e 结构，o 发字母本身音 /əʊ/。', 'nose'],
  ['intermediate', '在 cake 中，末尾静音 e 让字母 a 发？', '长音 /eɪ/', ['短音 /æ/', '短音 /e/', '长音 /iː/'], '末尾不发音的 e 是魔法 e，让前面的 a 发长音 /eɪ/。', 'cake'],
  ['intermediate', '在 kite 中，末尾静音 e 让字母 i 发？', '长音 /aɪ/', ['短音 /ɪ/', '短音 /e/', '长音 /uː/'], '末尾不发音的 e 让前面的 i 发字母本身长音 /aɪ/。', 'kite'],
  ['intermediate', '在 home 中，末尾静音 e 让字母 o 发？', '长音 /əʊ/', ['短音 /ɒ/', '短音 /ʌ/', '长音 /iː/'], '末尾不发音的 e 让前面的 o 发长音 /əʊ/。', 'home'],
  ['intermediate', '哪个单词中的字母组合 ai 发 /eɪ/ 音？', 'rain', ['hat', 'red', 'sun'], 'rain 中的 ai 组合发长元音 /eɪ/。', 'rain'],
  ['intermediate', '哪个单词中的字母组合 oa 发 /əʊ/ 音？', 'boat', ['box', 'bed', 'big'], 'boat 中的 oa 组合发长元音 /əʊ/。', 'boat'],
  ['intermediate', '哪个单词中的字母组合 ir 发 /ɜː/ 音？', 'bird', ['big', 'pig', 'six'], 'bird 中的 ir 组合发 /ɜː/ 音。', 'bird'],
  ['intermediate', '哪个单词中的字母组合 ur 发 /ɜː/ 音？', 'nurse', ['sun', 'cup', 'bus'], 'nurse 中的 ur 组合发 /ɜː/ 音。', 'nurse'],
  ['intermediate', '哪个单词中的字母组合 ow 发 /aʊ/ 音？', 'cow', ['snow', 'slow', 'bowl'], 'cow 中的 ow 发 /aʊ/，而 snow、slow、bowl 中 ow 发 /əʊ/。', 'cow'],
  ['intermediate', '哪个单词中的字母组合 ow 发 /əʊ/ 音？', 'snow', ['cow', 'now', 'town'], 'snow 中的 ow 发 /əʊ/，而 cow、now、town 中 ow 发 /aʊ/。', 'snow'],

  // ==================== challenge（24 题）：同元音跨拼写辨析 & 易混字母组合 ====================
  ['challenge', '哪一个词的元音发音与 cake 相同？', 'rain', ['cat', 'car', 'cap'], 'cake（a_e）和 rain（ai）都发长元音 /eɪ/。', 'cake'],
  ['challenge', '哪一个词的元音发音与 bike 相同？', 'fly', ['big', 'six', 'sit'], 'bike（i_e）和 fly（词尾 y）都发长元音 /aɪ/。', 'bike'],
  ['challenge', '哪一个词的元音发音与 nose 相同？', 'coat', ['box', 'hot', 'hop'], 'nose（o_e）和 coat（oa）都发长元音 /əʊ/。', 'nose'],
  ['challenge', '哪一个词的元音发音与 tree 相同？', 'sea', ['bread', 'head', 'red'], 'tree（ee）和 sea（ea）都发长元音 /iː/。', 'tree'],
  ['challenge', '哪一个词的元音发音与 moon 相同？', 'blue', ['book', 'foot', 'cook'], 'moon（长 oo）和 blue（ue）都发长元音 /uː/。', 'moon'],
  ['challenge', '哪一个词的元音发音与 bird 相同？', 'purple', ['park', 'fork', 'short'], 'bird（ir）和 purple（ur）的元音都发 /ɜː/。', 'bird'],
  ['challenge', '哪一个词的元音发音与 day 相同？', 'plate', ['hat', 'bag', 'arm'], 'day（ay）和 plate（a_e）都发长元音 /eɪ/。', 'day'],
  ['challenge', '哪一个词的元音发音与 light 相同？', 'white', ['fish', 'pig', 'six'], 'light（igh）和 white（i_e）都发长元音 /aɪ/。', 'light'],
  ['challenge', '哪一个词的元音发音与 cow 相同？', 'house', ['snow', 'slow', 'boat'], 'cow（ow）和 house（ou）都发双元音 /aʊ/。', 'cow'],
  ['challenge', '哪一个词的元音发音与 boy 相同？', 'join', ['boat', 'goat', 'coat'], 'boy（oy）和 join（oi）都发双元音 /ɔɪ/。', 'boy'],
  ['challenge', '哪一个词的元音发音与 head 相同？', 'bread', ['peach', 'tea', 'seat'], 'head 和 bread 中的 ea 都发短元音 /e/。', 'head'],
  ['challenge', '哪一个词的元音发音与 cook 相同？', 'foot', ['food', 'moon', 'pool'], 'cook 和 foot 中的 oo 都发短音 /ʊ/。', 'cook'],
  ['challenge', '哪个词中 th 发音与 three（清音）相同？', 'thin', ['this', 'that', 'these'], 'three 和 thin 的 th 都发清音 /θ/，其余发浊音 /ð/。', 'three'],
  ['challenge', '哪个词中 th 发音与 this（浊音）相同？', 'mother', ['thin', 'three', 'mouth'], 'this 和 mother 的 th 都发浊音 /ð/，声带振动。', 'this'],
  ['challenge', '下面哪组单词中 oo 的发音完全相同？', 'book / foot', ['book / moon', 'cook / spoon', 'look / pool'], 'book 和 foot 中的 oo 同发短音 /ʊ/，其余三组一短一长。', 'book'],
  ['challenge', '下面哪组单词中 ea 的发音完全相同？', 'sea / leaf', ['sea / bread', 'tea / head', 'eat / weather'], 'sea 和 leaf 中的 ea 同发长音 /iː/，其余三组一长一短。', 'leaf'],
  ['challenge', '哪个词中字母组合 ph 发 /f/ 的音？', 'phone', ['shop', 'ship', 'chair'], 'phone 开头的字母组合 ph 发 /f/ 音。', 'phone'],
  ['challenge', '哪个词中 wh 的发音与其他三项不同？', 'who', ['what', 'when', 'where'], 'who 中的 wh 发 /h/，而 what、when、where 中 wh 发 /w/。', 'who'],
  ['challenge', '在单词 write 中，哪一个字母不发音？', '开头 w', ['中间 r', '中间 i', '中间 t'], '组合 wr 在词首时 w 不发音，write 从 /r/ 开始读。', 'write'],
  ['challenge', '在单词 knee 中，哪一个字母不发音？', '开头 k', ['中间 n', '第一个 e', '第二个 e'], '组合 kn 在词首时 k 不发音，knee 读作 /niː/。', 'knee'],
  ['challenge', '哪个词中字母 c 发软音 /s/（如 city）？', 'rice', ['cake', 'cat', 'cup'], '字母 c 在 e、i、y 前常发软音 /s/，如 city 和 rice。', 'city'],
  ['challenge', '哪个词中字母 g 发软音 /dʒ/（如 orange）？', 'giraffe', ['goat', 'girl', 'green'], 'giraffe 中的 g 在 i 前发软音 /dʒ/，其余三词发硬音 /ɡ/。', 'giraffe'],
  ['challenge', '哪个词中字母组合 ch 与 chair 发音一致？', 'cheese', ['school', 'shoe', 'sheep'], 'cheese 与 chair 的 ch 都发 /tʃ/，school 中 ch 发 /k/。', 'cheese'],
  ['challenge', '哪个词中的字母组合 igh 发长音 /aɪ/？', 'night', ['eight', 'fish', 'big'], 'night 中的 igh 组合发 /aɪ/（gh 不发音），而 eight 发 /eɪ/。', 'night'],
];

const PHONICS_QUESTIONS: readonly EnglishChoiceEntry[] = PHONICS_ROWS.map(
  ([difficulty, prompt, answer, distractors, explanation, audioWord], index) => ({
    id: `en-phonics-${index + 1}`,
    difficulty,
    prompt,
    answer,
    distractors,
    explanation,
    skillId: 'en.phonics',
    audioWord,
  }),
);

/** 自然拼读题目 ID → 离线 MP3 朗读词条映射（均对应 src/assets/voice/ 中已有音频）。 */
export const PHONICS_AUDIO_WORD: Readonly<Record<string, string>> = PHONICS_QUESTIONS.reduce<Record<string, string>>(
  (acc, entry) => {
    if (entry.audioWord) acc[entry.id] = entry.audioWord;
    return acc;
  },
  {},
);

export const ENGLISH_PHONICS_PACK: EnglishChoicePack = {
  id: 'builtin-english-phonics',
  subject: 'english',
  name: '自然拼读 Phonics',
  grade: '小学',
  gradeRange: '一～三年级',
  skillId: 'en.phonics',
  unit: '自然拼读与词族',
  packGroup: 'special',
  builtin: true,
  questions: PHONICS_QUESTIONS,
};

/** 英语内置四选一专题包集合，供主应用与摸底引擎统一挂载。 */
export const ENGLISH_CHOICE_PACKS: readonly EnglishChoicePack[] = [
  ENGLISH_PHONICS_PACK,
  ENGLISH_CLOZE_PACK,
];
