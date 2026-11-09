import { expect, it } from 'vitest';
import { useAppStore } from '../state/app-store';
import { emptyProfile } from './signup-profile';

it('종교 저장은 확정한 선택 동의가 있어야 하고 편지에는 표시하지 않는다', () => {
  const state = useAppStore.getState;
  state().loadScenario('firstRun');
  const profile = { ...emptyProfile, religion: { value: '불교', visible: true } };
  const consent = { chat: true, profileReligion: true };
  state().setDraftSensitiveConsent(consent);
  state().saveSignupProfile(profile);
  expect(state().signupProfile?.religion).toBeNull();
  state().setSensitiveConsent(consent);
  state().saveSignupProfile(profile);
  expect(state().signupProfile?.religion).toEqual({ value: '불교', visible: false });
  expect(state().me.allowedConditions).not.toContain('종교 · 불교');
  state().setSensitiveConsent({ chat: true, profileReligion: false });
  expect(state().signupProfile?.religion).toBeNull();
  state().loadScenario('firstRun');
  expect(state().draftSensitiveConsent.profileReligion).toBe(false);
});
