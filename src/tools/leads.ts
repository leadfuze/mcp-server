/** B2B lead database: count, search, reveal and export. */
import { createHash } from "node:crypto";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { LeadFuzeApi, LeadFuzeError } from "../api.js";
import { config } from "../config.js";
import { clean, person, plural, preview, result } from "../format.js";
import { type Context, READS, tool, USES_BALANCE } from "./kit.js";

const SENIORITY = { owner_or_c_level: "Cxo", vp: "Vp", director: "Director", manager: "Manager", staff: "Staff" } as const;
export const SIZES = ["1 to 10", "11 to 25", "26 to 50", "51 to 100", "101 to 250", "251 to 500", "501 to 1000", "1001 to 5000", "5001 to 10000", "10000+"] as const;
const DEPARTMENTS = [
  "Executive", "Operations", "Information Technology", "Education", "Sales", "Finance", "Health Services", "Engineering", "Community And Social Services", "Marketing",
  "Human Resources", "Media And Communications", "Real Estate", "Legal", "Government", "Product Management", "Administrative", "Military And Protective Services",
] as const;
const HAS = { business_email: "has_business_email", mobile_phone: "has_mobile_phone", direct_phone: "has_direct_number", linkedin: "has_linkedin_url" } as const;

const list = (what: string, max = 20) => z.array(z.string().min(1).max(200)).max(max).optional().describe(what);

const criteria = {
  job_titles: list('Job titles to include, e.g. ["VP of Sales", "Head of Sales"]'),
  exclude_job_titles: list('Job titles to leave out, e.g. ["Assistant"]'),
  similar_titles: z.boolean().optional().describe("Also match close variations of the titles. Default true. Turn off when using more than about 8 titles."),
  seniority: z.array(z.enum(Object.keys(SENIORITY) as [keyof typeof SENIORITY])).optional().describe("Seniority levels"),
  departments: z.array(z.enum(DEPARTMENTS)).optional(),
  industries: list('Company industries, e.g. ["Construction", "Software Development"]. Close names are matched; list_industries finds the exact ones.'),
  exclude_industries: list("Company industries to leave out"),
  company_sizes: z.array(z.enum(SIZES)).optional().describe("Employee count ranges"),
  company_domains: list("Only people at these company domains", 100),
  exclude_company_domains: list("Leave out these company domains", 100),
  company_description: list('Phrases from the company description, e.g. ["cold chain", "managed IT services"]. Good for niches with no industry of their own.'),
  states: list('US states by two-letter code, e.g. ["TX", "AZ"]', 51),
  countries: list('Countries by two-letter code, e.g. ["US", "CA"]'),
  cities: list('Cities people work in, e.g. ["Phoenix"]'),
  has: z.array(z.enum(Object.keys(HAS) as [keyof typeof HAS])).optional().describe("Only people with these contact details on file"),
  keywords: z.string().max(500).optional().describe("Free text across name, job title, company, industry, city and state. Prefer the specific filters."),
};
type Criteria = z.infer<z.ZodObject<typeof criteria>>;

let industriesCache: { at: number; list: string[] } | undefined;
async function industries(api: LeadFuzeApi): Promise<string[]> {
  if (industriesCache && Date.now() - industriesCache.at < 3_600_000) return industriesCache.list;
  const { fields } = await api.get<{ fields: any[] }>("/leads-database/catalog");
  const names: string[] = fields.find((f) => f.key === "primary_industry")?.choices ?? [];
  industriesCache = { at: Date.now(), list: names };
  return names;
}

const words = (s: string) => s.toLowerCase().replace(/&/g, " and ").split(/[^a-z0-9]+/).filter((w) => w && w !== "and").map((w) => w.replace(/(ies|s)$/, ""));

