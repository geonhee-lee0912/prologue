import { describe, expect, it } from 'vitest';
import type { GalpiMemoryDto } from '@prologue/shared';
import { libraryTitle, shelfBooks, shelfSections, storyMode } from './story-shelf';

const TITLES = { now: '요즘의 나', people: '사람들', relationship: '바라는 관계', met: '만난 뒤 이야기' } as const;
let n = 0;
const memory = (page: keyof typeof TITLES, text: string): GalpiMemoryDto => ({ id: 'm' + ++n, page, pageTitle: TITLES[page], text });

describe('shelfSections — 서고의 장', () => {
  it('groups sentences by chapter in shelf order', () => {
    const sections = shelfSections([memory('people', '친구들은 차분하다고 말한다'), memory('now', '퇴근 뒤에는 걷는다'), memory('now', '주말엔 사진을 찍는다')]);
    expect(sections.map(s => s.title)).toEqual(['요즘의 나', '사람들', '바라는 관계']);
    expect(sections[0].memories.map(m => m.text)).toEqual(['퇴근 뒤에는 걷는다', '주말엔 사진을 찍는다']);
    expect(sections[2].memories).toEqual([]);
  });
  it('shows the met chapter only when it has sentences', () => {
    expect(shelfSections([])).toHaveLength(3);
    const sections = shelfSections([memory('met', '첫 만남이 편했다')]);
    expect(sections).toHaveLength(4);
    expect(sections[3].title).toBe('만난 뒤 이야기');
  });
  it('skips a chapter key the app does not know', () => {
    const odd = { id: 'x', page: 'secret', pageTitle: '비밀', text: '보이면 안 된다' } as unknown as GalpiMemoryDto;
    const sections = shelfSections([odd, memory('now', '걷는다')]);
    expect(sections).toHaveLength(3);
    expect(sections.flatMap(s => s.memories.map(m => m.id))).not.toContain('x');
  });
});

describe('shelfBooks — 갈피의 방 책장', () => {
  it('counts a book for each chapter with two or more sentences', () => {
    expect(shelfBooks([
      memory('now', 'a'), memory('now', 'b'),
      memory('people', 'c'),
      memory('relationship', 'd'), memory('relationship', 'e'), memory('relationship', 'f'),
    ])).toBe(2);
    expect(shelfBooks([])).toBe(0);
  });
});

describe('libraryTitle', () => {
  it("titles the library with the user's name", () => {
    expect(libraryTitle('지은')).toBe('지은 님의 서고');
    expect(libraryTitle('')).toBe('내 서고');
    expect(libraryTitle(null)).toBe('내 서고');
  });
});

describe('storyMode — 어느 서고를 그릴지', () => {
  it('waits while the login check is pending, so the old sample screen never flashes', () => {
    expect(storyMode(null, null)).toBe('checking');
  });
  it('shows the server shelf when logged in or memories are held', () => {
    expect(storyMode(true, null)).toBe('shelf');
    expect(storyMode(false, [])).toBe('shelf');
  });
  it('keeps the old sample screen when logged out', () => {
    expect(storyMode(false, null)).toBe('mock');
  });
});
