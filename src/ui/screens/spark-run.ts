// =====================================================================
// 星火奇遇 · 轻肉鸽 5 分钟大冒险（4 态界面：路线总览 / 祝福三选一 / 命运岔路 / 冒险手账）
// 设计稿：docs/design/gameplay/spark-run.md
// 视距 1~3 米：正文 ≥28px、按钮 ≥36px、热区 ≥90×90px，全点按操作 + 键盘 1/2/3 支持。
// =====================================================================

import type { MountFn } from '../../app';
import { characterFor } from '../../characters';
import { track } from '../../core/analytics/metrics';
import { getPlaytimeStatus } from '../../core/learning/playtime';
import {
  applyBlessingPick,
  applyForkChoice,
  BLESSING_BY_ID,
  BOSS_TRAITS,
  buildSparkRunBattle,
  clearSparkRun,
  createSparkRun,
  dailyClimate,
  detectResonance,
  draftBlessingOffer,
  loadSparkRun,
  loadSparkWeekly,
  markWeeklyChestClaimed,
  rerollBlessingOffer,
  saveSparkRun,
  settleSparkRunStage,
  sparkTotalClears,
  WEEKLY_STAMP_GOAL,
  type BlessingId,
  type SparkRunSave,
} from '../../core/modes/spark-run';
import { SPARK_PET_SKILLS } from '../../core/modes/spark-run-pets';
import { profileKey } from '../../core/progression/collection';
import { WORLDS } from '../../core/progression/festival';
import {
  claimWeeklySparkRunChest,
  getUnlockProfile,
  grantSparkRunBonus,
  type UnlockSettlement,
} from '../../core/progression/unlocks';
import { SUBJECT_LABELS, type BattleParams, type CoopSummary, type Subject } from '../../core/types';
import { PETS, type StickerDef } from '../../data/unlock-catalog';
import chestArt from '../battle/chest.svg';
import dragonArt from '../battle/cloud-dragon.svg';
import { backButton } from '../common/back-button';
import { h, onTap } from '../common/dom';
import { guideButton } from '../common/guide';
import { icon } from '../common/icons';
import { bossArt } from '../common/legend';
import { chestSvg, petSvg } from '../common/pet-art';
import { portraitStyle } from '../common/portrait';
import { openRestLockModal } from '../modals/playtime-modal';
import { openChestModal, showUnlockBanner } from '../modals/unlock-modals';

export interface SparkRunScreenParams {
  battle?: BattleParams;
  coop?: CoopSummary;
  unlocks?: UnlockSettlement;
  sparkStats?: { mistakesFixed: number; bonusSparks: number };
}

const SUBJECT_LIST: readonly Subject[] = ['english', 'math', 'chinese', 'science'];

const RESONANCE_NAMES: Record<string, string> = {
  learn: '破茧学者共鸣',
  combo: '雷火连击共鸣',
  super: '超新星爆发共鸣',
  pet: '星灵双星共鸣',
  guard: '钢铁守望共鸣',
};

const RARITY_LABEL: Record<StickerDef['rarity'], string> = {
  common: '普通贴纸',
  rare: '稀有贴纸',
  foil: '传说闪卡',
};

