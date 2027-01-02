import { describe, expect, it } from 'vitest';
import { CHOICE_PACKS } from '../src/data/choice-packs';
import { clockHourAngle, clockMinuteAngle, clockSecondAngle, formatClockTime, reverseClockFromAngles } from '../src/core/questions/clock';
import { CLOCK_ERROR_LABELS, CLOCK_PACK_ID, CLOCK_SKILL_LABELS } from '../src/data/clock-questions';
import { parseChoicePackText } from '../src/core/questions/choice-pack';
import { importListsJson } from '../src/core/platform/storage';
import { importWordText, parseWordText, validateForBattle } from '../src/core/questions/wordlist';
import type { ChoicePack, ChoiceSubject } from '../src/core/types';
import txtRaw from '../templates/英语词表模板.txt?raw';
import csvRaw from '../templates/英语词表模板.csv?raw';
import jsonRaw from '../templates/英语词表模板.json?raw';
import tsvRaw from '../templates/四选一题包模板.tsv?raw';

const MAX_PROMPT_LEN = 48;
const MAX_OPTION_LEN = 20;

function allBuiltinChoicePacks(): ChoicePack[] {
  const out: ChoicePack[] = [];
  const subjects = Object.keys(CHOICE_PACKS) as ChoiceSubject[];
  for (let i = 0; i < subjects.length; i++) {
    const entry = CHOICE_PACKS[subjects[i]];
    out.push(entry.pack);
    if (entry.additionalPacks) {
      for (let j = 0; j < entry.additionalPacks.length; j++) {
        out.push(entry.additionalPacks[j]);
      }
    }
  }
  return out;
}

