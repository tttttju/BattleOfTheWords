import type { AppContext } from '../../app';
import { loadMatchLogs, type MatchLog } from '../../core/analytics/match-log';
import { loadMastery } from '../../core/learning/mastery';
import { h, onTap } from '../common/dom';

const P1_COLOR = '#5aa9ff';
const P2_COLOR = '#ff7a6b';
const SVG_NS = 'http://www.w3.org/2000/svg';

function fmtDate(ts: number): string {
  const d = new Date(ts);
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${m}-${day} ${hh}:${mm}`;
}

function modeLabel(mode: string): string {
  if (mode === 'coop') return '合作';
  if (mode === 'dragon') return '巨龙';
  if (mode === 'forest') return '远征';
  if (mode === 'daily') return '每日修炼';
  if (mode === 'review') return '复习';
  return '对战';
}

function svgEl(tag: string, attrs: Record<string, string | number>): SVGElement {
  const el = document.createElementNS(SVG_NS, tag);
  const keys = Object.keys(attrs);
  for (let i = 0; i < keys.length; i++) el.setAttribute(keys[i], String(attrs[keys[i]]));
  return el;
}

function buildHpChart(match: MatchLog): HTMLElement {
  const samples = match.hp || [];
  if (samples.length < 2) {
    return h('div', { class: 'qi-empty' }, '本局没有足够的血量采样（需超过 5 秒）。');
  }
  const W = 1040;
  const H = 280;
  const left = 56;
  const right = 18;
  const top = 16;
  const bottom = 34;
  const chartW = W - left - right;
  const chartH = H - top - bottom;
  let maxHp = 1;
  for (let i = 0; i < samples.length; i++) {
    maxHp = Math.max(maxHp, samples[i][1], samples[i][2]);
  }
  const svg = svgEl('svg', { viewBox: `0 0 ${W} ${H}`, class: 'qi-svg', role: 'img', 'aria-label': '本局血量曲线' });
  for (let g = 0; g <= 4; g++) {
    const y = top + chartH * (g / 4);
    const val = Math.round(maxHp * (1 - g / 4));
    svg.appendChild(svgEl('line', { x1: left, y1: y, x2: W - right, y2: y, stroke: 'rgba(255,255,255,0.14)', 'stroke-width': 1 }));
    const label = svgEl('text', { x: left - 10, y: y + 6, fill: 'rgba(255,255,255,0.65)', 'font-size': 18, 'text-anchor': 'end' });
    label.textContent = String(val);
    svg.appendChild(label);
  }
  const maxT = Math.max(1, samples[samples.length - 1][0]);
  const xOf = (i: number) => left + (samples.length === 1 ? chartW / 2 : chartW * (i / (samples.length - 1)));
  const yOf = (hp: number) => top + chartH * (1 - Math.max(0, Math.min(maxHp, hp)) / maxHp);
  const series: [number, string][] = [[1, P1_COLOR], [2, P2_COLOR]];
  for (let s = 0; s < series.length; s++) {
    const idx = series[s][0];
    const points = samples.map((sample, i) => `${xOf(i).toFixed(1)},${yOf(sample[idx]).toFixed(1)}`).join(' ');
    svg.appendChild(svgEl('polyline', { points, fill: 'none', stroke: series[s][1], 'stroke-width': 4, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }));
    for (let i = 0; i < samples.length; i++) {
      svg.appendChild(svgEl('circle', { cx: xOf(i).toFixed(1), cy: yOf(samples[i][idx]).toFixed(1), r: 4, fill: series[s][1] }));
    }
  }
  const t0 = svgEl('text', { x: left, y: H - 8, fill: 'rgba(255,255,255,0.65)', 'font-size': 18 });
  t0.textContent = '0 秒';
  svg.appendChild(t0);
  const t1 = svgEl('text', { x: W - right, y: H - 8, fill: 'rgba(255,255,255,0.65)', 'font-size': 18, 'text-anchor': 'end' });
  t1.textContent = maxT + ' 秒';
  svg.appendChild(t1);
  const wrap = h('div', { class: 'qi-chart' }, svg as unknown as HTMLElement);
  wrap.appendChild(
    h('div', { class: 'qi-legend' },
      h('span', null, h('i', { class: 'qi-dot', style: { background: P1_COLOR } }), 'P1'),
      h('span', null, h('i', { class: 'qi-dot', style: { background: P2_COLOR } }), 'P2'),
      h('span', { class: 'dim' }, `共 ${samples.length} 个采样点 · 每 5 秒`),
    ),
  );
  return wrap;
}

function masteryLabels(): Record<string, string> {
  const labels: Record<string, string> = {};
  try {
    const store = loadMastery();
    const names = Object.keys(store.players);
    for (let i = 0; i < names.length; i++) {
      const items = store.players[names[i]]?.items || {};
      const keys = Object.keys(items);
      for (let j = 0; j < keys.length; j++) {
        const item = items[keys[j]];
        if (!item) continue;
        if (item.e && item.e.prompt) labels[keys[j]] = item.e.prompt;
        else if (item.en) labels[keys[j]] = item.en + (item.zh ? ' · ' + item.zh : '');
      }
    }
  } catch {
    // 标签缺失时退回 key 文本
  }
  return labels;
}

function buildDifficultyTable(matches: readonly MatchLog[], labels: Record<string, string>): HTMLElement {
  const map: Record<string, { key: string; n: number; correct: number; rtSum: number; rtN: number }> = {};
  for (let i = 0; i < matches.length; i++) {
    const answers = matches[i].answers;
    if (!Array.isArray(answers)) continue;
    for (let j = 0; j < answers.length; j++) {
      const a = answers[j];
      if (!Array.isArray(a) || a.length < 10) continue;
      const key = String(a[2] || '');
      if (!key) continue;
      if (!map[key]) map[key] = { key, n: 0, correct: 0, rtSum: 0, rtN: 0 };
      const row = map[key];
      row.n += 1;
      if (a[5] === 0) row.correct += 1;
      if (a[5] === 0 || a[5] === 1) {
        row.rtSum += Number(a[4]) || 0;
        row.rtN += 1;
      }
    }
  }
  const list = Object.keys(map).map(k => map[k]).sort((a, b) => {
    const aa = a.n ? a.correct / a.n : 1;
    const bb = b.n ? b.correct / b.n : 1;
    return aa - bb || b.n - a.n;
  }).slice(0, 12);
  if (!list.length) return h('div', { class: 'qi-empty' }, '还没有逐题记录，打完一局正式对战后会显示在这里。');
  const tbody = h('tbody');
  for (let i = 0; i < list.length; i++) {
    const r = list[i];
    const fallback = r.key.indexOf('w:') === 0 ? r.key.slice(2) : r.key.indexOf('c:') === 0 ? r.key.slice(2) : r.key;
    const label = labels[r.key] || fallback;
    const acc = r.n ? Math.round((r.correct / r.n) * 100) + '%' : '—';
    const rt = r.rtN ? Math.round(r.rtSum / r.rtN) + ' ms' : '—';
    tbody.appendChild(
      h('tr', null,
        h('td', null, String(i + 1) + '. ' + label),
        h('td', null, String(r.n)),
        h('td', null, acc),
        h('td', null, rt),
      ),
    );
  }
  return h(
    'table',
    { class: 'qi-table' },
    h('thead', null, h('tr', null, h('th', null, '题目（越低越难）'), h('th', null, '作答'), h('th', null, '正确率'), h('th', null, '平均反应时'))),
    tbody,
  );
}

export function openInsightsModal(root: HTMLElement, ctx: AppContext): () => void {
  const old = root.querySelector('.qi-mask');
  if (old && old.parentNode) old.parentNode.removeChild(old);

  const mask = h('div', { class: 'modal-mask sc-parent-mask qi-mask', role: 'dialog', 'aria-modal': 'true', 'aria-label': '血量曲线与题目难度榜' });
  const modal = h('div', { class: 'modal sc-parent-modal qi-modal' });
  const remove = () => {
    if (mask.parentNode) mask.parentNode.removeChild(mask);
  };
  const closeBtn = h('button', { class: 'btn btn-ghost', type: 'button' }, '关闭');
  onTap(closeBtn, () => { ctx.audio.play('tap'); remove(); });
  modal.appendChild(h('div', { class: 'qi-head' }, h('h2', { class: 'cn-strong' }, '血量曲线与题目难度榜'), closeBtn));
  const content = h('div', null, h('div', { class: 'qi-empty' }, '正在读取本机对局明细…'));
  modal.appendChild(content);
  mask.appendChild(modal);
  root.appendChild(mask);

  void loadMatchLogs().then(allMatches => {
    if (!mask.isConnected) return;
    content.textContent = '';
    const matches = allMatches.filter(m => !(m.cfg && m.cfg.trial));
    const hpMatches = matches.filter(m => Array.isArray(m.hp) && m.hp.length >= 2).sort((a, b) => b.at - a.at).slice(0, 6);
    let selected = hpMatches[0] as MatchLog | undefined;
    const chartBox = h('div', null);
    const renderChart = () => {
      chartBox.textContent = '';
      if (!selected) {
        chartBox.appendChild(h('div', { class: 'qi-empty' }, '还没有血量采样，完成一局超过 5 秒的对战后即可查看。'));
        return;
      }
      const end = selected.end;
      const detail = `最近一局：${fmtDate(selected.at)} · ${modeLabel(selected.cfg.mode)} · ${Math.round(end.ms / 1000)} 秒` +
        (end.winner !== null && end.winner !== undefined ? ' · 胜者 P' + (end.winner + 1) : '') +
        (end.sudden ? ' · 进入决胜时刻' : '') + (end.comeback ? ' · 翻盘' : '');
      chartBox.appendChild(h('div', { class: 'sc-parent-modal-msg dim' }, detail));
      chartBox.appendChild(buildHpChart(selected));
    };
    content.appendChild(h('div', { class: 'qi-section' }, h('h3', { class: 'cn-strong' }, '最近对局血量曲线')));
    if (hpMatches.length) {
      const chooser = h('div', { class: 'sc-parent-modal-actions' });
      for (let i = 0; i < hpMatches.length; i++) {
        const m = hpMatches[i];
        const btn = h('button', { class: 'btn btn-ghost', type: 'button' }, `${fmtDate(m.at)} · ${modeLabel(m.cfg.mode)}`);
        onTap(btn, () => {
          ctx.audio.play('tap');
          selected = m;
          renderChart();
        });
        chooser.appendChild(btn);
      }
      content.appendChild(chooser);
    }
    content.appendChild(chartBox);
    renderChart();

    content.appendChild(h('div', { class: 'qi-section' }, h('h3', { class: 'cn-strong' }, '题目难度榜（最近全部对局）')));
    content.appendChild(buildDifficultyTable(matches, masteryLabels()));
  }, () => {
    if (!mask.isConnected) return;
    content.textContent = '';
    content.appendChild(h('div', { class: 'qi-empty' }, '读取对局明细失败，请稍后重试。'));
  });

  onTap(mask, e => {
    if (e.target === mask) remove();
  });
  return remove;
}
