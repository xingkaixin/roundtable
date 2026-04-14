import type { ConfiguredProviderKind, Provider } from "@roundtable/shared";

export const providerOptions: Array<{ value: Provider; label: string }> = [
  { value: "codex", label: "Codex CLI" },
  { value: "claude", label: "Claude Code" },
  { value: "gemini", label: "Gemini CLI" },
  { value: "kimi", label: "Kimi CLI" },
  { value: "openai-compatible", label: "OpenAI Compatible" },
  { value: "anthropic", label: "Anthropic API" },
  { value: "gemini-compatible", label: "Gemini Compatible API" }
];

export const acpProviderOptions = providerOptions.filter((item) =>
  ["codex", "claude", "gemini", "kimi"].includes(item.value)
);

export const apiProviderOptions = providerOptions.filter((item) =>
  ["openai-compatible", "anthropic", "gemini-compatible"].includes(item.value)
);

export const providerKindOptions: Array<{ value: ConfiguredProviderKind; label: string }> = [
  { value: "acp", label: "ACP" },
  { value: "api", label: "API" }
];

export const providerModelDefaults: Record<Provider, string> = {
  codex: "gpt-5.4",
  claude: "claude-sonnet-4-5",
  gemini: "gemini-2.5-pro",
  kimi: "kimi-k2",
  "openai-compatible": "gpt-4.1",
  anthropic: "claude-sonnet-4-5",
  "gemini-compatible": "gemini-2.5-pro"
};

export const avatarPalette = ["#34699A", "#3D8D7A", "#A26769", "#F18F01", "#7A4D8B", "#2563EB"];
