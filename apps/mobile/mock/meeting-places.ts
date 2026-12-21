/** 장소 선택 흐름을 검토하기 위한 고정 예시 — 서버도 같은 목록으로 장소 번호를 확인한다 (공유 MEETING_PLACES) */
import { MEETING_PLACES } from '@prologue/shared';

export const meetingPlaces = MEETING_PLACES.map(p => ({ ...p }));
