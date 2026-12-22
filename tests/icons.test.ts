import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import homeSrc from '../src/ui/screens/home.ts?raw';
import parentSrc from '../src/ui/screens/parent.ts?raw';
import unlocksSrc from '../src/ui/common/collection-unlocks.ts?raw';
import { academyCrestSvg, ICON_NAMES, icon, titleCrestSvg, type IconName } from '../src/ui/common/icons';

interface FakeSvgEl {
  tagName: string;
  attrs: Record<string, string>;
  children: FakeSvgEl[];
  innerHTML: string;
  setAttribute: (k: string, v: string) => void;
  getAttribute: (k: string) => string | null;
  appendChild: (child: FakeSvgEl) => FakeSvgEl;
}

function makeFakeEl(tagName: string): FakeSvgEl {
  const attrs: Record<string, string> = {};
  const children: FakeSvgEl[] = [];
  return {
    tagName,
    attrs,
    children,
    innerHTML: '',
    setAttribute(k, v) {
      attrs[k] = String(v);
    },
    getAttribute(k) {
      return Object.prototype.hasOwnProperty.call(attrs, k) ? attrs[k] : null;
    },
    appendChild(child) {
      children.push(child);
      return child;
    },
  };
}

const VALID_TAGS = new Set(['path', 'circle', 'ellipse', 'rect', 'line', 'polygon']);

