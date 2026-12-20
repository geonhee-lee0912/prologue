/**
 * 내 서고 — 갈피가 기억하는 문장을 장별로 묶는다(앱 IA §7, 갈피 AI 엔진 3.3).
 * 장 순서는 서고의 순서, '만난 뒤 이야기'는 문장이 있을 때만. 앱이 모르는 장은 그리지 않는다.
 * 갈피의 방 책장에는 문장이 두 개 이상인 장마다 책이 한 권 꽂힌다(엔진 1단계 결정) (설계 2026-12-20 내 서고 화면)
 */
import { VISIBLE_WIKI_PAGES, WIKI_PAGE_TITLES, type GalpiMemoryDto, type VisibleWikiPage } from '@prologue/shared';

export type ShelfSection = { page: VisibleWikiPage; title: string; memories: GalpiMemoryDto[] };

const ALWAYS_SHOWN: readonly VisibleWikiPage[] = ['now', 'people', 'relationship'];
const BOOK_AT = 2;

export function shelfSections(memories: readonly GalpiMemoryDto[]): ShelfSection[] {
  return VISIBLE_WIKI_PAGES.flatMap(page => {
    const inPage = memories.filter(memory => memory.page === page);
    if (!inPage.length && !ALWAYS_SHOWN.includes(page)) return [];
    return [{ page, title: inPage[0]?.pageTitle || WIKI_PAGE_TITLES[page], memories: inPage }];
  });
}

export function shelfBooks(memories: readonly GalpiMemoryDto[]): number {
  return VISIBLE_WIKI_PAGES.filter(page => memories.filter(memory => memory.page === page).length >= BOOK_AT).length;
}

export function libraryTitle(name: string | null | undefined): string {
  return name ? name + ' 님의 서고' : '내 서고';
}

/**
 * 서고 화면이 그릴 것 — 로그인 확인 전(null)에는 아무것도 그리지 않아 옛 예시 화면이 잠깐 비치지 않게 한다.
 * 로그인했거나 기억을 가졌으면 서버의 서고, 로그인 전이면 옛 예시 화면
 */
export function storyMode(server: boolean | null, memories: readonly GalpiMemoryDto[] | null): 'checking' | 'shelf' | 'mock' {
  if (memories !== null || server === true) return 'shelf';
  return server === null ? 'checking' : 'mock';
}
