import { defineConfig } from "@playwright/test";

const url = "http://127.0.0.1:41782";

export default defineConfig({
  testDir: "./tests/navegador",
  workers: 2,
  reporter: "list",
  use: {
    baseURL: url,
    viewport: { width: 1440, height: 1000 },
    trace: "retain-on-failure",
  },
  webServer: {
    command: "node tests/servidor.mjs",
    url,
  },
});
