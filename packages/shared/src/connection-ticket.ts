/** 한 장씩 선택·예약하는 연결권. 산 연결권과 체험 연결권은 만료되지 않는다 (컨셉 v2 5장) */
export interface ConnectionTicket {
  id: string;
  /** free: 체험·보상으로 받은 연결권, regular: 산 연결권 */
  kind: 'free' | 'regular';
}
