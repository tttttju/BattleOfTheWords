// 教师成绩表：唯一带真实姓名的导出，按 玩家 × 题包 汇总局数、正确率、反应时与错题。
import { loadCurrentUser } from '../platform/user';
import { loadMatchLogs, packIdFor, type MatchLog } from './match-log';
import { loadMastery, MASTERED_BOX } from '../learning/mastery';
import { loadLists, loadRoster, loadSettings } from '../platform/storage';
import { choicePackById, choicePacksForSubject } from '../../data/choice-packs';
import { CHOICE_SUBJECTS } from '../types';
import { ensureInstall, pidForName } from './install';
import { buildZip } from '../platform/zip';

export interface TeacherCsvResult {
  csv: string;
  rows: number;
  names: string[];
  filename: string;
  zipFilename: string;
  zipBytes: Uint8Array;
}

const CSV_HEADER = ['学生姓名', '词表/题库', '练习局数', '答题数', '正确率', '平均用时(秒)', '新掌握数', '待复习数', '常错题'];

interface Row {
  name: string;
  pack: string;
  games: number;
  answered: number;
  correct: number;
  rtSum: number;
  rtCount: number;
  newMastered: number;
  due: number;
  missed: Record<string, number>;
}

function csvCell(value: string): string {
  if (/[",\n\r]/.test(value)) return '"' + value.replace(/"/g, '""') + '"';
  return value;
}

function dateLabel(now: number): string {
  const d = new Date(now);
  const m = d.getMonth() + 1;
  const day = d.getDate();
  return d.getFullYear() + '-' + (m < 10 ? '0' : '') + m + '-' + (day < 10 ? '0' : '') + day;
}

function cutoffMs(now: number, days: number): number | null {
  if (!days || days < 1) return null;
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - (days - 1));
  return d.getTime();
}

function answerBox(row: readonly any[]): number {
  return row.length >= 11 ? row[8] : row[7];
}

/** 从当前名单、设置和掌握度档案收集已知姓名，并映射到本机 pid。 */
function knownNames(now: number): { nameByPid: Record<string, string>; pids: Record<string, string> } {
  const install = ensureInstall(now);
  const names = new Set<string>();
  try {
    const roster = loadRoster();
    for (let i = 0; i < roster.length; i++) {
      const n = (roster[i] || '').trim();
      if (n) names.add(n);
    }
  } catch {
    // ignore
  }
  try {
    const settings = loadSettings();
    const p1 = (settings.names?.p1 || '').trim();
    const p2 = (settings.names?.p2 || '').trim();
    if (p1) names.add(p1);
    if (p2) names.add(p2);
  } catch {
    // ignore
  }
  try {
    const user = loadCurrentUser();
    if (user && !user.guest && user.name.trim()) names.add(user.name.trim());
  } catch {
    // ignore
  }
  try {
    const mastery = loadMastery();
    const keys = Object.keys(mastery.players);
    for (let i = 0; i < keys.length; i++) {
      const n = keys[i].trim();
      if (n) names.add(n);
    }
  } catch {
    // ignore
  }
  const nameByPid: Record<string, string> = {};
  const pids: Record<string, string> = {};
  const list = Array.from(names);
  for (let i = 0; i < list.length; i++) {
    const pid = pidForName(list[i], install);
    nameByPid[pid] = list[i];
    pids[list[i]] = pid;
  }
  return { nameByPid, pids };
}

function buildPackLabelMap(): Record<string, string> {
  const map: Record<string, string> = {};
  try {
    const lists = loadLists();
    for (let i = 0; i < lists.length; i++) {
      map[lists[i].id] = lists[i].name;
      map[packIdFor(lists[i].id)] = lists[i].name;
    }
  } catch {
    // ignore
  }
  try {
    for (let s = 0; s < CHOICE_SUBJECTS.length; s++) {
      const packs = choicePacksForSubject(CHOICE_SUBJECTS[s]);
      for (let i = 0; i < packs.length; i++) {
        map[packs[i].id] = packs[i].name;
        map[packIdFor(packs[i].id)] = packs[i].name;
      }
    }
  } catch {
    // ignore
  }
  return map;
}

function formatPackLabel(rawPacks: readonly string[] | undefined, packLabels?: Record<string, string>): string {
  if (!rawPacks || !rawPacks.length) return '未命名';
  const names: string[] = [];
  for (let i = 0; i < rawPacks.length; i++) {
    const id = rawPacks[i];
    if (packLabels && packLabels[id]) {
      names.push(packLabels[id]);
    } else {
      const cp = choicePackById(id);
      if (cp) names.push(cp.name);
      else if (id.indexOf('h:') === 0) names.push('自建词表/题库');
      else names.push(id);
    }
  }
  return names.join(' + ');
}

function buildQuestionLabels(mastery: ReturnType<typeof loadMastery>): Record<string, string> {
  const labels: Record<string, string> = {};
  const playerNames = Object.keys(mastery.players || {});
  for (let i = 0; i < playerNames.length; i++) {
    const items = mastery.players[playerNames[i]]?.items || {};
    const keys = Object.keys(items);
    for (let j = 0; j < keys.length; j++) {
      const item = items[keys[j]];
      if (!item) continue;
      if (item.e && item.e.prompt) labels[keys[j]] = item.e.prompt;
      else if (item.en) labels[keys[j]] = item.en;
    }
  }
  return labels;
}

function formatQuestionKey(key: string, qLabels: Record<string, string>): string {
  if (qLabels[key]) return qLabels[key];
  if (key.indexOf('w:') === 0 || key.indexOf('c:') === 0) return key.slice(2);
  return key;
}

function rowsToCsv(list: Row[], qLabels: Record<string, string>): string {
  const lines = [CSV_HEADER.map(csvCell).join(',')];
  for (let i = 0; i < list.length; i++) {
    const r = list[i];
    const accuracy = r.answered > 0 ? Math.round((r.correct / r.answered) * 1000) / 10 + '%' : '';
    const avgRt = r.rtCount > 0 ? (r.rtSum / r.rtCount / 1000).toFixed(1) : '';
    const missed = Object.keys(r.missed)
      .map(key => ({ key, n: r.missed[key] }))
      .sort((a, b) => b.n - a.n || (a.key < b.key ? -1 : 1))
      .slice(0, 3)
      .map(m => formatQuestionKey(m.key, qLabels) + '×' + m.n)
      .join('; ');
    const cells = [
      r.name, r.pack, String(r.games), String(r.answered), accuracy, avgRt,
      String(r.newMastered), String(r.due), missed,
    ];
    lines.push(cells.map(csvCell).join(','));
  }
  return '\uFEFF' + lines.join('\r\n') + '\r\n';
}

export function buildTeacherCsvData(input: {
  now: number;
  days: number;
  matches: readonly MatchLog[];
  mastery: ReturnType<typeof loadMastery>;
  nameByPid: Record<string, string>;
  pids: Record<string, string>;
  packLabels?: Record<string, string>;
}): { csv: string; rows: number; names: string[]; byPack: { pack: string; csv: string }[] } {
  const cut = cutoffMs(input.now, input.days);
  const rows: Record<string, Row> = {};
  const keyToPack: Record<string, string> = {};
  const namesSeen = new Set<string>();
  const qLabels = buildQuestionLabels(input.mastery);

  for (let i = 0; i < input.matches.length; i++) {
    const m = input.matches[i];
    if (cut !== null && m.at < cut) continue;
    if (m.cfg && m.cfg.trial) continue;
    const pack = formatPackLabel(m.cfg.packs, input.packLabels);
    const answers = Array.isArray(m.answers) ? m.answers : [];
    const sides: { side: number; name: string }[] = [];
    for (let side = 0; side < 2; side++) {
      const ref = m.players[side];
      if (!ref) continue;
      if (ref.guest) continue;
      if (m.cfg && m.cfg.ai && side === 1) continue;
      const name = input.nameByPid[ref.pid];
      if (!name) continue;
      sides.push({ side, name });
    }
    if (!sides.length) continue;
    for (let j = 0; j < answers.length; j++) {
      const key = String(answers[j][2] || '');
      if (key) keyToPack[key] = pack;
    }
    for (let si = 0; si < sides.length; si++) {
      const side = sides[si].side;
      const name = sides[si].name;
      const id = name + '\u0000' + pack;
      let row = rows[id];
      if (!row) {
        row = { name, pack, games: 0, answered: 0, correct: 0, rtSum: 0, rtCount: 0, newMastered: 0, due: 0, missed: {} };
        rows[id] = row;
      }
      namesSeen.add(name);
      row.games += 1;
      for (let j = 0; j < answers.length; j++) {
        const a = answers[j];
        if (a[1] !== side) continue;
        const res = a[5];
        const key = String(a[2] || '');
        const rt = Number(a[4]) || 0;
        const box = answerBox(a);
        row.answered += 1;
        if (res === 0) row.correct += 1;
        if (res === 0 || res === 1) {
          row.rtSum += Math.max(0, rt);
          row.rtCount += 1;
        }
        if (res === 0 && box === MASTERED_BOX - 1) row.newMastered += 1;
        if (res !== 0 && key) row.missed[key] = (row.missed[key] || 0) + 1;
      }
    }
  }

  // 待复习数：按当前掌握度档案里到期且归属到该题包的题数统计。
  const nameList = Object.keys(input.pids);
  for (let i = 0; i < nameList.length; i++) {
    const name = nameList[i];
    const profile = input.mastery.players[name];
    if (!profile) continue;
    const keys = Object.keys(profile.items);
    for (let j = 0; j < keys.length; j++) {
      const item = profile.items[keys[j]];
      if (!item || item.d > input.now) continue;
      const pack = keyToPack[keys[j]];
      if (!pack) continue;
      const id = name + '\u0000' + pack;
      if (rows[id]) rows[id].due += 1;
    }
  }

  const list = Object.keys(rows).map(k => rows[k]);
  list.sort((a, b) => (a.name === b.name ? (a.pack < b.pack ? -1 : a.pack > b.pack ? 1 : 0) : (a.name < b.name ? -1 : 1)));
  const packNames: string[] = [];
  for (let i = 0; i < list.length; i++) {
    if (packNames.indexOf(list[i].pack) < 0) packNames.push(list[i].pack);
  }
  const byPack = packNames.map(pack => ({
    pack,
    csv: rowsToCsv(list.filter(r => r.pack === pack), qLabels),
  }));
  return { csv: rowsToCsv(list, qLabels), rows: list.length, names: Array.from(namesSeen).sort(), byPack };
}

function safePackName(pack: string, index: number): string {
  const clean = pack.replace(/[\\/:*?"<>|\s]+/g, '_').slice(0, 40) || '其他';
  return `题库-${index + 1}-${clean}.csv`;
}

export async function buildTeacherCsv(now = Date.now(), days = 0): Promise<TeacherCsvResult> {
  const matches = await loadMatchLogs();
  const mastery = loadMastery();
  const { nameByPid, pids } = knownNames(now);
  const built = buildTeacherCsvData({ now, days, matches, mastery, nameByPid, pids, packLabels: buildPackLabelMap() });
  const date = dateLabel(now);
  const filename = `星火学院-教师成绩表-${date}.csv`;
  const zipFilename = `星火学院-教师成绩表-${date}.zip`;
  const entries = [{ name: '成绩汇总.csv', data: built.csv }];
  for (let i = 0; i < built.byPack.length; i++) {
    entries.push({ name: safePackName(built.byPack[i].pack, i), data: built.byPack[i].csv });
  }
  const zipBytes = buildZip(entries, new Date(now));
  return { csv: built.csv, rows: built.rows, names: built.names, filename, zipFilename, zipBytes };
}
