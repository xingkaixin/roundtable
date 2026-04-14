import type { MeetingAnnotation, MeetingClaim, MeetingResource, MeetingSpeech, RoundConclusion, SessionContext } from "@roundtable/shared";

export function buildSessionContext(input: {
  topic: string;
  currentRound: number;
  totalRounds: number;
  phase: "speak" | "review";
  role: string;
  resources: MeetingResource[];
  consensus: string[];
  divergences: string[];
  openQuestions?: string[];
  nextFocus?: string[];
  claims?: MeetingClaim[];
  previousSpeeches?: MeetingSpeech[];
  roundConclusion?: RoundConclusion;
  hostAnnotations?: MeetingAnnotation[];
}): SessionContext {
  return {
    topic: input.topic,
    currentRound: input.currentRound,
    totalRounds: input.totalRounds,
    remainingRounds: Math.max(input.totalRounds - input.currentRound, 0),
    phase: input.phase,
    role: input.role,
    consensus: input.consensus,
    divergences: input.divergences,
    openQuestions: input.openQuestions ?? [],
    nextFocus: input.nextFocus ?? [],
    resources: input.resources
      .filter((resource) => resource.status === "active")
      .map((resource) => ({
        id: resource.id,
        type: resource.type,
        label: resource.label,
        note: resource.note,
        value: resource.value
      })),
    claims: (input.claims ?? []).map((claim) => ({
      id: claim.id,
      roundIndex: claim.roundIndex,
      title: claim.title,
      statement: claim.statement,
      category: claim.category,
      status: claim.status,
      createdByAgentId: claim.createdByAgentId
    })),
    previousSpeeches: input.previousSpeeches,
    roundConclusion: input.roundConclusion
      ? {
          roundIndex: input.roundConclusion.roundIndex,
          summary: input.roundConclusion.summary,
          consensusClaimIds: input.roundConclusion.consensusClaimIds,
          divergentClaimIds: input.roundConclusion.divergentClaimIds,
          openQuestions: input.roundConclusion.openQuestions,
          nextFocus: input.roundConclusion.nextFocus
        }
      : undefined,
    hostAnnotations: input.hostAnnotations?.map((annotation) => annotation.content)
  };
}

export function serializeSessionContext(context: SessionContext, instruction: string): string {
  const lines = [
    "# 圆桌会议议事上下文",
    "",
    `**议题**：${context.topic}`,
    `**当前轮次**：第 ${context.currentRound} 轮 / 共 ${context.totalRounds} 轮`,
    `**当前阶段**：${context.phase === "speak" ? "发言轮" : "评审轮"}`,
    `**你的角色**：${context.role}`,
    "",
    "## 已达成共识",
    context.consensus.length > 0 ? context.consensus.map((item) => `- ${item}`).join("\n") : "（暂无）",
    "",
    "## 当前分歧点",
    context.divergences.length > 0 ? context.divergences.map((item) => `- ${item}`).join("\n") : "（暂无）",
    "",
    "## 待主持人决策",
    context.openQuestions.length > 0 ? context.openQuestions.map((item) => `- ${item}`).join("\n") : "（暂无）",
    "",
    "## 下一轮聚焦点",
    context.nextFocus.length > 0 ? context.nextFocus.map((item) => `- ${item}`).join("\n") : "（暂无）",
    "",
    "## 可用资源",
    context.resources.length > 0
      ? context.resources
          .map((resource) => {
            const suffix = resource.note ? `：${resource.note}` : "";
            return `- [${resource.type}] ${resource.label}${suffix} (${resource.value})`;
          })
          .join("\n")
      : "（无）",
    "",
    "## 当前观点卡片",
    context.claims.length > 0
      ? context.claims
          .map((claim) => `- [${claim.id}] ${claim.title}：${claim.statement}${claim.category ? ` (${claim.category})` : ""}`)
          .join("\n")
      : "（暂无）",
    "",
    "## 上一轮结论",
    context.roundConclusion
      ? [`- 第 ${context.roundConclusion.roundIndex} 轮结论：${context.roundConclusion.summary}`, ...(context.roundConclusion.nextFocus.map((item) => `- 聚焦：${item}`))]
          .join("\n")
      : "（暂无）",
    "",
    "## 主持人批注（本轮）",
    context.hostAnnotations && context.hostAnnotations.length > 0
      ? context.hostAnnotations.map((item) => `- ${item}`).join("\n")
      : "（无）"
  ];

  if (context.phase === "review" && context.previousSpeeches && context.previousSpeeches.length > 0) {
    lines.push(
      "",
      "## 上一轮发言内容",
      context.previousSpeeches.map((speech) => `### ${speech.agentId}\n${speech.content}`).join("\n\n")
    );
  }

  lines.push("", "---", "", "# 本次任务", "", instruction);
  return lines.join("\n");
}
