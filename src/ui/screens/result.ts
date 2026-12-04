import { nextChallenge, winningStreak } from '../../core/roster';
import { rosterButton, selectPlayer } from './roster';
import type { MountFn } from '../../app';
import { canSpeak, speakEnglish, stopSpeaking } from '../../audio/speech';
import { characterFor } from '../../characters';
import { DEFAULT_CONFIG, type BattleParams, type PlayerId, type ResultParams } from '../../core/types';
import { pickPlayerBadge } from '../../core/badges';
import { QuestionDeck } from '../../core/questions';
import { buildReviewList } from '../../core/wordlist';
import { saveList } from '../../core/storage';
import { h, onTap, uid } from '../common/dom';

const DEMO: ResultParams = {
  battle: {
    listId: 'demo',
    listName: '演示词表',
    words: [
      { en: 'always', zh: '总是' },
      { en: 'usually', zh: '通常' },
      { en: 'often', zh: '经常' },
      { en: 'sometimes', zh: '有时' },
    ],
    config: { ...DEFAULT_CONFIG },
    chars: { p1: 'blaze', p2: 'frost' },
    names: { p1: '小明', p2: '小红' },
  },
  summary: {
    winner: 'p2',
    durationMs: 98000,
    players: {
      p1: {
        correct: 8,
        wrong: 3,
        timeouts: 1,
        answered: 12,
        accuracy: 8 / 12,
        maxCombo: 4,
        damageDealt: 980,
        hpLeft: 0,
        missedWords: [
          { en: 'always', zh: '总是' },
          { en: 'hardly ever', zh: '几乎从不' },
          { en: 'hurt', zh: '伤害' },
          { en: 'look after', zh: '照顾；照看' },
        ],
      },
      p2: {
        correct: 11,
        wrong: 2,
        timeouts: 0,
        answered: 13,
        accuracy: 11 / 13,
        maxCombo: 6,
        damageDealt: 1500,
        hpLeft: 420,
        missedWords: [
          { en: 'seldom', zh: '很少' },
          { en: 'once', zh: '曾经；一次' },
        ],
      },
    },
  },
};

function playerLabel(id: PlayerId, battle: BattleParams): string {
  const n = (battle.names[id] || '').replace(/^\s+|\s+$/g, '');
  if (n) return n;
  return characterFor(battle.chars[id]).nameZh;
}

function pct(n: number): string {
  return Math.round(n * 100) + '%';
}

