import { describe, expect, it } from 'vitest';
import { auditContent } from '../scripts/content/audit-lib';
import { SCIENCE_PACK } from '../src/data/science';
import {
  ALL_SCIENCE_TOPIC_PACKS,
  SCIENCE_EXTRA_PACKS,
  SCIENCE_STAGE_PACKS,
  SCIENCE_STUDY_GRADES,
  scienceStudyForPack,
} from '../src/data/science-packs';

const MAX_PROMPT_LEN = 48;
const MAX_OPTION_LEN = 20;

const EXPECTED_SKILL_IDS: Readonly<Record<string, string>> = {
  'builtin-science-state-changes': 'sci.state-change',
  'builtin-science-life': 'sci.life',
  'builtin-science-electric': 'sci.electric',
  'builtin-science-force': 'sci.force',
  'builtin-science-space': 'sci.space',
  'builtin-science-light-sound': 'sci.light-sound',
  'builtin-science-body': 'sci.body',
  'builtin-science-material': 'sci.material',
  'builtin-science-weather': 'sci.weather',
};

const STOP_HAN_CHARS = new Set(
  '的了着过是在有不和与或也都就很最更把被对于从到为之以而但却因所什么哪怎样吗呢吧个种项些这那其中它们我你他会能可要让使向做成为叫属用'.split(
    '',
  ),
);

function extractHanChars(text: string, ignoreStopwords: boolean): Set<string> {
  const out = new Set<string>();
  for (const ch of text) {
    if (!/[\u4e00-\u9fff]/.test(ch)) continue;
    if (ignoreStopwords && STOP_HAN_CHARS.has(ch)) continue;
    out.add(ch);
  }
  return out;
}

function sharedCount(a: ReadonlySet<string>, b: ReadonlySet<string>): number {
  let count = 0;
  for (const ch of a) {
    if (b.has(ch)) count += 1;
  }
  return count;
}

