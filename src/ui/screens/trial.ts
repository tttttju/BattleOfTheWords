import { moveName } from '../battle/star-duel';
import type { MountFn } from '../../app';
import { characterFor, CHARACTER_GROUPS } from '../../characters';
import { trait } from '../../core/battle/heroes';
import { getPlaytimeStatus } from '../../core/learning/playtime';
import { CRITERIA, loadTrial, newTrial, participant, RATINGS, saveTrial, TRIAL_STEPS, trialBattle } from '../../core/modes/trial';
import { PLAYERS } from '../../core/types';
import { h, onTap } from '../common/dom';
import { decorateBackButton } from '../common/back-button';
import { openRestLockModal } from '../modals/playtime-modal';

export const mountTrial: MountFn = (root, ctx, params) => {
  root.classList.add('bg-stripes', 'trial');
  const group = loadTrial() || newTrial();
  const step = group.rounds.length;
  let index = Math.max(0, step - 1);
  let closeRest: (() => void) | undefined;
  const status = h('span', { class: 'tr-status' }, params?.saved === false ? '仅本次可用，请导出记录' : '不记姓名 · 只存在本设备');
  const persist = () => {
    status.textContent = saveTrial(group) ? '已保存在本设备' : '仅本次可用，请导出记录';
  };
  const button = (name: string, fn: () => void, extra = '') => {
    const b = h('button', { type: 'button', class: 'btn ' + extra }, name);
    onTap(b, () => { if (!b.disabled) { ctx.audio.play('tap'); fn(); } });
    return b;
  };
  const deck = h('div', { class: 'panel tr-deck' });
  const track = h('div', { class: 'tr-track' });
  const action = h('div', { class: 'tr-action' });
  const show = (i: number) => {
    index = i;
    track.textContent = deck.textContent = action.textContent = '';
    TRIAL_STEPS.forEach((name,n) => {
      const b = button((n+1)+'　'+name, () => show(n), n === i ? 'btn-primary' : '');
      b.disabled = n > step;
      if (n < step) b.appendChild(h('span', {class:'tr-check'}, ' ✓'));
      track.appendChild(b);
    });
    const past = group.rounds[i];
    const next = trialBattle(group);
    const hint = [
      '先用焰和霜对战，答对攒能量，满格后大招自动放出。',
      '座位不变，试试大招、强化和守护三种技能。',
      '两位同学换边，各选一位英雄。看看谁先拿下这一局！',
      '保持换边后的座位，联手击破龙盾，一起唤醒巨龙！',
    ];
    deck.appendChild(h('h2', null, past ? past.result + '　·　' + past.seconds + ' 秒' : hint[i]));
    const sides = h('div', { class: 'tr-sides' });
    deck.appendChild(sides);
    PLAYERS.forEach(id => {
      const side = h('section', { class: 'tr-side tr-' + id });
      const seat = participant(i,id) + '　·　' + (id === 'p1' ? '左侧' : '右侧');
      const log = past?.sides[id];
      const hero = characterFor(log?.hero ?? next!.chars[id]);
      side.appendChild(h('h3', null, seat + '　／　' + hero.nameZh));
      if (i === 2 && !past) {
        const grid = h('div', {class:'tr-grid'});
        CHARACTER_GROUPS[0].ids.forEach(key => {
          const ch = characterFor(key);
          const pick = button(ch.nameZh, () => { group.chars[id] = key; persist(); show(i); }, hero.id === key ? 'btn-primary' : '');
          pick.insertBefore(h('img', {src: ch.portrait, alt:''}),pick.firstChild);
          grid.appendChild(pick);
        });
        side.appendChild(grid);
        side.appendChild(h('p', null, trait(hero.id)));
      } else {
        side.appendChild(h('img', { class:'tr-actor', src: log && (past.result === log.participant + '获胜' || past.result === '合击成功') ? hero.win : hero.idle, alt: hero.nameZh }));
        if (log) {
          const a = log.actions;
          side.appendChild(h('p', null, '答对 ' + log.correct + ' / ' + log.answered + '　·　' +
            (i === 3 ? '支援 ' + a.assist + ' 次' : i === 0 ? '大招 ' + a.burst + ' 次'
              : '大招 ' + a.burst + '　强化 ' + a.boost + '　守护 ' + a.ward)));
        } else {
          side.appendChild(h('p', null, i === 3 ? '先完成就能支援队友' : i === 1 ? trait(hero.id) : moveName(next!, hero)));
        }
      }
      sides.appendChild(side);
    });
    if (past) {
      action.appendChild(button(step === 4 ? '记录观察' : '下一局', () => step === 4 ? observe() : show(step), 'btn-primary'));
    } else {
      action.appendChild(button('开始第 ' + (i+1) + ' 局', () => {
        const launch = () => {
          const battle = trialBattle(group);
          if (battle) { persist(); ctx.go('battle', battle); }
        };
        if (getPlaytimeStatus().locked) closeRest = openRestLockModal(root,ctx,{onUnlocked:launch});
        else launch();
      }, 'btn-primary'));
    }
  };
  const observe = () => {
    deck.textContent = action.textContent = '';
    deck.appendChild(h('h2', null, '为什么选这位英雄？哪一次出招最有用？怎么帮队友？'));
    const sides = h('div', { class:'tr-sides' });
    PLAYERS.forEach((id,n) => {
      const box = h('section',{class:'tr-side tr-' + id}, h('h3',null,n ? '2号 · 前两局在右侧' : '1号 · 前两局在左侧'));
      CRITERIA.forEach((name,j) => {
        const row = h('div',{class:'tr-rate'},h('span',null,name));
        RATINGS.forEach((text,k) => row.appendChild(button(text, () => {
          group.ratings[id][j] = k;
          persist();
          observe();
        },group.ratings[id][j] === k ? 'btn-primary' : '')));
        box.appendChild(row);
      });
      sides.appendChild(box);
    });
    const notes = h('input',{type:'text',maxLength:240,value:group.notes,placeholder:'记录孩子的想法或操作困难（选填，不填真名）'});
    notes.addEventListener('input',()=>{ group.notes = notes.value; persist(); });
    deck.appendChild(sides);
    deck.appendChild(notes);
    action.appendChild(button('回到试玩', () => show(index),'btn-primary'));
  };
  const download = () => {
    const report = {
      开始时间: new Date(group.started).toISOString(),
      题组: '动物 · 英选中 · 每题 10 秒',
      对局: group.rounds.map((r,i) => ({
        玩法: TRIAL_STEPS[i], 结果: r.result, 秒数:r.seconds,
        玩家: PLAYERS.map(id => {
          const s = r.sides[id];
          return { 编号:s.participant, 位置:id, 英雄:characterFor(s.hero).nameZh, 答对:s.correct, 已答:s.answered,
            爆发或大招:s.actions.burst, 强化:s.actions.boost, 守护:s.actions.ward, 支援:s.actions.assist };
        }),
      })),
      观察: CRITERIA.map((item,j)=>({项目:item,甲:RATINGS[group.ratings.p1[j]],乙:RATINGS[group.ratings.p2[j]]})),
      备注:group.notes,
    };
    const url = URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:'application/json'}));
    const link = h('a',{href:url,download:'双人试玩-'+group.started+'.json'});
    root.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(()=>URL.revokeObjectURL(url),3000);
  };
  const reset = () => {
    const mask = h('div',{class:'modal-mask'},h('div',{class:'modal'},
      h('h2',null,'开始新一组？'),h('p',null,'这台设备只保留一组记录，开始前可先导出。'),
      h('div',{class:'actions'},button('取消',()=>mask.remove()),button('导出记录',download),
        button('清空并重来',()=>{ const saved = saveTrial(newTrial()); ctx.go('trial',{saved}); },'btn-primary'))));
    root.appendChild(mask);
  };
  root.appendChild(h('header',null,decorateBackButton(button('回大厅',()=>ctx.go('home'))),h('h1',null,'双人试玩'),status,button('新一组',reset)));
  root.appendChild(track);
  root.appendChild(deck);
  root.appendChild(h('footer',null,button('记录观察',observe),button('导出记录',download),
    h('span',null,'动物词表 · 每题 10 秒 · 不计正式成绩'),action));
  show(index);
  return () => closeRest?.();
};
