import { SIGNAL_WORDS } from '../../core/modes/forest-camp';
import { awakened, bossArt } from './legend';
import { AWAKEN } from '../../core/battle/awakening';
import { FUSION_HITS } from '../../core/battle/coop';
import { prepareAura, showAura } from './awakening';
import type { AppContext, ScreenName } from '../../app';
import { characterFor } from '../../characters';
import { guideTopicsFor, guideUpdatesFor, LESSONS, SCREEN_GUIDE, viewTopic, type GuideCard, type Topic } from '../../core/guide/guide';
import { fusionPractice, createClockPractice, createPractice, createSparkRunPractice, createStarPractice, createStoryPractice, SPARK_PRACTICE_CARDS, STORY_PRACTICE_GOODS, type ClockHandId } from '../../core/guide/guide-practice';
import { BLESSING_BY_ID } from '../../core/modes/spark-run';
import { createClockPrompt } from './clock-face';
import { getPlaytimeStatus } from '../../core/learning/playtime';
import { track } from '../../core/analytics/metrics';
import dragon from '../../assets/coop/cloud-dragon.webp';
import chest from '../../assets/coop/starlight-chest.webp';
import demon from '../../assets/coop/demon-idle.webp';
import { h, onTap } from './dom';
import { icon } from './icons';

function button(label: string, action: () => void, style = '') {
  const b = h('button', { type: 'button', class: 'btn gd-btn ' + style }, label);
  onTap(b, e => { e.preventDefault(); action(); });
  b.addEventListener('click', event => { if (event.detail === 0) action(); });
  return b;
}

function practice(box: HTMLElement, ctx: AppContext, topic: 'duel' | 'coop') {
  const coop = topic === 'coop';
  const game = createPractice(topic);
  function draw() {
    const { side, done, hint, streak, question, progress, target, damage } = game.state();
    box.textContent = '';
    const hero = characterFor(side === 'p1' ? 'blaze' : 'frost');
    const label = coop ? (done ? '合击成功！' : side === 'p1' ? '玩家一先答' : '换玩家二答') : done ? '大招成功！' : '试试这道题';
    const model = h('div', { class: 'sp-demo' }, h('img', { alt: '', src: done ? hero.win : hero.idle }));
    if (!coop) {
      prepareAura(model, hero.color);
      showAura(model, streak);
    }
    box.appendChild(h('div', { class: 'gd-meter' }, model,
      h('div', null, h('strong', null, label),
        h('div', { class: 'gd-dots' }, coop ? '命中' : '能量',
          Array.from({ length: target }, (_,i) => h('i', { class: i < progress ? 'on' : '' })),
          progress + ' / ' + target))));
    if (done && coop) {
      const pair = fusionPractice();
      const message = h('strong', null, '合击成功！试试各点一次手印');
      const row = h('div', { class: 'ft-practice' });
      for (const id of ['p1','p2'] as const) {
        const hand = button(id === 'p1' ? '✋ 左边' : '✋ 右边', () => {
          pair.joinHands(id, 0);
          hand.disabled = true;
          const win = pair.state.outcome === 'cleared';
          message.textContent = win ? '冰火双龙！再打 ' + FUSION_HITS + ' 击！' : '等另一只手！';
          ctx.audio.play(win ? 'victory' : 'tap');
        });
        row.appendChild(hand);
      }
      box.appendChild(h('div', { class: 'gd-finish' }, message, row, button('再练一次', () => practice(box, ctx, topic))));
    } else if (done) {
      const preview = button('看看变身', () => {
        model.querySelector('img')!.src = awakened(hero.id) ?? hero.win;
        showAura(model, AWAKEN.wings);
        preview.textContent = '连对 ' + AWAKEN.wings + ' 题变身！';
        preview.disabled = true;
        ctx.audio.play('chargeReady');
      });
      box.appendChild(h('div', { class: 'gd-finish' }, preview,
        h('strong', null, '打出 ' + damage + ' 点伤害！'),
        button('再练一次', () => practice(box, ctx, topic))));
    } else if (question) {
      const q = question;
      const hintLine = h('div', { class: 'gd-hint', 'aria-live': 'polite' }, hint
        ? q.prompt + ' 是「' + q.options[q.answerIndex] + '」，再点一次！'
        : progress ? (coop ? '答对就能合击！' : '答对了！继续攒能量') : '点出它的中文意思');
      box.appendChild(h('div', { class: 'gd-word display' }, q.prompt));
      box.appendChild(h('div', { class: 'gd-answers' }, q.options.map((answer, i) =>
        button(answer, () => {
          game.answer(q.id, i);
          const nowDone = game.state().done;
          ctx.audio.play(nowDone ? 'superStart' : i === q.answerIndex ? 'correct' : 'tap');
          draw();
          box.focus();
        }, hint && i === q.answerIndex ? 'btn-primary' : ''))));
      box.appendChild(hintLine);
    }
  }
  draw();
}

