import "dotenv/config";

import { loadEnv } from "@/config/env.js";
import { createApp } from "@/app.js";

const { PORT } = loadEnv();
const app = createApp();

app.listen(PORT, () => {
  console.log(`todoist-api listening on http://localhost:${PORT}`);
});
