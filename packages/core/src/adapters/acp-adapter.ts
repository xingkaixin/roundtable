import { spawn, type ChildProcess } from "node:child_process";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { createRequire } from "node:module";
import type {
  CreateTerminalRequest,
  CreateTerminalResponse,
  SessionNotification,
  TerminalOutputRequest,
  TerminalOutputResponse
} from "@agentclientprotocol/sdk";
import { serializeSessionContext } from "../serialize.js";
import { ensureCommand, getMergedCommandEnv, resolveCommand } from "../runtime-env.js";
import type { AgentAdapter, AgentPromptInput, AgentPromptResult } from "../types.js";

const require = createRequire(import.meta.url);
const MAX_TERMINAL_OUTPUT = 1024 * 1024;

export class ACPAdapter implements AgentAdapter {
  kind = "acp" as const;

  constructor(
    public agentId: string,
    private readonly provider: string
  ) {}

  async prepare(): Promise<void> {
    await ensureCommand(resolveAgentCommand(this.provider));
  }

  async prompt(input: AgentPromptInput): Promise<AgentPromptResult> {
    const acp = await import("@agentclientprotocol/sdk");
    const startedAt = Date.now();
    const workspaceDirectory = input.workspaceDirectory || process.cwd();
    const command = resolveAgentCommand(input.agent.provider);
    const shellCommand = await ensureCommand(command);
    const env = getMergedCommandEnv(await resolveAgentEnv(input.agent.provider, shellCommand));
    const prompt = serializeSessionContext(input.context, input.instruction);
    const processHandle = await startAcpProcess(input.agent.provider, env);
    const terminalRegistry = new TerminalRegistry(workspaceDirectory);
    const outputChunks: string[] = [];

    const outputWritable = new WritableStream<Uint8Array>({
      write(chunk) {
        return new Promise((resolve, reject) => {
          processHandle.stdin.write(Buffer.from(chunk), (error) => {
            if (error) {
              reject(error);
              return;
            }
            resolve();
          });
        });
      }
    });

    const inputReadable = new ReadableStream<Uint8Array>({
      start(controller) {
        processHandle.stdout.on("data", (chunk: Buffer) => controller.enqueue(new Uint8Array(chunk)));
        processHandle.stdout.on("end", () => controller.close());
        processHandle.stdout.on("error", (error) => controller.error(error));
      }
    });

    const stream = acp.ndJsonStream(outputWritable, inputReadable);
    const connection = new acp.ClientSideConnection(
      () => ({
        requestPermission: async (params: { options?: Array<{ optionId: string }> }) => ({
          outcome: {
            outcome: "selected" as const,
            optionId: params.options?.[0]?.optionId ?? "allow"
          }
        }),
        extMethod: async () => ({}),
        createTerminal: async (params: CreateTerminalRequest): Promise<CreateTerminalResponse> =>
          terminalRegistry.create(params),
        terminalOutput: async (params: TerminalOutputRequest): Promise<TerminalOutputResponse> =>
          terminalRegistry.output(params.terminalId),
        waitForTerminalExit: async (params: { terminalId: string }) => terminalRegistry.waitForExit(params.terminalId),
        killTerminal: async (params: { terminalId: string }) => {
          terminalRegistry.kill(params.terminalId);
          return {};
        },
        releaseTerminal: async (params: { terminalId: string }) => {
          terminalRegistry.release(params.terminalId);
          return {};
        },
        readTextFile: async (params: { path: string }) => {
          try {
            return { content: await readFile(params.path, "utf8") };
          } catch {
            return { content: "" };
          }
        },
        sessionUpdate: async (notification: SessionNotification) => {
          const update = notification.update;
          if (
            update?.sessionUpdate === "agent_message_chunk" &&
            update.content?.type === "text" &&
            typeof update.content.text === "string"
          ) {
            outputChunks.push(update.content.text);
          }
        }
      }),
      stream
    );

    try {
      await connection.initialize({
        clientCapabilities: {},
        protocolVersion: 1
      });

      const session = await connection.newSession({
        cwd: workspaceDirectory,
        mcpServers: []
      });

      await connection.prompt({
        sessionId: session.sessionId,
        prompt: [{ type: "text", text: prompt }]
      });

      const content = outputChunks.join("").trim();
      return {
        content,
        rawOutput: content,
        durationMs: Date.now() - startedAt,
        metadata: {
          provider: input.agent.provider,
          workspaceDirectory
        }
      };
    } catch (error) {
      const partial = outputChunks.join("").trim();
      if (partial) {
        return {
          content: partial,
          rawOutput: partial,
          durationMs: Date.now() - startedAt,
          metadata: {
            provider: input.agent.provider,
            workspaceDirectory,
            partial: true
          }
        };
      }
      throw error;
    } finally {
      terminalRegistry.dispose();
      processHandle.dispose();
    }
  }

  async dispose(): Promise<void> {}
}

class TerminalRegistry {
  private terminals = new Map<
    string,
    {
      proc: ChildProcess;
      output: string;
      truncated: boolean;
      exitCode: number | null;
      signal: NodeJS.Signals | null;
    }
  >();
  private counter = 0;

