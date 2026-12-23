/**
 * Builds the ChatGPT plugin ZIP to upload at platform.openai.com, from listing/ and the same skills the Claude Code plugin uses.
 *   npm run package:chatgpt [-- --demo-video https://...]
 */
import { execFileSync } from "node:child_process";
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const listing = JSON.parse(readFileSync("listing/listing.json", "utf8"));
const i = process.argv.indexOf("--demo-video");
const video = i > 0 ? process.argv[i + 1] : undefined;
const dir = "build/leadfuze-chatgpt";
const write = (path, data) => writeFileSync(`${dir}/${path}`, JSON.stringify(data, null, 2) + "\n");
const company = { name: "LeadFuze", email: "help@leadfuze.com", url: listing.urls.website };
const auth = "https://console.leadfuze.com/oauth";
const scopes = ["leadfuze", "openid", "email"];

rmSync(dir, { recursive: true, force: true });
mkdirSync(`${dir}/.codex-plugin`, { recursive: true });
mkdirSync(`${dir}/assets`);
cpSync("plugins/leadfuze/skills", `${dir}/skills`, { recursive: true });
// website visitors, buyer intent and exports: not in the Claude plugin, whose address leaves those tools out (see ENDPOINTS in src/config.ts)
cpSync("listing/chatgpt-skills", `${dir}/skills`, { recursive: true });
cpSync("assets/icon.png", `${dir}/assets/icon.png`);

write(".codex-plugin/plugin.json", {
  name: "leadfuze",
  version: "1.0.0",
  description: listing.description,
  author: company,
  homepage: listing.urls.website,
  repository: "https://github.com/leadfuze/mcp-server",
  license: "MIT",
  keywords: listing.keywords,
  skills: "./skills/",
  mcpServers: "./.mcp.json",
  interface: {
    displayName: listing.title,
    shortDescription: listing.subtitle,
    longDescription: readFileSync("listing/long-description.md", "utf8").trim(),
    developerName: "LeadFuze",
    category: listing.category,
    capabilities: [],
    websiteURL: listing.urls.website,
    supportURL: listing.urls.support,
    privacyPolicyURL: listing.urls.privacy,
    termsOfServiceURL: listing.urls.terms,
    defaultPrompt: listing.starterPrompts,
    brandColor: "#EC971D",
    brandColorDark: "#EC971D",
    composerIcon: "./assets/icon.png",
    logo: "./assets/icon.png",
  },
  extensions: {
    "com.openai": {
      onboardingSkill: "./skills/build-prospect-list/SKILL.md",
      review: { ...listing.review, ...(video ? { demo_recording_url: video } : {}) },
      publication: { countries: listing.countries, release_notes: listing.releaseNotes },
    },
  },
});
write(".mcp.json", {
  mcpServers: {
    leadfuze: {
      url: "https://mcp.leadfuze.com/mcp",
      extensions: {
        "com.openai": {
          auth: {
            type: "oauth",
            authorizationUrl: `${auth}/authorize`,
            tokenUrl: `${auth}/token`,
            // registration rather than a client metadata address: the submission page's connect step has failed with the latter
            registrationUrl: `${auth}/register`,
            client: { mode: "dcr" },
            resource: "https://mcp.leadfuze.com/mcp",
            baseScopes: scopes,
            defaultScopes: scopes,
          },
        },
      },
    },
  },
});
const zip = resolve("build/leadfuze-chatgpt-plugin.zip");
rmSync(zip, { force: true });
execFileSync("zip", ["-qrX", zip, "."], { cwd: dir });
console.log(zip + (video ? "" : "\nNo --demo-video yet: OpenAI needs one before you submit."));