function starPractice(box: HTMLElement, ctx: AppContext) {
  const { q, answer } = createStarPractice();
  const hint = h('div', { class: 'gd-hint', 'aria-live': 'polite' }, '选出中文，找回这颗星火！');
  const options = q.options.map((label, i) => button(label, () => {
    if (answer(i) === 'dim') {
      ctx.audio.play('tap');
      options[q.answerIndex].classList.add('btn-primary');
      hint.textContent = 'bridge 是「桥」，再试一次！';
      return;
    }
    ctx.audio.play('correct');
    box.textContent = '';
    box.appendChild(h('div', { class: 'gd-finish' }, icon('sparkle', 112),
      h('strong', null, '星火恢复了！'), '下次到点再来复习，就能慢慢点亮它。',
      button('再练一次', () => starPractice(box, ctx))));
  }));
  box.textContent = '';
  box.appendChild(h('div', { class: 'gd-meter' }, icon('dailyFlame', 96), h('strong', null, '这颗星火变暗了')));
  box.appendChild(h('div', { class: 'gd-word display' }, q.prompt));
  box.appendChild(h('div', { class: 'gd-answers' }, options));
  box.appendChild(hint);
}

function storyPractice(box: HTMLElement, ctx: AppContext) {
  const game = createStoryPractice();
  let feedback = '点一点，跟着做。';
  function draw() {
    const st = game.state();
    box.textContent = '';
    const wrap = h('div', { class: 'gd-story' });
    wrap.appendChild(h('div', { class: 'gd-story-goal', 'aria-live': 'polite' }, st.goal));
    if (st.noteOpen) {
      wrap.appendChild(h('div', { class: 'gd-story-note' },
        '芽的便条：' + st.noteText + (st.reads ? '（重读 ' + st.reads + ' 遍）' : '')));
    }
    if (st.step === 'mailbox') {
      wrap.appendChild(h('div', { class: 'gd-story-row' },
        button('邮筒', () => {
          game.openMailbox();
          feedback = '邮筒里有一张沾着松针的便条。';
          ctx.audio.play('tap');
          draw();
        }, 'btn-primary')));
    } else if (st.step === 'reread') {
      wrap.appendChild(h('div', { class: 'gd-story-row' },
        button('再读便条', () => {
          game.rereadNote();
          feedback = '便条说：白塔右边，认准芽的小队的灯号。';
          ctx.audio.play('tap');
          draw();
        }, 'btn-primary')));
    } else if (st.step === 'signal') {
      wrap.appendChild(h('div', { class: 'gd-story-row' },
        button('看图', () => {
          feedback = SIGNAL_WORDS.map((word, i) => word + ' ' + '●'.repeat(i + 1)).join('　');
          draw();
        }),
        [1, 2, 3].map(count => button('●'.repeat(count), () => {
          feedback = game.matchSignal(count) ? 'two 就是两个圆点！' : '数一数，找两个圆点。';
          draw();
        }))));
    } else if (st.step === 'swap') {
      wrap.appendChild(h('div', { class: 'gd-story-lamp' }, '检修灯：' + (st.lampLit ? '亮了！' : '灭')));
      wrap.appendChild(h('div', { class: 'gd-story-row' },
        button('换上好电池', () => {
          game.swapBattery();
          feedback = '换了电池，灯还是灭的。';
          ctx.audio.play('correct');
          draw();
        }, 'btn-primary')));
    } else if (st.step === 'pack') {
      wrap.appendChild(h('div', { class: 'gd-story-row' },
        (['battery', 'bulb'] as const).map(part => button(part === 'battery' ? '装好电池' : '装好灯泡', () => {
          feedback = game.packPart(part) ? '旧电池配好灯泡，灯亮了！' : '电池换过了。再想想另一个零件。';
          draw();
        }))));
    } else if (st.step === 'load') {
      wrap.appendChild(h('div', { class: 'gd-story-lamp' }, '检修灯：亮了！'));
      const row = h('div', { class: 'gd-story-row' });
      STORY_PRACTICE_GOODS.forEach((good) => {
        if (st.table.indexOf(good.id) < 0) return;
        row.appendChild(button(good.name + ' ' + good.slots + ' 格', () => {
          game.selectGood(good.id);
          feedback = game.state().selected === good.id ? '点一下小船，把它装上。' : '再点一次就取消选择。';
          ctx.audio.play('tap');
          draw();
        }, st.selected === good.id ? 'btn-primary' : ''));
      });
      row.appendChild(button('小船 已装 ' + st.totalSlots + ' 格', () => {
        if (!st.selected) {
          feedback = '先点一件货物，再点小船。';
          ctx.audio.play('tap');
          draw();
          return;
        }
        const id = st.selected;
        game.loadSelected();
        const g = STORY_PRACTICE_GOODS.filter((x) => x.id === id)[0];
        feedback = '把' + g.name + '装上小船，共 ' + game.state().totalSlots + ' 格。';
        ctx.audio.play('tap');
        draw();
      }, st.selected ? 'btn-primary' : ''));
      wrap.appendChild(row);
      if (st.loaded.length) {
        const loadedRow = h('div', { class: 'gd-story-row' });
        st.loaded.forEach((id) => {
          const g = STORY_PRACTICE_GOODS.filter((x) => x.id === id)[0];
          loadedRow.appendChild(button('拿回：' + g.name + '（' + g.slots + ' 格）', () => {
            game.recallGood(id);
            feedback = '把' + g.name + '拿回桌上，船上的货变少了。';
            ctx.audio.play('tap');
            draw();
          }));
        });
        wrap.appendChild(loadedRow);
      }
      wrap.appendChild(h('div', { class: 'gd-story-row' },
        button('试跑', () => {
          const r = game.trialRun();
          feedback = r.message;
          ctx.audio.play(r.ok ? 'correct' : 'tap');
          draw();
        }, st.canTrial ? 'btn-primary' : '')));
    } else {
      wrap.appendChild(h('div', { class: 'gd-story-finish' },
        icon('check', 86),
        h('strong', null, st.result),
        st.ticket ? h('strong', null, '拿到一张吊篮票！') : button('试试买吊篮票 · 放 1 枚金币（已放 ' + st.coins + ' 枚）', () => {
          game.practiceTicket(); draw();
        }),
        button('再练一次', () => storyPractice(box, ctx), 'btn-primary')));
    }
    if (st.step !== 'done') wrap.appendChild(h('div', { class: 'gd-story-feedback', 'aria-live': 'polite' }, feedback));
    box.appendChild(wrap);
  }
  draw();
}

