// 小工具（主控维护）：创建元素、绑定点击。界面代码统一用这里的 h() 和 onTap()。

type Attrs = Record<string, any> | null | undefined;
type Child = Node | string | number | null | undefined | false | Child[];

/** h('div', { class: 'a b', style: { color: 'red' }, dataset: { id: '1' }, onClick: fn }, '文字', h('span')) */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, attrs?: Attrs, ...children: Child[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  if (attrs) {
    for (const k of Object.keys(attrs)) {
      const v = attrs[k];
      if (v === undefined || v === null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
      else if (k === 'dataset') Object.assign(el.dataset, v);
      else if (k === 'html') el.innerHTML = v;
      else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
      else if (k in el && typeof v !== 'string') (el as any)[k] = v;
      else el.setAttribute(k, v === true ? '' : String(v));
    }
  }
  append(el, children);
  return el;
}

function append(el: Node, children: Child[]) {
  for (const c of children) {
    if (c === null || c === undefined || c === false) continue;
    if (Array.isArray(c)) append(el, c);
    else el.appendChild(typeof c === 'object' ? c : document.createTextNode(String(c)));
  }
}

/**
 * 触屏友好的点击：pointerdown 立刻响应（大屏上 click 有延迟，两人同时点也互不影响）。
 * 同时保留键盘回退（Enter/Space 触发的 detail === 0 click），确保聚焦按钮可用键盘激活。
 * 默认同一元素 250ms 内，输入键可以设为 0。间隔内重复触发会被忽略（防抖，避免一次点击触发两次）。
 * 返回解绑函数。
 */
export function onTap(el: HTMLElement, handler: (e: PointerEvent) => void, debounceMs = 250): () => void {
  let last = -Infinity;
  const trigger = (e: PointerEvent) => {
    const t = performance.now();
    if (t - last < debounceMs) return;
    last = t;
    handler(e);
  };
  const fn = (e: PointerEvent) => {
    if (e.button !== undefined && e.button > 0) return;
    trigger(e);
  };
  let keyClick: (e: MouseEvent) => void;
  el.addEventListener('pointerdown', fn);
  el.addEventListener('click', keyClick = (e: MouseEvent) => { if (e.detail === 0) trigger(e as unknown as PointerEvent); });
  return () => {
    el.removeEventListener('pointerdown', fn);
    el.removeEventListener('click', keyClick);
  };
}

/** 生成一个短 id */
export function uid(prefix = ''): string {
  return prefix + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}
