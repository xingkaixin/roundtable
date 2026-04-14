import Database from "better-sqlite3";
import { randomUUID } from "node:crypto";
import {
  appSettingsSchema,
  createMeetingInputSchema,
  type AppSettings,
  type ClaimJudgement,
  type CreateMeetingInput,
  type FinalConclusionReport,
  type Meeting,
  type MeetingAgent,
  type MeetingAnnotation,
  type MeetingClaim,
  type MeetingDetail,
  type MeetingResource,
  type MeetingRound,
  type MeetingSpeech,
  type MeetingStatus,
  type RoundConclusion,
  type RoundPhase
} from "@roundtable/shared";
import type {
  ClaimStatusPatch,
  FinalReportInput,
  ParsedClaimDraft,
  ParsedJudgement,
  RoundAggregation,
  SessionRepository
} from "@roundtable/core";
import { schemaSql } from "./schema.js";

type SqliteDatabase = Database.Database;

function now(): string {
  return new Date().toISOString();
}

export class RoundtableRepository implements SessionRepository {
  private db: SqliteDatabase;

  constructor(dbPath: string = ":memory:") {
    this.db = new Database(dbPath);
    this.db.pragma("journal_mode = WAL");
    this.db.exec(schemaSql);
    this.ensureMigrations();
    this.ensureSettingsRow();
  }

  close(): void {
    this.db.close();
  }

  listMeetings(): Meeting[] {
    return this.db
      .prepare(
        `SELECT id, title, topic, total_rounds, current_round, current_phase, status, summary, created_at, updated_at
         FROM meetings
         ORDER BY updated_at DESC`
      )
      .all()
      .map(mapMeetingRow);
  }

  createMeeting(input: CreateMeetingInput): MeetingDetail {
    const parsed = createMeetingInputSchema.parse(input);
    const meetingId = randomUUID();
    const timestamp = now();
    const insertMeeting = this.db.prepare(
      `INSERT INTO meetings (id, title, topic, workspace_directory, total_rounds, current_round, current_phase, status, summary, created_at, updated_at)
       VALUES (@id, @title, @topic, @workspaceDirectory, @totalRounds, 0, NULL, 'draft', NULL, @createdAt, @updatedAt)`
    );
    const insertAgent = this.db.prepare(
      `INSERT INTO meeting_agents
        (id, meeting_id, name, role, kind, provider, model, avatar_color, cwd, api_key, base_url, system_prompt, created_at)
       VALUES
        (@id, @meetingId, @name, @role, @kind, @provider, @model, @avatarColor, @cwd, @apiKey, @baseUrl, @systemPrompt, @createdAt)`
    );
    const insertResource = this.db.prepare(
      `INSERT INTO meeting_resources
        (id, meeting_id, type, label, value, note, status, created_at, updated_at)
       VALUES
        (@id, @meetingId, @type, @label, @value, @note, @status, @createdAt, @updatedAt)`
    );

    const transaction = this.db.transaction(() => {
      insertMeeting.run({
        id: meetingId,
        title: parsed.title,
        topic: parsed.topic,
        workspaceDirectory: parsed.workspaceDirectory ?? null,
        totalRounds: parsed.totalRounds,
        createdAt: timestamp,
        updatedAt: timestamp
      });

      parsed.agents.forEach((agent) => {
        insertAgent.run({
          ...agent,
          meetingId,
          cwd: null,
          apiKey: agent.apiKey ?? null,
          baseUrl: agent.baseUrl ?? null,
          systemPrompt: agent.systemPrompt ?? null,
          createdAt: timestamp
        });
      });

      parsed.resources.forEach((resource) => {
        insertResource.run({
          ...resource,
          meetingId,
          note: resource.note ?? null,
          status: "active",
          createdAt: timestamp,
          updatedAt: timestamp
        });
      });
    });

    transaction();
    return this.getMeetingDetail(meetingId);
  }

