import { coloringCreditText } from '../../core/platform/brand';
import type { ColoringCard } from '../../core/progression/coloring';

function loadArt(doc: Document, card: ColoringCard): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = doc.createElement('img');
    img.alt = card.title;
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('涂色卡加载失败'));
    img.src = card.art;
  });
}

const signature = '小画家 ____________　　 日期 ____________';
const heading = (card: ColoringCard) => card.heroName + ' · ' + card.title;
const series = (card: ColoringCard) => '星火学院   /   英雄涂色册   /   ' + card.level + ' 级';

export async function saveCard(card: ColoringCard, words: boolean): Promise<void> {
  const img = await loadArt(document, card);
  const page = document.createElement('canvas');
  page.width = 2480;
  page.height = 3508;
  const ctx = page.getContext('2d');
  if (!ctx) throw new Error('无法生成图片');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, page.width, page.height);
  ctx.fillStyle = '#000';
  ctx.textAlign = 'center';
  function line(text: string, baseline: number, size: number, weight = 400) {
    ctx!.font = weight + ' ' + size + 'px "Microsoft YaHei", sans-serif';
    ctx!.fillText(text, 1240, baseline, 2180);
  }
  line(series(card), 200, 50);
  line(heading(card), 328, 96, 700);
  const height = words ? 2640 : 2770;
  const scale = Math.min(2180 / img.naturalWidth, height / img.naturalHeight);
  const w = img.naturalWidth * scale;
  const h = img.naturalHeight * scale;
  ctx.drawImage(img, (2480 - w) / 2, 400 + (height - h) / 2, w, h);
  if (words) line(card.words.join('　　 '), 3170, 72, 700);
  line(signature, 3340, 60);
  const credit = coloringCreditText();
  if (credit) {
    ctx.fillStyle = '#777';
    line(credit, 3436, 36);
    ctx.fillStyle = '#000';
  }
  const blob = await new Promise<Blob>((resolve, reject) => {
    page.toBlob(data => data ? resolve(data) : reject(new Error('图片生成失败')), 'image/png');
  });
  page.width = 0;
  const link = document.createElement('a');
  link.download = (heading(card) + '.png').replace(/[\\/:*?"<>|]/g, '-');
  link.href = URL.createObjectURL(blob);
  try {
    document.body.appendChild(link);
    link.click();
  } finally {
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(link.href), 30000);
  }
}

// 让打印文档保留原图和可缩放文字，整套打印时无需同时展开五张高清画布。
export async function printCards(cards: readonly ColoringCard[], words: boolean): Promise<void> {
  if (!cards.length) throw new Error('请选择涂色卡');
  const frame = document.createElement('iframe');
  frame.title = '打印英雄涂色册';
  frame.tabIndex = -1;
  frame.style.cssText = 'position:fixed;left:-2000px;top:0;width:800px;height:1100px;border:0';
  document.body.appendChild(frame);
  try {
    const doc = frame.contentDocument;
    const win = frame.contentWindow;
    if (!doc || !win) throw new Error('无法打开打印页');
    doc.title = cards.length === 1 ? heading(cards[0]) : cards[0].heroName + ' · 英雄涂色册';
    const credit = coloringCreditText();
    const imgHeightMm = words ? (credit ? 218 : 224) : (credit ? 229 : 235);
    const style = doc.createElement('style');
    style.textContent = `
      @page { size: A4 portrait; margin: 12mm }
      body { margin: 0; text-align: center; font: 5mm "Microsoft YaHei", sans-serif }
      section { page-break-inside: avoid }
      section + section { page-break-before: always }
      header { font-size: 4mm; line-height: 7mm }
      h1 { margin: 0; font-size: 8mm; line-height: 14mm }
      img { display: block; width: 100%; height: ${imgHeightMm}mm; object-fit: contain }
      strong { display: block; font-size: 6mm; line-height: 11mm }
      footer { line-height: 14mm }
      small { display: block; font-size: 3.2mm; line-height: 6mm; color: #777 }
    `;
    doc.head.appendChild(style);
    const images = await Promise.all(cards.map(card => loadArt(doc, card)));
    cards.forEach((card, i) => {
      const sheet = doc.createElement('section');
      function line(tag: string, text: string) {
        const el = doc!.createElement(tag);
        el.textContent = text;
        sheet.appendChild(el);
      }
      line('header', series(card));
      line('h1', heading(card));
      sheet.appendChild(images[i]);
      if (words) line('strong', card.words.join('　　 '));
      line('footer', signature);
      if (credit) line('small', credit);
      doc.body.appendChild(sheet);
    });
    // 部分浏览器异步打印，等待对话框关闭后再移除页面。
    const cleanup = () => frame.remove();
    win.addEventListener('afterprint', cleanup, { once: true });
    win.print();
    if (frame.parentNode) window.setTimeout(cleanup, 300000);
  } catch (error) {
    frame.remove();
    throw error;
  }
}
