import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";
import { modelStore } from "./scripts/model-store.ts";

const path = (relative: string) => fileURLToPath(new URL(relative, import.meta.url));

export default defineConfig({
  // Relative URLs, so the build works from any path or host.
  base: "./",
  // Plotly alone is about 1 MB.
  build: { chunkSizeWarningLimit: 1500 },
  plugins: [modelStore([path("./src/data"), path("../app/models")])],
  test: { include: ["tests/**/*.test.ts"] },
});
