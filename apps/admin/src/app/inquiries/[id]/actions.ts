'use server';

import { revalidatePath } from 'next/cache';
import { AdminApiError, adminApi } from '@/lib/api';
import { requireSession } from '@/lib/require-session';

export interface AnswerState {
  error?: string;
}

export async function answerInquiryAction(id: string, _prev: AnswerState, formData: FormData): Promise<AnswerState> {
  const memo = String(formData.get('memo') ?? '').trim() || undefined;
  const { accessToken } = await requireSession();
  try {
    await adminApi.answerInquiry(accessToken, id, { memo });
  } catch (e) {
    if (e instanceof AdminApiError) return { error: e.message };
    return { error: '처리 중 오류가 발생했습니다. 잠시 후 다시 시도해주세요.' };
  }

  revalidatePath(`/inquiries/${id}`);
  revalidatePath('/inquiries');
  return {};
}
