import { BOOK_ORDER } from '../../core/progression/guardians';

export const TEAM_SIZE = 4;
export const series = Array.from({ length: Math.ceil(BOOK_ORDER.length / TEAM_SIZE) }, (_, i) =>
  BOOK_ORDER.slice(i * TEAM_SIZE, (i + 1) * TEAM_SIZE));

// 选人每侧只有七格，扩容时左右各留一格翻页。图鉴与选人保持同页。
export function seriesPage(count: number, selected: number) {
  const size = count <= 7 ? 7 : 5;
  const pages = Math.ceil(count / size);
  const page = selected < 0 || selected >= count ? 0 : Math.floor(selected / size);
  const start = page * size;
  return { start, end: Math.min(start + size, count), page, pages,
    previous: ((page + pages - 1) % pages) * size, next: ((page + 1) % pages) * size };
}
