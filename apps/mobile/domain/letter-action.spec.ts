import { describe, expect, it } from 'vitest';
import { GALPI_FAILURE_TEXT } from './galpi-sync';
import { letterActionFailureText } from './letter-action';

describe('편지 동작 실패 안내', () => {
  it('동작마다 무엇을 못 했는지와 다시 누르는 법을 알린다', () => {
    expect(letterActionFailureText('pass', 'failed')).toBe('넘기지 못했어요. 연결을 확인하고 다시 눌러 주세요.');
    expect(letterActionFailureText('accept', 'failed')).toBe('수락하지 못했어요. 연결을 확인하고 다시 눌러 주세요.');
    expect(letterActionFailureText('share', 'tooFast')).toBe('공개 동의를 저장하지 못했어요. 연결을 확인하고 다시 눌러 주세요.');
    expect(letterActionFailureText('withdraw', 'failed')).toBe('그만두지 못했어요. 연결을 확인하고 다시 눌러 주세요.');
    expect(letterActionFailureText('story', 'failed')).toBe('이야기를 저장하지 못했어요. 연결을 확인하고 다시 눌러 주세요.');
  });

  it('로그인이 풀렸으면 다시 로그인하라고 알린다', () => {
    expect(letterActionFailureText('pass', 'login')).toBe(GALPI_FAILURE_TEXT.login);
  });
});
