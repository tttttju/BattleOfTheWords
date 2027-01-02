// 认识钟表 · 纯函数领域层（不含 DOM）：指针角度、时刻写法、钟面描述与反算。
// 渲染器在 src/ui/common/clock-face.ts，题库在 src/data/clock-questions.ts，审计复用这里的反算。
import type { ClockSpec } from '../types';

/** 钟面几何常量（viewBox 200×200 坐标系）。指针长度/宽度按半径比例定义。 */
export const CLOCK_VIEW = {
  size: 200,
  cx: 100,
  cy: 100,
  radius: 92,
  hourRatio: 0.52,
  minuteRatio: 0.74,
  secondRatio: 0.84,
  hourWidth: 12,
  minuteWidth: 7,
  secondWidth: 2.6,
  hourTail: 11,
  minuteTail: 15,
  secondTail: 20,
  numberRadius: 66,
  numberSize: 24,
  numberSizeWide: 22,
  hairlineRadius: 79,
  tickOuter: 89.5,
  tickInner: 81.5,
  minuteTickInner: 85.5,
  pinRadius: 7.5,
} as const;

export interface ClockPoint {
  readonly x: number;
  readonly y: number;
}

export interface ClockGeometry {
  readonly cx: number;
  readonly cy: number;
  readonly radius: number;
  readonly hourAngle: number;
  readonly minuteAngle: number;
  readonly secondAngle?: number;
  readonly hourLength: number;
  readonly minuteLength: number;
  readonly secondLength?: number;
  readonly hourWidth: number;
  readonly minuteWidth: number;
  readonly secondWidth?: number;
  readonly hourTip: ClockPoint;
  readonly minuteTip: ClockPoint;
  readonly secondTip?: ClockPoint;
}

/** 时针角度（度，从 12 点顺时针）：整点 30°，每分钟再加 0.5°；snapHour 时停在整点刻度（T06 错因干扰）。 */
export function clockHourAngle(hour: number, minute: number, snapHour = false): number {
  const normalizedHour = ((hour % 12) + 12) % 12;
  return (normalizedHour * 30 + (snapHour ? 0 : minute * 0.5)) % 360;
}

/** 分针角度（度，从 12 点顺时针）：每分钟 6°。 */
export function clockMinuteAngle(minute: number): number {
  return (((minute % 60) + 60) % 60) * 6;
}

/** 秒针角度（度，从 12 点顺时针）：每秒 6°。 */
export function clockSecondAngle(second: number): number {
  return (((second % 60) + 60) % 60) * 6;
}

