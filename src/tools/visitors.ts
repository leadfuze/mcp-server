/** Identity resolution pixel: the people identified visiting the user's own website. */
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { clean, person, plural, result } from "../format.js";
import { type Context, READS, tool } from "./kit.js";

/** A path without its query string, which can carry personal data or tokens. */
const path = (url: unknown) => {
  try {
    return new URL(String(url)).pathname;
  } catch {
    return String(url ?? "").split(/[?#]/)[0] || undefined;
  }
};

/** The console groups events by cookie: [{ lead_ip, events: [{ url, ... }] }] */
function pages(groups: unknown): string[] {
  if (!Array.isArray(groups)) return [];
  const events = groups.flatMap((g: any) => (Array.isArray(g?.events) ? g.events : [g]));
  const seen = events.map((e: any) => e?.url ?? e?.page_url).filter(Boolean).map(path) as string[];
  return [...new Set(seen)].slice(0, 5);
}

export function visitorTools(server: McpServer, { api }: Context) {
  tool(server, "list_pixel_sites", {
    title: "List websites with the pixel",
    description: "Lists the user's websites that have the LeadFuze identity resolution pixel, with the site_id that get_site_visitors needs.",
    input: { page: z.number().int().min(1).optional() },
    annotations: READS,
    invoking: "Listing your sites",
    invoked: "Sites listed",
    run: async ({ page }) => {
      const res = await api.get("/projects", { page });
      const sites = (res.data ?? []).filter((p: any) => p.status !== "archived").map((p: any) => clean({ site_id: p.project_identifier, name: p.name, url: p.url, status: p.status }));
      const more = res.pagination && res.pagination.current_page < res.pagination.last_page ? res.pagination.current_page + 1 : undefined;
      return result(null, { ...clean({ next_page: more }), sites }, sites.length ? `${plural(sites.length, "site")}.` : "No website has the LeadFuze identity resolution pixel yet. Add one in LeadFuze.");
    },
  });

  tool(server, "get_site_visitors", {
    title: "See who visited a website",
    description:
      "Returns people the LeadFuze identity resolution pixel identified on one of the user's own websites, newest first: name, job title, company, business contact details and pages viewed. " +
      "Use it to follow up with recent website visitors. Get site_id from list_pixel_sites. Uses no credits.",
    input: {
      site_id: z.string().regex(/^[A-Za-z0-9_-]{1,64}$/).describe("site_id from list_pixel_sites"),
      page: z.number().int().min(1).optional(),
      limit: z.number().int().min(1).max(50).optional().describe("Default 10"),
    },
    annotations: READS,
    card: true,
    invoking: "Getting website visitors",
    invoked: "Website visitors found",
    run: async ({ site_id, page, limit }) => {
      const res = await api.get(`/projects/${site_id}/leads`, { page, per_page: limit ?? 10 });
      const visitors = (res.data ?? []).map((v: any) => {
        const { up_id: _, ...p } = person(v) as any;
        return clean({ ...p, identified_at: v.created_at, pages: pages(v.events) });
      });
      const g = res.pagination;
      return result("visitors", { ...clean({ total: g?.total, next_page: g && g.current_page < g.last_page ? g.current_page + 1 : undefined }), visitors }, visitors.length ? `${plural(g?.total ?? visitors.length, "visitor")} identified. Showing ${visitors.length}.` : "No visitors identified yet.");
    },
  });
}
