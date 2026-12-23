/** Checks who a bearer token belongs to by asking the LeadFuze console, and remembers the answer briefly. */
import { createHash } from "node:crypto";
import { LeadFuzeError } from "./api.js";
import { config, ENDPOINTS, type Endpoint, resourceUrl } from "./config.js";

export type Identity = {
  sub: string;
  email?: string;
  name?: string;
  account_id: string;
  account_name?: string;
  needs_plan: boolean;
  /** The 25 leads a new account picks once; absent for customers */
  starter_leads?: "available" | "used";
  credits?: { lead_database?: number; validation?: number };
  auth: "oauth" | "api_key";
  aud?: string;
  client_id?: string;
  scope?: string;
};

const TTL = 60_000;
const cache = new Map<string, { until: number; me: Identity }>();
const hash = (t: string) => createHash("sha256").update(t).digest("hex");

export async function fetchIdentity(token: string): Promise<Identity> {
  let res: Response;
  try {
    res = await fetch(`${config.authServer}/oauth/userinfo`, {
      headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    throw new LeadFuzeError("LeadFuze did not answer in time. Try again in a moment.", 504, "server");
  }
  if (res.status === 401) throw new LeadFuzeError("Your LeadFuze sign-in expired or was disconnected. Reconnect LeadFuze and try again.", 401, "auth");
  if (!res.ok) throw new LeadFuzeError("LeadFuze could not check your sign-in. Try again in a moment.", res.status, "server");
  return (await res.json()) as Identity;
}

/** The identity for a request's token. Throws an auth error when it is unknown, expired or meant for another service. */
export async function authenticate(token: string): Promise<Identity> {
  const key = hash(token);
  const hit = cache.get(key);
  if (hit && hit.until > Date.now()) return hit.me;
  cache.delete(key);
  const me = await fetchIdentity(token);
  // an OAuth token is bound to the server it was issued for (RFC 8707); API keys have no audience
  if (me.auth === "oauth" && ![config.publicUrl, ...(Object.keys(ENDPOINTS) as Endpoint[]).map(resourceUrl)].includes((me.aud ?? "").replace(/\/$/, ""))) throw new LeadFuzeError("This sign-in was made for a different service. Reconnect LeadFuze.", 401, "auth");
  if (cache.size > 5000) cache.clear();
  cache.set(key, { until: Date.now() + TTL, me });
  return me;
}

export const clearIdentityCache = () => cache.clear();
