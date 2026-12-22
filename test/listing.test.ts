// The limits and wording rules both directories check, so a copy edit can't break a submission.
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { beforeAll, expect, it } from "vitest";

const json = (p: string) => JSON.parse(readFileSync(p, "utf8"));
const dir = "build/leadfuze-chatgpt";
let plugin: any;
beforeAll(() => {
  execFileSync("node", ["scripts/package-chatgpt.mjs"]);
  plugin = json(`${dir}/.codex-plugin/plugin.json`);
});

it("fits the length limits", () => {
  const i = plugin.interface;
  expect(i.displayName.length).toBeLessThanOrEqual(30);
  expect(i.shortDescription.length).toBeLessThanOrEqual(30);
  expect(i.longDescription.length).toBeLessThanOrEqual(4000);
  expect(plugin.keywords.length).toBeLessThanOrEqual(25);
  expect(i.defaultPrompt.length).toBeLessThanOrEqual(3);
  for (const p of i.defaultPrompt) expect(p.length).toBeLessThanOrEqual(128);
  const l = json("listing/listing.json");
  expect(l.claudeOneLiner.length).toBeLessThanOrEqual(200);
  expect(readFileSync("listing/claude-description.md", "utf8").length).toBeLessThanOrEqual(2000);
  const { positive, negative } = plugin.extensions["com.openai"].review.test_cases;
  expect([positive.length, negative.length]).toEqual([5, 3]);
});

it("points at files and addresses that exist or are https", () => {
  for (const f of [plugin.interface.logo, plugin.interface.composerIcon, plugin.mcpServers, plugin.skills]) expect(existsSync(`${dir}/${f}`), f).toBe(true);
  for (const k of ["websiteURL", "supportURL", "privacyPolicyURL", "termsOfServiceURL"]) expect(plugin.interface[k]).toMatch(/^https:\/\//);
  const { onboardingSkill } = plugin.extensions["com.openai"];
  expect(onboardingSkill).toMatch(/^\.\/skills\/[^/]+\/SKILL\.md$/);
  expect(existsSync(`${dir}/${onboardingSkill}`)).toBe(true);
});

it("makes no promises about price and no ranking claims, and uses our names", () => {
  const skills = readdirSync(`${dir}/skills`).map((s) => readFileSync(`${dir}/skills/${s}/SKILL.md`, "utf8"));
  const claude = readFileSync("listing/claude-description.md", "utf8") + readFileSync("plugins/leadfuze/README.md", "utf8");
  const text = JSON.stringify(plugin) + skills.join() + claude;
  expect(text).not.toMatch(/\$\d|\bfree\b|trial|discount|pricing plan|\bbest\b|#1|official|leading|TrafficID|annual contract|—/i);
  expect(skills.join()).not.toMatch(/claude|chatgpt/i);
});