function clockPractice(box: HTMLElement, ctx: AppContext) {
  const game = createClockPractice();
  let feedback = '看钟面，跟着选出答案。';
  function draw() {
    const st = game.state();
    box.textContent = '';
    const wrap = h('div', { class: 'gd-clock-practice' });
    wrap.appendChild(h('div', { class: 'gd-story-goal', 'aria-live': 'polite' }, st.goal));
    if (!st.done) {
      wrap.appendChild(h('div', { class: 'gd-clock' }, createClockPrompt({
        skill: 'hand-identify',
        kinds: ['hand-confuse', 'hand-confuse', 'fact-slip'],
        faces: [{ hour: 7, minute: 15, minuteTicks: true }],
      })));
    }
    const row = h('div', { class: 'gd-story-row' });
    if (st.step === 'short') {
      ([['hour', '时针（短针）'], ['minute', '分针'], ['second', '秒针']] as [ClockHandId, string][]).forEach(([id, label]) => {
        row.appendChild(button(label, () => {
          if (game.pickShort(id)) { feedback = '对！短而粗的是时针，用来读几时。'; ctx.audio.play('correct'); }
          else { feedback = '再看看：短而粗的那根才是时针。'; ctx.audio.play('tap'); }
          draw();
        }, ''));
      });
    } else if (st.step === 'long') {
      ([['hour', '时针'], ['minute', '分针（长针）'], ['second', '秒针']] as [ClockHandId, string][]).forEach(([id, label]) => {
        row.appendChild(button(label, () => {
          if (game.pickLong(id)) { feedback = '对！细而长的是分针，用来读几分。'; ctx.audio.play('correct'); }
          else { feedback = '再看看：细而长的那根才是分针。'; ctx.audio.play('tap'); }
          draw();
        }, ''));
      });
    } else if (st.step === 'big-tick') {
      [1, 5, 60].forEach(minutes => {
        row.appendChild(button(minutes + '分钟', () => {
          if (game.pickBigTick(minutes)) { feedback = '对！分针走一大格是 5 分钟，一小格是 1 分钟。'; ctx.audio.play('correct'); }
          else { feedback = '再数一数：一大格里有 5 小格。'; ctx.audio.play('tap'); }
          draw();
        }, ''));
      });
    } else {
      wrap.appendChild(h('div', { class: 'gd-finish' },
        icon('check', 86),
        h('strong', null, '认钟面三步都学会了！'),
        button('再练一次', () => clockPractice(box, ctx), 'btn-primary')));
    }
    if (!st.done) {
      wrap.appendChild(row);
      wrap.appendChild(h('div', { class: 'gd-story-feedback', 'aria-live': 'polite' }, feedback));
    }
    box.appendChild(wrap);
  }
  draw();
}

