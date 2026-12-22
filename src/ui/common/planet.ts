import { PLANET_SUBJECTS, type Planet } from '../../core/learning/planet';
import type { Subject } from '../../core/types';
import { h } from './dom';

// 只拼接本地绘图常量和坐标，不把玩家名、词条或自建题目放入 SVG。
function pine(x: number, y: number, scale: number, color: string) {
  return `<g transform="translate(${x} ${y}) scale(${scale})">
    <ellipse rx="40" ry="8" fill="#163757" opacity=".45"/>
    <path d="M-7 0V-55H7V0" fill="#643448"/>
    <path d="M0-151L-29-86H-17L-44-51H-26L-55-17Q0 0 55-17L26-51H44L17-86H29Z" fill="${color}"/>
    <path d="M0-151L-29-86H-17L-44-51H-26L-55-17L-9-34L-15-42L1-56L-6-78L8-100Z" fill="#adffe4" opacity=".48"/>
  </g>`;
}

function lamp(x: number, y: number) {
  return `<g transform="translate(${x} ${y})"><path d="M0 0V-55" stroke="#634056" stroke-width="7"/>
    <circle cy="-55" r="46" fill="url(#kp-glow)"/><circle cy="-55" r="11" fill="#fff8ae"/></g>`;
}

export function planetScene(world: Planet, selected: Subject) {
  const trees = world.english.level;
  const bridge = world.math.level;
  const books = world.chinese.level;
  const lab = world.science.level;
  const centers = { english: 155, math: 438, chinese: 708, science: 963 };
  const art = h('div', { class: 'kp-scene', 'aria-hidden': 'true' });
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1100 400" width="100%" height="100%">
    <defs>
      <linearGradient id="kp-sky" x2="0" y2="1">
        <stop stop-color="#111c4d"/><stop offset=".43" stop-color="#674a96"/><stop offset=".72" stop-color="#ff986f"/><stop offset="1" stop-color="#ffe4a6"/>
      </linearGradient>
      <linearGradient id="kp-sea" x2="0" y2="1"><stop stop-color="#69f0e7"/><stop offset="1" stop-color="#2361aa"/></linearGradient>
      <radialGradient id="kp-glow"><stop stop-color="#fff7a1" stop-opacity=".95"/><stop offset="1" stop-color="#ff9949" stop-opacity="0"/></radialGradient>
    </defs>
    <rect width="1100" height="400" fill="url(#kp-sky)"/>
    ${Array.from({length: 68}, (_, i) => `<circle cx="${(i*283+12)%1100}" cy="${(i*i*17+15)%196}" r="${i%3+1}" fill="#ffeece" opacity=".78"/>`).join('')}
    <g transform="translate(396 103) rotate(-19)">
      <circle r="101" fill="url(#kp-glow)" opacity=".6"/>
      <circle r="56" fill="#ffcf95"/><path d="M-20-52A56 56 0 0 1 25 50Q69 5-20-52" fill="#ff9a86"/>
      <ellipse rx="96" ry="14" fill="none" stroke="#ffe0ba" stroke-width="7"/>
      <path d="M-55-5A55 55 0 0 1 55-5" fill="#ffcf95"/>
    </g>
    <path d="M0 223L88 136L171 206L284 121L443 267L599 146L684 230L842 102L1019 212L1100 139V400H0" fill="#534886"/>
    <path d="M225 166L284 121L362 193L300 159L284 168L271 149Z M778 155L842 102L926 154L856 132L843 147L827 129Z" fill="#ffb8ae"/>
    <path d="M0 214Q154 141 353 235T711 220T1100 177V400H0" fill="#254975"/>
    <path d="M0 296Q504 159 1100 268V400H0" fill="url(#kp-sea)"/>
    <path d="M316 312h118m68 28h119m-243 38h76m9-93h49m-150 55h42m65 26h38" stroke="#b6f6f8" stroke-width="5" stroke-linecap="round"/>
    <path d="M0 257Q138 212 301 261L360 298L279 325L334 375L288 400H0 M1100 211Q845 187 767 246L594 249L527 302L655 335L596 400H1100" fill="#175773"/>
    <path d="M0 240Q130 201 299 244L360 282Q140 255 0 316 M1100 191Q830 170 771 228L591 232L527 285Q713 239 1100 249" fill="#56c5a8"/>
    <path d="M0 332Q104 280 279 309L334 358L262 400H0 M1100 261Q869 235 634 321L596 400H1100" fill="#237c80"/>
    <path d="M0 332Q104 280 279 309L334 358Q148 313 0 381 M1100 261Q869 235 634 321L596 382Q861 272 1100 299" fill="#8cd586"/>
    ${pine(28,270,.78,'#1a696d')}${pine(1060,250,.88,'#17495b')}${pine(813,267,.52,'#286473')}
    ${trees ? pine(155,264,1.3,'#189d88') : ''}
    ${trees >= 2 ? pine(81,298,1.05,'#46ba84') + pine(236,278,.82,'#23987a') : ''}
    ${trees >= 3 ? Array.from({length: 15}, (_,i) => `<circle cx="${20+i*19}" cy="${336+Math.cos(i)*12}" r="${4+i%4}" fill="${i%2 ? '#ffc367':'#ffa7bb'}"/>`).join('') : ''}
    ${trees >= 4 ? `<g transform="translate(184 308)">
      <path d="M-12 12Q-74 29-68-42Q-20-33-12 12" fill="#ff9549"/><path d="M-66-19L-68-42L-43-34L-48-16" fill="#ffeed3"/>
      <ellipse rx="24" ry="31" fill="#e56534"/><path d="M-31-25L-33-73L-9-54H9L34-73L31-25L0-7Z" fill="#ff9846"/>
      <path d="M-31-30Q0-32 0-14Q0-32 31-30L0-7Z" fill="#fff2cd"/>
      <g fill="#302843"><circle cx="-13" cy="-35" r="4"/><circle cx="13" cy="-35" r="4"/><circle cy="-18" r="5"/></g></g>` : ''}
    ${bridge ? '<path d="M320 291v-60m242 52v-60" stroke="#854e53" stroke-width="16"/>' : ''}
    ${bridge >= 2 ? `<path d="M310 278Q443 163 572 268L572 294Q441 196 310 304Z" fill="#aa5247"/>
      <path d="M310 270Q443 155 572 260" fill="none" stroke="#ffce7a" stroke-width="14"/>
      <path d="M310 235Q443 120 572 225" fill="none" stroke="#fc8e61" stroke-width="8"/>
      <path d="M377 192v38m64-54v37m67-26v38" stroke="#d47951" stroke-width="8"/>` : ''}
    ${bridge >= 3 ? lamp(320,250)+lamp(562,242) : ''}
    ${bridge >= 4 ? '<path d="M402 335H504L477 355H425Z" fill="#a84543"/><path d="M450 324V248L410 324Z" fill="#fff5ca"/><path d="M459 269V324H495Z" fill="#ff9165"/>' : ''}
    ${books ? '<path d="M608 278h177l-20-26H627Z" fill="#d8ad91"/><path d="M620 264h154" stroke="#ffdcac" stroke-width="8"/>' : ''}
    ${books >= 2 ? `<path d="M632 251V163L695 111L761 163V251Z" fill="#ffb966"/>
      <path d="M611 175L695 108L781 175Z" fill="#e55e50"/><path d="M640 176v76m111-76v76" stroke="#a54446" stroke-width="12"/>
      <path d="M672 252v-63h46v63" fill="#63354c"/><path d="M695 188v64" stroke="#e39657" stroke-width="4"/>` : ''}
    ${books >= 3 ? '<path d="M594 135Q640 155 695 77Q750 155 796 135Q766 179 695 149Q625 179 594 135" fill="#355075" stroke="#ffc36d" stroke-width="7"/><circle cx="695" cy="77" r="10" fill="#ffe897"/>' : ''}
    ${books >= 4 ? lamp(617,238)+lamp(779,238) : ''}
    ${lab ? '<path d="M880 217L895 160H997L1014 217Z" fill="#bcc7ee"/><path d="M906 205h82" stroke="#5665ac" stroke-width="13" stroke-dasharray="13 9"/>' : ''}
    ${lab >= 2 ? '<path d="M877 167A69 69 0 0 1 1015 167Z" fill="#90eaf9" stroke="#46559c" stroke-width="8"/><path d="M938 105Q893 155 931 166H981Q968 111 938 105" fill="#4872af"/>' : ''}
    ${lab >= 3 ? '<g transform="translate(942 139) rotate(-42)"><rect width="111" height="31" y="-15" rx="8" fill="#ffe5aa"/><rect x="88" y="-24" width="29" height="48" rx="8" fill="#ed9560"/></g>' : ''}
    ${lab >= 4 ? '<path d="M753 80L811 38L872 65L915 27" fill="none" stroke="#fff7c5" stroke-width="4"/><g fill="#fff7bd"><circle cx="753" cy="80" r="8"/><circle cx="811" cy="38" r="8"/><circle cx="872" cy="65" r="8"/><circle cx="915" cy="27" r="8"/></g>' : ''}
    <path d="M0 388Q175 331 290 400H0 M690 400Q941 304 1100 342V400" fill="#164962"/>
    ${PLANET_SUBJECTS.map((subject, column) => {
      const count = Math.min(10, world[subject].mastered);
      return Array.from({ length: count }, (_, i) => {
        const x = 24 + column * 275 + i * 25;
        const y = 376 - Math.round(11 * Math.sin(i * .7));
        return `<g class="kp-spark" transform="translate(${x} ${y})">
          <circle r="17" fill="url(#kp-glow)"/>
          <path d="M0-10L3-3L8 0L3 3L0 10L-3 3L-8 0L-3-3Z" fill="#fff9b0"/>
        </g>`;
      }).join('');
    }).join('')}
    <g transform="translate(${centers[selected]} 0)"><path d="M-19 12H19L0 34Z" fill="#ffe08e" stroke="#fff7bc" stroke-width="3"/></g>
  </svg>`;
  art.innerHTML = svg;
  return art;
}
