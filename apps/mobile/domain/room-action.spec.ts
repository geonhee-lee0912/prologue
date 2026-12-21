import { findForbidden } from '@prologue/shared';
import { describe, expect, it } from 'vitest';
import { GALPI_FAILURE_TEXT } from './galpi-sync';
import { roomActionFailureText } from './room-action';

describe('대화방 동작이 서버에 닿지 못했을 때', () => {
  it('무엇을 못 했는지와 다시 누르라는 말', () => {
    expect(roomActionFailureText('end', 'failed')).toBe('대화를 끝내지 못했어요. 연결을 확인하고 다시 눌러 주세요.');
    expect(roomActionFailureText('faded', 'tooFast')).toBe('알리지 못했어요. 연결을 확인하고 다시 눌러 주세요.');
    expect(roomActionFailureText('leave', 'failed')).toBe('나가지 못했어요. 연결을 확인하고 다시 눌러 주세요.');
    expect(roomActionFailureText('report', 'failed')).toBe('신고를 보내지 못했어요. 연결을 확인하고 다시 눌러 주세요.');
  });

  it('로그인이 풀렸으면 로그인 안내', () => {
    expect(roomActionFailureText('end', 'login')).toBe(GALPI_FAILURE_TEXT.login);
  });

  it('금지 표현이 없다', () => {
    for (const action of ['end', 'faded', 'leave', 'report'] as const) expect(findForbidden(roomActionFailureText(action, 'failed'))).toEqual([]);
  });
});
