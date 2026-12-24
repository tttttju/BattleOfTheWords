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

function svgEl(tag: string, attrs: Record<string, string | number>): SVGElement {
  const el = document.createElementNS(NS, tag);
  for (const k of Object.keys(attrs)) el.setAttribute(k, String(attrs[k]));
  return el;
}

function makePetMarkup(id: PetId, stage: number, p: string): string {
  const aura = PET_AURA[id] || '#ffe294';
  const defs: string[] = [
    `<radialGradient id="${p}-sh" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="#0d0a1e" stop-opacity=".48"/><stop offset="100%" stop-color="#0d0a1e" stop-opacity="0"/></radialGradient>`,
    `<radialGradient id="${p}-au" cx="50%" cy="54%" r="48%"><stop offset="0%" stop-color="${aura}" stop-opacity=".34"/><stop offset="68%" stop-color="${aura}" stop-opacity=".1"/><stop offset="100%" stop-color="${aura}" stop-opacity="0"/></radialGradient>`,
    `<linearGradient id="${p}-wg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#f2ffff"/><stop offset="52%" stop-color="#8bf4ff"/><stop offset="100%" stop-color="#7c94ff"/></linearGradient>`,
    `<linearGradient id="${p}-cr" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#fffce0"/><stop offset="52%" stop-color="#f5c654"/><stop offset="100%" stop-color="#ad6718"/></linearGradient>`,
  ];

  let backOrnaments = '';
  let frontOrnaments = '';
  if (stage >= 2) {
    backOrnaments += `
      <path d="M22 50 Q4 32 9 22 Q20 29 27 42 Z" fill="url(#${p}-wg)" opacity=".88"/>
      <path d="M78 50 Q96 32 91 22 Q80 29 73 42 Z" fill="url(#${p}-wg)" opacity=".88"/>
      <path d="M12 43 L14.5 46.5 L18 48 L14.5 49.5 L12 53 L9.5 49.5 L6 48 L9.5 46.5 Z" fill="#fff9d1"/>
      <path d="M88 43 L90.5 46.5 L94 48 L90.5 49.5 L88 53 L85.5 49.5 L82 48 L85.5 46.5 Z" fill="#fff9d1"/>`;
  }
  if (stage >= 1) {
    frontOrnaments += `
      <g transform="translate(76 76)">
        <circle r="10.5" fill="#1a2444" stroke="#f5cb6e" stroke-width="1.8"/>
        <path d="M0-6.5L1.9-1.9L6.5 0L1.9 1.9L0 6.5L-1.9 1.9L-6.5 0L-1.9-1.9Z" fill="#ffe694"/>
      </g>`;
  }
  if (stage >= 3) {
    frontOrnaments += `
      <g transform="translate(0 -2)">
        <path d="M37 16 L34 6 L45 12 L50 3 L55 12 L66 6 L63 16 Q50 19.5 37 16 Z" fill="url(#${p}-cr)" stroke="#7a4510" stroke-width="1.4" stroke-linejoin="round"/>
        <path d="M50 8.5 L52.2 12.2 L50 15.2 L47.8 12.2 Z" fill="#b4fcff"/>
      </g>`;
  }

  const artY = stage >= 3 ? 11 : 6;
  const artSize = stage >= 3 ? 82 : 88;
  const artX = (100 - artSize) / 2;

  return `<defs>${defs.join('')}</defs>
    <ellipse cx="50" cy="54" rx="44" ry="42" fill="url(#${p}-au)"/>
    <ellipse cx="50" cy="90" rx="28" ry="6.2" fill="url(#${p}-sh)"/>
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