  constructor(private readonly workspaceDirectory: string) {}

  create(params: { command: string; args?: string[]; cwd?: string | null }) {
    const terminalId = `terminal-${++this.counter}`;
    const proc = spawn(params.command, params.args ?? [], {
      cwd: params.cwd || this.workspaceDirectory,
      env: getMergedCommandEnv(),
      stdio: ["pipe", "pipe", "pipe"],
      shell: true
    });
    const terminal = {
      proc,
      output: "",
      truncated: false,
      exitCode: null as number | null,
      signal: null as NodeJS.Signals | null
    };
    const append = (chunk: Buffer) => {
      if (terminal.output.length >= MAX_TERMINAL_OUTPUT) {
        terminal.truncated = true;
        return;
      }
      terminal.output += chunk.toString();
      if (terminal.output.length > MAX_TERMINAL_OUTPUT) {
        terminal.output = terminal.output.slice(0, MAX_TERMINAL_OUTPUT);
        terminal.truncated = true;
      }
    };
    proc.stdout?.on("data", append);
    proc.stderr?.on("data", append);
    proc.on("close", (exitCode, signal) => {
      terminal.exitCode = exitCode;
      terminal.signal = signal;
    });
    this.terminals.set(terminalId, terminal);
    return { terminalId };
  }

  output(terminalId: string) {
    const terminal = this.terminals.get(terminalId);
    return {
      output: terminal?.output ?? "",
      truncated: terminal?.truncated ?? false,
      ...(terminal && (terminal.exitCode !== null || terminal.signal !== null)
        ? {
            exitStatus: {
              exitCode: terminal.exitCode,
              signal: terminal.signal ?? null
            }
          }
        : {})
    };
  }

  waitForExit(terminalId: string) {
    const terminal = this.terminals.get(terminalId);
    if (!terminal) {
      return { exitCode: -1 };
    }
    if (terminal.exitCode !== null || terminal.signal !== null) {
      return {
        exitCode: terminal.exitCode,
        signal: terminal.signal ?? null
      };
    }
    return new Promise<{ exitCode: number | null; signal: NodeJS.Signals | null }>((resolve) => {
      terminal.proc.on("close", (exitCode, signal) => {
        resolve({ exitCode, signal });
      });
    });
  }

  kill(terminalId: string): void {
    const terminal = this.terminals.get(terminalId);
    if (terminal?.proc.exitCode === null) {
      terminal.proc.kill();
    }
  }

  release(terminalId: string): void {
    this.kill(terminalId);
    this.terminals.delete(terminalId);
  }

  dispose(): void {
    for (const terminalId of this.terminals.keys()) {
      this.release(terminalId);
    }
  }
}

function resolveAgentCommand(provider: string): string {
  if (provider === "claude") return "claude";
  if (provider === "codex") return "codex";
  if (provider === "gemini") return "gemini";
  if (provider === "kimi") return "kimi";
  throw new Error(`ACP provider 不受支持: ${provider}`);
}

async function resolveAgentEnv(provider: string, commandPath: string): Promise<Record<string, string>> {
  if (provider === "claude") {
    return {
      CLAUDE_CODE_EXECUTABLE: commandPath
    };
  }
  return {};
}

async function startAcpProcess(provider: string, env: NodeJS.ProcessEnv) {
  if (provider === "gemini") {
    const command = await ensureCommand("gemini");
    return spawnManaged(command, ["--acp"], env);
  }

  if (provider === "kimi") {
    const command = await ensureCommand("kimi");
    return spawnManaged(command, ["acp"], env);
  }

  const extension = resolveAcpExtension(provider);
  if (extension.native) {
    return spawnManaged(extension.path, [], env);
  }

  const nodePath = (await resolveCommand("node")) || process.execPath;
  return spawnManaged(nodePath, [extension.path], env);
}

function spawnManaged(command: string, args: string[], env: NodeJS.ProcessEnv) {
  const proc = spawn(command, args, {
    env,
    stdio: ["pipe", "pipe", "pipe"]
  });
  let stderr = "";
  proc.stderr?.on("data", (chunk: Buffer) => {
    stderr += chunk.toString();
  });
  return {
    stdout: proc.stdout!,
    stdin: proc.stdin!,
    dispose() {
      if (proc.exitCode === null) {
        proc.kill();
      }
    },
    get stderr() {
      return stderr.trim();
    }
  };
}

function resolveAcpExtension(provider: string): { path: string; native: boolean } {
  if (provider === "claude") {
    const packagePath = require.resolve("acp-extension-claude/package.json");
    return {
      path: path.join(path.dirname(packagePath), "dist/index.js"),
      native: false
    };
  }

  if (provider === "codex") {
    const packageName = `acp-extension-codex-${process.platform}-${process.arch}`;
    const packagePath = require.resolve(`${packageName}/package.json`);
    return {
      path: path.join(path.dirname(packagePath), "bin", process.platform === "win32" ? "acp-extension-codex.exe" : "acp-extension-codex"),
      native: true
    };
  }

  throw new Error(`ACP extension 不受支持: ${provider}`);
}
