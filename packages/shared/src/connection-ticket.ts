/** 한 장씩 선택·예약하는 연결권. 만료일은 지급 시 정해진다. */
export interface ConnectionTicket {
  id: string;
  kind: 'free' | 'regular' | 'special';
  expiresAt: string;
}
