import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { LeadFuzeApi } from "./api.js";
import type { Identity } from "./auth.js";
import { registerCard } from "./card.js";
import { config } from "./config.js";
import { accountTools } from "./tools/account.js";
import { companyTools } from "./tools/companies.js";
import { intentTools } from "./tools/intent.js";
import { leadTools } from "./tools/leads.js";
import { peopleTools } from "./tools/people.js";
import { validationTools } from "./tools/validation.js";
import { visitorTools } from "./tools/visitors.js";

const instructions = (businessOnly: boolean) => `LeadFuze has ${businessOnly ? "four" : "five"} products, each with its own tools:
- B2B lead database: count_leads, search_leads, get_more_leads, get_starter_leads, list_industries, reveal_leads, ${businessOnly ? "" : "export_leads, get_export, "}find_companies
- Contact enrichment: enrich_contact
- Email and phone validation: validate_emails, validate_phones
- Buyer intent data: search_intent_topics, start_intent_scan, get_intent_scans${businessOnly ? "" : "\n- Identity resolution pixel (people who visited the user's website): list_pixel_sites, get_site_visitors"}

When the user has just connected LeadFuze or is new to it, call get_account. If starter_leads is available, ask who they want to reach, size it with count_leads, then call get_starter_leads.
Otherwise search and count first; they use no credits. Before a tool that uses credits (reveal_leads, ${businessOnly ? "" : "export_leads, "}enrich_contact, validate_emails, validate_phones, start_intent_scan), confirm the number of records or the topics with the user, unless they already named them.
When the user names a number of people, search for exactly that number. ${businessOnly ? "Intent scans run in the background: check them with get_intent_scans." : "Exports and intent scans run in the background: check them with get_export and get_intent_scans."} Starter leads are picked once, so agree on the market first.
Never guess an email, phone number or any contact detail that a tool did not return. Contact data is for business outreach that follows the law and the recipient's opt-outs.`;

export function createServer(token: string, identity?: Identity, userAgent?: string, businessOnly = false): McpServer {
  const server = new McpServer(
    {
      name: "leadfuze",
      title: "LeadFuze",
      version: config.version,
      websiteUrl: "https://www.leadfuze.com",
      icons: [{ src: `${config.publicUrl}/icon.png`, mimeType: "image/png", sizes: ["512x512"] }],
    },
    { instructions: instructions(businessOnly) },
  );
  const ctx = { api: new LeadFuzeApi(token), identity, businessOnly };
  accountTools(server, ctx);
  leadTools(server, ctx);
  companyTools(server, ctx);
  peopleTools(server, ctx);
  validationTools(server, ctx);
  intentTools(server, ctx);
  if (!businessOnly) visitorTools(server, ctx);
  registerCard(server, identity, userAgent);
  return server;
}
