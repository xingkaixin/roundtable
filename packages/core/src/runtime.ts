import type { MeetingAgent } from "@roundtable/shared";
import { ACPAdapter } from "./adapters/acp-adapter.js";
import { APIAdapter } from "./adapters/api-adapter.js";
import { MockAdapter } from "./adapters/mock-adapter.js";
import { aggregateRoundClaims, buildFinalConclusionReport } from "./claim-aggregator.js";
import { buildSessionContext } from "./serialize.js";
import { parseReviewResponse, parseSpeakResponse } from "./review-parser.js";
import type { AgentAdapter, RuntimeHooks, SessionRepository } from "./types.js";

export class SessionOrchestrator {
  private adapters = new Map<string, AgentAdapter>();

  constructor(
    private readonly repository: SessionRepository,
    private readonly hooks: RuntimeHooks = {}
  ) {}

  async startMeeting(meetingId: string): Promise<void> {
    const detail = this.repository.getMeetingDetail(meetingId);
    await this.ensureAdapters(detail.meeting.id, detail.agents);
    this.repository.updateMeetingStatus(meetingId, "ready", detail.meeting.currentRound, detail.meeting.currentPhase);
    this.emitUpdated(meetingId);
  }

  async advanceMeeting(meetingId: string): Promise<void> {
    const detail = this.repository.getMeetingDetail(meetingId);
    await this.ensureAdapters(meetingId, detail.agents);

    const nextRoundIndex =
      detail.meeting.currentPhase === "review" || detail.meeting.currentRound === 0
        ? detail.meeting.currentRound + 1
        : detail.meeting.currentRound;

    if (nextRoundIndex > detail.meeting.totalRounds) {
      await this.finishMeeting(meetingId);
      return;
    }

    await this.runSpeakPhase(meetingId, nextRoundIndex);
    await this.runReviewPhase(meetingId, nextRoundIndex);

    const afterReview = this.repository.getMeetingDetail(meetingId);
    const activeClaims = afterReview.claims.filter((claim) => claim.status === "active");
    if (afterReview.meeting.currentRound >= afterReview.meeting.totalRounds || (afterReview.claims.length > 0 && activeClaims.length === 0)) {
      await this.finishMeeting(meetingId);
      return;
    }

    this.repository.updateMeetingStatus(meetingId, "ready", nextRoundIndex, "review");
    this.emitUpdated(meetingId);
  }

  pauseMeeting(meetingId: string): void {
    const detail = this.repository.getMeetingDetail(meetingId);
    this.repository.updateMeetingStatus(meetingId, "paused", detail.meeting.currentRound, detail.meeting.currentPhase);
    this.emitUpdated(meetingId);
  }

  async finishMeeting(meetingId: string): Promise<void> {
    const detail = this.repository.getMeetingDetail(meetingId);
    const latestConclusion = detail.roundConclusions.at(-1);
    const finalReport = buildFinalConclusionReport({
      meetingId,
      topic: detail.meeting.topic,
      claims: detail.claims,
      latestConclusion: latestConclusion
        ? {
            roundIndex: latestConclusion.roundIndex,
            summary: latestConclusion.summary,
            consensusClaimIds: latestConclusion.consensusClaimIds,
            divergentClaimIds: latestConclusion.divergentClaimIds,
            openQuestions: latestConclusion.openQuestions,
            nextFocus: latestConclusion.nextFocus
          }
        : undefined
    });
    this.repository.saveFinalReport(finalReport);
    const completedDetail = this.repository.getMeetingDetail(meetingId);
    const summary = buildSummary(completedDetail);
    this.repository.updateMeetingSummary(meetingId, summary);
    this.repository.updateMeetingStatus(
      meetingId,
      "completed",
      detail.meeting.totalRounds,
      detail.meeting.currentPhase ?? "review"
    );
    await this.disposeMeetingAdapters(meetingId);
    const completed = this.repository.getMeetingDetail(meetingId);
    this.hooks.onFinished?.(completed);
  }

  async disposeMeetingAdapters(meetingId: string): Promise<void> {
    const detail = this.repository.getMeetingDetail(meetingId);
    await Promise.all(
      detail.agents.map(async (agent) => {
        const adapter = this.adapters.get(agent.id);
        if (adapter) {
          await adapter.dispose();
          this.adapters.delete(agent.id);
        }
      })
    );
  }

