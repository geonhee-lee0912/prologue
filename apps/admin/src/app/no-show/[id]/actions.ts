'use server';

import { revalidatePath } from 'next/cache';
import { AdminApiError, adminApi } from '@/lib/api';
import { requireSession } from '@/lib/require-session';

export interface DecideState {
  error?: string;
}

export async function decideNoShowAction(id: string, _prev: DecideState, formData: FormData): Promise<DecideState> {
  const decision = String(formData.get('decision') ?? '');
  const memo = String(formData.get('memo') ?? '').trim() || undefined;
  if (decision !== 'accept' && decision !== 'reject') return { error: '결정을 골라 주세요.' };

  const { accessToken } = await requireSession();
  try {
    await adminApi.decideNoShowAppeal(accessToken, id, { decision, memo });
  } catch (e) {
    if (e instanceof AdminApiError) return { error: e.message };
    return { error: '처리 중 오류가 발생했습니다. 잠시 후 다시 시도해주세요.' };
  }

  revalidatePath(`/no-show/${id}`);
  revalidatePath('/no-show');
  return {};
}
