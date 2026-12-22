import { readFileSync, writeFileSync } from 'node:fs';

const file = '项目计划.md';
let plan = readFileSync(file, 'utf8');
const stages = new Map();
const states = [
  ['已完成', '#088675'], ['待验收', '#f4a526'], ['进行中', '#4478d4'],
  ['待验证', '#9971ba'], ['未开发', '#bac6d4'],
];
let stage;
for (const line of plan.split('## 任务清单\n')[1].split('\n## 待定决策')[0].split('\n')) {
  const heading = line.match(/^### ([A-Z]) ·/);
  if (heading) stage = heading[1];
  if (/^### (深海奇兵|上古瑞兽)/.test(line)) stage = 'R';
  const task = line.match(/^- \[([ x])\]/);
  if (!task) continue;
  const row = stages.get(stage) ?? { id: stage, done: 0, total: 0, counts: states.map(() => 0) };
  row.total++;
  const index = task[1] === 'x' ? 0 : states.findIndex(([name], i) => i && line.trimEnd().endsWith('【' + name + '】'));
  if (index < 0) throw new Error('未标注进度状态 ' + line.slice(0, 24));
  row.counts[index]++;
  row.done = row.counts[0];
  stages.set(stage, row);
}
const rows = [...stages.values()];
const sum = key => rows.reduce((n, row) => n + row[key], 0);
const done = sum('done');
const total = sum('total');
plan = plan.replace(/任务清单共 \d+ 项，已勾选 \d+ 项/, `任务清单共 ${total} 项，已勾选 ${done} 项`);
for (const row of rows) {
  const line = plan.split('\n').find(s => s.startsWith(`| ${row.id} | `));
  row.name = line.split('|')[2].trim().split(/[（·]/)[0].trim();
  plan = plan.replace(line, line.replace(/\d+ \/ \d+/, `${row.done} / ${row.total}`));
}
const height = 260 + rows.length * 46;
const svg = [`<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="${height}" font-family="Noto Sans CJK SC, Microsoft YaHei, sans-serif">
<title>单词擂台 · 任务完成进度</title>
<rect width="100%" height="100%" fill="#f5f8fc"/>
<rect width="100%" height="146" fill="#102b43"/>`];
function label(x, y, content, size = 21, color = '#18354b', anchor = 'start') {
  svg.push(`<text x="${x}" y="${y}" font-size="${size}" fill="${color}" text-anchor="${anchor}">${String(content).replaceAll('&','&amp;').replaceAll('<','&lt;')}</text>`);
}
label(40, 56, '单词擂台   /   项目进度', 32, 'white');
label(40, 108, `已勾选  ${done}     ·     未勾选  ${total-done}     ·     共  ${total}  项`, 24, '#cbe5f4');
label(954, 100, (100*done/total).toFixed(1)+'%', 68, '#65e0c3', 'end');
states.forEach(([name, color], i) => {
  const x = 40 + i * 193;
  const count = rows.reduce((n, row) => n + row.counts[i], 0);
  svg.push(`<rect x="${x}" y="168" width="18" height="18" rx="4" fill="${color}"/>`);
  label(x+26, 184, name + ' ' + count, 20);
});
rows.forEach(({id,name,done,total,counts}, i) => {
  const y = 228 + i*46;
  label(40, y, id, 21, '#08786b');
  label(88, y, name);
  let x = 386;
  counts.forEach((count, j) => {
    if (!count) return;
    const width = 430 * count / total;
    svg.push(`<rect x="${x}" y="${y-21}" width="${width-1}" height="28" rx="4" fill="${states[j][1]}"/>`);
    label(x+width/2, y, count, 17, [1,4].includes(j) ? '#102b43' : 'white', 'middle');
    x += width;
  });
  label(954, y, `${done} / ${total}`, 21, undefined, 'end');
});
label(40,height-24,'色块数字为任务数，右侧为已完成 / 总数。待验证含试玩、实测与评估。',18,'#486279');
writeFileSync(file, plan);
writeFileSync('docs/img/plan-progress.svg', svg.join('\n')+'\n</svg>\n');
