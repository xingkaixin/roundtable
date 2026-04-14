import { copyFile, mkdir, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawn } from "node:child_process";

const rootDir = path.dirname(fileURLToPath(new URL("../package.json", import.meta.url)));
const desktopDir = path.join(rootDir, "apps", "desktop");
const runtimeDir = path.join(rootDir, "dist", "desktop", "app");
const assetsDir = path.join(rootDir, "dist", "desktop", "assets");
const runtimePackageJsonPath = path.join(runtimeDir, "package.json");
const runtimeNodeModulesPath = path.join(runtimeDir, "node_modules");
const desktopNodeModulesPath = path.join(desktopDir, "node_modules");
const sourceLogoSvgPath = path.join(rootDir, "logo.svg");
const targetLogoSvgPath = path.join(assetsDir, "logo.svg");
const targetDockLogoSvgPath = path.join(assetsDir, "logo-dock.svg");
const targetLogoPngPath = path.join(assetsDir, "logo-dock.png");

async function run(command, args, cwd) {
  await new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd,
      stdio: "inherit"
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

await mkdir(runtimeDir, { recursive: true });
await mkdir(assetsDir, { recursive: true });
await copyFile(sourceLogoSvgPath, targetLogoSvgPath);
await writeFile(targetDockLogoSvgPath, await createDockIconSvg(sourceLogoSvgPath), "utf8");

if (process.platform === "darwin") {
  await run("sips", ["-s", "format", "png", targetDockLogoSvgPath, "--out", targetLogoPngPath], rootDir);
}

const desktopPackageJson = JSON.parse(
  await readFile(path.join(desktopDir, "package.json"), "utf8")
);

await writeFile(
  runtimePackageJsonPath,
  JSON.stringify(
    {
      name: `${desktopPackageJson.name}-runtime`,
      private: true,
      type: "module"
    },
    null,
    2
  ) + "\n",
  "utf8"
);

if (existsSync(runtimeNodeModulesPath)) {
  await rm(runtimeNodeModulesPath, { recursive: true, force: true });
}

const relativeTarget = path.relative(runtimeDir, desktopNodeModulesPath);
await symlink(relativeTarget, runtimeNodeModulesPath, "junction");

async function createDockIconSvg(sourcePath) {
  const source = await readFile(sourcePath, "utf8");
  const svgOpenTagMatch = source.match(/<svg[^>]*>/);
  if (!svgOpenTagMatch) {
    throw new Error("invalid logo.svg");
  }
  const svgOpenTag = svgOpenTagMatch[0];
  const inner = source
    .replace(svgOpenTag, "")
    .replace(/<\/svg>\s*$/, "")
    .trim();

  return [
    svgOpenTag,
    '  <rect x="8" y="8" width="184" height="184" rx="44" fill="#FFFFFF"/>',
    inner,
    "</svg>"
  ].join("\n");
}
