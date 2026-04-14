import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawn } from "node:child_process";

const rootDir = path.dirname(fileURLToPath(new URL("../package.json", import.meta.url)));
const sqliteDir = path.join(
  rootDir,
  "node_modules/.pnpm/better-sqlite3@12.9.0/node_modules/better-sqlite3"
);

await new Promise((resolve, reject) => {
  const shell = process.env.SHELL || "/bin/zsh";
  const child = spawn(shell, ["-lc", "npm run build-release"], {
    cwd: sqliteDir,
    stdio: "inherit"
  });
  child.on("error", reject);
  child.on("close", (code) => {
    if (code === 0) {
      resolve();
      return;
    }
    reject(new Error(`better-sqlite3 node rebuild failed with code ${code ?? "unknown"}`));
  });
});
