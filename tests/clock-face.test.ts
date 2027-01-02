import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  CLOCK_VIEW,
  clockAriaLabel,
  clockGeometry,
  clockHandTip,
  clockHourAngle,
  clockMinuteAngle,
  clockSecondAngle,
  formatClockTime,
  reverseClockFromAngles,
} from '../src/core/questions/clock';
import type { ClockSpec } from '../src/core/types';

/** 解析 base.css 中某主题块的变量值（默认 :root / academy / sunset）。 */
function themeVars(theme: 'night' | 'academy' | 'sunset'): Record<string, string> {
  const css = readFileSync('src/styles/base.css', 'utf8');
  const start = theme === 'night'
    ? css.indexOf(':root {')
    : css.indexOf(theme === 'academy' ? ":root[data-theme='academy']" : ":root[data-theme='sunset']");
  expect(start, theme).toBeGreaterThanOrEqual(0);
  const body = css.slice(start, css.indexOf('}', start));
  const vars: Record<string, string> = {};
  const re = /(--[a-z0-9-]+)\s*:\s*([^;]+);/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(body)) !== null) vars[m[1]] = m[2].trim();
  return vars;
}

function luminance(hex: string): number {
  const raw = hex.trim();
  const full = raw.length === 4 ? '#' + raw[1] + raw[1] + raw[2] + raw[2] + raw[3] + raw[3] : raw;
  const m = full.match(/^#([0-9a-f]{6})$/i);
  if (!m) throw new Error(`unsupported color: ${hex}`);
  const rgb = [0, 2, 4].map(i => parseInt(m[1].slice(i, i + 2), 16) / 255)
    .map(v => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)));
  return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

