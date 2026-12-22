/** Buyer intent data: find topics and scan for people researching them. */
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { config } from "../config.js";
import { clean, plural, result } from "../format.js";
import { type Context, READS, tool, USES_BALANCE } from "./kit.js";

const STATUS: Record<string, string> = { done: "ready", pending: "in progress", processing: "in progress", failed: "failed" };
const scan = (s: any) =>
  clean({ scan_id: s.id, topic: s.topic, audience: s.category_type, status: STATUS[s.status] ?? s.status, started: String(s.created_at ?? "").slice(0, 10) || undefined, open_url: `${config.appUrl}/intent` });

export function intentTools(server: McpServer, { api }: Context) {
  tool(server, "search_intent_topics", {
    title: "Search buyer intent topics",
    description:
      "Searches the LeadFuze buyer intent catalog for topics people are researching online, such as a product category, service or competitor. " +
      "Use it when the user wants in-market buyers; then offer to start a scan with start_intent_scan. Uses no credits.",
    input: { search: z.string().min(2).max(255).describe('e.g. "warehouse management" or "payroll software"') },
    annotations: READS,
    card: true,
    invoking: "Searching intent topics",
    invoked: "Intent topics found",
    run: async ({ search }) => {
      const res = await api.get("/intent-data/search", { q: search });
      const topics = (res.data ?? []).slice(0, 25).map((t: any) => clean({ topic_id: String(t.topic_id), topic: t.topic, audience: t.category_type }));
      return result("topics", { search, topics }, topics.length ? `${plural(topics.length, "topic")} found.` : "No topic by that name. Try a broader term.");
    },
  });

  tool(server, "start_intent_scan", {
    title: "Start an intent scan",
    description:
      "Starts a scan for people currently researching one or more buyer intent topics. Results are prepared in the background; check with get_intent_scans. " +
      "Uses 1 Intent Scan from the LeadFuze account per topic. Always confirm the topics with the user before calling this.",
    input: {
      topics: z
        .array(z.object({ topic_id: z.string().max(50), topic: z.string().max(255), audience: z.enum(["b2b", "b2c"]) }))
        .min(1)
        .max(10)
        .describe("Topics exactly as search_intent_topics returned them"),
    },
    annotations: USES_BALANCE,
    card: true,
    invoking: "Starting the scan",
    invoked: "Scan started",
    run: async ({ topics }) => {
      const res = await api.post("/intent-data", { categories: topics.map((t: any) => ({ topic_id: t.topic_id, topic: t.topic, category_type: t.audience })) });
      const scans = (res.data ?? []).map(scan);
      return result("scans", { ...clean({ scans_left: res.meta?.credits_remaining, already_running: res.meta?.duplicate_count || undefined }), scans }, scans.length ? `Started ${plural(scans.length, "intent scan")}. Results will appear at ${config.appUrl}/intent` : "Those topics are already being scanned.");
    },
  });

  tool(server, "get_intent_scans", {
    title: "Check intent scans",
    description: "Lists the account's buyer intent scans, newest first, with their status and where to open the matched people in LeadFuze.",
    input: { status: z.enum(["pending", "done", "failed"]).optional(), limit: z.number().int().min(1).max(50).optional().describe("Default 10") },
    annotations: READS,
    card: true,
    invoking: "Checking intent scans",
    invoked: "Intent scans checked",
    run: async ({ status, limit }) => {
      const res = await api.get("/intent-data", { status, per_page: limit ?? 10 });
      const scans = (res.data ?? []).map(scan);
      return result("scans", { ...clean({ total: res.meta?.total }), scans }, scans.length ? `${plural(scans.length, "scan")}. Open results at ${config.appUrl}/intent` : "No intent scans yet.");
    },
  });
}
