import { z } from "zod";

export const agentKindSchema = z.enum(["acp", "api"]);
export const providerSchema = z.enum([
  "codex",
  "claude",
  "gemini",
  "kimi",
  "openai-compatible",
  "anthropic",
  "gemini-compatible"
]);
export const configuredProviderKindSchema = z.enum(["acp", "api"]);
export const meetingStatusSchema = z.enum([
  "draft",
  "ready",
  "speaking",
  "reviewing",
  "paused",
  "completed",
  "failed"
]);
export const roundPhaseSchema = z.enum(["speak", "review"]);
export const resourceTypeSchema = z.enum(["file", "directory", "url", "text"]);
export const resourceStatusSchema = z.enum(["active", "deprecated"]);
export const voteValueSchema = z.enum(["agree", "dissent", "abstain"]);
export const annotationTargetSchema = z.enum(["broadcast", "speech", "claim"]);
export const claimCategorySchema = z.string().min(1);
export const claimStatusSchema = z.enum(["active", "merged", "resolved", "rejected"]);
export const judgementStanceSchema = z.enum(["agree", "dissent", "revise", "abstain"]);
export const runtimeEventTypeSchema = z.enum([
  "meeting.updated",
  "meeting.progress",
  "meeting.agent-output",
  "meeting.error",
  "meeting.finished"
]);

export const meetingAgentSchema = z.object({
  id: z.string(),
  meetingId: z.string(),
  providerConfigId: z.string().optional(),
  name: z.string().min(1),
  role: z.string().min(1),
  kind: agentKindSchema,
  provider: providerSchema,
  model: z.string().min(1),
  avatarColor: z.string().min(1),
  apiKey: z.string().optional(),
  baseUrl: z.string().optional(),
  systemPrompt: z.string().optional(),
  createdAt: z.string()
});

export const configuredProviderSchema = z.object({
  id: z.string(),
  name: z.string().min(1),
  kind: configuredProviderKindSchema,
  provider: providerSchema,
  model: z.string().min(1),
  baseUrl: z.string().optional(),
  apiKey: z.string().optional(),
  createdAt: z.string(),
  updatedAt: z.string()
});

export const meetingResourceSchema = z.object({
  id: z.string(),
  meetingId: z.string(),
  type: resourceTypeSchema,
  label: z.string().min(1),
  value: z.string().min(1),
  note: z.string().optional(),
  status: resourceStatusSchema,
  createdAt: z.string(),
  updatedAt: z.string()
});

export const meetingSchema = z.object({
  id: z.string(),
  title: z.string().min(1),
  topic: z.string().min(1),
  workspaceDirectory: z.string().optional(),
  totalRounds: z.number().int().min(1).max(12),
  currentRound: z.number().int().min(0),
  currentPhase: roundPhaseSchema.optional(),
  status: meetingStatusSchema,
  summary: z.string().optional(),
  createdAt: z.string(),
  updatedAt: z.string()
});

export const meetingRoundSchema = z.object({
  id: z.string(),
  meetingId: z.string(),
  roundIndex: z.number().int().min(1),
  phase: roundPhaseSchema,
  status: z.enum(["pending", "running", "completed", "failed"]),
  startedAt: z.string().optional(),
  completedAt: z.string().optional(),
  createdAt: z.string()
});

export const meetingSpeechSchema = z.object({
  id: z.string(),
  meetingId: z.string(),
  roundId: z.string(),
  roundIndex: z.number().int().min(1),
  phase: roundPhaseSchema,
  agentId: z.string(),
  content: z.string(),
  createdAt: z.string()
});

export const meetingVoteSchema = z.object({
  id: z.string(),
  meetingId: z.string(),
  roundId: z.string(),
  roundIndex: z.number().int().min(1),
  reviewerAgentId: z.string(),
  targetSpeechId: z.string(),
  value: voteValueSchema,
  comment: z.string().optional(),
  createdAt: z.string()
});

export const meetingAnnotationSchema = z.object({
  id: z.string(),
  meetingId: z.string(),
  roundId: z.string().optional(),
  roundIndex: z.number().int().min(1).optional(),
  targetType: annotationTargetSchema,
  targetSpeechId: z.string().optional(),
  targetClaimId: z.string().optional(),
  content: z.string().min(1),
  createdAt: z.string()
});

export const consensusItemSchema = z.object({
  id: z.string(),
  meetingId: z.string(),
  roundIndex: z.number().int().min(1),
  content: z.string().min(1),
  createdAt: z.string()
});

export const divergenceItemSchema = z.object({
  id: z.string(),
  meetingId: z.string(),
  roundIndex: z.number().int().min(1),
  content: z.string().min(1),
  resolved: z.boolean(),
  createdAt: z.string()
});

export const meetingClaimSchema = z.object({
  id: z.string(),
  meetingId: z.string(),
  roundId: z.string(),
  roundIndex: z.number().int().min(1),
  sourceSpeechId: z.string(),
  title: z.string().min(1),
  statement: z.string().min(1),
  category: claimCategorySchema.optional(),
  status: claimStatusSchema,
  mergedIntoClaimId: z.string().optional(),
  createdByAgentId: z.string(),
  createdAt: z.string()
});

export const claimJudgementSchema = z.object({
  id: z.string(),
  meetingId: z.string(),
  roundId: z.string(),
  roundIndex: z.number().int().min(1),
  reviewerAgentId: z.string(),
  claimId: z.string(),
  stance: judgementStanceSchema,
  confidence: z.number().min(0).max(1),
  rationale: z.string().min(1),
  revisedStatement: z.string().optional(),
  mergeIntoClaimId: z.string().optional(),
  createdAt: z.string()
});

