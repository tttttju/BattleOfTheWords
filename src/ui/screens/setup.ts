import { wordClip } from '../../audio/word-clips';
import { localEnglishVoice, readLocalWord, readSystemWord } from '../../audio/listening';
import type { MountFn } from '../../app';
import { editCharacter } from './character-editor';
import { loadCustomCharacter } from '../../core/custom-character';
import { CHARACTERS, CHARACTER_IDS } from '../../characters';
import { drawPair } from '../../core/roster';
import { rosterButton, selectPlayer } from './roster';
import { AI_PROFILES } from '../../core/ai';
import { loadRoster, loadLists } from '../../core/storage';
import type {
  AiDifficulty,
  BattleParams,
  CharacterId,
  BuiltinCharacterId,
  CustomCharacterId,
  PlayerId,
  QuestionMode,
  WordList,
} from '../../core/types';
import { mergeWordLists, validateForBattle } from '../../core/wordlist';
import { h, onTap } from '../common/dom';

type GradeFilter = 'all' | '小学' | '初中' | '高中' | 'mine';

const MODE_ITEMS: { value: QuestionMode; label: string }[] = [
  { value: 'en2zh', label: '看英文选中文' },
  { value: 'zh2en', label: '看中文选英文' },
  { value: 'listen', label: '听英文选中文' },
  { value: 'mixed', label: '混合' },
];

const HP_ITEMS: { value: number; label: string }[] = [
  { value: 1200, label: '短局' },
  { value: 2000, label: '标准' },
  { value: 3000, label: '长局' },
];

const TIME_ITEMS: { value: number; label: string }[] = [
  { value: 5, label: '5 秒' },
  { value: 8, label: '8 秒' },
  { value: 10, label: '10 秒' },
  { value: 15, label: '15 秒' },
  { value: 0, label: '不限时' },
];

const FILTER_ITEMS: { value: GradeFilter; label: string }[] = [
  { value: 'all', label: '全部' },
  { value: '小学', label: '小学' },
  { value: '初中', label: '初中' },
  { value: '高中', label: '高中' },
  { value: 'mine', label: '我的' },
];

function matchFilter(list: WordList, filter: GradeFilter): boolean {
  if (filter === 'all') return true;
  if (filter === 'mine') return !list.builtin;
  return list.grade === filter;
}