describe('精工图标系统', () => {
  beforeAll(() => {
    vi.stubGlobal('document', {
      createElementNS: (_ns: string, tag: string) => makeFakeEl(tag),
    });
  });

  afterAll(() => {
    vi.unstubAllGlobals();
  });

  it('全部 ICON_NAMES 均渲染合法 32×32 SVG 且无 <defs>/url(#id) 冲突', () => {
    expect(ICON_NAMES.length).toBeGreaterThanOrEqual(60);
    expect(new Set(ICON_NAMES).size).toBe(ICON_NAMES.length);

    for (const name of ICON_NAMES) {
      const svg = icon(name, 36) as unknown as FakeSvgEl;
      expect(svg.tagName).toBe('svg');
      expect(svg.getAttribute('viewBox')).toBe('0 0 32 32');
      expect(svg.getAttribute('width')).toBe('36');
      expect(svg.getAttribute('height')).toBe('36');
      expect(svg.getAttribute('class')).toBe('ui-icon');
      expect(svg.getAttribute('data-icon')).toBe(name);
      expect(svg.getAttribute('aria-hidden')).toBe('true');
      expect(svg.children.length).toBeGreaterThanOrEqual(1);

      for (const child of svg.children) {
        expect(VALID_TAGS.has(child.tagName)).toBe(true);
        for (const val of Object.values(child.attrs)) {
          expect(val).not.toContain('url(#');
        }
      }
      expect(svg.innerHTML).not.toContain('<defs');
      expect(svg.innerHTML).not.toContain('url(#');
    }
  });

  it('speaker 别名与 volumeOn 几何结构完全一致，未知值安全回退', () => {
    const speaker = icon('speaker', 28) as unknown as FakeSvgEl;
    const volumeOn = icon('volumeOn', 28) as unknown as FakeSvgEl;
    expect(speaker.getAttribute('data-icon')).toBe('speaker');
    expect(speaker.children.length).toBe(volumeOn.children.length);
    speaker.children.forEach((child, i) => {
      expect(child.tagName).toBe(volumeOn.children[i].tagName);
      expect(child.attrs).toEqual(volumeOn.children[i].attrs);
    });

    const fallback = icon('unknownIcon' as IconName, 24) as unknown as FakeSvgEl;
    const sparkle = icon('sparkle', 24) as unknown as FakeSvgEl;
    expect(fallback.children.length).toBe(sparkle.children.length);
  });

  it('守护 V07 学院印记与标题冠冕契约', () => {
    const big = academyCrestSvg(80) as unknown as FakeSvgEl;
    const small = academyCrestSvg(28) as unknown as FakeSvgEl;
    expect(big.getAttribute('width')).toBe('80');
    expect(big.getAttribute('class')).toBe('academy-crest');
    expect(big.innerHTML).toContain('14.6-7.4');
    expect(small.getAttribute('width')).toBe('28');
    expect(small.innerHTML).not.toContain('14.6-7.4');

    const title = titleCrestSvg() as unknown as FakeSvgEl;
    expect(title.getAttribute('width')).toBe('520');
    expect(title.getAttribute('height')).toBe('52');
    expect(title.getAttribute('class')).toBe('sc-title-crest');
  });

  it('大厅与家长中心语义图标消除重复滥用，且装扮工坊不再拼接原始 Emoji', () => {
    const matchIcon = (src: string, re: RegExp): string => {
      const m = src.match(re);
      expect(m, `未找到匹配: ${re}`).toBeTruthy();
      return m![1];
    };

    const parentIcon = matchIcon(homeSrc, /sc-parent-entry[\s\S]*?icon\('([^']+)'/);
    const userIcon = matchIcon(homeSrc, /sc-user-entry[\s\S]*?icon\('([^']+)'/);
    const questIcon = matchIcon(homeSrc, /ul-quest-entry[\s\S]*?icon\('([^']+)'/);
    const todayIcon = matchIcon(homeSrc, /sc-home-today'[\s\S]*?icon\('([^']+)'/);
    const soloIcon = matchIcon(homeSrc, /sc-home-solo[\s\S]*?icon\('([^']+)'/);
    const duoIcon = matchIcon(homeSrc, /sc-home-duo[\s\S]*?icon\('([^']+)'/);
    const dailyIcon = matchIcon(homeSrc, /dailyBtn[\s\S]*?icon\('([^']+)'/);
    const forestIcon = matchIcon(homeSrc, /forestBtn[\s\S]*?icon\('([^']+)'/);
    const coopIcon = matchIcon(homeSrc, /coopBtn[\s\S]*?icon\('([^']+)'/);
    const setupIcon = matchIcon(homeSrc, /duelSetupBtn[\s\S]*?icon\('([^']+)'/);

    expect(parentIcon).toBe('parentLock');
    expect(parentIcon).not.toBe(userIcon);
    expect(questIcon).toBe('chest');
    expect(soloIcon).toBe('soloDuel');
    expect(soloIcon).not.toBe(duoIcon);
    expect(todayIcon).toBe('dailyFlame');
    expect(dailyIcon).toBe('dailyFlame');
    expect(dailyIcon).not.toBe('moonStar');
    expect(forestIcon).toBe('compass');
    expect(coopIcon).toBe('coopHands');
    expect(setupIcon).toBe('sliders');

    const parentIcons: string[] = [];
    const addRe = /\.add\(\s*[\s\S]*?,\s*'([a-zA-Z0-9]+)'/g;
    let m: RegExpExecArray | null;
    while ((m = addRe.exec(parentSrc)) !== null) {
      parentIcons.push(m[1]);
    }
    expect(parentIcons.length).toBeGreaterThanOrEqual(16);
    expect(new Set(parentIcons).size).toBe(parentIcons.length);

    expect(unlocksSrc).toContain('COSTUME_ICONS');
    expect(unlocksSrc).not.toContain("(earned ? '★ ' : '○ ')");
    expect(unlocksSrc).not.toContain("icon + ' ' + name");
  });

  it('大厅解锁限定主题后启用折叠主题选择器并保留 4 套主题图标映射', () => {
    expect(homeSrc).toContain('availableWorlds.length > 3');
    expect(homeSrc).toContain('sc-world-trigger');
    expect(homeSrc).toContain('sc-world-popover');
    expect(homeSrc).toContain("aurora: 'snowflake'");
    expect(homeSrc).toContain("abyss: 'wave'");
    expect(homeSrc).toContain("scroll: 'scroll'");
    expect(homeSrc).toContain("cosmos: 'planet'");
  });
});
