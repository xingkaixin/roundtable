import { EventEmitter } from "node:events";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { app } from "electron";
import log from "electron-log/main.js";
import { SessionOrchestrator } from "@roundtable/core";
import { RoundtableRepository } from "@roundtable/db";
import { getLoginShellEnv } from "@roundtable/core";
import type {
  AddAnnotationInput,
  AddResourceInput,
  AppSettings,
  CheckAcpxResult,
  CreateMeetingInput,
  ExportMeetingInput,
  FileSelection,
  MeetingAnnotation,
  MeetingDetail,
  MeetingResource,
  RuntimeEvent
} from "@roundtable/shared";
import { buildSummary } from "@roundtable/core";

const execFileAsync = promisify(execFile);

function now(): string {
  return new Date().toISOString();
}

export class MeetingService {
  private readonly repository: RoundtableRepository;
  private readonly emitter = new EventEmitter();
  private readonly orchestrator: SessionOrchestrator;

  constructor(databasePath: string) {
    this.repository = new RoundtableRepository(databasePath);
    this.orchestrator = new SessionOrchestrator(this.repository, {
      onProgress: (payload) => this.emitEvent(payload.meetingId as string, "meeting.progress", payload),
      onAgentOutput: (payload) => this.emitEvent(payload.meetingId as string, "meeting.agent-output", payload),
      onUpdated: (detail) => this.emitEvent(detail.meeting.id, "meeting.updated", { detail }),
      onFinished: (detail) => this.emitEvent(detail.meeting.id, "meeting.finished", { detail }),
      onError: (payload) => this.emitEvent(payload.meetingId as string, "meeting.error", payload)
    });
  }

  listMeetings() {
    return this.repository.listMeetings();
  }

  createMeeting(input: CreateMeetingInput): MeetingDetail {
    return this.repository.createMeeting(input);
  }

  getMeeting(meetingId: string): MeetingDetail {
    return this.repository.getMeetingDetail(meetingId);
  }

  async startMeeting(meetingId: string): Promise<MeetingDetail> {
    await this.orchestrator.startMeeting(meetingId);
    return this.repository.getMeetingDetail(meetingId);
  }

  async advanceMeeting(meetingId: string): Promise<MeetingDetail> {
    await this.orchestrator.advanceMeeting(meetingId);
    return this.repository.getMeetingDetail(meetingId);
  }

  pauseMeeting(meetingId: string): MeetingDetail {
    this.orchestrator.pauseMeeting(meetingId);
    return this.repository.getMeetingDetail(meetingId);
  }

  async finishMeeting(meetingId: string): Promise<MeetingDetail> {
    await this.orchestrator.finishMeeting(meetingId);
    return this.repository.getMeetingDetail(meetingId);
  }

  addAnnotation(input: AddAnnotationInput): MeetingAnnotation {
    const detail = this.repository.getMeetingDetail(input.meetingId);
    const round = detail.rounds
      .filter((item) => item.roundIndex === input.roundIndex)
      .sort((left, right) => right.createdAt.localeCompare(left.createdAt))[0];
    const annotation = this.repository.addAnnotation({
      meetingId: input.meetingId,
      roundId: round?.id,
      roundIndex: input.roundIndex,
      targetType: input.targetType,
      targetSpeechId: input.targetSpeechId,
      content: input.content,
      targetClaimId: input.targetClaimId
    });
    this.emitEvent(input.meetingId, "meeting.updated", { detail: this.repository.getMeetingDetail(input.meetingId) });
    return annotation;
  }

  addResource(input: AddResourceInput): MeetingResource {
    const resource = this.repository.addResource(input);
    this.emitEvent(input.meetingId, "meeting.updated", { detail: this.repository.getMeetingDetail(input.meetingId) });
    return resource;
  }

  deprecateResource(meetingId: string, resourceId: string): MeetingResource {
    const resource = this.repository.updateResourceStatus(meetingId, resourceId, "deprecated");
    this.emitEvent(meetingId, "meeting.updated", { detail: this.repository.getMeetingDetail(meetingId) });
    return resource;
  }

  getSettings(): AppSettings {
    return this.repository.getSettings();
  }

  saveSettings(settings: AppSettings): AppSettings {
    return this.repository.saveSettings(settings);
  }

  saveProviders(providers: AppSettings["configuredProviders"]): AppSettings {
    const current = this.repository.getSettings();
    return this.repository.saveSettings({
      ...current,
      configuredProviders: providers
    });
  }

  subscribe(listener: (event: RuntimeEvent) => void): () => void {
    this.emitter.on("runtime-event", listener);
    return () => {
      this.emitter.off("runtime-event", listener);
    };
  }

