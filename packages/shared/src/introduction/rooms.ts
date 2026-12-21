/**
 * 사람 대화방 계약 — 사람과의 대화 (docs/superpowers/specs/2026-12-21-사람과의-대화-design.md 6장)
 * 대화방 번호는 편지 번호다. 상대의 내부 ID·읽음·접속 상태·신고 내용·결과 이름은 어디에도 없다 (하드룰 6, AGENTS.md 10.2)
 */
import type { AppointmentDto } from './appointments';

/** me·them: 정중히 끝냄(누가) · faded: 내가 "끝났어요"를 알림 · closed: 그 밖(까닭은 알리지 않는다) */
export type RoomEndKindDto = 'me' | 'them' | 'faded' | 'closed';

export interface PersonMessageDto {
  id: string;
  from: 'me' | 'them';
  text: string;
  at: string;
  /** 내 메시지에만 — 앱이 보내는 중인 말풍선과 맞춘다 */
  clientId?: string;
  /** 없으면 글. proposal: 약속 카드, notice: "약속이 확정됐어요" 같은 안내 (약속과 만남 설계 7장) */
  kind?: 'proposal' | 'notice';
  /** 약속 카드·안내가 가리키는 약속 */
  appointmentId?: string;
}

export interface RoomDto {
  /** 편지 번호 */
  id: string;
  name: string;
  /** 끝나지 않은 대화만 */
  photoUrl: string | null;
  connectedAt: string;
  ended: { at: string; kind: RoomEndKindDto } | null;
  lastMessage: PersonMessageDto | null;
  /** 이 대화방의 약속 전부 — 이미 받은 카드의 상태가 바뀌어도 보이도록 통째로 */
  appointments: AppointmentDto[];
}

export interface RoomsDto {
  rooms: RoomDto[];
}

export interface RoomMessagesDto {
  messages: PersonMessageDto[];
  /** 대화방을 열어 둔 채 몇 초마다 받는 쪽도 상대가 끝낸 것을 알도록 — 대화방 목록의 ended 와 같다 */
  ended: RoomDto['ended'];
  appointments: AppointmentDto[];
}

/** 약속 보내기·답하기·취소의 결과 — 새로 생긴 메시지와 그 대화방의 약속 */
export interface AppointmentResultDto {
  messages: PersonMessageDto[];
  appointments: AppointmentDto[];
}

export interface SendPersonMessageInput {
  /** 앱이 만든 보낼 번호 — 다시 보내도 한 통만 남는다 */
  clientId: string;
  text: string;
}

export interface RoomReportInput {
  reportType: string;
  description?: string;
}

/** 정중히 끝냄을 상대에게 전하는 갈피의 말 (앱 conversation-end 에서 옮김) */
export const POLITE_END_NOTE = '이번 대화는 여기서 마무리하고 싶다는 말을 갈피에게 전해 왔어요. 누구의 잘못도 아니에요. 다음 소개는 갈피가 이어서 찾을게요.';
export const politeEndNoteFrom = (name: string) => `${name} 님이 ${POLITE_END_NOTE}`;

/** 초안 — 운영자 확인 전 */
export const PERSON_CHAT_COPY = {
  /** 잠금 화면에 데이트 앱이라는 티가 나지 않게 — 이름·본문 없음 */
  pushTitle: '프롤로그',
  pushBody: '새 메시지가 왔어요',
  /** "끝났어요" 알림을 받은 쪽·그 밖에 끝난 대화 — 까닭 없이 */
  closedNote: '대화가 끝났어요',
  leaveConfirm: '이 대화를 내 목록에서 지울까요? 다시 열 수 없어요.',
  /** 정중히 끝냄을 전하는 갈피 말의 알림 — 끝낸 사람의 이름이 잠금 화면에 보이지 않게 */
  endPushBody: '갈피가 전할 말이 있어요',
} as const;