  getMeetingDetail(meetingId: string): MeetingDetail {
    const meetingRow = this.db.prepare(`SELECT * FROM meetings WHERE id = ?`).get(meetingId);
    if (!meetingRow) {
      throw new Error(`Meeting not found: ${meetingId}`);
    }

    return {
      meeting: mapMeetingRow(meetingRow),
      agents: this.db.prepare(`SELECT * FROM meeting_agents WHERE meeting_id = ? ORDER BY created_at ASC`).all(meetingId).map(mapAgentRow),
      resources: this.db.prepare(`SELECT * FROM meeting_resources WHERE meeting_id = ? ORDER BY created_at ASC`).all(meetingId).map(mapResourceRow),
      rounds: this.db.prepare(`SELECT * FROM meeting_rounds WHERE meeting_id = ? ORDER BY round_index ASC, created_at ASC`).all(meetingId).map(mapRoundRow),
      speeches: this.db.prepare(`SELECT * FROM meeting_speeches WHERE meeting_id = ? ORDER BY created_at ASC`).all(meetingId).map(mapSpeechRow),
      votes: this.db.prepare(`SELECT * FROM meeting_votes WHERE meeting_id = ? ORDER BY created_at ASC`).all(meetingId).map(mapVoteRow),
      annotations: this.db.prepare(`SELECT * FROM meeting_annotations WHERE meeting_id = ? ORDER BY created_at ASC`).all(meetingId).map(mapAnnotationRow),
      consensus: this.db.prepare(`SELECT * FROM meeting_consensus WHERE meeting_id = ? ORDER BY round_index ASC, created_at ASC`).all(meetingId).map(mapConsensusRow),
      divergences: this.db.prepare(`SELECT * FROM meeting_divergences WHERE meeting_id = ? ORDER BY round_index ASC, created_at ASC`).all(meetingId).map(mapDivergenceRow),
      claims: this.db.prepare(`SELECT * FROM meeting_claims WHERE meeting_id = ? ORDER BY created_at ASC`).all(meetingId).map(mapClaimRow),
      judgements: this.db.prepare(`SELECT * FROM claim_judgements WHERE meeting_id = ? ORDER BY created_at ASC`).all(meetingId).map(mapJudgementRow),
      roundConclusions: this.db
        .prepare(`SELECT * FROM round_conclusions WHERE meeting_id = ? ORDER BY round_index ASC, created_at ASC`)
        .all(meetingId)
        .map(mapRoundConclusionRow),
      finalReport: mapFinalReportRow(
        this.db.prepare(`SELECT * FROM final_conclusion_reports WHERE meeting_id = ? LIMIT 1`).get(meetingId)
      )
    };
  }

  updateMeetingStatus(meetingId: string, status: MeetingStatus, roundIndex: number, phase?: RoundPhase): void {
    this.db
      .prepare(
        `UPDATE meetings
         SET status = @status, current_round = @roundIndex, current_phase = @phase, updated_at = @updatedAt
         WHERE id = @meetingId`
      )
      .run({
        meetingId,
        status,
        roundIndex,
        phase: phase ?? null,
        updatedAt: now()
      });
  }

  createRound(meetingId: string, roundIndex: number, phase: RoundPhase): MeetingRound {
    const timestamp = now();
    const round: MeetingRound = {
      id: randomUUID(),
      meetingId,
      roundIndex,
      phase,
      status: "running",
      startedAt: timestamp,
      createdAt: timestamp
    };

    this.db
      .prepare(
        `INSERT INTO meeting_rounds (id, meeting_id, round_index, phase, status, started_at, completed_at, created_at)
         VALUES (@id, @meetingId, @roundIndex, @phase, @status, @startedAt, NULL, @createdAt)`
      )
      .run(round);
    return round;
  }

  completeRound(roundId: string, status: "completed" | "failed"): void {
    this.db
      .prepare(
        `UPDATE meeting_rounds
         SET status = @status, completed_at = @completedAt
         WHERE id = @roundId`
      )
      .run({
        roundId,
        status,
        completedAt: now()
      });
  }

  addSpeech(input: Omit<MeetingSpeech, "id" | "createdAt">): MeetingSpeech {
    const speech: MeetingSpeech = {
      ...input,
      id: randomUUID(),
      createdAt: now()
    };
    this.db
      .prepare(
        `INSERT INTO meeting_speeches
        (id, meeting_id, round_id, round_index, phase, agent_id, content, created_at)
        VALUES (@id, @meetingId, @roundId, @roundIndex, @phase, @agentId, @content, @createdAt)`
      )
      .run(speech);
    return speech;
  }

