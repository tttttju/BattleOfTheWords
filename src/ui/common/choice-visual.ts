// Q08 数学纯内联 SVG 可视化统一入口（纯函数：ChoiceVisualSpec → HTMLElement）。
import type { ChoiceVisualSpec } from '../../core/types';
import { barChartAriaLabel, createBarChartSvg, createMoneyPriceSvg, moneyPriceAriaLabel } from './chart-visual';
import { h } from './dom';
import { createFractionGridSvg, fractionGridAriaLabel } from './fraction-grid';
import { createNumberLineSvg, numberLineAriaLabel } from './number-line';

export function choiceVisualAriaLabel(spec: ChoiceVisualSpec): string {
  switch (spec.kind) {
    case 'number-line':
      return numberLineAriaLabel(spec);
    case 'fraction-grid':
      return fractionGridAriaLabel(spec);
    case 'bar-chart':
      return barChartAriaLabel(spec);
    case 'money-price':
      return moneyPriceAriaLabel(spec);
    default: {
      const _never: never = spec;
      return String(_never);
    }
  }
}

/** 根据 ChoiceVisualSpec 渲染纯内联 SVG 容器（零 innerHTML，支持深浅主题与 low-fx）。 */
export function renderChoiceVisual(spec: ChoiceVisualSpec): HTMLElement {
  const wrap = h('div', {
    class: `vm-visual vm-visual-${spec.kind}`,
    dataset: { visualKind: spec.kind },
  });

  let svg: SVGSVGElement;
  let caption: string | undefined;

  switch (spec.kind) {
    case 'number-line':
      svg = createNumberLineSvg(spec);
      caption = spec.caption;
      break;
    case 'fraction-grid':
      svg = createFractionGridSvg(spec);
      caption = spec.caption;
      break;
    case 'bar-chart':
      svg = createBarChartSvg(spec);
      break;
    case 'money-price':
      svg = createMoneyPriceSvg(spec);
      caption = spec.caption;
      break;
    default: {
      const _never: never = spec;
      throw new Error(`Unsupported visual kind: ${String(_never)}`);
    }
  }

  if (caption) {
    wrap.appendChild(h('div', { class: 'vm-caption' }, caption));
  }
  wrap.appendChild(svg);
  return wrap;
}
