import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { config } from "../config.js";
import { fetchIdentity } from "../auth.js";
import { clean, result } from "../format.js";
import { type Context, READS, tool } from "./kit.js";

export function accountTools(server: McpServer, ctx: Context) {
  tool(server, "get_account", {
    title: "Get LeadFuze account",
    description:
      "Shows which LeadFuze account is connected, who is signed in, and how many contact records and validations the account has left. " +
      "Use it when the user asks which account they are using or how much balance is left, or before a large reveal, export or validation run.",
    input: {},
    output: {
      id: z.string().describe("Stable opaque id of the signed-in LeadFuze user"),
      email: z.string().optional(),
      name: z.string().optional(),
      account: z.string().optional(),
      ready: z.boolean().describe("Whether every LeadFuze tool works for this account"),
      starter_leads: z.enum(["available", "used"]).optional().describe("The 25 starter leads of a new account: available means get_starter_leads can pick them"),
      contact_records_left: z.number().optional(),
      validations_left: z.number().optional(),
      manage_url: z.string().optional(),
    },
    annotations: READS,
    invoking: "Checking your account",
    invoked: "Account checked",
    meta: { "openai/profile": true },
    run: async () => {
      const me = await fetchIdentity(ctx.api.token);
      const data = clean({
        id: me.sub,
        email: me.email,
        name: me.name,
        account: me.account_name,
        ready: !me.needs_plan,
        starter_leads: me.starter_leads,
        contact_records_left: me.needs_plan ? undefined : me.credits?.lead_database,
        validations_left: me.needs_plan ? undefined : me.credits?.validation,
        manage_url: me.needs_plan ? config.accountInfoUrl : config.appUrl,
      });
      return result(
        null,
        data,
        me.starter_leads === "available"
          ? `Connected to ${me.account_name ?? "LeadFuze"}. 25 starter leads with contact details are ready to pick with get_starter_leads: ask who the user wants to reach.`
          : me.needs_plan
          ? `Connected to ${me.account_name ?? "LeadFuze"}. This account can size markets with count_leads${me.starter_leads ? " and read its starter leads with get_starter_leads" : ""}. What the other tools need: ${config.accountInfoUrl}`
          : `Connected to ${me.account_name ?? "LeadFuze"}${me.email ? ` as ${me.email}` : ""}.`,
      );
    },
  });
}
