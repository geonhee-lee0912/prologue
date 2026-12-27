import { INQUIRY_KINDS } from '@prologue/shared';
import Link from 'next/link';
import { adminApi, type InquiryStatus } from '@/lib/api';
import { requireSession } from '@/lib/require-session';
import { formatKst } from '@/lib/format';

const PAGE_SIZE = 20;
const LABELS: Record<InquiryStatus, string> = { waiting: '기다리는 문의', answered: '답함', all: '전체' };
const STATUSES = Object.keys(LABELS) as InquiryStatus[];

/** 문의 목록 — 기다리는 것부터, 오래된 순. 글과 이메일은 상세에서만 */
export default async function InquiriesPage({ searchParams }: { searchParams: Promise<{ status?: string; page?: string }> }) {
  const sp = await searchParams;
  const { accessToken } = await requireSession();
  const status = STATUSES.find((s) => s === sp.status) ?? 'waiting';
  const page = Math.max(1, Number(sp.page) || 1);
  const { items, total } = await adminApi.listInquiries(accessToken, { status, page, pageSize: PAGE_SIZE });
  const lastPage = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <main className="mx-auto max-w-5xl px-6 py-10">
      <header className="mb-8 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-brand-ink">문의</h1>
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
            href={`/inquiries?status=${s}`}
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
              <th className="px-4 py-3">종류</th>
              <th className="px-4 py-3">보낸 때</th>
              <th className="px-4 py-3">답</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100">
            {items.length === 0 && (
              <tr>
                <td colSpan={4} className="px-4 py-8 text-center text-zinc-400">
                  표시할 문의가 없어요.
                </td>
              </tr>
            )}
            {items.map((item) => (
              <tr key={item.id}>
                <td className="px-4 py-3 text-zinc-600">{INQUIRY_KINDS[item.kind]}</td>
                <td className="px-4 py-3 text-zinc-600">{formatKst(item.createdAt)}</td>
                <td className="px-4 py-3">{item.answeredAt ? `${formatKst(item.answeredAt)} 답함` : '기다리는 중'}</td>
                <td className="px-4 py-3 text-right">
                  <Link href={`/inquiries/${item.id}`} className="text-sm font-medium text-brand-accent hover:underline">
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
            <Link href={`/inquiries?status=${status}&page=${page - 1}`} className="rounded border border-zinc-300 bg-white px-3 py-1.5 text-zinc-700 hover:bg-zinc-50">
              이전
            </Link>
          )}
          <span className="px-3 py-1.5 text-zinc-500">
            {page} / {lastPage}
          </span>
          {page < lastPage && (
            <Link href={`/inquiries?status=${status}&page=${page + 1}`} className="rounded border border-zinc-300 bg-white px-3 py-1.5 text-zinc-700 hover:bg-zinc-50">
              다음
            </Link>
          )}
        </div>
      )}
    </main>
  );
}
