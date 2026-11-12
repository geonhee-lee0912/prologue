/**
 * 앱 상태 저장소 — mock 단계. domain/actions.ts 의 순수 함수를 감싼다.
 * 백엔드가 붙으면 서버 상태(react-query)와 나뉜다.
 */
import { create } from 'zustand';
import * as A from '../domain/actions';
import { consentToShare } from '../domain/letters';
import type { AppState } from '../domain/types';
import { activityLine, introductionFacts, letterDetails, religionOptions, type SignupProfile } from '../domain/signup-profile';
import { SCENARIOS, type ScenarioKey } from '../mock/scenarios';

let seq = 0;
function ctx(): A.Ctx {
  return { now: new Date(), newId: () => `local-${Date.now().toString(36)}-${(seq += 1)}` };
}

export interface AppStore extends AppState {
  chatConsent: boolean;
  confirmChatConsent: () => void;
  saveReligionChoice: (value: string | null) => void;
  resetSignupConsent: () => void;
  signupProfile: SignupProfile | null;
  saveSignupProfile: (profile: SignupProfile, confirmedReligion?: string | null) => void;
  scenario: ScenarioKey;
  loadScenario: (key: ScenarioKey) => void;
  beginSession: () => void;
  startFirstRun: () => void;
  sendToGalpi: (text: string, opts?: { skipped?: boolean }) => void;
  openGalpiChat: () => void;
  markGalpiRead: () => void;
  chooseLetterCandidate: (letterId: string, candidateId: string) => void;
  allowProfileSharing: (letterId: string) => void;
  simulateOtherSharing: (letterId: string) => void;
  markLetterOpened: (letterId: string) => void;
  answerLetter: (letterId: string, answer: 'accept' | 'pass', reason?: string) => void;
  simulateMutualAccept: (letterId: string) => void;
  markCelebrated: (connectionId: string) => void;
  sendToPerson: (connectionId: string, text: string) => void;
  markPersonRead: (connectionId: string) => void;
  endConnection: (connectionId: string) => void;
  windUp: () => void;
  pickTasteCard: (cardId: string, picked: 0 | 1) => void;
  answerLightIntro: (id: string, answer: 'accept' | 'pass', reason?: string) => void;
  removeChapter: (chapterId: string) => void;
  setSetting: (key: keyof AppState['settings'], value: boolean) => void;
}

const INITIAL: ScenarioKey = 'firstRun';

export const useAppStore = create<AppStore>()((set) => ({
  ...SCENARIOS[INITIAL](new Date()),
  scenario: INITIAL,
  signupProfile: null,
  chatConsent: false,
  confirmChatConsent: () => set({ chatConsent: true }),
  resetSignupConsent: () => set({ chatConsent: false }),
  saveReligionChoice: (value) => set((s) => {
    if (value !== null && !religionOptions.includes(value)) return s;
    if (!s.signupProfile) return s;
    const profile = { ...s.signupProfile, religion: value ? { value, visible: false } : null };
    return { signupProfile: profile, me: { ...s.me, allowedConditions: letterDetails(profile) } };
  }),
  saveSignupProfile: (input, confirmedReligion = null) => set((s) => {
    const religion = confirmedReligion && religionOptions.includes(confirmedReligion)
      ? { value: confirmedReligion, visible: false } : null;
    const profile = { ...input, selfIntroduction: input.selfIntroduction?.trim() ?? '', religion };
    return {
      signupProfile: profile,
      me: {
        ...s.me, area: profile.area, selfIntroduction: profile.selfIntroduction, badges: [], allowedConditions: letterDetails(profile),
        practical: [activityLine(profile), ...introductionFacts(profile)],
      },
    };
  }),
  loadScenario: (key) => set({ ...SCENARIOS[key](new Date()), scenario: key, signupProfile: null,
    chatConsent: false }),
  beginSession: () => set((s) => A.beginSession(s, ctx())),
  startFirstRun: () => set((s) => A.startFirstRun(s, ctx())),
  sendToGalpi: (text, opts) => set((s) => A.sendToGalpi(s, text, ctx(), opts)),
  openGalpiChat: () => set((s) => A.openGalpiChat(s, ctx())),
  markGalpiRead: () => set((s) => A.markGalpiRead(s, ctx())),
  chooseLetterCandidate: (letterId, candidateId) => set((s) => A.chooseLetterCandidate(s, letterId, candidateId)),
  allowProfileSharing: (id) => set(s => ({
    letters: s.letters.map(l => l.id === id ? consentToShare(l, 'me', new Date()) : l),
  })),
  simulateOtherSharing: (id) => {
    if (__DEV__) set(s => ({
      letters: s.letters.map(l => l.id === id ? consentToShare(l, 'other', new Date()) : l),
    }));
  },
  markLetterOpened: (letterId) => set((s) => ({
    letters: s.letters.map(letter => letter.id === letterId ? { ...letter, openedByMe: true } : letter),
  })),
  answerLetter: (letterId, answer, reason) => set((s) => A.answerLetter(s, letterId, answer, ctx(), reason)),
  simulateMutualAccept: (letterId) => set((s) => A.simulateMutualAccept(s, letterId, ctx())),
  markCelebrated: (connectionId) => set((s) => A.markCelebrated(s, connectionId)),
  sendToPerson: (connectionId, text) => set((s) => A.sendToPerson(s, connectionId, text, ctx())),
  markPersonRead: (connectionId) => set((s) => A.markPersonRead(s, connectionId, ctx())),
  endConnection: (connectionId) => set((s) => A.endConnection(s, connectionId)),
  windUp: () => set((s) => A.windUp(s)),
  pickTasteCard: (cardId, picked) => set((s) => A.pickTasteCard(s, cardId, picked)),
  answerLightIntro: (id, answer, reason) => set((s) => A.answerLightIntro(s, id, answer, ctx(), reason)),
  removeChapter: (chapterId) => set((s) => A.removeChapter(s, chapterId)),
  setSetting: (key, value) => set((s) => A.setSetting(s, key, value)),
}));