  addClaims(
    meetingId: string,
    roundId: string,
    roundIndex: number,
    sourceSpeechId: string,
    createdByAgentId: string,
    claims: ParsedClaimDraft[]
  ): MeetingClaim[] {
    const insert = this.db.prepare(
      `INSERT INTO meeting_claims
      (id, meeting_id, round_id, round_index, source_speech_id, title, statement, category, status, merged_into_claim_id, created_by_agent_id, created_at)
      VALUES (@id, @meetingId, @roundId, @roundIndex, @sourceSpeechId, @title, @statement, @category, @status, @mergedIntoClaimId, @createdByAgentId, @createdAt)`
    );
    const createdClaims: MeetingClaim[] = [];
    const transaction = this.db.transaction(() => {
      claims.forEach((claim) => {
        const createdAt = now();
        const record: MeetingClaim = {
          id: randomUUID(),
          meetingId,
          roundId,
          roundIndex,
          sourceSpeechId,
          title: claim.title,
          statement: claim.statement,
          category: claim.category,
          status: "active",
          createdByAgentId,
          createdAt
        };
        insert.run({
          ...record,
          category: record.category ?? null,
          mergedIntoClaimId: null
        });
        createdClaims.push(record);
      });
    });
    transaction();
    return createdClaims;
  }

  addClaimJudgements(
    meetingId: string,
    roundId: string,
    roundIndex: number,
    reviewerAgentId: string,
    judgements: ParsedJudgement[]
  ): ClaimJudgement[] {
    const insert = this.db.prepare(
      `INSERT INTO claim_judgements
      (id, meeting_id, round_id, round_index, reviewer_agent_id, claim_id, stance, confidence, rationale, revised_statement, merge_into_claim_id, created_at)
      VALUES (@id, @meetingId, @roundId, @roundIndex, @reviewerAgentId, @claimId, @stance, @confidence, @rationale, @revisedStatement, @mergeIntoClaimId, @createdAt)`
    );
    const createdJudgements: ClaimJudgement[] = [];
    const transaction = this.db.transaction(() => {
      judgements.forEach((judgement) => {
        const createdAt = now();
        const record: ClaimJudgement = {
          id: randomUUID(),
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
          createdAt
        };
        insert.run({
          ...record,
          revisedStatement: record.revisedStatement ?? null,
          mergeIntoClaimId: record.mergeIntoClaimId ?? null
        });
        createdJudgements.push(record);
      });
    });
    transaction();
    return createdJudgements;
  }

  addAnnotation(input: Omit<MeetingAnnotation, "id" | "createdAt">): MeetingAnnotation {
    const annotation: MeetingAnnotation = {
      ...input,
      id: randomUUID(),
      createdAt: now()
    };
    this.db
      .prepare(
        `INSERT INTO meeting_annotations
        (id, meeting_id, round_id, round_index, target_type, target_speech_id, target_claim_id, content, created_at)
        VALUES (@id, @meetingId, @roundId, @roundIndex, @targetType, @targetSpeechId, @targetClaimId, @content, @createdAt)`
      )
      .run({
        ...annotation,
        roundId: annotation.roundId ?? null,
        roundIndex: annotation.roundIndex ?? null,
        targetSpeechId: annotation.targetSpeechId ?? null,
        targetClaimId: annotation.targetClaimId ?? null
      });
    return annotation;
  }

  saveRoundConclusion(
    meetingId: string,
    roundId: string,
    roundIndex: number,
    conclusion: RoundAggregation["conclusion"]
  ): RoundConclusion {
    const timestamp = now();
    const payload: RoundConclusion = {
      id: randomUUID(),
      meetingId,
      roundId,
      roundIndex,
      summary: conclusion.summary,
      consensusClaimIds: conclusion.consensusClaimIds,
      divergentClaimIds: conclusion.divergentClaimIds,
      openQuestions: conclusion.openQuestions,
      nextFocus: conclusion.nextFocus,
      createdAt: timestamp,
      updatedAt: timestamp
    };
    this.db
      .prepare(
        `INSERT INTO round_conclusions
        (id, meeting_id, round_id, round_index, summary, consensus_claim_ids, divergent_claim_ids, open_questions, next_focus, created_at, updated_at)
        VALUES (@id, @meetingId, @roundId, @roundIndex, @summary, @consensusClaimIds, @divergentClaimIds, @openQuestions, @nextFocus, @createdAt, @updatedAt)`
      )
      .run({
        ...payload,
        consensusClaimIds: JSON.stringify(payload.consensusClaimIds),
        divergentClaimIds: JSON.stringify(payload.divergentClaimIds),
        openQuestions: JSON.stringify(payload.openQuestions),
        nextFocus: JSON.stringify(payload.nextFocus)
      });
    return payload;
  }

