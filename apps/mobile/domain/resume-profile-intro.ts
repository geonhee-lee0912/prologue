import { POLICY } from '@prologue/shared/policy';
import { sessionReadFailure, type ProfilePatch } from '../lib/api';
import { introductionLimit } from './signup-profile';

export function validResumeIntro(text: string) {
  return text.trim().length >= POLICY.profile.minIntroLength && text.length <= introductionLimit;
}

export async function saveResumeIntro(text: string, originalSession: string, readToken: () => Promise<string | null>,
  patch: (token: string, dto: ProfilePatch) => Promise<unknown>, signal: AbortSignal) {
  if (!validResumeIntro(text)) return 'invalid';
  try {
    if (await readToken() !== originalSession) return 'expired';
    if (signal.aborted) return 'error';
    await patch(originalSession, { intro: text.trim() });
    return 'saved';
  } catch (error) { return sessionReadFailure(error); }
}
