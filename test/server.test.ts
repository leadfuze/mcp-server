import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { EXPORT, startMockApi } from "./mock-api.js";
// the built server, so the tests also cover the card file it ships with
import { config } from "../dist/config.js";
import { createApp } from "../dist/http.js";
import { closest } from "../dist/tools/leads.js";

let mock: Awaited<ReturnType<typeof startMockApi>>;
let http: Server;
let base: string;

beforeAll(async () => {
  mock = await startMockApi();
  http = createApp().listen(0, "127.0.0.1");
  await new Promise((r) => http.once("listening", r));
  base = `http://127.0.0.1:${(http.address() as AddressInfo).port}`;
  Object.assign(config, { apiBase: `${mock.url}/api/v1`, authServer: mock.url, publicUrl: base, openaiChallenge: "" });
  mock.audience.value = `${base}/mcp`;
});
afterAll(async () => {
  http.close();
  await mock.close();
});
beforeEach(() => void (mock.calls.length = 0));

async function connect(token = "lfo_good", at = "/mcp") {
  const client = new Client({ name: "test", version: "1" });
  await client.connect(new StreamableHTTPClientTransport(new URL(`${base}${at}`), { requestInit: { headers: { Authorization: `Bearer ${token}` } } }));
  return client;
}
async function call(name: string, args: Record<string, unknown> = {}, token?: string): Promise<any> {
  const client = await connect(token);
  try {
    return await client.callTool({ name, arguments: args });
  } finally {
    await client.close();
  }
}
const PRIVATE = /secret-personal|Private Rd|1980-01-01|\$150,000|\$500,000|5550173|203\.0\.113|homeowner|gender|private\.zip/;