  updateClaimStatuses(meetingId: string, patches: ClaimStatusPatch[]): void {
    const update = this.db.prepare(
      `UPDATE meeting_claims
       SET status = @status, merged_into_claim_id = @mergedIntoClaimId
       WHERE meeting_id = @meetingId AND id = @claimId`
    );
    const transaction = this.db.transaction(() => {
      patches.forEach((patch) => {
        update.run({
          meetingId,
          claimId: patch.claimId,
          status: patch.status,
          mergedIntoClaimId: patch.mergedIntoClaimId ?? null
        });
      });
    });
    transaction();
  }

  saveFinalReport(input: FinalReportInput): FinalConclusionReport {
    const timestamp = now();
    const report: FinalConclusionReport = {
      id: randomUUID(),
      meetingId: input.meetingId,
      overview: input.overview,
      consensus: input.consensus,
      disagreements: input.disagreements,
      pendingDecisions: input.pendingDecisions,
      recommendedPlan: input.recommendedPlan,
      decisionRationale: input.decisionRationale,
      createdAt: timestamp,
      updatedAt: timestamp
    };
    this.db
      .prepare(
        `INSERT INTO final_conclusion_reports
        (id, meeting_id, overview, consensus, disagreements, pending_decisions, recommended_plan, decision_rationale, created_at, updated_at)
        VALUES (@id, @meetingId, @overview, @consensus, @disagreements, @pendingDecisions, @recommendedPlan, @decisionRationale, @createdAt, @updatedAt)
        ON CONFLICT(meeting_id) DO UPDATE SET
          overview = excluded.overview,
          consensus = excluded.consensus,
          disagreements = excluded.disagreements,
          pending_decisions = excluded.pending_decisions,
          recommended_plan = excluded.recommended_plan,
          decision_rationale = excluded.decision_rationale,
          updated_at = excluded.updated_at`
      )
      .run({
        ...report,
        consensus: JSON.stringify(report.consensus),
        disagreements: JSON.stringify(report.disagreements),
        pendingDecisions: JSON.stringify(report.pendingDecisions)
      });
    return report;
  }

  replaceConsensus(meetingId: string, roundIndex: number, items: string[]): void {
    const deleteStatement = this.db.prepare(
      `DELETE FROM meeting_consensus WHERE meeting_id = @meetingId AND round_index = @roundIndex`
    );
    const insertStatement = this.db.prepare(
      `INSERT INTO meeting_consensus (id, meeting_id, round_index, content, created_at)
       VALUES (@id, @meetingId, @roundIndex, @content, @createdAt)`
    );
    const transaction = this.db.transaction(() => {
      deleteStatement.run({ meetingId, roundIndex });
      items.forEach((item) => {
        insertStatement.run({
          id: randomUUID(),
          meetingId,
          roundIndex,
          content: item,
          createdAt: now()
        });
      });
    });
    transaction();
  }

  replaceDivergences(meetingId: string, roundIndex: number, items: string[]): void {
    const deleteStatement = this.db.prepare(
      `DELETE FROM meeting_divergences WHERE meeting_id = @meetingId AND round_index = @roundIndex`
    );
    const insertStatement = this.db.prepare(
      `INSERT INTO meeting_divergences (id, meeting_id, round_index, content, resolved, created_at)
       VALUES (@id, @meetingId, @roundIndex, @content, @resolved, @createdAt)`
    );
    const transaction = this.db.transaction(() => {
      deleteStatement.run({ meetingId, roundIndex });
      items.forEach((item) => {
        insertStatement.run({
          id: randomUUID(),
          meetingId,
          roundIndex,
          content: item,
          resolved: 0,
          createdAt: now()
        });
      });
    });
    transaction();
  }

  updateMeetingSummary(meetingId: string, summary: string): void {
    this.db
      .prepare(`UPDATE meetings SET summary = @summary, updated_at = @updatedAt WHERE id = @meetingId`)
      .run({
        meetingId,
        summary,
        updatedAt: now()
      });
  }

