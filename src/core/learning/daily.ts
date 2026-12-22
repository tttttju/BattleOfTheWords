import { choicePackFor } from '../../data/choice-packs';
import { makeChoiceQuestion } from '../questions/choice-questions';
import { choiceArchiveKeys, dailyProgress, isDue, starState, wordKey, type MasteryItem, type MasteryProfile } from './mastery';
import { QuestionDeck } from '../questions/questions';
import { englishSelection, selectedPack } from '../questions/study';
import { mergeWordLists, validateForBattle } from '../questions/wordlist';
import type { BattleQuestion, Settings, WordEntry } from '../types';

export function dailySource(settings: Settings) {
  const subject = settings.subject || 'english';
  const { selected, lists, byId } = englishSelection(settings);
  const words = mergeWordLists(selected);
  const fallback = lists[0].words;
  const pack = subject === 'english' ? null : choicePackFor(subject,
    settings.choiceDifficulties?.[subject] ?? 'intermediate', selectedPack(subject, settings.choicePackIds?.[subject]).id);
  const label = pack ? pack.name : selected.map(list => list.name).join('、');
  // 题源被删除或不足四词时仍可单独复习。补充词只用作干扰项。
  function wordQuestion(word: WordEntry) {
    const pool = word.src ? byId.get(word.src)?.words : undefined;
    const options = mergeWordLists([{ words: [word] }, { words: (pool ?? words).slice(0, 60) }]);
    if (validateForBattle(options)) options.push(...fallback);
    return new QuestionDeck(options, 'en2zh', Math.random).forWord(word, 1);
  }
  function review(item: MasteryItem): BattleQuestion {
    if (item.e) return makeChoiceQuestion(item.e, 1, Math.random);
    return wordQuestion({ en: item.en!, zh: item.zh!, src: item.src });
  }
  function next(profile?: MasteryProfile, now = Date.now()): BattleQuestion | undefined {
    if (profile) {
      const due = Object.values(profile.items).filter(item => isDue(item, now));
      due.sort((a,b) => Number(starState(b) === 'dim') - Number(starState(a) === 'dim') || a.d - b.d);
      if (due.length) return review(due[0]);
    }
    if (dailyProgress(profile, now).earned) return;
    if (pack) {
      const key = choiceArchiveKeys(profile);
      const entry = pack.questions.find(e => !profile?.items[key(e)]);
      return entry && makeChoiceQuestion(entry, 1, Math.random);
    }
    const word = words.find(w => !profile?.items[wordKey(w.en)]);
    return word && wordQuestion(word);
  }
  return { label, next, review };
}
