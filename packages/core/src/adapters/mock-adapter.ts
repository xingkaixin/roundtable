import { serializeSessionContext } from "../serialize.js";
import type { AgentAdapter, AgentPromptInput, AgentPromptResult } from "../types.js";

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export class MockAdapter implements AgentAdapter {
  kind = "api" as const;

  constructor(public agentId: string) {}

  async prepare(): Promise<void> {}

  async prompt(input: AgentPromptInput): Promise<AgentPromptResult> {
    const startedAt = Date.now();
    await sleep(60);

    if (input.context.phase === "review") {
      const judgements = input.context.claims.map((claim, index) => ({
        claimId: claim.id,
        stance: index % 3 === 0 ? "agree" : index % 3 === 1 ? "revise" : "dissent",
        confidence: index % 3 === 0 ? 0.9 : 0.72,
        rationale: `${input.agent.name} 对观点「${claim.title}」的评审意见`,
        revisedStatement: index % 3 === 1 ? `${claim.statement}（补充执行细节）` : undefined
      }));
      const reviewPayload = {
        reviewSummary: `${input.agent.name} 已完成对本轮观点卡片的评审。`,
        judgements
      };
      return {
        content: JSON.stringify(reviewPayload, null, 2),
        durationMs: Date.now() - startedAt,
        rawOutput: JSON.stringify(reviewPayload)
      };
    }

    const prompt = serializeSessionContext(input.context, input.instruction);
    const focus = input.context.nextFocus[0] ?? input.context.divergences[0] ?? input.context.topic;
    const speakPayload = {
      speech: `${input.agent.name}（${input.agent.role}）基于当前议题给出的第 ${input.context.currentRound} 轮观点。\n\n重点：${focus}\n\n上下文摘要长度：${prompt.length}`,
      claims: [
        {
          title: `${input.agent.name} 的主张`,
          statement: `建议围绕“${focus}”形成可执行方案。`,
          category: "proposal"
        },
        {
          title: `${input.agent.name} 的风险提醒`,
          statement: `需要验证“${focus}”的约束与潜在代价。`,
          category: "risk"
        }
      ]
    };
    return {
      content: JSON.stringify(speakPayload, null, 2),
      durationMs: Date.now() - startedAt,
      rawOutput: prompt
    };
  }

  async dispose(): Promise<void> {}
}
