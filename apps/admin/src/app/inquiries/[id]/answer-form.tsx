'use client';

import { useActionState } from 'react';
import { answerInquiryAction, type AnswerState } from './actions';

const initial: AnswerState = {};

export function AnswerForm({ id }: { id: string }) {
  const [state, formAction, pending] = useActionState(answerInquiryAction.bind(null, id), initial);

  return (
    <form action={formAction} className="rounded-lg border border-zinc-200 bg-white p-5">
      <h2 className="mb-2 text-sm font-medium text-brand-ink">답한 뒤 표시하기</h2>
      <p className="mb-4 text-sm text-zinc-500">여기서는 답장이 나가지 않습니다. 위 이메일로 직접 답을 보낸 다음 눌러 주세요.</p>
      <label htmlFor="memo" className="mb-1 block text-sm text-zinc-700">
        운영자 메모 (선택)
      </label>
      <textarea
        id="memo"
        name="memo"
        rows={3}
        maxLength={1000}
        className="mb-3 w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm focus:border-brand-ink focus:outline-none"
        placeholder="내부 기록용 메모. 사용자에게 노출되지 않습니다."
      />
      {state.error && <p className="mb-3 rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{state.error}</p>}
      <button
        type="submit"
        disabled={pending}
        className="rounded-md bg-brand-ink px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800 disabled:cursor-not-allowed disabled:bg-zinc-400"
      >
        {pending ? '처리 중…' : '답했어요'}
      </button>
    </form>
  );
}
