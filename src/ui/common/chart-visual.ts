// Q08 购物与统计图 · 纯内联 SVG 渲染器（标价牌找零 + 条形统计图，零 innerHTML）。
import { formatJiao } from '../../core/questions/visual-math-verify';
import type { BarChartVisualSpec, MoneyPriceVisualSpec } from '../../core/types';

const SVG_NS = 'http://www.w3.org/2000/svg';

function svgEl(tag: string, attrs: Record<string, string | number>): SVGElement {
  const el = document.createElementNS(SVG_NS, tag);
  const keys = Object.keys(attrs);
  for (let i = 0; i < keys.length; i++) {
    el.setAttribute(keys[i], String(attrs[keys[i]]));
  }
  return el;
}

function round2(v: number): number {
  return Math.round(v * 100) / 100;
}

export function barChartAriaLabel(spec: BarChartVisualSpec): string {
  const title = spec.title ? `${spec.title}条形统计图` : '条形统计图';
  const labels = spec.bars.map((b) => b.label).join('、');
  return `${title}，包含 ${labels}，纵轴最大值 ${spec.max}${spec.unit || ''}`;
}

export function moneyPriceAriaLabel(spec: MoneyPriceVisualSpec): string {
  const items = spec.items
    .map((it) => `${it.label}${it.count && it.count > 1 ? `${it.count}件` : ''}单价${formatJiao(it.jiao)}`)
    .join('，');
  if (spec.paidJiao !== undefined) {
    return `标价牌：${items}，付款${formatJiao(spec.paidJiao)}`;
  }
  return `标价牌：${items}`;
}

/** 渲染 3～4 柱高清条形统计图 SVG（每根柱顶与横网格刻度精确对齐，1～3 米大屏可读）。 */
export function createBarChartSvg(spec: BarChartVisualSpec): SVGSVGElement {
  const W = 540;
  const H = 280;
  const hasTitle = Boolean(spec.title);
  const padL = 72;
  const padR = 26;
  const padT = hasTitle ? 50 : 28;
  const padB = 50;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const baseY = padT + plotH;

  const svg = svgEl('svg', {
    class: 'vm-svg vm-bar-chart-svg',
    viewBox: `0 0 ${W} ${H}`,
    role: 'img',
    'aria-label': barChartAriaLabel(spec),
    'data-bars': spec.bars.length,
  }) as SVGSVGElement;

  if (spec.title) {
    const titleEl = svgEl('text', {
      class: 'vm-chart-title',
      x: round2(W / 2),
      y: 25,
      'text-anchor': 'middle',
      'dominant-baseline': 'central',
      'font-size': 22,
    });
    titleEl.textContent = spec.title;
    svg.appendChild(titleEl);
  }

  // 单位标注（纵轴顶端左侧）
  if (spec.unit) {
    const unitEl = svgEl('text', {
      class: 'vm-chart-unit',
      x: padL - 10,
      y: padT - 14,
      'text-anchor': 'end',
      'dominant-baseline': 'central',
      'font-size': 18,
    });
    unitEl.textContent = `(${spec.unit})`;
    svg.appendChild(unitEl);
  }

  // 纵轴网格与刻度
  const step = spec.step && spec.step > 0 ? spec.step : Math.max(1, Math.ceil(spec.max / 5));
  const tickCount = Math.round(spec.max / step);
  for (let i = 0; i <= tickCount; i++) {
    const val = i * step;
    if (val > spec.max + 1e-6) break;
    const y = round2(baseY - (val / spec.max) * plotH);
    svg.appendChild(svgEl('line', {
      class: i === 0 ? 'vm-chart-axis' : 'vm-chart-grid',
      x1: padL,
      y1: y,
      x2: W - padR,
      y2: y,
      'stroke-width': i === 0 ? 3.5 : 2,
      ...(i > 0 ? { 'stroke-dasharray': '6 5' } : {}),
    }));
    const yTxt = svgEl('text', {
      class: 'vm-chart-ylabel',
      x: padL - 12,
      y,
      'text-anchor': 'end',
      'dominant-baseline': 'central',
      'font-size': 20,
    });
    yTxt.textContent = String(val);
    svg.appendChild(yTxt);
  }

  // 纵轴主线
  svg.appendChild(svgEl('line', {
    class: 'vm-chart-axis',
    x1: padL,
    y1: padT - 4,
    x2: padL,
    y2: baseY,
    'stroke-width': 3.5,
    'stroke-linecap': 'round',
  }));

  // 柱体与横轴标签
  const n = spec.bars.length;
  const slotW = plotW / Math.max(1, n);
  const barW = Math.min(72, Math.max(40, slotW * 0.56));
  for (let i = 0; i < n; i++) {
    const item = spec.bars[i];
    const cx = round2(padL + slotW * (i + 0.5));
    const barH = Math.max(0, round2((item.value / spec.max) * plotH));
    const x = round2(cx - barW / 2);
    const y = round2(baseY - barH);

    if (barH > 0) {
      svg.appendChild(svgEl('rect', {
        class: `vm-chart-bar vm-chart-bar-${i % 4}`,
        x,
        y,
        width: round2(barW),
        height: barH,
        rx: 7,
        'stroke-width': 2.5,
        'data-value': item.value,
      }));
      // 盖平底边圆角，使柱底稳落在横轴上
      if (barH >= 8) {
        svg.appendChild(svgEl('rect', {
          class: `vm-chart-bar-foot vm-chart-bar-${i % 4}`,
          x: round2(x + 1.25),
          y: round2(baseY - 7),
          width: round2(barW - 2.5),
          height: 6,
        }));
      }
    }

    const xTxt = svgEl('text', {
      class: 'vm-chart-xlabel',
      x: cx,
      y: baseY + 28,
      'text-anchor': 'middle',
      'dominant-baseline': 'central',
      'font-size': item.label.length >= 4 ? 19 : 22,
    });
    xTxt.textContent = item.label;
    svg.appendChild(xTxt);
  }

  return svg;
}