  private async runSpeakPhase(meetingId: string, roundIndex: number): Promise<void> {
    const detail = this.repository.getMeetingDetail(meetingId);
    const round = this.repository.createRound(meetingId, roundIndex, "speak");
    this.repository.updateMeetingStatus(meetingId, "speaking", roundIndex, "speak");
    this.emitUpdated(meetingId);

    try {
      await Promise.all(detail.agents.map(async (agent) => {
        const adapter = this.adapters.get(agent.id);
        if (!adapter) {
          throw new Error(`缺少 agent adapter: ${agent.id}`);
        }

        const context = buildSessionContext({
          topic: detail.meeting.topic,
          currentRound: roundIndex,
          totalRounds: detail.meeting.totalRounds,
          phase: "speak",
          role: agent.role,
          resources: detail.resources,
          consensus: detail.claims.filter((claim) => claim.status === "resolved").map(formatClaim),
          divergences: detail.claims.filter((claim) => claim.status === "active").map(formatClaim),
          openQuestions: detail.roundConclusions.at(-1)?.openQuestions,
          nextFocus: detail.roundConclusions.at(-1)?.nextFocus,
          claims: detail.claims.filter((claim) => claim.status !== "merged"),
          roundConclusion: detail.roundConclusions.at(-1),
          hostAnnotations: detail.annotations.filter((item) => item.roundIndex === roundIndex)
        });

        this.hooks.onProgress?.({
          meetingId,
          roundIndex,
          phase: "speak",
          agentId: agent.id,
          status: "running"
        });

        const result = await adapter.prompt({
          meetingId,
          workspaceDirectory: detail.meeting.workspaceDirectory,
          agent,
          context,
          instruction:
            '请返回 JSON 对象，包含 speech 与 claims。speech 是你的完整发言；claims 是从发言中抽取的观点卡片数组，每项包含 title、statement、category。聚焦当前分歧、待决策项与主持人批注。'
        });
        const parsed = parseSpeakResponse(result.content);

        const speech = this.repository.addSpeech({
          meetingId,
          roundId: round.id,
          roundIndex,
          phase: "speak",
          agentId: agent.id,
          content: parsed.speech
        });
        const claims = this.repository.addClaims(meetingId, round.id, roundIndex, speech.id, agent.id, parsed.claims);

        this.hooks.onAgentOutput?.({
          meetingId,
          roundIndex,
          phase: "speak",
          agentId: agent.id,
          speech,
          claims,
          parseError: parsed.parseError
        });
        this.emitUpdated(meetingId);
      }));

      this.repository.completeRound(round.id, "completed");
    } catch (error) {
      this.repository.completeRound(round.id, "failed");
      this.repository.updateMeetingStatus(meetingId, "failed", roundIndex, "speak");
      this.hooks.onError?.({
        meetingId,
        phase: "speak",
        message: error instanceof Error ? error.message : "未知错误"
      });
      throw error;
    }
  }

