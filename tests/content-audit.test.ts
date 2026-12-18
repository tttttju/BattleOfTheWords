import { readdirSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CHOICE_PACKS, studyForPack } from '../src/data/choice-packs';
import { SAMPLE_LISTS } from '../src/data/samples';
import { ENGLISH_GRADE_LISTS } from '../src/data/english-grades';
import { CAMBRIDGE_LEVELS, cambridgeLevelToWordList } from '../src/data/cambridge';
import type { ChoicePack, ChoiceSubject } from '../src/core/types';
import {
  auditContent,
  renderAuditMarkdown,
  renderReviewChecklistCsv,
  reverseComputeMath,
} from '../scripts/content/audit-lib';

function collectStems(dir: string, ext: string): Set<string> {
  const out = new Set<string>();
  if (!existsSync(dir)) return out;
  const walk = (cur: string) => {
    for (const name of readdirSync(cur)) {
      if (name.endsWith(ext)) {
        out.add(name.slice(0, -ext.length).toLowerCase());
        continue;
      }
      const full = join(cur, name);
      try {
        walk(full);
      } catch {
        // 非目录忽略
      }
    }
  };
  walk(dir);
  return out;
}

describe('内容质量自动审计与人工抽检清单（N04）', () => {
  it('覆盖全部 3,030 道四选一与 447 个去重核心词，数学 1,201 题 100% 反算通过', () => {
    const choicePacks: ChoicePack[] = [];
    const studyMetaByPackId = new Map<string, { grade: string; term?: string; topic?: string }>();
    for (const subject of Object.keys(CHOICE_PACKS) as ChoiceSubject[]) {
      const entry = CHOICE_PACKS[subject];
      const packs = [entry.pack, ...(entry.additionalPacks || [])];
      for (const p of packs) {
        choicePacks.push(p);
        const st = studyForPack(p.id);
        if (st) {
          studyMetaByPackId.set(p.id, {
            grade: st.grade.pack.name,
            term: st.term?.name,
            topic: st.topic?.name,
          });
        }
      }
    }

    const report = auditContent({
      choicePacks,
      englishLists: [...SAMPLE_LISTS, ...ENGLISH_GRADE_LISTS],
      cambridgeLists: CAMBRIDGE_LEVELS.map((lv) => cambridgeLevelToWordList(lv, false)),
      voiceClipKeys: collectStems(resolve('src/assets/voice'), '.mp3'),
      wordPicKeys: collectStems(resolve('src/assets/word-pics'), '.webp'),
      studyMetaByPackId,
    });

    expect(report.totals.choiceQuestions).toBe(3030);
    expect(report.totals.bySubject.math.questions).toBe(1201);
    expect(report.totals.bySubject.chinese.questions).toBe(1613);
    expect(report.totals.bySubject.science.questions).toBe(216);
    expect(report.totals.englishUniqueWords).toBe(447);
    expect(report.totals.voiceCovered).toBe(447);
    expect(report.mathReverse).toEqual({ total: 1201, verified: 1201, mismatched: 0, unparsed: 0 });
    expect(report.issues.every((i) => Boolean(i.packId) && Boolean(i.itemId))).toBe(true);
    expect(report.reviewChecklist.length).toBeGreaterThanOrEqual(180);

    const md = renderAuditMarkdown(report);
    expect(md).toContain('3030 题');
    expect(md).toContain('447 去重词');
    const csv = renderReviewChecklistCsv(report.reviewChecklist);
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    expect(csv).toContain('审核人A结论');
    expect(csv).toContain('审核人B结论');
  });

  it('能检出数学算错、重复语义、异常长短选项、绝对化表述、解析冲突与词义差异', () => {
    expect(reverseComputeMath('3/4 − 1/2 = ?')?.expected).toBe('1/4');
    expect(reverseComputeMath('2x + 5 = 17')?.expected).toBe('6');
    expect(reverseComputeMath('? − 18 = 25')?.expected).toBe('43');

    const badMath: ChoicePack = {
      id: 'test-math', subject: 'math', name: '测试数学', grade: '小学', builtin: true,
      questions: [
        { id: 'm1', difficulty: 'basic', prompt: '12 + 8 = ?', answer: '21', distractors: ['19', '20', '22'], explanation: '12 加 8 等于 20' },
      ],
    };
    const badSci: ChoicePack = {
      id: 'test-sci', subject: 'science', name: '测试科学', grade: '小学', builtin: true,
      questions: [
        { id: 's1', difficulty: 'basic', prompt: '太阳总是从东边升起吗？', answer: '一定是从东方升起来的太阳', distractors: ['西方', '南方', '北方'], explanation: '' },
        { id: 's2', difficulty: 'basic', prompt: '太阳总是从东边升起吗', answer: '东方', distractors: ['太阳从西边落下', '南方', '北方'], explanation: '其实太阳从西边落下。' },
      ],
    };
    const report = auditContent({
      choicePacks: [badMath, badSci],
      englishLists: [
        { id: 'l1', name: 'L1', grade: '小学', unit: '', builtin: true, createdAt: 0, updatedAt: 0, words: [{ en: 'orange', zh: '橙色' }, { en: 'missingclip', zh: '缺音' }] },
        { id: 'l2', name: 'L2', grade: '小学', unit: '', builtin: true, createdAt: 0, updatedAt: 0, words: [{ en: 'orange', zh: '橙子' }] },
      ],
      voiceClipKeys: new Set(['orange']),
      wordPicKeys: new Set(['orange']),
    });

    const kinds = new Set(report.issues.map((i) => i.kind));
    expect(kinds.has('math_mismatch')).toBe(true);
    expect(kinds.has('duplicate_semantic')).toBe(true);
    expect(kinds.has('option_length_anomaly')).toBe(true);
    expect(kinds.has('absolute_wording')).toBe(true);
    expect(kinds.has('explanation_missing')).toBe(true);
    expect(kinds.has('explanation_mismatch')).toBe(true);
    expect(kinds.has('word_meaning_conflict')).toBe(true);
    expect(kinds.has('word_clip_missing')).toBe(true);
    expect(report.mathReverse.mismatched).toBe(1);
  });
});
