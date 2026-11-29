import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { tsconfigPaths: true }, // understand "@/lib/..." imports
  test: { environment: "node" },
});
