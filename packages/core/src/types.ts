import type {
  AppSettings,
  MeetingAgent,
  MeetingAnnotation,
  MeetingClaim,
  ClaimCategory,
  ClaimJudgement,
  MeetingDetail,
  MeetingResource,
  MeetingRound,
  MeetingSpeech,
  MeetingStatus,
  RoundPhase,
  SessionContext,
  RoundConclusion,
  FinalConclusionReport,
  ClaimStatus
} from "@roundtable/shared";

export type AgentPromptInput = {
  meetingId: string;
  workspaceDirectory?: string;
  agent: MeetingAgent;
  instruction: string;
  context: SessionContext;
};

export type AgentPromptResult = {
  content: string;
  rawOutput?: string;
  durationMs: number;
  metadata?: Record<string, unknown>;
};

export interface AgentAdapter {
  kind: "acp" | "api";
  agentId: string;
  prepare(): Promise<void>;
  prompt(input: AgentPromptInput): Promise<AgentPromptResult>;
  dispose(): Promise<void>;
}

export type ParsedClaimDraft = {
  title: string;
  statement: string;
  category?: ClaimCategory;
};

export type SpeakParseResult = {
  speech: string;
  claims: ParsedClaimDraft[];
  parseError?: string;
};

export type ParsedJudgement = {
  claimId: string;
  stance: ClaimJudgement["stance"];
  confidence: number;
  rationale: string;
  revisedStatement?: string;
  mergeIntoClaimId?: string;
};

export type ReviewParseResult = {
  judgements: ParsedJudgement[];
  reviewSummary: string;
  parseError?: string;
};

export type ClaimStatusPatch = {
  claimId: string;
  status: ClaimStatus;
  mergedIntoClaimId?: string;
};

export type RoundAggregation = {
  conclusion: Omit<RoundConclusion, "id" | "meetingId" | "roundId" | "createdAt" | "updatedAt">;
  statusPatches: ClaimStatusPatch[];
};

export type FinalReportInput = {
  meetingId: string;
  overview: string;
  consensus: string[];
  disagreements: string[];
  pendingDecisions: string[];
  recommendedPlan: string;
  decisionRationale: string;
};

export interface SessionRepository {
  getMeetingDetail(meetingId: string): MeetingDetail;
  updateMeetingStatus(meetingId: string, status: MeetingStatus, roundIndex: number, phase?: RoundPhase): void;
  createRound(meetingId: string, roundIndex: number, phase: RoundPhase): MeetingRound;
  completeRound(roundId: string, status: "completed" | "failed"): void;
  addSpeech(input: Omit<MeetingSpeech, "id" | "createdAt">): MeetingSpeech;
  addClaims(
    meetingId: string,
    roundId: string,
    roundIndex: number,
    sourceSpeechId: string,
    createdByAgentId: string,
    claims: ParsedClaimDraft[]
  ): MeetingClaim[];
  addClaimJudgements(
    meetingId: string,
    roundId: string,
    roundIndex: number,
    reviewerAgentId: string,
    judgements: ParsedJudgement[]
  ): ClaimJudgement[];
  addAnnotation(input: Omit<MeetingAnnotation, "id" | "createdAt">): MeetingAnnotation;
  saveRoundConclusion(
    meetingId: string,
    roundId: string,
    roundIndex: number,
    conclusion: RoundAggregation["conclusion"]
  ): RoundConclusion;
  updateClaimStatuses(meetingId: string, patches: ClaimStatusPatch[]): void;
  saveFinalReport(input: FinalReportInput): FinalConclusionReport;
  replaceConsensus(meetingId: string, roundIndex: number, items: string[]): void;
  replaceDivergences(meetingId: string, roundIndex: number, items: string[]): void;
  updateMeetingSummary(meetingId: string, summary: string): void;
  updateResourceStatus(meetingId: string, resourceId: string, status: MeetingResource["status"]): MeetingResource;
  getSettings(): AppSettings;
}

export type RuntimeHooks = {
  onProgress?: (payload: Record<string, unknown>) => void;
  onAgentOutput?: (payload: Record<string, unknown>) => void;
  onUpdated?: (detail: MeetingDetail) => void;
  onFinished?: (detail: MeetingDetail) => void;
  onError?: (payload: Record<string, unknown>) => void;
};
