import { campClip } from '../../audio/camp-clips';
import sproutPortrait from '../../assets/chars/sprout-portrait.webp';
// 星火探索 · 第一关《消失的森林营地》界面
// 入口：大厅 → 星火远征 → 探索故事 → 去找营地 / 继续探索。
import type { MountFn } from '../../app';
import { canSpeakChinese, speakEnglish, speakChinese, stopSpeaking } from '../../audio/speech';
import { h, onTap } from '../common/dom';
import { decorateBackButton } from '../common/back-button';
import { icon } from '../common/icons';
import * as C from '../../core/modes/forest-camp';
import type { CampLocationId, DeviceId, GoodsId, HintDecision, HouseId, PartId, ReasonId, ReplyAttempt, TransportResult } from '../../core/modes/forest-camp';
import campMapUrl from '../../assets/forest-camp-map.webp';
import { guideButton } from '../common/guide';
import { getPlaytimeStatus, recordPlaytime } from '../../core/learning/playtime';
import { openRestLockModal } from '../modals/playtime-modal';

const SVG_OPEN = '<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">';
const ART: Record<string, string> = {
  mailbox: `${SVG_OPEN}<rect x="50" y="52" width="16" height="56" rx="4" fill="#6b4a2c"/><rect x="22" y="22" width="76" height="40" rx="10" fill="#3f8b94" stroke="#f3e3b5" stroke-width="4"/><rect x="34" y="34" width="44" height="7" rx="3.5" fill="#0b2830"/><path d="M84 22v-12l18 7-18 7Z" fill="#e8b24b"/></svg>`,
  photo: `${SVG_OPEN}<g transform="rotate(-5 60 60)"><rect x="22" y="26" width="76" height="68" rx="6" fill="#f3e0ac" stroke="#8a5a2b" stroke-width="5"/><rect x="32" y="38" width="56" height="40" rx="3" fill="#77bfc4"/><circle cx="48" cy="56" r="8" fill="#f5d08a"/><circle cx="72" cy="56" r="8" fill="#f5d08a"/><path d="M36 78c8-12 40-12 48 0Z" fill="#2c6670"/></g></svg>`,
  pinecone: `${SVG_OPEN}<path d="M72 34c26-4 36 18 26 36-8 14-28 14-34 0Z" fill="#c36b35"/><ellipse cx="52" cy="76" rx="20" ry="28" fill="#8a5327"/><path d="M38 66h28M36 78h32M40 90h24M62 56l6 40" stroke="#e0b06a" stroke-width="4" stroke-linecap="round"/><circle cx="60" cy="44" r="14" fill="#c98b55"/><circle cx="70" cy="38" r="8" fill="#c98b55"/><circle cx="66" cy="42" r="2.5" fill="#2a1a10"/></svg>`,
  telescope: `${SVG_OPEN}<path d="M56 66 34 106M56 66l22 40M56 66v42" stroke="#8a5a2b" stroke-width="8" stroke-linecap="round"/><g transform="rotate(-24 60 50)"><rect x="16" y="40" width="86" height="22" rx="8" fill="#e8b24b" stroke="#6b4315" stroke-width="4"/><rect x="90" y="44" width="12" height="14" rx="3" fill="#fff1c2"/></g></svg>`,
  plate: `${SVG_OPEN}<rect x="14" y="34" width="92" height="52" rx="10" fill="#8a5c34" stroke="#f0cf8d" stroke-width="4"/><path d="M60 39 66 53 83 54 70 65 74 80 60 72 46 80 50 65 37 54 54 53Z" fill="#ffdf8a"/><path d="M22 96h76" stroke="#5f3c1d" stroke-width="6" stroke-linecap="round"/></svg>`,
  bench: `${SVG_OPEN}<rect x="12" y="84" width="96" height="12" rx="5" fill="#7a4f2d"/><path d="M28 96v14M92 96v14" stroke="#7a4f2d" stroke-width="8" stroke-linecap="round"/><rect x="30" y="34" width="22" height="36" rx="5" fill="#6f8f5a"/><rect x="30" y="34" width="22" height="10" rx="4" fill="#e8b24b"/><circle cx="78" cy="44" r="15" fill="#ffe79a" stroke="#8a5a2b" stroke-width="4"/><rect x="72" y="58" width="12" height="18" rx="3" fill="#b9b3a0"/><path d="M60 76v10" stroke="#f5d36b" stroke-width="4" stroke-linecap="round"/></svg>`,
  battery: `${SVG_OPEN}<rect x="38" y="26" width="44" height="70" rx="10" fill="#3e8b62" stroke="#f3e3b5" stroke-width="4"/><rect x="46" y="18" width="28" height="10" rx="4" fill="#e8b24b"/><path d="M60 42l-9 18h9l-3 18 13-22h-9Z" fill="#fff1b8"/></svg>`,
  bulb: `${SVG_OPEN}<circle cx="60" cy="48" r="25" fill="#ffe79a" stroke="#f3e3b5" stroke-width="4"/><path d="M48 48l10 10 16-18" fill="none" stroke="#8a5a2b" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/><rect x="48" y="74" width="24" height="18" rx="5" fill="#b9b3a0"/><path d="M48 84h24" stroke="#7d7767" stroke-width="4"/></svg>`,
  crate: `${SVG_OPEN}<rect x="18" y="44" width="84" height="56" rx="8" fill="#a06d3c" stroke="#f0cf8d" stroke-width="4"/><path d="M18 62h84M42 44v56M78 44v56" stroke="#6f4a24" stroke-width="5"/><circle cx="60" cy="70" r="11" fill="#ffe79a"/><path d="M60 63v14M53 70h14" stroke="#8a5a2b" stroke-width="4" stroke-linecap="round"/></svg>`,
  boat: `${SVG_OPEN}<path d="M14 72h92l-14 26H30Z" fill="#9a6435" stroke="#f0cf8d" stroke-width="4"/><path d="M60 14v56" stroke="#6b4315" stroke-width="5" stroke-linecap="round"/><path d="M64 22l30 36H64Z" fill="#fff3d6" stroke="#d8c79e" stroke-width="3"/><path d="M56 34 32 58h24Z" fill="#f3c677"/></svg>`,
  ruler: `${SVG_OPEN}<rect x="38" y="12" width="44" height="96" rx="8" fill="#f3e3b5" stroke="#8a5a2b" stroke-width="4"/><path d="M38 30h20M38 44h14M38 58h20M38 72h14M38 86h20" stroke="#c0443c" stroke-width="4"/><path d="M58 44h24" stroke="#c0443c" stroke-width="3"/></svg>`,
  sign: `${SVG_OPEN}<rect x="54" y="48" width="12" height="60" rx="4" fill="#6b4a2c"/><rect x="18" y="18" width="84" height="48" rx="10" fill="#3b6f7a" stroke="#f3e3b5" stroke-width="4"/><path d="M32 34h36M32 48h56" stroke="#fff3d6" stroke-width="6" stroke-linecap="round"/></svg>`,
  basket: `${SVG_OPEN}<path d="M60 8v18" stroke="#e8d7aa" stroke-width="6"/><path d="M36 30h48l12 50c2 10-8 18-18 18H42c-10 0-20-8-18-18Z" fill="#b9854e" stroke="#f3e3b5" stroke-width="4"/><path d="M34 48h52M32 68h56M40 86h40M46 30l4 66M62 30v66" stroke="#7c5328" stroke-width="4"/></svg>`,
  scale: `${SVG_OPEN}<rect x="22" y="24" width="76" height="68" rx="14" fill="#44606a" stroke="#f3e3b5" stroke-width="4"/><circle cx="60" cy="56" r="21" fill="#fff3d6" stroke="#8a5a2b" stroke-width="4"/><path d="M60 56l12-12" stroke="#c0443c" stroke-width="5" stroke-linecap="round"/><circle cx="60" cy="56" r="4" fill="#2a1a10"/><path d="M40 98h40" stroke="#8a5a2b" stroke-width="8" stroke-linecap="round"/></svg>`,
  crank: `${SVG_OPEN}<circle cx="52" cy="60" r="30" fill="none" stroke="#e8b24b" stroke-width="8"/><circle cx="52" cy="60" r="7" fill="#e8b24b"/><path d="M82 60h22v-26" stroke="#f3e3b5" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/><circle cx="104" cy="34" r="9" fill="#c0443c"/></svg>`,
  hut: `${SVG_OPEN}<path d="M12 56 60 16l48 40Z" fill="#c35a3d" stroke="#f3e3b5" stroke-width="4"/><rect x="26" y="56" width="68" height="46" rx="4" fill="#e3c48c" stroke="#8a5a2b" stroke-width="4"/><rect x="52" y="72" width="18" height="30" rx="3" fill="#6b4a2c"/><circle cx="40" cy="72" r="8" fill="#ffe79a"/><path d="M60 16v-8" stroke="#e8b24b" stroke-width="6" stroke-linecap="round"/></svg>`,
  tower: `${SVG_OPEN}<path d="M20 58 60 8l40 50Z" fill="#3c6f7c" stroke="#f3e3b5" stroke-width="4"/><path d="M34 58h52l8 48H26Z" fill="#f5f0e1" stroke="#8a5a2b" stroke-width="4"/><path d="M34 74h52M34 92h52" stroke="#c8b995" stroke-width="4"/><circle cx="60" cy="52" r="11" fill="#ffe18a"/><path d="M60 52 6 30M60 52l54-22" stroke="#ffe18a" stroke-width="3" stroke-dasharray="6 6" opacity=".7"/></svg>`,
  letter: `${SVG_OPEN}<rect x="16" y="30" width="88" height="62" rx="8" fill="#fff3d6" stroke="#8a5a2b" stroke-width="4"/><path d="M18 36 60 66l42-30" fill="none" stroke="#c89b58" stroke-width="4" stroke-linejoin="round"/><circle cx="60" cy="66" r="9" fill="#c0443c"/></svg>`,
  chime: `${SVG_OPEN}<path d="M60 5v106" stroke="#ffdf8a" stroke-width="4"/><path d="M22 56Q26 13 60 13T98 56Z" fill="#75dbcc" stroke="#fff0ba" stroke-width="4"/><circle cx="60" cy="60" r="8" fill="#ffd36e"/><path d="M50 78h20l-2 37-9-7-10 7Z" fill="#fa9770"/></svg>`,
  tent: `${SVG_OPEN}<path d="M10 98 60 18l50 80Z" fill="#3f7f8a" stroke="#f3e3b5" stroke-width="4"/><path d="M60 40 42 98h36Z" fill="#0f2b33"/><path d="M60 18v-8" stroke="#e8b24b" stroke-width="5"/></svg>`,
};

const RESULT_LABEL: Record<string, string> = { missing: '还缺货', overload: '超载', success: '成功', 'need-reason': '待贴牌' };

function goodNames(ids: readonly GoodsId[]): string {
  return ids.map((g) => C.GOODS[g].name).join('＋');
}

function attemptSummary(a: ReplyAttempt): string {
  const house = C.HOUSE_NAMES[a.house];
  return house + ' ＋ ' + a.cards.map((c) => C.EVIDENCE[c].short).join('＋') + ' → ' + (a.ok ? '收到维修单' : '没寄对');
}

function planText(snap: C.PlanSnapshot): string {
  if (snap.device === 'boat') {
    return `小船：${goodNames(snap.boat)}（${C.slotsOf(snap.boat)} 格）`;
  }
  const rows: string[] = [];
  snap.baskets.forEach((b, i) => { if (b.length) rows.push(`第${i + 1}篮 ${goodNames(b)}`); });
  return `吊篮：${rows.join('；')}`;
}

function lampText(r: C.LampTestRecord): string {
  const b = r.battery === 'good' ? '好电池' : '旧电池';
  const l = r.bulb === 'good' ? '好灯泡' : '旧灯泡';
  return `${b}＋${l} → ${r.lit ? '亮' : '灭'}`;
}

