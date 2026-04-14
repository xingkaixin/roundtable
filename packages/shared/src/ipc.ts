import { z } from "zod";
import {
  appSettingsSchema,
  configuredProviderSchema,
  meetingAgentSchema,
  meetingAnnotationSchema,
  meetingDetailSchema,
  meetingResourceSchema,
  meetingSchema,
  providerSchema,
  resourceTypeSchema,
  runtimeEventTypeSchema
} from "./domain.js";

export const createMeetingInputSchema = z.object({
  title: z.string().min(1),
  topic: z.string().min(1),
  workspaceDirectory: z.string().min(1).optional(),
  totalRounds: z.number().int().min(1).max(12),
  agents: z.array(
    meetingAgentSchema.omit({
      meetingId: true,
      createdAt: true
    })
  ).min(1),
  resources: z.array(
    meetingResourceSchema.omit({
      meetingId: true,
      status: true,
      createdAt: true,
      updatedAt: true
    })
  ).default([])
});

export const updateSettingsInputSchema = appSettingsSchema;

export const addAnnotationInputSchema = z.object({
  meetingId: z.string(),
  roundIndex: z.number().int().min(1),
  content: z.string().min(1),
  targetType: z.enum(["broadcast", "speech", "claim"]).default("broadcast"),
  targetSpeechId: z.string().optional(),
  targetClaimId: z.string().optional()
});

export const addResourceInputSchema = z.object({
  meetingId: z.string(),
  type: resourceTypeSchema,
  label: z.string().min(1),
  value: z.string().min(1),
  note: z.string().optional()
});

export const deprecateResourceInputSchema = z.object({
  meetingId: z.string(),
  resourceId: z.string()
});

export const meetingIdInputSchema = z.object({
  meetingId: z.string()
});

export const exportMeetingInputSchema = z.object({
  meetingId: z.string(),
  outputPath: z.string().optional()
});

export const checkAcpxResultSchema = z.object({
  installed: z.boolean(),
  version: z.string().optional(),
  path: z.string().optional(),
  message: z.string()
});

export const runtimeEventSchema = z.object({
  id: z.string(),
  meetingId: z.string(),
  type: runtimeEventTypeSchema,
  payload: z.record(z.string(), z.unknown()),
  createdAt: z.string()
});

export const fileSelectionSchema = z.object({
  canceled: z.boolean(),
  paths: z.array(z.string())
});

export const providerLabelMap: Record<z.infer<typeof providerSchema>, string> = {
  codex: "Codex",
  claude: "Claude Code",
  gemini: "Gemini CLI",
  kimi: "Kimi CLI",
  "openai-compatible": "OpenAI Compatible",
  anthropic: "Anthropic API",
  "gemini-compatible": "Gemini Compatible API"
};

export const saveProvidersInputSchema = z.array(configuredProviderSchema);

export const ipcChannelNames = {
  meetingsList: "meetings.list",
  meetingsCreate: "meetings.create",
  meetingsGet: "meetings.get",
  meetingsStart: "meetings.start",
  meetingsAdvance: "meetings.advance",
  meetingsPause: "meetings.pause",
  meetingsFinish: "meetings.finish",
  meetingsAddAnnotation: "meetings.addAnnotation",
  meetingsAddResource: "meetings.addResource",
  meetingsDeprecateResource: "meetings.deprecateResource",
  meetingsExportMarkdown: "meetings.exportMarkdown",
  settingsGet: "settings.get",
  settingsSave: "settings.save",
  settingsSaveProviders: "settings.saveProviders",
  systemCheckAcpx: "system.checkAcpx",
  systemPickFile: "system.pickFile",
  systemPickDirectory: "system.pickDirectory",
  eventsSubscribe: "events.subscribe"
} as const;

export type CreateMeetingInput = z.infer<typeof createMeetingInputSchema>;
export type UpdateSettingsInput = z.infer<typeof updateSettingsInputSchema>;
export type AddAnnotationInput = z.infer<typeof addAnnotationInputSchema>;
export type AddResourceInput = z.infer<typeof addResourceInputSchema>;
export type DeprecateResourceInput = z.infer<typeof deprecateResourceInputSchema>;
export type ExportMeetingInput = z.infer<typeof exportMeetingInputSchema>;
export type RuntimeEvent = z.infer<typeof runtimeEventSchema>;
export type CheckAcpxResult = z.infer<typeof checkAcpxResultSchema>;
export type FileSelection = z.infer<typeof fileSelectionSchema>;

export type WindowRoundtableApi = {
  meetings: {
    list: () => Promise<Array<z.infer<typeof meetingSchema>>>;
    create: (input: CreateMeetingInput) => Promise<z.infer<typeof meetingDetailSchema>>;
    get: (meetingId: string) => Promise<z.infer<typeof meetingDetailSchema>>;
    start: (meetingId: string) => Promise<z.infer<typeof meetingDetailSchema>>;
    advance: (meetingId: string) => Promise<z.infer<typeof meetingDetailSchema>>;
    pause: (meetingId: string) => Promise<z.infer<typeof meetingDetailSchema>>;
    finish: (meetingId: string) => Promise<z.infer<typeof meetingDetailSchema>>;
    addAnnotation: (input: AddAnnotationInput) => Promise<z.infer<typeof meetingAnnotationSchema>>;
    addResource: (input: AddResourceInput) => Promise<z.infer<typeof meetingResourceSchema>>;
    deprecateResource: (meetingId: string, resourceId: string) => Promise<z.infer<typeof meetingResourceSchema>>;
    exportMarkdown: (input: ExportMeetingInput) => Promise<{ path: string }>;
  };
  settings: {
    get: () => Promise<z.infer<typeof appSettingsSchema>>;
    save: (input: UpdateSettingsInput) => Promise<z.infer<typeof appSettingsSchema>>;
    saveProviders: (input: Array<z.infer<typeof configuredProviderSchema>>) => Promise<z.infer<typeof appSettingsSchema>>;
  };
  system: {
    checkAcpx: () => Promise<CheckAcpxResult>;
    pickFile: () => Promise<FileSelection>;
    pickDirectory: () => Promise<FileSelection>;
  };
  events: {
    subscribe: (listener: (event: RuntimeEvent) => void) => () => void;
  };
};
