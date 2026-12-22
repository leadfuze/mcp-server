/**
 * A thin client for the LeadFuze REST API (https://www.leadfuze.com/api-docs/).
 * The bearer is the signed-in user's OAuth access token, or an lfz_ API key for self-hosted and header-configured clients.
 */
import { config } from "./config.js";

export class LeadFuzeError extends Error {
  constructor(
    message: string,
    public status: number,
    public code: "auth" | "plan" | "credits" | "forbidden" | "not_found" | "invalid" | "rate_limit" | "server",
  ) {
    super(message);
  }
}

type Query = Record<string, string | number | boolean | undefined>;

export class LeadFuzeApi {
  constructor(readonly token: string, private base = config.apiBase) {}

  get<T = any>(path: string, query?: Query) {
    return this.call<T>("GET", path, undefined, query);
  }

  post<T = any>(path: string, body?: unknown, headers?: Record<string, string>) {
    return this.call<T>("POST", path, body ?? {}, undefined, headers);
  }

  private async call<T>(method: string, path: string, body?: unknown, query?: Query, headers: Record<string, string> = {}): Promise<T> {
    const url = new URL(this.base + path);
    for (const [k, v] of Object.entries(query ?? {})) if (v !== undefined) url.searchParams.set(k, String(v));
    let res: Response;
    try {
      res = await fetch(url, {
        method,
        headers: {
          Accept: "application/json",
          Authorization: `Bearer ${this.token}`,
          "User-Agent": `leadfuze-mcp/${config.version}`,
          ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
          ...headers,
        },
        body: body !== undefined ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(60_000),
      });
    } catch {
      throw new LeadFuzeError("LeadFuze did not answer in time. Try again in a moment.", 504, "server");
    }
    const text = await res.text();
    let json: any = undefined;
    try {
      json = text ? JSON.parse(text) : undefined;
    } catch {
      /* not JSON */
    }
    if (res.ok) return json as T;
    throw toError(res.status, json, text);
  }
}

function toError(status: number, json: any, text: string): LeadFuzeError {
  const msg: string = json?.message || json?.error?.message || json?.error_description || (typeof json?.error === "string" ? json.error : "") || "";
  const detail = json?.errors ? " " + Object.values(json.errors).flat().join(" ") : "";
  switch (status) {
    case 401:
      return new LeadFuzeError("Your LeadFuze sign-in expired or was disconnected. Reconnect LeadFuze and try again.", 401, "auth");
    case 402:
      // The API's own wording names prices and plans. App directories don't allow that inside a listing, so say it neutrally.
      if (/plan/i.test(msg)) {
        return new LeadFuzeError(`This LeadFuze account doesn't include this tool. A new account can use count_leads and get_starter_leads (25 people with contact details). What the other tools need: ${config.accountInfoUrl}`, 402, "plan");
      }
      return new LeadFuzeError(`This LeadFuze account doesn't have enough balance for this. The account owner can manage it in LeadFuze (${config.appUrl}).`, 402, "credits");
    case 403:
      return new LeadFuzeError(msg || "This LeadFuze account can't do that.", 403, "forbidden");
    case 404:
      return new LeadFuzeError(msg || "Not found. It may have expired or belong to another account.", 404, "not_found");
    case 422:
    case 400:
      return new LeadFuzeError(`${msg || "LeadFuze could not accept that input."}${detail}`.trim(), status, "invalid");
    case 429:
      return new LeadFuzeError("LeadFuze is rate limiting this account. Wait a minute and try again.", 429, "rate_limit");
    default:
      return new LeadFuzeError(`LeadFuze had a problem (HTTP ${status}). ${msg || text.slice(0, 200)}`.trim(), status, "server");
  }
}