export const mountSparkRun: MountFn = (root, ctx, incoming?: SparkRunScreenParams) => {
  ctx.audio.startBgm('lobby');
  root.className = 'screen screen-spark-run sr-root';

  const p1Key = profileKey(ctx.settings, 'p1');
  const p2Key = profileKey(ctx.settings, 'p2');
  const unbinds: Array<() => void> = [];
  let closeChildModal: (() => void) | null = null;
  let confirmRestart = false;
  let upgradedNotice: BlessingId | undefined;
  let weeklyReveal: { sticker?: StickerDef; sparksGained: number; allFull?: boolean; groupBonus?: string } | null = null;

  const currentSubject = (): Subject => ctx.settings.subject || 'english';

  // 初始化或承接战后结算
  let run: SparkRunSave;
  let hasSavedRun = false;

  if (incoming?.battle?.sparkRun && incoming.coop) {
    const existing = loadSparkRun(p1Key) || createSparkRun(p1Key, {
      solo: Boolean(incoming.battle.config.solo),
      subject: incoming.battle.choicePack ? incoming.battle.choicePack.subject : 'english',
      listId: incoming.battle.listId,
    });
    const settled = settleSparkRunStage(existing, incoming.coop, incoming.sparkStats);
    run = settled.run;
    upgradedNotice = settled.upgradedId;

    // 发放星火奇遇额外星火与宝箱奖励（P1 与双人人类 P2 各自独立入账）
    if (settled.bonusSparks > 0 || settled.bonusChests > 0) {
      grantSparkRunBonus(p1Key, { sparks: settled.bonusSparks, chests: settled.bonusChests });
      if (!run.solo && !ctx.settings.ai && p2Key !== p1Key) {
        grantSparkRunBonus(p2Key, { sparks: settled.bonusSparks, chests: settled.bonusChests });
      }
    }

    track({ e: 'entry', btn: `spark-run-s${incoming.battle.sparkRun.stage}-${incoming.coop.outcome}` });

    if (run.phase === 'report') {
      clearSparkRun(p1Key);
      hasSavedRun = false;
      ctx.audio.play(run.outcome === 'cleared' ? 'victory' : 'tap');
    } else {
      saveSparkRun(run);
      hasSavedRun = true;
      ctx.audio.play('chargeReady');
    }
  } else {
    const saved = loadSparkRun(p1Key);
    if (saved) {
      run = saved;
      hasSavedRun = true;
    } else {
      run = createSparkRun(p1Key, {
        solo: Boolean(ctx.settings.config.solo),
        subject: currentSubject(),
        listId: ctx.settings.lastListId || 'default',
      });
      hasSavedRun = false;
    }
  }

  const startBattleForRun = (targetRun: SparkRunSave) => {
    const launch = () => {
      const next = { ...targetRun, phase: 'battle' as const };
      saveSparkRun(next);
      track({ e: 'entry', btn: `spark-run-launch-s${next.stage}` });
      const battleParams = buildSparkRunBattle(next, ctx.settings);
      ctx.go('battle', battleParams);
    };
    if (getPlaytimeStatus().locked) {
      openRestLockModal(root, ctx, {
        onUnlocked: launch,
        restLabel: '好的，回大厅',
        onRest: () => ctx.go('home'),
      });
      return;
    }
    launch();
  };

  const handlePickBlessing = (id: BlessingId) => {
    ctx.audio.play('chargeReady');
    run = applyBlessingPick(run, id);
    saveSparkRun(run);
    hasSavedRun = true;
    render();
  };

  const handleWeeklyClaim = () => {
    const weekly = loadSparkWeekly(p1Key);
    if (weekly.weeklyChestClaimed || weekly.stampDays.length < WEEKLY_STAMP_GOAL) return;
    if (!markWeeklyChestClaimed(p1Key)) return;
    const reward = claimWeeklySparkRunChest(p1Key);
    ctx.audio.play('victory');
    weeklyReveal = reward;
    render();
  };

  const renderTopBar = (subtitle: string, showModeToggle: boolean) => {
    const back = backButton('回大厅');
    onTap(back, () => { ctx.audio.play('tap'); ctx.go('home'); });

    const climate = dailyClimate();
    const climatePill = h('div', { class: 'sr-climate-pill' },
      h('span', { class: 'sr-climate-dot', 'aria-hidden': 'true' }),
      h('strong', { class: 'cn-strong' }, climate.name),
      h('span', { class: 'sr-climate-hint' }, climate.shortHint),
    );
    climatePill.style.setProperty('--sr-climate', climate.color);

    const help = guideButton(root, ctx, 'spark-run', { topic: () => 'spark-run' });

    const rightControls = h('div', { class: 'sr-top-right' });
    if (showModeToggle) {
      const canSwitch = !hasSavedRun || run.stage === 1;
      const soloBtn = h('button', {
        class: `sr-seg-btn cn-strong${run.solo ? ' on' : ''}`,
        type: 'button',
        disabled: !canSwitch,
        title: canSwitch ? '一人闯三关' : '进行中的奇遇不可更换人数，可重新开一轮',
      }, '单人') as HTMLButtonElement;
      const duoBtn = h('button', {
        class: `sr-seg-btn cn-strong${!run.solo ? ' on' : ''}`,
        type: 'button',
        disabled: !canSwitch,
        title: canSwitch ? '亲子/同桌双人闯三关' : '进行中的奇遇不可更换人数，可重新开一轮',
      }, '双人') as HTMLButtonElement;
      onTap(soloBtn, () => {
        if (run.solo || !canSwitch) return;
        ctx.audio.play('tap');
        run = { ...run, solo: true };
        if (hasSavedRun) saveSparkRun(run);
        render();
      });
      onTap(duoBtn, () => {
        if (!run.solo || !canSwitch) return;
        ctx.audio.play('tap');
        run = { ...run, solo: false };
        if (hasSavedRun) saveSparkRun(run);
        render();
      });
      rightControls.appendChild(h('div', { class: 'sr-seg', role: 'group', 'aria-label': '奇遇人数' }, soloBtn, duoBtn));
    }
    rightControls.appendChild(help);

    return h('header', { class: 'sr-topbar' },
      back,
      h('div', { class: 'sr-title-group' },
        h('h1', { class: 'sr-title cn-strong' }, '星火奇遇'),
        h('span', { class: 'sr-subtitle' }, subtitle),
      ),
      climatePill,
      rightControls,
    );
  };

  const renderBlessingStrip = (showEmptyHint = false) => {
    const res = detectResonance(run.blessings);
    const wrap = h('div', { class: 'sr-blessing-strip' });
    if (!run.blessings.length) {
      if (showEmptyHint) {
        wrap.appendChild(h('span', { class: 'sr-blessing-empty' }, '通关第 1、2 关各挑 1 张星火祝福，凑齐 2 张同流派激活共鸣！'));
      }
      return wrap;
    }
    for (let i = 0; i < run.blessings.length; i++) {
      const b = run.blessings[i];
      const def = BLESSING_BY_ID[b.id];
      if (!def) continue;
      const chip = h('span', {
        class: `sr-chip${b.tier === 2 ? ' is-gold' : ''}`,
      },
        icon(def.icon, 24),
        h('strong', null, def.name + (b.tier === 2 ? ' ★2' : '')),
      );
      chip.style.setProperty('--sr-chip-color', def.color);
      wrap.appendChild(chip);
    }
    if (res) {
      wrap.appendChild(h('span', { class: 'sr-chip is-resonance' }, '✨ ' + (RESONANCE_NAMES[res] || '流派共鸣')));
    }
    return wrap;
  };

  const renderWeeklyBar = (compact = false) => {
    const weekly = loadSparkWeekly(p1Key);
    const count = weekly.stampDays.length;
    const ready = count >= WEEKLY_STAMP_GOAL && !weekly.weeklyChestClaimed;
    const stamps = h('div', { class: 'sr-stamps' });
    for (let i = 0; i < WEEKLY_STAMP_GOAL; i++) {
      const lit = i < count;
      const isNew = Boolean(run.stampAwarded && lit && i === count - 1 && run.phase === 'report');
      stamps.appendChild(h('span', {
        class: `sr-stamp${lit ? ' is-lit' : ''}${isNew ? ' is-new' : ''}`,
        'aria-label': lit ? `第 ${i + 1} 枚印章已盖` : `第 ${i + 1} 枚印章未盖`,
      }, lit ? '★' : String(i + 1)));
    }
    const bar = h('div', { class: `sr-weekly-card panel${compact ? ' is-compact' : ''}` },
      h('div', { class: 'sr-weekly-head' },
        h('strong', { class: 'cn-strong' }, `本周印章 ${Math.min(count, WEEKLY_STAMP_GOAL)} / ${WEEKLY_STAMP_GOAL}`),
        h('span', { class: 'sr-weekly-sub' }, weekly.weeklyChestClaimed
          ? '本周传说宝箱已领取！'
          : ready ? '印章集齐！快领必出新贴纸传说宝箱！' : '每周通关 4 天送传说贴纸宝箱'),
      ),
      stamps,
    );
    if (ready) {
      const claimBtn = h('button', { class: 'btn btn-primary sr-weekly-claim', type: 'button' }, '领取传说大宝箱！');
      onTap(claimBtn, handleWeeklyClaim);
      bar.appendChild(claimBtn);
    }
    return bar;
  };

  const renderHub = () => {
    const boss = BOSS_TRAITS[run.bossIndex] || BOSS_TRAITS[0];
    const world = WORLDS[run.bossIndex] || WORLDS[0];
    const bossImg = boss.id === 'dragon' ? dragonArt : bossArt(0, world);
    const guardImg = bossArt(0);
    const p1Ul = getUnlockProfile(p1Key);
    const p1Char = characterFor(ctx.settings.chars.p1);
    const equippedPet = p1Ul.equipped.pet;
    const petDef = equippedPet ? PETS.find(p => p.id === equippedPet) : undefined;
    const petSkill = equippedPet ? SPARK_PET_SKILLS[equippedPet] : undefined;
    const totalClears = sparkTotalClears(p1Key);

    root.appendChild(renderTopBar(`3 关 5 分钟轻肉鸽 · 累计通关 ${totalClears} 轮`, true));

    // 学科快速切换（与当前设置同步，第 1 关开始前可随时换学科）
    const subjectBar = h('div', { class: 'sr-subject-bar', role: 'group', 'aria-label': '出题学科' },
      h('span', { class: 'sr-subject-label' }, '本轮学科：'),
    );
    const activeSub = currentSubject();
    for (let i = 0; i < SUBJECT_LIST.length; i++) {
      const sub = SUBJECT_LIST[i];
      const btn = h('button', {
        class: `sr-sub-pill cn-strong${sub === activeSub ? ' on' : ''}`,
        type: 'button',
      }, SUBJECT_LABELS[sub]);
      onTap(btn, () => {
        if (sub === currentSubject()) return;
        ctx.audio.play('tap');
        ctx.updateSettings({ subject: sub });
        run = { ...run, subject: sub };
        if (hasSavedRun) saveSparkRun(run);
        render();
      });
      subjectBar.appendChild(btn);
    }

    // 3 关路线节点
    const nodeState = (n: 1 | 2 | 3) => (run.stage > n ? 'done' : run.stage === n ? 'current' : 'locked');
    const makeNode = (
      num: 1 | 2 | 3,
      kicker: string,
      title: string,
      desc: string,
      artUrl: string | undefined,
      accent?: string,
    ) => {
      const st = nodeState(num);
      const nodeEl = h('article', {
        class: `sr-node panel is-${st}`,
      },
        h('div', { class: 'sr-node-badge cn-strong' }, st === 'done' ? '✓ 已通关' : st === 'current' ? `当前 · 第 ${num} 关` : `第 ${num} 关`),
        h('div', { class: 'sr-node-art' },
          artUrl ? h('img', { src: artUrl, alt: '', draggable: 'false' }) : icon('sparkle', 72),
        ),
        h('div', { class: 'sr-node-kicker' }, kicker),
        h('h2', { class: 'sr-node-title cn-strong' }, title),
        h('p', { class: 'sr-node-desc' }, desc),
      );
      if (accent) nodeEl.style.setProperty('--sr-node-accent', accent);
      return nodeEl;
    };

    const trail = h('section', { class: 'sr-trail', 'aria-label': '三关奇遇路线' },
      makeNode(1, '热身前哨', '星火前哨守卫', '答对 5~7 题即可破关，立刻翻牌三选一领星火祝福！', guardImg, '#ff9a4a'),
      h('div', { class: `sr-connector${run.stage > 1 ? ' is-lit' : ''}`, 'aria-hidden': 'true' }, '➜'),
      makeNode(
        2,
        run.forkChoice === 'chest' ? '已选：宝箱怪' : run.forkChoice === 'camp' ? '已选：星灵营地' : '命运岔路二选一',
        run.forkChoice === 'chest' ? '黄金宝箱怪' : run.forkChoice === 'camp' ? '星灵营地' : '营地 or 宝箱怪',
        run.forkChoice === 'chest'
          ? '零反击！限时破箱多掉 1 个星火宝箱'
          : run.forkChoice === 'camp'
            ? '回满体力 + 强化 1 张祝福至金色 ★2'
            : '稳健去营地回血升级，或冲刺挑战零反击宝箱怪！',
        chestArt,
        '#ffd65c',
      ),
      h('div', { class: `sr-connector${run.stage > 2 ? ' is-lit' : ''}`, 'aria-hidden': 'true' }, '➜'),
      makeNode(
        3,
        `${boss.worldName} · 词条【${boss.traitName}】`,
        boss.bossName,
        `${boss.hint}（${boss.counterHint}）`,
        bossImg,
        world.color,
      ),
    );

    // 下方编队卡 + 星灵技 + 每周印章
    const petCard = h('div', { class: 'sr-loadout-card panel' },
      h('div', { class: 'sr-hero-mini' },
        h('img', { src: p1Char.portrait, style: portraitStyle(p1Char.id), alt: '', draggable: 'false' }),
      ),
      equippedPet && petDef && petSkill
        ? h('div', { class: 'sr-pet-info' },
          h('div', { class: 'sr-pet-art' }, petSvg(equippedPet, 86, p1Ul.counters.totalCorrect)),
          h('div', { class: 'sr-pet-copy' },
            h('div', { class: 'sr-pet-title cn-strong' }, `${petDef.name} · 参战技【${petSkill.name}】`),
            h('div', { class: 'sr-pet-desc' }, petSkill.summary),
          ),
        )
        : h('div', { class: 'sr-pet-info' },
          h('div', { class: 'sr-pet-copy' },
            h('div', { class: 'sr-pet-title cn-strong' }, `${p1Char.nameZh} 出阵！`),
            h('div', { class: 'sr-pet-desc' }, '完成任意 1 局即可领养小火狐，带星灵参战释放专属技能！'),
          ),
        ),
    );

    const midRow = h('section', { class: 'sr-mid-row' }, petCard, renderWeeklyBar(true));

    // 底部主操作区
    const startLabel = hasSavedRun
      ? `继续挑战 · 第 ${run.stage} 关！`
      : '出发！开启 3 关星火奇遇';
    const startBtn = h('button', { class: 'btn btn-primary sr-main-cta', type: 'button' }, startLabel);
    onTap(startBtn, () => {
      ctx.audio.play('select');
      startBattleForRun(run);
    });

    const dock = h('footer', { class: 'sr-dock' }, renderBlessingStrip(true), h('div', { class: 'sr-dock-actions' }, startBtn));

    if (hasSavedRun) {
      if (confirmRestart) {
        const cancelBtn = h('button', { class: 'btn btn-ghost sr-sub-cta', type: 'button' }, '取消');
        const sureBtn = h('button', { class: 'btn btn-danger sr-sub-cta', type: 'button' }, '确定重新开一轮');
        onTap(cancelBtn, () => { ctx.audio.play('tap'); confirmRestart = false; render(); });
        onTap(sureBtn, () => {
          ctx.audio.play('tap');
          confirmRestart = false;
          clearSparkRun(p1Key);
          run = createSparkRun(p1Key, {
            solo: run.solo,
            subject: currentSubject(),
            listId: ctx.settings.lastListId || 'default',
          });
          hasSavedRun = false;
          render();
        });
        dock.lastElementChild!.appendChild(cancelBtn);
        dock.lastElementChild!.appendChild(sureBtn);
      } else {
        const resetBtn = h('button', { class: 'btn btn-ghost sr-sub-cta', type: 'button' }, '重新开一轮');
        onTap(resetBtn, () => { ctx.audio.play('tap'); confirmRestart = true; render(); });
        dock.lastElementChild!.appendChild(resetBtn);
      }
    }

    if (p1Ul.chests > 0) {
      const chestBtn = h('button', { class: 'btn btn-gold sr-sub-cta', type: 'button' }, `拆宝箱（${p1Ul.chests}）`);
      onTap(chestBtn, () => {
        ctx.audio.play('tap');
        closeChildModal = openChestModal(root, ctx, p1Key, () => render());
      });
      dock.lastElementChild!.appendChild(chestBtn);
    }

    root.appendChild(h('main', { class: 'sr-main sr-hub' }, subjectBar, trail, midRow, dock));
  };

  const renderPick = () => {
    const offer = run.draftOffer && run.draftOffer.length ? run.draftOffer : draftBlessingOffer(run, run.stage);
    if (!run.draftOffer) {
      run = { ...run, draftOffer: offer };
      saveSparkRun(run);
    }

    root.appendChild(renderTopBar(`第 ${run.stage} 关胜利！挑 1 张星火祝福带进下一关`, false));

    const headerNotice = upgradedNotice && BLESSING_BY_ID[upgradedNotice]
      ? h('div', { class: 'sr-camp-banner cn-strong' },
        `✨ 星灵营地补给完成：全员回满体力，「${BLESSING_BY_ID[upgradedNotice].name}」已进化为金色 ★2！`)
      : null;

    const cards = h('div', { class: 'sr-pick-grid' });
    for (let i = 0; i < offer.length; i++) {
      const id = offer[i];
      const def = BLESSING_BY_ID[id];
      if (!def) continue;
      const previewRes = detectResonance([...run.blessings, { id, tier: 1, owner: 'shared' }]);
      const triggersRes = Boolean(previewRes && previewRes !== detectResonance(run.blessings));
      const card = h('button', {
        class: 'sr-pick-card panel',
        type: 'button',
        'aria-keyshortcuts': String(i + 1),
      },
        h('span', { class: 'sr-pick-key display' }, String(i + 1)),
        h('span', { class: 'sr-pick-cat cn-strong' }, def.categoryLabel),
        h('div', { class: 'sr-pick-icon' }, icon(def.icon, 56)),
        h('h2', { class: 'sr-pick-name cn-strong' }, def.name),
        h('p', { class: 'sr-pick-desc' }, def.shortDesc),
        triggersRes ? h('div', { class: 'sr-pick-res cn-strong' }, `✨ 激活【${RESONANCE_NAMES[previewRes!] || '流派共鸣'}】！`) : null,
        h('span', { class: 'sr-pick-go cn-strong' }, '选择这张祝福'),
      );
      card.style.setProperty('--sr-card-color', def.color);
      onTap(card, () => handlePickBlessing(id));
      cards.appendChild(card);
    }

    const actions = h('div', { class: 'sr-pick-footer' }, renderBlessingStrip(false));
    if (run.rerollsLeft > 0) {
      const rerollBtn = h('button', { class: 'btn btn-gold sr-sub-cta', type: 'button' }, `全星闪耀日 · 免费换一批（剩 ${run.rerollsLeft} 次）`);
      onTap(rerollBtn, () => {
        ctx.audio.play('select');
        run = rerollBlessingOffer(run);
        saveSparkRun(run);
        render();
      });
      actions.appendChild(rerollBtn);
    }

    root.appendChild(h('main', { class: 'sr-main sr-pick' },
      headerNotice,
      h('div', { class: 'sr-pick-lead' }, '点按任一张星火祝福卡（或按键盘 1 / 2 / 3）'),
      cards,
      actions,
    ));
  };

  const renderFork = () => {
    const boss = BOSS_TRAITS[run.bossIndex] || BOSS_TRAITS[0];
    const hpPct = Math.round(run.hpRatio.p1 * 100);
    root.appendChild(renderTopBar(`第 2 关命运岔路 · 下一关首领：${boss.bossName}`, false));

    const campCard = h('button', { class: 'sr-fork-card panel is-camp', type: 'button', 'aria-keyshortcuts': '1' },
      h('span', { class: 'sr-pick-key display' }, '1'),
      h('span', { class: 'sr-fork-tag cn-strong' }, '稳健成长'),
      h('div', { class: 'sr-fork-art' }, h('img', { src: bossArt(2) || bossArt(0) || '', alt: '', draggable: 'false' })),
      h('h2', { class: 'sr-fork-title cn-strong' }, '星灵营地'),
      h('p', { class: 'sr-fork-desc' }, '答对 3~4 题击败守卫，全员瞬间回满体力，并把你手中的 1 张祝福升级为金色 ★2！'),
      h('div', { class: 'sr-fork-foot cn-strong' }, hpPct < 70 ? `当前体力 ${hpPct}% · 强烈推荐！` : '进入星灵营地 ➜'),
    );

    const chestCard = h('button', { class: 'sr-fork-card panel is-chest', type: 'button', 'aria-keyshortcuts': '2' },
      h('span', { class: 'sr-pick-key display' }, '2'),
      h('span', { class: 'sr-fork-tag cn-strong' }, '惊喜冲刺'),
      h('div', { class: 'sr-fork-art' }, h('img', { src: chestArt, alt: '', draggable: 'false' })),
      h('h2', { class: 'sr-fork-title cn-strong' }, '黄金宝箱怪'),
      h('p', { class: 'sr-fork-desc' }, '完全零反击！限时答对 4~6 题就能撬开宝箱怪，直接额外多拿 1 个星火宝箱！'),
      h('div', { class: 'sr-fork-foot cn-strong' }, '挑战黄金宝箱怪 ➜'),
    );

    onTap(campCard, () => {
      ctx.audio.play('select');
      run = applyForkChoice(run, 'camp');
      startBattleForRun(run);
    });
    onTap(chestCard, () => {
      ctx.audio.play('select');
      run = applyForkChoice(run, 'chest');
      startBattleForRun(run);
    });

    root.appendChild(h('main', { class: 'sr-main sr-fork' },
      h('div', { class: 'sr-pick-lead' }, `当前体力 ${hpPct}% · 选一条第 2 关冒险路线（可按 1 或 2）`),
      h('div', { class: 'sr-fork-grid' }, campCard, chestCard),
      h('div', { class: 'sr-pick-footer' }, renderBlessingStrip(false)),
    ));
  };

  const renderReport = () => {
    const cleared = run.outcome === 'cleared';
    const boss = BOSS_TRAITS[run.bossIndex] || BOSS_TRAITS[0];
    const p1Ul = getUnlockProfile(p1Key);

    root.appendChild(renderTopBar(cleared ? '三星火奇遇大冒险圆满通关！' : '奇遇暂告一段落 · 本轮收获已全部收好', false));

    const heroBanner = h('section', { class: `sr-report-hero panel${cleared ? ' is-win' : ' is-try'}` },
      h('div', { class: 'sr-report-badge cn-strong' }, cleared ? '🏆 星火奇遇通关！' : '✨ 冒险辛苦啦！'),
      h('h2', { class: 'sr-report-title cn-strong' }, cleared ? `成功击败【${boss.bossName}】！` : `止步第 ${run.stage} 关 · 错题已记入复习本`),
      h('p', { class: 'sr-report-sub' }, cleared
        ? (run.stampAwarded ? '今日奇遇印章已盖好！快看看拆箱收获吧！' : '今日印章此前已盖好，通关大宝箱已放入你的星火宝库！')
        : '所有答对题数与星火奖励都已保留，换一套祝福随时再来！'),
    );

    const statsGrid = h('section', { class: 'sr-report-stats' },
      h('div', { class: 'sr-stat panel' },
        h('span', { class: 'sr-stat-label' }, '本轮答对'),
        h('strong', { class: 'sr-stat-val display' }, `${run.stats.correct} 题`),
      ),
      h('div', { class: 'sr-stat panel is-highlight' },
        h('span', { class: 'sr-stat-label' }, '攻克错题'),
        h('strong', { class: 'sr-stat-val display' }, `${run.stats.mistakesFixed} 题`),
      ),
      h('div', { class: 'sr-stat panel' },
        h('span', { class: 'sr-stat-label' }, '奇遇星火加成'),
        h('strong', { class: 'sr-stat-val display' }, `+${run.stats.bonusSparks}`),
      ),
      h('div', { class: 'sr-stat panel is-gold' },
        h('span', { class: 'sr-stat-label' }, '额外星火宝箱'),
        h('strong', { class: 'sr-stat-val display' }, `+${run.stats.bonusChests} 个`),
      ),
    );

    const actions = h('div', { class: 'sr-report-actions' });
    if (p1Ul.chests > 0) {
      const openBtn = h('button', { class: 'btn btn-gold sr-main-cta', type: 'button' }, `敲 3 下拆星火宝箱！（剩 ${p1Ul.chests} 个）`);
      onTap(openBtn, () => {
        ctx.audio.play('select');
        closeChildModal = openChestModal(root, ctx, p1Key, () => render());
      });
      actions.appendChild(openBtn);
    }
    const againBtn = h('button', { class: 'btn btn-primary sr-main-cta', type: 'button' }, '再来一轮奇遇');
    onTap(againBtn, () => {
      ctx.audio.play('select');
      run = createSparkRun(p1Key, {
        solo: run.solo,
        subject: currentSubject(),
        listId: ctx.settings.lastListId || 'default',
      });
      hasSavedRun = false;
      render();
    });
    const homeBtn = backButton('回大厅', undefined, 'sr-sub-cta');
    onTap(homeBtn, () => { ctx.audio.play('tap'); ctx.go('home'); });
    actions.appendChild(againBtn);
    actions.appendChild(homeBtn);

    root.appendChild(h('main', { class: 'sr-main sr-report' },
      heroBanner,
      statsGrid,
      renderBlessingStrip(false),
      renderWeeklyBar(false),
      actions,
    ));
  };

  const renderWeeklyModal = () => {
    if (!weeklyReveal) return;
    const okBtn = h('button', { class: 'btn btn-primary sr-main-cta', type: 'button' }, '收进百兽图鉴！');
    onTap(okBtn, () => {
      ctx.audio.play('tap');
      weeklyReveal = null;
      render();
    });
    const body = weeklyReveal.sticker
      ? h('div', { class: 'sr-weekly-modal-card' },
        h('span', { class: `sr-rarity-pill is-${weeklyReveal.sticker.rarity}` }, RARITY_LABEL[weeklyReveal.sticker.rarity]),
        h('div', { class: 'sr-weekly-sticker-emoji' }, weeklyReveal.sticker.emoji),
        h('h3', { class: 'cn-strong' }, weeklyReveal.sticker.name),
        h('p', null, weeklyReveal.sticker.fact),
        h('div', { class: 'sr-weekly-sparks cn-strong' }, `同时收获 +${weeklyReveal.sparksGained} 星火！${weeklyReveal.groupBonus ? '（含系列集齐奖！）' : ''}`),
      )
      : h('div', { class: 'sr-weekly-modal-card' },
        chestSvg(120, 3),
        h('h3', { class: 'cn-strong' }, '图鉴已全部集齐！'),
        h('p', null, `传说宝箱化作 +${weeklyReveal.sparksGained} 星火存入你的宝库！`),
      );
    root.appendChild(h('div', { class: 'modal-mask sr-weekly-mask', role: 'dialog', 'aria-modal': 'true', 'aria-label': '每周传说大宝箱' },
      h('section', { class: 'modal sr-weekly-modal' },
        h('div', { class: 'sr-report-badge cn-strong' }, '🌟 每周 4 印章 · 传说大宝箱'),
        body,
        h('div', { class: 'actions' }, okBtn),
      ),
    ));
  };

  const render = () => {
    root.textContent = '';
    if (run.phase === 'pick') renderPick();
    else if (run.phase === 'fork') renderFork();
    else if (run.phase === 'report') renderReport();
    else renderHub();
    if (weeklyReveal) renderWeeklyModal();
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    if (root.querySelector('.ul-chest-mask, .gd-mask, .pt-lock-mask')) return;
    if (weeklyReveal) {
      if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        weeklyReveal = null;
        render();
      }
      return;
    }
    if (e.key === 'Escape') {
      e.preventDefault();
      ctx.audio.play('tap');
      ctx.go('home');
      return;
    }
    if (run.phase === 'pick' && run.draftOffer) {
      const idx = e.key === '1' ? 0 : e.key === '2' ? 1 : e.key === '3' ? 2 : -1;
      if (idx >= 0 && run.draftOffer[idx]) {
        e.preventDefault();
        handlePickBlessing(run.draftOffer[idx]);
      }
    } else if (run.phase === 'fork') {
      if (e.key === '1') {
        e.preventDefault();
        ctx.audio.play('select');
        run = applyForkChoice(run, 'camp');
        startBattleForRun(run);
      } else if (e.key === '2') {
        e.preventDefault();
        ctx.audio.play('select');
        run = applyForkChoice(run, 'chest');
        startBattleForRun(run);
      }
    }
  };
  window.addEventListener('keydown', onKeyDown);
  unbinds.push(() => window.removeEventListener('keydown', onKeyDown));

  render();
  if (run.phase === 'report' && run.stampAwarded) {
    showUnlockBanner(root, '今日奇遇印章 +1！');
  }

  return () => {
    if (closeChildModal) closeChildModal();
    for (let i = 0; i < unbinds.length; i++) unbinds[i]();
  };
};
