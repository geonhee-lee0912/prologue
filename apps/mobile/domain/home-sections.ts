/**
 * 홈의 칩 — 대화·친구·소식. 소식(한 줄 질문·익명 답변·취향 카드)은 아직 앱 안의 예시라
 * 로그인한 사용자에게는 숨긴다 — 없는 사람들의 답이 진짜처럼 보이지 않게 (운영자 결정 2026-12-20)
 */
export type HomeSection = '대화' | '친구' | '소식';

export function homeSections(usesServer: boolean): readonly HomeSection[] {
  return usesServer ? ['대화', '친구'] : ['대화', '친구', '소식'];
}

/** 주소의 section 으로 처음 열 칩 — 숨긴 칩이면 대화 */
export function initialHomeSection(param: string | undefined, sections: readonly HomeSection[]): HomeSection {
  const wanted: HomeSection = param === 'news' || param === 'intro' ? '소식' : '대화';
  return sections.includes(wanted) ? wanted : '대화';
}
