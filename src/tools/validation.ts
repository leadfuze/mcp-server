/** Email and phone validation. */
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { LeadFuzeApi, LeadFuzeError } from "../api.js";
import { clean, plural, result } from "../format.js";
import { type Context, tool, USES_BALANCE } from "./kit.js";

/** Runs one check per value, a few at a time. A bad value becomes a row; a sign-in or balance problem stops the run. */
async function each<T>(values: string[], check: (v: string) => Promise<T>): Promise<(T | { value: string; status: string; note: string })[]> {
  const out: any[] = new Array(values.length);
  let next = 0;
  let stop: LeadFuzeError | undefined;
  const worker = async () => {
    while (next < values.length && !stop) {
      const i = next++;
      try {
        out[i] = await check(values[i]);
      } catch (e) {
        if (!(e instanceof LeadFuzeError)) throw e;
        if (e.code === "invalid") out[i] = { value: values[i], status: "invalid", note: "Did not pass the format check" };
        else if (e.code === "server") out[i] = { value: values[i], status: "unknown", note: "Could not be checked just now" };
        else stop = e;
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(5, values.length) }, worker));
  const done = out.filter(Boolean);
  if (stop && !done.length) throw stop;
  // keep what was already checked (and paid for) and say why the rest stopped
  if (stop) for (let i = 0; i < values.length; i++) out[i] ??= { value: values[i], status: "not checked", note: stop.message };
  return out;
}

const tally = (rows: { status?: string }[]) => {
  const by: Record<string, number> = {};
  for (const r of rows) by[r.status ?? "unknown"] = (by[r.status ?? "unknown"] ?? 0) + 1;
  return by;
};

const sentence = (n: string, by: Record<string, number>) => `Checked ${n}: ${Object.entries(by).map(([k, v]) => `${v} ${k}`).join(", ")}.`;

export async function checkEmail(api: LeadFuzeApi, value: string) {
  const { data } = await api.post("/verification/email", { email: value });
  return clean({
    value: data.email ?? value,
    status: data.status,
    risk: data.risk_level,
    deliverable: data.result?.deliverable,
    catch_all: data.result?.catch_all,
    note: data.result?.catch_all ? "Domain accepts every address" : data.result?.full_inbox ? "Inbox is full" : data.result?.host_exists === false ? "Domain has no mail server" : undefined,
  });
}

export async function checkPhone(api: LeadFuzeApi, value: string, region?: string) {
  const { data } = await api.post("/phone-validation/validate", clean({ phone_number: value, region }));
  return clean({ value: data.formatted?.international ?? value, status: data.status, risk: data.risk_level, line_type: data.result?.number_type, carrier: data.carrier, region: data.result?.region, e164: data.formatted?.e164 });
}

export function validationTools(server: McpServer, { api }: Context) {
  tool(server, "validate_emails", {
    title: "Validate emails",
    description:
      "Checks whether email addresses can receive mail: format, mail server, mailbox, and whether the domain accepts every address. Returns valid, risky, invalid or unknown for each. " +
      "Useful for cleaning a list before sending. Uses 1 validation from the LeadFuze account per address.",
    input: { emails: z.array(z.string().min(1).max(320)).min(1).max(50).describe("1 to 50 email addresses") },
    annotations: { ...USES_BALANCE, idempotentHint: true },
    card: true,
    invoking: "Validating emails",
    invoked: "Emails validated",
    run: async ({ emails }) => {
      const list = [...new Set<string>(emails.map((e: string) => e.trim().toLowerCase()))];
      const checks = await each(list, (v) => checkEmail(api, v));
      const summary = tally(checks as any);
      return result("checks", { kind: "email", summary, checks }, sentence(plural(checks.length, "email"), summary));
    },
  });

  tool(server, "validate_phones", {
    title: "Validate phone numbers",
    description:
      "Checks whether phone numbers are real and dialable, and returns the standard format, line type (mobile or landline), carrier and region. " +
      "Useful for cleaning a call list. Uses 1 validation from the LeadFuze account per number.",
    input: {
      phones: z.array(z.string().min(1).max(40)).min(1).max(50).describe("1 to 50 phone numbers in any common format"),
      region: z.string().length(2).optional().describe("Two-letter country for numbers with no country code. Default US."),
    },
    annotations: { ...USES_BALANCE, idempotentHint: true },
    card: true,
    invoking: "Validating phone numbers",
    invoked: "Phone numbers validated",
    run: async ({ phones, region }) => {
      const checks = await each([...new Set<string>(phones.map((p: string) => p.trim()))], (v) => checkPhone(api, v, region?.toUpperCase()));
      const summary = tally(checks as any);
      return result("checks", { kind: "phone", summary, checks }, sentence(plural(checks.length, "phone number"), summary));
    },
  });
}