describe('多学科题库自动校验（F07）', () => {
  const packs = allBuiltinChoicePacks();

  it('科学内置题库达到 ≥ 200 题且覆盖全部难度档位', () => {
    const sciencePacks = packs.filter((p) => p.subject === 'science');
    const total = sciencePacks.reduce((sum, p) => sum + p.questions.length, 0);
    expect(total).toBeGreaterThanOrEqual(200);
    for (const p of sciencePacks) {
      const diffs = new Set(p.questions.map((q) => q.difficulty));
      expect(diffs.has('basic'), p.name).toBe(true);
      expect(diffs.has('intermediate'), p.name).toBe(true);
      expect(diffs.has('challenge'), p.name).toBe(true);
    }
  });

  it('语文内置题库达到 ≥ 1,500 题', () => {
    const chinesePacks = packs.filter((p) => p.subject === 'chinese');
    const total = chinesePacks.reduce((sum, p) => sum + p.questions.length, 0);
    expect(total).toBeGreaterThanOrEqual(1500);
  });

  it('全部内置四选一题包：ID 全局唯一且禁止裸数字、四选项不重复、长度适合大屏', () => {
    const packIds = new Set<string>();
    const globalQIds = new Map<string, string>();
    for (const pack of packs) {
      expect(packIds.has(pack.id), `重复题包 ID: ${pack.id}`).toBe(false);
      packIds.add(pack.id);
      expect(pack.questions.length, pack.name).toBeGreaterThanOrEqual(4);

      const qIds = new Set<string>();
      for (const q of pack.questions) {
        expect(/^\d+$/.test(q.id), `${pack.id} 禁止裸数字题号 ${q.id}`).toBe(false);
        expect(qIds.has(q.id), `${pack.id} 重复题号 ${q.id}`).toBe(false);
        expect(globalQIds.has(q.id), `跨包重复题号 ${q.id}（已存在于 ${globalQIds.get(q.id)}，又出现于 ${pack.id}）`).toBe(false);
        qIds.add(q.id);
        globalQIds.set(q.id, pack.id);

        const prompt = q.prompt.trim();
        const answer = q.answer.trim();
        expect(prompt.length, `${pack.id}#${q.id} 题干为空`).toBeGreaterThan(0);
        expect(prompt.length, `${pack.id}#${q.id} 题干过长: ${prompt}`).toBeLessThanOrEqual(MAX_PROMPT_LEN);
        expect(answer.length, `${pack.id}#${q.id} 答案为空`).toBeGreaterThan(0);
        expect(q.distractors, `${pack.id}#${q.id} 干扰项数量不为 3`).toHaveLength(3);

        const opts = [answer, ...q.distractors.map((d) => d.trim())];
        expect(new Set(opts).size, `${pack.id}#${q.id} 选项存在重复: ${opts.join('/')}`).toBe(4);
        for (const opt of opts) {
          expect(opt.length, `${pack.id}#${q.id} 选项为空`).toBeGreaterThan(0);
          expect(opt.length, `${pack.id}#${q.id} 选项过长: ${opt}`).toBeLessThanOrEqual(MAX_OPTION_LEN);
        }

        // 认识钟表题：结构化钟面数据反算答案、错因码与干扰项一一对应
        if (q.clock) {
          expect(pack.subject, `${pack.id}#${q.id} 钟表题必须属于数学`).toBe('math');
          expect(Object.keys(CLOCK_SKILL_LABELS)).toContain(q.clock.skill);
          expect(q.clock.kinds, `${pack.id}#${q.id} 错因码数量`).toHaveLength(3);
          for (const kind of q.clock.kinds) expect(Object.keys(CLOCK_ERROR_LABELS), `${pack.id}#${q.id} 未知错因码 ${kind}`).toContain(kind);
          if (q.clock.optionFaces) {
            // T06 看时间选钟面：四个选项均有钟面，且恰好一个与题面时间一致
            expect(q.clock.skill, `${pack.id}#${q.id}`).toBe('pick-clock');
            expect(q.clock.faces, `${pack.id}#${q.id}`).toHaveLength(0);
            expect(Object.keys(q.clock.optionFaces)).toHaveLength(4);
            const promptTime = q.prompt.match(/「([^」]+)」/)?.[1];
            expect(promptTime, `${pack.id}#${q.id} 缺少题面目标时刻`).toBeTruthy();
            let hitCount = 0;
            for (const opt of opts) {
              const face = q.clock.optionFaces[opt];
              expect(face, `${pack.id}#${q.id} 缺少选项钟面 ${opt}`).toBeDefined();
              expect(Number.isInteger(face.hour) && face.hour >= 1 && face.hour <= 12, `${pack.id}#${q.id} hour=${face.hour}`).toBe(true);
              expect(Number.isInteger(face.minute) && face.minute >= 0 && face.minute <= 59, `${pack.id}#${q.id} minute=${face.minute}`).toBe(true);
              const reversed = reverseClockFromAngles(clockHourAngle(face.hour, face.minute, Boolean(face.snapHour)), clockMinuteAngle(face.minute));
              if (reversed && formatClockTime(reversed.hour, reversed.minute) === promptTime) {
                hitCount += 1;
                expect(opt, `${pack.id}#${q.id} 匹配钟面必须是正确答案`).toBe(answer);
              }
            }
            expect(hitCount, `${pack.id}#${q.id} 必须恰好有一个钟面与题面一致`).toBe(1);
          } else if (q.clock.faces.length === 0) {
            // 文字题（认针与生活 / 时分秒 / 24 时）不渲染钟面
            expect(['hand-identify', 'minute-second', 'ampm'], `${pack.id}#${q.id}`).toContain(q.clock.skill);
          } else {
            for (const face of q.clock.faces) {
              expect(Number.isInteger(face.hour) && face.hour >= 1 && face.hour <= 12, `${pack.id}#${q.id} hour=${face.hour}`).toBe(true);
              expect(Number.isInteger(face.minute) && face.minute >= 0 && face.minute <= 59, `${pack.id}#${q.id} minute=${face.minute}`).toBe(true);
            }
            if (q.clock.skill === 'elapsed') {
              expect(q.clock.faces).toHaveLength(2);
              expect(q.clock.faces[0].caption).toBeTruthy();
              expect(q.clock.faces[1].caption).toBeTruthy();
              const start = q.clock.faces[0].hour * 60 + q.clock.faces[0].minute;
              const end = q.clock.faces[1].hour * 60 + q.clock.faces[1].minute;
              expect(answer).toBe(`${end - start}分钟`);
            } else {
              expect(q.clock.faces).toHaveLength(1);
              const face = q.clock.faces[0];
              const reversed = reverseClockFromAngles(
                clockHourAngle(face.hour, face.minute),
                clockMinuteAngle(face.minute),
                face.second !== undefined ? clockSecondAngle(face.second) : undefined,
              );
              expect(reversed, `${pack.id}#${q.id} 角度反算失败`).toEqual({
                hour: face.hour,
                minute: face.minute,
                ...(face.second !== undefined ? { second: face.second } : {}),
              });
              expect(answer).toBe(formatClockTime(face.hour, face.minute, face.second));
            }
          }
        } else if (pack.id === CLOCK_PACK_ID) {
          throw new Error(`${pack.id}#${q.id} 钟表专题题缺少 clock 字段`);
        }
      }
    }
  });

  it('templates/ 示例模板文件均可无错解析并满足开战条件', () => {
    const txtParsed = parseWordText(importWordText(txtRaw, 'txt'));
    expect(txtParsed.errors).toEqual([]);
    expect(txtParsed.duplicates).toEqual([]);
    expect(validateForBattle(txtParsed.words)).toBeNull();

    const csvParsed = parseWordText(importWordText(csvRaw, 'csv'));
    expect(csvParsed.errors).toEqual([]);
    expect(csvParsed.duplicates).toEqual([]);
    expect(validateForBattle(csvParsed.words)).toBeNull();

    const jsonRes = importListsJson(jsonRaw);
    expect(jsonRes.error).toBeNull();
    expect(jsonRes.added).toBe(2);
    expect(jsonRes.skipped).toBe(0);

    const tsvParsed = parseChoicePackText(tsvRaw);
    expect(tsvParsed.errors).toEqual([]);
    expect(tsvParsed.entries.length).toBeGreaterThanOrEqual(4);
    for (const q of tsvParsed.entries) {
      expect(q.prompt.length).toBeLessThanOrEqual(MAX_PROMPT_LEN);
      expect(q.answer.length).toBeLessThanOrEqual(MAX_OPTION_LEN);
      for (const d of q.distractors) expect(d.length).toBeLessThanOrEqual(MAX_OPTION_LEN);
    }
  });
});
