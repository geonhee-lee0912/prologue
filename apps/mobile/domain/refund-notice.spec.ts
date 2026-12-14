import { describe, expect, it } from 'vitest';
import { refundNotice } from './refund-notice';

describe('결제 전 환불 안내 (컨셉 v2 5.7)', () => {
  it('연결권은 대화가 시작되면 환불할 수 없다는 것을 결제 전에 알린다', () => {
    const lines = refundNotice('ticket').join(' ');
    expect(lines).toContain('7일 안에 쓰지 않았으면 전액');
    expect(lines).toContain('대화가 시작되면 쓰인 것으로 보고');
  });

  it('3개월은 시작하지 않은 달을 돌려주고 쓴 달은 1개월 정가로 계산하는 예를 보인다', () => {
    const lines = refundNotice('membership3').join(' ');
    expect(lines).toContain('아직 시작하지 않은 달은 돌려드려요');
    expect(lines).toContain('1개월 정가 2번');
    expect(refundNotice('membership1').join(' ')).not.toContain('1개월 정가');
  });

  it('구독 안내는 우리 잘못일 때의 일할 환불과 무료분 제외를 함께 알린다', () => {
    for (const product of ['membership1', 'membership3'] as const) {
      const lines = refundNotice(product).join(' ');
      expect(lines).toContain('저희 잘못');
      expect(lines).toContain('무료 체험과 보상으로 받은 날');
    }
  });

  it('두 스토어 모두 환불 창구를 알린다', () => {
    for (const product of ['ticket', 'membership1', 'membership3', 'conditionCheck'] as const) {
      const lines = refundNotice(product).join(' ');
      expect(lines).toContain('App Store');
      expect(lines).toContain('Google Play');
    }
  });

  it('결혼중개를 떠올리게 하는 말과 금지 표현을 쓰지 않는다', () => {
    const all = (['ticket', 'membership1', 'membership3'] as const).flatMap(refundNotice).join(' ');
    for (const word of ['가입비', '성혼', '회차', '보장', '100%', '완벽']) expect(all).not.toContain(word);
  });
});
