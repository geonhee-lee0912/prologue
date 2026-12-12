import { describe, expect, it } from 'vitest';
import { noticePresentation } from './announcement-display';
import { announcementDraft, moveAnnouncement, roomAnnouncements } from './chat-announcements';

describe('운영 공지 편집과 실제 대화방 표시', () => {
  const first = { id: 'first', message: '  소식에서 질문을 골라보세요. ' };
  const second = { id: 'second', message: '소개는 설정에서 쉴 수 있어요.' };

  it('빈 본문은 적용할 수 없고 모든 운영 공지를 내린 경우에는 빈 목록을 저장한다', () => {
    expect(announcementDraft([first, { id: 'blank', message: ' \n ' }])).toBeNull();
    expect(announcementDraft([])).toEqual([]);
    expect(announcementDraft([first])).toEqual([{ ...first, message: first.message.trim() }]);
  });

  it('원래 목록을 건드리지 않고 순서를 반영하며 고정 시스템 공지는 첫 장을 유지한다', () => {
    const original = [first, second];
    const reordered = moveAnnouncement(original, 'second', -1);
    expect(original.map(n => n.id)).toEqual(['first', 'second']);
    expect(moveAnnouncement(original, 'missing', -1)).toBe(original);
    expect(moveAnnouncement(original, 'first', -1)).toBe(original);
    expect(roomAnnouncements(reordered, 'trial', null).map(n => n.id)).toEqual(['trial-before', 'second', 'first']);
    expect(roomAnnouncements(reordered, 'trial', Date.now()).map(n => n.id)).toEqual(['trial-active', 'second', 'first']);
    expect(roomAnnouncements(reordered, 'expired', 1).map(n => n.id)).toEqual(['trial-ended', 'second', 'first']);
    expect(roomAnnouncements(reordered, 'member', null)).toEqual([second, first]);
    expect(roomAnnouncements([], 'member', null)).toHaveLength(0);
    // 첫 인사에 답하기 전에는 체험 시작 안내가 없다
    expect(roomAnnouncements(reordered, 'trial', null, false, false).map(n => n.id)).toEqual(['second', 'first']);
  });
});

describe('갈피 대화방 공지 표시', () => {
  const saved = { collapsed: true, seenIds: ['trial-before', 'news'] };
  it('첫 방문에도 한 줄로 접고 첫 공지를 보여준다', () => {
    expect(noticePresentation(['trial-before', 'news'], null)).toEqual({ collapsed: true, initialPage: 0 });
  });
  it('기존 공지는 순서가 바뀌거나 일부가 내려가도 접힌 상태로 열린다', () => {
    expect(noticePresentation(['news', 'trial-before'], saved).collapsed).toBe(true);
    expect(noticePresentation(['news'], saved).collapsed).toBe(true);
  });
  it('새 공지가 오면 접힌 줄이 그 공지를 가리킨다', () => {
    const ids = ['news', 'trial-active'];
    expect(noticePresentation(ids, saved)).toEqual({ collapsed: true, initialPage: 1 });
  });
  it('직접 펼쳤으면 다음 방문에도 본문을 보여준다', () => {
    expect(noticePresentation(['news'], { ...saved, collapsed: false }).collapsed).toBe(false);
  });
});
