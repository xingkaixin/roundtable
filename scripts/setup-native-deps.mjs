import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { spawn } from "node:child_process";

const rootDir = path.dirname(fileURLToPath(new URL("../package.json", import.meta.url)));
const require = createRequire(import.meta.url);

async function run(command, args, cwd) {
  await new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd,
      stdio: "inherit",
      shell: false
    });
    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0) {
        resolve();
        return;
      }
      reject(new Error(`${command} ${args.join(" ")} failed with code ${code ?? "unknown"}`));
    });
  });
}

async function ensureElectronBinary() {
  const electronPkg = path.dirname(
    require.resolve("electron/package.json", {
      paths: [path.join(rootDir, "apps/desktop")]
    })
  );
  const distPath = path.join(electronPkg, "dist", "Electron.app");

  if (existsSync(distPath)) {
    console.log("[native-setup] electron binary already present");
    return;
  }

  console.log("[native-setup] installing electron binary");
  await run(process.execPath, [path.join(electronPkg, "install.js")], electronPkg);
}

async function ensureBetterSqlite3Binding() {
  const sqlitePkg = path.dirname(
    require.resolve("better-sqlite3/package.json", {
      paths: [path.join(rootDir, "apps/desktop")]
    })
  );
  const bindingPath = path.join(
    sqlitePkg,
    "build",
    "Release",
    "better_sqlite3.node"
  );

  if (existsSync(bindingPath)) {
    console.log("[native-setup] better-sqlite3 binding already present");
    return;
  }

  console.log("[native-setup] building better-sqlite3 native binding");
  await run("npm", ["run", "build-release"], sqlitePkg);
}

await ensureElectronBinary();
await ensureBetterSqlite3Binding();
