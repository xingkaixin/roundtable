import type { MeetingAnnotation, MeetingClaim } from "@roundtable/shared";
import type { FinalReportInput, ParsedJudgement, RoundAggregation } from "./types.js";

function unique(items: string[]): string[] {
  return [...new Set(items.filter((item) => item.trim()))];
}

export function aggregateRoundClaims(input: {
  roundIndex: number;
  claims: MeetingClaim[];
  judgements: ParsedJudgement[];
  reviewerCount: number;
  annotations?: MeetingAnnotation[];
}): RoundAggregation {
  const threshold = Math.ceil(input.reviewerCount / 2);
  const claimById = new Map(input.claims.map((claim) => [claim.id, claim]));
  const consensusClaimIds: string[] = [];
  const divergentClaimIds: string[] = [];
  const openQuestions: string[] = [];
  const nextFocus: string[] = [];
  const statusPatches: RoundAggregation["statusPatches"] = [];

  input.claims.forEach((claim) => {
    const claimJudgements = input.judgements.filter((judgement) => judgement.claimId === claim.id);
    const agreeCount = claimJudgements.filter((judgement) => judgement.stance === "agree").length;
    const dissenting = claimJudgements.filter((judgement) => judgement.stance === "dissent");
    const reviseCount = claimJudgements.filter((judgement) => judgement.stance === "revise").length;
    const mergeVotes = new Map<string, number>();

    claimJudgements.forEach((judgement) => {
      if (judgement.mergeIntoClaimId && judgement.mergeIntoClaimId !== claim.id && claimById.has(judgement.mergeIntoClaimId)) {
        mergeVotes.set(judgement.mergeIntoClaimId, (mergeVotes.get(judgement.mergeIntoClaimId) ?? 0) + 1);
      }
    });

    const dominantMerge = [...mergeVotes.entries()].sort((left, right) => right[1] - left[1])[0];
    if (dominantMerge && dominantMerge[1] >= threshold) {
      statusPatches.push({
        claimId: claim.id,
        status: "merged",
        mergedIntoClaimId: dominantMerge[0]
      });
      nextFocus.push(`${claim.title} 已归并到 ${claimById.get(dominantMerge[0])?.title ?? dominantMerge[0]}`);
      return;
    }

    const hasHighConfidenceDissent = dissenting.some((judgement) => judgement.confidence >= 0.7);
    if (agreeCount >= threshold && !hasHighConfidenceDissent && reviseCount < threshold) {
      consensusClaimIds.push(claim.id);
      statusPatches.push({
        claimId: claim.id,
        status: "resolved"
      });
      return;
    }

    if (dissenting.length > 0 || reviseCount >= threshold) {
      divergentClaimIds.push(claim.id);
      const reasons = unique([
        ...dissenting.map((judgement) => judgement.rationale),
        ...claimJudgements
          .filter((judgement) => judgement.stance === "revise" && judgement.revisedStatement)
          .map((judgement) => judgement.revisedStatement as string)
      ]);
      if (reasons.length > 0) {
        openQuestions.push(`${claim.title}：${reasons[0]}`);
      } else {
        openQuestions.push(`${claim.title}：需要进一步收敛表述与依据`);
      }
      nextFocus.push(claim.title);
      statusPatches.push({
        claimId: claim.id,
        status: "active"
      });
      return;
    }

    if (claimJudgements.length === 0) {
      statusPatches.push({
        claimId: claim.id,
        status: "active"
      });
      return;
    }

    statusPatches.push({
      claimId: claim.id,
      status: "active"
    });
  });

  input.annotations
    ?.filter((annotation) => annotation.targetType === "claim" && annotation.targetClaimId)
    .forEach((annotation) => {
      nextFocus.push(annotation.content);
      if (annotation.targetClaimId) {
        const claim = claimById.get(annotation.targetClaimId);
        if (claim) {
          openQuestions.push(`${claim.title}：${annotation.content}`);
        }
      }
    });

  const summaryParts = [
    consensusClaimIds.length > 0 ? `新增 ${consensusClaimIds.length} 条共识` : "",
    divergentClaimIds.length > 0 ? `保留 ${divergentClaimIds.length} 条分歧` : "",
    openQuestions.length > 0 ? `待决策 ${openQuestions.length} 项` : ""
  ].filter(Boolean);

  return {
    conclusion: {
      roundIndex: input.roundIndex,
      summary: summaryParts.join("，") || "本轮没有形成有效收敛，请继续补充观点与评审。",
      consensusClaimIds,
      divergentClaimIds,
      openQuestions: unique(openQuestions),
      nextFocus: unique(nextFocus)
    },
    statusPatches
  };
}

export function buildFinalConclusionReport(input: {
  meetingId: string;
  topic: string;
  claims: MeetingClaim[];
  latestConclusion?: RoundAggregation["conclusion"];
}): FinalReportInput {
  const activeClaims = input.claims.filter((claim) => claim.status !== "merged");
  const consensus = activeClaims.filter((claim) => claim.status === "resolved").map(formatClaim);
  const disagreements = activeClaims.filter((claim) => claim.status === "active").map(formatClaim);
  const pendingDecisions = input.latestConclusion?.openQuestions ?? [];
  const recommendedPlan =
    consensus.length > 0
      ? consensus.slice(0, 3).join("\n")
      : "继续围绕当前分歧补充证据，再进入下一轮评审。";

  return {
    meetingId: input.meetingId,
    overview: `围绕“${input.topic}”的讨论已完成，系统输出了共识、分歧与待决策项。`,
    consensus,
    disagreements,
    pendingDecisions,
    recommendedPlan,
    decisionRationale:
      input.latestConclusion?.summary ||
      (consensus.length > 0 ? "多数观点已经收敛为清晰方案。" : "当前仍需主持人介入推动收敛。")
  };
}

function formatClaim(claim: MeetingClaim): string {
  return `${claim.title}：${claim.statement}`;
}
