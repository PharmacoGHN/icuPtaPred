import { defineConfig } from "vitest/config";

export default defineConfig({
  // Relative URLs, so the build works from any path or host.
  base: "./",
  // Plotly alone is about 1 MB.
  build: { chunkSizeWarningLimit: 1500 },
  test: { include: ["tests/**/*.test.ts"] },
});
