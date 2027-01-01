// 内容质量自动审计与人工审核清单生成入口（N04）
// 用法：npm run content:audit [--out-docs docs] [--out-json _reports/content-audit.json]
import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const REPO_ROOT = resolve(fileURLToPath(new URL('../..', import.meta.url)));

function collectFileStemSet(dir, ext) {
  const out = new Set();
  if (!existsSync(dir)) return out;
  const walk = (cur) => {
    for (const entry of readdirSync(cur, { withFileTypes: true })) {
      const full = join(cur, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name.endsWith(ext)) out.add(entry.name.slice(0, -ext.length).toLowerCase());
    }
  };
  walk(dir);
  return out;
}

export async function runContentAudit(opts = {}) {
  const docsDir = resolve(opts.docsDir || join(REPO_ROOT, 'docs', 'acceptance'));
  const jsonPath = resolve(opts.jsonPath || join(REPO_ROOT, '_reports', 'content-audit.json'));
  const writeFiles = opts.writeFiles !== false;

  const server = await createServer({
    root: REPO_ROOT,
    server: { middlewareMode: true },
    appType: 'custom',
    logLevel: 'silent',
  });
  try {
    const [
      { CHOICE_PACKS, studyForPack },
      { SAMPLE_LISTS },
      { ENGLISH_GRADE_LISTS },
      { CAMBRIDGE_LEVELS, cambridgeLevelToWordList },
      { auditContent, renderAuditMarkdown, renderReviewChecklistCsv },
    ] = await Promise.all([
      server.ssrLoadModule('/src/data/choice-packs.ts'),
      server.ssrLoadModule('/src/data/samples.ts'),
      server.ssrLoadModule('/src/data/english-grades.ts'),
      server.ssrLoadModule('/src/data/cambridge.ts'),
      server.ssrLoadModule('/scripts/content/audit-lib.ts'),
    ]);

    const choicePacks = [];
    const studyMetaByPackId = new Map();
    for (const subject of Object.keys(CHOICE_PACKS)) {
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

    const englishLists = [...SAMPLE_LISTS, ...ENGLISH_GRADE_LISTS];
    const cambridgeLists = CAMBRIDGE_LEVELS.map((lv) => cambridgeLevelToWordList(lv, false));
    const voiceClipKeys = collectFileStemSet(join(REPO_ROOT, 'src', 'assets', 'voice'), '.mp3');
    const wordPicKeys = collectFileStemSet(join(REPO_ROOT, 'src', 'assets', 'word-pics'), '.webp');

    const report = auditContent({
      choicePacks,
      englishLists,
      cambridgeLists,
      voiceClipKeys,
      wordPicKeys,
      studyMetaByPackId,
    });

    if (writeFiles) {
      mkdirSync(docsDir, { recursive: true });
      mkdirSync(resolve(jsonPath, '..'), { recursive: true });
      const mdPath = join(docsDir, 'content-audit-report.md');
      const csvPath = join(docsDir, 'content-review-checklist.csv');
      writeFileSync(mdPath, renderAuditMarkdown(report), 'utf8');
      writeFileSync(csvPath, renderReviewChecklistCsv(report.reviewChecklist), 'utf8');
      writeFileSync(jsonPath, JSON.stringify(report, null, 2) + '\n', 'utf8');
      return { report, mdPath, csvPath, jsonPath };
    }
    return { report };
  } finally {
    await server.close();
  }
}

async function main() {
  const args = process.argv.slice(2);
  let docsDir = join(REPO_ROOT, 'docs', 'acceptance');
  let jsonPath = join(REPO_ROOT, '_reports', 'content-audit.json');
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--out-docs' && args[i + 1]) docsDir = args[++i];
    else if (args[i] === '--out-json' && args[i + 1]) jsonPath = args[++i];
  }
  const { report, mdPath, csvPath, jsonPath: outJson } = await runContentAudit({ docsDir, jsonPath });
  const t = report.totals;
  console.log(
    `内容审计完成：四选一 ${t.choiceQuestions} 题（数学 ${t.bySubject.math.questions} / 语文 ${t.bySubject.chinese.questions} / 科学 ${t.bySubject.science.questions}），英语核心 ${t.englishUniqueWords} 去重词（含剑桥共 ${t.allEnglishUniqueWords} 词）`,
  );
  console.log(
    `数学反算：通过 ${report.mathReverse.verified}/${report.mathReverse.total}，不一致 ${report.mathReverse.mismatched}，未解析 ${report.mathReverse.unparsed}`,
  );
  console.log(`问题汇总：${JSON.stringify(report.issueCounts)}`);
  console.log(`已输出：\n  - ${mdPath}\n  - ${csvPath}（${report.reviewChecklist.length} 题待双人抽检）\n  - ${outJson}`);
  const blockingErrors = report.issues.filter((i) => i.severity === 'error');
  if (blockingErrors.length > 0) {
    console.error(`发现 ${blockingErrors.length} 条阻塞级内容错误，请先修复！`);
    process.exit(1);
  }
}

if (process.argv[1] && resolve(process.argv[1]) === __filename) {
  main().catch((err) => {
    console.error('内容审计失败:', err);
    process.exit(1);
  });
}