export const mountForestCamp: MountFn = (root, ctx) => {
  ctx.audio.startBgm('explore');

  // 护眼限时：进入时检查；中途到达可完成本局，重新开始需再次检查
  if (getPlaytimeStatus().locked) {
    root.innerHTML = '';
    root.className = 'fc-root fc-lowfx';
    const home = h('button', { type: 'button', class: 'btn btn-primary fc-btn' }, '回大厅');
    onTap(home, () => ctx.go('home'));
    root.appendChild(h('div', { class: 'fc-blocked' },
      h('h1', { class: 'cn-strong' }, '先休息一下眼睛'),
      h('p', null, '护眼时间到了。今天的探索进度已经保存，休息后再回来接着找营地。'),
      home));
    const close = openRestLockModal(root, ctx, {
      onUnlocked: () => ctx.go('camp'),
      restLabel: '好的，回大厅',
      onRest: () => ctx.go('home'),
    });
    return () => { close(); };
  }
  let sessionAt = Date.now();
  const flushSession = () => {
    const now = Date.now();
    const ms = now - sessionAt;
    sessionAt = now;
    if (ms > 0) recordPlaytime(ms);
  };
  if (typeof window !== 'undefined') window.addEventListener('pagehide', flushSession);

  // ---------- 本地界面状态 ----------
  let run: C.CampRun;
  let view: 'scene' | 'desk' | 'recap' | 'commission' | 'parcel' | 'tickets' = 'scene';
  let historyIndex = 0;
  let observedStep: C.ObservationStep = 'team';
  let returnFocus = '';
  let overlay: 'objects' | 'observe' | 'note' | 'hint' | 'pause' | 'reason' | 'restart' | 'info' | 'letter' | null = null;
  let info: { title: string; lines: string[]; art?: string } | null = null;
  let pendingAction: 'trial' | 'depart' | null = null;
  let dialog: { name: string; text: string } = { name: '团团', text: '湖上有三盏灯在闪……' };
  let justDelivered = false;
  let storageOk = true;
  let selectedGood: GoodsId | null = null;
  let showWords = false;
  let playingSignal: HouseId | null = null;
  let lowFx = Boolean(ctx.settings.lowFx);

  const loaded = C.loadCampRun();
  if (loaded) {
    run = loaded.run;
    if (loaded.repaired) dialog = { name: '团团', text: loaded.message };
    if (run.transport.mainDelivered) {
      view = 'recap';
      if (!loaded.repaired) dialog = { name: '芽', text: C.campLetter(run.transport) };
    }
    else if (run.boxPart && run.transport.commissionStarted) view = 'desk';
  } else {
    run = C.createCampRun();
    dialog = { name: '团团', text: '帐篷呢？昨天大家还在这儿呀。' };
  }
  const player = C.campPlayerKey();
  let last = Date.now();
  let timedStep = C.observationStep(run);
  let counting = !document.hidden;
  function tick(): void {
    const now = Date.now();
    if (counting) run.observations[timedStep].ms += Math.max(0, now - last);
    last = now;
    timedStep = C.observationStep(run);
    counting = !document.hidden && !['note', 'observe', 'pause', 'restart'].includes(overlay || '');
  }
  save();
  if (run.transport.mainDelivered) C.saveCampKeepsake(run);

  function save(): void {
    tick();
    storageOk = C.saveCampRun(run, player);
  }
  const guideEntry = guideButton(root, ctx, 'camp');

  function bind(el: HTMLElement, fn: () => void): void {
    onTap(el, () => fn());
  }

  function btn(label: string | HTMLElement, cls: string, fn: () => void, focus?: string): HTMLButtonElement {
    const b = h('button', { type: 'button', class: 'btn fc-btn ' + cls, 'data-focus': focus || undefined }, label);
    bind(b, () => { ctx.audio.play('tap'); fn(); });
    return b;
  }

  function openInfo(title: string, lines: string[], art?: string): void {
    info = { title, lines, art };
    overlay = 'info';
    render();
  }

  function render(): void {
    tick();
    let focusKey = (document.activeElement as HTMLElement | null)?.getAttribute?.('data-focus') || '';
    const wasOpen = !!root.querySelector('.fc-overlay');
    if (overlay && !wasOpen) returnFocus = focusKey;
    if (!overlay && wasOpen) focusKey = returnFocus;
    const low = lowFx || Boolean(ctx.settings.lowFx);
    root.innerHTML = '';
    root.className = 'fc-root' + (low ? ' fc-lowfx' : '');
    root.append(renderTop(), renderMain(), renderBottom());
    if (overlay) root.appendChild(renderOverlay());
    const scope = root.querySelector('.fc-overlay') || root;
    const target = scope.querySelector<HTMLElement>('[data-focus="' + focusKey + '"]');
    if (target) target.focus();
    else if (overlay || focusKey) scope.querySelector<HTMLElement>('button:not(:disabled)')?.focus();
    // 灯号演示只播一次：类名已写进刚渲染的节点，下次渲染不再重复闪烁
    playingSignal = null;
  }

  // ---------- 顶部栏 ----------
  function renderTop(): HTMLElement {
    const onMap = view === 'scene' && !run.location;
    const extra = view === 'parcel' || view === 'tickets';
    const back = decorateBackButton(btn(extra ? '返回回信' : onMap ? '回大厅' : '回地图', 'fc-back', () => {
      if (overlay) { overlay = null; render(); return; }
      if (extra) return extraPage('recap');
      if (onMap) { ctx.go('home'); return; }
      C.goMap(run);
      view = 'scene';
      justDelivered = false;
      selectedGood = null;
      save();
      render();
    }, 'top-back'));

    const goal = h('div', { class: 'fc-goal' }, justDelivered ? '送到湖心营地啦！' : extra ? '营地回信 · 选玩' : C.currentGoal(run));
    const noteCount = C.CLUES.filter((k) => run.evidence[k]).length;
    const noteBtn = btn('手记 ' + noteCount + '/2', 'fc-note-btn', () => { overlay = 'note'; render(); }, 'top-note');
    const pauseBtn = btn('暂停', 'fc-pause-btn', () => { overlay = 'pause'; render(); }, 'top-pause');
    const right = h('div', { class: 'fc-top-right' },
      !storageOk || player === '_guest' ? h('span', { class: 'fc-temp' }, '本次暂存') : null,
      view === 'scene' && run.location ? btn('找物件', 'fc-note-btn', () => {
        overlay = 'objects'; render();
      }, 'find-objects') : null,
      guideEntry, noteBtn, pauseBtn);
    return h('header', { class: 'fc-top' }, back, goal, right);
  }

  // ---------- 中间：地图 / 场景 / 装货桌 / 复盘 / 新委托 ----------
  function renderMain(): HTMLElement {
    const stage = h('main', { class: 'fc-stage' });
    if (view === 'parcel') { stage.appendChild(renderParcel()); return stage; }
    if (view === 'tickets') { stage.appendChild(renderTickets()); return stage; }
    if (view === 'desk') { stage.appendChild(renderDesk()); return stage; }
    if (view === 'recap') { stage.appendChild(renderRecap()); return stage; }
    if (view === 'commission') { stage.appendChild(renderCommission()); return stage; }
    if (!run.location) { stage.appendChild(renderMap()); return stage; }
    stage.appendChild(renderScene(run.location));
    return stage;
  }

  function mapStatus(id: CampLocationId): string {
    if (id === 'camp') return run.evidence.note ? '便条已收好' : '邮筒在晃';
    if (id === 'lookout') return run.evidence.signal ? '看过灯号牌' : '三盏灯在闪';
    if (id === 'shed') return run.boxPart ? '零件盒已封好' : run.located ? '可以试灯了' : '检修台';
    if (id === 'dock') return '小船 · 7 格';
    if (id === 'cable') return '吊篮 · 每篮 4 格';
    return run.located ? (run.transport.mainDelivered ? '塔灯亮着' : '放大查看') : '雾里看不清';
  }

  function renderMap(): HTMLElement {
    const wrap = h('div', { class: 'fc-map-stage', style: { backgroundImage: `url(${campMapUrl})` } });
    const spots: { id: CampLocationId; x: number; y: number; art: string; label: string }[] = [
      { id: 'camp', x: 15.6, y: 72, art: 'tent', label: '旧营地' },
      { id: 'lookout', x: 24.5, y: 28, art: 'telescope', label: '观景台' },
      { id: 'shed', x: 46.6, y: 77, art: 'bench', label: '修理棚' },
      { id: 'dock', x: 74.2, y: 76, art: 'boat', label: '芦苇码头' },
      { id: 'cable', x: 79.5, y: 27, art: 'basket', label: '松树索站' },
      { id: 'island', x: 56.5, y: 39, art: 'tower', label: '湖心营地' },
    ];
    spots.forEach((s) => {
      const locked = s.id === 'island' && !run.located;
      const visited = run.visited[s.id];
      const b = h('button', {
        type: 'button', class: 'fc-landmark' + (locked ? ' locked' : '') + (visited ? ' visited' : ''),
        style: { left: s.x + '%', top: s.y + '%' }, 'data-focus': 'map-' + s.id,
        'aria-label': s.label + '，' + mapStatus(s.id),
      },
        h('span', { class: 'fc-lm-art', html: ART[s.art] }),
        h('span', { class: 'fc-lm-name' }, s.label),
        h('span', { class: 'fc-lm-status' }, mapStatus(s.id)));
      bind(b, () => { ctx.audio.play('tap'); enterLocation(s.id); });
      wrap.appendChild(b);
    });
    wrap.appendChild(h('div', { class: 'fc-map-compass' }, h('span', { class: 'fc-compass-n' }, '北'), h('span', { class: 'fc-compass-arrow' }, '↑')));
    wrap.appendChild(h('div', { class: 'fc-map-caption' }, '点一处地标去看看。雾把帐篷藏起来了，但灯还看得见。'));
    if (!run.located && run.visited.camp && run.visited.lookout) {
      wrap.appendChild(h('div', { class: 'fc-map-tip' }, '读邮筒里的便条，再去观景台看灯号牌。'));
    }
    return wrap;
  }

  function introFor(id: CampLocationId): string {
    if (id === 'camp') return run.found.mailbox ? '邮筒空空的，便条已经收进手记。' : '帐篷呢？昨天大家还在这儿呀。';
    if (id === 'lookout') return '三座小屋的灯轮流闪。记住它们在哪里、怎么闪。';
    if (id === 'shed') return run.boxPart ? '零件盒封好了，货单上写着：灯座 3 格、灯罩 2 格、零件盒 2 格。' : run.located ? '台灯灭了。换一个好零件试试灯。' : '等湖上的维修单。去观景台找找他们。';
    if (id === 'dock') return '小船每船最多 7 格，一次送齐，只有一艘船。';
    if (id === 'cable') return '每篮最多 4 格，两篮同时出发。';
    return run.transport.mainDelivered ? '塔灯亮了！雾散开，队员正在展开帐篷。' : '维修单上写着：塔灯灭了，要换坏的零件。';
  }

  function enterLocation(id: CampLocationId): void {
    if (id === 'island' && !run.located) {
      dialog = { name: '团团', text: '雾太大了，看不清湖心。先找到芽的小队，再放大看看。' };
      render();
      return;
    }
    C.goLocation(run, id);
    view = 'scene';
    justDelivered = false;
    selectedGood = null;
    playingSignal = null;
    if (id === 'island' && run.transport.mainDelivered) {
      view = 'recap';
      dialog = { name: '团团', text: '塔灯亮着，营地就在雾后面。' };
    } else if (id === 'island' && run.boxPart) {
      dialog = { name: '团团', text: introFor('island') };
    } else {
      dialog = { name: '团团', text: introFor(id) };
    }
    save();
    render();
  }

  function renderScene(id: CampLocationId): HTMLElement {
    if (id === 'camp') return renderCamp();
    if (id === 'lookout') return renderLookout();
    if (id === 'shed') return renderShed();
    if (id === 'dock') return renderDock();
    if (id === 'cable') return renderCable();
    return renderIsland();
  }

  function sceneHead(id: CampLocationId, extra?: HTMLElement | null): HTMLElement {
    const loc = C.CAMP_LOCATIONS.filter((l) => l.id === id)[0];
    return h('div', { class: 'fc-scene-head' },
      h('span', { class: 'fc-scene-title' }, loc.name),
      h('span', { class: 'fc-scene-blurb' }, loc.blurb),
      extra || null);
  }

  function objBtn(artKey: string, name: string, hint: string, fn: () => void, focus: string, extraClass?: string): HTMLButtonElement {
    const b = h('button', { type: 'button', class: 'fc-obj' + (extraClass ? ' ' + extraClass : ''), 'data-focus': focus },
      h('span', { class: 'fc-obj-art', html: ART[artKey] }),
      h('span', { class: 'fc-obj-name' }, name),
      hint ? h('span', { class: 'fc-obj-hint' }, hint) : null);
    bind(b, () => { ctx.audio.play('tap'); fn(); });
    return b;
  }

  // ----- 旧营地 -----
  function renderCamp(): HTMLElement {
    const box = h('div', { class: 'fc-scene fc-scene-camp' });
    box.appendChild(sceneHead('camp'));
    const objects = h('div', { class: 'fc-objects' },
      objBtn('mailbox', '邮筒', run.evidence.note ? '便条已收进手记' : '轻轻晃了一下', () => {
        const text = C.inspectMailbox(run);
        save();
        dialog = { name: '芽的便条', text };
        openInfo('队长便条', [text, '—— 芽', '便条收进了手记。'], 'letter');
      }, 'obj-mailbox', !run.found.mailbox && !lowFx ? 'shake' : ''),
      objBtn('photo', '旧合影', run.evidence.photo ? '背面写着：昨天' : '相框背面有字', () => {
        const text = C.inspectPhoto(run);
        save();
        dialog = { name: '团团', text };
        openInfo('昨天的合影', [text, '今天的线索还在别处。'], 'photo');
      }, 'obj-photo'),
      objBtn('pinecone', '松果', run.found.pinecone ? '松鼠又探出头' : '松鼠抱着松果', () => {
        const text = C.inspectPinecone(run);
        save();
        dialog = { name: '团团', text };
        render();
      }, 'obj-pinecone'));
    box.appendChild(objects);
    box.appendChild(h('div', { class: 'fc-scene-foot' }, '点一点场景里的东西。找到的东西会收进右上角的「手记」。'));
    return box;
  }

  // ----- 观景台 -----
  function renderLookout(): HTMLElement {
    const wrap = h('div', { class: 'fc-scene fc-lookout-wrap' });
    const left = h('section', { class: 'fc-lookout-left' });
    left.appendChild(sceneHead('lookout'));
    const tools = h('div', { class: 'fc-lookout-tools' },
      h('button', { type: 'button', class: 'fc-tool', 'data-focus': 'obj-telescope' },
        h('span', { class: 'fc-tool-art', html: ART.telescope }),
        h('span', null, run.found.telescope ? '望远镜：再看三座屋' : '望远镜：看三座小屋')),
      h('button', { type: 'button', class: 'fc-tool' + (run.evidence.signal ? ' got' : ''), 'data-focus': 'obj-plate' },
        h('span', { class: 'fc-tool-art', html: ART.plate }),
        h('span', null, run.evidence.signal ? '今天的灯号  ' + C.signalWord(run) : '灯号牌：芽的小队')));
    const toolButtons = tools.querySelectorAll('button');
    bind(toolButtons[0] as HTMLElement, () => {
      ctx.audio.play('tap');
      const text = C.inspectTelescope(run);
      save(); dialog = { name: '团团', text }; render();
    });
    bind(toolButtons[1] as HTMLElement, () => {
      ctx.audio.play('tap');
      const text = C.inspectPlate(run);
      save(); dialog = { name: '团团', text }; render();
    });
    left.appendChild(tools);

    const horizon = h('div', { class: 'fc-horizon' });
    horizon.appendChild(h('div', { class: 'fc-compass' }, '北 ↑'));
    horizon.appendChild(h('div', { class: 'fc-tower' },
      h('span', { class: 'fc-tower-art', html: ART.tower }),
      h('span', { class: 'fc-tower-name' }, '白塔'),
      h('span', { class: 'fc-east-arrow' }, '右 →')));
    C.campHouses(run.signalCount).forEach((house) => {
      const selected = run.replyHouse === house.id;
      const playing = playingSignal === house.id && !lowFx && !ctx.settings.lowFx && !ctx.settings.muted;
      const name = C.HOUSE_NAMES[house.id];
      const pos = { x: house.left ? 2 : 68, y: house.left ? 25 : house.top ? 2 : 51 };
      const pick = h('button', {
        type: 'button', class: 'fc-house-pick' + (selected ? ' on' : ''), 'data-focus': 'house-' + house.id,
        'aria-pressed': String(selected),
      },
        h('span', { class: 'fc-house-art', html: ART.hut }),
        h('span', { class: 'fc-house-name' }, (run.located && house.id === C.TARGET_HOUSE ? '⚑ ' : '') + name),
        h('span', { class: 'fc-signal' + (playing ? ' playing' : ''), 'aria-label': house.count + ' 下' },
          Array.from({ length: house.count }, (_, i) => h('span', { class: 'fc-sig', style: { animationDelay: (i * .5) + 's' } }))));
      bind(pick, () => {
        ctx.audio.play('tap');
        C.chooseHouse(run, house.id);
        playingSignal = house.id;
        dialog = { name: '团团', text: `选中${name}。它的灯号：${house.count} 下。` };
        save(); render();
      });
      horizon.appendChild(h('div', { class: 'fc-house' + (selected ? ' on' : ''), style: { left: pos.x + '%', top: pos.y + '%' } }, pick));
    });
    left.appendChild(horizon);
    wrap.appendChild(left);

    // 右侧：给芽的回信
    const letter = h('section', { class: 'fc-letter' });
    letter.appendChild(h('div', { class: 'fc-letter-title' }, '给芽的回信'));
    const listen = (word: string) => {
      if (ctx.settings.muted || !speakEnglish(word, ctx.settings.muted)) {
        dialog = { name: '团团', text: showWords ? '数一数单词下的圆点。' : '可以点「看图」，数一数圆点。' };
        render();
        return;
      }
      run.heardSignal = true;
      run.observations.team.english++;
      save();
    };
    letter.appendChild(btn(run.evidence.note ? '信里说：在白塔右边' : '去旧营地找邮筒', 'fc-clue', () => {
      if (!run.evidence.note) return enterLocation('camp');
      openInfo('芽的便条', [C.EVIDENCE.note.text], 'letter');
    }, 'ev-note'));
    if (!run.evidence.signal) {
      letter.appendChild(btn('查看灯号牌', 'fc-clue', () => {
        dialog = { name: '团团', text: C.inspectPlate(run) };
        save(); render();
      }, 'ev-signal'));
    } else {
      const word = C.signalWord(run);
      letter.appendChild(h('div', { class: 'fc-code-row' },
        h('img', { src: sproutPortrait, alt: '芽' }),
        btn('听 ' + word, 'fc-clue', () => listen(word), 'hear-signal'),
        btn(showWords ? '收起' : '看图', 'fc-clue', () => {
          showWords = !showWords;
          if (showWords) { run.usedSignalGuide = true; run.observations.team.pictures++; }
          save(); render();
        }, 'show-words')));
      if (showWords) letter.appendChild(h('div', { class: 'fc-code-row' },
        C.SIGNAL_WORDS.map((w, i) => btn(h('span', null, w, h('small', null, '●'.repeat(i + 1))),
          'fc-clue', () => listen(w), 'hear-' + w))));
    }
    const houseName = run.replyHouse ? C.HOUSE_NAMES[run.replyHouse] : '';
    letter.appendChild(h('div', { class: 'fc-reply-picked' }, run.located ? '芽的队旗升起来了！' : houseName ? '给' + houseName + '发信？' : '点一座小屋，再点一次重看。'));
    const send = btn(run.located ? '去修理棚' : '发信', 'btn-primary fc-send', () => {
      if (run.located) return enterLocation('shed');
      const r = C.sendReply(run);
      if (r.code === 'signal') playingSignal = 'fengling';
      save();
      ctx.audio.play(r.ok ? 'correct' : 'wrong');
      dialog = { name: r.ok ? '芽' : '团团', text: r.message };
      render();
    }, 'send-letter');
    letter.appendChild(send);
    if (!run.located && run.lastReply && run.lastReply.house === run.replyHouse) {
      letter.appendChild(h('div', { class: 'fc-reply-feedback no' }, run.lastReply.message));
    }
    if (run.located) {
      letter.appendChild(h('div', { class: 'fc-repair-slip' },
        h('strong', null, '维修单'), '电池和灯泡只有一件坏了。去修理棚试试！'));
    }
    wrap.appendChild(letter);
    return wrap;
  }

  // ----- 修理棚 -----
  function renderShed(): HTMLElement {
    const box = h('div', { class: 'fc-scene fc-shed' });
    if (!run.located) {
      box.appendChild(sceneHead('shed'));
      box.appendChild(h('div', { class: 'fc-empty-panel' },
        h('span', { class: 'fc-empty-art', html: ART.bench }),
        h('h3', null, '检修台还等着维修单'),
        h('p', null, '等湖上的维修单。去观景台找找他们。'),
        btn('去观景台', 'btn-primary fc-btn', () => { ctx.audio.play('tap'); enterLocation('lookout'); }, 'go-lookout')));
      return box;
    }
    const lastTest = run.lampTests.length ? run.lampTests[run.lampTests.length - 1] : null;
    const tested = lastTest && lastTest.battery === run.parts.battery && lastTest.bulb === run.parts.bulb;
    const lit = !!run.boxPart || !!(tested && lastTest.lit);
    const pending = !tested && !run.boxPart && (run.parts.battery === 'good' || run.parts.bulb === 'good');
    function swap(part: PartId) {
      const other = part === 'battery' ? 'bulb' : 'battery';
      const restoring = run.parts[other] === 'good';
      if (!C.installGood(run, part)) return;
      ctx.audio.play('tap');
      dialog = { name: '团团', text: (restoring ? '放回原来的零件，再换一个。' : '') + '换上了' + C.PARTS[part].goodName + '，点「试一试」。' };
      save(); render();
    }
    box.appendChild(sceneHead('shed'));

    // 检修台
    const bench = h('section', { class: 'fc-bench' });
    bench.appendChild(h('div', { class: 'fc-panel-title' }, '检修台'));
    const lamp = h('div', { class: 'fc-lamp' + (lit ? ' lit' : '') + (lowFx ? ' still' : '') },
      h('span', { class: 'fc-lamp-glow' }),
      h('span', { class: 'fc-lamp-art', html: ART.bulb }),
      h('strong', { class: 'fc-lamp-label', 'aria-live': 'polite' }, lit ? '亮了' : pending ? '等你试' : '灭'));
    bench.appendChild(lamp);
    const parts: PartId[] = ['battery', 'bulb'];
    const slots = parts.map(part => {
      const good = run.parts[part] === 'good';
      const slot = h('button', {
        type: 'button', title: C.PARTS[part].slot, class: 'fc-slot ' + run.parts[part], 'data-focus': 'slot-' + part,
        'aria-pressed': String(good),
      },
        h('span', { class: 'fc-slot-art', html: ART[part] }),
        h('span', { class: 'fc-slot-state' }, (good ? '好' : '旧') + C.PARTS[part].name));
      slot.disabled = !!run.boxPart;
      bind(slot, () => swap(part));
      return slot;
    });
    const controls = h('div', { class: 'fc-lamp-controls' },
      btn('试一试', 'btn-primary fc-btn', () => {
        if (run.boxPart) { dialog = { name: '团团', text: '零件盒已经封好了。' }; render(); return; }
        const r = C.testLamp(run);
        save();
        ctx.audio.play(r.lit ? 'correct' : 'tap');
        dialog = { name: '团团', text: r.lit ? '灯亮了！刚才换下了哪个旧零件？' : r.replacement ? '灯没亮。只有一件坏了，你觉得是哪件？' : '灯没亮。两件都还是旧的。' };
        render();
      }, 'test-lamp'),
      btn('还原', 'fc-btn', () => {
        if (run.boxPart) return;
        C.resetParts(run); save();
        dialog = { name: '团团', text: '把零件放回原位，又变回最初的样子。' };
        render();
      }, 'reset-lamp'));
    bench.appendChild(h('div', { class: 'fc-slots' }, slots));
    if (!run.boxPart) bench.appendChild(controls);
    bench.appendChild(h('div', { class: 'fc-history-title' }, '点图卡重看 · 圈里是换上的好零件'));
    const hist = h('div', { class: 'fc-test-history' });
    C.lampCards(run).forEach((rec, i) => {
      const title = i === 0 ? '最初' : rec.battery === 'good' ? '换电池' : '换灯泡';
      const card = h('button', { type: 'button', class: 'fc-test-chip' + (rec.lit ? ' lit' : ''),
        'aria-label': title + '，' + lampText(rec), 'data-focus': 'lamp-card-' + i },
        h('span', null, title),
        h('span', { class: 'fc-pair' }, parts.map(part => h('span', { class: rec[part], html: ART[part] }))),
        h('strong', null, rec.lit ? '亮' : '灭'));
      bind(card, () => openInfo(title, [lampText(rec)], i === 0 ? 'bench' : rec.battery === 'good' ? 'battery' : 'bulb'));
      hist.appendChild(card);
    });
    bench.appendChild(hist);
    box.appendChild(bench);

    // 备用品
    const shelf = h('section', { class: 'fc-shelf' });
    shelf.appendChild(h('div', { class: 'fc-panel-title' }, '备用品'));
    parts.forEach(part => {
      const spare = h('button', { type: 'button', class: 'fc-spare', 'data-focus': 'spare-' + part },
        h('span', { class: 'fc-spare-art', html: ART[part] }),
        h('span', { class: 'fc-spare-name' }, C.PARTS[part].goodName));
      spare.disabled = !!run.boxPart;
      bind(spare, () => swap(part));
      shelf.appendChild(spare);
    });
    shelf.appendChild(h('div', { class: 'fc-dim fc-shelf-note' }, '底座是好的。两个旧零件里只有一个坏了。每次换一个。'));
    box.appendChild(shelf);

    // 装箱台
    const pack = h('section', { class: 'fc-pack' });
    pack.appendChild(h('div', { class: 'fc-panel-title' }, '装进盒子'));
    if (!run.boxPart) {
      pack.appendChild(h('div', { class: 'fc-box-art', html: ART.crate }));
      pack.appendChild(h('div', { class: 'fc-pack-hint' }, run.testedReplacement ? '带哪一件？选好后，小灯会再试一次。' : '先换一个好零件，点「试一试」。'));
      const b1 = btn('装好电池', 'fc-btn', () => verifyBox('battery'), 'verify-battery');
      const b2 = btn('装好灯泡', 'fc-btn', () => verifyBox('bulb'), 'verify-bulb');
      if (!run.testedReplacement) { b1.disabled = true; b2.disabled = true; }
      pack.append(h('div', { class: 'fc-pack-actions' }, b1, b2));
    } else {
      pack.appendChild(h('div', { class: 'fc-box-art sealed', html: run.boxPart === 'battery' ? ART.battery : ART.bulb }));
      pack.appendChild(h('div', { class: 'fc-pack-ok' }, '零件盒封好了：里面装着好' + C.PARTS[run.boxPart].name + '。'));
      const goodsList = h('div', { class: 'fc-goods-list' });
      C.orderGoods('main').forEach((g) => goodsList.appendChild(h('span', { class: 'fc-goods-pill' }, `${C.GOODS[g].name} ${C.GOODS[g].slots} 格`)));
      pack.appendChild(h('div', { class: 'fc-history-title' }, '货单（三件都要送到）'));
      pack.appendChild(goodsList);
      pack.appendChild(h('div', { class: 'fc-pack-hint' }, '去芦苇码头或松树索站，把三件货送过湖。'));
      pack.append(h('div', { class: 'fc-pack-actions' },
        btn('去芦苇码头', 'btn-primary fc-btn', () => { ctx.audio.play('tap'); enterLocation('dock'); }, 'to-dock'),
        btn('去松树索站', 'fc-btn', () => { ctx.audio.play('tap'); enterLocation('cable'); }, 'to-cable')));
    }
    box.appendChild(pack);
    return box;
  }

  function verifyBox(part: PartId): void {
    const r = C.selectBoxPart(run, part);
    save();
    ctx.audio.play(r.ok ? 'correct' : 'wrong');
    dialog = { name: r.ok ? '芽' : '团团', text: r.message };
    render();
  }

  // ----- 码头 / 索站 -----
  function stationOpen(prefer: DeviceId): void {
    if (!run.boxPart) {
      dialog = { name: '团团', text: '先到修理棚备好零件盒，拿到货单再来装货。' };
      render();
      return;
    }
    if (C.placedGoods(run).length === 0 && run.transport.device !== prefer) C.setDevice(run, prefer);
    if (run.location !== (prefer === 'boat' ? 'dock' : 'cable')) {
      C.goLocation(run, prefer === 'boat' ? 'dock' : 'cable');
    }
    view = 'desk';
    selectedGood = null;
    dialog = { name: '团团', text: '点左边一件货物拿起，再点' + (run.transport.device === 'boat' ? '船舱' : '一只篮子') + '放下。' };
    save();
    render();
  }

  function renderDock(): HTMLElement {
    const box = h('div', { class: 'fc-scene fc-station' });
    box.appendChild(sceneHead('dock'));
    const objects = h('div', { class: 'fc-objects' },
      objBtn('boat', '小船', run.boxPart ? (run.transport.mainDelivered ? '已送过货' : '点开装货桌') : '空空的', () => {
        if (run.transport.mainDelivered && run.transport.commissionDone) {
          dialog = { name: '团团', text: '三件货都送到了，小船安静地靠在码头。' }; render(); return;
        }
        stationOpen('boat');
      }, 'obj-boat'),
      objBtn('ruler', '水线标尺', '每船最多 7 格', () => {
        dialog = { name: '团团', text: '水线到红色刻度就不能再加了。小船最多装 7 格。' }; render();
      }, 'obj-ruler'),
      objBtn('sign', '航程牌', '一次送齐', () => {
        dialog = { name: '团团', text: '小船只能送一次，记得带齐货物。' }; render();
      }, 'obj-sign'));
    box.appendChild(objects);
    box.appendChild(h('div', { class: 'fc-plaque' },
      h('strong', null, '设备牌 · 小船'), readButton('货物上限：每船 7 格。规则：一次送齐。只有一艘船，不能来回跑第二趟。'),
      h('span', null, '货物上限：每船 7 格'),
      h('span', null, '规则：一次送齐'),
      h('span', null, '只有一艘船，不能来回跑第二趟。')));
    if (run.boxPart) box.appendChild(h('div', { class: 'fc-station-cta' }, btn(run.transport.mainDelivered && run.transport.order === 'main' ? '再试一次小船路线' : '打开小船装货桌', 'btn-primary fc-btn', () => { ctx.audio.play('tap'); stationOpen('boat'); }, 'open-desk-boat')));
    return box;
  }

  function renderCable(): HTMLElement {
    const box = h('div', { class: 'fc-scene fc-station' });
    box.appendChild(sceneHead('cable'));
    const objects = h('div', { class: 'fc-objects' },
      objBtn('basket', '空篮', run.boxPart ? (run.transport.mainDelivered ? '已送过货' : '点开装货桌') : '点空篮试试', () => {
        if (run.transport.mainDelivered && run.transport.commissionDone) {
          dialog = { name: '团团', text: '篮子里还挂着一只小风铃，是芽系上的。' }; render(); return;
        }
        if (!run.boxPart) { dialog = { name: '团团', text: '空篮可以先去湖心再回来，但还没有货单，先到修理棚看看。' }; render(); return; }
        stationOpen('basket');
      }, 'obj-basket'),
      objBtn('scale', '格子尺', '每篮最多 4 格', () => {
        dialog = { name: '团团', text: '每只篮子单独数格，一篮最多装 4 格。' }; render();
      }, 'obj-scale'),
      objBtn('crank', '摇柄', '试摇空篮', () => {
        const text = C.inspectCrank(run);
        save(); dialog = { name: '团团', text }; render();
      }, 'obj-crank', run.found.crankDemo && !lowFx ? 'crank-spin' : ''));
    box.appendChild(objects);
    box.appendChild(h('div', { class: 'fc-plaque' },
      h('strong', null, '设备牌 · 吊篮'), readButton('货物上限：每篮 4 格。规则：两篮同时出发。一件货不能拆开。'),
      h('span', null, '货物上限：每篮 4 格'),
      h('span', null, '规则：两篮同时出发'),
      h('span', null, '一件货不能拆开。')));
    if (run.boxPart) box.appendChild(h('div', { class: 'fc-station-cta' }, btn(run.transport.mainDelivered && run.transport.order === 'main' ? '再试一次吊篮路线' : '打开吊篮装货桌', 'btn-primary fc-btn', () => { ctx.audio.play('tap'); stationOpen('basket'); }, 'open-desk-basket')));
    return box;
  }

  // ----- 湖心营地 -----
  function renderIsland(): HTMLElement {
    const box = h('div', { class: 'fc-scene fc-island' });
    box.appendChild(sceneHead('island'));
    const delivered = run.transport.mainDelivered;
    box.appendChild(h('div', { class: 'fc-island-visual' + (delivered ? ' lit' : '') },
      h('span', { class: 'fc-island-tower', html: ART.tower }),
      h('span', { class: 'fc-island-tent', html: ART.tent }),
      h('span', { class: 'fc-island-tent two', html: ART.tent })));
    const objects = h('div', { class: 'fc-objects' },
      objBtn('hut', '屋顶', '三座小屋', () => {
        dialog = { name: '团团', text: '三座小屋安静地立在湖边。屋顶的灯已经不再闪了。' }; render();
      }, 'isl-roof'),
      objBtn('mailbox', '信箱', '芽的信箱', () => {
        openInfo('芽的回信', [
          '看到你的信啦！我们在芦花屋。塔灯灭了，回家的路都藏进雾里了。',
          '我用小吊篮送回了旧电池和旧灯泡。只有一件坏了，帮我试试吧！',
        ], 'letter');
      }, 'isl-mail'),
      objBtn('tower', '塔灯', run.boxPart ? (delivered ? '照出雾里的营地' : '等三件货') : '等零件盒', () => {
        const lines = delivered
          ? ['塔灯亮了！灯光扫开雾，队员正把帐篷一支支展开。', run.transport.commissionDone ? C.commissionLetter(run.transport) : '湖边还有一座黑着的路标。芽递来了一张新运单。']
          : ['维修单：塔灯灭了，要换上坏的零件。', '货单上的三件货都送到，塔灯才能点亮。'];
        if (delivered) { dialog = { name: '团团', text: lines[0] }; view = 'recap'; }
        openInfo('塔灯', lines, 'tower');
      }, 'isl-lamp'));
    box.appendChild(objects);
    return box;
  }

  // ---------- 装货桌 ----------
  function availableGoods(): GoodsId[] {
    return C.orderGoods(run.transport.order).slice();
  }

  function renderDesk(): HTMLElement {
    if (!run.boxPart) { view = 'scene'; return h('div'); }
    const t = run.transport;
    const wrap = h('div', { class: 'fc-desk' });
    const head = h('div', { class: 'fc-desk-head' },
      h('div', { class: 'fc-desk-title' }, '装货桌 · ' + C.ORDERS[t.order].title),
      h('div', { class: 'fc-desk-tabs' },
        tabBtn('boat'), tabBtn('basket')));
    wrap.appendChild(head);

    const body = h('div', { class: 'fc-desk-body' });
    // 左：货物
    const goodsCol = h('aside', { class: 'fc-desk-goods' });
    goodsCol.appendChild(h('div', { class: 'fc-panel-title' }, '货物'));
    availableGoods().forEach((g) => {
      const def = C.GOODS[g];
      const where = C.goodsPlace(run, g);
      const placed = where !== 'table';
      const on = selectedGood === g;
      const b = h('button', {
        type: 'button', class: 'fc-good' + (placed ? ' placed' : '') + (on ? ' on' : ''), 'data-focus': 'good-' + g,
        'aria-pressed': String(on),
      },
        h('span', { class: 'fc-good-art', html: ART[g === 'box' ? 'crate' : g === 'flag' ? 'sign' : g === 'frame' ? 'bulb' : g === 'stand' ? 'bench' : 'bulb'] }),
        h('span', { class: 'fc-good-copy' },
          h('strong', null, def.name),
          h('small', null, def.note || (def.slots + ' 格')),
          renderGoodBlocks(def.slots, g)),
        h('span', { class: 'fc-good-tag' }, placed ? (where === 'boat' ? '已上船' : '第' + ((where as number) + 1) + '篮') : (on ? '拿起了' : '点我拿起')));
      bind(b, () => {
        ctx.audio.play('tap');
        if (placed) {
          C.recallGoods(run, g);
          dialog = { name: '团团', text: `把${def.name}拿回桌上。` };
          selectedGood = null;
          save(); render();
        } else {
          selectedGood = selectedGood === g ? null : g;
          dialog = { name: '团团', text: selectedGood ? `拿起了${def.name}（${def.slots} 格）。点${t.device === 'boat' ? '船舱' : '一只篮子'}放下。` : '把货物放回了桌上。' };
          render();
        }
      });
      goodsCol.appendChild(b);
    });
    const placedCount = C.placedGoods(run).length;
    goodsCol.appendChild(h('div', { class: 'fc-desk-total' }, `已装 ${placedCount} / ${availableGoods().length} 件`));
    body.appendChild(goodsCol);

    // 中：船舱或吊篮
    const load = h('section', { class: 'fc-desk-load' });
    if (t.device === 'boat') load.appendChild(renderBoat());
    else load.appendChild(renderBaskets());
    body.appendChild(load);

    // 右：设备牌与上次试跑
    const side = h('aside', { class: 'fc-desk-side' });
    side.appendChild(h('div', { class: 'fc-panel-title' }, '设备牌'));
    (['boat', 'basket'] as DeviceId[]).forEach((d) => {
      const on = t.device === d;
      const card = h('button', { type: 'button', class: 'fc-dev-card' + (on ? ' on' : ''), 'data-focus': 'dev-' + d, 'aria-pressed': String(on) },
        h('strong', null, C.DEVICES[d].name),
        h('span', null, d === 'boat' ? '每船 7 格 · 一次送齐 · 只有一艘' : '每篮 4 格 · 同时出发'));
      bind(card, () => {
        if (on) return;
        ctx.audio.play('tap');
        C.setDevice(run, d);
        selectedGood = null;
        dialog = { name: '团团', text: `换成了${C.DEVICES[d].name}，货物回到桌上。上一次的试跑图还留着。` };
        save(); render();
      });
      side.appendChild(card);
    });

    const trial = t.device === 'boat' ? t.trialBoat : t.trialBasket;
    side.appendChild(h('div', { class: 'fc-trial' },
      h('div', { class: 'fc-trial-title' }, '上次试跑'),
      trial
        ? h('div', { class: 'fc-trial-body ' + trial.status },
          h('span', { class: 'fc-trial-badge' }, RESULT_LABEL[trial.status] || trial.status),
          h('span', { class: 'fc-trial-msg' }, trial.message),
          trial.formula ? h('span', { class: 'fc-trial-formula' }, trial.formula) : null)
        : h('div', { class: 'fc-dim' }, '还没试跑。试跑用木偶模型走一遍，不会真的发货。')));
    if (t.order !== 'main') {
      side.appendChild(h('div', { class: 'fc-reason-box' },
        h('div', { class: 'fc-reason-title' }, '我考虑了……'),
        h('div', { class: 'fc-dim' }, t.firstReason ? '第一次贴的牌已经记下，可以换一张。' : '首次完整装货后，试跑或出发前先贴一张牌。'),
        h('div', { class: 'fc-reason-cards' }, C.REASON_ORDER.map((id) => {
          const b = h('button', { type: 'button', class: 'fc-reason-card' + (t.reason === id ? ' on' : ''), 'data-focus': 'reason-' + id, 'aria-pressed': String(t.reason === id) }, C.REASONS[id].label);
          bind(b, () => {
            ctx.audio.play('tap');
            C.submitReason(run, id);
            dialog = { name: '团团', text: `贴好了：「${C.REASONS[id].label}」。` };
            save(); render();
          });
          return b;
        }))));
    }
    body.appendChild(side);
    wrap.appendChild(body);
    return wrap;
  }

  function tabBtn(device: DeviceId): HTMLButtonElement {
    const t = run.transport;
    const on = t.device === device;
    const b = h('button', { type: 'button', class: 'fc-tab' + (on ? ' on' : ''), 'data-focus': 'tab-' + device, 'aria-pressed': String(on) },
      C.DEVICES[device].name,
      h('small', null, device === 'boat' ? '7 格 · 一次送齐' : '每篮 4 格'));
    bind(b, () => {
      if (on) return;
      ctx.audio.play('tap');
      C.setDevice(run, device);
      selectedGood = null;
      dialog = { name: '团团', text: `换成了${C.DEVICES[device].name}，货物回到桌上。上一次的试跑图还留着。` };
      save(); render();
    });
    return b;
  }

  function renderGoodBlocks(slots: number, goodId: GoodsId): HTMLElement {
    const row = h('span', { class: 'fc-good-blocks', 'aria-hidden': 'true' });
    for (let i = 0; i < slots; i++) {
      row.appendChild(h('i', { class: 'fc-cap-cell filled fc-good-' + goodId }));
    }
    return row;
  }

  function renderCapacityBar(loaded: GoodsId[], limit: number, compact = false): HTMLElement {
    const totalSlots = C.slotsOf(loaded);
    const capacity = Math.max(limit, totalSlots);
    const bar = h('div', {
      class: 'fc-cap-bar' + (compact ? ' is-compact' : '') + (totalSlots > limit ? ' over' : ''),
      role: 'img',
      'aria-label': `已装 ${totalSlots} 格，上限 ${limit} 格`,
    });
    const slots: GoodsId[] = [];
    for (let i = 0; i < loaded.length; i++) {
      const g = loaded[i];
      for (let k = 0; k < C.GOODS[g].slots; k++) slots.push(g);
    }
    for (let i = 0; i < capacity; i++) {
      const g = slots[i];
      if (g) {
        bar.appendChild(h('i', { class: 'fc-cap-cell filled fc-good-' + g + (i >= limit ? ' over' : '') }));
      } else {
        bar.appendChild(h('i', { class: 'fc-cap-cell empty' }));
      }
    }
    return bar;
  }

  function renderBoat(): HTMLElement {
    const t = run.transport;
    const slots = C.slotsOf(t.boat);
    const over = slots > C.CAMP_LIMITS.boatSlots;
    const pct = Math.min(120, Math.round((slots / C.CAMP_LIMITS.boatSlots) * 100));
    const box = h('div', { class: 'fc-boat' + (over ? ' over' : '') });
    box.appendChild(h('div', { class: 'fc-boat-head' },
      h('strong', null, '小船舱'),
      h('span', { class: 'fc-boat-kg' }, `已装 ${slots} 格 / 上限 ${C.CAMP_LIMITS.boatSlots} 格${over ? '（超出 ' + (slots - C.CAMP_LIMITS.boatSlots) + ' 格）' : ''}`)));
    box.appendChild(renderCapacityBar(t.boat, C.CAMP_LIMITS.boatSlots, false));
    const drop = h('div', { class: 'fc-boat-drop' + (selectedGood ? ' ready' : ''), tabindex: '0', role: 'button', 'aria-label': '把货物放进船舱', 'data-focus': 'drop-boat' });
    if (!t.boat.length) drop.appendChild(h('span', { class: 'fc-drop-hint' }, selectedGood ? `点这里把${C.GOODS[selectedGood].name}放上小船` : '点左边的货物，再点船舱放下'));
    t.boat.forEach((g) => {
      const chip = h('button', { type: 'button', class: 'fc-chip', 'data-focus': 'chip-' + g }, `${C.GOODS[g].name} ${C.GOODS[g].slots} 格`);
      bind(chip, () => {
        ctx.audio.play('tap');
        C.recallGoods(run, g);
        dialog = { name: '团团', text: `把${C.GOODS[g].name}拿回桌上。` };
        save(); render();
      });
      drop.appendChild(chip);
    });
    bindDrop(drop, () => {
      if (!selectedGood) { dialog = { name: '团团', text: '先点左边的一件货物拿起来，再点船舱。' }; render(); return; }
      const g = selectedGood;
      if (C.placeGoods(run, g)) {
        selectedGood = null;
        ctx.audio.play('tap');
        dialog = { name: '团团', text: `把${C.GOODS[g].name}放上了小船。` };
        save(); render();
      }
    });
    box.appendChild(drop);
    const water = h('div', { class: 'fc-waterline' },
      h('div', { class: 'fc-waterline-fill', style: { height: Math.min(100, pct) + '%' } }),
      h('div', { class: 'fc-waterline-mark', style: { bottom: '100%' } }));
    box.appendChild(water);
    box.appendChild(h('div', { class: 'fc-boat-hint' }, '空手点货物能拿回。装货时可以先超一点，按「试跑」或「出发」才核算。'));
    return box;
  }

  function renderBaskets(): HTMLElement {
    const t = run.transport;
    const box = h('div', { class: 'fc-baskets' });
    const head = h('div', { class: 'fc-baskets-head' },
      h('strong', null, '吊篮'),
      h('span', { class: 'fc-dim' }, `每篮最多 ${C.CAMP_LIMITS.basketSlots} 格 · 两篮同时出发`));
    box.appendChild(head);
    const rows = h('div', { class: 'fc-basket-rows' });
    t.baskets.forEach((b, i) => {
      const w = C.slotsOf(b);
      const over = w > C.CAMP_LIMITS.basketSlots;
      const drop = h('div', { class: 'fc-basket-drop' + (selectedGood ? ' ready' : '') + (over ? ' over' : ''), tabindex: '0', role: 'button', 'aria-label': '第' + (i + 1) + '篮', 'data-focus': 'drop-basket-' + i });
      if (!b.length) drop.appendChild(h('span', { class: 'fc-drop-hint' }, selectedGood ? `点这里把${C.GOODS[selectedGood].name}放进第${i + 1}篮` : '空篮 · 先拿货物再点这里'));
      b.forEach((g) => {
        const chip = h('button', { type: 'button', class: 'fc-chip', 'data-focus': 'chip-' + g }, `${C.GOODS[g].name} ${C.GOODS[g].slots}`);
        bind(chip, () => {
          ctx.audio.play('tap');
          C.recallGoods(run, g);
          dialog = { name: '团团', text: `把${C.GOODS[g].name}拿回桌上。` };
          save(); render();
        });
        drop.appendChild(chip);
      });
      const dropHandler = () => {
        if (!selectedGood) { dialog = { name: '团团', text: '先点左边的一件货物拿起来，再点一只篮子。' }; render(); return; }
        const g = selectedGood;
        if (C.placeGoods(run, g, i)) {
          selectedGood = null;
          ctx.audio.play('tap');
          dialog = { name: '团团', text: `把${C.GOODS[g].name}放进了第${i + 1}篮。` };
          save(); render();
        }
      };
      bindDrop(drop, dropHandler);
      rows.appendChild(h('div', { class: 'fc-basket-row' },
        h('span', { class: 'fc-basket-label' }, '第 ' + (i + 1) + ' 篮'),
        drop,
        h('div', { class: 'fc-basket-meter' },
          h('span', { class: 'fc-basket-weight' + (over ? ' over' : '') }, `${w} / ${C.CAMP_LIMITS.basketSlots} 格`),
          renderCapacityBar(b, C.CAMP_LIMITS.basketSlots, true))));
    });
    box.appendChild(rows);
    box.appendChild(h('div', { class: 'fc-boat-hint' }, '空手点货物能拿回。可以空一篮。'));
    return box;
  }

  function bindDrop(el: HTMLElement, fn: () => void): void {
    onTap(el, (e) => {
      const target = e.target as HTMLElement | null;
      if (target && target.closest && target.closest('.fc-chip')) return;
      fn();
    });
    el.addEventListener('keydown', (e) => {
      if (e.target !== el) return;
      if (e.key === 'Enter' || e.key === ' ' || e.key === 'Spacebar') { e.preventDefault(); fn(); }
    });
  }

  // ---------- 新委托简报 ----------
  function renderCommission(): HTMLElement {
    const t = run.transport;
    if (t.order === 'main') { view = 'recap'; return h('div'); }
    const wrap = h('div', { class: 'fc-commission' });
    wrap.appendChild(h('h2', { class: 'fc-commission-title' }, '新委托 · 还能照上次那样送吗？'));
    const lastPlan = t.deliveredPlan;
    const lastText = lastPlan
      ? stepText(lastPlan)
      : (t.mainRoute === 'boat' ? '小船装了 7 格，刚好装满。' : '两篮分别装 3 格和 2＋2 格，同时送到。');
    const left = h('section', { class: 'fc-commission-col last' },
      h('div', { class: 'fc-panel-title' }, '上次的成功路线'),
      h('div', { class: 'fc-last-route' },
        h('span', { class: 'fc-plan-art', html: ART[t.mainRoute === 'boat' ? 'boat' : 'basket'] }),
        h('div', { class: 'fc-plan-copy' },
          h('strong', null, C.DEVICES[t.mainRoute || 'boat'].name),
          h('span', null, lastText))));
    const right = h('section', { class: 'fc-commission-col now' },
      h('div', { class: 'fc-panel-title' }, '这次的货物'),
      h('div', { class: 'fc-commission-goods' }, availableGoods().map((g) => h('span', { class: 'fc-goods-pill big' }, `${C.GOODS[g].name} ${C.GOODS[g].slots} 格${C.GOODS[g].note ? ' · ' + C.GOODS[g].note : ''}`))),
      h('div', { class: 'fc-commission-ask' }, '点选「哪件货变了」（可以多选）：'),
      h('div', { class: 'fc-changed-chips' }, C.commissionGoodsOptions(t.order).map((g) => {
        const on = t.changed.indexOf(g) >= 0;
        const b = h('button', { type: 'button', class: 'fc-changed-chip' + (on ? ' on' : ''), 'data-focus': 'changed-' + g, 'aria-pressed': String(on) }, C.GOODS[g].name);
        bind(b, () => {
          ctx.audio.play('tap');
          C.toggleChanged(run, g);
          save(); render();
        });
        return b;
      })));
    wrap.appendChild(h('div', { class: 'fc-commission-cols' }, left, right));
    wrap.appendChild(h('div', { class: 'fc-commission-foot' }, '先比一比上次和这次的货，再点「开始装货」。运单换了，船和篮子的格数没变。'));
    return wrap;
  }

  function stepText(snap: C.PlanSnapshot): string {
    if (snap.result.status !== 'success') return planText(snap) + '（首次方案没有成功）';
    if (snap.device === 'boat') return `一船装 ${snap.result.totalSlots} 格。`;
    const used = snap.baskets.filter((b) => b.length).map((b) => goodNames(b));
    return `${used.length} 篮（${used.join(' / ')}）同时送到。`;
  }

  const targetNames = { boat: '小船', left: '甲篮', right: '乙篮' };
  const price = C.CAMP_GAME;
  const baskets = [0, 1] as const;

  function extraPage(next: 'recap' | 'parcel' | 'tickets'): void {
    if (next === 'tickets' && !C.openTickets(run)) return;
    overlay = null;
    justDelivered = false;
    view = next;
    dialog = { name: '芽', text: next === 'parcel' ? '这包不能拆开。你有哪些办法？'
      : next === 'tickets' ? (run.extra.ticketDone ? '三件货已经送到了。翻票看看算式吧！' : '点票放金币，再把三件货装好。') : C.campLetter(run.transport) };
    save(); render();
  }

  function renderParcel(): HTMLElement {
    const e = run.extra;
    const stage = h('section', { class: 'fc-extra' },
      h('h2', null, '一整包，占 ' + price.parcel + ' 格'),
      h('div', { class: 'fc-parcel' }, h('span', { html: ART.crate }), renderGoodBlocks(price.parcel, 'stand')),
      h('p', null, '点一种工具，试着把包送到对岸。'));
    const row = h('div', { class: 'fc-extra-row' });
    for (const id of ['boat', 'left', 'right'] as const) {
      const capacity = id === 'boat' ? C.CAMP_LIMITS.boatSlots : C.CAMP_LIMITS.basketSlots;
      const used = e.routes.includes(id);
      const card = btn(h('span', null, h('span', { class: 'fc-extra-art', html: ART[id === 'boat' ? 'boat' : 'basket'] }),
        targetNames[id] + ' · ' + capacity + ' 格',
        h('span', { class: 'fc-slot-strip' }, Array.from({ length: capacity }, (_, i) =>
          h('i', { class: used && i < price.parcel ? 'loaded' : '' }))),
        h('small', null, used ? '已送达' : '试一试')), 'fc-target' + (used ? ' solved' : ''), () => {
        if (!C.sendParcel(run, id)) return;
        dialog = { name: '团团', text: C.bothRoutes(e) ? '找到了！船和一只空篮都能送。'
          : targetNames[id] + '送到了！' + (id === 'boat' ? '还有空格。' : '刚刚装满。') };
        save(); render();
      }, 'parcel-' + id);
      card.disabled = used;
      row.appendChild(card);
    }
    stage.appendChild(row);
    return stage;
  }

  function renderTickets(): HTMLElement {
    const e = run.extra;
    const paid = e.coins.every(n => n === price.fare);
    const stage = h('section', { class: 'fc-extra' },
      h('h2', null, e.ticketDone ? '三件货都送到了！' : '买船票 · 把三件货送过湖'),
      h('p', null, '手里还剩 ' + C.remainingCoins(e) + ' 枚金币　', h('span', { class: 'fc-coins' }, '●'.repeat(C.remainingCoins(e)))));
    const row = h('div', { class: 'fc-extra-row' });
    const boat = btn('小船 · ' + price.boat + ' 枚', 'fc-ticket', () => {
      dialog = { name: '团团', text: '船票要 ' + price.boat + ' 枚，一共有 ' + price.budget + ' 枚。还差 ' + (price.boat - price.budget) + ' 枚。' };
      render();
    }, 'ticket-boat');
    boat.disabled = e.ticketDone;
    row.appendChild(boat);
    for (const i of baskets) {
      const n = e.coins[i];
      const ticket = btn(h('span', null, (i ? '乙篮' : '甲篮') + ' · ' + price.fare + ' 枚',
        h('small', null, '●'.repeat(n) + '○'.repeat(price.fare - n) + (n === price.fare ? '　已买' : '　放 1 枚'))),
        'fc-ticket' + (n === price.fare ? ' solved' : ''), () => {
          if (!C.payCoin(e, i)) return;
          dialog = { name: '芽', text: !C.remainingCoins(e) ? '两张票都买好了！点货物旁边的篮子装货。' : '再数数，还要放几枚？' };
          save(); render();
        }, 'ticket-' + i);
      ticket.disabled = n === price.fare || e.ticketDone;
      row.appendChild(ticket);
    }
    stage.appendChild(row);
    const table = h('div', { class: 'fc-ticket-table' });
    for (const g of C.ORDERS.main.goods) {
      const line = h('div', { class: 'fc-ticket-line' },
        h('strong', null, C.GOODS[g].name + ' · ' + C.GOODS[g].slots + ' 格', renderGoodBlocks(C.GOODS[g].slots, g)));
      for (const i of baskets) {
        const inside = e.loads[i].includes(g);
        const action = btn((inside ? '拿回 · ' : '放入') + (i ? '乙篮' : '甲篮'), inside ? 'solved' : '', () => {
          if (!C.moveTicketGood(e, g, i)) return;
          dialog = { name: '团团', text: '点另一篮可以换位置。每件货不能拆开。' };
          save(); render();
        }, 'load-' + g + '-' + i);
        action.disabled = e.ticketDone || e.coins[i] !== price.fare;
        line.appendChild(action);
      }
      table.appendChild(line);
    }
    table.appendChild(h('div', { class: 'fc-ticket-line' }, h('strong', null, '每篮最多 ' + C.CAMP_LIMITS.basketSlots + ' 格'),
      baskets.map(i => h('strong', null, (i ? '乙篮 ' : '甲篮 ') + C.slotsOf(e.loads[i]) + ' 格',
        renderCapacityBar(e.loads[i], C.CAMP_LIMITS.basketSlots, true)))));
    stage.appendChild(table);
    if (paid && e.flipped) stage.appendChild(h('p', { class: 'fc-equation' },
      price.fare + '＋' + price.fare + '＝' + price.budget + '　　 2 × ' + price.fare + '＝' + price.budget));
    return stage;
  }

  function extraActions(actions: HTMLElement): void {
    const e = run.extra;
    if (view === 'parcel') {
      if (e.routes.length && !C.bothRoutes(e)) actions.appendChild(btn('再想一想', 'fc-btn', () => {
        e.prompted = true;
        dialog = { name: '团团', text: '还有别的办法吗？换一种工具试试。' };
        save(); render();
      }, 'parcel-prompt'));
      actions.appendChild(btn(e.routes.length ? '买船票' : '跳过，去买票', 'btn-primary', () => extraPage('tickets'), 'play-tickets'));
    } else {
      actions.appendChild(btn('再试一包', 'fc-btn', () => extraPage('parcel'), 'back-parcel'));
      if (e.coins.every(n => n === price.fare)) actions.appendChild(btn(e.flipped ? '收起算式' : '翻票', 'fc-btn', () => {
        e.flipped = !e.flipped; save(); render();
      }, 'ticket-flip'));
      if (!e.ticketDone) actions.appendChild(btn('出发', 'btn-primary', () => {
        const problem = C.departTickets(e);
        dialog = { name: '芽', text: problem || '正好花完，三件货一次送齐！' };
        ctx.audio.play(problem ? 'tap' : 'victory');
        save(); render();
      }, 'ticket-depart'));
    }
  }

  // ---------- 复盘与回信 ----------
  function renderRecap(): HTMLElement {
    const t = run.transport;
    const wrap = h('div', { class: 'fc-recap' });
    if (justDelivered) {
      const part = run.boxPart || 'battery';
      const finish = () => {
        if (!justDelivered || view !== 'recap' || !root.contains(wrap)) return;
        justDelivered = false;
        dialog = { name: '芽', text: C.campLetter(t) };
        render();
      };
      const anim = h('div', { class: 'fc-deliver-anim' },
        h('span', { class: 'fc-anim-tower', html: ART.tower }),
        h('span', { class: 'fc-anim-craft' + (t.device === 'basket' ? ' pair' : ''), html: t.device === 'basket' ? ART.basket.repeat(2) : ART.boat }),
        h('span', { class: 'fc-anim-mist' }),
        h('img', { class: 'fc-anim-sprout', src: sproutPortrait, alt: '芽' }),
        h('span', { class: 'fc-anim-part', html: ART[t.commissionDone ? 'sign' : part] }),
        h('span', { class: 'fc-anim-glow' }),
        t.device === 'basket' && !t.commissionDone && h('span', { class: 'fc-anim-chime', html: ART.chime }),
        [0, 1, 2].map(i => h('span', { class: 'fc-anim-tent', html: ART.tent,
          style: { right: (60 + i * 218) + 'px', animationDelay: (2.2 + i * .32) + 's' } })),
        h('span', { class: 'fc-anim-caption' }, t.commissionDone ? '路标亮了，回家的路看得见了！'
          : '芽装好灯座、' + C.PARTS[part].goodName + '和灯罩，塔灯亮了！'));
      anim.addEventListener('animationend', e => { if (e.target === anim) finish(); });
      wrap.append(anim, btn('跳过演出', 'fc-small-btn fc-skip', finish, 'skip-anim'));
      return wrap;
    }
    const card = h('section', { class: 'fc-recap-card' });
    const done = t.commissionDone;
    card.appendChild(h('div', { class: 'fc-recap-stamp' + (done ? ' done' : '') }, done ? '营地回信 · 新委托完成' : (t.mainDelivered ? '营地回信 · 塔灯亮了' : '营地回信')));
    card.appendChild(h('div', { class: 'fc-recap-letter' }, h('span', { class: 'fc-recap-art', html: ART.letter })));

    if (t.mainRoute === 'basket') card.appendChild(h('span', { class: 'fc-chime', role: 'img', 'aria-label': '芽送的小风铃', html: ART.chime }));
    const lines = C.recapLines(run);
    const lineBox = h('div', { class: 'fc-recap-lines' });
    lines.forEach((line) => lineBox.appendChild(h('p', null, line)));
    const review = C.reasonReviewLine(run);
    lineBox.appendChild(h('p', { class: 'fc-dim' }, '想一想：哪间灯一样却在左边？哪间在右边，灯却不一样？'));
    if (review) {
      const boat = t.mainRoute === 'boat';
      lineBox.appendChild(h('div', { class: 'fc-over-review' },
        h('span', null, review), renderCapacityBar(boat ? C.ORDERS.flag.goods : ['frame'],
          boat ? C.CAMP_LIMITS.boatSlots : C.CAMP_LIMITS.basketSlots, true)));
    }
    if (!t.commissionDone) {
      lineBox.appendChild(h('p', { class: 'fc-dim' }, t.commissionStarted ? '新委托还没送到。继续把货装上吧。' : '塔灯照亮了湖边另一座黑着的路标。芽递来了一张新运单。'));
    }
    card.appendChild(lineBox);

    if (done) {
      card.appendChild(btn('翻到背面 · 再试一包', 'btn-primary fc-extra-open', () => extraPage('parcel'), 'play-parcel'));
    }
    const plans = h('div', { class: 'fc-recap-plans' });
    if (t.firstPlanMain) plans.appendChild(h('div', { class: 'fc-plan-card' + (t.firstPlanMain.result.ok ? ' ok' : ' no') },
      h('strong', null, '主线首次方案'), h('span', null, planText(t.firstPlanMain)), h('small', null, t.firstPlanMain.result.status === 'success' ? '成功：' + t.firstPlanMain.result.message : '当时：' + t.firstPlanMain.result.message)));
    if (t.firstPlanNew) plans.appendChild(h('div', { class: 'fc-plan-card' + (t.firstPlanNew.result.ok ? ' ok' : ' no') },
      h('strong', null, '新委托首次方案'), h('span', null, planText(t.firstPlanNew)), h('small', null, t.firstPlanNew.result.status === 'success' ? '成功：' + t.firstPlanNew.result.message : '当时：' + t.firstPlanNew.result.message)));
    if (plans.childNodes.length) card.appendChild(plans);
    wrap.appendChild(card);
    return wrap;
  }

  // ---------- 底部栏 ----------
  function renderBottom(): HTMLElement {
    const actions = h('div', { class: 'fc-bottom-actions' });
    const hintBtn = btn('想一想', 'fc-hint-btn', () => {
      const d = C.currentHintDecision(run);
      if (C.hintLevel(run, d) === 0) C.advanceHint(run, d);
      overlay = 'hint';
      save();
      render();
    }, 'hint-btn');

    if (view === 'parcel' || view === 'tickets') extraActions(actions);
    else if (view === 'scene' && run.location) {
      if ((run.location === 'dock' || run.location === 'cable') && run.boxPart && !run.transport.mainDelivered) {
        const prefer: DeviceId = run.location === 'dock' ? 'boat' : 'basket';
        actions.appendChild(btn('打开装货桌', 'btn-primary fc-btn', () => { ctx.audio.play('tap'); stationOpen(prefer); }, 'bottom-desk'));
      }
      if (run.location === 'lookout' && !run.located) {
        actions.appendChild(h('span', { class: 'fc-bottom-tip' }, '找齐两张卡，选屋，点「发信」。'));
      }
    } else if (view === 'desk') {
      actions.appendChild(h('span', { class: 'fc-bottom-tip' }, `共 ${C.slotsOf(availableGoods())} 格 · 上限看设备牌`));
      actions.appendChild(btn('试跑', 'fc-btn fc-try', () => { ctx.audio.play('tap'); performAttempt('trial'); }, 'bottom-trial'));
      actions.appendChild(btn('出发', 'btn-primary fc-btn fc-go', () => { ctx.audio.play('tap'); performAttempt('depart'); }, 'bottom-depart'));
    } else if (view === 'commission') {
      actions.appendChild(btn('开始装货', 'btn-primary fc-btn', () => {
        C.confirmChanged(run);
        view = 'desk';
        selectedGood = null;
        dialog = { name: '芽', text: '一次送齐哦，装好了就点出发！' };
        save(); render();
      }, 'bottom-start-load'));
    } else if (view === 'recap' && !justDelivered) {
      const t = run.transport;
      if (!t.commissionStarted) {
        actions.appendChild(btn('读回信', 'fc-btn', () => { overlay = 'letter'; render(); }, 'bottom-reletter'));
        actions.appendChild(btn('接新委托', 'btn-primary fc-btn', () => {
          if (C.startCommission(run)) {
            view = 'commission';
            dialog = { name: '芽', text: '塔灯照亮了湖边另一座黑着的路标。先看看这次运单变了什么。' };
            save(); render();
          }
        }, 'bottom-commission'));
        actions.appendChild(btn('再试另一条路', 'fc-btn', () => {
          if (C.startRouteRetry(run)) {
            view = 'desk'; selectedGood = null;
            dialog = { name: '团团', text: '换另一条路试试：原三件货放回桌上，第一次的路线和新委托还记着。' };
            save(); render();
          }
        }, 'bottom-retry'));
        actions.appendChild(btn('回大厅', 'fc-btn', () => ctx.go('home'), 'bottom-home'));
      } else if (!t.commissionDone) {
        actions.appendChild(btn('继续新委托', 'btn-primary fc-btn', () => {
          view = t.order === 'main' ? 'commission' : 'desk';
          render();
        }, 'bottom-continue-new'));
        actions.appendChild(btn('回大厅', 'fc-btn', () => ctx.go('home'), 'bottom-home'));
      } else {
        actions.appendChild(btn('重看回信', 'btn-primary fc-btn', () => { overlay = 'letter'; render(); }, 'bottom-reletter'));
        actions.appendChild(btn('再试另一条路', 'fc-btn', () => {
          if (C.startRouteRetry(run)) {
            view = 'desk'; selectedGood = null;
            dialog = { name: '团团', text: '换另一条路试试：原三件货放回桌上。' };
            save(); render();
          }
        }, 'bottom-retry'));
        actions.appendChild(btn('回大厅', 'fc-btn', () => ctx.go('home'), 'bottom-home'));
      }
    }
    if (!justDelivered && view !== 'recap' && view !== 'parcel' && view !== 'tickets') actions.appendChild(hintBtn);
    const speakBtn = readButton(dialog.text);
    return h('footer', { class: 'fc-bottom' },
      h('div', { class: 'fc-dialog' },
        h('span', { class: 'fc-dialog-name' }, dialog.name),
        speakBtn,
        h('span', { class: 'fc-dialog-text' }, dialog.text)),
      actions);
  }

  // ---------- 弹层 ----------
  function closeOverlay(): void {
    stopSpeaking();
    if (overlay === 'reason') pendingAction = null;
    overlay = null;
    render();
  }

  function hintDecisionInfo(): { d: HintDecision; level: number } {
    const d = C.currentHintDecision(run);
    return { d, level: C.hintLevel(run, d) };
  }

  function observationName(step: C.ObservationStep): string {
    return step === 'review' ? '回信与选玩' : C.HINTS[step].name;
  }

  function observationPanel(modal: HTMLElement): void {
    const sessions = [run, ...C.previousCampRuns(player)];
    const source = sessions[historyIndex] || run;
    const step = observedStep;
    const data = source.observations[step];
    const t = source.transport;
    modal.appendChild(h('h2', null, '学习观察 · ' + (historyIndex ? '前 ' + historyIndex + ' 次' : '本次探索')));
    const tabs = h('div', { class: 'fc-ob-tabs' });
    for (const id of C.OBSERVATION_STEPS) {
      if ((id === 'flag' || id === 'frame') && (!t.commissionStarted || id !== (t.mainRoute === 'boat' ? 'flag' : 'frame'))) continue;
      const tab = btn(observationName(id), id === step ? 'btn-primary' : '', () => {
        observedStep = id; render();
      }, 'observe-' + id);
      tab.setAttribute('aria-pressed', String(id === step));
      tabs.appendChild(tab);
    }
    modal.appendChild(tabs);
    const stats = h('div', { class: 'fc-ob-stats' });
    const line = (text: string) => stats.appendChild(h('p', null, text));
    const total = C.OBSERVATION_STEPS.reduce((sum, id) => sum + source.observations[id].ms, 0);
    line('本次共 ' + Math.floor(total / 1000) + ' 秒　这一步 ' + Math.floor(data.ms / 1000) + ' 秒　中文点读 ' + data.chinese + ' 次　英语点读 ' + data.english + ' 次　看图 ' + data.pictures + ' 次');
    if (step !== 'review') {
      line('最高提示 ' + C.hintLevel(source, step) + ' / 3　首次提交前提示 ' + (data.firstHint ?? '未记录') + '　提交 ' + data.submissions + ' 次　调整 ' + data.changes + ' 次');
    }
    if (step === 'team') {
      line('首次发信：' + (source.firstReply ? attemptSummary(source.firstReply) : '未观察'));
      if (source.firstReply?.usedSignalGuide) line('首次发信前使用过圆点图，按借图理解记录。');
    } else if (step === 'lamp') {
      line('首次装盒：' + (source.firstVerify ? C.PARTS[source.firstVerify].name : '未观察'));
      source.lampTests.forEach((r, i) => line((i + 1) + '. ' + (r.source === 'box' ? '装盒复测' : '试灯') + ' · ' + lampText(r)));
    } else if (step === 'review') {
      const e = source.extra;
      line('四格包：' + (e.routes.map(r => targetNames[r]).join(' → ') || '未观察') +
        (e.bothBeforePrompt ? '，提示前找到两种工具' : e.prompted ? '，用过提示' : ''));
      line('买票：' + (e.ticketDone ? '已送达' : e.ticketsOpened ? '进行中' : '未观察') + '　出发 ' + e.attempts + ' 次');
    } else {
      const main = step === 'firstDelivery';
      const plan = main ? t.firstPlanMain : t.firstPlanNew;
      line('首次完整方案：' + (plan ? planText(plan) + ' · ' + RESULT_LABEL[plan.result.status] : '未观察'));
      if (main) line('首次送达：' + (t.deliveredPlan ? planText(t.deliveredPlan) : t.mainRoute ? C.DEVICES[t.mainRoute].name : '未观察'));
      else line('第一次选的理由：' + (t.firstReason ? C.REASONS[t.firstReason].label : '未观察'));
      if (plan) {
        const loads = plan.device === 'boat' ? [plan.boat] : plan.baskets;
        loads.forEach((goods, i) => stats.appendChild(h('div', { class: 'fc-ob-load' },
          plan.device === 'boat' ? '船' : (i ? '乙篮' : '甲篮'),
          renderCapacityBar(goods, plan.device === 'boat' ? C.CAMP_LIMITS.boatSlots : C.CAMP_LIMITS.basketSlots, true))));
      }
    }
    modal.appendChild(stats);
    modal.appendChild(h('h3', null, '家长记录 · ' + (data.adult.map(k => C.ADULT_HELP[k]).join('、') || '未观察')));
    if (!historyIndex) {
      modal.appendChild(h('div', { class: 'fc-ob-tabs' }, (Object.keys(C.ADULT_HELP) as C.AdultHelp[]).map(kind => {
        const active = data.adult.includes(kind);
        const b = btn((active ? '✓ ' : '') + C.ADULT_HELP[kind], active ? 'btn-primary' : '', () => {
          C.markAdultHelp(data, kind); save(); render();
        }, 'adult-' + kind);
        b.setAttribute('aria-pressed', String(active));
        return b;
      })));
    }
    modal.appendChild(h('p', { class: 'fc-dim' }, '只记本机操作，未记录不代表独立完成。暂停、查看手记和切到后台不计时。'));
    modal.appendChild(h('div', { class: 'fc-modal-actions' },
      sessions.length > 1 && btn(historyIndex === sessions.length - 1 ? '回到本次' : '看上一次', '', () => {
        historyIndex = (historyIndex + 1) % sessions.length;
        observedStep = C.observationStep(sessions[historyIndex]);
        render();
      }, 'observe-history'),
      btn('返回手记', 'btn-primary', () => { overlay = 'note'; render(); }, 'observe-close')));
  }

  function hintPicture(d: HintDecision): HTMLElement {
    if (d === 'team') {
      const right = C.campHouses(run.signalCount).filter(house => !house.left).sort((a, b) => Number(b.top) - Number(a.top));
      return h('div', { class: 'fc-hint-picture' },
        h('span', { html: ART.tower }), '右边 →',
        right.map(house => h('strong', null, C.HOUSE_NAMES[house.id], h('small', null, '●'.repeat(house.count)))),
        h('strong', null, '芽 · ' + C.signalWord(run), h('small', null, '●'.repeat(run.signalCount))));
    }
    if (d === 'lamp') {
      const demo = C.lampResult(run.fault, { battery: run.fault === 'battery' ? 'good' : 'old', bulb: run.fault === 'bulb' ? 'good' : 'old' });
      return h('div', { class: 'fc-hint-picture' }, h('span', { html: ART[run.fault] }), lampText(demo));
    }
    const items: GoodsId[] = d === 'firstDelivery' ? ['shade', 'box'] : d === 'flag' ? ['stand', 'flag'] : ['frame'];
    return h('div', { class: 'fc-hint-picture' }, items.map(g => h('strong', null,
      C.GOODS[g].name + ' ' + C.GOODS[g].slots + ' 格', renderGoodBlocks(C.GOODS[g].slots, g))),
      h('span', { html: ART[d === 'frame' ? 'boat' : 'basket'] }));
  }


  function readButton(text: string): HTMLButtonElement | null {
    const clip = campClip(text);
    if (!clip && !canSpeakChinese()) return null;
    const b = h('button', { type: 'button', class: 'fc-speak-btn', 'aria-label': '朗读台词', title: '读给我听' }, icon('speaker', 34));
    bind(b, () => {
      if (speakChinese(text, ctx.settings.muted, clip)) {
        run.observations[C.observationStep(run)].chinese++;
        save();
      }
    });
    return b;
  }

  function renderOverlay(): HTMLElement {
    const scrim = h('div', { class: 'fc-overlay', role: 'dialog', 'aria-modal': 'true' });
    const modal = h('div', { class: 'fc-modal fc-modal-' + overlay });
    scrim.appendChild(modal);
    scrim.addEventListener('pointerdown', (e) => { if (e.target === scrim) closeOverlay(); });

    if (overlay === 'objects') {
      modal.appendChild(h('h2', null, '找物件'));
      const list = h('div', { class: 'fc-ob-tabs' });
      root.querySelectorAll<HTMLButtonElement>('.fc-scene button:not(:disabled)').forEach((item, index) => {
        const label = item.querySelector('.fc-obj-name')?.textContent || item.getAttribute('aria-label') || item.innerText;
        if (label) list.appendChild(btn(label, '', () => {
          overlay = null;
          item.click();
          if (root.contains(scrim)) render();
        }, 'object-' + index));
      });
      modal.append(list, btn('返回现场', 'btn-primary', closeOverlay, 'objects-close'));
      return scrim;
    }
    if (overlay === 'info' && info) {
      modal.appendChild(h('h2', null, info.title));
      if (info.art) modal.appendChild(h('div', { class: 'fc-modal-art', html: ART[info.art] }));
      info.lines.forEach((line) => modal.appendChild(h('p', { class: 'fc-modal-line' }, line, line === info?.lines[0] ? readButton(line) : null)));
      const ok = btn('知道了', 'btn-primary fc-btn', () => { overlay = null; render(); }, 'modal-ok');
      modal.appendChild(h('div', { class: 'fc-modal-actions' }, ok));
      return scrim;
    }

    if (overlay === 'observe') { observationPanel(modal); return scrim; }
    if (overlay === 'note') {
      modal.appendChild(btn('学习观察', 'btn-primary', () => {
        historyIndex = 0; observedStep = C.observationStep(run); overlay = 'observe'; render();
      }, 'note-observe'));
      modal.appendChild(h('h2', null, '手记'));
      const cols = h('div', { class: 'fc-note-cols' });
      const col1 = h('div', { class: 'fc-note-col' });
      col1.appendChild(h('h3', null, '线索卡'));
      const evList = h('div', { class: 'fc-note-evidence' });
      C.CLUES.forEach((id) => {
        evList.appendChild(h('div', { class: 'fc-note-ev' + (run.evidence[id] ? '' : ' missing') },
          h('strong', null, C.EVIDENCE[id].name),
          h('span', null, run.evidence[id] ? C.EVIDENCE[id].text + (id === 'signal' ? ' ' + C.signalWord(run) : '') : '还没找到 · 去' + C.CAMP_LOCATIONS.filter((l) => l.id === C.EVIDENCE[id].source)[0].name)));
      });
      col1.appendChild(evList);
      if (run.firstReply && run.firstReply.usedSignalGuide !== undefined) {
        const first = run.firstReply;
        const support = [first.heardSignal ? '听读' : '', first.usedSignalGuide ? '看图' : ''].filter(Boolean);
        col1.appendChild(h('p', null, '首次发信前：' + (support.join('、') || '未用听读和图解')));
      }
      col1.appendChild(h('h3', null, '给芽的信'));
      col1.appendChild(h('p', null, run.firstReply ? '第一次完整回信：' + attemptSummary(run.firstReply) : '还没发出完整回信（要选一座屋、找齐两张卡）。'));
      if (run.located) col1.appendChild(h('p', null, '哪间灯一样，却在白塔左边？哪间在右边，灯却不一样？'));
      cols.appendChild(col1);

      const col2 = h('div', { class: 'fc-note-col' });
      col2.appendChild(h('h3', null, '试灯与零件盒'));
      if (run.firstVerifyHint !== null) col2.appendChild(h('p', null, '首次装盒前的提示：' + run.firstVerifyHint + ' / 3'));
      if (run.lampTests.length) {
        run.lampTests.forEach((rec, i) => col2.appendChild(h('p', null, `${i + 1}. ${rec.source === 'box' ? '装盒复测' : '试灯'} · ${lampText(rec)}`)));
      } else col2.appendChild(h('p', { class: 'fc-dim' }, '还没试过灯。'));
      col2.appendChild(h('p', null, '第一次装盒：' + (run.firstVerify ? C.PARTS[run.firstVerify].name : '还没选择') + '　零件盒：' + (run.boxPart ? '好' + C.PARTS[run.boxPart].name : '空着')));
      col2.appendChild(h('h3', null, '运输记录'));
      const t = run.transport;
      col2.appendChild(h('p', null, '主线首次完整方案：' + (t.firstPlanMain ? planText(t.firstPlanMain) + ' → ' + (t.firstPlanMain.result.ok ? '成功' : RESULT_LABEL[t.firstPlanMain.result.status]) : '还没试跑或出发')));
      if (t.commissionStarted) {
        col2.appendChild(h('p', null, '新委托首次标记：' + (t.firstChanged ? (t.firstChanged.length ? t.firstChanged.map((g) => C.GOODS[g].name).join('、') : '没有标记') : '还没确认')));
        col2.appendChild(h('p', null, '第一次「我考虑了」：' + (t.firstReason ? C.REASONS[t.firstReason].label : '还没贴牌')));
        col2.appendChild(h('p', null, '新委托首次完整方案：' + (t.firstPlanNew ? planText(t.firstPlanNew) + ' → ' + (t.firstPlanNew.result.ok ? '成功' : RESULT_LABEL[t.firstPlanNew.result.status]) : '还没试跑或出发')));
      }
      if (t.commissionDone) {
        const e = run.extra;
        col2.appendChild(h('h3', null, '回信选玩'));
        col2.appendChild(h('p', null, '四格包：' + (e.routes.map(r => targetNames[r]).join(' → ') || '未尝试') +
          (e.bothBeforePrompt ? '（提示前找到两种工具）' : e.prompted ? '（用过提示）' : '')));
        col2.appendChild(h('p', null, '买票：' + (e.ticketDone ? '已送达' : e.ticketsOpened ? '进行中' : '未尝试') + '，出发 ' + e.attempts + ' 次'));
      }
      col2.appendChild(h('h3', null, '提示'));
      col2.appendChild(h('p', null, '最高提示级别：' + C.maxHintLevel(run) + ' / 3'));
      cols.appendChild(col2);
      modal.appendChild(cols);
      modal.appendChild(h('div', { class: 'fc-modal-actions' }, btn('继续探索', 'btn-primary fc-btn', () => { overlay = null; render(); }, 'modal-close')));
      return scrim;
    }

    if (overlay === 'hint') {
      const { d, level } = hintDecisionInfo();
      const infoHint = C.HINTS[d];
      const lv = Math.max(1, level);
      modal.appendChild(h('h2', null, '想一想 · ' + infoHint.name));
      modal.appendChild(h('div', { class: 'fc-hint-steps' },
        [1, 2, 3].map((n) => h('span', { class: 'fc-hint-dot' + (n <= lv ? ' on' : '') }, n + ' ' + C.HINT_STEP_NAMES[n - 1]))));
      modal.appendChild(h('p', { class: 'fc-hint-text' }, infoHint.levels[lv - 1], readButton(infoHint.levels[lv - 1])));
      if (lv === 3) modal.appendChild(hintPicture(d));
      modal.appendChild(h('p', { class: 'fc-dim' }, lv < 3 ? '可以先回现场试一试；关掉后再点开会停在这一条。' : '这是最后一级提示：照着做一步，再看看结果。'));
      const acts = h('div', { class: 'fc-modal-actions' },
        lv < 3 ? btn('再想一步', 'btn-primary fc-btn', () => { C.advanceHint(run, d); save(); render(); }, 'hint-next') : null,
        btn('关掉', 'fc-btn', () => { overlay = null; render(); }, 'hint-close'));
      modal.appendChild(acts);
      return scrim;
    }

    if (overlay === 'reason') {
      modal.appendChild(h('h2', null, '我考虑了……'));
      modal.appendChild(h('p', null, '在试跑或出发前，把这次帮你做决定的那张牌贴上来（只能贴一张）。'));
      const cards = h('div', { class: 'fc-reason-cards modal' }, C.REASON_ORDER.map((id) => {
        const b = h('button', { type: 'button', class: 'fc-reason-card' + (run.transport.reason === id ? ' on' : ''), 'data-focus': 'modal-reason-' + id }, C.REASONS[id].label);
        bind(b, () => { ctx.audio.play('tap'); pickReason(id, true); });
        return b;
      }));
      modal.appendChild(cards);
      modal.appendChild(h('div', { class: 'fc-modal-actions' }, btn('先不贴', 'fc-btn', () => { pendingAction = null; overlay = null; render(); }, 'reason-cancel')));
      return scrim;
    }

    if (overlay === 'pause') {
      modal.appendChild(h('h2', null, '暂停'));
      modal.appendChild(h('p', null, '进度已经保存。休息一下，回来接着找营地。'));
      modal.appendChild(h('div', { class: 'fc-pause-actions' },
        btn('继续', 'btn-primary fc-btn', () => { overlay = null; render(); }, 'pause-continue'),
        btn('玩法指引', 'fc-btn', () => { guideEntry.click(); }, 'pause-guide'),
        btn('重新开始', 'fc-btn', () => { overlay = 'restart'; render(); }, 'pause-restart'),
        decorateBackButton(btn('回大厅', 'fc-btn', () => ctx.go('home'), 'pause-home'))));
      modal.appendChild(h('p', { class: 'fc-dim' }, '点「玩法指引」看探索故事操作；进度已保存。'));
      return scrim;
    }

    if (overlay === 'restart') {
      modal.appendChild(h('h2', null, '重新开始？'));
      modal.appendChild(h('p', null, '会另开一次尝试。灯号和小屋位置会变，完成新委托后还会换故障；之前的营地回信纪念会保留。'));
      modal.appendChild(h('div', { class: 'fc-modal-actions' },
        btn('取消', 'fc-btn', () => { overlay = 'pause'; render(); }, 'restart-cancel'),
        btn('确定重新开始', 'btn-primary fc-btn', () => requestRestart(), 'restart-ok')));
      return scrim;
    }

    if (overlay === 'letter') {
      modal.appendChild(h('h2', null, '营地回信'));
      modal.appendChild(h('div', { class: 'fc-modal-art', html: ART.letter }));
      modal.appendChild(h('p', { class: 'fc-modal-line' }, C.campLetter(run.transport), readButton(C.campLetter(run.transport))));
      if (run.transport.commissionDone) modal.appendChild(btn('翻到背面 · 再试一包', 'btn-primary', () => extraPage('parcel'), 'letter-parcel'));
      modal.appendChild(h('div', { class: 'fc-modal-actions' }, btn('收起回信', 'btn-primary fc-btn', () => { overlay = null; render(); }, 'letter-close')));
      return scrim;
    }
    return scrim;
  }

  function pickReason(id: ReasonId, fromOverlay: boolean): void {
    C.submitReason(run, id);
    save();
    if (fromOverlay) {
      overlay = null;
      const act = pendingAction;
      pendingAction = null;
      if (act) { performAttempt(act); return; }
    }
    dialog = { name: '团团', text: `贴好了：「${C.REASONS[id].label}」。` };
    render();
  }

  function performAttempt(action: 'trial' | 'depart'): void {
    const res: TransportResult = action === 'trial' ? C.trialRun(run) : C.depart(run);
    if (res.status === 'need-reason') {
      pendingAction = action;
      overlay = 'reason';
      render();
      return;
    }
    if (action === 'depart' && res.ok) {
      save(); // 发货成功先落盘，再播放演出
      C.saveCampKeepsake(run);
      view = 'recap';
      justDelivered = !res.alreadyDone && !lowFx && !ctx.settings.lowFx && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      selectedGood = null;
      ctx.audio.play('victory');
      dialog = { name: '芽', text: justDelivered ? res.message : C.campLetter(run.transport) };
      render();
      return;
    }
    save();
    ctx.audio.play(res.ok ? 'correct' : 'wrong');
    dialog = { name: '团团', text: res.message };
    render();
  }

  function requestRestart(): void {
    flushSession();
    if (getPlaytimeStatus().locked) {
      openRestLockModal(root, ctx, {
        onUnlocked: () => restartGame(),
        restLabel: '好的，回大厅',
        onRest: () => ctx.go('home'),
      });
      return;
    }
    restartGame();
  }

  function restartGame(): void {
    showWords = false;
    save();
    run = C.restartCampRun(player);
    view = 'scene';
    overlay = null;
    justDelivered = false;
    selectedGood = null;
    playingSignal = null;
    pendingAction = null;
    dialog = { name: '团团', text: '重新开始啦！望远镜里的灯又闪起来了。' };
    save();
    render();
  }

  const onKey = (e: KeyboardEvent) => {
    if (document.querySelector('.gd-mask')) return;
    if (overlay && e.key === 'Tab') {
      const buttons = root.querySelectorAll<HTMLElement>('.fc-overlay button:not(:disabled)');
      const end = buttons.length - 1;
      if (document.activeElement === buttons[e.shiftKey ? 0 : end]) {
        e.preventDefault();
        buttons[e.shiftKey ? end : 0].focus();
      }
    }
    if (e.key === 'Escape' || e.key === 'Esc') {
      if (overlay) {
        if (overlay === 'observe') { overlay = 'note'; render(); }
        else if (overlay === 'objects' || overlay === 'note' || overlay === 'info' || overlay === 'hint' || overlay === 'reason' || overlay === 'letter') closeOverlay();
        else if (overlay === 'restart') { overlay = 'pause'; render(); }
        else if (overlay === 'pause') { overlay = null; render(); }
      } else if (view === 'parcel' || view === 'tickets') extraPage('recap');
      else if (view !== 'scene' || run.location) root.querySelector<HTMLButtonElement>('[data-focus="top-back"]')?.click();
    }
  };
  document.addEventListener('visibilitychange', save);
  window.addEventListener('pagehide', save);
  document.addEventListener('keydown', onKey);

  render();

  return () => {
    stopSpeaking();
    save();
    window.removeEventListener('pagehide', save);
    document.removeEventListener('visibilitychange', save);
    document.removeEventListener('keydown', onKey);
    if (typeof window !== 'undefined') window.removeEventListener('pagehide', flushSession);
    flushSession();
  };
};