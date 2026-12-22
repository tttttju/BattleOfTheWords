import { growthStage } from '../../core/battle/awakening';
import type { PetId } from '../../data/unlock-catalog';

const NS = 'http://www.w3.org/2000/svg';
let petSeq = 0;

function svgEl(tag: string, attrs: Record<string, string | number>): SVGElement {
  const el = document.createElementNS(NS, tag);
  for (const k of Object.keys(attrs)) el.setAttribute(k, String(attrs[k]));
  return el;
}

function makePetMarkup(id: PetId, stage: number, p: string): string {
  const defs: string[] = [
    `<radialGradient id="${p}-sh" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="#140c2b" stop-opacity=".42"/><stop offset="100%" stop-color="#140c2b" stop-opacity="0"/></radialGradient>`,
    `<linearGradient id="${p}-sc" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#ff7a68"/><stop offset="55%" stop-color="#dc354f"/><stop offset="100%" stop-color="#8f1c37"/></linearGradient>`,
    `<linearGradient id="${p}-wg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#eaffff"/><stop offset="52%" stop-color="#7ef2ff"/><stop offset="100%" stop-color="#6e8aff"/></linearGradient>`,
    `<linearGradient id="${p}-cr" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#fff8cc"/><stop offset="50%" stop-color="#f7c44c"/><stop offset="100%" stop-color="#b56c18"/></linearGradient>`,
  ];
  let body = '';

  if (id === 'fire-fox') {
    defs.push(
      `<radialGradient id="${p}-b" cx="38%" cy="32%" r="65%"><stop offset="0%" stop-color="#ffb15e"/><stop offset="55%" stop-color="#f56a30"/><stop offset="100%" stop-color="#a83316"/></radialGradient>`,
      `<radialGradient id="${p}-c" cx="46%" cy="34%" r="62%"><stop offset="0%" stop-color="#fff9e8"/><stop offset="100%" stop-color="#f5d9a8"/></radialGradient>`,
    );
    body = `
      <path d="M74 68 Q94 56 89 39 Q80 44 74 52 Z" fill="url(#${p}-b)"/>
      <path d="M89 39 Q91 46 84 49 Q85 43 89 39 Z" fill="#fff5d8"/>
      <path d="M21 48 Q22 18 33 11 Q44 20 48 34 Z" fill="url(#${p}-b)"/>
      <path d="M79 48 Q78 18 67 11 Q56 20 52 34 Z" fill="url(#${p}-b)"/>
      <path d="M27 42 Q29 24 35 19 Q41 25 43 34 Z" fill="#ffe7a6"/>
      <path d="M73 42 Q71 24 65 19 Q59 25 57 34 Z" fill="#ffe7a6"/>
      <path d="M20 56 C20 35 33 26 50 26 C67 26 80 35 80 56 C80 75 68 86 50 86 C32 86 20 75 20 56 Z" fill="url(#${p}-b)"/>
      <path d="M44 28 Q50 18 55 27 Q52 29 44 28 Z" fill="#ffd97a"/>
      <path d="M26 62 Q37 52 50 56 Q63 52 74 62 Q68 82 50 83 Q32 82 26 62 Z" fill="url(#${p}-c)"/>
      <ellipse cx="31" cy="63" rx="6" ry="3.5" fill="#ff8f82" opacity=".45"/>
      <ellipse cx="69" cy="63" rx="6" ry="3.5" fill="#ff8f82" opacity=".45"/>
      <circle cx="38" cy="53" r="6" fill="#2a1610"/><circle cx="62" cy="53" r="6" fill="#2a1610"/>
      <circle cx="39.5" cy="50.8" r="2.2" fill="#fff"/><circle cx="63.5" cy="50.8" r="2.2" fill="#fff"/>
      <circle cx="36" cy="55.5" r="1.1" fill="#ffd8a8"/><circle cx="60" cy="55.5" r="1.1" fill="#ffd8a8"/>
      <path d="M46 61 Q50 59 54 61 L50 66 Z" fill="#3a1c14"/>
      <path d="M45 68 Q50 72 55 68" stroke="#6b3422" stroke-width="2.2" fill="none" stroke-linecap="round"/>`;
  } else if (id === 'cloud-cat') {
    defs.push(
      `<radialGradient id="${p}-b" cx="36%" cy="28%" r="70%"><stop offset="0%" stop-color="#ffffff"/><stop offset="68%" stop-color="#e3f4ff"/><stop offset="100%" stop-color="#9dc7eb"/></radialGradient>`,
      `<linearGradient id="${p}-e" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#b7e4ff"/><stop offset="100%" stop-color="#7eb3e6"/></linearGradient>`,
    );
    body = `
      <circle cx="29" cy="62" r="19" fill="#c7e6ff"/><circle cx="71" cy="62" r="19" fill="#c7e6ff"/>
      <circle cx="39" cy="70" r="16" fill="#d9efff"/><circle cx="61" cy="70" r="16" fill="#d9efff"/>
      <path d="M26 42 Q26 19 35 15 Q45 22 47 34 Z" fill="url(#${p}-e)"/>
      <path d="M74 42 Q74 19 65 15 Q55 22 53 34 Z" fill="url(#${p}-e)"/>
      <path d="M30 38 Q31 25 36 22 Q41 26 42 33 Z" fill="#ffdbe9"/>
      <path d="M70 38 Q69 25 64 22 Q59 26 58 33 Z" fill="#ffdbe9"/>
      <circle cx="50" cy="53" r="27" fill="url(#${p}-b)"/>
      <ellipse cx="33" cy="60" rx="5.5" ry="3.2" fill="#ffa8c7" opacity=".48"/>
      <ellipse cx="67" cy="60" rx="5.5" ry="3.2" fill="#ffa8c7" opacity=".48"/>
      <circle cx="39" cy="51" r="5.6" fill="#203752"/><circle cx="61" cy="51" r="5.6" fill="#203752"/>
      <circle cx="40.6" cy="49" r="2.1" fill="#fff"/><circle cx="62.6" cy="49" r="2.1" fill="#fff"/>
      <circle cx="37.5" cy="53.5" r="1" fill="#a8e4ff"/><circle cx="59.5" cy="53.5" r="1" fill="#a8e4ff"/>
      <path d="M44 60 Q47 64 50 61 Q53 64 56 60" stroke="#4c749e" stroke-width="2.4" fill="none" stroke-linecap="round"/>`;
  } else if (id === 'gear-owl') {
    defs.push(
      `<radialGradient id="${p}-b" cx="38%" cy="30%" r="68%"><stop offset="0%" stop-color="#ffd578"/><stop offset="56%" stop-color="#d98c2e"/><stop offset="100%" stop-color="#7c4614"/></radialGradient>`,
      `<radialGradient id="${p}-g" cx="40%" cy="35%" r="60%"><stop offset="0%" stop-color="#c9fbff"/><stop offset="65%" stop-color="#5cc8eb"/><stop offset="100%" stop-color="#22608a"/></radialGradient>`,
    );
    body = `
      <path d="M23 36 L30 22 L42 32 Z M77 36 L70 22 L58 32 Z" fill="#9e5a1d"/>
      <ellipse cx="50" cy="57" rx="31" ry="29" fill="url(#${p}-b)"/>
      <ellipse cx="50" cy="68" rx="18" ry="13" fill="#ffecc2" opacity=".9"/>
      <path d="M38 66 Q43 70 48 66 M52 66 Q57 70 62 66 M44 73 Q50 77 56 73" stroke="#b8762d" stroke-width="2" fill="none" stroke-linecap="round"/>
      <circle cx="37" cy="48" r="13" fill="#fff6df" stroke="#6b4118" stroke-width="3.2"/>
      <circle cx="63" cy="48" r="13" fill="#fff6df" stroke="#6b4118" stroke-width="3.2"/>
      <circle cx="37" cy="48" r="6" fill="#213c59"/><circle cx="63" cy="48" r="6" fill="#213c59"/>
      <circle cx="39" cy="45.8" r="2.2" fill="#fff"/><circle cx="65" cy="45.8" r="2.2" fill="#fff"/>
      <path d="M45 56 Q50 53 55 56 L50 66 Z" fill="#ff7638" stroke="#8c3610" stroke-width="1.5" stroke-linejoin="round"/>
      <circle cx="50" cy="24" r="8" fill="url(#${p}-g)" stroke="#6b4118" stroke-width="2.5"/>
      <circle cx="48" cy="22" r="2" fill="#fff" opacity=".85"/>`;
  } else if (id === 'ink-rabbit') {
    defs.push(
      `<radialGradient id="${p}-b" cx="38%" cy="32%" r="68%"><stop offset="0%" stop-color="#ffffff"/><stop offset="65%" stop-color="#e5e8ff"/><stop offset="100%" stop-color="#9aa1df"/></radialGradient>`,
      `<linearGradient id="${p}-e" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#6b74d6"/><stop offset="55%" stop-color="#9fa6f5"/><stop offset="100%" stop-color="#e2e5ff"/></linearGradient>`,
    );
    body = `
      <ellipse cx="36" cy="27" rx="9.5" ry="23" transform="rotate(-8 36 27)" fill="url(#${p}-e)"/>
      <ellipse cx="64" cy="27" rx="9.5" ry="23" transform="rotate(8 64 27)" fill="url(#${p}-e)"/>
      <ellipse cx="36" cy="29" rx="4.6" ry="14" transform="rotate(-8 36 29)" fill="#ffd8f0"/>
      <ellipse cx="64" cy="29" rx="4.6" ry="14" transform="rotate(8 64 29)" fill="#ffd8f0"/>
      <circle cx="50" cy="60" r="26.5" fill="url(#${p}-b)"/>
      <ellipse cx="32" cy="64" rx="5.5" ry="3.2" fill="#ff9cc2" opacity=".48"/>
      <ellipse cx="68" cy="64" rx="5.5" ry="3.2" fill="#ff9cc2" opacity=".48"/>
      <circle cx="39" cy="56" r="5.4" fill="#271e52"/><circle cx="61" cy="56" r="5.4" fill="#271e52"/>
      <circle cx="40.6" cy="54" r="2" fill="#fff"/><circle cx="62.6" cy="54" r="2" fill="#fff"/>
      <circle cx="50" cy="63" r="3" fill="#ff7ca6"/>
      <path d="M45 68 Q50 72 55 68" stroke="#625799" stroke-width="2" fill="none" stroke-linecap="round"/>`;
  } else if (id === 'star-dragon') {
    defs.push(
      `<radialGradient id="${p}-b" cx="38%" cy="30%" r="68%"><stop offset="0%" stop-color="#7ef2cb"/><stop offset="58%" stop-color="#2dbf96"/><stop offset="100%" stop-color="#146b5c"/></radialGradient>`,
      `<linearGradient id="${p}-h" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#fff6bd"/><stop offset="100%" stop-color="#e59c2e"/></linearGradient>`,
    );
    body = `
      <path d="M22 42 Q26 17 37 13 Q41 25 44 35 Z" fill="url(#${p}-h)"/>
      <path d="M78 42 Q74 17 63 13 Q59 25 56 35 Z" fill="url(#${p}-h)"/>
      <path d="M18 56 Q24 44 31 50 Q26 62 18 56 Z M82 56 Q76 44 69 50 Q74 62 82 56 Z" fill="#ffe794"/>
      <circle cx="50" cy="56" r="28.5" fill="url(#${p}-b)"/>
      <ellipse cx="50" cy="67" rx="19" ry="13.5" fill="#dffef0"/>
      <path d="M50 26 L53 33 L60 34 L54.5 38.5 L56 45 L50 41.5 L44 45 L45.5 38.5 L40 34 L47 33 Z" fill="#fff2a6" stroke="#c9861d" stroke-width="1.2"/>
      <circle cx="38" cy="53" r="5.8" fill="#102e26"/><circle cx="62" cy="53" r="5.8" fill="#102e26"/>
      <circle cx="39.8" cy="50.8" r="2.2" fill="#fff7cc"/><circle cx="63.8" cy="50.8" r="2.2" fill="#fff7cc"/>
      <path d="M44 65 Q50 70 56 65" stroke="#1b6e58" stroke-width="2.4" fill="none" stroke-linecap="round"/>`;
  } else {
    defs.push(
      `<radialGradient id="${p}-w1" cx="35%" cy="30%" r="70%"><stop offset="0%" stop-color="#ffb8e6"/><stop offset="55%" stop-color="#f05bb0"/><stop offset="100%" stop-color="#8b287c"/></radialGradient>`,
      `<radialGradient id="${p}-w2" cx="65%" cy="30%" r="70%"><stop offset="0%" stop-color="#d4ffff"/><stop offset="55%" stop-color="#5bd6ff"/><stop offset="100%" stop-color="#3c62cf"/></radialGradient>`,
      `<radialGradient id="${p}-b" cx="40%" cy="32%" r="65%"><stop offset="0%" stop-color="#ffffff"/><stop offset="100%" stop-color="#f7dff5"/></radialGradient>`,
    );
    body = `
      <ellipse cx="29" cy="47" rx="23" ry="18" transform="rotate(-14 29 47)" fill="url(#${p}-w1)"/>
      <ellipse cx="71" cy="47" rx="23" ry="18" transform="rotate(14 71 47)" fill="url(#${p}-w2)"/>
      <ellipse cx="33" cy="67" rx="15" ry="12" transform="rotate(12 33 67)" fill="#ffd866"/>
      <ellipse cx="67" cy="67" rx="15" ry="12" transform="rotate(-12 67 67)" fill="#b38cff"/>
      <circle cx="24" cy="44" r="5" fill="#fff5cc" opacity=".75"/>
      <circle cx="76" cy="44" r="5" fill="#fff5cc" opacity=".75"/>
      <path d="M43 32 Q37 18 32 22 M57 32 Q63 18 68 22" stroke="#ffd873" stroke-width="2.5" fill="none" stroke-linecap="round"/>
      <ellipse cx="50" cy="56" rx="12.5" ry="22" fill="url(#${p}-b)"/>
      <circle cx="45" cy="49" r="3.6" fill="#35194a"/><circle cx="55" cy="49" r="3.6" fill="#35194a"/>
      <circle cx="46" cy="47.8" r="1.3" fill="#fff"/><circle cx="56" cy="47.8" r="1.3" fill="#fff"/>
      <path d="M47 56 Q50 59 53 56" stroke="#9e5a8f" stroke-width="1.8" fill="none" stroke-linecap="round"/>`;
  }

  let backOrnaments = '';
  let frontOrnaments = '';
  if (stage >= 2) {
    backOrnaments += `
      <path d="M22 50 Q4 34 8 24 Q19 30 26 42 Z" fill="url(#${p}-wg)" opacity=".92"/>
      <path d="M78 50 Q96 34 92 24 Q81 30 74 42 Z" fill="url(#${p}-wg)" opacity=".92"/>
      <path d="M12 44 L15 48 L19 50 L15 52 L12 56 L9 52 L5 50 L9 48 Z" fill="#fff9d1"/>
      <path d="M88 44 L91 48 L95 50 L91 52 L88 56 L85 52 L81 50 L85 48 Z" fill="#fff9d1"/>`;
  }
  if (stage >= 1) {
    frontOrnaments += `
      <path d="M25 71 Q50 83 75 71 L70 81 L78 93 L58 87 Q36 90 25 71 Z" fill="url(#${p}-sc)" stroke="#ffd685" stroke-width="1.4" stroke-linejoin="round"/>
      <path d="M32 76 Q50 84 68 76" stroke="#ffe7a8" stroke-width="1.6" stroke-dasharray="4 4" fill="none" opacity=".78"/>`;
  }
  if (stage >= 3) {
    frontOrnaments += `
      <path d="M33 23 L29 8 L43 16 L50 4 L57 16 L71 8 L67 23 Q50 28 33 23 Z" fill="url(#${p}-cr)" stroke="#7a4510" stroke-width="1.8" stroke-linejoin="round"/>
      <path d="M50 13 L53 18 L50 22 L47 18 Z" fill="#9cf9ff"/>`;
  }

  return `<defs>${defs.join('')}</defs><ellipse cx="50" cy="89" rx="28" ry="6.5" fill="url(#${p}-sh)"/>${backOrnaments}${body}${frontOrnaments}`;
}

