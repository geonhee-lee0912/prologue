import { SUSPENSION_REASON_KEYS, SUSPENSION_REASONS } from '@prologue/shared';

/** 계정을 정지할 때 고르는 사유 — 고른 갈래의 문장이 정지된 본인에게 그대로 보인다 (운영자 결정 2026-12-27) */
export function SuspensionReasonField() {
  return (
    <fieldset className="space-y-2 rounded border border-zinc-200 bg-zinc-50 px-3 py-3">
      <legend className="px-1 text-sm font-medium text-brand-ink">정지 사유</legend>
      <p className="text-xs text-zinc-500">고른 문장이 정지된 본인에게 보입니다. 최근에 한 사람과만 이야기했다면 누가 신고했는지 짐작할 수 있으니 &quot;그 밖&quot;을 고르세요.</p>
      {SUSPENSION_REASON_KEYS.map((key) => (
        <label key={key} className="flex cursor-pointer items-start gap-3 text-sm">
          <input type="radio" name="suspensionReason" value={key} required className="mt-1 accent-brand-ink" />
          <span>
            <span className="text-brand-ink">{SUSPENSION_REASONS[key].label}</span>
            <span className="block text-xs text-zinc-500">{SUSPENSION_REASONS[key].text}</span>
          </span>
        </label>
      ))}
    </fieldset>
  );
}