function scoreCard(id: PlayerId, data: ResultParams, isWinner: boolean, isDraw: boolean, muted: boolean): HTMLElement {
  const battle = data.battle;
  const sum = data.summary.players[id];
  const ch = characterFor(battle.chars[id]);
  const pose = isDraw ? ch.idle : isWinner ? ch.win : ch.portrait;
  const badge = pickPlayerBadge(sum, isWinner, isDraw);
  const name = playerLabel(id, battle);
  const missed = sum.missedWords || [];
  const shown = missed.slice(0, 12);
  const extra = missed.length - shown.length;

  const img = h('img', { src: pose, alt: ch.nameZh, draggable: 'false', class: 'sc-score-img' });
  img.style.filter = 'drop-shadow(0 0 18px ' + ch.glow + ')';

  const accFill = h('div', { class: 'sc-acc-fill' });
  accFill.style.width = Math.round(sum.accuracy * 100) + '%';
  accFill.style.background = ch.color;

  const hpFill = h('div', { class: 'sc-hp-fill' });
  const hpMax = battle.config.maxHp || 1;
  hpFill.style.width = Math.round((sum.hpLeft / hpMax) * 100) + '%';
  hpFill.style.background = ch.color;

  const missBody: HTMLElement[] = [];
  if (!missed.length) {
    missBody.push(h('div', { class: 'sc-miss-empty' }, '全对，太强了！'));
  } else {
    const list = h('div', { class: 'sc-miss-grid' });
    for (let i = 0; i < shown.length; i++) {
      (function (w) {
        const speakable = canSpeak(w.en);
        const item = h('div', { class: 'sc-miss-item' + (speakable ? ' sc-miss-speak' : ''), title: speakable ? '点击朗读英文' : undefined },
          speakable ? h('span', { class: 'sc-miss-spk', 'aria-hidden': 'true' }, '🔊') : null,
          h('span', { class: 'sc-miss-en' }, w.en),
          h('span', { class: 'sc-miss-dash' }, ' — '),
          h('span', { class: 'sc-miss-zh' }, w.zh),
        );
        if (speakable) {
          onTap(item, () => {
            speakEnglish(w.en, muted);
          });
        }
        list.appendChild(item);
      })(shown[i]);
    }
    missBody.push(list);
    if (extra > 0) missBody.push(h('div', { class: 'sc-miss-more dim' }, '还有 ' + extra + ' 个'));
  }

  const card = h('div', { class: 'panel sc-score-card' + (isWinner && !isDraw ? ' sc-score-win' : '') + (!isDraw && !isWinner ? ' sc-score-lose' : '') },
    isWinner && !isDraw ? h('div', { class: 'sc-win-badge display' }, 'WIN') : null,
    h('div', { class: 'sc-score-top' },
      h('div', { class: 'sc-score-pose' }, img, h('span', { class: 'sc-cheer' }, badge.title)),
      h('div', { class: 'sc-score-meta' },
        h('div', { class: 'sc-score-who' },
          h('span', { class: 'sc-score-zh cn-strong' }, ch.nameZh),
          h('span', { class: 'sc-score-en display' }, ch.nameEn),
        ),
        h('div', { class: 'sc-score-name' }, (battle.names[id] || '').trim() ? name : id.toUpperCase()),
        h('div', { class: 'sc-badge-cheer' }, badge.cheer),
        h('div', { class: 'sc-acc-num display' }, pct(sum.accuracy)),
        h('div', { class: 'sc-acc-bar' }, accFill),
        h('div', { class: 'sc-score-stats' },
          h('div', { class: 'sc-stat' }, h('span', { class: 'sc-stat-k' }, '答对'), h('span', { class: 'sc-stat-v' }, sum.correct + ' / ' + sum.answered)),
          h('div', { class: 'sc-stat' }, h('span', { class: 'sc-stat-k' }, '连击'), h('span', { class: 'sc-stat-v' }, String(sum.maxCombo))),
          h('div', { class: 'sc-stat' }, h('span', { class: 'sc-stat-k' }, '伤害'), h('span', { class: 'sc-stat-v' }, String(sum.damageDealt))),
          h('div', { class: 'sc-stat' }, h('span', { class: 'sc-stat-k' }, '剩余'), h('span', { class: 'sc-stat-v' }, String(sum.hpLeft))),
        ),
        h('div', { class: 'sc-hp-bar' }, hpFill),
      ),
    ),
    h('div', { class: 'sc-miss' },
      h('div', { class: 'sc-miss-title' }, '要再练的词'),
      missBody,
    ),
  );
  card.style.boxShadow = isWinner && !isDraw
    ? 'inset 0 0 0 3px ' + ch.color + ', 0 0 28px ' + ch.glow
    : 'inset 0 0 0 2px var(--line)';
  return card;
}

