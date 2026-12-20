/**
 * 내 서고 미리보기 — 시안 검토용 예시 기억(device-frame `/review/story`).
 * story-empty: 빈 서고 · story-filled: 요즘의 나 3·사람들 2 · story-remove: 같은 서고에서 첫 문장의 빼기 확인 창을 연 채로
 */
import type { GalpiMemoryDto } from '@prologue/shared';

const FILLED: GalpiMemoryDto[] = [
  { id: 'preview-now-1', page: 'now', pageTitle: '요즘의 나', text: '퇴근 뒤에는 혼자 동네를 걷는다' },
  { id: 'preview-now-2', page: 'now', pageTitle: '요즘의 나', text: '주말엔 카메라를 들고 나간다' },
  { id: 'preview-now-3', page: 'now', pageTitle: '요즘의 나', text: '요즘 일이 바빠 지쳐 있다' },
  { id: 'preview-people-1', page: 'people', pageTitle: '사람들', text: '친구들은 차분하다고 말한다' },
  { id: 'preview-people-2', page: 'people', pageTitle: '사람들', text: '오래된 친구 몇 명과 자주 본다' },
];

export const STORY_PREVIEWS = ['story-empty', 'story-filled', 'story-remove'] as const;

export function storyPreview(preview: string | null | undefined): GalpiMemoryDto[] | null {
  if (preview === 'story-empty') return [];
  if (preview === 'story-filled' || preview === 'story-remove') return FILLED.map(memory => ({ ...memory }));
  return null;
}
