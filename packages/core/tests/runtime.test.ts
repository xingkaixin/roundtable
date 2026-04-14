import { describe, expect, it } from "vitest";
import { performance } from "node:perf_hooks";
import type {
  AppSettings,
  ClaimJudgement,
  FinalConclusionReport,
  MeetingAnnotation,
  MeetingClaim,
  MeetingDetail,
  MeetingResource,
  MeetingRound,
  MeetingSpeech,
  MeetingStatus,
  RoundConclusion,
  RoundPhase
} from "@roundtable/shared";
import { SessionOrchestrator } from "../src/runtime";

class InMemoryRepository {
  detail: MeetingDetail;
  settings: AppSettings = {
    configuredProviders: [],
    defaultModels: {},
    providerApiKeys: {}
  };

  constructor() {
    const createdAt = new Date().toISOString();
    this.detail = {
      meeting: {
        id: "m1",
        title: "Test Meeting",
        topic: "How to build the product",
        totalRounds: 1,
        currentRound: 0,
        status: "draft",
        createdAt,
        updatedAt: createdAt
      },
      agents: [
        {
          id: "a1",
          meetingId: "m1",
          name: "Agent 1",
          role: "Architect",
          kind: "api",
          provider: "openai-compatible",
          model: "mock",
          avatarColor: "#123456",
          createdAt
        },
        {
          id: "a2",
          meetingId: "m1",
          name: "Agent 2",
          role: "Engineer",
          kind: "api",
          provider: "openai-compatible",
          model: "mock",
          avatarColor: "#654321",
          createdAt
        }
      ],
      resources: [],
      rounds: [],
      speeches: [],
      votes: [],
      annotations: [],
      consensus: [],
      divergences: [],
      claims: [],
      judgements: [],
      roundConclusions: []
    };
  }

  getMeetingDetail(): MeetingDetail {
    return structuredClone(this.detail);
  }

  updateMeetingStatus(meetingId: string, status: MeetingStatus, roundIndex: number, phase?: RoundPhase): void {
    this.detail.meeting.status = status;
    this.detail.meeting.currentRound = roundIndex;
    this.detail.meeting.currentPhase = phase;
  }

  createRound(meetingId: string, roundIndex: number, phase: RoundPhase): MeetingRound {
    const timestamp = new Date().toISOString();
    const round: MeetingRound = {
      id: `${phase}-${roundIndex}`,
      meetingId,
      roundIndex,
      phase,
      status: "running",
      createdAt: timestamp,
      startedAt: timestamp
    };
    this.detail.rounds.push(round);
    return round;
  }

  completeRound(roundId: string, status: "completed" | "failed"): void {
    const round = this.detail.rounds.find((item) => item.id === roundId);
    if (round) {
      round.status = status;
      round.completedAt = new Date().toISOString();
    }
  }

  addSpeech(input: Omit<MeetingSpeech, "id" | "createdAt">): MeetingSpeech {
    const speech: MeetingSpeech = {
      ...input,
      id: `speech-${this.detail.speeches.length + 1}`,
      createdAt: new Date().toISOString()
    };
    this.detail.speeches.push(speech);
    return speech;
  }

  addClaims(
    meetingId: string,
    roundId: string,
    roundIndex: number,
    sourceSpeechId: string,
    createdByAgentId: string,
    claims: Array<{ title: string; statement: string; category?: "proposal" | "risk" | "question" | "tradeoff" | "decision" }>
  ): MeetingClaim[] {
    const created = claims.map((claim, index) => ({
      id: `claim-${roundIndex}-${this.detail.claims.length + index + 1}`,
      meetingId,
      roundId,
      roundIndex,
      sourceSpeechId,
      title: claim.title,
      statement: claim.statement,
      category: claim.category,
      status: "active" as const,
      createdByAgentId,
      createdAt: new Date().toISOString()
    }));
    this.detail.claims.push(...created);
    return created;
  }

  addClaimJudgements(
    meetingId: string,
    roundId: string,
    roundIndex: number,
    reviewerAgentId: string,
    judgements: Array<{
      claimId: string;
      stance: "agree" | "dissent" | "revise" | "abstain";
      confidence: number;
      rationale: string;
      revisedStatement?: string;
      mergeIntoClaimId?: string;
    }>
  ): ClaimJudgement[] {
    const created = judgements.map((judgement, index) => ({
      id: `judgement-${roundIndex}-${this.detail.judgements.length + index + 1}`,
      meetingId,
      roundId,
      roundIndex,
      reviewerAgentId,
      claimId: judgement.claimId,
      stance: judgement.stance,
      confidence: judgement.confidence,
      rationale: judgement.rationale,
      revisedStatement: judgement.revisedStatement,
      mergeIntoClaimId: judgement.mergeIntoClaimId,
      createdAt: new Date().toISOString()
    }));
    this.detail.judgements.push(...created);
    return created;
  }

