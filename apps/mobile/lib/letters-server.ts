/**
 * 편지 서버 연결 (소개 엔진과 편지 설계 6장) — 목록, 공개 허락, 내 이야기, 수락·넘기기, 차단, 소개 쉬기.
 * 로그인 토큰이 없으면 서버를 부르지 않는다(미리보기·로그인 전은 앱 안의 예시 편지로 돈다).
 * 이 파일의 함수는 throw 하지 않는다 — 실패는 이유로 돌려준다
 */
import type { IntroductionStandingDto, LetterAnswerInput, LetterDto, LettersDto, LetterStoryChangeInput } from '@prologue/shared';
import type { GalpiFailure } from '../domain/galpi-sync';
import { withPhotoBase } from '../domain/letters-server';
import { API_BASE_URL, api } from './api';
import { authStorage } from './auth-storage';
import { galpiFailure } from './galpi-server';

export type LetterServerResult<T> = { kind: 'ok'; value: T } | { kind: 'failed'; reason: GalpiFailure };

type Deps = {
  getAccessToken: () => Promise<string | null>;
  list: (token: string) => Promise<LettersDto>;
  share: (token: string, letterId: string) => Promise<LetterDto>;
  story: (token: string, letterId: string, storyId: string, change: LetterStoryChangeInput) => Promise<LetterDto>;
  answer: (token: string, letterId: string, input: LetterAnswerInput) => Promise<LetterDto>;
  block: (token: string, letterId: string) => Promise<LetterDto>;
  pause: (token: string, paused: boolean) => Promise<{ paused: boolean }>;
  appeal: (token: string, text: string) => Promise<IntroductionStandingDto>;
  lead: (token: string, on: boolean) => Promise<{ leadWithStory: boolean }>;
};

const live: Deps = {
  getAccessToken: () => authStorage.getAccessToken(),
  list: async token => {
    const value = await api.letters(token);
    return { ...value, letters: value.letters.map(dto => withPhotoBase(dto, API_BASE_URL)) };
  },
  share: async (token, id) => withPhotoBase(await api.letterShare(token, id), API_BASE_URL),
  story: async (token, id, storyId, change) => withPhotoBase(await api.letterStory(token, id, storyId, change), API_BASE_URL),
  answer: async (token, id, input) => withPhotoBase(await api.letterAnswer(token, id, input), API_BASE_URL),
  block: async (token, id) => withPhotoBase(await api.letterBlock(token, id), API_BASE_URL),
  pause: (token, paused) => api.lettersPause(token, paused),
  appeal: (token, text) => api.noShowAppeal(token, text),
  lead: (token, on) => api.leadWithStory(token, on),
};

async function call<T>(deps: Deps, run: (token: string) => Promise<T>): Promise<LetterServerResult<T>> {
  try {
    const token = await deps.getAccessToken();
    if (!token) return { kind: 'failed', reason: 'login' };
    return { kind: 'ok', value: await run(token) };
  } catch (error) {
    return { kind: 'failed', reason: galpiFailure(error) };
  }
}

export const fetchServerLetters = (deps: Deps = live) => call(deps, token => deps.list(token));
export const shareServerLetter = (letterId: string, deps: Deps = live) => call(deps, token => deps.share(token, letterId));
export const changeServerLetterStory = (letterId: string, storyId: string, change: LetterStoryChangeInput, deps: Deps = live) =>
  call(deps, token => deps.story(token, letterId, storyId, change));
export const answerServerLetter = (letterId: string, input: LetterAnswerInput, deps: Deps = live) =>
  call(deps, token => deps.answer(token, letterId, input));
export const blockServerLetter = (letterId: string, deps: Deps = live) => call(deps, token => deps.block(token, letterId));
export const pauseServerLetters = (paused: boolean, deps: Deps = live) => call(deps, token => deps.pause(token, paused));
export const appealServerNoShow = (text: string, deps: Deps = live) => call(deps, token => deps.appeal(token, text));
export const leadServerStory = (on: boolean, deps: Deps = live) => call(deps, token => deps.lead(token, on));
