import Link from 'next/link';
import { adminApi } from '@/lib/api';
import { requireSession } from '@/lib/require-session';
import { formatKst } from '@/lib/format';
import { DecideForm } from './decide-form';

const ATTENDANCE: Record<string, string> = {
  met: '만났어요',
  postponed: '약속을 미뤘어요',
  notMet: '만나지 못했어요',
  noShow: '상대가 나오지 않았어요',
  declined: '답하지 않을게요',
};
const DECISION = { accepted: '받아들임', rejected: '예정대로 멈춤' } as const;

/** 만남 소명 상세 — 알린 사람과 두 사람의 대화는 여기에도 없다 (무시·노쇼·기다림 설계 5.2) */
export default async function NoShowAppealPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { accessToken } = await requireSession();
  const appeal = await adminApi.getNoShowAppeal(accessToken, id);

  return (
    <main className="mx-auto max-w-3xl px-6 py-10">
      <header className="mb-6">
        <Link href="/no-show" className="text-sm text-zinc-500 hover:underline">
          ← 만남 소명 목록
        </Link>
        <h1 className="mt-2 text-2xl font-semibold text-brand-ink">만남 소명</h1>
        <p className="mt-1 text-sm text-zinc-500">
          안내 {formatKst(appeal.noticedAt)}
          {appeal.appealAt && ` · 사정 ${formatKst(appeal.appealAt)}`} ·{' '}
          <Link href={`/users/${appeal.userId}`} className="text-brand-accent hover:underline">
            보낸 사람
          </Link>
        </p>
      </header>

      <Section title="보낸 사정">
        <p className="whitespace-pre-wrap text-sm text-zinc-800">{appeal.appealText ?? '보관 기간이 지나 지웠거나, 보낸 사정이 없어요.'}</p>
        <p className="mt-2 text-xs text-zinc-400">건강 같은 민감한 말과 연락처는 가려서 저장합니다. 가려진 자리만 보고 받아들여도 됩니다.</p>
      </Section>

      <Section title="근거가 된 약속">
        <ul className="divide-y divide-zinc-100 text-sm">
          {appeal.appointments.map((a) => (
            <li key={a.when} className="flex flex-wrap gap-x-4 gap-y-1 py-2 text-zinc-800">
              <span>{formatKst(a.when)}</span>
              <span>본인 답: {a.myAttendance ? (ATTENDANCE[a.myAttendance] ?? a.myAttendance) : '없음'}</span>
              <span>{a.triedToChange ? '약속을 바꾸자고 한 적 있음' : '약속을 바꾸자고 한 적 없음'}</span>
            </li>
          ))}
          {appeal.appointments.length === 0 && <li className="py-2 text-zinc-400">남아 있는 약속이 없어요.</li>}
        </ul>
      </Section>

      <Section title="지난 안내">
        <ul className="text-sm text-zinc-800">
          {appeal.past.map((p) => (
            <li key={p.noticedAt} className="py-1">
              {formatKst(p.noticedAt)} · {p.appealed ? (p.decision ? DECISION[p.decision] : '읽는 중') : '사정을 보내지 않음'}
            </li>
          ))}
          {appeal.past.length === 0 && <li className="text-zinc-400">없음</li>}
        </ul>
      </Section>

      {appeal.decision ? (
        <Section title="결정">
          <p className="text-sm text-zinc-800">
            {DECISION[appeal.decision]}
            {appeal.decidedAt && ` · ${formatKst(appeal.decidedAt)}`}
          </p>
          {appeal.memo && <p className="mt-2 whitespace-pre-wrap text-sm text-zinc-700">{appeal.memo}</p>}
        </Section>
      ) : (
        appeal.appealAt && <DecideForm id={appeal.id} />
      )}
    </main>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mb-6 rounded-lg border border-zinc-200 bg-white p-4">
      <h2 className="mb-2 text-xs font-medium uppercase tracking-wide text-zinc-500">{title}</h2>
      {children}
    </section>
  );
}
