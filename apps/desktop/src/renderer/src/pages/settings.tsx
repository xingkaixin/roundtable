import { useEffect, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import type { AppSettings, ConfiguredProvider, Provider } from "@roundtable/shared";
import {
  acpProviderOptions,
  apiProviderOptions,
  providerKindOptions,
  providerModelDefaults
} from "@/lib/constants";
import { Button, Card, CardContent, CardDescription, CardHeader, CardTitle, Input, Label, Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui";

type DraftProvider = ConfiguredProvider;

const emptySettings: AppSettings = {
  configuredProviders: [],
  defaultModels: {},
  providerApiKeys: {}
};

export function SettingsPage() {
  const [settings, setSettings] = useState<AppSettings>(emptySettings);
  const [providers, setProviders] = useState<DraftProvider[]>([]);

  useEffect(() => {
    void window.roundtable.settings.get().then((nextSettings) => {
      setSettings(nextSettings);
      setProviders(nextSettings.configuredProviders);
    });
  }, []);

  async function saveAll() {
    const savedSettings = await window.roundtable.settings.save({
      ...settings,
      configuredProviders: providers
    });
    setSettings(savedSettings);
    setProviders(savedSettings.configuredProviders);
  }

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-6 px-8 py-10">
      <div>
        <div className="text-xs uppercase tracking-[0.3em] text-muted-foreground">Settings</div>
        <h1 className="mt-2 text-4xl font-semibold tracking-tight">Provider 池与本地偏好</h1>
      </div>

      <Card className="border-white/60 bg-white/80 shadow-xl">
        <CardHeader>
          <div className="flex items-center justify-between gap-4">
            <div>
              <CardTitle>Configured Providers</CardTitle>
              <CardDescription>默认空白。先在这里登记可用 Provider，建会时 Agent 再引用这些 Provider。</CardDescription>
            </div>
            <Button variant="outline" onClick={() => setProviders((current) => [...current, createDraftProvider()])}>
              <Plus className="size-4" />
              添加 Provider
            </Button>
          </div>
        </CardHeader>
        <CardContent className="grid gap-4">
          {providers.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-border bg-background/60 px-4 py-10 text-center text-sm text-muted-foreground">
              当前没有任何可用 Provider。先添加 ACP 或 API Provider，再去创建 Agent。
            </div>
          ) : null}

          {providers.map((provider, index) => (
            <div key={provider.id} className="grid gap-4 rounded-2xl border border-border bg-background/70 p-4 md:grid-cols-2 xl:grid-cols-4">
              <Field label="Provider 名称">
                <Input value={provider.name} onChange={(event) => updateProvider(index, { name: event.target.value }, setProviders)} />
              </Field>
              <Field label="接入方式">
                <Select
                  value={provider.kind}
                  onValueChange={(value: DraftProvider["kind"]) => {
                    const fallbackProvider = value === "acp" ? "codex" : "openai-compatible";
                    updateProvider(
                      index,
                      {
                        kind: value,
                        provider: fallbackProvider,
                        model: providerModelDefaults[fallbackProvider],
                        baseUrl: value === "api" ? defaultBaseUrl(fallbackProvider) : undefined,
                        apiKey: undefined
                      },
                      setProviders
                    );
                  }}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {providerKindOptions.map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              <Field label={provider.kind === "acp" ? "ACP 类型" : "API 协议"}>
                <Select
                  value={provider.provider}
                  onValueChange={(value: Provider) =>
                    updateProvider(
                      index,
                      {
                        provider: value,
                        model: providerModelDefaults[value],
                        baseUrl: provider.kind === "api" ? defaultBaseUrl(value) : undefined
                      },
                      setProviders
                    )
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {(provider.kind === "acp" ? acpProviderOptions : apiProviderOptions).map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              <Field label={provider.kind === "acp" ? "工具标识" : "默认模型"}>
                <Input
                  value={provider.kind === "acp" ? provider.provider : provider.model}
                  onChange={(event) =>
                    provider.kind === "api" && updateProvider(index, { model: event.target.value }, setProviders)
                  }
                  disabled={provider.kind === "acp"}
                />
              </Field>
              {provider.kind === "acp" ? (
                <>
                  <Field label="系统 CLI">
                    <Input value={provider.provider} disabled />
                  </Field>
                </>
              ) : (
                <>
                  <Field label="Base URL">
                    <Input value={provider.baseUrl ?? ""} onChange={(event) => updateProvider(index, { baseUrl: event.target.value }, setProviders)} />
                  </Field>
                  <Field label="API Key">
                    <Input value={provider.apiKey ?? ""} onChange={(event) => updateProvider(index, { apiKey: event.target.value }, setProviders)} />
                  </Field>
                </>
              )}
              <div className="flex items-end">
                <Button variant="ghost" onClick={() => setProviders((current) => current.filter((item) => item.id !== provider.id))}>
                  <Trash2 className="size-4" />
                  删除
                </Button>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      <Card className="border-white/60 bg-white/80 shadow-xl">
        <CardHeader>
          <CardTitle>本地偏好</CardTitle>
          <CardDescription>导出路径与最近工作目录等全局设置。</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-2">
          <Field label="导出目录">
            <Input
              value={settings.exportDirectory ?? ""}
              onChange={(event) => setSettings((current) => ({ ...current, exportDirectory: event.target.value }))}
            />
          </Field>
          <Field label="日志目录">
            <Input
              value={settings.logDirectory ?? ""}
              onChange={(event) => setSettings((current) => ({ ...current, logDirectory: event.target.value }))}
            />
          </Field>
          <Field label="最近工作目录">
            <Input
              value={settings.recentWorkspace ?? ""}
              onChange={(event) => setSettings((current) => ({ ...current, recentWorkspace: event.target.value }))}
            />
          </Field>
        </CardContent>
      </Card>

      <div className="flex justify-end">
        <Button size="lg" onClick={saveAll}>
          保存设置
        </Button>
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <Label>{label}</Label>
      {children}
    </div>
  );
}

function createDraftProvider(): DraftProvider {
  return {
    id: crypto.randomUUID(),
    name: "",
    kind: "acp",
    provider: "codex",
    model: providerModelDefaults.codex,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };
}

function updateProvider(
  index: number,
  patch: Partial<DraftProvider>,
  setProviders: React.Dispatch<React.SetStateAction<DraftProvider[]>>
) {
  setProviders((current) =>
    current.map((item, itemIndex) =>
      itemIndex === index ? { ...item, ...patch, updatedAt: new Date().toISOString() } : item
    )
  );
}

function defaultBaseUrl(provider: Provider): string | undefined {
  if (provider === "anthropic") {
    return "https://api.anthropic.com/v1/messages";
  }
  if (provider === "gemini-compatible") {
    return "https://generativelanguage.googleapis.com/v1beta/models";
  }
  if (provider === "openai-compatible") {
    return "https://api.openai.com/v1/chat/completions";
  }
  return undefined;
}