export function closest(input: string, names: string[], max = 8): string[] {
  const want = words(input);
  if (!want.length) return [];
  return names
    .map((name) => {
      const have = words(name);
      const hits = want.filter((w) => have.some((h) => h === w || (w.length > 3 && (h.startsWith(w) || w.startsWith(h) && h.length > 3)))).length;
      return { name, score: hits / want.length + hits / (have.length * 10) };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, max)
    .map((x) => x.name);
}

async function resolveIndustries(api: LeadFuzeApi, wanted: string[]): Promise<string[]> {
  const names = await industries(api);
  if (!names.length) return wanted;
  return wanted.map((w) => {
    const same = names.find((n) => words(n).join(" ") === words(w).join(" "));
    if (same) return same;
    const near = closest(w, names);
    throw new LeadFuzeError(
      `"${w}" is not one of LeadFuze's industries. ${near.length ? `Close ones: ${near.join("; ")}.` : "Use list_industries to find the name."} For a niche, use company_description phrases instead.`,
      422,
      "invalid",
    );
  });
}

export async function toCriteria(api: LeadFuzeApi, c: Criteria, limit?: number) {
  const filters: Record<string, unknown> = {};
  const set = (field: string, include?: string[], exclude?: string[], match?: string) => {
    if (include?.length || exclude?.length) filters[field] = { include: include ?? [], exclude: exclude ?? [], ...(match ? { match } : {}) };
  };
  const domain = (d: string) => d.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/.*$/, "");
  set("seniority_level", c.seniority?.map((s: keyof typeof SENIORITY) => SENIORITY[s]));
  set("department", c.departments);
  if (c.industries?.length || c.exclude_industries?.length)
    set("primary_industry", await resolveIndustries(api, c.industries ?? []), await resolveIndustries(api, c.exclude_industries ?? []));
  set("company_employee_count", c.company_sizes);
  set("company_domain", c.company_domains?.map(domain), c.exclude_company_domains?.map(domain));
  set("company_description", c.company_description, undefined, "phrase");
  set("state", c.states);
  set("country", c.countries);
  set("professional_city", c.cities);
  for (const h of (c.has ?? []) as (keyof typeof HAS)[]) filters[HAS[h]] = { value: true };
  const titles = c.job_titles?.length || c.exclude_job_titles?.length;
  if (!Object.keys(filters).length && !titles && !c.keywords?.trim())
    throw new LeadFuzeError("Say who to look for first: a job title, industry, company or location.", 422, "invalid");
  return {
    query: c.keywords ?? "",
    filters,
    ...(titles ? { job_titles: { include: c.job_titles ?? [], exclude: c.exclude_job_titles ?? [], similar: c.similar_titles ?? true } } : {}),
    ...(limit ? { limit } : {}),
  };
}

