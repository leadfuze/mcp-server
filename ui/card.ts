/** Draws a LeadFuze tool result inside ChatGPT or Claude. Text always goes in through textContent: names and companies are data. */
import { App, PostMessageTransport } from "@modelcontextprotocol/ext-apps";

type Data = Record<string, any>;
type Child = Node | string | undefined | false | null;

const app = new App({ name: "LeadFuze results", version: "2.0.0" }, {});
const root = document.getElementById("card")!;

function h(tag: string, props: Record<string, any> = {}, ...children: Child[]): HTMLElement {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else if (v !== undefined && v !== false) el.setAttribute(k === "cls" ? "class" : k, v === true ? "" : String(v));
  }
  el.append(...(children.filter((c) => c !== undefined && c !== null && c !== false && c !== "") as (Node | string)[]));
  return el;
}

const PATHS: Record<string, string[]> = {
  mail: ["M22 6c0-1.1-.9-2-2-2H4a2 2 0 0 0-2 2v12c0 1.1.9 2 2 2h16a2 2 0 0 0 2-2V6Z", "m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"],
  phone: ["M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92Z"],
  link: ["M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71", "M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"],
};
const NS = "http://www.w3.org/2000/svg";
function svg(viewBox: string, paths: string[], attrs: Record<string, string>): SVGElement {
  const s = document.createElementNS(NS, "svg");
  for (const [k, v] of Object.entries({ viewBox, "aria-hidden": "true", ...attrs })) s.setAttribute(k, v);
  for (const d of paths) {
    const p = document.createElementNS(NS, "path");
    p.setAttribute("d", d);
    s.append(p);
  }
  return s;
}
const icon = (name: string) => svg("0 0 24 24", PATHS[name], { fill: "none", stroke: "currentColor", "stroke-width": "2", "stroke-linecap": "round", "stroke-linejoin": "round" });
const mark = () =>
  svg("36.25 36.61 15 15", ["M42.04 37.61s2.046 1.532-.314 4.71c0 0-3.012 4.137-1.079 6.72 0 0 1.322 1.453 2.315 1.578-5.093-4.822 5.101-7.353 2.563-.732 2.178-1.34 4.167-9.465-3.484-12.276z"], { fill: "#EC971D", class: "mark" });

const tag = (text: string, cls = "", ic?: string) => h("span", { cls: `tag ${cls}` }, ic ? icon(ic) : undefined, text);
const count = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;
const head = (title: string, aside?: string) => h("header", {}, mark(), h("h1", {}, title), aside ? h("span", { cls: "aside" }, aside) : undefined);
const joined = (...parts: (string | undefined)[]) => parts.filter(Boolean).join(" · ");
const empty = (text: string) => h("p", { cls: "empty" }, text);
/** Actions go back through the conversation, so the person sees and confirms anything that uses balance. */
const ask = (text: string) => void app.sendMessage({ role: "user", content: [{ type: "text", text }] }).catch(() => {});
/** The ids go to the model quietly, so the message the person sees reads like something they would say. */
async function askToReveal(picked: Map<string, string>, search: string) {
  const ids = `up_ids ${[...picked.keys()].join(", ")}`;
  const names = `Reveal contact details for ${[...picked.values()].join(", ")}`;
  const told = await app.updateModelContext({ content: [{ type: "text", text: `The user picked these people to reveal: search_id ${search}, ${ids}.` }] }).then(() => true, () => false);
  ask(told ? `${names}.` : `${names} (${ids}) from this LeadFuze search.`);
}
const canAsk = () => !!app.getHostCapabilities()?.message;

