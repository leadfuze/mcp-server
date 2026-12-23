/** The hosted server (https://mcp.leadfuze.com/mcp): sign-in discovery, the MCP endpoint, and the pages directories check. */
import { fileURLToPath } from "node:url";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import cors from "cors";
import express, { type Request, type Response } from "express";
import { LeadFuzeError } from "./api.js";
import { authenticate } from "./auth.js";
import { config, ENDPOINTS, type Endpoint, resourceUrl } from "./config.js";
import { createServer } from "./server.js";
import { challenge, SCOPE } from "./tools/kit.js";

const rpcError = (res: Response, status: number, message: string) => res.status(status).json({ jsonrpc: "2.0", error: { code: -32000, message }, id: null });

export function createApp() {
  const app = express();
  app.disable("x-powered-by");
  app.use(cors({ origin: "*", exposedHeaders: ["Mcp-Session-Id", "WWW-Authenticate", "MCP-Protocol-Version"] }));
  app.use(express.json({ limit: "1mb" }));

  app.get("/health", (_req, res) => void res.json({ status: "ok", version: config.version }));
  app.get("/icon.png", (_req, res) => void res.sendFile(fileURLToPath(new URL("./icon.png", import.meta.url)), { maxAge: "1d" }));
  app.get("/", (_req, res) => void res.redirect(302, "https://www.leadfuze.com/"));

  const resource = (at?: Endpoint) => (_req: Request, res: Response) =>
    void res.json({
      resource: resourceUrl(at),
      resource_name: "LeadFuze",
      authorization_servers: [config.authServer],
      scopes_supported: [SCOPE, "openid", "email", "profile"],
      bearer_methods_supported: ["header"],
      resource_documentation: "https://www.leadfuze.com/api-docs/",
      resource_policy_uri: "https://www.leadfuze.com/privacy/",
      resource_tos_uri: "https://www.leadfuze.com/terms/",
    });
  app.get("/.well-known/oauth-protected-resource", resource());
  // older clients look for the sign-in server's metadata here instead of following authorization_servers
  app.get("/.well-known/oauth-authorization-server", (_req, res) => void res.redirect(302, `${config.authServer}/.well-known/oauth-authorization-server`));

  app.get("/.well-known/openai-apps-challenge", (_req, res) => {
    if (!config.openaiChallenge) return void res.status(404).type("text/plain").send("Not set");
    res.type("text/plain").send(config.openaiChallenge);
  });

  for (const at of Object.keys(ENDPOINTS) as Endpoint[]) {
    app.get(`/.well-known/oauth-protected-resource${at}`, resource(at));
    app.post(at, async (req, res) => {
      const token = /^Bearer\s+(\S+)$/i.exec(req.headers.authorization ?? "")?.[1];
      if (!token) return void rpcError(res.setHeader("WWW-Authenticate", challenge(undefined, at)), 401, "Sign in to LeadFuze to use this server.");
      let identity;
      try {
        identity = await authenticate(token);
      } catch (e) {
        if (e instanceof LeadFuzeError && e.code === "auth") return void rpcError(res.setHeader("WWW-Authenticate", challenge("invalid_token", at)), 401, e.message);
        console.error("[auth]", e instanceof Error ? e.message : e);
        return void rpcError(res, 503, "LeadFuze could not check your sign-in. Try again in a moment.");
      }
      // stateless: every request gets its own server, so any instance can answer and nothing is shared between accounts
      const server = createServer(token, identity, req.headers["user-agent"], ENDPOINTS[at].businessOnly);
      const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
      res.on("close", () => {
        void transport.close();
        void server.close();
      });
      try {
        await server.connect(transport);
        await transport.handleRequest(req, res, req.body);
      } catch (e) {
        console.error("[mcp]", e);
        if (!res.headersSent) rpcError(res, 500, "Something went wrong on our side.");
      }
    });
    // no server-initiated stream and no sessions to end
    app.all(at, (_req, res) => void rpcError(res.setHeader("Allow", "POST"), 405, "Use POST."));
  }

  // e.g. a body that isn't JSON
  app.use((err: any, _req: Request, res: Response, _next: unknown) => void rpcError(res, err?.status ?? 500, err?.status ? "Bad request." : "Something went wrong on our side."));
  return app;
}
