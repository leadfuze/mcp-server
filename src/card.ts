/** The result card: one self-contained HTML page (built from ui/ by scripts/build-card.mjs) that ChatGPT and Claude show next to an answer. */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { Identity } from "./auth.js";
import { config, resourceUrl } from "./config.js";

/** Hosts cache the card by address: bump the number when the card changes. */
export const CARD_URI = "ui://leadfuze/results-1.html";
const MIME = "text/html;profile=mcp-app";

let html: string | undefined;
export const cardHtml = () => (html ??= readFileSync(new URL("./card.html", import.meta.url), "utf8"));

/** The app that signed in, from its client metadata address or its user agent. */
function host(clientId = ""): string {
  try {
    return new URL(clientId).hostname;
  } catch {
    return ""; /* a registered client, not a metadata address */
  }
}
const on = (h: string, d: string) => h === d || h.endsWith(`.${d}`);

export function isClaude(clientId = "", userAgent = ""): boolean {
  const h = host(clientId);
  return on(h, "claude.ai") || on(h, "claude.com") || /^Claude-User|claude-code/i.test(userAgent);
}

/** Each host wants its own form of a dedicated origin for the card; the app that signed in tells us which. */
export function cardDomain(clientId = "", userAgent = ""): string | undefined {
  const h = host(clientId);
  if (on(h, "chatgpt.com") || on(h, "openai.com") || /openai/i.test(userAgent)) return config.publicUrl;
  if (isClaude(clientId, userAgent))
    return `${createHash("sha256").update(resourceUrl()).digest("hex").slice(0, 32)}.claudemcpcontent.com`;
  return undefined;
}

export function registerCard(server: McpServer, identity?: Identity, userAgent?: string, visitors = true) {
  const domain = cardDomain(identity?.client_id, userAgent);
  const ui = { prefersBorder: true, csp: { connectDomains: [], resourceDomains: [] }, ...(domain ? { domain } : {}) };
  const description = visitors
    ? "Shows LeadFuze results: leads, contact profiles, companies, validation results, intent topics and website visitors."
    : "Shows LeadFuze results: leads, contact profiles, companies, validation results and intent topics.";
  server.registerResource("LeadFuze results", CARD_URI, { title: "LeadFuze results", description, mimeType: MIME, _meta: { ui } }, async () => ({
    contents: [{ uri: CARD_URI, mimeType: MIME, text: cardHtml(), _meta: { ui, "openai/widgetDescription": description } }],
  }));
}