  private async runReviewPhase(meetingId: string, roundIndex: number): Promise<void> {
    const detail = this.repository.getMeetingDetail(meetingId);
    const round = this.repository.createRound(meetingId, roundIndex, "review");
    this.repository.updateMeetingStatus(meetingId, "reviewing", roundIndex, "review");
    this.emitUpdated(meetingId);

    const previousSpeeches = detail.speeches.filter(
      (speech) => speech.roundIndex === roundIndex && speech.phase === "speak"
    );
    const roundClaims = detail.claims.filter((claim) => claim.roundIndex === roundIndex);

    try {
      for (const agent of detail.agents) {
        const adapter = this.adapters.get(agent.id);
        if (!adapter) {
          throw new Error(`缺少 agent adapter: ${agent.id}`);
        }

        const context = buildSessionContext({
          topic: detail.meeting.topic,
          currentRound: roundIndex,
          totalRounds: detail.meeting.totalRounds,
          phase: "review",
          role: agent.role,
          resources: detail.resources,
          consensus: detail.claims.filter((claim) => claim.status === "resolved").map(formatClaim),
          divergences: roundClaims.map(formatClaim),
          openQuestions: detail.roundConclusions.at(-1)?.openQuestions,
          nextFocus: detail.roundConclusions.at(-1)?.nextFocus,
          claims: roundClaims,
          previousSpeeches,
          roundConclusion: detail.roundConclusions.at(-1),
          hostAnnotations: detail.annotations.filter((item) => item.roundIndex === roundIndex)
        });

        const result = await adapter.prompt({
          meetingId,
          workspaceDirectory: detail.meeting.workspaceDirectory,
          agent,
          context,
          instruction:
            '请返回 JSON 对象，包含 reviewSummary 与 judgements。judgements 针对每条 claim 给出 claimId、stance（agree|dissent|revise|abstain）、confidence、rationale，可选 revisedStatement 与 mergeIntoClaimId。'
        });
        const parsed = parseReviewResponse(result.content, roundClaims);
        const judgements = this.repository.addClaimJudgements(meetingId, round.id, roundIndex, agent.id, parsed.judgements);

        this.hooks.onAgentOutput?.({
          meetingId,
          roundIndex,
          phase: "review",
          agentId: agent.id,
          reviewSummary: parsed.reviewSummary,
          judgements,
          parseError: parsed.parseError
        });
        this.emitUpdated(meetingId);
      }

      const reviewed = this.repository.getMeetingDetail(meetingId);
      const reviewJudgements = reviewed.judgements
        .filter((judgement) => judgement.roundIndex === roundIndex)
        .map((judgement) => ({
          claimId: judgement.claimId,
          stance: judgement.stance,
          confidence: judgement.confidence,
          rationale: judgement.rationale,
          revisedStatement: judgement.revisedStatement,
          mergeIntoClaimId: judgement.mergeIntoClaimId
        }));
      const aggregation = aggregateRoundClaims({
        roundIndex,
        claims: reviewed.claims.filter((claim) => claim.roundIndex === roundIndex),
        judgements: reviewJudgements,
        reviewerCount: detail.agents.length,
        annotations: reviewed.annotations.filter((annotation) => annotation.roundIndex === roundIndex)
      });
      this.repository.updateClaimStatuses(meetingId, aggregation.statusPatches);
      this.repository.saveRoundConclusion(meetingId, round.id, roundIndex, aggregation.conclusion);
      const refreshed = this.repository.getMeetingDetail(meetingId);
      this.repository.replaceConsensus(
        meetingId,
        roundIndex,
        refreshed.claims.filter((claim) => claim.status === "resolved").map(formatClaim)
      );
      this.repository.replaceDivergences(
        meetingId,
        roundIndex,
        refreshed.claims.filter((claim) => claim.status === "active").map(formatClaim)
      );
      this.repository.completeRound(round.id, "completed");
      this.repository.updateMeetingStatus(meetingId, "reviewing", roundIndex, "review");
      this.emitUpdated(meetingId);
    } catch (error) {
      this.repository.completeRound(round.id, "failed");
      this.repository.updateMeetingStatus(meetingId, "failed", roundIndex, "review");
      this.hooks.onError?.({
        meetingId,
        phase: "review",
        message: error instanceof Error ? error.message : "未知错误"
      });
      throw error;
    }
  }

  private async ensureAdapters(meetingId: string, agents: MeetingAgent[]): Promise<void> {
    const settings = this.repository.getSettings();
    await Promise.all(
      agents.map(async (agent) => {
        if (this.adapters.has(agent.id)) {
          return;
        }

        let adapter: AgentAdapter;
        if (process.env.ROUND_TABLE_USE_MOCK === "1") {
          adapter = new MockAdapter(agent.id);
        } else if (agent.kind === "acp") {
          adapter = new ACPAdapter(agent.id, agent.provider);
        } else {
          adapter = new APIAdapter(agent.id, { settings });
        }

        await adapter.prepare();
        this.adapters.set(agent.id, adapter);
      })
    );
  }

  private emitUpdated(meetingId: string): void {
    this.hooks.onUpdated?.(this.repository.getMeetingDetail(meetingId));
  }
}

export function buildSummary(detail: ReturnType<SessionRepository["getMeetingDetail"]>): string {
  const finalReport = detail.finalReport;
  const sections = [
    `# ${detail.meeting.title}`,
    "",
    `议题：${detail.meeting.topic}`,
    "",
    "## 总览",
    finalReport?.overview || "会议已完成，见下方结构化结论。",
    "",
    "## 共识",
    finalReport && finalReport.consensus.length > 0 ? finalReport.consensus.map((item) => `- ${item}`).join("\n") : "（暂无）",
    "",
    "## 分歧",
    finalReport && finalReport.disagreements.length > 0 ? finalReport.disagreements.map((item) => `- ${item}`).join("\n") : "（暂无）",
    "",
    "## 待决策",
    finalReport && finalReport.pendingDecisions.length > 0 ? finalReport.pendingDecisions.map((item) => `- ${item}`).join("\n") : "（暂无）",
    "",
    "## 建议方案",
    finalReport?.recommendedPlan || "（暂无）",
    "",
    "## 决策依据",
    finalReport?.decisionRationale || "（暂无）"
  ];

  return sections.join("\n");
}

function formatClaim(claim: { title: string; statement: string }): string {
  return `${claim.title}：${claim.statement}`;
}