/** 渲染人民币标价牌与付款钞票条 SVG。 */
export function createMoneyPriceSvg(spec: MoneyPriceVisualSpec): SVGSVGElement {
  const W = 540;
  const hasPaid = spec.paidJiao !== undefined;
  const H = hasPaid ? 248 : 196;

  const svg = svgEl('svg', {
    class: 'vm-svg vm-money-price-svg',
    viewBox: `0 0 ${W} ${H}`,
    role: 'img',
    'aria-label': moneyPriceAriaLabel(spec),
    'data-items': spec.items.length,
  }) as SVGSVGElement;

  const n = spec.items.length;
  const gap = n >= 3 ? 16 : 24;
  const cardW = n === 1 ? 240 : n === 2 ? 228 : 158;
  const totalW = n * cardW + (n - 1) * gap;
  const startX = round2((W - totalW) / 2);
  const cardY = hasPaid ? 18 : 26;
  const cardH = hasPaid ? 142 : 146;

  for (let i = 0; i < n; i++) {
    const it = spec.items[i];
    const x = round2(startX + i * (cardW + gap));
    const cx = round2(x + cardW / 2);

    // 标价牌主体
    svg.appendChild(svgEl('rect', {
      class: 'vm-price-card',
      x,
      y: cardY,
      width: cardW,
      height: cardH,
      rx: 16,
      'stroke-width': 3,
    }));

    // 顶部吊牌小孔装饰
    svg.appendChild(svgEl('circle', {
      class: 'vm-price-hole',
      cx,
      cy: cardY + 16,
      r: 5.5,
      'stroke-width': 2.5,
    }));

    // 数量角标（买 2 件及以上时高亮提示）
    if (it.count !== undefined && it.count > 1) {
      const badgeW = 54;
      const badgeH = 30;
      const bx = round2(x + cardW - badgeW - 8);
      const by = cardY + 8;
      svg.appendChild(svgEl('rect', {
        class: 'vm-price-qty-bg',
        x: bx,
        y: by,
        width: badgeW,
        height: badgeH,
        rx: 15,
      }));
      const qEl = svgEl('text', {
        class: 'vm-price-qty-text',
        x: round2(bx + badgeW / 2),
        y: round2(by + badgeH / 2 + 1),
        'text-anchor': 'middle',
        'dominant-baseline': 'central',
        'font-size': 20,
      });
      qEl.textContent = `×${it.count}`;
      svg.appendChild(qEl);
    }

    // 商品名
    const nameEl = svgEl('text', {
      class: 'vm-price-name',
      x: cx,
      y: cardY + 58,
      'text-anchor': 'middle',
      'dominant-baseline': 'central',
      'font-size': n >= 3 && it.label.length >= 4 ? 21 : 25,
    });
    nameEl.textContent = it.label;
    svg.appendChild(nameEl);

    // 价格高亮胶囊
    const priceStr = formatJiao(it.jiao);
    const pillW = Math.min(cardW - 22, Math.max(96, priceStr.length * 22 + 24));
    const pillH = 44;
    const pillX = round2(cx - pillW / 2);
    const pillY = cardY + cardH - pillH - 14;
    svg.appendChild(svgEl('rect', {
      class: 'vm-price-pill',
      x: pillX,
      y: pillY,
      width: pillW,
      height: pillH,
      rx: 12,
      'stroke-width': 2.5,
    }));
    const priceEl = svgEl('text', {
      class: 'vm-price-value',
      x: cx,
      y: round2(pillY + pillH / 2 + 1),
      'text-anchor': 'middle',
      'dominant-baseline': 'central',
      'font-size': n >= 3 && priceStr.length >= 4 ? 22 : 27,
    });
    priceEl.textContent = priceStr;
    svg.appendChild(priceEl);
  }

  // 付款钞票横幅（找零题）
  if (hasPaid && spec.paidJiao !== undefined) {
    const bw = 360;
    const bh = 54;
    const bx = round2((W - bw) / 2);
    const by = cardY + cardH + 22;

    svg.appendChild(svgEl('rect', {
      class: 'vm-paid-bill',
      x: bx,
      y: by,
      width: bw,
      height: bh,
      rx: 14,
      'stroke-width': 3,
    }));
    svg.appendChild(svgEl('rect', {
      class: 'vm-paid-bill-inner',
      x: bx + 8,
      y: by + 7,
      width: bw - 16,
      height: bh - 14,
      rx: 9,
      fill: 'none',
      'stroke-width': 1.8,
      'stroke-dasharray': '5 4',
    }));

    const paidTxt = svgEl('text', {
      class: 'vm-paid-text',
      x: round2(W / 2),
      y: round2(by + bh / 2 + 1),
      'text-anchor': 'middle',
      'dominant-baseline': 'central',
      'font-size': 26,
    });
    paidTxt.textContent = `付款：${formatJiao(spec.paidJiao)}`;
    svg.appendChild(paidTxt);
  }

  return svg;
}