  addAnnotation(input: Omit<MeetingAnnotation, "id" | "createdAt">): MeetingAnnotation {
    const annotation: MeetingAnnotation = {
      ...input,
      id: `annotation-${this.detail.annotations.length + 1}`,
      createdAt: new Date().toISOString()
    };
    this.detail.annotations.push(annotation);
    return annotation;
  }

  saveRoundConclusion(
    meetingId: string,
    roundId: string,
    roundIndex: number,
    conclusion: {
      roundIndex: number;
      summary: string;
      consensusClaimIds: string[];
      divergentClaimIds: string[];
      openQuestions: string[];
      nextFocus: string[];
    }
  ): RoundConclusion {
    const created: RoundConclusion = {
      id: `round-conclusion-${this.detail.roundConclusions.length + 1}`,
      meetingId,
      roundId,
      roundIndex,
      summary: conclusion.summary,
      consensusClaimIds: conclusion.consensusClaimIds,
      divergentClaimIds: conclusion.divergentClaimIds,
      openQuestions: conclusion.openQuestions,
      nextFocus: conclusion.nextFocus,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
    this.detail.roundConclusions.push(created);
    return created;
  }

  updateClaimStatuses(
    meetingId: string,
    patches: Array<{ claimId: string; status: "active" | "merged" | "resolved" | "rejected"; mergedIntoClaimId?: string }>
  ): void {
    patches.forEach((patch) => {
      const claim = this.detail.claims.find((item) => item.id === patch.claimId);
      if (claim) {
        claim.status = patch.status;
        claim.mergedIntoClaimId = patch.mergedIntoClaimId;
      }
    });
  }

  saveFinalReport(input: Omit<FinalConclusionReport, "id" | "createdAt" | "updatedAt">): FinalConclusionReport {
    const report: FinalConclusionReport = {
      ...input,
      id: "final-report",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
    this.detail.finalReport = report;
    return report;
  }

  replaceConsensus(meetingId: string, roundIndex: number, items: string[]): void {
    this.detail.consensus = items.map((item, index) => ({
      id: `consensus-${index}`,
      meetingId,
      roundIndex,
      content: item,
      createdAt: new Date().toISOString()
    }));
  }

  replaceDivergences(meetingId: string, roundIndex: number, items: string[]): void {
    this.detail.divergences = items.map((item, index) => ({
      id: `divergence-${index}`,
      meetingId,
      roundIndex,
      content: item,
      resolved: false,
      createdAt: new Date().toISOString()
    }));
  }

  updateMeetingSummary(meetingId: string, summary: string): void {
    this.detail.meeting.summary = summary;
  }

  updateResourceStatus(meetingId: string, resourceId: string, status: MeetingResource["status"]): MeetingResource {
    const resource = this.detail.resources.find((item) => item.id === resourceId);
    if (!resource) {
      throw new Error("resource not found");
    }
    resource.status = status;
    return resource;
  }

  getSettings(): AppSettings {
    return this.settings;
  }
}

describe("SessionOrchestrator", () => {
  it("runs a complete meeting with structured claims and final report", async () => {
    process.env.ROUND_TABLE_USE_MOCK = "1";
    const repository = new InMemoryRepository();
    const orchestrator = new SessionOrchestrator(repository as never);

    await orchestrator.startMeeting("m1");
    await orchestrator.advanceMeeting("m1");

    const detail = repository.getMeetingDetail();
    expect(detail.speeches).toHaveLength(2);
    expect(detail.claims.length).toBeGreaterThan(0);
    expect(detail.judgements.length).toBeGreaterThan(0);
    expect(detail.roundConclusions).toHaveLength(1);
    expect(detail.finalReport?.consensus.length).toBeGreaterThan(0);
    expect(detail.meeting.status).toBe("completed");
    expect(detail.meeting.summary).toContain("## 建议方案");
  });

  it("runs speak phase in parallel", async () => {
    process.env.ROUND_TABLE_USE_MOCK = "1";
    const repository = new InMemoryRepository();
    const orchestrator = new SessionOrchestrator(repository as never);

    await orchestrator.startMeeting("m1");
    const startedAt = performance.now();
    await orchestrator.advanceMeeting("m1");
    const elapsedMs = performance.now() - startedAt;

    expect(elapsedMs).toBeLessThan(420);
  });
});
