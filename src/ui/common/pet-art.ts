import fireFoxArt from '../../assets/pets/fire-fox.webp';
import cloudCatArt from '../../assets/pets/cloud-cat.webp';
import gearOwlArt from '../../assets/pets/gear-owl.webp';
import inkRabbitArt from '../../assets/pets/ink-rabbit.webp';
import starDragonArt from '../../assets/pets/star-dragon.webp';
import rainbowMothArt from '../../assets/pets/rainbow-moth.webp';
import { growthStage } from '../../core/battle/awakening';
import type { PetId } from '../../data/unlock-catalog';

const NS = 'http://www.w3.org/2000/svg';
let petSeq = 0;

const PET_ART: Record<PetId, string> = {
  'fire-fox': fireFoxArt,
  'cloud-cat': cloudCatArt,
  'gear-owl': gearOwlArt,
  'ink-rabbit': inkRabbitArt,
  'star-dragon': starDragonArt,
  'rainbow-moth': rainbowMothArt,
};

const PET_AURA: Record<PetId, string> = {
  'fire-fox': '#ff9b4a',
  'cloud-cat': '#8fd8ff',
  'gear-owl': '#f6c864',
  'ink-rabbit': '#a4abff',
  'star-dragon': '#66e8bd',
  'rainbow-moth': '#ff9ce0',
};

// 每只星灵在 100×100 画布（原图摆在 x=8, y=10, size=84）下的精准头顶皇冠锚点：
// [底座中心 X, 底座贴合 Y, 缩放, 微倾角度]，逐只避开狐耳/兔耳/触角并消除悬空缝隙。
const PET_CROWN: Record<PetId, { x: number; y: number; s: number; rot: number }> = {
  'fire-fox': { x: 40.5, y: 24.5, s: 0.74, rot: -5 },
  'cloud-cat': { x: 40.0, y: 22.0, s: 0.74, rot: -4 },
  'gear-owl': { x: 48.0, y: 17.5, s: 0.78, rot: 0 },
  'ink-rabbit': { x: 51.0, y: 29.5, s: 0.56, rot: 0 },
  'star-dragon': { x: 45.5, y: 22.0, s: 0.74, rot: -3 },
  'rainbow-moth': { x: 50.0, y: 30.0, s: 0.66, rot: 0 },
};

function svgEl(tag: string, attrs: Record<string, string | number>): SVGElement {
  const el = document.createElementNS(NS, tag);
  for (const k of Object.keys(attrs)) el.setAttribute(k, String(attrs[k]));
  return el;
}