  addResource(input: Pick<MeetingResource, "meetingId" | "type" | "label" | "value" | "note">): MeetingResource {
    const resource: MeetingResource = {
      id: randomUUID(),
      meetingId: input.meetingId,
      type: input.type,
      label: input.label,
      value: input.value,
      note: input.note,
      status: "active",
      createdAt: now(),
      updatedAt: now()
    };
    this.db
      .prepare(
        `INSERT INTO meeting_resources
        (id, meeting_id, type, label, value, note, status, created_at, updated_at)
        VALUES (@id, @meetingId, @type, @label, @value, @note, @status, @createdAt, @updatedAt)`
      )
      .run(resource);
    return resource;
  }

  updateResourceStatus(meetingId: string, resourceId: string, status: MeetingResource["status"]): MeetingResource {
    this.db
      .prepare(
        `UPDATE meeting_resources
         SET status = @status, updated_at = @updatedAt
         WHERE meeting_id = @meetingId AND id = @resourceId`
      )
      .run({
        meetingId,
        resourceId,
        status,
        updatedAt: now()
      });
    const row = this.db
      .prepare(`SELECT * FROM meeting_resources WHERE meeting_id = ? AND id = ?`)
      .get(meetingId, resourceId);
    if (!row) {
      throw new Error(`Resource not found: ${resourceId}`);
    }
    return mapResourceRow(row);
  }

  getSettings(): AppSettings {
    const row = this.db.prepare(`SELECT payload FROM app_settings WHERE id = 'app'`).get() as { payload: string };
    return appSettingsSchema.parse(JSON.parse(row.payload));
  }

  saveSettings(settings: AppSettings): AppSettings {
    const payload = appSettingsSchema.parse(settings);
    this.db
      .prepare(`UPDATE app_settings SET payload = @payload, updated_at = @updatedAt WHERE id = 'app'`)
      .run({
        payload: JSON.stringify(payload),
        updatedAt: now()
      });
    return payload;
  }

  private ensureSettingsRow(): void {
    const count = this.db.prepare(`SELECT COUNT(1) as count FROM app_settings WHERE id = 'app'`).get() as { count: number };
    if (count.count === 0) {
      this.db
        .prepare(`INSERT INTO app_settings (id, payload, updated_at) VALUES ('app', @payload, @updatedAt)`)
        .run({
          payload: JSON.stringify(appSettingsSchema.parse({})),
          updatedAt: now()
        });
    }
  }

  private ensureMigrations(): void {
    const columns = this.db.prepare(`PRAGMA table_info(meetings)`).all() as Array<{ name: string }>;
    const hasWorkspaceDirectory = columns.some((column) => column.name === "workspace_directory");
    if (!hasWorkspaceDirectory) {
      this.db.exec(`ALTER TABLE meetings ADD COLUMN workspace_directory TEXT`);
    }

    const annotationColumns = this.db.prepare(`PRAGMA table_info(meeting_annotations)`).all() as Array<{ name: string }>;
    const hasTargetClaimId = annotationColumns.some((column) => column.name === "target_claim_id");
    if (!hasTargetClaimId) {
      this.db.exec(`ALTER TABLE meeting_annotations ADD COLUMN target_claim_id TEXT`);
    }
  }
}

