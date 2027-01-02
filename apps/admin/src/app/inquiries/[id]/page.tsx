import { INQUIRY_KINDS, suspensionReasonText } from '@prologue/shared';
import Link from 'next/link';
import { adminApi } from '@/lib/api';
import { requireSession } from '@/lib/require-session';
import { formatKst } from '@/lib/format';
import { AnswerForm } from './answer-form';

const STATUS: Record<string, string> = { pending: '가입하는 중', active: '활성', suspended: '정지', withdrawn: '탈퇴' };

/** 문의 상세 — 답은 운영자가 자기 이메일로 보낸다 (운영자 결정 2026-12-27) */
export default async function InquiryPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { accessToken } = await requireSession();
  const inquiry = await adminApi.getInquiry(accessToken, id);

  return (
    <main className="mx-auto max-w-3xl px-6 py-10">
      <header className="mb-6">
        <Link href="/inquiries" className="text-sm text-zinc-500 hover:underline">
          ← 문의 목록
        </Link>
        <h1 className="mt-2 text-2xl font-semibold text-brand-ink">{INQUIRY_KINDS[inquiry.kind]}</h1>
        <p className="mt-1 text-sm text-zinc-500">
          {formatKst(inquiry.createdAt)} ·{' '}
          <Link href={`/users/${inquiry.user.id}`} className="text-brand-accent hover:underline">
            보낸 사람
          </Link>{' '}
          · 계정 {STATUS[inquiry.user.status] ?? inquiry.user.status}
        </p>
      </header>

      {inquiry.user.status === 'suspended' && (
        <Section title="본인에게 보인 정지 사유">
          <p className="text-sm text-zinc-800">{suspensionReasonText(inquiry.user.suspensionReason)}</p>
        </Section>
      )}

      <Section title="문의 내용">
        <p className="whitespace-pre-wrap break-words text-sm text-zinc-800">{inquiry.body}</p>
        <p className="mt-2 text-xs text-zinc-400">건강 같은 민감한 말과 연락처는 가려서 저장합니다.</p>
      </Section>

      <Section title="답을 받을 이메일">
        <a href={`mailto:${inquiry.email}`} className="break-all text-sm text-brand-accent hover:underline">
          {inquiry.email}
        </a>
        <p className="mt-2 text-xs text-zinc-400">이 문의에 답할 때만 씁니다. 다른 회원의 이름, 신고가 있었는지, 신고한 내용은 답장에 적지 마세요.</p>
      </Section>

      {inquiry.answeredAt ? (
        <Section title="답함">
          <p className="text-sm text-zinc-800">{formatKst(inquiry.answeredAt)}</p>
          {inquiry.memo && <p className="mt-2 whitespace-pre-wrap text-sm text-zinc-700">{inquiry.memo}</p>}
        </Section>
      ) : (
        <AnswerForm id={inquiry.id} />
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