export const mountResult: MountFn = (root, ctx, params) => {
  root.classList.add('bg-stripes', 'sc-result');
  const data: ResultParams = params && params.summary && params.battle ? params : DEMO;
  const winner = data.summary.winner;
  const isDraw = winner === null;

  ctx.audio.play('victory');

  const headline = isDraw
    ? h('div', { class: 'sc-result-big cn-strong sc-result-draw' }, '平局')
    : h('div', { class: 'sc-result-big display sc-result-victory' }, 'VICTORY');
  const sub = isDraw
    ? '势均力敌，再来一局！'
    : playerLabel(winner, data.battle) + (data.battle.defender ? ' · 守擂 ' + winningStreak(data.battle, winner) + ' 连胜' : ' 获胜！');

  const defend = winner && rosterButton('守擂继续', () => {
    selectPlayer(root, '选择下一位挑战者', data.battle.names[winner].trim(), name => {
      const next = nextChallenge(data.battle, winner, name);
      ctx.updateSettings({ names: next.names });
      ctx.go('battle', next);
    });
  });
  const again = h('button', { class: 'btn btn-primary sc-result-again', type: 'button' }, '再来一局');
  const setup = h('button', { class: 'btn btn-ghost', type: 'button' }, '换词表 / 换人');
  const home = h('button', { class: 'btn btn-ghost', type: 'button' }, '回主页');
  const seen = new Set<string>();
  const missed = data.summary.players.p1.missedWords.concat(data.summary.players.p2.missedWords)
    .filter(word => {
      const key = word.en.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  const review = h('button', { class: 'btn btn-primary', type: 'button' }, '错词再练');
  const savedWords = buildReviewList(missed, data.battle.words);
  const added = savedWords.length - missed.length;
  const save = h('button', { class: 'btn btn-ghost', type: 'button' }, '保存双方错词');
  onTap(save, () => {
    if (save.disabled) return;
    ctx.audio.play('tap');
    const now = Date.now();
    saveList({ id: uid('wl-'), name: data.battle.listName + ' · 错词', words: savedWords,
      grade: '其他', unit: '', builtin: false, createdAt: now, updatedAt: now });
    save.textContent = '已存入词表';
    save.disabled = true;
  });
  onTap(review, () => {
    ctx.audio.play('tap');
    const deck = new QuestionDeck(data.battle.words, data.battle.config.mode, Math.random);
    const dialog = h('section', { class: 'sc-review panel', role: 'dialog', 'aria-label': '错词再练' });
    const close = h('button', { class: 'btn btn-ghost' }, '返回结算');
    onTap(close, () => { stopSpeaking(); ctx.audio.play('tap'); dialog.remove(); review.focus(); });
    let index = 0;
    let correct = 0;
    const render = () => {
      dialog.textContent = '';
      if (index === missed.length) {
        dialog.appendChild(h('h2', null, '练习完成 · 答对 ' + correct + ' / ' + index));
      } else {
        const q = deck.forWord(missed[index], index);
        const feedback = h('p', { 'aria-live': 'polite' });
        const choices = h('div', { class: 'sc-review-options' });
        const next = h('button', { class: 'btn btn-primary', disabled: true }, index + 1 === missed.length ? '看结果' : '下一题');
        onTap(next, () => { if (!next.disabled) { stopSpeaking(); ctx.audio.play('tap'); index++; render(); } });
        const speakBtn = canSpeak(q.word.en)
          ? h('button', { class: 'btn btn-ghost btn-sm sc-review-speak', type: 'button' }, '🔊 朗读英文')
          : null;
        if (speakBtn) {
          onTap(speakBtn, () => {
            speakEnglish(q.word.en, ctx.settings.muted);
          });
        }
        q.options.forEach((option, choice) => {
          const button = h('button', { class: 'btn btn-ghost' }, option);
          onTap(button, () => {
            if (!next.disabled) return;
            const matched = choice === q.answerIndex;
            ctx.audio.play(matched ? 'correct' : 'wrong');
            choices.children[q.answerIndex].classList.add('sc-review-correct');
            if (matched) correct++;
            else button.classList.add('sc-review-wrong');
            feedback.textContent = choice === q.answerIndex ? '答对了！' : '正确答案：' + q.options[q.answerIndex];
            choices.querySelectorAll('button').forEach(item => { item.disabled = true; });
            next.disabled = false;
          });
          choices.appendChild(button);
        });
        dialog.appendChild(h('div', null, h('p', null, '错词再练 ' + (index + 1) + ' / ' + missed.length),
          h('h2', null, q.prompt), speakBtn, choices, feedback, next));
      }
      dialog.appendChild(close);
    };
    render();
    root.appendChild(dialog);
  });
  onTap(again, () => {
    ctx.audio.play('tap');
    ctx.go('battle', { ...data.battle, defender: undefined });
  });
  onTap(setup, () => {
    ctx.audio.play('tap');
    ctx.go('setup');
  });
  onTap(home, () => {
    ctx.audio.play('tap');
    ctx.go('home');
  });

  root.appendChild(h('div', { class: 'sc-win-burst' }));
  root.appendChild(
    h('div', { class: 'sc-result-head' },
      missed.length ? h('div', { class: 'sc-save-review' }, save,
        added ? h('small', null, '保存时补入 ' + added + ' 个原词，可用于对战') : null) : null,
      headline,
      h('div', { class: 'sc-result-sub cn-strong' }, sub),
    ),
  );
  root.appendChild(
    h('div', { class: 'sc-result-cols' },
      scoreCard('p1', data, winner === 'p1', isDraw, ctx.settings.muted),
      scoreCard('p2', data, winner === 'p2', isDraw, ctx.settings.muted),
    ),
  );
  root.appendChild(
    h('div', { class: 'sc-result-foot' }, missed.length ? review : null, defend, again, setup, home),
  );
  return () => {
    stopSpeaking();
  };
};
