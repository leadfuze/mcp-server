/** Contact enrichment: turn one email, phone or LinkedIn URL into a full business profile. */
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { LeadFuzeError } from "../api.js";
import { clean, person, result } from "../format.js";
import { type Context, tool, USES_BALANCE } from "./kit.js";

export function peopleTools(server: McpServer, { api }: Context) {
  tool(server, "enrich_contact", {
    title: "Enrich a contact",
    description:
      "Looks up one person from an email address, a LinkedIn profile URL or a phone number, and returns their name, job title, business email, business phones, LinkedIn URL and company details. " +
      "Useful for completing a CRM record or finding out who is behind an email. Takes exactly one of the inputs. Uses 1 LeadFuze credit when there is a match and none when there isn't.",
    input: {
      email: z.string().email().optional(),
      linkedin_url: z.string().max(500).optional().describe("e.g. linkedin.com/in/someone"),
      phone: z.string().max(40).optional().describe("Any common format"),
    },
    annotations: { ...USES_BALANCE, idempotentHint: true },
    card: true,
    invoking: "Looking up the contact",
    invoked: "Contact looked up",
    run: async ({ email, linkedin_url, phone }) => {
      const given = [email, linkedin_url, phone].filter(Boolean);
      if (given.length !== 1) throw new LeadFuzeError("Pass exactly one of email, linkedin_url or phone.", 422, "invalid");
      let res: any;
      try {
        res = email
          ? await api.post("/enrichment/email", { email, limit: 1 })
          : linkedin_url
            ? await api.post("/enrichment/linkedin", { linkedin_url })
            : await api.post("/enrichment/phone", { phone });
      } catch (e) {
        if (!(e instanceof LeadFuzeError && e.code === "not_found")) throw e;
      }
      const rows = Array.isArray(res?.data) ? res.data : res?.data ? [res.data] : [];
      const people = rows.slice(0, 1).map(person);
      return result("people", { ...clean({ credits_left: res?.credits?.remaining }), people }, people.length ? `Found ${people[0].name ?? "a match"}.` : "No match on file. No credit was used.");
    },
  });
}
