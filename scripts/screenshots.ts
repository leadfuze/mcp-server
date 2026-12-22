/**
 * Takes the listing screenshots: runs the real server against the sample data in test/mock-api.ts, calls a tool per
 * product, and photographs the card as a host shows it (only the card, no prompt, 2x).
 *   npm run build && npx tsx scripts/screenshots.ts <output folder>
 */
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { build } from "esbuild";
import { mkdirSync, writeFileSync } from "node:fs";
import type { AddressInfo } from "node:net";
import { chromium } from "playwright-core";
import { config } from "../dist/config.js";
import { createApp } from "../dist/http.js";
import { people, startMockApi } from "../test/mock-api.js";

const out = process.argv[2] ?? "screenshots";
mkdirSync(out, { recursive: true });
const texas = { job_titles: ["VP of Operations", "Director of Operations"], industries: ["Truck Transportation", "Warehousing And Storage"], states: ["TX"], limit: 5 };
export const SHOTS: { file: string; product: string; prompt: string; tool: string; args: any }[] = [
  { file: "1-b2b-lead-database", product: "B2B lead database", prompt: "Find operations leaders at Texas trucking and warehousing companies.", tool: "search_leads", args: texas },
  { file: "2-contact-enrichment", product: "Contact enrichment", prompt: "Who is behind this email, and what is their direct number?", tool: "enrich_contact", args: { email: people[0].business_email } },
  { file: "3-email-phone-validation", product: "Email and phone validation", prompt: "Check these emails before I send my campaign.", tool: "validate_emails", args: { emails: ["dana@northlinelogistics.example", "marcus@cedarridgefreight.example", "info@harborpine.example", "j.ortiz@oldco.example", "priya@lonemesa.example"] } },
  { file: "4-buyer-intent-data", product: "Buyer intent data", prompt: "Which buyer intent topics cover warehouse software?", tool: "search_intent_topics", args: { search: "warehouse" } },
  { file: "5-website-visitors", product: "Identity resolution pixel", prompt: "Who visited my website today, and what did they look at?", tool: "get_site_visitors", args: { site_id: "leq4k7m2x", limit: 3 } },
];

const mock = await startMockApi();
const http = createApp().listen(0, "127.0.0.1");
await new Promise((r) => http.once("listening", r));
const base = `http://127.0.0.1:${(http.address() as AddressInfo).port}`;
Object.assign(config, { apiBase: `${mock.url}/api/v1`, authServer: mock.url, publicUrl: base });
mock.audience.value = `${base}/mcp`;
const client = new Client({ name: "screenshots", version: "1" });
await client.connect(new StreamableHTTPClientTransport(new URL(`${base}/mcp`), { requestInit: { headers: { Authorization: "Bearer lfo_good" } } }));
const card = ((await client.readResource({ uri: "ui://leadfuze/results-1.html" })).contents[0] as any).text;

// a minimal MCP Apps host
const { outputFiles } = await build({
  stdin: {
    resolveDir: process.cwd(),
    contents: `import { AppBridge, PostMessageTransport } from "@modelcontextprotocol/ext-apps/app-bridge";
      window.show = (html, result, theme) => new Promise(async (done) => {
        const f = document.querySelector("iframe");
        const bridge = new AppBridge(null, { name: "host", version: "1" }, { message: { text: {} }, openLinks: {} }, { hostContext: { theme } });
        bridge.onsizechange = ({ height }) => { if (height) f.style.height = height + "px"; };
        bridge.oninitialized = () => { bridge.sendToolResult(result); setTimeout(done, 500); };
        await bridge.connect(new PostMessageTransport(f.contentWindow, f.contentWindow));
        f.srcdoc = html;
      });`,
  },
  bundle: true, format: "iife", write: false,
});
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? "/usr/bin/google-chrome" });
const shoot = async (shot: (typeof SHOTS)[number], width: number, theme: string, name: string) => {
  const page = await browser.newPage({ viewport: { width, height: 900 }, deviceScaleFactor: 2, timezoneId: "America/Phoenix" });
  page.on("pageerror", (e) => console.error(shot.file, e.message));
  await page.setContent(`<body style="margin:0"><iframe style="border:0;width:100%;display:block;height:200px"></iframe></body>`);
  await page.addScriptTag({ content: outputFiles[0].text });
  const result = await client.callTool({ name: shot.tool, arguments: shot.args });
  await page.evaluate(([h, r, t]) => (window as any).show(h, r, t), [card, result, theme] as any);
  await page.locator("iframe").screenshot({ path: `${out}/${name}.png` });
  await page.close();
};
for (const s of SHOTS) await shoot(s, 760, "light", s.file);
if (process.argv.includes("--check")) for (const s of SHOTS) { await shoot(s, 375, "light", `check-phone-${s.file}`); await shoot(s, 760, "dark", `check-dark-${s.file}`); }
writeFileSync(`${out}/prompts.json`, JSON.stringify(SHOTS.map(({ file, product, prompt }) => ({ file: `${file}.png`, product, prompt })), null, 2) + "\n");
await browser.close();
await client.close();
http.close();
await mock.close();