export const mountSetup: MountFn = (root, ctx) => {
  root.classList.add('bg-stripes', 'sc-setup');

  const lists = loadLists();
  let filter: GradeFilter = 'all';
  const byId = new Map(lists.map(list => [list.id, list] as const));
  const savedIds = ctx.settings.selectedListIds;
  let multi = savedIds !== undefined;
  let selected: WordList[] = [];
  for (const id of new Set(savedIds || [ctx.settings.lastListId])) {
    const list = id && byId.get(id);
    if (list) selected.push(list);
  }
  if (!selected.length && !multi && lists.length) selected = [lists[0]];

  let mode: QuestionMode = ctx.settings.config.mode;
  let maxHp = ctx.settings.config.maxHp;
  if (!HP_ITEMS.some((it) => it.value === maxHp)) maxHp = 2000; // 旧版存的血量档位，落到「标准」
  let timePerQuestion = ctx.settings.config.timePerQuestion;
  const savedSplit = ctx.settings.config.timePerQuestionByPlayer;
  let splitTime = Boolean(
    savedSplit && (typeof savedSplit.p1 === 'number' || typeof savedSplit.p2 === 'number'),
  );
  let p1Time = savedSplit && typeof savedSplit.p1 === 'number' ? savedSplit.p1 : 15;
  let p2Time = savedSplit && typeof savedSplit.p2 === 'number' ? savedSplit.p2 : 5;
  let p1Char: CharacterId = ctx.settings.chars.p1;
  let p2Char: CharacterId = ctx.settings.chars.p2;
  let aiMode: AiDifficulty | null = ctx.settings.ai || null;
  let nameP1 = ctx.settings.names.p1 || '';
  let nameP2 = ctx.settings.names.p2 || '';

  let toastTimer = 0;

  const buildBattleConfig = () => {
    const next = {
      ...ctx.settings.config,
      mode: mode,
      maxHp: maxHp,
      timePerQuestion: timePerQuestion,
    };
    if (splitTime) {
      next.timePerQuestionByPlayer = { p1: p1Time, p2: p2Time };
    } else {
      delete next.timePerQuestionByPlayer;
    }
    return next;
  };

  const persist = () => {
    ctx.updateSettings({
      lastListId: selected.length ? selected[0].id : null,
      selectedListIds: multi ? selected.map(list => list.id) : undefined,
      ai: aiMode,
      chars: { p1: p1Char, p2: p2Char },
      names: { p1: nameP1, p2: nameP2 },
      config: buildBattleConfig(),
    });
  };
  persist();

  const showToast = (msg: string) => {
    const old = root.querySelector('.toast');
    if (old && old.parentNode) old.parentNode.removeChild(old);
    const t = h('div', { class: 'toast' }, msg);
    root.appendChild(t);
    if (toastTimer) window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      if (t.parentNode) t.parentNode.removeChild(t);
      toastTimer = 0;
    }, 2400);
  };

  const tap = () => ctx.audio.play('tap');

  const grid = h('div', { class: 'sc-list-grid' });

  const multiBtn = h('button', { class: 'btn btn-ghost sc-multi-btn', type: 'button' });
  const summary = h('div', { class: 'sc-selection-summary', 'aria-live': 'polite' });
  let words = selected.length ? selected[0].words : [];
  const renderGrid = () => {
    words = multi ? mergeWordLists(selected) : selected.length ? selected[0].words : [];
    syncPreview();
    multiBtn.textContent = multi ? '退出多选' : '多选词表';
    multiBtn.setAttribute('aria-pressed', String(multi));
    summary.hidden = !multi;
    summary.textContent = '已选 ' + selected.length + ' 份 · 去重后 ' + words.length + ' 词';
    grid.innerHTML = '';
    if (!lists.length) {
      const addBtn = h('button', { class: 'btn btn-primary btn-sm', type: 'button' }, '去添加词表');
      onTap(addBtn, () => {
        tap();
        ctx.go('lists');
      });
      grid.appendChild(
        h('div', { class: 'sc-empty' },
          h('div', { class: 'sc-empty-msg cn-strong' }, '还没有词表'),
          h('div', { class: 'sc-empty-sub dim' }, '先加一份，才能开战'),
          addBtn,
        ),
      );
      return;
    }
    const shown: WordList[] = [];
    for (let i = 0; i < lists.length; i++) {
      if (matchFilter(lists[i], filter)) shown.push(lists[i]);
    }
    if (!shown.length) {
      grid.appendChild(h('div', { class: 'sc-empty-msg' }, '这个分类还没有词表'));
      return;
    }
    for (let i = 0; i < shown.length; i++) {
      (function (list: WordList) {
        const on = selected.indexOf(list) >= 0;
        const card = h('div', { class: 'sc-list-card' + (on ? ' on' : '') },
          h('div', { class: 'sc-list-name cn-strong' }, list.name),
          h('div', { class: 'sc-list-meta' },
            h('span', { class: 'sc-tag' }, list.grade),
            list.unit ? h('span', { class: 'sc-list-unit' }, list.unit) : null,
            h('span', { class: 'sc-list-count' }, list.words.length + ' 词'),
          ),
        );
        onTap(card, () => {
          tap();
          if (!multi) selected = [list];
          else if (on) selected = selected.filter(item => item !== list);
          else selected.push(list);
          persist();
          renderGrid();
        });
        grid.appendChild(card);
      })(shown[i]);
    }
  };

  const filterRow = h('div', { class: 'sc-chip-row' });
  const filterChips: HTMLElement[] = [];
  for (let i = 0; i < FILTER_ITEMS.length; i++) {
    (function (item) {
      const chip = h('div', { class: 'chip' + (filter === item.value ? ' on' : '') }, item.label);
      onTap(chip, () => {
        tap();
        filter = item.value;
        for (let j = 0; j < FILTER_ITEMS.length; j++) {
          filterChips[j].className = 'chip' + (FILTER_ITEMS[j].value === filter ? ' on' : '');
        }
        renderGrid();
      });
      filterChips.push(chip);
      filterRow.appendChild(chip);
    })(FILTER_ITEMS[i]);
  }

  onTap(multiBtn, () => {
    tap();
    multi = !multi;
    if (!multi) selected = (selected.length ? selected : lists).slice(0, 1);
    persist();
    renderGrid();
  });

  const manageBtn = h('button', { class: 'btn btn-ghost btn-sm sc-manage-btn', type: 'button' }, '管理词表');
  onTap(manageBtn, () => {
    tap();
    ctx.go('lists');
  });

  const left = h('div', { class: 'panel sc-setup-left' },
    h('div', { class: 'sc-setup-head' },
      h('div', { class: 'panel-title' }, 'WORD LIST'),
      h('div', { class: 'sc-setup-h1 cn-strong' }, '选词表'),
      multiBtn, manageBtn,
    ),
    filterRow,
    summary,
    grid,
  );

  function chipRow<T extends string | number>(
    items: { value: T; label: string }[],
    get: () => T,
    set: (v: T) => void,
  ): HTMLElement {
    const row = h('div', { class: 'sc-chip-row' });
    const nodes: HTMLElement[] = [];
    for (let i = 0; i < items.length; i++) {
      (function (item) {
        const chip = h('div', { class: 'chip' + (get() === item.value ? ' on' : '') }, item.label);
        onTap(chip, () => {
          tap();
          set(item.value);
          persist();
          for (let j = 0; j < items.length; j++) {
            nodes[j].className = 'chip' + (items[j].value === get() ? ' on' : '');
          }
        });
        nodes.push(chip);
        row.appendChild(chip);
      })(items[i]);
    }
    return row;
  }

  function charRow(player: PlayerId, get: () => CharacterId, set: (id: CharacterId) => void): HTMLElement {
    const row = h('div', { class: 'sc-char-row' });
    const cards: HTMLElement[] = [];
    const slotId: CustomCharacterId = player === 'p1' ? 'pet-p1' : 'pet-p2';
    const customCard = h('button', { class: 'sc-char-card sc-custom-card', type: 'button' });
    const paint = () => {
      cards.forEach((card, i) => {
        const active = get() === CHARACTER_IDS[i];
        card.classList.toggle('on', active);
        card.setAttribute('aria-pressed', String(active));
      });
      const custom = loadCustomCharacter(slotId);
      const active = !!custom && get() === slotId;
      customCard.classList.toggle('on', active);
      customCard.setAttribute('aria-pressed', String(active));
      customCard.textContent = '';
      const bust = h('div', { class: 'sc-char-bust' });
      if (custom) bust.appendChild(h('img', { src: custom.portrait || custom.image, alt: '' }));
      else bust.appendChild(h('span', { class: 'sc-custom-add' }, '+'));
      customCard.style.setProperty('--card-accent', custom ? CHARACTERS[custom.base].color : '#f3d7a2');
      customCard.appendChild(bust);
      customCard.appendChild(h('div', { class: 'sc-char-label' },
        h('span', { class: 'sc-char-zh' }, custom ? custom.name : '自定义'),
        h('span', { class: 'sc-char-en' }, active ? '编辑' : custom ? '选择' : '添加')));
    };
    onTap(customCard, () => {
      tap();
      const choose = () => { set(slotId); persist(); paint(); };
      if (!loadCustomCharacter(slotId) || get() === slotId) editCharacter(root, slotId, choose);
      else choose();
    });
    for (let i = 0; i < CHARACTER_IDS.length; i++) {
      (function (id: BuiltinCharacterId) {
        const ch = CHARACTERS[id];
        const img = h('img', { src: ch.portrait, alt: ch.nameZh, draggable: 'false' });
        const card = h('button', { class: 'sc-char-card', type: 'button' },
          h('div', { class: 'sc-char-bust' }, img),
          h('div', { class: 'sc-char-label' },
            h('span', { class: 'sc-char-zh cn-strong' }, ch.nameZh),
            h('span', { class: 'sc-char-en display' }, ch.nameEn),
          ),
        );
        card.style.setProperty('--card-accent', ch.color);
        onTap(card, () => {
          tap();
          set(id);
          persist();
          paint();
        });
        cards.push(card);
        row.appendChild(card);
      })(CHARACTER_IDS[i]);
    }
    row.appendChild(customCard);
    paint();
    return row;
  }

  const name1 = h('input', {
    class: 'sc-name-input',
    maxlength: 8,
    placeholder: 'P1（可不填）',
    value: nameP1,
    onInput: (e: Event) => {
      const el = e.target as HTMLInputElement;
      let v = el.value;
      if (v.length > 8) {
        v = v.slice(0, 8);
        el.value = v;
      }
      nameP1 = v;
      persist();
    },
  }) as HTMLInputElement;

  const name2 = h('input', {
    class: 'sc-name-input',
    maxlength: 8,
    placeholder: 'P2（可不填）',
    value: nameP2,
    onInput: (e: Event) => {
      const el = e.target as HTMLInputElement;
      let v = el.value;
      if (v.length > 8) {
        v = v.slice(0, 8);
        el.value = v;
      }
      nameP2 = v;
      persist();
    },
  }) as HTMLInputElement;

  const timeBody = h('div', { class: 'sc-time-body' });
  const splitToggle = h(
    'button',
    { class: 'sc-time-toggle' + (splitTime ? ' on' : ''), type: 'button' },
    splitTime ? '亲子时间差：开' : '亲子时间差',
  );
  const renderTime = () => {
    timeBody.innerHTML = '';
    splitToggle.className = 'sc-time-toggle' + (splitTime ? ' on' : '');
    splitToggle.textContent = splitTime ? '亲子时间差：开' : '亲子时间差';
    if (!splitTime) {
      timeBody.appendChild(chipRow(TIME_ITEMS, () => timePerQuestion, (v) => { timePerQuestion = v; }));
      return;
    }
    const row1 = chipRow(TIME_ITEMS, () => p1Time, (v) => { p1Time = v; });
    row1.classList.add('sc-chip-row-compact');
    const row2 = chipRow(TIME_ITEMS, () => p2Time, (v) => { p2Time = v; });
    row2.classList.add('sc-chip-row-compact');
    timeBody.appendChild(
      h('div', { class: 'sc-time-split' },
        h('div', { class: 'sc-time-subrow' }, h('span', { class: 'sc-time-tag sc-p1 display' }, 'P1'), row1),
        h('div', { class: 'sc-time-subrow' }, h('span', { class: 'sc-time-tag sc-p2 display' }, 'P2'), row2),
      ),
    );
  };
  onTap(splitToggle, () => {
    tap();
    splitTime = !splitTime;
    persist();
    renderTime();
  });
  renderTime();

  const AI_ITEMS: { value: AiDifficulty | null; label: string }[] = [
    { value: null, label: '双人' },
    { value: 'easy', label: 'AI 萌新' },
    { value: 'normal', label: 'AI 标准' },
    { value: 'hard', label: 'AI 学霸' },
  ];
  const aiSwitch = h('div', { class: 'sc-ai-switch' });
  const syncAiUi = () => {
    aiSwitch.innerHTML = '';
    for (let i = 0; i < AI_ITEMS.length; i++) {
      (function (item) {
        const btn = h(
          'button',
          { class: 'sc-time-toggle sc-ai-btn' + (aiMode === item.value ? ' on' : ''), type: 'button' },
          item.label,
        );
        onTap(btn, () => {
          tap();
          aiMode = item.value;
          persist();
          syncAiUi();
        });
        aiSwitch.appendChild(btn);
      })(AI_ITEMS[i]);
    }
    name2.disabled = Boolean(aiMode);
    name2.placeholder = aiMode ? AI_PROFILES[aiMode].label + '（自动对战）' : 'P2（可不填）';
  };
  syncAiUi();

  localEnglishVoice(); // 提前触发系统语音列表加载，试听及开战时重新读取。
  let stopPreview: (() => void) | undefined;
  const preview = h('button', { type: 'button', class: 'sc-time-toggle', hidden: mode !== 'listen' }, '试听');
  const compare = h('button', { type: 'button', class: 'sc-time-toggle' }, '对比系统音');
  const syncPreview = () => {
    const hasClip = !!words.length && !!wordClip(words[0].en);
    preview.hidden = mode !== 'listen';
    preview.textContent = hasClip ? '试听样包' : '试听';
    compare.hidden = mode !== 'listen' || !hasClip;
  };
  const voiceHint = () => ctx.settings.muted ? '请先在主页开启声音' : '部分词未收录，请安装本地英语语音或选文字题';
  const ready = () => !ctx.settings.muted && (words.every(w => !!wordClip(w.en)) || !!localEnglishVoice());
  const previewWord = (system: boolean) => {
    stopPreview?.();
    const word = words[0]?.en;
    if (!word) { showToast('请先选词表'); return; }
    if (ctx.settings.muted) { showToast(voiceHint()); return; }
    if ((system || !wordClip(word)) && !localEnglishVoice()) { showToast('此设备没有可用的本地英语语音'); return; }
    showToast(word);
    stopPreview = (system ? readSystemWord : readLocalWord)(word, ok => { if (!ok) showToast('播放失败，请检查设备声音'); });
  };
  onTap(preview, () => previewWord(false));
  onTap(compare, () => previewWord(true));

  const right = h('div', { class: 'panel sc-setup-right' },
    h('div', { class: 'sc-sec' },
      h('div', { class: 'sc-sec-head' }, h('div', { class: 'sc-sec-title cn-strong' }, '题型'), h('div', null, preview, compare)),
      chipRow(MODE_ITEMS, () => mode, (v) => {
        mode = v;
        stopPreview?.();
        syncPreview();
        if (v === 'listen' && !ready()) showToast(voiceHint());
      }),
    ),
    h('div', { class: 'sc-sec' },
      h('div', { class: 'sc-sec-title cn-strong' }, '对局长度'),
      chipRow(HP_ITEMS, () => maxHp, (v) => { maxHp = v; }),
    ),
    h('div', { class: 'sc-sec' },
      h('div', { class: 'sc-sec-head' },
        h('div', { class: 'sc-sec-title cn-strong' }, '每题时间'),
        splitToggle,
      ),
      timeBody,
    ),
    h('div', { class: 'sc-sec' },
      h('div', { class: 'sc-sec-head' },
        h('div', { class: 'sc-sec-title cn-strong' }, '选角色'),
        aiSwitch,
      ),
      h('div', { class: 'sc-player-choice' },
        h('div', { class: 'sc-player-lab sc-p1' }, 'P1'),
        charRow('p1', () => p1Char, (id) => { p1Char = id; }),
      ),
      h('div', { class: 'sc-player-choice' },
        h('div', { class: 'sc-player-lab sc-p2' }, 'P2'),
        charRow('p2', () => p2Char, (id) => { p2Char = id; }),
      ),
    ),
    h('div', { class: 'sc-sec sc-sec-names' },
      h('div', { class: 'sc-sec-title cn-strong' }, '玩家名字'),
      h('div', { class: 'sc-name-row' },
        h('div', { class: 'sc-name-col' }, name1),
        h('div', { class: 'sc-name-col' }, name2),
      ),
    ),
  );

  const setName = (side: PlayerId, name: string) => {
    if (side === 'p1') name1.value = nameP1 = name;
    else name2.value = nameP2 = name;
    persist();
  };
  const pick1 = rosterButton('P1 选人', () => selectPlayer(root, '选择 P1 玩家', nameP2.trim(), name => setName('p1', name)));
  const pick2 = rosterButton('P2 选人', () => selectPlayer(root, '选择 P2 玩家', nameP1.trim(), name => setName('p2', name)));
  const draw = rosterButton('随机抽 2 人', () => {
    const pair = drawPair(loadRoster());
    if (!pair.length) { showToast('请在选人页编辑名单，至少添加两人'); return; }
    setName('p1', pair[0]);
    setName('p2', pair[1]);
  });
  const backBtn = h('button', { class: 'btn btn-ghost', type: 'button' }, '返回');
  const fightBtn = h('button', { class: 'btn btn-primary sc-fight-btn', type: 'button' }, '开战！');
  onTap(backBtn, () => {
    tap();
    ctx.go('home');
  });
  onTap(fightBtn, () => {
    tap();
    if (!selected.length) {
      showToast('请先选一份词表');
      return;
    }
    if (mode === 'listen' && !ready()) { showToast(voiceHint()); return; }
    const reason = validateForBattle(words);
    if (reason) {
      showToast(reason);
      return;
    }
    const config = buildBattleConfig();
    persist();
    const params: BattleParams = {
      listId: selected.length === 1 ? selected[0].id : 'merged:' + JSON.stringify(selected.map(list => list.id)),
      listName: selected.length === 1 ? selected[0].name : selected[0].name + '等 ' + selected.length + ' 份词表',
      words,
      config: config,
      chars: { p1: p1Char, p2: p2Char },
      names: { p1: nameP1, p2: aiMode ? AI_PROFILES[aiMode].label : nameP2 },
      ai: aiMode,
    };
    ctx.go('battle', params);
  });

  renderGrid();

  root.appendChild(left);
  root.appendChild(right);
  root.appendChild(
    h('div', { class: 'sc-setup-foot' }, backBtn, pick1, pick2, draw, fightBtn),
  );

  return () => {
    stopPreview?.();
    if (toastTimer) window.clearTimeout(toastTimer);
  };
};
