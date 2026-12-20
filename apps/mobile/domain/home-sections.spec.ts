import { describe, expect, it } from 'vitest';
import { homeSections, initialHomeSection } from './home-sections';

describe('홈 칩 — 로그인 사용자에게는 소식을 숨긴다 (운영자 결정 2026-12-20)', () => {
  it('shows all three sections in preview', () => {
    expect(homeSections(false)).toEqual(['대화', '친구', '소식']);
  });
  it('hides 소식 for a logged-in user', () => {
    expect(homeSections(true)).toEqual(['대화', '친구']);
  });
  it('opens 소식 from the news param in preview', () => {
    expect(initialHomeSection('news', homeSections(false))).toBe('소식');
    expect(initialHomeSection('intro', homeSections(false))).toBe('소식');
  });
  it('falls back to 대화 when 소식 is hidden', () => {
    expect(initialHomeSection('news', homeSections(true))).toBe('대화');
  });
  it('opens 대화 without a param', () => {
    expect(initialHomeSection(undefined, homeSections(false))).toBe('대화');
  });
});
