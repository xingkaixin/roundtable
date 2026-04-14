import { defineConfig } from "electron-vite";
import react from "@vitejs/plugin-react";
import path from "node:path";

export default defineConfig({
  main: {
    build: {
      outDir: path.resolve(__dirname, "../../dist/desktop/app/main"),
      emptyOutDir: true,
      rollupOptions: {
        external: ["better-sqlite3"]
      }
    },
    resolve: {
      alias: {
        "@roundtable/shared": path.resolve(__dirname, "../../packages/shared/src/index.ts"),
        "@roundtable/core": path.resolve(__dirname, "../../packages/core/src/index.ts"),
        "@roundtable/db": path.resolve(__dirname, "../../packages/db/src/index.ts")
      }
    }
  },
  preload: {
    build: {
      outDir: path.resolve(__dirname, "../../dist/desktop/app/preload")
    },
    resolve: {
      alias: {
        "@roundtable/shared": path.resolve(__dirname, "../../packages/shared/src/index.ts")
      }
    }
  },
  renderer: {
    build: {
      outDir: path.resolve(__dirname, "../../dist/desktop/app/renderer")
    },
    plugins: [react()],
    resolve: {
      alias: {
        "@": path.resolve(__dirname, "./src/renderer/src"),
        "@roundtable/shared": path.resolve(__dirname, "../../packages/shared/src/index.ts")
      }
    }
  }
});
