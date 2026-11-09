import { Asset } from 'expo-asset';
import { emptyProfile, type SignupProfile } from '../domain/signup-profile';

export function savedProfilePreview(): SignupProfile {
  return {
    ...emptyProfile,
    photos: [Asset.fromModule(require('../assets/onboarding/first-hello.png')).uri],
    selfIntroduction: '주말에는 동네 책방에 들러요. 함께 산책할 사람을 만나고 싶어요.',
    activity: '직장인', field: '서비스 기획', height: '172', area: '서울 마포구',
    mbti: 'INFP', relationshipPace: '만나는 사람에 따라 달라요',
    smoking: '비흡연', drinking: '가끔 마시는 편이에요', marriage: '미혼',
    details: { educationLevel: { value: '대학교', visible: true } },
  };
}