function sparkRunPractice(box: HTMLElement, ctx: AppContext) {
  const game = createSparkRunPractice();
  let feedback = '单点卡片就能翻开并带上它！';
  function draw() {
    const st = game.state();
    box.textContent = '';
    const wrap = h('div', { class: 'gd-story' });
    wrap.appendChild(h('div', { class: 'gd-story-goal', 'aria-live': 'polite' }, st.goal));
    if (st.step === 'pick') {
      const row = h('div', { class: 'gd-story-row' });
      SPARK_PRACTICE_CARDS.forEach((id) => {
        const def = BLESSING_BY_ID[id];
        row.appendChild(button(`${def.name} · ${def.shortDesc}`, () => {
          if (game.pickBlessing(id)) {
            feedback = `选好了「${def.name}」！接下来决定第 2 关走哪条路。`;
            ctx.audio.play('chargeReady');
            draw();
          }
        }, ''));
      });
      wrap.appendChild(row);
    } else if (st.step === 'fork') {
      wrap.appendChild(h('div', { class: 'gd-story-row' },
        button('星灵营地（回满血 + 金色强化）', () => {
          game.pickFork('camp');
          ctx.audio.play('correct');
          draw();
        }, 'btn-primary'),
        button('黄金宝箱怪（零反击掉宝箱）', () => {
          game.pickFork('chest');
          ctx.audio.play('correct');
          draw();
        }, ''),
      ));
    } else {
      wrap.appendChild(h('div', { class: 'gd-finish' },
        icon('sparkle', 92),
        h('strong', null, st.tier === 2 ? '金色强化祝福已就绪，去挑战首领吧！' : '奇遇准备完成，去挑战首领吧！'),
        button('再练一次', () => sparkRunPractice(box, ctx), 'btn-primary')));
    }
    if (!st.done) wrap.appendChild(h('div', { class: 'gd-story-feedback', 'aria-live': 'polite' }, feedback));
    box.appendChild(wrap);
  }
  draw();
}

