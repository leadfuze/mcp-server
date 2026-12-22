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
      ready: z.boolean().describe("Whether the account can look up data"),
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
        contact_records_left: me.credits?.lead_database,
        validations_left: me.credits?.validation,
        manage_url: config.appUrl,
      });
      return result(
        null,
        data,
        me.needs_plan
          ? `Connected to ${me.account_name ?? "LeadFuze"}, but the account isn't set up for data yet. The account owner can finish setup in LeadFuze: ${config.appUrl}`
          : `Connected to ${me.account_name ?? "LeadFuze"}${me.email ? ` as ${me.email}` : ""}.`,
      );
    },
  });
}
