/** A stand-in for the LeadFuze console with made-up people and companies. Used by the tests and to take the listing screenshots. */
import express from "express";
import type { AddressInfo } from "node:net";

export const people = [
  ["Dana", "Whitfield", "VP of Operations", "Vp", "Northline Logistics", "northlinelogistics.example", "251 to 500", "Truck Transportation", "Austin", "TX"],
  ["Marcus", "Oyelaran", "Director of Operations", "Director", "Cedar Ridge Freight", "cedarridgefreight.example", "101 to 250", "Truck Transportation", "Dallas", "TX"],
  ["Priya", "Raman", "VP of Fleet Operations", "Vp", "Lone Mesa Carriers", "lonemesa.example", "501 to 1000", "Truck Transportation", "Houston", "TX"],
  ["Tom", "Beckett", "Director of Logistics", "Director", "Bluebonnet Cold Storage", "bluebonnetcold.example", "101 to 250", "Warehousing And Storage", "San Antonio", "TX"],
  ["Elena", "Duarte", "VP of Supply Chain", "Vp", "Harbor & Pine Distribution", "harborpine.example", "251 to 500", "Warehousing And Storage", "Fort Worth", "TX"],
].map(([first_name, last_name, job_title, seniority_level, company_name, company_domain, size, industry, city, state], i) => ({
  up_id: `up_${i + 1}`, cc_id: `cc_${i + 1}`, first_name, last_name, job_title, seniority_level, department: "Operations",
  business_email: `${first_name.toLowerCase()}@${company_domain}`, business_email_validation_status: "Valid (Esp)",
  mobile_phone: i === 3 ? null : `1512555014${i}`, direct_number: `+1512555019${i}`, linkedin_url: i === 1 ? null : `linkedin.com/in/${first_name.toLowerCase()}-${last_name.toLowerCase()}-example`,
  company_name, company_domain, company_employee_count: size, company_revenue: "50 Million to 100 Million", primary_industry: industry,
  company_phone: "+15125550100", professional_city: city, professional_state: state, country: "US",
  // things that must never reach a conversation
  personal_emails: "secret-personal@example.org", personal_address: "1 Private Rd", dob: "1980-01-01", income_range: "$150,000", net_worth: "$500,000", gender: "F", children: "Y", homeowner: "Y", personal_phone: "+15125550173",
}));

const preview = (p: any) => ({
  up_id: p.up_id, first_name: p.first_name, last_name: p.last_name, job_title: p.job_title, seniority_level: p.seniority_level, department: p.department, company_name: p.company_name, company_domain: p.company_domain,
  company_employee_count: p.company_employee_count, company_revenue: p.company_revenue, primary_industry: p.primary_industry, professional_city: p.professional_city, professional_state: p.professional_state, country: p.country,
  on_file: { business_email: true, personal_emails: true, mobile_phone: !!p.mobile_phone, personal_phone: true, direct_number: true, linkedin_url: !!p.linkedin_url }, verified_business_email: true,
});

const SEARCH = "3f6c2a8e-1b7d-4c55-9e0a-6d2f8b41c9a7";
export const EXPORT = "c2d8f1a0-7e4b-4b19-a3c5-8f0e6d2b9a41";
const ago = (minutes: number) => new Date(Date.UTC(2026, 11, 21, 17, 40) - minutes * 60_000).toISOString();

