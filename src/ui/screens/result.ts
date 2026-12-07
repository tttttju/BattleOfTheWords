import { icon } from '../common/icons';
import { openRestLockModal } from '../common/playtime-modal';
import { formatPlaytime, getPlaytimeStatus } from '../../core/playtime';
import { nextChallenge, winningStreak } from '../../core/roster';
import { rosterButton, selectPlayer } from './roster';
import type { MountFn } from '../../app';
import { canSpeak, speakEnglish, stopSpeaking } from '../../audio/speech';
import { characterFor } from '../../characters';
import { DEFAULT_CONFIG, type BattleParams, type PlayerId, type ResultParams } from '../../core/types';
import { pickPlayerBadge } from '../../core/badges';
import { QuestionDeck } from '../../core/questions';
import { makeChoiceQuestion } from '../../core/choice-questions';
import { choicePackFromMissed } from '../../core/choice-pack';
import { buildReviewList } from '../../core/wordlist';
import { saveChoicePack, saveList } from '../../core/storage';
import { wordPic } from '../../data/word-pics';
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
  const missedChoices = sum.missedChoices || [];
  const shown = missed.slice(0, 12);
  const shownChoices = missedChoices.slice(0, 12);
  const extra = missed.length + missedChoices.length - shown.length - shownChoices.length;

  const img = h('img', { src: pose, alt: ch.nameZh, draggable: 'false', class: 'sc-score-img' });
  img.style.filter = 'drop-shadow(0 0 18px ' + ch.glow + ')';

  const accPct = Math.round(sum.accuracy * 100);
  const accFill = h('div', { class: 'sc-acc-fill' });
  accFill.dataset.targetWidth = accPct + '%';
  accFill.style.background = ch.color;

  const hpMax = battle.config.maxHp || 1;
  const hpPct = Math.round((sum.hpLeft / hpMax) * 100);
  const hpFill = h('div', { class: 'sc-hp-fill' });
  hpFill.dataset.targetWidth = hpPct + '%';
  hpFill.style.background = ch.color;

  const missBody: HTMLElement[] = [];
  if (!missed.length && !missedChoices.length) {
    missBody.push(h('div', { class: 'sc-miss-empty' }, '全对，太强了！'));
  } else {
    const list = h('div', { class: 'sc-miss-grid' });
    shownChoices.forEach(entry => {
      list.appendChild(h('div', { class: 'sc-miss-item sc-miss-choice' }, entry.prompt));
    });
    for (let i = 0; i < shown.length; i++) {
      (function (w) {
        const speakable = canSpeak(w.en);
        const item = h('div', { class: 'sc-miss-item' + (speakable ? ' sc-miss-speak' : ''), title: speakable ? '点击朗读英文' : undefined },
          speakable ? h('span', { class: 'sc-miss-spk', 'aria-hidden': 'true' }, icon('speaker',24)) : null,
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

  const card = h('div', { class: 'panel sc-score-card sc-score-' + id + (isWinner && !isDraw ? ' sc-score-win' : '') + (!isDraw && !isWinner ? ' sc-score-lose' : '') },
    isWinner && !isDraw ? h('div', { class: 'sc-win-badge display' }, icon('crown', 30), 'WIN') : null,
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
      h('div', { class: 'sc-miss-title' }, battle.choicePack ? '要再练的题' : '要再练的词'),
      missBody,
    ),
  );
  card.style.setProperty('--card-accent', ch.color);
  card.style.setProperty('--card-glow', ch.glow);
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

  const startDefend = () => {
    if (!winner) return;
    selectPlayer(root, '选择下一位挑战者', data.battle.names[winner].trim(), name => {
      const next = nextChallenge(data.battle, winner, name);
      ctx.updateSettings({ names: next.names });
      ctx.go('battle', next);
    });
  };
  const defend = winner && rosterButton('守擂继续', () => {
    if (getPlaytimeStatus().locked) {
      openRestLockModal(root, ctx, {
        onUnlocked: () => {
          syncRestBanner();
          startDefend();
        },
        restLabel: '好的，回主页',
        onRest: () => ctx.go('home'),
      });
      return;
    }
    startDefend();
  });
  const restBanner = h('div', { class: 'sc-result-rest-pill' });
  const syncRestBanner = () => {
    const st = getPlaytimeStatus();
    const show = st.locked || st.lowRemaining;
    restBanner.hidden = !show;
    restBanner.classList.toggle('is-warn', !st.locked && st.lowRemaining);
    if (st.locked) {
      restBanner.textContent = '';
      restBanner.appendChild(icon('clock', 24));
      restBanner.appendChild(document.createTextNode('今日已玩满 ' + formatPlaytime(st.usedMs) + '，打完这局休息一下吧'));
    } else if (st.lowRemaining) {
      restBanner.textContent = '';
      restBanner.appendChild(icon('clock', 24));
      restBanner.appendChild(document.createTextNode('今日护眼时长仅余 ' + formatPlaytime(st.remainingMs) + '，注意休息哦'));
    }
  };
  syncRestBanner();
  const again = h('button', { class: 'btn btn-primary sc-result-again', type: 'button' }, '再来一局');
  const isChoice = Boolean(data.battle.choicePack);
  const setup = h('button', { class: 'btn btn-ghost', type: 'button' }, isChoice ? '换题包 / 换人' : '换词表 / 换人');
  const home = h('button', { class: 'btn btn-ghost', type: 'button' }, '回主页');
  const seen = new Set<string>();
  const missed = data.summary.players.p1.missedWords.concat(data.summary.players.p2.missedWords)
    .filter(word => {
      const key = word.en.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  const choicesById = new Map(
    (data.summary.players.p1.missedChoices || []).concat(data.summary.players.p2.missedChoices || [])
      .map(entry => [entry.id, entry] as const),
  );
  const missedChoices = Array.from(choicesById.values());
  const reviewCount = isChoice ? missedChoices.length : missed.length;
  const reviewLabel = isChoice ? '错题再练' : '错词再练';
  const review = h('button', { class: 'btn btn-primary', type: 'button' }, reviewLabel);
  const savedWords = buildReviewList(missed, data.battle.words);
  const added = savedWords.length - missed.length;
  const canSave = isChoice ? missedChoices.length > 0 : missed.length > 0;
  const save = canSave
    ? h('button', { class: 'btn btn-ghost', type: 'button' }, isChoice ? '保存错题包' : '保存双方错词')
    : null;
  if (save) {
    onTap(save, () => {
      if (save.disabled) return;
      ctx.audio.play('tap');
      if (isChoice && data.battle.choicePack) {
        const pack = choicePackFromMissed(data.battle.choicePack, missedChoices, uid('cp-'), Date.now());
        saveChoicePack(pack);
        const ids = { ...(ctx.settings.choicePackIds || {}), [pack.subject]: pack.id };
        ctx.updateSettings({ subject: pack.subject, choicePackIds: ids });
        save.textContent = '已存入题包';
      } else {
        const now = Date.now();
        saveList({ id: uid('wl-'), name: data.battle.listName + ' · 错词', words: savedWords,
          grade: '其他', unit: '', builtin: false, createdAt: now, updatedAt: now });
        save.textContent = '已存入词表';
      }
      save.disabled = true;
    });
  }
  onTap(review, () => {
    ctx.audio.play('tap');
    const deck = isChoice ? null : new QuestionDeck(data.battle.words, data.battle.config.mode, Math.random);
    const dialog = h('section', { class: 'sc-review panel', role: 'dialog', 'aria-label': reviewLabel });
    const mask = h('div', { class: 'sc-review-mask' }, dialog);
    const close = h('button', { class: 'btn btn-ghost' }, '返回结算');
    onTap(close, () => { stopSpeaking(); ctx.audio.play('tap'); mask.remove(); review.focus(); });
    let index = 0;
    let correct = 0;
    const render = () => {
      dialog.textContent = '';
      if (index === reviewCount) {
        dialog.appendChild(h('h2', null, '练习完成 · 答对 ' + correct + ' / ' + index));
      } else {
        const q = deck
          ? deck.forWord(missed[index], index)
          : makeChoiceQuestion(missedChoices[index], index, Math.random);
        const feedback = h('p', { 'aria-live': 'polite' });
        const explanation = q.mode === 'choice' && q.entry.explanation
          ? h('p', { class: 'sc-review-explanation', hidden: true }, q.entry.explanation)
          : null;
        const choices = h('div', { class: 'sc-review-options' });
        const next = h('button', { class: 'btn btn-primary', disabled: true }, index + 1 === reviewCount ? '看结果' : '下一题');
        onTap(next, () => { if (!next.disabled) { stopSpeaking(); ctx.audio.play('tap'); index++; render(); } });
        const word = q.mode === 'choice' ? '' : q.word.en;
        const speakBtn = word && canSpeak(word)
          ? h('button', { class: 'btn btn-ghost btn-sm sc-review-speak', type: 'button' }, icon('speaker'), '朗读英文')
          : null;
        if (speakBtn) {
          onTap(speakBtn, () => {
            speakEnglish(word, ctx.settings.muted);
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
            if (explanation) explanation.hidden = false;
            choices.querySelectorAll('button').forEach(item => { item.disabled = true; });
            next.disabled = false;
          });
          choices.appendChild(button);
        });
        const picSrc = q.mode === 'pic2en' ? wordPic(q.word.en) : null;
        const promptNode = picSrc
          ? h('div', { class: 'sc-review-pic-wrap' }, h('img', { class: 'sc-review-pic', src: picSrc, alt: '', draggable: 'false' }))
          : h('h2', null, q.prompt);
        dialog.appendChild(h('div', { class: isChoice ? 'sc-review-choice' : undefined }, h('p', { class: 'sc-review-counter' }, reviewLabel + ' ' + (index + 1) + ' / ' + reviewCount),
          promptNode, speakBtn, choices, feedback, explanation, next));
      }
      dialog.appendChild(close);
    };
    render();
    root.appendChild(mask);
  });
  onTap(again, () => {
    ctx.audio.play('tap');
    if (getPlaytimeStatus().locked) {
      openRestLockModal(root, ctx, {
        onUnlocked: () => {
          syncRestBanner();
          ctx.go('battle', { ...data.battle, defender: undefined });
        },
        restLabel: '好的，回主页',
        onRest: () => ctx.go('home'),
      });
      return;
    }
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
  if (!isDraw) {
    const winColor = characterFor(data.battle.chars[winner]).color;
    const confetti = h('div', { class: 'sc-confetti', 'aria-hidden': 'true' });
    const palette = ['#ffe38f', '#f4b952', winColor, '#ffffff', '#ff8c6b'];
    for (let i = 0; i < 18; i++) {
      const piece = h('i', { class: 'sc-confetti-p' });
      piece.style.left = (4 + ((i * 19) % 92)) + '%';
      piece.style.background = palette[i % palette.length];
      piece.style.animationDelay = ((i * 0.23) % 2.4).toFixed(2) + 's';
      piece.style.animationDuration = (3.4 + (i % 4) * 0.65).toFixed(2) + 's';
      confetti.appendChild(piece);
    }
    root.appendChild(confetti);
  }
  root.appendChild(
    h('div', { class: 'sc-result-head' },
      canSave ? h('div', { class: 'sc-save-review' }, save,
        !isChoice && added ? h('small', null, '保存时补入 ' + added + ' 个原词，可用于对战') : null) : null,
      headline,
      h('div', { class: 'sc-result-sub cn-strong' }, sub),
      restBanner,
    ),
  );
  root.appendChild(
    h('div', { class: 'sc-result-cols' },
      scoreCard('p1', data, winner === 'p1', isDraw, ctx.settings.muted),
      scoreCard('p2', data, winner === 'p2', isDraw, ctx.settings.muted),
    ),
  );
  root.appendChild(
    h('div', { class: 'sc-result-foot' }, reviewCount ? review : null, defend, again, setup, home),
  );

  let raf1 = 0;
  let raf2 = 0;
  raf1 = window.requestAnimationFrame(() => {
    raf2 = window.requestAnimationFrame(() => {
      const fills = root.querySelectorAll('.sc-acc-fill, .sc-hp-fill');
      for (let i = 0; i < fills.length; i++) {
        const el = fills[i] as HTMLElement;
        if (el.dataset.targetWidth) el.style.width = el.dataset.targetWidth;
      }
    });
  });

  return () => {
    if (raf1) window.cancelAnimationFrame(raf1);
    if (raf2) window.cancelAnimationFrame(raf2);
    stopSpeaking();
  };
};
