'use client';

import { useActionState } from 'react';
import { useFormStatus } from 'react-dom';
import { decideNoShowAction, type DecideState } from './actions';

const initial: DecideState = {};

const OPTIONS = [
  { value: 'accept', title: '받아들임', desc: '소개를 멈추지 않습니다. 이 약속들은 다시 세지 않습니다.' },
  { value: 'reject', title: '예정대로 멈춤', desc: '새 소개를 30일 동안 멈춥니다. 이미 온 편지와 대화는 그대로입니다.' },
] as const;

export function DecideForm({ id }: { id: string }) {
  const [state, formAction] = useActionState(decideNoShowAction.bind(null, id), initial);

  return (
    <form action={formAction} className="rounded-lg border border-zinc-200 bg-white p-5">
      <h2 className="mb-2 text-sm font-medium text-brand-ink">결정</h2>
      <p className="mb-4 rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-800">확실하지 않으면 받아들입니다. 결정은 한 번만 할 수 있습니다.</p>

      <fieldset className="mb-4 space-y-2">
        {OPTIONS.map((option) => (
          <label key={option.value} className="flex cursor-pointer items-start gap-3 rounded border border-zinc-200 px-3 py-3 hover:bg-zinc-50">
            <input type="radio" name="decision" value={option.value} required className="mt-0.5 accent-brand-ink" />
            <span>
              <span className="block text-sm font-medium text-brand-ink">{option.title}</span>
              <span className="block text-xs text-zinc-500">{option.desc}</span>
            </span>
          </label>
        ))}
      </fieldset>

      <label htmlFor="memo" className="mb-1 block text-sm text-zinc-700">
        운영자 메모 (선택)
      </label>
      <textarea
        id="memo"
        name="memo"
        rows={3}
        maxLength={2000}
        className="mb-3 w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm focus:border-brand-ink focus:outline-none"
        placeholder="내부 기록용 메모. 사용자에게 노출되지 않습니다."
      />

      {state.error && <p className="mb-3 rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{state.error}</p>}
      <SubmitButton />
    </form>
  );
}

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className="rounded-md bg-brand-ink px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800 disabled:cursor-not-allowed disabled:bg-zinc-400"
    >
      {pending ? '처리 중…' : '결정하기'}
    </button>
  );
}
