/**
 * 평가 스크립트의 토큰·비용 집계 — 사람이 직접 돌리는 실제 호출(비용 승인 범위)에서 상한을 넘기 전에 멈춘다.
 * 가격은 GPT-6 Luna 의 공개 가격 정리(2026-12 기준, USD / 100만 토큰). OpenAI 가격 페이지에서 다시 확인한다
 */
const PRICE = { input: 0.1, cachedInput: 0.01, output: 0.5 };

export interface Usage {
  inputTokens: number;
  cachedInputTokens: number;
  outputTokens: number;
}

export class CostMeter {
  calls = 0;
  inputTokens = 0;
  cachedInputTokens = 0;
  outputTokens = 0;

  constructor(private readonly capUsd: number) {}

  add(usage: Usage): void {
    this.calls += 1;
    this.inputTokens += usage.inputTokens;
    this.cachedInputTokens += usage.cachedInputTokens;
    this.outputTokens += usage.outputTokens;
  }

  get usd(): number {
    const uncached = this.inputTokens - this.cachedInputTokens;
    return (uncached * PRICE.input + this.cachedInputTokens * PRICE.cachedInput + this.outputTokens * PRICE.output) / 1_000_000;
  }

  /** 상한을 넘었으면 true — 호출부가 멈춘다 */
  get over(): boolean {
    return this.usd >= this.capUsd;
  }

  summary(): string {
    const cacheRate = this.inputTokens ? Math.round((this.cachedInputTokens / this.inputTokens) * 100) : 0;
    const per = this.calls ? this.usd / this.calls : 0;
    return [
      `호출 ${this.calls}번 · 입력 ${this.inputTokens} 토큰(캐시 ${this.cachedInputTokens}, ${cacheRate}%) · 출력 ${this.outputTokens} 토큰`,
      `비용 약 $${this.usd.toFixed(4)} (호출당 $${per.toFixed(5)}) · 상한 $${this.capUsd}`,
    ].join('\n');
  }
}

export function costCap(): number {
  const cap = Number(process.env.EVAL_COST_CAP_USD ?? '1');
  return Number.isFinite(cap) && cap > 0 ? cap : 1;
}
