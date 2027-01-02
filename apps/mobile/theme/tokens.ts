import type { ViewStyle } from 'react-native';

/**
 * 디자인 토큰 — 흰 바탕 모노톤 (2026-10-11 결정, 앱 IA 10.6)
 * 화면은 먹과 회색으로 조용히 둔다. 색은 갈피, 갈피의 방, 상대 사진에서 나온다.
 * 화면에 쓰는 색은 코랄 표시(mark) 하나뿐이다.
 */
export const COLORS = {
  bg: '#FFFFFF',
  /** 회색 상자, 갈피·상대 말풍선, 칩, 입력줄. 상자 안의 칩·보조 버튼은 흰색 + 선 */
  fill: '#F5F5F5',
  /** 선·테두리, 사진·아바타 자리 */
  line: '#EBEBEB',
  /** 글자, 내 말풍선 */
  ink: '#191919',
  /** 먹 위의 글자 */
  onInk: '#FFFFFF',
  /** 콘텐츠 설명과 보조 문구에 쓰는 공통 그레이 */
  sub: '#5A5A5A',
  /** 갈피의 책갈피와 주 버튼에 쓰는 코랄 */
  mark: '#C8603C',
  onMark: '#FFFFFF',
  /** 되돌릴 수 없는 동작의 글자 */
  danger: '#C8372D',
  /** 체크·입력 칸 테두리처럼 선보다 한 단계 진한 회색 (디자인 시스템 2026-12-27) */
  lineStrong: '#D6D6D6',
  /** 입력 칸 안내 글자, 비활성 글자 */
  placeholder: '#A3A3A3',
  /** 약한 코랄 버튼의 바탕과 글자 */
  markWeak: 'rgba(200,96,60,0.10)',
  onMarkWeak: '#A84A2A',
  /** 위험 약한 버튼의 바탕 */
  dangerWeak: 'rgba(200,55,45,0.09)',
  /** 창 뒤 덮개 */
  dim: 'rgba(0,0,0,0.40)',
  /** 버튼을 누를 때 깔리는 덮개 */
  press: 'rgba(0,0,0,0.26)',
  /** 기본 블루 그레이 대화방 바탕 */
  chatBg: '#D6E1E7',
  /** 갈피 이름 옆 AI 표시 — 사람과 구분하는 파랑 */
  ai: '#225C91',
  aiWeak: '#E4F2FF',
  /** 서비스 소개에서 아직 보지 않은 장의 점 (운영자 선택 A, 2026-12-06) */
  indicatorIdle: '#DADADA',
  /** 갈피 프로필의 방 — 앱에서 유일하게 따뜻한 곳. 화면의 틀은 그대로, 방 안만 밤이 된다 (IA 3.6) */
  room: {
    wall: '#F1EBDF',
    floor: '#E4DACA',
    wood: '#C2B49E',
    nightWall: '#2E3530',
    nightFloor: '#262C28',
    lamp: '#F3C97A',
    /** 책등 — 갈피의 옷 색 (카디건 초록, 책갈피 코랄, 놋쇠, 구두 갈색) */
    spines: ['#5E7358', '#D7744C', '#C9A060', '#8A6A4F'],
  },
} as const;

/**
 * 둥글기 — 크기에 묶는다 (docs/agent/design-system.md).
 * xs 작은 버튼 · s 중간 버튼 · m 큰 버튼·입력 칸 · l 가장 큰 버튼·상자 · sheet 올라오는 창 · dialog 확인창 · pill 알약.
 * card·bubble·chip 은 편지·말풍선과 아직 옮기지 않은 화면이 쓴다.
 */
export const RADIUS = { tag: 4, xs: 8, s: 10, m: 14, l: 16, dialog: 24, sheet: 28, pill: 999, card: 16, bubble: 16, chip: 12 } as const;

/** 역할별 크기·줄높이·굵기. 사용 예시는 docs/agent/typography.md를 따른다. */
export const TYPE = {
  hero: { fontSize: 26, lineHeight: 36, fontWeight: '700' },
  title: { fontSize: 22, lineHeight: 30, fontWeight: '700' },
  heading: { fontSize: 18, lineHeight: 26, fontWeight: '600' },
  body: { fontSize: 16, lineHeight: 24, fontWeight: '400' },
  label: { fontSize: 16, lineHeight: 24, fontWeight: '600' },
  supporting: { fontSize: 14, lineHeight: 20, fontWeight: '400' },
  notice: { fontSize: 13, lineHeight: 18, fontWeight: '400' },
  action: { fontSize: 14, lineHeight: 20, fontWeight: '600' },
  caption: { fontSize: 12, lineHeight: 18, fontWeight: '400' },
  primaryButton: { fontSize: 16, lineHeight: 24, fontWeight: '700' },
} as const;

export const SPACE = { xs: 4, s: 8, m: 12, l: 16, lx: 20, xl: 24, xxl: 32 } as const;

/** 화면 좌우 여백 — 글·목록·입력 칸 24, 맨 아래 고정 버튼 20 (토스 TDS, 운영자 2026-12-27) */
export const GUTTER = { screen: 24, cta: 20 } as const;

/** 떠 있는 카드의 그림자 — Platform.select(SHADOW.card) 로 쓴다 */
type Shadow = { ios: ViewStyle; android: ViewStyle; web: ViewStyle };
export const SHADOW: Record<'card' | 'menu', Shadow> = {
  card: {
    ios: { shadowColor: '#191919', shadowOpacity: 0.12, shadowRadius: 9, shadowOffset: { width: 0, height: 2 } },
    android: { elevation: 6 },
    web: { boxShadow: '0 2px 14px rgba(25, 25, 25, 0.12)' },
  },
  menu: {
    ios: { shadowColor: '#000000', shadowOpacity: 0.12, shadowRadius: 16, shadowOffset: { width: 0, height: 4 } },
    android: { elevation: 6 },
    web: { boxShadow: '0 4px 20px rgba(0, 0, 0, 0.12)' },
  },
};
