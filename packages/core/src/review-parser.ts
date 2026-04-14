import { z } from "zod";
import type { MeetingClaim } from "@roundtable/shared";
import type { ParsedClaimDraft, ReviewParseResult, SpeakParseResult } from "./types.js";

const claimDraftSchema = z.object({
  title: z.string().min(1),
  statement: z.string().min(1),
  category: z.string().min(1).optional()
});

const speakResponseSchema = z.object({
  speech: z.string().min(1),
  claims: z.array(claimDraftSchema).default([])
});

const reviewResponseSchema = z.object({
  reviewSummary: z.string().min(1),
  judgements: z
    .array(
      z.object({
        claimId: z.string().min(1),
        stance: z.enum(["agree", "dissent", "revise", "abstain"]),
        confidence: z.number().min(0).max(1),
        rationale: z.string().min(1),
        revisedStatement: z.string().optional(),
        mergeIntoClaimId: z.string().optional()
      })
    )
    .default([])
});

function extractJsonBlock(content: string): string | null {
  const fenced = content.match(/```json\s*([\s\S]*?)```/i);
  if (fenced?.[1]) {
    return fenced[1].trim();
  }

  const plain = content.trim();
  if (plain.startsWith("{") || plain.startsWith("[")) {
    return plain;
  }

  return null;
}

function normalizeClaims(claims: ParsedClaimDraft[]): ParsedClaimDraft[] {
  return claims.filter((claim) => claim.title.trim() && claim.statement.trim());
}

export function parseSpeakResponse(content: string): SpeakParseResult {
  const jsonBlock = extractJsonBlock(content);
  if (!jsonBlock) {
    return {
      speech: content.trim(),
      claims: [],
      parseError: "未返回结构化 JSON"
    };
  }

  try {
    const parsed = speakResponseSchema.parse(JSON.parse(jsonBlock));
    return {
      speech: parsed.speech.trim(),
      claims: normalizeClaims(parsed.claims)
    };
  } catch {
    return {
      speech: content.trim(),
      claims: [],
      parseError: "结构化发言解析失败"
    };
  }
}

export function parseReviewResponse(content: string, claims: MeetingClaim[]): ReviewParseResult {
  const jsonBlock = extractJsonBlock(content);
  if (!jsonBlock) {
    return {
      judgements: [],
      reviewSummary: content.trim() || "未返回结构化评审。",
      parseError: "未返回结构化 JSON"
    };
  }

  try {
    const parsed = reviewResponseSchema.parse(JSON.parse(jsonBlock));
    const claimIds = new Set(claims.map((claim) => claim.id));
    return {
      judgements: parsed.judgements.filter((judgement) => claimIds.has(judgement.claimId)),
      reviewSummary: parsed.reviewSummary.trim()
    };
  } catch {
    return {
      judgements: [],
      reviewSummary: content.trim() || "结构化评审解析失败。",
      parseError: "结构化评审解析失败"
    };
  }
}
