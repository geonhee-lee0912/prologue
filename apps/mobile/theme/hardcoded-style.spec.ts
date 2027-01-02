import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * 화면 스타일에 색·둥글기·간격 숫자를 직접 적지 않는다 (docs/agent/design-system.md).
 * theme/tokens.ts 의 이름(COLORS·RADIUS·SPACE·GUTTER)을 쓴다. 0~3 은 글자 맞춤용 미세 조정이라 허용한다.
 */
const root = join(__dirname, '..');

/** 디자인 시스템 밖의 모양 — 이유가 있는 것만 둔다 */
const EXEMPT: Record<string, string> = {
  'components/ds/': '디자인 시스템 부품 자체',
  'app/dev/': '개발용 화면',
  'components/DevPanel.tsx': '개발용 화면',
  'app/letter/': '편지 본문',
  'components/FirstLetterCard.tsx': '편지',
  'components/FirstIntroReadyCard.tsx': '편지',
  'components/IntroPostcard.tsx': '편지',
  'components/GalpiPostage.tsx': '편지 우표',
  'components/LetterAcceptance.tsx': '편지',
  'components/LetterPhotoGallery.tsx': '편지 사진',
  'components/LetterProfileOpening.tsx': '편지 프로필',
  'components/LetterTasteCorrection.tsx': '편지',
  'components/ProfileDisclosurePreview.tsx': '편지 모양 미리보기',
  'components/PersonProfile.tsx': '사진 위 보기 화면(사진 위 흰 글자·어두운 막)',
  'app/galpi/room.tsx': '갈피 방',
  'app/galpi/chat.tsx': '갈피 방',
  'components/RoomScene.tsx': '갈피 방',
  'components/GalpiProfileStory.tsx': '갈피 방',
  'components/GalpiMessageView.tsx': '갈피 방 말풍선',
  'components/MeetingFollowupCard.tsx': '갈피 방 카드',
  'components/MeetingAreaCheck.tsx': '갈피 방 카드',
  'components/EventCard.tsx': '갈피 방 카드',
  'components/FirstReplyNotice.tsx': '대화방 안 카드',
  'app/chat/[id].tsx': '대화방 말풍선',
  'components/ChatRoomLayout.tsx': '대화방',
  'components/ChatAnnouncement.tsx': '대화방 안내',
  'components/ProposalCard.tsx': '대화방 안 약속 카드',
  'components/HomeBanner.tsx': '홈 배너 그림',
  'components/SocialButton.tsx': '카카오·애플 정해진 색',
};

const COLOR = /['"]#[0-9A-Fa-f]{3,8}['"]|\brgba?\(/g;
const NUMBER = /\b(borderRadius|border(?:Top|Bottom)(?:Left|Right)Radius|padding|padding(?:Horizontal|Vertical|Top|Bottom|Start|End|Left|Right)|margin|margin(?:Horizontal|Vertical|Top|Bottom|Start|End|Left|Right)|gap|rowGap|columnGap)\s*:\s*-?(\d+)/g;

function files(dir: string): string[] {
  return readdirSync(dir).flatMap(name => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return files(path);
    return /\.tsx$/.test(name) && !/\.spec\./.test(name) ? [path] : [];
  });
}

function offenders() {
  const found: string[] = [];
  for (const path of [...files(join(root, 'app')), ...files(join(root, 'components'))]) {
    const name = relative(root, path).split('\\').join('/');
    if (Object.keys(EXEMPT).some(prefix => name.startsWith(prefix))) continue;
    readFileSync(path, 'utf8').split('\n').forEach((line, i) => {
      if (line.trim().startsWith('//') || line.trim().startsWith('*')) return;
      for (const m of line.matchAll(COLOR)) found.push(`${name}:${i + 1} 색 ${m[0]}`);
      for (const m of line.matchAll(NUMBER)) if (Number(m[2]) > 3) found.push(`${name}:${i + 1} ${m[1]}: ${m[2]}`);
    });
  }
  return found;
}

describe('화면 스타일 직접 값', () => {
  it('예외 밖 화면은 색 코드와 4 이상의 둥글기·간격 숫자를 직접 쓰지 않는다', () => {
    expect(offenders()).toEqual([]);
  });

  it('예외 목록의 파일은 실제로 있다', () => {
    for (const prefix of Object.keys(EXEMPT)) {
      const hit = [...files(join(root, 'app')), ...files(join(root, 'components'))]
        .some(path => relative(root, path).split('\\').join('/').startsWith(prefix));
      expect(hit, prefix).toBe(true);
    }
  });
});
