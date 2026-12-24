import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CHARACTER_IDS } from '../src/characters';
import {
  BATTLE_BOX_ASPECT,
  COLLECTION_BOX_ASPECT,
  DEFAULT_HEAD_ANCHOR,
  HEAD_ANCHORS,
  computeHeadwearLayout,
  resolveHeadAnchor,
} from '../src/ui/common/head-anchor';

describe('角色头部锚点与帽子定位', () => {
  it('所有内置角色及糖糖预设三套外观都有明确头部锚点且范围合理', () => {
    const required = [...CHARACTER_IDS, 'tang-cat', 'tang-pilot', 'tang-knight'] as const;
    for (const id of required) {
      const anchor = HEAD_ANCHORS[id];
      expect(anchor, `缺少角色 ${id} 的头部锚点`).toBeDefined();
      const [cx, topY, headW, headH, ar] = anchor;
      expect(cx).toBeGreaterThanOrEqual(30);
      expect(cx).toBeLessThanOrEqual(85);
      expect(topY).toBeGreaterThanOrEqual(5);
      expect(topY).toBeLessThanOrEqual(60);
      expect(headW).toBeGreaterThanOrEqual(20);
      expect(headW).toBeLessThanOrEqual(55);
      expect(headH).toBeGreaterThanOrEqual(16);
      expect(headH).toBeLessThanOrEqual(45);
      expect(ar).toBeGreaterThan(0.4);
      expect(ar).toBeLessThan(1.6);
    }
  });

  it('收藏室与战斗容器均能将帽子/皇冠/头盔贴合到偏置或低头角色头顶', () => {
    for (const aspect of [COLLECTION_BOX_ASPECT, BATTLE_BOX_ASPECT]) {
      const luoyu = computeHeadwearLayout(resolveHeadAnchor('luoyu'), aspect);
      const luwu = computeHeadwearLayout(resolveHeadAnchor('luwu'), aspect);
      const blaze = computeHeadwearLayout(resolveHeadAnchor('blaze'), aspect);

      // 蠃鱼头部在右下，帽子应明显在右下方而非容器顶部中央
      expect(luoyu.hatX + luoyu.hatW / 2).toBeGreaterThan(68);
      expect(luoyu.hatY).toBeGreaterThan(35);
      expect(luoyu.crownY).toBeGreaterThan(40);
      expect(luoyu.helmetY).toBeGreaterThan(45);

      // 陆吾头部在右侧，帽子中心应在右半边而非尾巴上
      expect(luwu.hatX + luwu.hatW / 2).toBeGreaterThan(65);
      expect(luwu.hatY).toBeGreaterThan(4);

      // 焰在收藏室中帽子顶部不应撞到上方角色名牌（不高于 -8%）
      expect(blaze.hatY).toBeGreaterThanOrEqual(-8);
      expect(blaze.hatW).toBeLessThanOrEqual(54);
    }
  });

  it('自定义角色回退到默认头部锚点，糖糖支持覆盖三套外观键', () => {
    expect(resolveHeadAnchor('pet-p1')).toEqual(DEFAULT_HEAD_ANCHOR);
    expect(resolveHeadAnchor('pet-p1', 'tang-knight')).toEqual(HEAD_ANCHORS['tang-knight']);
  });
});

describe('主页可读性与防遮挡样式护栏', () => {
  it('浅色学院/古风主题为称号、主标题与冠冕提供高对比度配色', () => {
    const baseCss = readFileSync(resolve('src/styles/base.css'), 'utf8');
    const screensCss = readFileSync(resolve('src/styles/screens.css'), 'utf8');
    expect(baseCss).toContain('.academy .ul-home-title');
    expect(baseCss).toContain('.academy .ul-bt-title');
    expect(screensCss).toContain('.academy .sc-logo-fill');
    expect(screensCss).toContain('.academy .sc-title-crest');
  });

  it('主页次入口复习按钮不再强撑 460px，避免挤出第三排被底部提示条遮挡', () => {
    const screensCss = readFileSync(resolve('src/styles/screens.css'), 'utf8');
    const reviewBlock = screensCss.match(/\.sc-home-review\s*\{[^}]*\}/)?.[0] || '';
    expect(reviewBlock).not.toContain('min-width: 460px');
  });
});