describe('认识钟表 · 钟面几何与无障碍（T02）', () => {
  it('时针与分针角度连续计算：3:00 / 3:30 / 8:20 / 7:47 / 12:00 边界', () => {
    expect(clockHourAngle(3, 0)).toBe(90);
    expect(clockMinuteAngle(0)).toBe(0);
    expect(clockHourAngle(3, 30)).toBe(105); // 3 和 4 正中
    expect(clockMinuteAngle(30)).toBe(180);
    expect(clockHourAngle(8, 20)).toBe(250);
    expect(clockMinuteAngle(20)).toBe(120);
    expect(clockHourAngle(7, 47)).toBe(233.5);
    expect(clockMinuteAngle(47)).toBe(282);
    expect(clockHourAngle(12, 0)).toBe(0);
    expect(clockHourAngle(12, 30)).toBe(15);
    expect(clockHourAngle(8, 30)).toBeGreaterThan(clockHourAngle(8, 0));
    expect(clockHourAngle(8, 30)).toBeLessThan(clockHourAngle(9, 0));
  });

  it('指针长度与宽度按比例区分：时针短粗、分针细长', () => {
    const geo = clockGeometry({ hour: 3, minute: 0 });
    expect(geo.hourLength).toBeCloseTo(CLOCK_VIEW.radius * 0.52, 2);
    expect(geo.minuteLength).toBeCloseTo(CLOCK_VIEW.radius * 0.74, 2);
    expect(geo.hourLength).toBeLessThan(geo.minuteLength);
    expect(geo.hourWidth).toBeGreaterThan(geo.minuteWidth);
    // 3:00 时针尖在正右方，分针尖在正上方
    expect(geo.hourTip.x).toBeCloseTo(CLOCK_VIEW.cx + geo.hourLength, 1);
    expect(geo.hourTip.y).toBeCloseTo(CLOCK_VIEW.cy, 1);
    expect(geo.minuteTip.x).toBeCloseTo(CLOCK_VIEW.cx, 1);
    expect(geo.minuteTip.y).toBeCloseTo(CLOCK_VIEW.cy - geo.minuteLength, 1);
    // 6:00 分针尖在正下方
    const six = clockHandTip(clockMinuteAngle(30), geo.minuteLength);
    expect(six.y).toBeCloseTo(CLOCK_VIEW.cy + geo.minuteLength, 1);
  });

  it('全部 720 个整分钟时刻可由指针角度反算回原时刻', () => {
    for (let h = 1; h <= 12; h++) {
      for (let m = 0; m < 60; m++) {
        const reversed = reverseClockFromAngles(clockHourAngle(h, m), clockMinuteAngle(m));
        expect(reversed, `${h}:${m}`).toEqual({ hour: h, minute: m });
      }
    }
    expect(reverseClockFromAngles(90, 0)).toEqual({ hour: 3, minute: 0 });
    expect(reverseClockFromAngles(105, 180)).toEqual({ hour: 3, minute: 30 });
    expect(reverseClockFromAngles(92, 0)).toBeNull(); // 角度不落在整分钟刻度
    expect(reverseClockFromAngles(90, 3)).toBeNull();
  });

  it('统一的时刻写法：整时「3时」，其余「N时M分」，带秒针「N时M分S秒」', () => {
    expect(formatClockTime(3, 0)).toBe('3时');
    expect(formatClockTime(3, 30)).toBe('3时30分');
    expect(formatClockTime(7, 47)).toBe('7时47分');
    expect(formatClockTime(12, 0)).toBe('12时');
    expect(formatClockTime(3, 15, 20)).toBe('3时15分20秒');
    // 三上秒针几何、角度反算与无障碍描述
    expect(clockSecondAngle(0)).toBe(0);
    expect(clockSecondAngle(15)).toBe(90);
    expect(clockSecondAngle(45)).toBe(270);
    const geoSec = clockGeometry({ hour: 3, minute: 15, second: 20, minuteTicks: true });
    expect(geoSec.secondAngle).toBe(120);
    expect(geoSec.secondLength).toBeGreaterThan(geoSec.minuteLength);
    expect(geoSec.secondWidth).toBeLessThan(geoSec.minuteWidth);
    expect(reverseClockFromAngles(clockHourAngle(3, 15), clockMinuteAngle(15), clockSecondAngle(20))).toEqual({
      hour: 3, minute: 15, second: 20,
    });
    expect(reverseClockFromAngles(clockHourAngle(3, 15), clockMinuteAngle(15), 123)).toBeNull();
    expect(clockAriaLabel({ hour: 3, minute: 15, second: 20 })).toContain('红秒针指着 4');
  });

  it('无障碍描述只报两针位置，不直接报答案', () => {
    const half = clockAriaLabel({ hour: 8, minute: 30 });
    expect(half).toContain('短针在 8 和 9 中间');
    expect(half).toContain('长针指着 6');
    expect(half).not.toContain('8时30分');
    const whole = clockAriaLabel({ hour: 3, minute: 0 });
    expect(whole).toContain('短针指着 3');
    expect(whole).toContain('长针指着 12');
    expect(whole).not.toContain('3时');
    const odd = clockAriaLabel({ hour: 7, minute: 47 });
    expect(odd).toContain('短针在 7 和 8 之间');
    expect(odd).toContain('长针在 9 和 10 之间');
    expect(clockAriaLabel({ hour: 8, minute: 10, caption: '出发' })).toContain('出发的钟面');
    // T06 假时针干扰项：snapHour=true 时时针停在整点不偏移，无法反算为有效半时
    expect(clockHourAngle(3, 30, true)).toBe(90);
    expect(reverseClockFromAngles(clockHourAngle(3, 30, true), clockMinuteAngle(30))).toBeNull();
    expect(clockAriaLabel({ hour: 3, minute: 30, snapHour: true })).toContain('短针指着 3');
  });

  it('三主题表盘对比度：数字与时针 ≥ 7:1，分针与刻度 ≥ 4.5:1', () => {
    const clockCss = readFileSync('src/styles/clock.css', 'utf8');
    const academyBlock = clockCss.slice(
      clockCss.indexOf(":root[data-theme='academy']"),
      clockCss.indexOf('}', clockCss.indexOf(":root[data-theme='academy']")),
    );
    for (const theme of ['night', 'academy', 'sunset'] as const) {
      const vars = themeVars(theme);
      const dial = vars['--panel-2'];
      const minute = theme === 'academy' ? (academyBlock.match(/--clock-minute:\s*(#[0-9a-f]{6})/i)?.[1] || '') : vars['--gold'];
      const tick = theme === 'academy' ? (academyBlock.match(/--clock-tick:\s*(#[0-9a-f]{6})/i)?.[1] || '') : vars['--text-dim'];
      expect(minute, `${theme} 分针色`).toMatch(/^#[0-9a-f]{6}$/i);
      expect(tick, `${theme} 刻度色`).toMatch(/^#[0-9a-f]{6}$/i);
      expect(contrast(dial, vars['--text']), `${theme} 数字/时针`).toBeGreaterThanOrEqual(7);
      expect(contrast(dial, minute), `${theme} 分针`).toBeGreaterThanOrEqual(4.5);
      expect(contrast(dial, tick), `${theme} 刻度`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('渲染尺寸满足大屏下限：单钟面 300px、双钟面各 260px，数字换算后 ≥36px / ≥28px', () => {
    const css = readFileSync('src/styles/clock.css', 'utf8');
    expect(css).toContain('width: 300px;');
    expect(css).toContain('width: 260px;');
    const singleNumberPx = CLOCK_VIEW.numberSize * (300 / CLOCK_VIEW.size);
    const doubleNumberPx = CLOCK_VIEW.numberSize * (260 / CLOCK_VIEW.size);
    expect(singleNumberPx).toBeGreaterThanOrEqual(36);
    expect(doubleNumberPx).toBeGreaterThanOrEqual(28);
    // 10、11、12 两位数字略收一号，避免在 30° 扇区里挤在一起；双钟面下仍 ≥28px
    expect(CLOCK_VIEW.numberSizeWide).toBeLessThan(CLOCK_VIEW.numberSize);
    expect(CLOCK_VIEW.numberSizeWide * (260 / CLOCK_VIEW.size)).toBeGreaterThanOrEqual(28);
    expect(CLOCK_VIEW.hourWidth).toBeGreaterThan(CLOCK_VIEW.minuteWidth);
    // 数字排在刻度以内、中心轴帽以外，不与刻度或指针轴重叠
    expect(CLOCK_VIEW.numberRadius + CLOCK_VIEW.numberSize / 2).toBeLessThan(CLOCK_VIEW.tickInner);
    expect(CLOCK_VIEW.numberRadius - CLOCK_VIEW.numberSize / 2).toBeGreaterThan(CLOCK_VIEW.pinRadius + 24);
    // 低特效/静态：钟面样式不含动画与滤镜
    expect(css).not.toContain('animation');
    expect(css).not.toContain('filter');
  });
});

export const CLOCK_FACE_TEST_SPECS: readonly ClockSpec[] = [
  { hour: 3, minute: 0 },
  { hour: 12, minute: 0 },
  { hour: 7, minute: 47, minuteTicks: true },
];