export function leadTools(server: McpServer, { api }: Context) {
  tool(server, "count_leads", {
    title: "Count matching leads",
    description:
      "Counts how many people in the LeadFuze B2B lead database match a target market (job title, seniority, department, industry, company size, location, contact details on file). " +
      "Use it to size a market or compare segments before searching. Uses no credits.",
    input: criteria,
    annotations: READS,
    invoking: "Sizing the market",
    invoked: "Market sized",
    run: async (input) => {
      const { total } = await api.post("/leads-database/count", await toCriteria(api, input));
      return total === null
        ? result(null, { total: null }, "LeadFuze can't give an exact count for these filters. Search to see matches.")
        : result(null, { total }, `${plural(total, "person matches", "people match")}.`);
    },
  });

  tool(server, "search_leads", {
    title: "Search B2B leads",
    description:
      "Finds people in the LeadFuze B2B lead database by job title, seniority, department, industry, company size, location or company, and shows previews: name, title, company, and which contact details are on file. " +
      "Use it to build a prospect list or find decision makers. Emails and phone numbers are not included; call reveal_leads with the search_id and up_ids the user picks. Uses no credits.",
    input: { ...criteria, limit: z.number().int().min(1).max(50).optional().describe("How many people to show, 1 to 50. When the user names a number, use exactly that number. Default 10.") },
    annotations: READS,
    card: true,
    invoking: "Searching the lead database",
    invoked: "Leads found",
    run: async ({ limit, ...input }) => {
      const body = await toCriteria(api, input as Criteria, limit ?? 10);
      const { limit: _, ...countBody } = body;
      const [page, count] = await Promise.all([
        api.post("/leads-database/search", body),
        api.post("/leads-database/count", countBody).catch(() => ({ total: null })),
      ]);
      const leads = (page.data ?? []).map(preview);
      const data = clean({ search_id: page.search_id, total: count.total, leads, next_cursor: page.next_cursor });
      return result(
        "leads",
        { ...data, leads },
        leads.length
          ? `Found ${count.total === null || count.total === undefined ? "matches" : plural(count.total, "match", "matches")}. Showing ${leads.length}. Contact details are not shown until revealed.`
          : "No one matches. Loosen a filter: fewer titles, a wider size range or more states.",
      );
    },
  });

  tool(server, "get_starter_leads", {
    title: "Get your starter leads",
    description:
      "Gives a new LeadFuze account its 25 starter leads: people from the target market the user describes, with business email, phone and LinkedIn. " +
      "Use this when get_account shows starter_leads as available, or the user just connected LeadFuze and wants leads. Each person picks once, so agree on the market first and check its size with count_leads. " +
      "Call it with no filters to see starter leads that were already picked.",
    input: { ...criteria, accept_fewer: z.boolean().optional().describe("Set to true only after the user agreed to get fewer than 25 people from a small market") },
    annotations: { ...USES_BALANCE, idempotentHint: true },
    card: true,
    invoking: "Getting your starter leads",
    invoked: "Starter leads ready",
    run: async ({ accept_fewer, ...input }) => {
      const asked = Object.values(input).some((v) => (Array.isArray(v) ? v.length : v));
      const res = asked ? await api.post("/starter-leads", { ...(await toCriteria(api, input as Criteria)), accept_fewer: !!accept_fewer }) : await api.get("/starter-leads");
      const people = (res.data ?? []).map(person);
      const data = { ...clean({ status: res.state, matches: res.matches }), people };
      if (people.length) {
        const note = asked && !res.claimed ? "These starter leads were already picked, so the new filters were not used. " : "";
        return result("people", data, `${note}${plural(people.length, "starter lead")} with contact details.`);
      }
      const why =
        res.state === "unavailable"
          ? "This account has no starter leads. Use search_leads instead."
          : !asked
            ? "The 25 starter leads have not been picked yet. Ask who the user wants to reach, then call this with those filters."
            : res.matches
              ? `Only ${plural(res.matches, "person matches", "people match")}, and starter leads are picked once. Loosen a filter to get 25, or call this again with accept_fewer if the user is happy with ${res.matches}.`
              : "No one matches, so nothing was used. Loosen a filter: fewer titles, a wider size range or more states.";
      return result(null, data, why);
    },
  });

  tool(server, "get_more_leads", {
    title: "Get the next page of leads",
    description: "Returns the next page of an earlier search_leads result, using its search_id and next_cursor. A cursor lasts about 14 minutes; after that, run the search again. Uses no credits.",
    input: { search_id: z.string().uuid(), next_cursor: z.string().min(1).max(4000) },
    annotations: READS,
    card: true,
    invoking: "Getting more leads",
    invoked: "More leads found",
    run: async ({ search_id, next_cursor }) => {
      const page = await api.get(`/leads-database/searches/${search_id}/pages/${encodeURIComponent(next_cursor)}`);
      const leads = (page.data ?? []).map(preview);
      return result("leads", { ...clean({ search_id, next_cursor: page.next_cursor }), leads }, leads.length ? `Showing ${leads.length} more.` : "No more matches.");
    },
  });

  tool(server, "list_industries", {
    title: "Find industry names",
    description: "Finds the exact industry names the LeadFuze database uses, to pass to search_leads, count_leads or find_companies. Uses no credits.",
    input: { search: z.string().min(2).max(100).describe('What the companies do, e.g. "trucking" or "dental"') },
    annotations: READS,
    invoking: "Looking up industries",
    invoked: "Industries found",
    run: async ({ search }) => {
      const found = closest(search, await industries(api), 20);
      return result(null, { industries: found }, found.length ? `${plural(found.length, "industry", "industries")} found.` : "No industry by that name. Try a broader word, or company_description phrases.");
    },
  });

  tool(server, "reveal_leads", {
    title: "Reveal contact details",
    description:
      "Gets business email, mobile and direct phone, LinkedIn URL and company details for up to 100 people from a search_leads result. " +
      "Uses 1 LeadFuze credit per new person; someone revealed in the last 30 days uses none. Confirm how many people to reveal with the user before calling this, unless they already named the people or the number.",
    input: {
      search_id: z.string().uuid().describe("search_id from search_leads"),
      up_ids: z.array(z.string().min(1).max(100)).min(1).max(100).describe("up_id values from that search"),
    },
    annotations: { ...USES_BALANCE, idempotentHint: true },
    card: true,
    invoking: "Revealing contact details",
    invoked: "Contact details revealed",
    run: async ({ search_id, up_ids }) => {
      const res = await api.post(`/leads-database/searches/${search_id}/reveal`, { ids: [...new Set(up_ids)] });
      const people = (res.data ?? []).map(person);
      const used = res.credits_used ?? res.credits?.used;
      return result("people", { ...clean({ credits_used: used, credits_left: res.credits_remaining ?? res.credits?.remaining }), people }, `Revealed ${plural(people.length, "person", "people")}${used === undefined ? "" : `, using ${plural(used, "credit")}`}.`);
    },
  });

  tool(server, "export_leads", {
    title: "Export leads to a list",
    description:
      "Saves people from a search_leads result as a named list in LeadFuze, ready to download as CSV or Excel. Runs in the background; check it with get_export. " +
      "Uses 1 LeadFuze credit per new person. Always confirm the number of people with the user before calling this.",
    input: {
      search_id: z.string().uuid().describe("search_id from search_leads"),
      name: z.string().min(1).max(80).describe("A name for the list"),
      max_people: z.number().int().min(1).max(100000).describe("The most people to export. This caps the credits used."),
      up_ids: z.array(z.string().min(1).max(100)).max(1000).optional().describe("Export only these people. Leave out to export from the top of the whole search."),
    },
    annotations: { ...USES_BALANCE, idempotentHint: true },
    invoking: "Starting the export",
    invoked: "Export started",
    run: async ({ search_id, name, max_people, up_ids }) => {
      const body = { search_id, name, max_results: max_people, ...(up_ids?.length ? { ids: [...new Set(up_ids)] } : { all: true }) };
      // the same request sent twice never makes (or charges for) a second list
      const key = createHash("sha256").update(JSON.stringify(body)).digest("hex");
      return exportResult(await api.post("/leads-database/exports", body, { "Idempotency-Key": key }));
    },
  });

  tool(server, "get_export", {
    title: "Check an export",
    description: "Shows the progress of a lead export and where to open and download it. Leave out export_id to list recent exports.",
    input: { export_id: z.string().uuid().optional() },
    annotations: READS,
    invoking: "Checking the export",
    invoked: "Export checked",
    run: async ({ export_id }) => {
      if (export_id) return exportResult(await api.get(`/leads-database/exports/${export_id}`));
      const { data } = await api.get("/leads-database/exports");
      const exports = (data ?? []).slice(0, 20).map(exportRow);
      return result(null, { exports }, exports.length ? `${plural(exports.length, "recent export")}.` : "No exports yet.");
    },
  });
}

const exportRow = (e: any) =>
  clean({ export_id: e.id, name: e.name, status: e.status, exported: e.exported_count, max_people: e.max_results, credits_used: e.credits_used, ready: !!e.download_ready, open_url: `${config.appUrl}/lists/${e.id}` });

function exportResult(e: any) {
  const row = exportRow(e);
  return result(null, row, e.download_ready ? `"${e.name}" is ready: ${plural(e.exported_count ?? 0, "person", "people")}. Open or download it at ${row.open_url}` : `"${e.name}" is ${e.status}. It will be at ${row.open_url}`);
}
