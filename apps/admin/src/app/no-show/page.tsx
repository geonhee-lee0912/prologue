import Link from 'next/link';
import { adminApi, type NoShowAppealItem, type NoShowAppealStatus } from '@/lib/api';
import { requireSession } from '@/lib/require-session';
import { formatKst } from '@/lib/format';

const PAGE_SIZE = 20;
const LABELS: Record<NoShowAppealStatus, string> = { waiting: '기다리는 사정', decided: '결정함', all: '전체' };
const STATUSES = Object.keys(LABELS) as NoShowAppealStatus[];

/** 만남 소명 목록 — 기다리는 것부터, 오래된 순. 사정 글은 상세에서만 */
export default async function NoShowAppealsPage({ searchParams }: { searchParams: Promise<{ status?: string; page?: string }> }) {
  const sp = await searchParams;
  const { accessToken } = await requireSession();
  const status = STATUSES.find((s) => s === sp.status) ?? 'waiting';
  const page = Math.max(1, Number(sp.page) || 1);
  const { items, total } = await adminApi.listNoShowAppeals(accessToken, { status, page, pageSize: PAGE_SIZE });
  const lastPage = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <main className="mx-auto max-w-5xl px-6 py-10">
      <header className="mb-8 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-brand-ink">만남 소명</h1>
          <p className="mt-1 text-sm text-zinc-500">
            {LABELS[status]} {total}건
          </p>
        </div>
        <Link href="/dashboard" className="rounded-md border border-zinc-300 bg-white px-3 py-1.5 text-sm text-zinc-700 hover:bg-zinc-50">
          대시보드
        </Link>
      </header>

      <nav className="mb-6 flex gap-2 text-sm">
        {STATUSES.map((s) => (
          <Link
            key={s}
            href={`/no-show?status=${s}`}
            className={`rounded-full border px-3 py-1 ${
              status === s ? 'border-brand-ink bg-brand-ink text-white' : 'border-zinc-300 bg-white text-zinc-700 hover:bg-zinc-50'
            }`}
          >
            {LABELS[s]}
          </Link>
        ))}
      </nav>

      <div className="overflow-hidden rounded-lg border border-zinc-200 bg-white">
        <table className="w-full text-sm">
          <thead className="bg-zinc-50 text-left text-xs uppercase tracking-wide text-zinc-500">
            <tr>
              <th className="px-4 py-3">사정 보낸 때</th>
              <th className="px-4 py-3">안내한 때</th>
              <th className="px-4 py-3">결정</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100">
            {items.length === 0 && (
              <tr>
                <td colSpan={4} className="px-4 py-8 text-center text-zinc-400">
                  표시할 사정이 없어요.
                </td>
              </tr>
            )}
            {items.map((item) => (
              <tr key={item.id}>
                <td className="px-4 py-3 text-zinc-600">{item.appealAt && formatKst(item.appealAt)}</td>
                <td className="px-4 py-3 text-zinc-600">{formatKst(item.noticedAt)}</td>
                <td className="px-4 py-3">{decisionLabel(item)}</td>
                <td className="px-4 py-3 text-right">
                  <Link href={`/no-show/${item.id}`} className="text-sm font-medium text-brand-accent hover:underline">
                    읽기
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {lastPage > 1 && (
        <div className="mt-6 flex justify-center gap-2 text-sm">
          {page > 1 && (
            <Link href={`/no-show?status=${status}&page=${page - 1}`} className="rounded border border-zinc-300 bg-white px-3 py-1.5 text-zinc-700 hover:bg-zinc-50">
              이전
            </Link>
          )}
          <span className="px-3 py-1.5 text-zinc-500">
            {page} / {lastPage}
          </span>
          {page < lastPage && (
            <Link href={`/no-show?status=${status}&page=${page + 1}`} className="rounded border border-zinc-300 bg-white px-3 py-1.5 text-zinc-700 hover:bg-zinc-50">
              다음
            </Link>
          )}
        </div>
      )}
    </main>
  );
}

function decisionLabel(item: NoShowAppealItem): string {
  if (!item.decision) return '기다리는 중';
  return item.decision === 'accepted' ? '받아들임' : '예정대로 멈춤';
}