function mapMeetingRow(row: any): Meeting {
  return {
    id: row.id,
    title: row.title,
    topic: row.topic,
    workspaceDirectory: row.workspace_directory ?? undefined,
    totalRounds: row.total_rounds,
    currentRound: row.current_round,
    currentPhase: row.current_phase ?? undefined,
    status: row.status,
    summary: row.summary ?? undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function mapAgentRow(row: any): MeetingAgent {
  return {
    id: row.id,
    meetingId: row.meeting_id,
    name: row.name,
    role: row.role,
    kind: row.kind,
    provider: row.provider,
    model: row.model,
    avatarColor: row.avatar_color,
    apiKey: row.api_key ?? undefined,
    baseUrl: row.base_url ?? undefined,
    systemPrompt: row.system_prompt ?? undefined,
    createdAt: row.created_at
  };
}

function mapResourceRow(row: any): MeetingResource {
  return {
    id: row.id,
    meetingId: row.meeting_id,
    type: row.type,
    label: row.label,
    value: row.value,
    note: row.note ?? undefined,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function mapRoundRow(row: any): MeetingRound {
  return {
    id: row.id,
    meetingId: row.meeting_id,
    roundIndex: row.round_index,
    phase: row.phase,
    status: row.status,
    startedAt: row.started_at ?? undefined,
    completedAt: row.completed_at ?? undefined,
    createdAt: row.created_at
  };
}

function mapSpeechRow(row: any): MeetingSpeech {
  return {
    id: row.id,
    meetingId: row.meeting_id,
    roundId: row.round_id,
    roundIndex: row.round_index,
    phase: row.phase,
    agentId: row.agent_id,
    content: row.content,
    createdAt: row.created_at
  };
}

function mapVoteRow(row: any) {
  return {
    id: row.id,
    meetingId: row.meeting_id,
    roundId: row.round_id,
    roundIndex: row.round_index,
    reviewerAgentId: row.reviewer_agent_id,
    targetSpeechId: row.target_speech_id,
    value: row.value,
    comment: row.comment ?? undefined,
    createdAt: row.created_at
  };
}

function mapAnnotationRow(row: any): MeetingAnnotation {
  return {
    id: row.id,
    meetingId: row.meeting_id,
    roundId: row.round_id ?? undefined,
    roundIndex: row.round_index ?? undefined,
    targetType: row.target_type,
    targetSpeechId: row.target_speech_id ?? undefined,
    targetClaimId: row.target_claim_id ?? undefined,
    content: row.content,
    createdAt: row.created_at
  };
}

function mapClaimRow(row: any): MeetingClaim {
  return {
    id: row.id,
    meetingId: row.meeting_id,
    roundId: row.round_id,
    roundIndex: row.round_index,
    sourceSpeechId: row.source_speech_id,
    title: row.title,
    statement: row.statement,
    category: row.category ?? undefined,
    status: row.status,
    mergedIntoClaimId: row.merged_into_claim_id ?? undefined,
    createdByAgentId: row.created_by_agent_id,
    createdAt: row.created_at
  };
}

function mapJudgementRow(row: any): ClaimJudgement {
  return {
    id: row.id,
    meetingId: row.meeting_id,
    roundId: row.round_id,
    roundIndex: row.round_index,
    reviewerAgentId: row.reviewer_agent_id,
    claimId: row.claim_id,
    stance: row.stance,
    confidence: row.confidence,
    rationale: row.rationale,
    revisedStatement: row.revised_statement ?? undefined,
    mergeIntoClaimId: row.merge_into_claim_id ?? undefined,
    createdAt: row.created_at
  };
}

function mapRoundConclusionRow(row: any): RoundConclusion {
  return {
    id: row.id,
    meetingId: row.meeting_id,
    roundId: row.round_id,
    roundIndex: row.round_index,
    summary: row.summary,
    consensusClaimIds: parseJsonArray(row.consensus_claim_ids),
    divergentClaimIds: parseJsonArray(row.divergent_claim_ids),
    openQuestions: parseJsonArray(row.open_questions),
    nextFocus: parseJsonArray(row.next_focus),
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function mapFinalReportRow(row: any): FinalConclusionReport | undefined {
  if (!row) {
    return undefined;
  }
  return {
    id: row.id,
    meetingId: row.meeting_id,
    overview: row.overview,
    consensus: parseJsonArray(row.consensus),
    disagreements: parseJsonArray(row.disagreements),
    pendingDecisions: parseJsonArray(row.pending_decisions),
    recommendedPlan: row.recommended_plan,
    decisionRationale: row.decision_rationale,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function parseJsonArray(value: string | null | undefined): string[] {
  if (!value) {
    return [];
  }
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === "string") : [];
  } catch {
    return [];
  }
}

function mapConsensusRow(row: any) {
  return {
    id: row.id,
    meetingId: row.meeting_id,
    roundIndex: row.round_index,
    content: row.content,
    createdAt: row.created_at
  };
}

function mapDivergenceRow(row: any) {
  return {
    id: row.id,
    meetingId: row.meeting_id,
    roundIndex: row.round_index,
    content: row.content,
    resolved: Boolean(row.resolved),
    createdAt: row.created_at
  };
}