describe("sign-in", () => {
  it("answers 401 and points at the resource metadata", async () => {
    const res = await fetch(`${base}/mcp`, { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
    expect(res.status).toBe(401);
    expect(res.headers.get("www-authenticate")).toContain(`resource_metadata="${base}/.well-known/oauth-protected-resource/mcp"`);
    for (const path of ["", "/mcp"]) {
      const meta = await (await fetch(`${base}/.well-known/oauth-protected-resource${path}`)).json();
      expect(meta).toMatchObject({ resource: `${base}/mcp`, authorization_servers: [mock.url] });
    }
  });

  it.each(["lfo_unknown", "lfo_other"])("refuses %s", async (token) => {
    const res = await fetch(`${base}/mcp`, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, body: "{}" });
    expect(res.status).toBe(401);
    expect(res.headers.get("www-authenticate")).toContain('error="invalid_token"');
  });

  it("leaves the visitor tools out at Claude's directory address", async () => {
    const res = await fetch(`${base}/claude`, { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
    expect(res.status).toBe(401);
    expect(res.headers.get("www-authenticate")).toContain(`resource_metadata="${base}/.well-known/oauth-protected-resource/claude"`);
    expect(await (await fetch(`${base}/.well-known/oauth-protected-resource/claude`)).json()).toMatchObject({ resource: `${base}/claude` });
    const names = async (at: string) => {
      const client = await connect("lfo_good", at);
      const got = { tools: (await client.listTools()).tools.map((t) => t.name), instructions: client.getInstructions()! };
      await client.close();
      return got;
    };
    const [all, claude] = [await names("/mcp"), await names("/claude")];
    expect(all.tools.filter((t) => !claude.tools.includes(t)).sort()).toEqual(["export_leads", "get_export", "get_site_visitors", "list_pixel_sites"]);
    expect(claude.instructions).not.toMatch(/visitor|pixel|export/i);
  });

  it("returns work details only at Claude's directory address", async () => {
    const client = await connect("lfo_good", "/claude");
    const run = async (name: string, args: Record<string, unknown>) => (await client.callTool({ name, arguments: args })).structuredContent as any;
    const found = await run("search_leads", { job_titles: ["VP of Operations"] });
    const revealed = await run("reveal_leads", { search_id: found.search_id, up_ids: found.leads.map((l: any) => l.up_id) });
    const enriched = await run("enrich_contact", { email: revealed.people[0].business_email });
    const starters = await run("get_starter_leads", { job_titles: ["VP of Operations"] });
    const { tools } = await client.listTools();
    await client.close();
    for (const r of [revealed, enriched, starters]) expect(r.people[0].business_email).toBeTruthy();
    expect(JSON.stringify([found, revealed, enriched, starters])).not.toMatch(/mobile/);
    expect(JSON.stringify(tools.filter((t) => t.name !== "validate_phones"))).not.toMatch(/mobile/i);
  });

  it("accepts an API key", async () => {
    expect((await call("get_account", {}, "lfz_key")).structuredContent).toMatchObject({ id: "lf_user_1", ready: true, contact_records_left: 25000 });
  });

  it("serves the domain token only when set", async () => {
    expect((await fetch(`${base}/.well-known/openai-apps-challenge`)).status).toBe(404);
    config.openaiChallenge = "tok-123";
    const res = await fetch(`${base}/.well-known/openai-apps-challenge`);
    config.openaiChallenge = "";
    expect(await res.text()).toBe("tok-123");
    expect(res.headers.get("content-type")).toContain("text/plain");
  });
});

describe("tools", () => {
  it("are all described the way the directories require", async () => {
    const client = await connect();
    const { tools } = await client.listTools();
    await client.close();
    const spends = ["enrich_contact", "export_leads", "get_starter_leads", "reveal_leads", "start_intent_scan", "validate_emails", "validate_phones"];
    expect(tools.filter((t) => !t.annotations?.readOnlyHint).map((t) => t.name).sort()).toEqual(spends);
    expect(tools).toHaveLength(18);
    for (const t of tools) {
      expect(t.title, t.name).toBeTruthy();
      expect(t.annotations, t.name).toMatchObject({ destructiveHint: false, openWorldHint: false });
      expect((t._meta as any).securitySchemes, t.name).toEqual([{ type: "oauth2", scopes: ["leadfuze"] }]);
      expect(t.description, t.name).not.toMatch(/\b(use (it|this) (to|when|for)|call (it|this|\w+_\w+)|confirm|always|never|check (it )?with)\b/i);
      expect(t.description, t.name).not.toMatch(/\$\d|free trial|upgrade|TrafficID|best|chatgpt|claude/i);
    }
  });

  it("maps plain filters to the lead database's own", async () => {
    const res = await call("search_leads", { job_titles: ["VP of Operations"], seniority: ["vp"], industries: ["truck transportation"], company_domains: ["https://www.Acme.example/about"], states: ["TX"], has: ["mobile_phone"], limit: 3 });
    const search = mock.calls.find((c) => c.path === "/leads-database/search")!;
    expect(search.body).toEqual({
      query: "",
      job_titles: { include: ["VP of Operations"], exclude: [], similar: true },
      filters: {
        seniority_level: { include: ["Vp"], exclude: [] },
        primary_industry: { include: ["Truck Transportation"], exclude: [] },
        company_domain: { include: ["acme.example"], exclude: [] },
        state: { include: ["TX"], exclude: [] },
        has_mobile_phone: { value: true },
      },
      limit: 3,
    });
    expect(res.structuredContent).toMatchObject({ view: "leads", total: 1284, next_cursor: "abc" });
    expect(res.structuredContent.leads).toHaveLength(3);
    expect(JSON.stringify(res)).not.toMatch(/northlinelogistics\.example"?,?"business_email|personal_/);
  });

  it("gives a new account its starter leads once", async () => {
    mock.picked.leads = false;
    const ask = (args = {}) => call("get_starter_leads", args, "lfo_new");
    expect((await call("get_account", {}, "lfo_new")).structuredContent).toMatchObject({ ready: false, starter_leads: "available" });
    expect((await ask()).content[0].text).toContain("not been picked yet");
    const few = await ask({ states: ["NV"] });
    expect(few.structuredContent).toMatchObject({ status: "available", matches: 3, people: [] });
    const got = await ask({ states: ["TX"] });
    expect(got.structuredContent).toMatchObject({ view: "people", status: "used", people: [{ business_email: "dana@northlinelogistics.example" }, {}, {}, {}, {}] });
    expect(JSON.stringify(got)).not.toMatch(PRIVATE);
    expect((await ask({ states: ["CA"] })).content[0].text).toContain("already picked");
    expect((await ask()).structuredContent.people).toHaveLength(5);
    expect((await call("count_leads", { states: ["TX"] }, "lfo_new")).structuredContent.total).toBe(1284);
    const locked = await call("search_leads", { states: ["TX"] }, "lfo_new");
    expect(locked.isError).toBe(true);
    expect(locked.content[0].text).toContain("get_starter_leads");
  });

  it("suggests industries it knows", async () => {
    const res = await call("count_leads", { industries: ["trucking"] });
    expect(res.isError).toBe(true);
    expect(res.content[0].text).toContain("Truck Transportation");
    expect(closest("dentists", ["Dental Offices", "Construction"])).toEqual([]);
    expect(closest("construction", ["Dental Offices", "Residential Building Construction", "Construction"])[0]).toBe("Construction");
  });

  it("asks for a filter instead of searching everyone", async () => {
    expect((await call("search_leads")).isError).toBe(true);
    expect(mock.calls).toHaveLength(0);
  });

  it.each([
    ["reveal_leads", { search_id: "3f6c2a8e-1b7d-4c55-9e0a-6d2f8b41c9a7", up_ids: ["up_1", "up_1", "up_2"] }],
    ["enrich_contact", { email: "dana@northlinelogistics.example" }],
    ["get_site_visitors", { site_id: "leq4k7m2x" }],
    ["get_intent_scans", {}],
  ])("%s leaves out personal data", async (name, args) => {
    const res = await call(name, args);
    expect(res.isError).toBeFalsy();
    expect(JSON.stringify(res)).not.toMatch(PRIVATE);
  });

  it("reveals each person once", async () => {
    const res = await call("reveal_leads", { search_id: "3f6c2a8e-1b7d-4c55-9e0a-6d2f8b41c9a7", up_ids: ["up_1", "up_1", "up_2"] });
    expect(mock.calls[0].body).toEqual({ ids: ["up_1", "up_2"] });
    expect(res.structuredContent).toMatchObject({ credits_used: 2, people: [{ business_email: "dana@northlinelogistics.example", mobile_phone: "+15125550140" }, {}] });
  });

  it("exports with a stable retry key and a cap", async () => {
    const args = { search_id: "3f6c2a8e-1b7d-4c55-9e0a-6d2f8b41c9a7", name: "Texas", max_people: 500 };
    await call("export_leads", args);
    await call("export_leads", args);
    const [a, b] = mock.calls;
    expect(a.body).toMatchObject({ all: true, max_results: 500 });
    expect(a.headers["idempotency-key"]).toBeTruthy();
    expect(a.headers["idempotency-key"]).toBe(b.headers["idempotency-key"]);
    expect((await call("get_export", { export_id: EXPORT })).structuredContent).toMatchObject({ ready: true, exported: 500 });
  });

  it("answers a miss without an error", async () => {
    const res = await call("enrich_contact", { email: "nobody@example.com" });
    expect(res.isError).toBeFalsy();
    expect(res.structuredContent.people).toEqual([]);
    expect((await call("enrich_contact", { email: "a@example.com", phone: "5125550140" })).isError).toBe(true);
  });

  it("validates a list, keeping bad rows", async () => {
    const res = await call("validate_emails", { emails: ["Dana@northline.example", "dana@northline.example", "info@harbor.example", "x@oldco.example", "nope"] });
    expect(res.structuredContent.summary).toEqual({ valid: 1, risky: 1, invalid: 2 });
    expect((await call("validate_phones", { phones: ["(512) 555-0148"] })).structuredContent.checks[0]).toMatchObject({ value: "+1 512-555-0148", line_type: "Mobile" });
  });

  it("starts scans with the API's field names", async () => {
    await call("start_intent_scan", { topics: [{ topic_id: "18734", topic: "Warehouse Management Systems", audience: "b2b" }] });
    expect(mock.calls[0].body).toEqual({ categories: [{ topic_id: "18734", topic: "Warehouse Management Systems", category_type: "b2b" }] });
  });

  it("shows visited pages without query strings, and hides archived sites", async () => {
    expect((await call("get_site_visitors", { site_id: "leq4k7m2x" })).structuredContent.visitors[0].pages).toEqual(["/pricing", "/integrations"]);
    expect((await call("list_pixel_sites")).structuredContent.sites).toHaveLength(1);
  });

  it.each(["lfz_noplan", "lfo_broke", "lfo_new"])("never sells inside the conversation (%s)", async (token) => {
    const res = await call("validate_emails", { emails: ["a@example.com"] }, token);
    expect(res.isError).toBe(true);
    expect(res.content[0].text).not.toMatch(/\$|billing|upgrade|buy|plan/i);
  });
});

describe("card", () => {
  it.each([
    ["lfo_good", () => base],
    ["lfo_claude", () => expect.stringMatching(/^[0-9a-f]{32}\.claudemcpcontent\.com$/)],
    ["lfz_key", () => undefined],
  ])("gets the right origin for %s", async (token, domain) => {
    const client = await connect(token);
    const { contents } = await client.readResource({ uri: "ui://leadfuze/results-1.html" });
    await client.close();
    expect(contents[0].mimeType).toBe("text/html;profile=mcp-app");
    expect((contents[0] as any).text).toContain('<main id="card"');
    expect((contents[0] as any)._meta.ui.domain).toEqual(domain());
  });
});
