import { sessionReadFailure, type MyVerifications } from '../lib/api';

export type VerificationKind = 'identity' | 'face' | 'employment';
export type VerificationStatus = MyVerifications['employmentVerificationStatus'];
export type VerificationState =
  | { kind: 'loading' | 'guest' | 'expired' | 'error' }
  | { kind: 'loaded'; data: MyVerifications };

export const verificationLabels: Record<VerificationStatus, string> = {
  not_submitted: '미등록', pending: '확인 중', verified: '확인 완료', rejected: '재확인 필요',
};

export function verificationStatus(data: MyVerifications, kind: VerificationKind): VerificationStatus {
  if (kind === 'face') return data.faceMatchStatus;
  if (kind === 'employment') return data.employmentVerificationStatus;
  return data.identityVerified ? 'verified' : 'not_submitted';
}

export async function fetchVerificationState(
  readToken: () => Promise<string | null>,
  fetchData: (accessToken: string) => Promise<MyVerifications>,
): Promise<VerificationState> {
  try {
    const token = await readToken();
    if (!token) return { kind: 'guest' };
    const data = await fetchData(token);
    if (!data || typeof data.identityVerified !== 'boolean'
      || !Object.hasOwn(verificationLabels, data.faceMatchStatus) || !Object.hasOwn(verificationLabels, data.employmentVerificationStatus)) {
      return { kind: 'error' };
    }
    return { kind: 'loaded', data };
  } catch (error) {
    return { kind: sessionReadFailure(error) };
  }
}