function makePetMarkup(id: PetId, stage: number, p: string): string {
  const aura = PET_AURA[id] || '#ffe294';
  const defs: string[] = [
    `<radialGradient id="${p}-sh" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="#0d0a1e" stop-opacity=".46"/><stop offset="100%" stop-color="#0d0a1e" stop-opacity="0"/></radialGradient>`,
    `<radialGradient id="${p}-au" cx="50%" cy="54%" r="48%"><stop offset="0%" stop-color="${aura}" stop-opacity="${stage >= 2 ? '.42' : '.30'}"/><stop offset="68%" stop-color="${aura}" stop-opacity="${stage >= 2 ? '.16' : '.09'}"/><stop offset="100%" stop-color="${aura}" stop-opacity="0"/></radialGradient>`,
    `<linearGradient id="${p}-hl" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fff8d6"/><stop offset="48%" stop-color="${aura}"/><stop offset="100%" stop-color="#b7f4ff"/></linearGradient>`,
    `<linearGradient id="${p}-cr" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#fffce0"/><stop offset="52%" stop-color="#f5c654"/><stop offset="100%" stop-color="#ad6718"/></linearGradient>`,
  ];

  let backOrnaments = '';
  let frontOrnaments = '';

  // 1 阶（成长）：脚下暖金星芒底环 + 柔和伴随星点（取代旧版角标贴片，与毛毡星灵画风统一）
  if (stage >= 1) {
    backOrnaments += `
      <ellipse cx="50" cy="88.5" rx="33" ry="6.8" stroke="#ffe599" stroke-width="1.6" opacity=".78"/>
      <ellipse cx="50" cy="88.5" rx="26" ry="4.5" stroke="${aura}" stroke-width="1.1" stroke-dasharray="6 5" opacity=".72"/>`;
    frontOrnaments += `
      <path d="M84 68 L85.8 71.5 L89.5 73 L85.8 74.5 L84 78 L82.2 74.5 L78.5 73 L82.2 71.5 Z" fill="#fff4c4"/>
      <circle cx="17" cy="76" r="2.2" fill="#ffe79e" opacity=".85"/>`;
  }

  // 2 阶（幻彩）：绕身柔光星环与流彩星尘（不与彩虹蝶/齿轮鸮自带翅膀撞车）
  if (stage >= 2) {
    backOrnaments += `
      <circle cx="50" cy="52" r="41" stroke="url(#${p}-hl)" stroke-width="1.8" opacity=".74"/>
      <circle cx="50" cy="52" r="36.5" stroke="#fff6d0" stroke-width="1" stroke-dasharray="5 9" opacity=".68"/>
      <path d="M13 36 L15.2 40 L19.2 42 L15.2 44 L13 48 L10.8 44 L6.8 42 L10.8 40 Z" fill="#fff9d6"/>
      <path d="M87 30 L89 33.5 L92.5 35 L89 36.5 L87 40 L85 36.5 L81.5 35 L85 33.5 Z" fill="#c9fbff"/>
      <circle cx="20" cy="24" r="2" fill="#ffe9a6" opacity=".82"/>
      <circle cx="84" cy="52" r="1.8" fill="#d4fcff" opacity=".8"/>`;
  }

  // 3 阶（传说）：按星灵专属头顶锚点精准佩戴鎏金宝石皇冠
  if (stage >= 3) {
    const c = PET_CROWN[id];
    frontOrnaments += `
      <g transform="translate(${c.x} ${c.y}) rotate(${c.rot}) scale(${c.s})">
        <path d="M-15 0 L-18 -11 L-6 -5 L0 -15 L6 -5 L18 -11 L15 0 Q0 4.5 -15 0 Z" fill="url(#${p}-cr)" stroke="#7a4510" stroke-width="1.6" stroke-linejoin="round"/>
        <path d="M-13.5 0 Q0 3.8 13.5 0 L12.5 3.2 Q0 6.5 -12.5 3.2 Z" fill="#d9922c" stroke="#7a4510" stroke-width="1.2"/>
        <path d="M0 -8.5 L2.6 -4.5 L0 -1.2 L-2.6 -4.5 Z" fill="#aef9ff" stroke="#fff9d8" stroke-width=".9"/>
        <circle cx="-18" cy="-12" r="2" fill="#fff8d4" stroke="#8f5112" stroke-width="1"/>
        <circle cx="0" cy="-16.2" r="2.4" fill="#fffef0" stroke="#8f5112" stroke-width="1"/>
        <circle cx="18" cy="-12" r="2" fill="#fff8d4" stroke="#8f5112" stroke-width="1"/>
      </g>`;
  }

  // 四个阶段统一构图尺寸与基线，升级时主体不会突然缩小跳动
  const artSize = 84;
  const artX = 8;
  const artY = 10;

  return `<defs>${defs.join('')}</defs>
    <ellipse cx="50" cy="54" rx="44" ry="42" fill="url(#${p}-au)"/>
    <ellipse cx="50" cy="90" rx="28" ry="6" fill="url(#${p}-sh)"/>
    ${backOrnaments}
    <image href="${PET_ART[id]}" x="${artX}" y="${artY}" width="${artSize}" height="${artSize}" preserveAspectRatio="xMidYMid meet"/>
    ${frontOrnaments}`;
}

