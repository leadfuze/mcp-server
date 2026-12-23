/** Shared pieces for the tools: how one is registered, its annotations, and how API errors reach the model. */
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { z } from "zod";
import { LeadFuzeApi, LeadFuzeError } from "../api.js";
import type { Identity } from "../auth.js";
import { config, type Endpoint } from "../config.js";
import { CARD_URI } from "../card.js";

export type Context = { api: LeadFuzeApi; identity?: Identity; /** Work contact details only: no mobile numbers, exports or visitors */ workOnly?: boolean };

/** Only fetches. */
export const READS = { readOnlyHint: true, destructiveHint: false, openWorldHint: false } as const;
/** Uses the account's balance, but deletes and overwrites nothing. */
export const USES_BALANCE = { readOnlyHint: false, destructiveHint: false, openWorldHint: false } as const;

export const SCOPE = "leadfuze";
const SECURITY = [{ type: "oauth2", scopes: [SCOPE] }];

export const challenge = (error?: string, at: Endpoint = "/mcp") =>
  `Bearer ${error ? `error="${error}", ` : ""}resource_metadata="${config.publicUrl}/.well-known/oauth-protected-resource${at}", scope="${SCOPE} openid email"`;

type Shape = z.ZodRawShape;
type ToolSpec<S extends Shape> = {
  title: string;
  description: string;
  input: S;
  output?: Shape;
  annotations: { readOnlyHint: boolean; destructiveHint: boolean; openWorldHint: boolean; idempotentHint?: boolean };
  /** Draw the LeadFuze result card for this tool */
  card?: boolean;
  invoking: string;
  invoked: string;
  meta?: Record<string, unknown>;
  run: (input: z.infer<z.ZodObject<S>>) => Promise<any>;
};

export function tool<S extends Shape>(server: McpServer, name: string, spec: ToolSpec<S>) {
  server.registerTool(
    name,
    {
      title: spec.title,
      description: spec.description,
      inputSchema: spec.input,
      ...(spec.output ? { outputSchema: spec.output } : {}),
      annotations: { title: spec.title, ...spec.annotations },
      _meta: {
        securitySchemes: SECURITY,
        ...(spec.card ? { ui: { resourceUri: CARD_URI, visibility: ["model", "app"] }, "ui/resourceUri": CARD_URI } : {}),
        "openai/toolInvocation/invoking": spec.invoking,
        "openai/toolInvocation/invoked": spec.invoked,
        ...spec.meta,
      },
    } as any,
    (async (input: any) => {
      try {
        return await spec.run(input);
      } catch (e) {
        if (!(e instanceof LeadFuzeError)) {
          console.error(`[${name}]`, e);
          return { content: [{ type: "text", text: "Something went wrong on our side. Try again in a moment." }], isError: true };
        }
        return {
          content: [{ type: "text", text: e.message }],
          isError: true,
          // tells ChatGPT to show its reconnect prompt
          ...(e.code === "auth" ? { _meta: { "mcp/www_authenticate": [challenge("invalid_token")] } } : {}),
        };
      }
    }) as any,
  );
}
