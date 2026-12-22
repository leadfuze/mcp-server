#!/usr/bin/env node
/**
 * LeadFuze MCP server.
 *   Hosted:  node dist/index.js --http [--port 3000]     people sign in with LeadFuze (OAuth) or send an API key as the bearer
 *   Local:   LEADFUZE_API_KEY=lfz_... node dist/index.js  stdio, for MCP clients that start a program
 */
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { createApp } from "./http.js";
import { createServer } from "./server.js";

const args = process.argv.slice(2);

if (args.includes("--http")) {
  const i = args.indexOf("--port");
  const port = Number(i >= 0 ? args[i + 1] : process.env.PORT ?? 3000);
  const http = createApp().listen(port, () => console.log(`LeadFuze MCP server on port ${port}`));
  process.on("SIGTERM", () => http.close(() => process.exit(0)));
} else {
  const key = process.env.LEADFUZE_API_KEY;
  if (!key) {
    console.error("Set LEADFUZE_API_KEY to an API key from LeadFuze (Settings, API).");
    process.exit(1);
  }
  await createServer(key).connect(new StdioServerTransport());
}
