/**
 * Shapes LeadFuze records for an AI conversation: business contact fields only (no home address, demographics,
 * personal emails or internal ids beyond the LeadFuze person id needed for follow-up calls), and short.
 */

export const clean = <T extends Record<string, unknown>>(o: T): Partial<T> =>
  Object.fromEntries(Object.entries(o).filter(([, v]) => v !== null && v !== undefined && v !== "" && !(Array.isArray(v) && v.length === 0))) as Partial<T>;

const first = (v: unknown): string | undefined => {
  if (Array.isArray(v)) return v.length ? String(v[0]) : undefined;
  if (typeof v === "string") return v.split(",")[0]?.trim() || undefined;
  return v === null || v === undefined ? undefined : String(v);
};

const phone = (v: unknown): string | undefined => {
  const p = first(v);
  if (!p) return undefined;
  const digits = p.replace(/[^\d]/g, "");
  if (digits.length === 11 && digits.startsWith("1")) return `+${digits}`;
  if (digits.length === 10) return `+1${digits}`;
  return p.startsWith("+") ? p : `+${digits}`;
};

const short = (v: unknown, n = 240): string | undefined => {
  const s = first(v);
  return s && s.length > n ? s.slice(0, n - 1) + "…" : s;
};

const BUSINESS_CONTACT = ["business_email", "mobile_phone", "direct_number", "linkedin_url"];

/** A preview row from a lead database search: who and where, plus which contact details are on file. */
export function preview(p: any, workOnly = false) {
  const onFile = p.on_file && typeof p.on_file === "object" ? BUSINESS_CONTACT.filter((k) => p.on_file[k] && !(workOnly && k === "mobile_phone")) : undefined;
  return clean({
    up_id: p.up_id,
    name: [p.first_name, p.last_name].filter(Boolean).join(" ") || undefined,
    job_title: p.job_title,
    seniority: p.seniority_level,
    department: p.department,
    company: p.company_name,
    company_domain: p.company_domain,
    company_size: p.company_employee_count,
    company_revenue: p.company_revenue,
    industry: p.primary_industry,
    location: [p.professional_city || p.company_city, p.professional_state || p.company_state, p.country].filter(Boolean).join(", ") || undefined,
    verified_email: p.verified_business_email || undefined,
    on_file: onFile,
  });
}

/** A full person record (reveal or enrichment), business fields only. */
export function person(p: any, workOnly = false) {
  const c = p.company && typeof p.company === "object" ? p.company : {};
  const social = p.social && typeof p.social === "object" ? p.social : {};
  return clean({
    up_id: p.up_id ?? p.lf_id,
    name: p.full_name || [p.first_name, p.last_name].filter(Boolean).join(" ") || undefined,
    job_title: p.job_title,
    seniority: p.seniority_level,
    department: p.department,
    business_email: first(p.business_email),
    business_email_status: p.business_email_validation_status,
    mobile_phone: workOnly ? undefined : phone(p.mobile_phone),
    direct_phone: phone(p.direct_number),
    linkedin_url: first(p.linkedin_url ?? social.linkedin_url),
    location: [p.professional_city, p.professional_state].filter(Boolean).join(", ") || undefined,
    company: clean({
      name: p.company_name ?? c.name,
      domain: p.company_domain ?? c.domain,
      industry: p.primary_industry ?? c.primary_industry,
      size: p.company_employee_count ?? c.employee_count,
      revenue: p.company_revenue ?? c.revenue,
      phone: phone(p.company_phone ?? c.phone),
      linkedin_url: first(p.company_linkedin_url ?? c.linkedin_url),
      location: [p.company_city ?? c.city, p.company_state ?? c.state, p.company_country ?? c.country].filter(Boolean).join(", ") || undefined,
      description: short(p.company_description ?? c.description),
    }),
  });
}

/** A tool answer: a sentence for people, the data for the model, and `view` telling the result card what to draw. */
export function result(view: string | null, data: Record<string, unknown>, summary: string) {
  const structured = view ? { view, ...data } : data;
  return {
    content: [{ type: "text" as const, text: `${summary}\n\n${JSON.stringify(data)}` }],
    structuredContent: structured,
  };
}

export const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;