  async exportMeetingMarkdown(input: ExportMeetingInput): Promise<{ path: string }> {
    const detail = this.repository.getMeetingDetail(input.meetingId);
    const settings = this.repository.getSettings();
    const directory = input.outputPath || settings.exportDirectory || path.join(app.getPath("documents"), "Roundtable");
    await mkdir(directory, { recursive: true });

    const outputPath = path.join(directory, `${slugify(detail.meeting.title)}-${detail.meeting.id}.md`);
    const markdown = buildExportMarkdown(detail);
    await writeFile(outputPath, markdown, "utf8");
    return { path: outputPath };
  }

  async checkAcpx(): Promise<CheckAcpxResult> {
    const checks = await Promise.all(
      [
        { provider: "claude", args: ["--version"] },
        { provider: "codex", args: ["--version"] },
        { provider: "gemini", args: ["--version"] },
        { provider: "kimi", args: ["--version"] }
      ].map(async ({ provider, args }) => {
        try {
          const { stdout, stderr } = await execFileAsync(provider, args, {
            env: getLoginShellEnv()
          });
          return {
            provider,
            installed: true,
            version: (stdout || stderr).trim()
          };
        } catch {
          return {
            provider,
            installed: false,
            version: ""
          };
        }
      })
    );

    const installed = checks.filter((item) => item.installed);
    if (installed.length > 0) {
      return {
        installed: true,
        version: installed.map((item) => `${item.provider} ${item.version}`.trim()).join(" | "),
        path: installed.map((item) => item.provider).join(", "),
        message: `已检测到 ${installed.map((item) => item.provider).join("、")}，可直接作为 ACP Provider 使用。`
      };
    }

    return {
      installed: false,
      message: "当前未检测到受支持的系统 CLI。请先安装并登录 Claude Code、Codex、Gemini CLI 或 Kimi。"
    };
  }

  dispose(): void {
    this.repository.close();
  }

  private emitEvent(meetingId: string, type: RuntimeEvent["type"], payload: Record<string, unknown>): void {
    const event: RuntimeEvent = {
      id: crypto.randomUUID(),
      meetingId,
      type,
      payload,
      createdAt: now()
    };
    log.info("[runtime-event]", event.type, event.meetingId, safeJson(event.payload));
    this.emitter.emit("runtime-event", event);
  }
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\u4e00-\u9fa5]+/gi, "-")
    .replace(/^-+|-+$/g, "");
}

function buildExportMarkdown(detail: MeetingDetail): string {
  const summary = detail.meeting.summary || buildSummary(detail);
  const sections = [
    `# ${detail.meeting.title}`,
    "",
    `议题：${detail.meeting.topic}`,
    `工作目录：${detail.meeting.workspaceDirectory || "（未设置）"}`,
    `轮数：${detail.meeting.totalRounds}`,
    `状态：${detail.meeting.status}`,
    "",
    "## 参与者",
    detail.agents.map((agent) => `- ${agent.name} · ${agent.role} · ${agent.provider}/${agent.model}`).join("\n"),
    "",
    "## 资源",
    detail.resources
      .map((resource) => `- [${resource.type}] ${resource.label} · ${resource.status} · ${resource.value}`)
      .join("\n") || "（无）",
    "",
    summary,
    "",
    "## 轮次记录",
    detail.rounds
      .map((round) => {
        const speeches = detail.speeches.filter((speech) => speech.roundId === round.id);
        const claims = detail.claims.filter((claim) => claim.roundId === round.id);
        const judgements = detail.judgements.filter((judgement) => judgement.roundId === round.id);
        const roundConclusion = detail.roundConclusions.find((item) => item.roundId === round.id);
        const annotations = detail.annotations.filter((annotation) => annotation.roundId === round.id);
        return [
          `### 第 ${round.roundIndex} 轮 · ${round.phase === "speak" ? "发言" : "评审"}`,
          "",
          speeches.map((speech) => `- ${speech.agentId}: ${speech.content}`).join("\n") || "（无发言）",
          "",
          claims.map((claim) => `- [${claim.id}] ${claim.title}: ${claim.statement}`).join("\n") || "（无观点卡片）",
          "",
          judgements
            .map(
              (judgement) =>
                `- ${judgement.reviewerAgentId} -> ${judgement.claimId}: ${judgement.stance} (${judgement.confidence}) · ${judgement.rationale}`
            )
            .join("\n") || "（无评审）",
          "",
          roundConclusion
            ? [`- 轮次结论：${roundConclusion.summary}`, ...roundConclusion.nextFocus.map((item) => `- 下一轮聚焦：${item}`)].join("\n")
            : "（无轮次结论）",
          "",
          annotations.map((annotation) => `- 批注: ${annotation.content}`).join("\n") || "（无批注）"
        ].join("\n");
      })
      .join("\n\n")
  ];

  return sections.join("\n");
}

function safeJson(value: unknown): string {
  try {
    return JSON.stringify(value);
  } catch {
    return "[unserializable-payload]";
  }
}
