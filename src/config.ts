// Where the LeadFuze API and its sign-in live, and how this server names itself. Override with env vars for local testing.
const trim = (v: string) => v.replace(/\/+$/, "");

export const config = {
  /** LeadFuze REST API base, e.g. https://console.leadfuze.com/api/v1 */
  apiBase: trim(process.env.LEADFUZE_API_BASE ?? "https://console.leadfuze.com/api/v1"),
  /** OAuth authorization server (issuer) that signs LeadFuze users in */
  authServer: trim(process.env.LEADFUZE_AUTH_SERVER ?? "https://console.leadfuze.com"),
  /** Public origin of this MCP server, e.g. https://mcp.leadfuze.com */
  publicUrl: trim(process.env.PUBLIC_URL ?? "https://mcp.leadfuze.com"),
  /** The LeadFuze web app, for links people can open */
  appUrl: trim(process.env.LEADFUZE_APP_URL ?? "https://console.leadfuze.com/app"),
  /** Where people read what each kind of account includes. An information page: app directories don't allow checkout links. */
  accountInfoUrl: "https://www.leadfuze.com/pricing/",
  /** OpenAI plugin domain verification token (served at /.well-known/openai-apps-challenge) */
  openaiChallenge: process.env.OPENAI_APPS_CHALLENGE ?? "",
  version: "2.0.0",
};

/**
 * The addresses this server answers on. Claude's directory doesn't list tools that put names to anonymous website visitors,
 * so its address leaves those two out; everything else is the same.
 */
export const ENDPOINTS = { "/mcp": { visitors: true }, "/claude": { visitors: false } } as const;
export type Endpoint = keyof typeof ENDPOINTS;

export const resourceUrl = (at: Endpoint = "/mcp") => `${config.publicUrl}${at}`;
