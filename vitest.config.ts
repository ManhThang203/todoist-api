import path from "node:path";
import { fileURLToPath } from "node:url";

import { defineConfig } from "vitest/config";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "src"),
    },
  },
  test: {
    globals: true,
    environment: "node",
    setupFiles: ["./test/setup.ts"],
    fileParallelism: false,
    env: {
      DATABASE_URL: process.env.TEST_DATABASE_URL ?? "mysql://admin:admin@localhost:3306/todoist_test",
      JWT_SECRET: process.env.JWT_SECRET ?? "test-jwt-secret-min-32-characters-long",
      NODE_ENV: "test",
    },
  },
});
