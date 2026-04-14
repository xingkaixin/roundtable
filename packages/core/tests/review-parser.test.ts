import { describe, expect, it } from "vitest";
import { parseReviewResponse, parseSpeakResponse } from "../src/review-parser";

describe("parseSpeakResponse", () => {
  it("parses structured speech payload", () => {
    const result = parseSpeakResponse(
      JSON.stringify({
        speech: "完整发言",
        claims: [{ title: "主张", statement: "采用结构化观点卡片", category: "核心论点" }]
      })
    );

    expect(result.speech).toBe("完整发言");
    expect(result.claims).toHaveLength(1);
    expect(result.claims[0]?.category).toBe("核心论点");
    expect(result.parseError).toBeUndefined();
  });

  it("falls back when payload is invalid", () => {
    const result = parseSpeakResponse("plain text");

    expect(result.speech).toBe("plain text");
    expect(result.claims).toEqual([]);
    expect(result.parseError).toBeTruthy();
  });
});

describe("parseReviewResponse", () => {
  const claims = [
    {
      id: "c1",
      meetingId: "m1",
      roundId: "r1",
      roundIndex: 1,
      sourceSpeechId: "s1",
      title: "主张",
      statement: "采用结构化观点卡片",
      status: "active" as const,
      createdByAgentId: "a1",
      createdAt: new Date().toISOString()
    }
  ];

  it("filters out unknown claim ids", () => {
    const result = parseReviewResponse(
      JSON.stringify({
        reviewSummary: "完成评审",
        judgements: [
          { claimId: "c1", stance: "agree", confidence: 0.9, rationale: "合理" },
          { claimId: "missing", stance: "dissent", confidence: 0.8, rationale: "无效" }
        ]
      }),
      claims
    );

    expect(result.reviewSummary).toBe("完成评审");
    expect(result.judgements).toHaveLength(1);
    expect(result.judgements[0]?.claimId).toBe("c1");
  });

  it("returns empty judgements on invalid payload", () => {
    const result = parseReviewResponse("oops", claims);

    expect(result.judgements).toEqual([]);
    expect(result.parseError).toBeTruthy();
  });
});
