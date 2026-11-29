import { expect, it } from 'vitest';
import { useAppStore } from '../state/app-store';
import { emptyProfile } from './signup-profile';

it('종교 저장은 확정한 선택 동의가 있어야 하고 편지에는 표시하지 않는다', () => {
  const state = useAppStore.getState;
  state().loadScenario('firstRun');
  const profile = { ...emptyProfile, religion: { value: '불교', visible: true } };
  state().confirmSignupConsent(false);
  state().saveSignupProfile(profile);
  expect(state().signupProfile?.religion).toBeNull();
  state().saveSignupProfile(profile, '불교');
  expect(state().signupProfile?.religion).toEqual({ value: '불교', visible: false });
  expect(state().me.allowedConditions).not.toContain('종교 · 불교');
  state().saveReligionChoice('무교');
  expect(state().signupProfile?.religion).toEqual({ value: '무교', visible: false });
  state().saveReligionChoice(null);
  expect(state().signupProfile?.religion).toBeNull();
  state().loadScenario('firstRun');
  expect(state().chatConsent).toBe(false);
});