export async function startMockApi() {
  const app = express();
  app.use(express.json());
  const calls: { method: string; path: string; body: any; headers: any }[] = [];
  const audience = { value: "" };
  const picked = { leads: false };

  app.get("/oauth/userinfo", (req, res) => {
    const token = req.headers.authorization?.slice(7);
    const base = { sub: "lf_user_1", email: "sam@example.com", account_id: "lf_account_1", account_name: "Example Co", needs_plan: false, credits: { lead_database: 25000, validation: 9431 } };
    if (token === "lfo_good" || token === "lfo_broke" || token === "lfo_claude") return void res.json({ ...base, auth: "oauth", aud: audience.value, client_id: token === "lfo_claude" ? "https://claude.ai/oauth/mcp-oauth-client-metadata" : "https://chatgpt.com/oauth/client.json" });
    if (token === "lfo_other") return void res.json({ ...base, auth: "oauth", aud: "https://elsewhere.example/mcp" });
    if (token === "lfz_key") return void res.json({ ...base, auth: "api_key" });
    if (token === "lfz_noplan") return void res.json({ ...base, auth: "api_key", needs_plan: true, credits: undefined });
    if (token === "lfo_new") return void res.json({ ...base, auth: "oauth", aud: audience.value, needs_plan: true, credits: undefined, starter_leads: picked.leads ? "used" : "available" });
    res.status(401).json({ error: "invalid_token" });
  });

  const api = express.Router();
  api.use((req, res, next) => {
    calls.push({ method: req.method, path: req.path, body: req.body, headers: req.headers });
    if (req.headers.authorization === "Bearer lfz_noplan") return void res.status(402).json({ message: "Pick a plan to reveal or export contacts. Plans start at $250 a month." });
    if (req.headers.authorization === "Bearer lfo_broke" && req.method === "POST") return void res.status(402).json({ message: "Out of credits. Buy more for $100." });
    if (req.headers.authorization === "Bearer lfo_new" && !["/starter-leads", "/leads-database/count", "/leads-database/catalog"].includes(req.path)) return void res.status(402).json({ message: "Pick a plan to start using LeadFuze." });
    next();
  });
  // Nevada stands for a market with only 3 people in it
  api.get("/starter-leads", (_q, r) => void r.json({ success: true, state: picked.leads ? "used" : "available", data: picked.leads ? people : [] }));
  api.post("/starter-leads", (q, r) => {
    const small = q.body.filters?.state?.include?.[0] === "NV" && !q.body.accept_fewer;
    const claimed = !picked.leads && !small;
    if (claimed) picked.leads = true;
    r.json({ success: true, state: picked.leads ? "used" : "available", data: picked.leads ? people : [], claimed, matches: small ? 3 : 25 });
  });
  api.get("/leads-database/catalog", (_q, r) => void r.json({ fields: [{ key: "primary_industry", choices: ["Truck Transportation", "Warehousing And Storage", "Construction", "Dental Offices", "Residential Building Construction", "Software Development"] }] }));
  api.post("/leads-database/count", (_q, r) => void r.json({ total: 1284, total_is_exact: true }));
  api.post("/leads-database/search", (q, r) => void r.json({ success: true, search_id: SEARCH, data: people.slice(0, q.body.limit).map(preview), next_cursor: "abc" }));
  api.get("/leads-database/searches/:s/pages/:c", (_q, r) => void r.json({ success: true, search_id: SEARCH, data: people.slice(2).map(preview), next_cursor: null }));
  api.post("/leads-database/searches/:s/reveal", (q, r) => {
    const rows = people.filter((p) => q.body.ids.includes(p.up_id));
    r.json({ success: true, data: rows, credits_used: rows.length, credits_remaining: 25000 - rows.length });
  });
  const job = (status = "queued") => ({ id: EXPORT, name: "Texas freight operations leaders", status, max_results: 500, exported_count: status === "done" ? 500 : 0, credits_used: status === "done" ? 487 : 0, download_ready: status === "done" });
  api.post("/leads-database/exports", (_q, r) => void r.status(202).json(job()));
  api.get("/leads-database/exports", (_q, r) => void r.json({ data: [job("done")] }));
  api.get("/leads-database/exports/:id", (_q, r) => void r.json(job("done")));
  const enrich = (match: boolean, r: any) => (match ? r.json({ success: true, data: [people[0]] }) : r.status(404).json({ success: false, message: "No match" }));
  api.post("/enrichment/email", (q, r) => void enrich(q.body.email === people[0].business_email, r));
  api.post("/enrichment/linkedin", (_q, r) => void enrich(true, r));
  api.post("/enrichment/phone", (_q, r) => void enrich(true, r));
  api.post("/enrichment/companies/search", (_q, r) => void r.json({ success: true, data: people.map((p) => ({ cc_id: p.cc_id, company_name: p.company_name, company_domain: p.company_domain, company_size: p.company_employee_count, industry: p.primary_industry })), meta: { has_more: true, next_cursor: `${SEARCH}:2` } }));
  api.post("/verification/email", (q, r) => {
    const email: string = q.body.email;
    if (!email.includes("@")) return void r.status(422).json({ message: "The email field must be a valid email address." });
    const kind = email.startsWith("info") ? "risky" : email.includes("oldco") ? "invalid" : "valid";
    r.json({ success: true, data: { email, status: kind, risk_level: kind === "valid" ? "low" : kind === "risky" ? "medium" : "high", result: { valid_format: true, deliverable: kind !== "invalid", catch_all: kind === "risky", full_inbox: false, host_exists: kind !== "invalid" } } });
  });
  api.post("/phone-validation/validate", (q, r) => {
    const d = q.body.phone_number.replace(/\D/g, "").slice(-10);
    r.json({ success: true, data: { formatted: { e164: `+1${d}`, international: `+1 ${d.slice(0, 3)}-${d.slice(3, 6)}-${d.slice(6)}` }, result: { number_type: "Mobile", region: "US" }, status: "valid", risk_level: "low", carrier: "Example Wireless" } });
  });
  api.get("/intent-data/search", (_q, r) => void r.json({ success: true, data: [["18734", "Warehouse Management Systems"], ["18741", "Warehouse Automation"], ["18802", "Inventory Management Software"], ["19015", "Third-Party Logistics (3PL)"]].map(([id, topic]) => ({ id: +id, topic_id: id, topic, category_type: "b2b" })) }));
  const scans = [["Warehouse Management Systems", "pending", 30], ["Transportation Management Systems", "done", 2900], ["Fleet Telematics", "done", 8800]].map(([topic, status, min], i) => ({ id: 5521 - i, topic, category_type: "b2b", status, created_at: ago(min as number), data_urls: [{ file_url: "https://files.example/private.zip" }] }));
  api.post("/intent-data", (_q, r) => void r.json({ success: true, data: [scans[0]], meta: { created_count: 1, duplicate_count: 0, credits_remaining: 9 } }));
  api.get("/intent-data", (_q, r) => void r.json({ success: true, data: scans, meta: { total: 3 } }));
  api.get("/projects", (_q, r) => void r.json({ success: true, data: [{ project_identifier: "leq4k7m2x", name: "Example Co website", url: "https://example.com", status: "active" }, { project_identifier: "old1", name: "Old", url: "https://old.example", status: "archived" }], pagination: { current_page: 1, last_page: 1 } }));
  api.get("/projects/:id/leads", (_q, r) => void r.json({
    success: true,
    data: people.slice(0, 3).map((p, i) => ({ ...p, up_id: undefined, created_at: ago(i * 47), ip: "203.0.113.9", events: [{ lead_ip: "203.0.113.9", events: [["/pricing?email=secret-personal@example.org", "/integrations"], ["/demo", "/pricing"], ["/blog/cold-chain-checklist"]][i].map((u) => ({ url: `https://example.com${u}` })) }] })),
    pagination: { current_page: 1, last_page: 37, total: 911 },
  }));
  app.use("/api/v1", api);

  const server = app.listen(0, "127.0.0.1");
  await new Promise((r) => server.once("listening", r));
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return { url, calls, audience, picked, close: () => new Promise((r) => server.close(r)) };
}