function examples(box: HTMLElement, cards: GuideCard[], index: number, ctx: AppContext) {
  function show() {
    box.textContent = '';
    const { art, name, text } = cards[index];
    const hero = art === 'dragon' || art === 'demon' || art === 'chest' ? null : characterFor(art);
    const { world, level } = cards[index];
    const asset = (level === undefined ? undefined : bossArt(level, world)) ?? hero?.idle ?? (art === 'dragon' ? dragon : art === 'demon' ? demon : chest);
    const title = hero && name === '英雄天赋' ? hero.nameZh + ' · ' + name : name;
    const move = (n: number) => { index = (index + n + cards.length) % cards.length; ctx.audio.play('tap'); show(); box.focus(); };
    box.appendChild(h('div', { class: 'gd-example' },
      h('img', { src: asset, alt: '' }),
      h('strong', null, title),
      h('div', { class: 'gd-detail' }, text),
      h('div', { class: 'gd-cycle' }, button('上一个', () => move(-1)),
        h('span', null, (index+1) + ' / ' + cards.length), button('下一个', () => move(1)))));
  }
  show();
}

interface GuideOptions {
  topic?: () => Topic;
  level?: number;
  actions?: Partial<Record<Topic, { label: string; run: () => void }>>;
}

export function guideButton(root: HTMLElement, ctx: AppContext, screen: ScreenName, options: GuideOptions = {}) {
  const home = screen === 'home';
  const visibleTopics = guideTopicsFor(screen);
  const badge = h('span', { class: 'gd-badge' }, '有更新');
  const entry = button(home ? '新手指引' : '玩法指引', () => {
    if (root.querySelector('.gd-mask')) return;
    ctx.audio.play('tap');
    const rawFirst = options.topic?.() ?? (home ? guideUpdatesFor(screen)[0] : undefined) ?? SCREEN_GUIDE[screen];
    const first = visibleTopics.indexOf(rawFirst) >= 0 ? rawFirst : visibleTopics[0];
    open(first);
  }, 'gd-open gd-' + screen);
  entry.insertBefore(icon('book', 38), entry.firstChild);
  if (home) {
    badge.hidden = !guideUpdatesFor(screen).length;
    entry.appendChild(badge);
  }

  function open(first: Topic) {
    let currentTopic: Topic = first;
    const menu = h('div', { class: 'gd-menu' });
    const body = h('div', { class: 'gd-body' });
    const title = h('div', { class: 'gd-heading cn-strong', 'aria-live': 'polite' });
    const footer = h('div', { class: 'gd-foot' });
    const close = button('关闭指引', () => { track({ e: 'guide', step: currentTopic, act: 'skip' }); dismiss(); });
    const behind = Array.from(root.children).filter(el => !el.hasAttribute('inert'));
    for (const el of behind) el.setAttribute('inert', '');
    const mask = h('div', { class: 'modal-mask gd-mask', role: 'dialog', 'aria-modal': 'true', 'aria-label': '新手指引' },
      h('div', { class: 'gd-panel' },
        h('div', { class: 'gd-sidebar' }, h('div', { class: 'gd-brand cn-strong' }, icon('book', 48), '新手指引'), menu),
        h('div', { class: 'gd-main' }, h('div', { class: 'gd-head' }, title, close), body, footer)));
    function dismiss() {
      mask.remove();
      for (const el of behind) el.removeAttribute('inert');
      badge.hidden = !guideUpdatesFor(screen).length;
      entry.focus();
    }
    mask.addEventListener('keydown', e => {
      e.stopPropagation();
      if (e.key === 'Escape') { e.preventDefault(); dismiss(); }
      if (e.key === 'Tab') {
        const items = mask.querySelectorAll('button');
        const first = items[0], last = items[items.length - 1];
        if (e.shiftKey && e.target === first) { e.preventDefault(); last.focus(); }
        if (!e.shiftKey && e.target === last) { e.preventDefault(); first.focus(); }
      }
    });
    function render(id: Topic) {
      currentTopic = id;
      track({ e: 'guide', step: id, act: 'show' });
      const lesson = LESSONS[id];
      const next = visibleTopics[visibleTopics.indexOf(id)+1];
      const changed = guideUpdatesFor(screen);
      viewTopic(id);
      menu.textContent = '';
      const size = visibleTopics.length <= 9 ? 9 : 8;
      menu.classList.toggle('gd-compact', visibleTopics.length > 8);
      const offset = Math.floor(visibleTopics.indexOf(id) / size) * size;
      visibleTopics.slice(offset, offset + size).forEach((key,i) => {
        const b = button(LESSONS[key].name, () => { ctx.audio.play('tap'); render(key); }, 'gd-tab');
        b.insertBefore(h('span', null, String(offset+i+1).padStart(2, '0')), b.firstChild);
        b.setAttribute('aria-pressed', String(key === id));
        if (changed.includes(key)) b.appendChild(h('i', { title: '有更新' }));
        menu.appendChild(b);
      });
      if (visibleTopics.length > size) {
        const prev = button('上页', () => render(visibleTopics[Math.max(0, offset - size)]));
        const more = button('下页', () => render(visibleTopics[offset + size] ?? id));
        prev.disabled = offset === 0;
        more.disabled = offset + size >= visibleTopics.length;
        menu.appendChild(h('div', { class: 'gd-pages' }, prev, more));
      }
      title.textContent = lesson.title;
      const box = h('div', { class: 'gd-box', tabIndex: -1 });
      body.textContent = '';
      body.appendChild(h('div', { class: 'gd-steps' }, lesson.steps.map((s,i) =>
        h('div', { class: 'gd-step' }, h('b', null, i+1), h('div', null, s)))));
      body.appendChild(box);
      const interactive = id === 'duel' || id === 'coop' || id === 'daily' || id === 'story' || id === 'clock' || id === 'spark-run';
      if (interactive) {
        if (getPlaytimeStatus().locked) box.appendChild(h('div', { class: 'gd-finish' }, icon('clock', 96), '休息一下，明天再来练习吧！'));
        else if (id === 'daily') starPractice(box, ctx);
        else if (id === 'story') storyPractice(box, ctx);
        else if (id === 'clock') clockPractice(box, ctx);
        else if (id === 'spark-run') sparkRunPractice(box, ctx);
        else practice(box, ctx, id);
      } else {
        const level = id === 'forest' ? options.level ?? 0 : 0;
        examples(box, lesson.cards, level, ctx);
      }
      footer.textContent = '';
      footer.appendChild(h('span', null, interactive ? '练习不限时，不计战绩' : '点左边的目录，随时换一篇'));
      if (next) footer.appendChild(button('下一篇', () => render(next)));
      const action = options.actions?.[id];
      footer.appendChild(button(action?.label ?? '我知道了', () => { track({ e: 'guide', step: id, act: 'done' }); dismiss(); action?.run(); }, 'btn-primary'));
      close.focus();
    }
    root.appendChild(mask);
    render(first);
  }
  return entry;
}
