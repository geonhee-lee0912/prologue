import { Asset } from 'expo-asset';
import { firstHomeIntroduction } from '../domain/fixtures';
import { emptyProfile, type SignupProfile } from '../domain/signup-profile';

export function previewProfilePhotos(): string[] {
  return [
    Asset.fromModule(require('../assets/onboarding/first-hello.png')).uri,
    Asset.fromModule(require('../assets/onboarding/after-the-meeting.png')).uri,
  ];
}

export function savedProfilePreview(firstHome = false): SignupProfile {
  return {
    ...emptyProfile,
    // 첫 홈 전용 한국 남성 예시. RibhavAgrawal, Pixabay Content License.
    // https://pixabay.com/illustrations/ai-generated-man-portrait-model-9389099/
    photos: firstHome ? [Asset.fromModule(require('./seojun-portrait.jpg')).uri] : previewProfilePhotos(),
    selfIntroduction: firstHome ? firstHomeIntroduction : '주말에는 동네 책방에 들러요. 함께 산책할 사람을 만나고 싶어요.',
    activity: '직장인', field: '서비스 기획', height: '172', area: '서울 마포구',
    mbti: 'INFP', relationshipPace: '만나는 사람에 따라 달라요',
    smoking: '비흡연', drinking: '가끔 마시는 편이에요', marriage: '미혼',
    details: { educationLevel: { value: '대학교', visible: true } },
    // 가입을 마친 사람답게 소개 기준도 채운다. 성별은 지금 예시 상대(남성 사진)와 맞춘다 — 여성 예시 사진이 생기면 바꾼다
    meetingAreas: ['서울 마포구'], longDistance: '상황에 따라 달라요', targetGender: '남성', anyAge: true,
  };
}

/** 공개 단계 비교용. 세 사진의 순서를 바꾸고 저장 전에 같은 자리에서 확인한다. */
export function photoDisclosurePreviewProfile(): SignupProfile {
  const draft = savedProfilePreview(true);
  return { ...draft, photos: [
    ...draft.photos,
    Asset.fromModule(require('./letter-art/doyun-forest.jpg')).uri,
    Asset.fromModule(require('./letter-art/doyun-bread.jpg')).uri,
  ] };
}
