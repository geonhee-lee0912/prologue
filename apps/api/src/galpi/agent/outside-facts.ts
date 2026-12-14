import { Injectable } from '@nestjs/common';

/**
 * 갈피 바깥의 사실 — 구독·체험·힘든 순간(넘겨짐·무시·노쇼). 지금 서버에는 없고 앱의 모의 상태에만 있다.
 * 편지·구독을 서버로 옮기면(소개 단계·결제 작업) 이 자리에 붙인다. 갈피 쪽은 그때 바로 동작한다 (에이전트 설계 13.4)
 */
export interface OutsideFacts {
  /** 구독 중인가. null 은 모른다 — 무료 횟수는 무료로 보고, 구독 이야기는 꺼내지 않는다 */
  member: boolean | null;
  trialActive: boolean;
  lastHardMomentAt: Date | null;
}

export const OUTSIDE_FACTS = Symbol('OUTSIDE_FACTS');

export interface OutsideFactsSource {
  forUser(userId: string): Promise<OutsideFacts>;
}

/** 지금은 아무것도 모른다 */
@Injectable()
export class EmptyOutsideFacts implements OutsideFactsSource {
  async forUser(): Promise<OutsideFacts> {
    return { member: null, trialActive: false, lastHardMomentAt: null };
  }
}
