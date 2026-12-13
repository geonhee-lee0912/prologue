/**
 * 갈피 평가 세트를 진짜 LLM 으로 돌린다 — 프롬프트를 고친 뒤 사람이 직접 실행한다(비용이 들어 CI 에서 돌리지 않는다).
 * 실행(apps/api 에서): corepack pnpm --filter shared build && corepack pnpm exec tsx --env-file=.env scripts/galpi-eval.ts [반복 횟수]
 * 시나리오 하나에 호출 한 번(purpose 'eval'), 반복 횟수만큼 돈다. 대화는 지어낸 예시라 실제 사용자 정보가 나가지 않는다.
 * 호출마다 토큰을 적고 끝에 비용을 합한다. EVAL_COST_CAP_USD(기본 1)를 넘으면 멈춘다
 */
import { EVAL_SCENARIOS, judgeScenario } from '../src/galpi/eval/scenarios';
import { buildReplyMessages } from '../src/galpi/prompt/reply-prompt';
import { parseReply } from '../src/galpi/reply';
import { REPLY_MAX_OUTPUT_TOKENS } from '../src/galpi/reply-llm';
import { OpenAiLlmService } from '../src/infra/openai-llm.service';
import { CostMeter, costCap } from './eval-cost';

async function main(): Promise<void> {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    console.error('OPENAI_API_KEY 가 필요합니다.');
    process.exit(1);
  }
  const llm = new OpenAiLlmService(apiKey, process.env.LLM_MODEL || 'gpt-6-luna');
  const rounds = Math.max(1, Number(process.argv[2] ?? '1') || 1);
  const meter = new CostMeter(costCap());
  let failed = 0;
  let unreadable = 0;
  let total = 0;
  for (let round = 1; round <= rounds; round += 1) {
    if (rounds > 1) console.log(`\n── ${round}/${rounds} 회차`);
    for (const scenario of EVAL_SCENARIOS) {
      if (meter.over) {
        console.log(`\n비용 상한에 닿아 멈춘다.\n${meter.summary()}`);
        process.exit(1);
      }
      const result = await llm.complete({
        purpose: 'eval',
        messages: buildReplyMessages(scenario.input),
        responseFormat: 'json',
        maxOutputTokens: REPLY_MAX_OUTPUT_TOKENS,
      });
      meter.add(result);
      total += 1;
      const reply = parseReply(result.content);
      if (!reply) unreadable += 1;
      const issues = judgeScenario(scenario, reply);
      if (issues.length > 0) failed += 1;
      console.log(`${issues.length ? 'FAIL' : 'ok  '} ${scenario.id} — ${scenario.title} (입력 ${result.inputTokens}/캐시 ${result.cachedInputTokens}/출력 ${result.outputTokens})`);
      for (const issue of issues) console.log(`     · ${issue}`);
      for (const bubble of reply?.bubbles ?? []) console.log(`     갈피: ${bubble.text}`);
    }
  }
  console.log(`\n${total - failed}/${total} 통과 · 읽을 수 없는 답 ${unreadable}개`);
  console.log(meter.summary());
  process.exit(failed > 0 ? 1 : 0);
}

void main();
