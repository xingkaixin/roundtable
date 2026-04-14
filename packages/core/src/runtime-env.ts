import { access } from "node:fs/promises";
import { execSync } from "node:child_process";
import path from "node:path";

let cachedLoginShellEnv: Record<string, string> | null = null;

export function getLoginShellEnv(): Record<string, string> {
  if (cachedLoginShellEnv) {
    return cachedLoginShellEnv;
  }

  const shells = [process.env.SHELL, "zsh", "bash"].filter(Boolean) as string[];
  for (const shell of shells) {
    try {
      const raw = execSync(`${shell} -lic "env"`, {
        encoding: "utf8",
        timeout: 5_000,
        stdio: ["pipe", "pipe", "pipe"]
      }).trim();
      const env = Object.fromEntries(
        raw
          .split("\n")
          .map((line) => {
            const index = line.indexOf("=");
            return index > 0 ? [line.slice(0, index), line.slice(index + 1)] : null;
          })
          .filter((entry): entry is [string, string] => Array.isArray(entry))
      );
      if (env.PATH) {
        cachedLoginShellEnv = env;
        return env;
      }
    } catch {
      continue;
    }
  }

  cachedLoginShellEnv = {};
  return cachedLoginShellEnv;
}

export async function resolveCommand(command: string): Promise<string | null> {
  const pathEnv = getPathEnv();
  for (const segment of pathEnv.split(path.delimiter).filter(Boolean)) {
    const fullPath = path.join(segment, command);
    try {
      await access(fullPath);
      return fullPath;
    } catch {
      continue;
    }
  }
  return null;
}

export async function ensureCommand(command: string): Promise<string> {
  const resolved = await resolveCommand(command);
  if (!resolved) {
    throw new Error(`未找到命令: ${command}`);
  }
  return resolved;
}

export function getMergedCommandEnv(extra: Record<string, string | undefined> = {}): NodeJS.ProcessEnv {
  return {
    ...process.env,
    ...getLoginShellEnv(),
    ...extra
  };
}

function getPathEnv(): string {
  return getLoginShellEnv().PATH || process.env.PATH || "";
}