const VIEWS: Record<string, (d: Data) => Child[]> = {
  leads(d) {
    const picked = new Map<string, string>();
    const reveal = h("button", { cls: "main", disabled: true, onclick: () => void askToReveal(picked, d.search_id) }, "Reveal contacts") as HTMLButtonElement;
    const rows = d.leads.map((p: Data) => {
      const box = h("input", { type: "checkbox", "aria-label": `Select ${p.name}` }) as HTMLInputElement;
      box.addEventListener("change", () => {
        if (box.checked) picked.set(p.up_id, p.name);
        else picked.delete(p.up_id);
        reveal.disabled = !picked.size;
        reveal.textContent = picked.size ? `Reveal ${count(picked.size, "contact")}` : "Reveal contacts";
      });
      const on = new Set<string>(p.on_file ?? []);
      return h(
        "li",
        { cls: "lead" },
        h(
          "label",
          {},
          canAsk() && p.up_id ? box : undefined,
          h("div", { cls: "who" }, h("div", { cls: "name" }, p.name ?? "Name on file"), h("div", { cls: "sub" }, joined(p.job_title, p.company)), h("div", { cls: "sub" }, joined(p.industry, p.company_size && `${p.company_size} employees`, p.location))),
        ),
        h("div", { cls: "right", "aria-label": "On file" }, on.has("business_email") && tag("Email", "", "mail"), on.has("mobile_phone") && tag("Mobile", "", "phone"), on.has("direct_number") && !on.has("mobile_phone") && tag("Direct", "", "phone"), on.has("linkedin_url") && tag("LinkedIn", "", "link")),
      );
    });
    return [
      head("Leads", d.total === undefined ? undefined : `${count(d.total, "match", "matches")}`),
      rows.length ? h("ul", {}, ...rows) : empty("No one matches these filters."),
      rows.length && canAsk() && h("footer", {}, reveal, d.next_cursor && h("button", { onclick: () => ask("Show the next page of these leads.") }, "Next page")),
    ];
  },

  people(d) {
    return [
      head(d.people.length === 1 ? "Contact profile" : "Contact profiles", d.people.length > 1 ? count(d.people.length, "person", "people") : undefined),
      d.people.length ? h("ul", {}, ...d.people.map(profile)) : empty("No match on file. No credit was used."),
    ];
  },

  companies(d) {
    return [
      head("Companies"),
      d.companies.length
        ? h("ul", {}, ...d.companies.map((c: Data) => h("li", {}, h("div", { cls: "who" }, h("div", { cls: "name" }, c.name ?? c.domain), h("div", { cls: "sub" }, joined(c.domain, c.industry))), h("div", { cls: "right" }, c.size && tag(`${c.size} employees`)))))
        : empty("No companies match."),
    ];
  },

  checks(d) {
    const cls = (s: string) => ({ valid: "valid", risky: "risky", invalid: "invalid" })[s] ?? "";
    return [
      head(d.kind === "email" ? "Email validation" : "Phone validation", `${count(d.checks.length, "checked", "checked")}`),
      h("div", { cls: "totals" }, ...Object.entries(d.summary as Record<string, number>).map(([s, n]) => tag(`${n} ${s}`, cls(s)))),
      h("ul", {}, ...d.checks.map((c: Data) => h("li", {}, h("div", { cls: "who" }, h("div", { cls: "name" }, c.value), h("div", { cls: "sub" }, c.note ?? joined(c.line_type, c.carrier, c.region) ?? "")), h("div", { cls: "right" }, tag(c.status, cls(c.status)))))),
    ];
  },

  topics(d) {
    return [
      head("Buyer intent topics", count(d.topics.length, "topic")),
      d.topics.length
        ? h("ul", {}, ...d.topics.map((t: Data) => h("li", {}, h("div", { cls: "who" }, h("div", { cls: "name" }, t.topic), h("div", { cls: "sub" }, t.audience === "b2c" ? "Consumers" : "Business buyers")), canAsk() && h("button", { onclick: () => ask(`Start a LeadFuze intent scan for "${t.topic}" (topic_id ${t.topic_id}, ${t.audience}).`) }, "Scan"))))
        : empty("No topic by that name. Try a broader term."),
    ];
  },

  scans(d) {
    const cls = (s: string) => ({ ready: "ready", failed: "failed" })[s] ?? "progress";
    return [
      head("Intent scans"),
      d.scans.length ? h("ul", {}, ...d.scans.map((s: Data) => h("li", {}, h("div", { cls: "who" }, h("div", { cls: "name" }, s.topic), h("div", { cls: "sub" }, joined(s.audience === "b2c" ? "Consumers" : "Business buyers", s.started && `Started ${s.started}`))), h("div", { cls: "right" }, tag(s.status, cls(s.status)))))) : empty("No intent scans yet."),
      d.scans.length && open(d.scans[0].open_url, "Open in LeadFuze"),
    ];
  },

  visitors(d) {
    return [
      head("Website visitors", d.total === undefined ? undefined : `${count(d.total, "person", "people")} identified`),
      d.visitors.length ? h("ul", {}, ...d.visitors.map((v: Data) => profile(v, v))) : empty("No visitors identified yet."),
      d.next_page && canAsk() && h("footer", {}, h("button", { onclick: () => ask("Show the next page of website visitors.") }, "Next page")),
    ];
  },
};

function profile(p: Data, visit?: Data | number): HTMLElement {
  const c = p.company ?? {};
  const v = typeof visit === "object" ? visit : undefined;
  const field = (label: string, value?: string) => value && h("div", {}, h("dt", {}, label), h("dd", {}, value));
  const status = String(p.business_email_status ?? "");
  return h(
    "li",
    { cls: "profile" },
    h("div", { cls: "head" }, h("div", { cls: "who" }, h("div", { cls: "name" }, p.name ?? "Unknown"), h("div", { cls: "sub" }, joined(p.job_title, c.name))), v?.identified_at ? h("span", { cls: "when" }, when(v.identified_at)) : /^valid/i.test(status) && tag("Verified email", "valid")),
    h("dl", {}, field("Business email", p.business_email), field("Mobile", dial(p.mobile_phone)), field("Direct phone", dial(p.direct_phone)), field("LinkedIn", p.linkedin_url), !v && field("Location", p.location), !v && field("Company", joined(c.domain, c.size && `${c.size} employees`)), !v && field("Industry", c.industry)),
    v?.pages?.length && h("div", { cls: "paths" }, ...v.pages.map((x: string) => h("span", { cls: "tag path" }, x))),
  );
}

const dial = (n?: string) => n?.replace(/^\+1(\d{3})(\d{3})(\d{4})$/, "+1 $1-$2-$3");
const when = (iso: string) => {
  const d = new Date(iso);
  return isNaN(+d) ? "" : d.toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
};
const open = (url: string, label: string) => h("footer", {}, h("button", { onclick: () => void app.openLink({ url }).catch(() => {}) }, label));

function draw(d?: Data, error?: string) {
  const view = d && VIEWS[d.view];
  const parts = error ? [head("LeadFuze"), empty(error)] : view ? view(d) : [];
  root.replaceChildren(...(parts.filter(Boolean) as Node[]));
}

const theme = (t?: string) => {
  document.documentElement.dataset.theme = t ?? (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
};

app.ontoolresult = (r) => draw(r.structuredContent as Data, r.isError ? (r.content?.find((c) => c.type === "text") as any)?.text ?? "Something went wrong." : undefined);
app.onhostcontextchanged = (c) => c.theme && theme(c.theme);
app.onerror = console.error;
theme();
await app.connect(new PostMessageTransport(window.parent, window.parent));
theme(app.getHostContext()?.theme);
