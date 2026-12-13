import { describe, expect, it } from 'vitest';
import { chooseProactiveTopic, validChoice, validSchedules } from './schedules';

/** 한국 날짜 2026-10-11 낮 */
const NOW = new Date('2026-10-11T03:00:00Z');
const day = (key: string) => new Date(`${key}T00:00:00Z`);

describe('모델이 읽은 일정 (에이전트 설계 10.3)', () => {
  it('맞는 일정은 날짜로 바꿔 남긴다', () => {
    expect(validSchedules([{ what: '면접', from: '2026-10-12', to: '2026-10-14' }], NOW)).toEqual([
      { what: '면접', dueFrom: day('2026-10-12'), dueTo: day('2026-10-14') },
    ]);
  });

  it('오늘까지 걸친 일정은 남긴다', () => {
    expect(validSchedules([{ what: '발표', from: '2026-10-10', to: '2026-10-11' }], NOW)).toHaveLength(1);
  });

  it('지난 범위·1년 넘은 날짜·from>to 는 버린다', () => {
    expect(
      validSchedules(
        [
          { what: '지난 일', from: '2026-10-01', to: '2026-10-10' },
          { what: '먼 일', from: '2027-10-12', to: '2027-10-13' },
          { what: '거꾸로', from: '2026-10-20', to: '2026-10-15' },
          { what: '없는 날', from: '2026-02-30', to: '2026-02-30' },
        ],
        NOW,
      ),
    ).toEqual([]);
  });

  it('비었거나 60자를 넘는 일정은 버린다', () => {
    expect(validSchedules([{ what: ' ', from: '2026-10-12', to: '2026-10-12' }], NOW)).toEqual([]);
    expect(validSchedules([{ what: '가'.repeat(61), from: '2026-10-12', to: '2026-10-12' }], NOW)).toEqual([]);
  });

  it('민감한 일정은 버린다', () => {
    expect(validSchedules([{ what: '우울증 상담', from: '2026-10-12', to: '2026-10-12' }], NOW)).toEqual([]);
  });

  it('연락처가 섞이면 가린 글로 남긴다', () => {
    expect(validSchedules([{ what: '010-1234-5678 로 예약 확인', from: '2026-10-12', to: '2026-10-12' }], NOW)[0]?.what).not.toContain('010');
  });
});

describe('모델이 낸 선택지 (에이전트 설계 8장)', () => {
  it('선택지는 수가 choice 일 때만, 2~4개, 20자 이하, 금지 표현 없이', () => {
    expect(validChoice(['산책', '영화'], 'choice')).not.toBeNull();
    expect(validChoice(['산책', '영화'], 'follow')).toBeNull();
    expect(validChoice(['산책'], 'choice')).toBeNull();
    expect(validChoice(['가', '나', '다', '라', '마'], 'choice')).toBeNull();
    expect(validChoice(['산책', '가'.repeat(21)], 'choice')).toBeNull();
    expect(validChoice(['산책', '운명 같은 영화'], 'choice')).toBeNull();
    expect(validChoice(['산책', '산책'], 'choice')).toBeNull();
    expect(validChoice(['산책', ' '], 'choice')).toBeNull();
    expect(validChoice(null, 'choice')).toBeNull();
  });

  it('민감정보 선택지는 버린다', () => {
    expect(validChoice(['괜찮아요', '우울증이 있어요'], 'choice')).toBeNull();
  });

  it('선택지 key 는 c1부터 붙는다', () => {
    expect(validChoice(['산책', '영화', '음악'], 'choice')).toEqual([
      { key: 'c1', label: '산책' },
      { key: 'c2', label: '영화' },
      { key: 'c3', label: '음악' },
    ]);
  });
});

describe('먼저 말 걸기의 소재 (에이전트 설계 10.2)', () => {
  const due = [
    { id: 's1', what: '면접', dueTo: day('2026-10-05') },
    { id: 's2', what: '발표', dueTo: day('2026-10-08') },
  ];

  it('소재는 실용 정보 빈칸이 먼저다', () => {
    expect(chooseProactiveTopic({ missingPractical: 2, dueSchedules: due, gaps: 3 })).toEqual({ kind: 'practical' });
  });

  it('날짜가 지난 일정이 다음이고, 가장 오래된 것부터', () => {
    expect(chooseProactiveTopic({ missingPractical: 0, dueSchedules: due, gaps: 3 })).toEqual({ kind: 'schedule', scheduleId: 's1', what: '면접' });
  });

  it('그다음은 얇은 장, 없으면 가벼운 이야기', () => {
    expect(chooseProactiveTopic({ missingPractical: 0, dueSchedules: [], gaps: 1 })).toEqual({ kind: 'thin_page' });
    expect(chooseProactiveTopic({ missingPractical: 0, dueSchedules: [], gaps: 0 })).toEqual({ kind: 'light' });
  });
});
