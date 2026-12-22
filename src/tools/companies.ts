import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { clean, result } from "../format.js";
import { type Context, READS, tool } from "./kit.js";
import { SIZES } from "./leads.js";

export function companyTools(server: McpServer, { api }: Context) {
  tool(server, "find_companies", {
    title: "Find companies",
    description:
      "Finds companies in the LeadFuze database by domain, name, industry, employee count or a job title they employ, and returns name, domain, size and industry. " +
      "Use it for account lists or to identify a company. To find people there, call search_leads with company_domains. Give at least one filter. Uses no credits.",
    input: {
      domain: z.string().max(255).optional().describe("e.g. example.com"),
      company_name: z.string().min(3).max(512).optional(),
      industry: z.string().min(3).max(255).optional().describe("An exact name from list_industries"),
      employs_job_title: z.string().min(3).max(200).optional().describe('A role the company employs, e.g. "Fleet Manager"'),
      company_size: z.enum(SIZES).optional().describe("Employee count range"),
      limit: z.number().int().min(1).max(50).optional().describe("Default 10"),
      cursor: z.string().max(60).optional().describe("next_cursor from the previous page, sent with the same filters"),
    },
    annotations: READS,
    card: true,
    invoking: "Finding companies",
    invoked: "Companies found",
    run: async ({ employs_job_title, limit, ...rest }) => {
      const res = await api.post("/enrichment/companies/search", clean({ ...rest, role: employs_job_title, limit: limit ?? 10 }));
      const companies = (res.data ?? []).map((c: any) => clean({ name: c.company_name, domain: c.company_domain, size: c.company_size, industry: c.industry }));
      return result("companies", { ...clean({ next_cursor: res.meta?.next_cursor }), companies }, companies.length ? `Showing ${companies.length} companies${res.meta?.has_more ? ", with more available" : ""}.` : "No companies match.");
    },
  });
}
