/**
 * 약속과 만남 계약 — 약속과 만남 설계 (docs/superpowers/specs/2026-12-21-약속과-만남-design.md 6·7장)
 * 상대의 참석 답·소감·장소 후기는 어디에도 없다. 나의 참석 답만 myAttendance 로 (하드룰 2·6)
 */
import { POLICY } from '../policy';

export type AppointmentStatusDto = 'pending' | 'confirmed' | 'replaced' | 'cancelled' | 'declined';
export type AttendanceKey = 'met' | 'postponed' | 'notMet' | 'noShow' | 'declined';
export const ATTENDANCE_KEYS: readonly AttendanceKey[] = ['met', 'postponed', 'notMet', 'noShow', 'declined'];

export interface AppointmentDto {
  id: string;
  from: 'me' | 'them';
  when: string;
  place: string;
  address?: string;
  venueId?: string;
  status: AppointmentStatusDto;
  /** 답하는 약속 번호 */
  replyTo?: string;
  /** 바꾸려는 확정 약속 번호 */
  revisionOf?: string;
  myAttendance?: AttendanceKey;
}

export interface ProposeAppointmentInput {
  clientId: string;
  when: string;
  place: string;
  address?: string;
  venueId?: string;
  replyTo?: string;
  editOf?: string;
}

export interface DeclineAppointmentInput {
  clientId: string;
}

/** 예시 장소 — 네이버 검색 연결 전까지 (운영자 결정 12-21) */
export const MEETING_PLACES = [
  { venueId: 'center-coffee-seoulforest', place: '센터커피 서울숲점', address: '서울 성동구 서울숲2길 28-11', keywords: '성수 서울숲 카페 커피' },
  { venueId: 'onion-seongsu', place: '어니언 성수', address: '서울 성동구 아차산로9길 8', keywords: '성수역 카페 베이커리' },
  { venueId: 'seongsu-gamjatang', place: '소문난성수감자탕', address: '서울 성동구 연무장길 45', keywords: '성수역 식당 음식점 한식' },
] as const;

export function isMeetingVenueId(id: string): boolean {
  return MEETING_PLACES.some((p) => p.venueId === id);
}

/** 사용자에게 보이는 문구 — 질문 둘은 초안(운영자 확인), 나머지는 앱 기존 문장 */
export const MEETING_COPY = {
  askYesterday: '어제 잘 만나셨어요?',
  askDayBefore: '그저께 잘 만나셨어요?',
  attendanceLabels: { met: '만났어요', postponed: '약속을 미뤘어요', notMet: '만나지 못했어요', noShow: '상대가 나오지 않았어요', declined: '답하지 않을게요' } satisfies Record<AttendanceKey, string>,
  ack: {
    met: '직접 만나 보니 어땠어요? 편했던 점이나 아쉬웠던 점을 저에게만 들려주세요.',
    postponed: '알겠어요. 이번 만남 이야기는 여기까지 할게요.',
    notMet: '알겠어요. 이번 만남 이야기는 여기까지 할게요.',
    noShow: '기다리느라 많이 속상했겠어요. 알려 줘서 고마워요. 다음 소개에 잘 참고할게요.',
    declined: '알겠어요. 이 질문은 여기까지 할게요.',
  } satisfies Record<AttendanceKey, string>,
  cancelledNote: (place: string) => `${place} 약속이 취소됐어요`,
} as const;

// 한국은 서머타임이 없다 — UTC+9 로 날짜·시각을 읽는다
const KST_MS = 9 * 3_600_000;
const DAY_MS = 86_400_000;
const kstDay = (d: Date) => Math.floor((d.getTime() + KST_MS) / DAY_MS);
const kstHour = (d: Date) => new Date(d.getTime() + KST_MS).getUTCHours();

function clockLabel(date: Date, includePeriod = true): string {
  const k = new Date(date.getTime() + KST_MS);
  const h = k.getUTCHours();
  const m = k.getUTCMinutes();
  return `${includePeriod ? (h < 12 ? '오전' : '오후') + ' ' : ''}${h % 12 || 12}시${m > 0 ? ` ${m}분` : ''}`;
}

type Place = { when: string; place: string; address?: string };

/** 수락했을 때 대화 사이에 남는 안내 (앱 meetingAcceptanceText 와 같은 문장, 한국 시각) */
export function meetingAcceptanceText(next: Place, previous?: Place): string {
  if (!previous) return next.place + ' 약속이 확정됐어요';
  const before = new Date(previous.when);
  const after = new Date(next.when);
  const placeChanged = previous.place !== next.place || previous.address !== next.address;
  if (placeChanged) return +before === +after ? '약속 장소가 변경됐어요' : '약속 일정과 장소가 변경됐어요';
  if (kstDay(before) !== kstDay(after)) return '약속 일정이 변경됐어요';
  const periodChanged = (kstHour(before) < 12) !== (kstHour(after) < 12);
  const particle = new Date(after.getTime() + KST_MS).getUTCMinutes() === 0 ? '로' : '으로';
  return `약속 시간이 ${clockLabel(before)}에서 ${clockLabel(after, periodChanged)}${particle} 변경됐어요`;
}

/** 받은 제안에 "아직은" — 확정 약속의 변경 제안이면 원래 약속을 지킨다는 뜻 */
export function declineMeetingText(isRevision: boolean): string {
  return isRevision ? '원래 약속대로 만나요' : '조금 더 이야기하고 싶어요';
}

const DATE_LABEL = new Intl.DateTimeFormat('ko-KR', { month: 'long', day: 'numeric', weekday: 'short', timeZone: 'Asia/Seoul' });

/** 제안 카드의 글 — 대화 목록의 최근 말로 보인다 (앱 약속 제안 화면과 같은 모양) */
export function proposalSummary(isChange: boolean, when: string, place: string): string {
  return `${isChange ? '약속 변경 제안' : '약속 제안'} · ${DATE_LABEL.format(new Date(when))} · ${place}`;
}

/** 다음 날 참석 묻기 — 한국 날짜로 1·2일째, 한국 시각 10시 이후면 그 날째, 아니면 null */
export function attendanceAskDay(when: Date, now: Date): 1 | 2 | null {
  const diff = kstDay(now) - kstDay(when);
  if (now <= when || (diff !== 1 && diff !== 2) || kstHour(now) < POLICY.meeting.askFromKstHour) return null;
  return diff;
}

/** 참석 답을 받는 마지막 시각 — 이틀째가 끝날 때(한국 24시) */
export function attendanceAnswerUntil(when: Date): Date {
  return new Date((kstDay(when) + 3) * DAY_MS - KST_MS);
}
