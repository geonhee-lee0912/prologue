/**
 * 소개 확인용 개발 도구 — dev DB 에만 (PROLOGUE_ENV=dev 가 아니면 멈춘다).
 *
 *   seed : 가상 회원 6명(여 3·남 3)을 만든다. 다시 돌리면 같은 가상 회원을 지우고 다시 만든다(편지도 함께 지워진다).
 *          본인인증·활동·갈피가 알게 됨·준비 끝 말·대표 사진(자리만)·만날 지역 서울·서고 문장.
 *          가상3(여)은 나이 범위가 맞는 상대가 없다 — 거르기가 도는지 보는 자리
 *   run  : 소개 회차를 지금 한 번 돌린다 (INTRODUCTIONS_OPEN=true 이어야 편지를 만든다)
 *
 * 실행: corepack pnpm --filter api exec tsx --env-file=.env scripts/dev-intro.ts seed|run
 * 출력에는 개수만 쓴다 — 식별자는 쓰지 않는다
 */
import 'reflect-metadata';
import { PrismaClient } from '@prisma/client';

/** 가상 회원 ID — 실행할 때 만든다 (순번만 다르다) */
const memberId = (i: number) => `00000000-0000-4000-8000-${String(990000000000 + i)}`;

interface Virtual {
  name: string;
  gender: 'male' | 'female';
  birthYear: number;
  targetAgeMin: number | null;
  targetAgeMax: number | null;
  claims: { page: 'now' | 'people' | 'relationship' | 'attraction'; text: string }[];
}

const MEMBERS: Virtual[] = [
  { name: '가상1', gender: 'female', birthYear: 1994, targetAgeMin: null, targetAgeMax: null, claims: [
    { page: 'now', text: '요즘 주말 아침마다 동네 빵집을 돌며 산책한다' },
    { page: 'relationship', text: '천천히 알아가며 서로의 하루를 묻는 관계를 바란다' },
    { page: 'attraction', text: '이야기를 끝까지 들어 주는 사람에게 마음이 간다' },
  ] },
  { name: '가상2', gender: 'female', birthYear: 1996, targetAgeMin: 28, targetAgeMax: 36, claims: [
    { page: 'now', text: '퇴근 뒤 필라테스를 다니며 몸을 쓰는 재미를 알아가고 있다' },
    { page: 'people', text: '친구들은 계획을 잘 세우는 사람이라고 말한다' },
    { page: 'attraction', text: '약속을 잘 지키는 사람에게 믿음이 간다' },
  ] },
  { name: '가상3', gender: 'female', birthYear: 1992, targetAgeMin: 40, targetAgeMax: 45, claims: [
    { page: 'now', text: '요즘 작은 화분을 키우는 데 빠져 있다' },
    { page: 'relationship', text: '대화가 편한 관계를 바란다' },
  ] },
  { name: '가상4', gender: 'male', birthYear: 1993, targetAgeMin: null, targetAgeMax: null, claims: [
    { page: 'now', text: '주말마다 한강을 따라 오래 걷는다' },
    { page: 'relationship', text: '서두르지 않고 천천히 가까워지는 관계를 바란다' },
    { page: 'attraction', text: '자기 이야기를 솔직하게 꺼내는 사람에게 끌린다' },
  ] },
  { name: '가상5', gender: 'male', birthYear: 1991, targetAgeMin: 27, targetAgeMax: 34, claims: [
    { page: 'now', text: '요즘 요리를 배우며 주말에 친구들을 불러 밥을 해 준다' },
    { page: 'people', text: '친구들은 잘 챙겨 주는 사람이라고 한다' },
  ] },
  { name: '가상6', gender: 'male', birthYear: 1990, targetAgeMin: null, targetAgeMax: null, claims: [
    { page: 'now', text: '사진 찍는 것을 좋아해 동네 골목을 자주 걷는다' },
    { page: 'relationship', text: '함께 있을 때 편한 사람을 만나고 싶다' },
  ] },
];

function guard(): void {
  if (process.env.PROLOGUE_ENV !== 'dev') {
    console.error('dev 환경(PROLOGUE_ENV=dev)에서만 돌린다');
    process.exit(1);
  }
}

async function seed(): Promise<void> {
  const prisma = new PrismaClient();
  try {
    const ids = MEMBERS.map((_, i) => memberId(i + 1));
    await prisma.user.deleteMany({ where: { id: { in: ids } } });
    const readyAt = new Date(Date.now() - 60 * 60 * 1000);
    for (const [i, m] of MEMBERS.entries()) {
      const id = ids[i];
      await prisma.user.create({
        data: {
          id,
          phoneHash: `dev-intro-${i + 1}`,
          loginProvider: 'phone',
          gender: m.gender,
          birthYear: m.birthYear,
          targetGender: m.gender === 'male' ? 'female' : 'male',
          region1: '서울',
          targetAgeMin: m.targetAgeMin,
          targetAgeMax: m.targetAgeMax,
          meetingAreas: ['서울'],
          status: 'active',
          membershipType: 'free',
          auth: { create: { identityVerified: true, identityVerifiedAt: readyAt, identityProvider: 'mock' } },
          profile: { create: { displayName: m.name, lifestyleTags: [], reviewStatus: 'approved' } },
          consents: { create: [{ consentType: 'sensitive_info', required: true, agreed: true, version: 'dev' }] },
          photos: { create: { photoType: 'main', storageKey: `dev-intro/${i + 1}/main.jpg`, isMain: true, reviewStatus: 'approved' } },
          galpiState: { create: { knownAt: readyAt } },
          galpiMessages: { create: { sender: 'galpi', content: '이제 소개할 준비가 됐어요.', quickReply: { type: 'intro_ready' }, createdAt: readyAt } },
          wikiClaims: { create: m.claims },
          profileFacts: { create: [{ key: 'smoking', value: 'no', source: 'self' }] },
        },
      });
    }
    console.log(`가상 회원 ${MEMBERS.length}명을 만들었다`);
  } finally {
    await prisma.$disconnect();
  }
}

async function run(): Promise<void> {
  /* eslint-disable @typescript-eslint/no-require-imports -- 빌드한 dist 를 읽어야 Nest 메타데이터가 있다 */
  const { NestFactory } = require('@nestjs/core');
  const { AppModule } = require('../dist/app.module');
  const { IntroductionService } = require('../dist/introduction/introduction.service');
  /* eslint-enable @typescript-eslint/no-require-imports */
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['warn', 'error'] });
  try {
    const sent: number = await app.get(IntroductionService).runOnce();
    console.log(`편지 ${sent}통`);
  } finally {
    await app.close();
  }
}

guard();
const command = process.argv[2];
(command === 'run' ? run() : command === 'seed' ? seed() : Promise.reject(new Error('seed 또는 run'))).catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