/** 生成 6 只原创跟班星灵矢量 SVG（轻量、零图片体积，带柔光分层与四阶成长饰品） */
export function petSvg(id: PetId, size = 84, correct = 0): SVGSVGElement {
  const s = svgEl('svg', { viewBox: '0 0 100 100', width: size, height: size, class: 'ul-pet-svg', 'aria-hidden': 'true' }) as SVGSVGElement;
  const stage = growthStage(correct);
  s.innerHTML = makePetMarkup(id, stage, 'pt' + (++petSeq));
  return s;
}

/** 宝箱矢量图标 */
export function chestSvg(size = 86): SVGSVGElement {
  const s = svgEl('svg', { viewBox: '0 0 100 100', width: size, height: size, class: 'ul-chest-svg', 'aria-hidden': 'true' }) as SVGSVGElement;
  const p = 'ch' + (++petSeq);
  s.innerHTML = `<defs>
    <linearGradient id="${p}-w" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#e89b44"/><stop offset="100%" stop-color="#9e4f16"/></linearGradient>
    <linearGradient id="${p}-g" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#fff4b8"/><stop offset="55%" stop-color="#f2bd4e"/><stop offset="100%" stop-color="#b57019"/></linearGradient>
  </defs>
  <rect x="14" y="38" width="72" height="48" rx="10" fill="url(#${p}-w)" stroke="url(#${p}-g)" stroke-width="5"/>
  <path d="M14 42 Q50 14 86 42 Z" fill="url(#${p}-w)" stroke="url(#${p}-g)" stroke-width="5" stroke-linejoin="round"/>
  <rect x="14" y="46" width="72" height="10" fill="url(#${p}-g)"/>
  <rect x="42" y="41" width="16" height="23" rx="4" fill="#fff3bd" stroke="#8f5112" stroke-width="3"/>
  <circle cx="50" cy="52" r="3.5" fill="#703a0c"/>`;
  return s;
}