export const roundConclusionSchema = z.object({
  id: z.string(),
  meetingId: z.string(),
  roundId: z.string(),
  roundIndex: z.number().int().min(1),
  summary: z.string().min(1),
  consensusClaimIds: z.array(z.string()),
  divergentClaimIds: z.array(z.string()),
  openQuestions: z.array(z.string()),
  nextFocus: z.array(z.string()),
  createdAt: z.string(),
  updatedAt: z.string()
});

export const finalConclusionReportSchema = z.object({
  id: z.string(),
  meetingId: z.string(),
  overview: z.string().min(1),
  consensus: z.array(z.string()),
  disagreements: z.array(z.string()),
  pendingDecisions: z.array(z.string()),
  recommendedPlan: z.string().min(1),
  decisionRationale: z.string().min(1),
  createdAt: z.string(),
  updatedAt: z.string()
});

export const appSettingsSchema = z.object({
  configuredProviders: z.array(configuredProviderSchema).default([]),
  defaultModels: z.record(z.string(), z.string()).default({}),
  providerApiKeys: z.record(z.string(), z.string()).default({}),
  exportDirectory: z.string().optional(),
  logDirectory: z.string().optional(),
  recentWorkspace: z.string().optional()
});

export const resourceSummarySchema = z.object({
  id: z.string(),
  type: resourceTypeSchema,
  label: z.string(),
  note: z.string().optional(),
  value: z.string()
});

export const claimSummarySchema = z.object({
  id: z.string(),
  roundIndex: z.number().int().min(1),
  title: z.string().min(1),
  statement: z.string().min(1),
  category: claimCategorySchema.optional(),
  status: claimStatusSchema,
  createdByAgentId: z.string()
});

export const sessionContextSchema = z.object({
  topic: z.string(),
  currentRound: z.number().int(),
  totalRounds: z.number().int(),
  remainingRounds: z.number().int(),
  phase: roundPhaseSchema,
  role: z.string(),
  consensus: z.array(z.string()),
  divergences: z.array(z.string()),
  openQuestions: z.array(z.string()).default([]),
  nextFocus: z.array(z.string()).default([]),
  resources: z.array(resourceSummarySchema),
  claims: z.array(claimSummarySchema).default([]),
  previousSpeeches: z.array(meetingSpeechSchema).optional(),
  roundConclusion: roundConclusionSchema
    .pick({
      roundIndex: true,
      summary: true,
      consensusClaimIds: true,
      divergentClaimIds: true,
      openQuestions: true,
      nextFocus: true
    })
    .optional(),
  hostAnnotations: z.array(z.string()).optional()
});

export const meetingDetailSchema = z.object({
  meeting: meetingSchema,
  agents: z.array(meetingAgentSchema),
  resources: z.array(meetingResourceSchema),
  rounds: z.array(meetingRoundSchema),
  speeches: z.array(meetingSpeechSchema),
  votes: z.array(meetingVoteSchema),
  annotations: z.array(meetingAnnotationSchema),
  consensus: z.array(consensusItemSchema),
  divergences: z.array(divergenceItemSchema),
  claims: z.array(meetingClaimSchema),
  judgements: z.array(claimJudgementSchema),
  roundConclusions: z.array(roundConclusionSchema),
  finalReport: finalConclusionReportSchema.optional()
});

export type AgentKind = z.infer<typeof agentKindSchema>;
export type Provider = z.infer<typeof providerSchema>;
export type MeetingStatus = z.infer<typeof meetingStatusSchema>;
export type RoundPhase = z.infer<typeof roundPhaseSchema>;
export type ResourceType = z.infer<typeof resourceTypeSchema>;
export type ResourceStatus = z.infer<typeof resourceStatusSchema>;
export type VoteValue = z.infer<typeof voteValueSchema>;
export type ClaimCategory = z.infer<typeof claimCategorySchema>;
export type ClaimStatus = z.infer<typeof claimStatusSchema>;
export type JudgementStance = z.infer<typeof judgementStanceSchema>;
export type Meeting = z.infer<typeof meetingSchema>;
export type MeetingAgent = z.infer<typeof meetingAgentSchema>;
export type ConfiguredProvider = z.infer<typeof configuredProviderSchema>;
export type MeetingResource = z.infer<typeof meetingResourceSchema>;
export type MeetingRound = z.infer<typeof meetingRoundSchema>;
export type MeetingSpeech = z.infer<typeof meetingSpeechSchema>;
export type MeetingVote = z.infer<typeof meetingVoteSchema>;
export type MeetingAnnotation = z.infer<typeof meetingAnnotationSchema>;
export type ConsensusItem = z.infer<typeof consensusItemSchema>;
export type DivergenceItem = z.infer<typeof divergenceItemSchema>;
export type MeetingClaim = z.infer<typeof meetingClaimSchema>;
export type ClaimJudgement = z.infer<typeof claimJudgementSchema>;
export type RoundConclusion = z.infer<typeof roundConclusionSchema>;
export type FinalConclusionReport = z.infer<typeof finalConclusionReportSchema>;
export type MeetingDetail = z.infer<typeof meetingDetailSchema>;
export type AppSettings = z.infer<typeof appSettingsSchema>;
export type ConfiguredProviderKind = z.infer<typeof configuredProviderKindSchema>;
export type SessionContext = z.infer<typeof sessionContextSchema>;
export type RuntimeEventType = z.infer<typeof runtimeEventTypeSchema>;
