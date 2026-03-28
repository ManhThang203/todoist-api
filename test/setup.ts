import { execSync } from "node:child_process";
import { beforeAll } from "vitest";

beforeAll(() => {
  execSync("npx prisma migrate deploy", {
    stdio: "inherit",
    env: process.env,
    cwd: process.cwd(),
  });
});