describe('科学题库升级验收（Q03 + Q05 + Q07）', () => {
  const topicPacks = [SCIENCE_PACK, ...SCIENCE_EXTRA_PACKS];

  it('9 个科学专题每包 36 题（12 基础 / 12 进阶 / 12 挑战），合计 324 题', () => {
    expect(topicPacks).toHaveLength(9);
    expect(ALL_SCIENCE_TOPIC_PACKS).toHaveLength(9);

    const total = topicPacks.reduce((sum, pack) => sum + pack.questions.length, 0);
    expect(total).toBe(324);

    for (const pack of topicPacks) {
      expect(pack.questions, pack.id).toHaveLength(36);
      const basic = pack.questions.filter((q) => q.difficulty === 'basic').length;
      const intermediate = pack.questions.filter((q) => q.difficulty === 'intermediate').length;
      const challenge = pack.questions.filter((q) => q.difficulty === 'challenge').length;
      expect({ id: pack.id, basic, intermediate, challenge }).toEqual({
        id: pack.id,
        basic: 12,
        intermediate: 12,
        challenge: 12,
      });
    }
  });

  it('Q07：9 个专题均补齐 gradeRange / skillId / unit / packGroup 元数据', () => {
    for (const pack of topicPacks) {
      expect(pack.gradeRange, `${pack.id} 缺少 gradeRange`).toBeTruthy();
      expect(pack.gradeRange, `${pack.id} gradeRange 须含年级`).toMatch(/[一二三四五六]～[一二三四五六]年级/);
      expect(pack.skillId, `${pack.id} skillId 不符`).toBe(EXPECTED_SKILL_IDS[pack.id]);
      expect(pack.unit, `${pack.id} 缺少 unit`).toBeTruthy();
      expect(pack.packGroup, `${pack.id} packGroup 须为 special`).toBe('special');

      for (const q of pack.questions) {
        expect(q.skillId, `${pack.id}#${q.id} 缺少 entry.skillId`).toBe(pack.skillId);
      }
    }
  });

  it('Q03：导出三套学段合集包与 StudyGrade 视图（每套 108 题 ≥ 72 题且不引发 ID 重复）', () => {
    expect(SCIENCE_STAGE_PACKS).toHaveLength(3);
    expect(SCIENCE_STUDY_GRADES).toHaveLength(3);

    const expectedStages = [
      { id: 'builtin-science-stage-low', difficulty: 'basic', skillId: 'sci.stage-low' },
      { id: 'builtin-science-stage-mid', difficulty: 'intermediate', skillId: 'sci.stage-mid' },
      { id: 'builtin-science-stage-high', difficulty: 'challenge', skillId: 'sci.stage-high' },
    ] as const;

    const topicPackIds = new Set(topicPacks.map((p) => p.id));
    const allStageQuestionIds = new Set<string>();

    for (let i = 0; i < expectedStages.length; i++) {
      const exp = expectedStages[i];
      const stagePack = SCIENCE_STAGE_PACKS[i];
      const studyGrade = SCIENCE_STUDY_GRADES[i];

      expect(stagePack.id).toBe(exp.id);
      expect(topicPackIds.has(stagePack.id)).toBe(false);
      expect(stagePack.questions.length).toBe(108);
      expect(stagePack.questions.length).toBeGreaterThanOrEqual(72);
      expect(stagePack.gradeRange).toBeTruthy();
      expect(stagePack.skillId).toBe(exp.skillId);
      expect(stagePack.unit).toBeTruthy();
      expect(stagePack.packGroup).toBe('stage');
      expect(stagePack.questions.every((q) => q.difficulty === exp.difficulty)).toBe(true);

      // StudyGrade 与 scienceStudyForPack 查找链路完整
      expect(studyGrade.pack.id).toBe(exp.id);
      expect(studyGrade.terms).toHaveLength(2);
      const termTotal = studyGrade.terms[0].pack.questions.length + studyGrade.terms[1].pack.questions.length;
      expect(termTotal).toBe(108);
      expect(scienceStudyForPack(stagePack.id)?.grade.pack.id).toBe(exp.id);
      expect(scienceStudyForPack(studyGrade.terms[0].pack.id)?.term?.pack.id).toBe(studyGrade.terms[0].pack.id);
      expect(scienceStudyForPack(studyGrade.terms[0].topics[0].pack.id)?.topic?.name).toBeTruthy();

      for (const q of stagePack.questions) {
        allStageQuestionIds.add(q.id);
      }
    }

    // 三套学段合集恰好无遗漏地覆盖全部 324 道科学题
    expect(allStageQuestionIds.size).toBe(324);
  });

  it('Q05：auditContent 审计 0 阻塞/标疑项，且题干/选项长度与唯一性全部达标', () => {
    const report = auditContent({
      choicePacks: topicPacks,
      englishLists: [],
      voiceClipKeys: new Set(),
      wordPicKeys: new Set(),
    });

    expect(report.totals.bySubject.science.packs).toBe(9);
    expect(report.totals.bySubject.science.questions).toBe(324);
    expect(report.issueCounts.duplicate_choice_id || 0).toBe(0);
    expect(report.issueCounts.bare_numeric_choice_id || 0).toBe(0);
    expect(report.issueCounts.duplicate_semantic || 0).toBe(0);
    expect(report.issueCounts.option_length_anomaly || 0).toBe(0);
    expect(report.issueCounts.explanation_missing || 0).toBe(0);
    expect(report.issueCounts.explanation_mismatch || 0).toBe(0);
    expect(report.issueCounts.absolute_wording || 0).toBe(0);
    expect(report.issueCounts.missing_skill_tag || 0).toBe(0);

    for (const pack of topicPacks) {
      for (const q of pack.questions) {
        const prompt = q.prompt.trim();
        const answer = q.answer.trim();
        expect(prompt.length, `${pack.id}#${q.id}`).toBeGreaterThan(0);
        expect(prompt.length, `${pack.id}#${q.id}`).toBeLessThanOrEqual(MAX_PROMPT_LEN);
        const opts = [answer, ...q.distractors.map((d) => d.trim())];
        expect(new Set(opts).size, `${pack.id}#${q.id}`).toBe(4);
        for (const opt of opts) {
          expect(opt.length, `${pack.id}#${q.id}`).toBeGreaterThan(0);
          expect(opt.length, `${pack.id}#${q.id}`).toBeLessThanOrEqual(MAX_OPTION_LEN);
        }
        expect((q.explanation || '').trim().length, `${pack.id}#${q.id}`).toBeGreaterThan(0);
      }
    }
  });

  it('Q05：全 324 题零 stem_char_leak 且清除道德常识送分题', () => {
    const contentLeaks: string[] = [];
    const rawLeaks: string[] = [];
    const bannedMoralPhrases = ['废电池', '扔进河里', '刷牙一直开着水', '拿零食当正餐', '对着同学大声打'];

    for (const pack of topicPacks) {
      for (const q of pack.questions) {
        const joined = [q.prompt, q.answer, ...q.distractors].join('|');
        for (const phrase of bannedMoralPhrases) {
          expect(joined.includes(phrase), `${pack.id}#${q.id} 含已淘汰道德送分表述「${phrase}」`).toBe(false);
        }

        // 1. 实词汉字检测
        const pContent = extractHanChars(q.prompt, true);
        const aContentShared = sharedCount(pContent, extractHanChars(q.answer, true));
        const dContentMax = Math.max(
          ...q.distractors.map((d) => sharedCount(pContent, extractHanChars(d, true))),
        );
        if (aContentShared >= 1 && dContentMax === 0) {
          contentLeaks.push(`${pack.id}#${q.id}: ${q.prompt} -> ${q.answer}`);
        }

        // 2. 严格全汉字检测（零停用词豁免）
        const pRaw = extractHanChars(q.prompt, false);
        const aRawShared = sharedCount(pRaw, extractHanChars(q.answer, false));
        const dRawMax = Math.max(
          ...q.distractors.map((d) => sharedCount(pRaw, extractHanChars(d, false))),
        );
        if (aRawShared >= 1 && dRawMax === 0) {
          rawLeaks.push(`${pack.id}#${q.id}: ${q.prompt} -> ${q.answer}`);
        }
      }
    }

    expect(contentLeaks).toEqual([]);
    expect(rawLeaks).toEqual([]);
  });
});