/** 生成 6 只原创羊毛毡微缩星灵（统一主视觉质感 + 柔光分层与四阶成长饰品） */
export function petSvg(id: PetId, size = 84, correct = 0): SVGSVGElement {
  const s = svgEl('svg', { viewBox: '0 0 100 100', width: size, height: size, class: 'ul-pet-svg', 'aria-hidden': 'true' }) as SVGSVGElement;
  const stage = growthStage(correct);
  s.innerHTML = makePetMarkup(id, stage, 'pt' + (++petSeq));
  return s;
}

/** 宝箱矢量图标（stage: 0=闭合 1=微裂发光 2=半掀透光 3=爆裂全开） */
export function chestSvg(size = 86, stage: 0 | 1 | 2 | 3 = 0): SVGSVGElement {
  const s = svgEl('svg', { viewBox: '0 0 120 120', width: size, height: size, class: 'ul-chest-svg', 'aria-hidden': 'true' }) as SVGSVGElement;
  const p = 'ch' + (++petSeq);
  const lidTransform = stage === 3
    ? 'translate(-12 -18) rotate(-32 24 52)'
    : stage === 2
      ? 'translate(-3 -6) rotate(-11 24 52)'
      : stage === 1
        ? 'translate(0 -1.5) rotate(-3 24 52)'
        : '';
  const glowBeam = stage >= 2
    ? `<polygon points="28,54 92,54 114,8 6,8" fill="url(#${p}-beam)" opacity="${stage === 3 ? '.95' : '.68'}"/>`
    : stage === 1
      ? `<ellipse cx="60" cy="54" rx="34" ry="7" fill="url(#${p}-seam)" opacity=".82"/>`
      : '';
  const lockGlow = stage >= 1
    ? `<circle cx="60" cy="62" r="${stage === 3 ? 26 : stage === 2 ? 20 : 14}" fill="url(#${p}-seam)" opacity="${stage === 3 ? '.9' : '.72'}"/>`
    : '';
  const sparkles = stage >= 2
    ? `<path d="M22 26 L25 32 L31 35 L25 38 L22 44 L19 38 L13 35 L19 32 Z" fill="#fff8cc"/>
       <path d="M98 22 L100.5 27 L106 29.5 L100.5 32 L98 37 L95.5 32 L90 29.5 L95.5 27 Z" fill="#c7f7ff"/>`
    : '';
  s.innerHTML = `<defs>
    <linearGradient id="${p}-w" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#ec9f46"/><stop offset="100%" stop-color="#984a14"/></linearGradient>
    <linearGradient id="${p}-g" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#fff6c4"/><stop offset="55%" stop-color="#f2bd4e"/><stop offset="100%" stop-color="#b57019"/></linearGradient>
    <linearGradient id="${p}-beam" x1="0" y1="1" x2="0" y2="0"><stop offset="0%" stop-color="#fff8cc" stop-opacity=".95"/><stop offset="55%" stop-color="#ffd966" stop-opacity=".45"/><stop offset="100%" stop-color="#ffffff" stop-opacity="0"/></linearGradient>
    <radialGradient id="${p}-seam" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="#fffef2"/><stop offset="55%" stop-color="#ffdc73" stop-opacity=".75"/><stop offset="100%" stop-color="#ffae33" stop-opacity="0"/></radialGradient>
  </defs>
  ${glowBeam}
  ${sparkles}
  <rect x="24" y="52" width="72" height="48" rx="10" fill="url(#${p}-w)" stroke="url(#${p}-g)" stroke-width="5"/>
  <rect x="24" y="60" width="72" height="10" fill="url(#${p}-g)"/>
  <g ${lidTransform ? `transform="${lidTransform}"` : ''}>
    <path d="M24 56 Q60 26 96 56 Z" fill="url(#${p}-w)" stroke="url(#${p}-g)" stroke-width="5" stroke-linejoin="round"/>
    <path d="M55 37 H65 V56 H55 Z" fill="url(#${p}-g)"/>
  </g>
  ${lockGlow}
  <rect x="52" y="53" width="16" height="23" rx="4" fill="#fff3bd" stroke="#8f5112" stroke-width="3"/>
  <circle cx="60" cy="64" r="3.5" fill="#703a0c"/>`;
  return s;
}
