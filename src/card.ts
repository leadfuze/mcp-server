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

/** Each host wants its own form of a dedicated origin for the card; the app that signed in tells us which. */
export function cardDomain(clientId = "", userAgent = ""): string | undefined {
  let host = "";
  try {
    host = new URL(clientId).hostname;
  } catch {
    /* a registered client, not a metadata address */
  }
  const is = (d: string) => host === d || host.endsWith(`.${d}`);
  if (is("chatgpt.com") || is("openai.com") || /openai/i.test(userAgent)) return config.publicUrl;
  if (is("claude.ai") || is("claude.com") || /^Claude-User/i.test(userAgent))
    return `${createHash("sha256").update(resourceUrl()).digest("hex").slice(0, 32)}.claudemcpcontent.com`;
  return undefined;
}

export function registerCard(server: McpServer, identity?: Identity, userAgent?: string) {
  const domain = cardDomain(identity?.client_id, userAgent);
  const ui = { prefersBorder: true, csp: { connectDomains: [], resourceDomains: [] }, ...(domain ? { domain } : {}) };
  const description = "Shows LeadFuze results: leads, contact profiles, companies, validation results, intent topics and website visitors.";
  server.registerResource("LeadFuze results", CARD_URI, { title: "LeadFuze results", description, mimeType: MIME, _meta: { ui } }, async () => ({
    contents: [{ uri: CARD_URI, mimeType: MIME, text: cardHtml(), _meta: { ui, "openai/widgetDescription": description } }],
  }));
}
