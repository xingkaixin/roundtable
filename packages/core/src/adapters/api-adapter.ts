import type { AppSettings } from "@roundtable/shared";
import { serializeSessionContext } from "../serialize.js";
import type { AgentAdapter, AgentPromptInput, AgentPromptResult } from "../types.js";

type ApiAdapterOptions = {
  settings: AppSettings;
};

export class APIAdapter implements AgentAdapter {
  kind = "api" as const;
  private readonly settings: AppSettings;

  constructor(public agentId: string, options: ApiAdapterOptions) {
    this.settings = options.settings;
  }

  async prepare(): Promise<void> {}

  async prompt(input: AgentPromptInput): Promise<AgentPromptResult> {
    const apiKey =
      input.agent.apiKey || this.settings.providerApiKeys[input.agent.provider] || "";
    const startedAt = Date.now();

    if (!apiKey) {
      throw new Error(`缺少 ${input.agent.provider} 的 API Key`);
    }

    const body = {
      model: input.agent.model,
      messages: [
        {
          role: "system",
          content: input.agent.systemPrompt || "你正在参与一个圆桌讨论，请遵循主持人给出的规则。"
        },
        {
          role: "user",
          content: serializeSessionContext(input.context, input.instruction)
        }
      ]
    };

    if (input.agent.provider === "anthropic") {
      const response = await fetch(input.agent.baseUrl || "https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-api-key": apiKey,
          "anthropic-version": "2023-06-01"
        },
        body: JSON.stringify({
          model: input.agent.model,
          max_tokens: 2048,
          system: input.agent.systemPrompt || "你正在参与一个圆桌讨论。",
          messages: [{ role: "user", content: serializeSessionContext(input.context, input.instruction) }]
        })
      });
      const json = (await response.json()) as { content?: Array<{ text?: string }>; error?: { message?: string } };
      if (!response.ok) {
        throw new Error(json.error?.message || "Anthropic 请求失败");
      }
      return {
        content: json.content?.map((item) => item.text || "").join("\n").trim() || "",
        durationMs: Date.now() - startedAt,
        metadata: { provider: input.agent.provider }
      };
    }

    if (input.agent.provider === "gemini-compatible") {
      const endpoint = `${input.agent.baseUrl || "https://generativelanguage.googleapis.com/v1beta/models"}/${input.agent.model}:generateContent?key=${apiKey}`;
      const response = await fetch(endpoint, {
        method: "POST",
        headers: {
          "content-type": "application/json"
        },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{ text: input.agent.systemPrompt || "你正在参与一个圆桌讨论。" }]
          },
          contents: [
            {
              role: "user",
              parts: [{ text: serializeSessionContext(input.context, input.instruction) }]
            }
          ]
        })
      });
      const json = (await response.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        error?: { message?: string };
      };
      if (!response.ok) {
        throw new Error(json.error?.message || "Gemini 请求失败");
      }
      return {
        content:
          json.candidates?.[0]?.content?.parts?.map((item) => item.text || "").join("\n").trim() || "",
        durationMs: Date.now() - startedAt,
        metadata: { provider: input.agent.provider }
      };
    }

    const response = await fetch(input.agent.baseUrl || "https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${apiKey}`
      },
      body: JSON.stringify(body)
    });

    const json = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
      error?: { message?: string };
    };
    if (!response.ok) {
      throw new Error(json.error?.message || "OpenAI Compatible 请求失败");
    }

    return {
      content: json.choices?.[0]?.message?.content?.trim() || "",
      durationMs: Date.now() - startedAt,
      metadata: { provider: input.agent.provider }
    };
  }

  async dispose(): Promise<void> {}
}
