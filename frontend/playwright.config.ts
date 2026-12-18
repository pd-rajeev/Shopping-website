import { defineConfig } from "@playwright/test";
import { resolve } from "node:path";

const reuseExistingServer = process.env.SOUNDARYA_E2E_REUSE_SERVERS === "1";

export default defineConfig({
  testDir: "./tests",
  workers: 2,
  timeout: 45_000,
  use: {
    baseURL: "http://127.0.0.1:3000",
    channel: process.env.SOUNDARYA_BROWSER_CHANNEL,
    screenshot: "only-on-failure",
  },
  webServer: [
    {
      cwd: resolve(__dirname, "../backend"),
      command: "uv run --locked uvicorn app.main:app --host 127.0.0.1 --port 8000",
      url: "http://127.0.0.1:8000/healthz",
      reuseExistingServer,
      env: {
        SOUNDARYA_DEMO_CATALOG: "true",
        SOUNDARYA_MONGO_URI: "",
        SOUNDARYA_SITE_ORIGIN: "http://127.0.0.1:3000",
        UV_CACHE_DIR: resolve(__dirname, "../.uv-cache"),
      },
      timeout: 60_000,
    },
    {
      command: "node ./node_modules/next/dist/bin/next start --hostname 127.0.0.1",
      url: "http://127.0.0.1:3000",
      reuseExistingServer,
      env: { NEXT_TELEMETRY_DISABLED: "1" },
      timeout: 120_000,
    },
  ],
});