export function clockHandTip(angle: number, length: number): ClockPoint {
  const rad = (angle * Math.PI) / 180;
  return {
    x: round2(CLOCK_VIEW.cx + Math.sin(rad) * length),
    y: round2(CLOCK_VIEW.cy - Math.cos(rad) * length),
  };
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

export function clockGeometry(spec: ClockSpec): ClockGeometry {
  const hourAngle = clockHourAngle(spec.hour, spec.minute, Boolean(spec.snapHour));
  const minuteAngle = clockMinuteAngle(spec.minute);
  const hourLength = round2(CLOCK_VIEW.radius * CLOCK_VIEW.hourRatio);
  const minuteLength = round2(CLOCK_VIEW.radius * CLOCK_VIEW.minuteRatio);
  const hasSecond = spec.second !== undefined;
  const secondAngle = hasSecond ? clockSecondAngle(spec.second!) : undefined;
  const secondLength = hasSecond ? round2(CLOCK_VIEW.radius * CLOCK_VIEW.secondRatio) : undefined;
  return {
    cx: CLOCK_VIEW.cx,
    cy: CLOCK_VIEW.cy,
    radius: CLOCK_VIEW.radius,
    hourAngle,
    minuteAngle,
    ...(secondAngle !== undefined ? { secondAngle } : {}),
    hourLength,
    minuteLength,
    ...(secondLength !== undefined ? { secondLength, secondWidth: CLOCK_VIEW.secondWidth, secondTip: clockHandTip(secondAngle!, secondLength) } : {}),
    hourWidth: CLOCK_VIEW.hourWidth,
    minuteWidth: CLOCK_VIEW.minuteWidth,
    hourTip: clockHandTip(hourAngle, hourLength),
    minuteTip: clockHandTip(minuteAngle, minuteLength),
  };
}

/** 统一的时刻写法：整时「3时」，其余「3时30分」；带秒针时「3时15分20秒」。 */
export function formatClockTime(hour: number, minute: number, second?: number): string {
  const h = hour === 0 ? 12 : hour;
  if (second !== undefined) {
    return `${h}时${minute}分${second}秒`;
  }
  return minute === 0 ? `${h}时` : `${h}时${minute}分`;
}

/** 钟面数据的稳定键（去重与审计用）。 */
export function clockSpecKey(spec: ClockSpec): string {
  return `${spec.hour}:${spec.minute}${spec.second !== undefined ? `:${spec.second}` : ''}${spec.minuteTicks ? ':ticks' : ''}${spec.snapHour ? ':snap' : ''}`;
}

/**
 * 无障碍描述：只描述指针位置，不直接报出答案。
 * 例：8:30 →「短针在 8 和 9 中间，长针指着 6」。
 */
export function clockAriaLabel(spec: ClockSpec): string {
  const hour = ((spec.hour - 1) % 12 + 12) % 12 + 1;
  const next = hour === 12 ? 1 : hour + 1;
  const shortHand = spec.minute === 0 || spec.snapHour
    ? `短针指着 ${hour}`
    : spec.minute === 30
      ? `短针在 ${hour} 和 ${next} 中间`
      : `短针在 ${hour} 和 ${next} 之间`;
  const minute = ((spec.minute % 60) + 60) % 60;
  let longHand: string;
  if (minute === 0) longHand = '长针指着 12';
  else if (minute % 5 === 0) longHand = `长针指着 ${minute / 5}`;
  else {
    const prevMark = Math.floor(minute / 5) || 12;
    const nextMark = prevMark === 12 ? 1 : prevMark + 1;
    longHand = `长针在 ${prevMark} 和 ${nextMark} 之间`;
  }
  let secondPart = '';
  if (spec.second !== undefined) {
    const sec = ((spec.second % 60) + 60) % 60;
    if (sec === 0) secondPart = '，红秒针指着 12';
    else if (sec % 5 === 0) secondPart = `，红秒针指着 ${sec / 5}`;
    else {
      const prevMark = Math.floor(sec / 5) || 12;
      const nextMark = prevMark === 12 ? 1 : prevMark + 1;
      secondPart = `，红秒针在 ${prevMark} 和 ${nextMark} 之间`;
    }
  }
  const prefix = spec.caption ? `${spec.caption}的钟面` : '钟面';
  return `${prefix}，${shortHand}，${longHand}${secondPart}`;
}

function angleDiff(a: number, b: number): number {
  const d = Math.abs(a - b) % 360;
  return d > 180 ? 360 - d : d;
}

/**
 * 由指针角度反算时刻（审计用）：
 * 角度必须与整一分钟（及整一秒）刻度吻合（误差 ≤0.51°），否则返回 null。
 */
export function reverseClockFromAngles(
  hourAngle: number,
  minuteAngle: number,
  secondAngle?: number,
): { hour: number; minute: number; second?: number } | null {
  const hA = ((hourAngle % 360) + 360) % 360;
  const mA = ((minuteAngle % 360) + 360) % 360;
  const minute = Math.round(mA / 6) % 60;
  if (angleDiff(mA, minute * 6) > 0.51) return null;
  const hourIndex = Math.floor(hA / 30) % 12;
  const hour = hourIndex === 0 ? 12 : hourIndex;
  const expected = clockHourAngle(hour, minute);
  if (angleDiff(hA, expected) > 0.51) return null;
  if (secondAngle !== undefined) {
    const sA = ((secondAngle % 360) + 360) % 360;
    const second = Math.round(sA / 6) % 60;
    if (angleDiff(sA, second * 6) > 0.51) return null;
    return { hour, minute, second };
  }
  return { hour, minute };
}