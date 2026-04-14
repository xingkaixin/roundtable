import { describe, expect, it } from "vitest";
import { aggregateRoundClaims } from "../src/claim-aggregator";

const claims = [
  {
    id: "c1",
    meetingId: "m1",
    roundId: "speak-1",
    roundIndex: 1,
    sourceSpeechId: "s1",
    title: "主张一",
    statement: "先抽取观点卡片",
    status: "active" as const,
    createdByAgentId: "a1",
    createdAt: new Date().toISOString()
  },
  {
    id: "c2",
    meetingId: "m1",
    roundId: "speak-1",
    roundIndex: 1,
    sourceSpeechId: "s2",
    title: "主张二",
    statement: "继续用整段发言做评审",
    status: "active" as const,
    createdByAgentId: "a2",
    createdAt: new Date().toISOString()
  }
];

describe("aggregateRoundClaims", () => {
  it("marks majority-agreed claims as resolved", () => {
    const aggregation = aggregateRoundClaims({
      roundIndex: 1,
      claims,
      reviewerCount: 2,
      judgements: [
        { claimId: "c1", stance: "agree", confidence: 0.9, rationale: "认可" },
        { claimId: "c1", stance: "agree", confidence: 0.88, rationale: "同意" }
      ]
    });

    expect(aggregation.conclusion.consensusClaimIds).toEqual(["c1"]);
    expect(aggregation.statusPatches.find((patch) => patch.claimId === "c1")?.status).toBe("resolved");
  });

  it("keeps dissenting claims active and surfaces open questions", () => {
    const aggregation = aggregateRoundClaims({
      roundIndex: 1,
      claims,
      reviewerCount: 2,
      judgements: [
        { claimId: "c2", stance: "dissent", confidence: 0.91, rationale: "缺少结论产物" },
        { claimId: "c2", stance: "revise", confidence: 0.8, rationale: "需要改写", revisedStatement: "按观点卡片评审" }
      ]
    });

    expect(aggregation.conclusion.divergentClaimIds).toEqual(["c2"]);
    expect(aggregation.conclusion.openQuestions[0]).toContain("主张二");
    expect(aggregation.statusPatches.find((patch) => patch.claimId === "c2")?.status).toBe("active");
  });

  it("merges claims when majority asks for merge", () => {
    const aggregation = aggregateRoundClaims({
      roundIndex: 1,
      claims,
      reviewerCount: 2,
      judgements: [
        { claimId: "c2", stance: "revise", confidence: 0.8, rationale: "重复", mergeIntoClaimId: "c1" },
        { claimId: "c2", stance: "revise", confidence: 0.82, rationale: "合并", mergeIntoClaimId: "c1" }
      ]
    });

    expect(aggregation.statusPatches.find((patch) => patch.claimId === "c2")).toEqual({
      claimId: "c2",
      status: "merged",
      mergedIntoClaimId: "c1"
    });
  });
});
