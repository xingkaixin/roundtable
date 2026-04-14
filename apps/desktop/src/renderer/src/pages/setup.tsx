import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Plus, Trash2 } from "lucide-react";
import type { AppSettings, ConfiguredProvider, CreateMeetingInput } from "@roundtable/shared";
import { avatarPalette } from "@/lib/constants";
import { Button, Card, CardContent, CardDescription, CardHeader, CardTitle, Input, Label, Select, SelectContent, SelectItem, SelectTrigger, SelectValue, Textarea } from "@/components/ui";

type DraftAgent = {
  id: string;
  name: string;
  role: string;
  personality: string;
  providerConfigId: string;
  avatarColor: string;
};

type DraftResource = {
  id: string;
  type: "file" | "directory" | "url" | "text";
  label: string;
  value: string;
  note?: string;
};

const emptySettings: AppSettings = {
  configuredProviders: [],
  defaultModels: {},
  providerApiKeys: {}
};

export function SetupPage() {
  const navigate = useNavigate();
  const [settings, setSettings] = useState<AppSettings>(emptySettings);
  const [title, setTitle] = useState("Vibe Coding 架构方向讨论");
  const [topic, setTopic] = useState("为 Roundtable 设计可落地的桌面产品方案");
  const [workspaceDirectory, setWorkspaceDirectory] = useState("");
  const [totalRounds, setTotalRounds] = useState(3);
  const [agents, setAgents] = useState<DraftAgent[]>([]);
  const [resources, setResources] = useState<DraftResource[]>([]);

  useEffect(() => {
    void window.roundtable.settings.get().then((nextSettings) => {
      setSettings(nextSettings);
      setWorkspaceDirectory(nextSettings.recentWorkspace ?? "");
      if (nextSettings.configuredProviders.length > 0) {
        setAgents([
          createDraftAgent("主持架构", nextSettings.configuredProviders[0]!.id),
          createDraftAgent("工程实现", nextSettings.configuredProviders[0]!.id)
        ]);
      } else {
        setAgents([]);
      }
    });
  }, []);

  const providers = settings.configuredProviders;

  async function createMeeting() {
    const resolvedAgents: CreateMeetingInput["agents"] = [];
    for (const agent of agents) {
      const resolved = resolveMeetingAgent(agent, providers);
      if (resolved) {
        resolvedAgents.push(resolved);
      }
    }

    const detail = await window.roundtable.meetings.create({
      title,
      topic,
      workspaceDirectory: workspaceDirectory.trim() || undefined,
      totalRounds,
      agents: resolvedAgents,
      resources
    });
    if (workspaceDirectory.trim() && workspaceDirectory.trim() !== settings.recentWorkspace) {
      const nextSettings = await window.roundtable.settings.save({
        ...settings,
        recentWorkspace: workspaceDirectory.trim()
      });
      setSettings(nextSettings);
    }
    navigate(`/session/${detail.meeting.id}`);
  }

  const canCreate =
    providers.length > 0 &&
    agents.length > 0 &&
    agents.every((agent) => agent.name.trim() && agent.role.trim() && agent.providerConfigId);

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-6 px-8 py-10">
      <div>
        <div className="text-xs uppercase tracking-[0.3em] text-muted-foreground">Setup</div>
        <h1 className="mt-2 text-4xl font-semibold tracking-tight">配置一场新的圆桌会议</h1>
      </div>

      {providers.length === 0 ? (
        <Card className="border-white/60 bg-white/80 shadow-xl">
          <CardHeader>
            <CardTitle>先配置 Provider</CardTitle>
            <CardDescription>当前 Provider 池为空。先去设置页添加 ACP 或 API Provider，再回来配置 Agent。</CardDescription>
          </CardHeader>
        </Card>
      ) : null}

      <div className="grid gap-6 xl:grid-cols-[1.1fr_0.9fr]">
        <Card className="border-white/60 bg-white/80 shadow-xl">
          <CardHeader>
            <CardTitle>基础信息</CardTitle>
            <CardDescription>定义本次会议的议题、轮数和目标。</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4">
            <Field label="会议标题">
              <Input value={title} onChange={(event) => setTitle(event.target.value)} />
            </Field>
            <Field label="议题">
              <Textarea value={topic} onChange={(event) => setTopic(event.target.value)} />
            </Field>
            <Field label="本次会议工作目录">
              <div className="flex gap-2">
                <Input value={workspaceDirectory} onChange={(event) => setWorkspaceDirectory(event.target.value)} />
                <Button
                  type="button"
                  variant="outline"
                  onClick={() =>
                    void window.roundtable.system.pickDirectory().then((selection) => {
                      if (!selection.canceled && selection.paths[0]) {
                        setWorkspaceDirectory(selection.paths[0]);
                      }
                    })
                  }
                >
                  选择目录
                </Button>
              </div>
            </Field>
            <Field label="总轮数">
              <Input type="number" min={1} max={12} value={totalRounds} onChange={(event) => setTotalRounds(Number(event.target.value))} />
            </Field>
          </CardContent>
        </Card>

        <Card className="border-white/60 bg-white/80 shadow-xl">
          <CardHeader>
            <CardTitle>资源</CardTitle>
            <CardDescription>先录入初始资源，会议过程中还可以继续补充。</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            {resources.map((resource, index) => (
              <div key={resource.id} className="grid gap-3 rounded-2xl border border-border bg-background/70 p-4">
                <Field label="类型">
                  <Select
                    value={resource.type}
                    onValueChange={(value: DraftResource["type"]) =>
                      setResources((current) => current.map((item, itemIndex) => (itemIndex === index ? { ...item, type: value } : item)))
                    }
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="text">text</SelectItem>
                      <SelectItem value="url">url</SelectItem>
                      <SelectItem value="file">file</SelectItem>
                      <SelectItem value="directory">directory</SelectItem>
                    </SelectContent>
                  </Select>
                </Field>
                <Field label="名称">
                  <Input
                    value={resource.label}
                    onChange={(event) =>
                      setResources((current) => current.map((item, itemIndex) => (itemIndex === index ? { ...item, label: event.target.value } : item)))
                    }
                  />
                </Field>
                <Field label="内容 / 路径 / 链接">
                  <Textarea
                    value={resource.value}
                    onChange={(event) =>
                      setResources((current) => current.map((item, itemIndex) => (itemIndex === index ? { ...item, value: event.target.value } : item)))
                    }
                  />
                </Field>
                <Button variant="ghost" onClick={() => setResources((current) => current.filter((item) => item.id !== resource.id))}>
                  <Trash2 className="size-4" />
                  删除资源
                </Button>
              </div>
            ))}
            <Button variant="outline" onClick={() => setResources((current) => [...current, createDraftResource()])}>
              <Plus className="size-4" />
              添加资源
            </Button>
          </CardContent>
        </Card>
      </div>

      <Card className="border-white/60 bg-white/80 shadow-xl">
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle>参与者</CardTitle>
              <CardDescription>Agent 的名字、角色和个性在这里定义，底层能力来自你已经配置好的 Provider。</CardDescription>
            </div>
            <Button
              variant="outline"
              onClick={() =>
                providers.length > 0 &&
                setAgents((current) => [...current, createDraftAgent(`Agent ${current.length + 1}`, providers[0]!.id)])
              }
              disabled={providers.length === 0}
            >
              <Plus className="size-4" />
              新增 Agent
            </Button>
          </div>
        </CardHeader>
        <CardContent className="grid gap-4">
          {agents.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-border bg-background/60 px-4 py-10 text-center text-sm text-muted-foreground">
              当前没有 Agent。先配置 Provider，再添加 Agent。
            </div>
          ) : null}
          {agents.map((agent, index) => (
            <div key={agent.id} className="grid gap-4 rounded-2xl border border-border bg-background/70 p-4 md:grid-cols-2 xl:grid-cols-4">
              <Field label="Agent 名称">
                <Input value={agent.name} onChange={(event) => updateAgent(index, { name: event.target.value }, setAgents)} />
              </Field>
              <Field label="角色">
                <Input value={agent.role} onChange={(event) => updateAgent(index, { role: event.target.value }, setAgents)} />
              </Field>
              <Field label="Provider">
                <Select
                  value={agent.providerConfigId}
                  onValueChange={(value) => updateAgent(index, { providerConfigId: value }, setAgents)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {providers.map((provider) => (
                      <SelectItem key={provider.id} value={provider.id}>
                        {provider.name} · {provider.kind.toUpperCase()} · {provider.kind === "acp" ? provider.provider : provider.model}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              <Field label="头像色">
                <Select value={agent.avatarColor} onValueChange={(value) => updateAgent(index, { avatarColor: value }, setAgents)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {avatarPalette.map((color) => (
                      <SelectItem key={color} value={color}>
                        {color}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              <div className="md:col-span-2 xl:col-span-3">
                <Field label="个性 / 系统提示">
                  <Textarea
                    value={agent.personality}
                    onChange={(event) => updateAgent(index, { personality: event.target.value }, setAgents)}
                  />
                </Field>
              </div>
              <div className="flex items-end">
                <Button variant="ghost" onClick={() => setAgents((current) => current.filter((item) => item.id !== agent.id))} disabled={agents.length <= 1}>
                  <Trash2 className="size-4" />
                  删除
                </Button>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      <div className="flex justify-end">
        <Button size="lg" onClick={createMeeting} disabled={!canCreate}>
          创建会议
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

function createDraftAgent(role: string, providerConfigId: string): DraftAgent {
  return {
    id: crypto.randomUUID(),
    name: `Agent ${Math.random().toString(36).slice(2, 5)}`,
    role,
    personality: "",
    providerConfigId,
    avatarColor: avatarPalette[Math.floor(Math.random() * avatarPalette.length)]!
  };
}

function createDraftResource(): DraftResource {
  return {
    id: crypto.randomUUID(),
    type: "text",
    label: "",
    value: ""
  };
}

function updateAgent(
  index: number,
  patch: Partial<DraftAgent>,
  setAgents: React.Dispatch<React.SetStateAction<DraftAgent[]>>
) {
  setAgents((current) => current.map((item, itemIndex) => (itemIndex === index ? { ...item, ...patch } : item)));
}

function resolveMeetingAgent(
  agent: DraftAgent,
  providers: ConfiguredProvider[]
): CreateMeetingInput["agents"][number] | null {
  const provider = providers.find((item) => item.id === agent.providerConfigId);
  if (!provider) {
    return null;
  }

  return {
    id: agent.id,
    providerConfigId: provider.id,
    name: agent.name,
    role: agent.role,
    kind: provider.kind,
    provider: provider.provider,
    model: provider.model,
    avatarColor: agent.avatarColor,
    apiKey: provider.apiKey,
    baseUrl: provider.baseUrl,
    systemPrompt: agent.personality || undefined
  } satisfies CreateMeetingInput["agents"][number];
}
