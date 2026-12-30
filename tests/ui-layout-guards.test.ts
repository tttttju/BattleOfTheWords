import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('全站界面防遮挡与防裁切布局守卫', () => {
  it('首页 7 按钮满载（复习 + 星火奇遇）保留双排宽容度且不与角色展台抢占热区', () => {
    const homeTs = readFileSync(resolve('src/ui/screens/home.ts'), 'utf8');
    const screensCss = readFileSync(resolve('src/styles/screens.css'), 'utf8');
    const ptCss = readFileSync(resolve('src/styles/parent-playtime.css'), 'utf8');

    expect(homeTs).toContain("sc-home-sub-row' + (!reviewBtn.hidden ? ' is-wide' : '')");
    // 较宽的复习与星火奇遇入口靠前排布，确保第二排 4 枚常规入口稳居两排内
    const subStart = homeTs.indexOf('sc-home-sub-row');
    const subChunk = homeTs.slice(subStart, subStart + 260);
    expect(subChunk.indexOf('sparkRunBtn')).toBeGreaterThan(-1);
    expect(subChunk.indexOf('dailyBtn')).toBeGreaterThan(subChunk.indexOf('sparkRunBtn'));

    const centerW = Number(screensCss.match(/\.sc-home-center\s*\{[^}]*width:\s*(\d+)px/)?.[1] || 0);
    const centerL = Number(screensCss.match(/\.sc-home-center\s*\{[^}]*left:\s*(\d+)px/)?.[1] || 0);
    const charW = Number(screensCss.match(/\.sc-home-char\s*\{[^}]*width:\s*(\d+)px/)?.[1] || 0);
    const charL = Number(screensCss.match(/\.sc-home-char-p1\s*\{[^}]*left:\s*(\d+)px/)?.[1] || 0);
    expect(centerW).toBeGreaterThanOrEqual(976);
    expect(centerL).toBeGreaterThanOrEqual(charL + charW);
    expect(1920 - (centerL + centerW)).toBeGreaterThanOrEqual(charL + charW);
    expect(ptCss).toContain('.sc-home-sub-row.is-wide');
  });

  it('星火远征顶栏将玩法指引纳入左组弹性排版，不与标题重叠；任务条支持整项换行', () => {
    const forestTs = readFileSync(resolve('src/ui/screens/forest.ts'), 'utf8');
    const forestCss = readFileSync(resolve('src/styles/forest.css'), 'utf8');
    const guideCss = readFileSync(resolve('src/styles/guide.css'), 'utf8');

    expect(forestTs).toContain('fr-head-left');
    expect(forestTs).toContain('fr-star-count');
    expect(guideCss).toContain('.fr-head .gd-open.gd-forest');
    expect(guideCss).toMatch(/\.fr-head\s+\.gd-open\.gd-forest\s*\{[^}]*position:\s*static/);
    expect(forestCss).toMatch(/\.fr-tasks\s*\{[^}]*display:\s*flex/);
    expect(forestCss).toMatch(/\.fr-tasks\s+span\s*\{[^}]*white-space:\s*nowrap/);
  });

  it('新手指引主内容行使用 minmax(0, 1fr) 并在步骤区内部滚动，绝不把底栏按钮挤出弹窗', () => {
    const guideCss = readFileSync(resolve('src/styles/guide.css'), 'utf8');
    expect(guideCss).toMatch(/\.gd-main\s*\{[^}]*grid-template-rows:\s*120px\s+minmax\(0,\s*1fr\)\s+128px/);
    expect(guideCss).toMatch(/\.gd-steps\s*\{[^}]*overflow-y:\s*auto/);
  });

  it('结算页错词滚动提示横跨两列不压首行错词，胜出徽章与胜者名字保留安全边距', () => {
    const vcCss = readFileSync(resolve('src/styles/visual-craft.css'), 'utf8');
    expect(vcCss).toMatch(/\.sc-miss-grid\.is-overflow::after\s*\{[^}]*grid-column:\s*1\s*\/\s*-1/);
    expect(vcCss).toContain('.sc-result .sc-score-win .sc-score-who');
  });

  it('对战页血条皮肤挂在 .bt-health、跳过热区不压题干、称号胶囊不挤毁玩家名、钟表键帽不压选项文字', () => {
    const battleTs = readFileSync(resolve('src/ui/battle/battle.ts'), 'utf8');
    const bcCss = readFileSync(resolve('src/styles/battle-craft.css'), 'utf8');
    const clockCss = readFileSync(resolve('src/styles/clock.css'), 'utf8');

    expect(battleTs).toContain(".bt-hud-' + side + ' .bt-health");
    expect(bcCss).toContain('.bt-panel-player .ul-bt-title');
    expect(bcCss).toContain(':not(.bt-prompt-clock-text)');
    expect(bcCss).toMatch(/\.bt-combo:not\(\.bt-visible\)\s*\{[^}]*display:\s*none/);
    expect(clockCss).toMatch(/\.bt-root\s+\.bt-question-panel\.bt-panel-clock\s+\.bt-option\s*\{[^}]*padding:\s*0\s+12px\s+0\s+48px/);
    expect(clockCss).toMatch(/\.bt-root\s+\.bt-question-panel\.bt-panel-clock-options\s+\.bt-options\s*\{[^}]*height:\s*326px/);
  });

  it('开局年级选中勾、词表内置角标与收藏室称号胶囊均保持边界洁净', () => {
    const screensCss = readFileSync(resolve('src/styles/screens.css'), 'utf8');
    const listsCss = readFileSync(resolve('src/styles/lists.css'), 'utf8');
    const baseCss = readFileSync(resolve('src/styles/base.css'), 'utf8');

    expect(screensCss).toContain('.sc-setup .sc-study-grades .chip.sc-study-pick.on::before');
    expect(listsCss).toMatch(/\.ls-card-name\s*\{[^}]*margin-right:\s*92px/);
    expect(baseCss).toMatch(/\.ul-title-pill\s*\{[^}]*line-height:\s*1\.25/);
  });
});
