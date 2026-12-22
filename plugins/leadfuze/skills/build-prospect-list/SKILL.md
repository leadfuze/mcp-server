---
name: build-prospect-list
description: Build a B2B prospect list from a description of the ideal customer. Use when the user wants leads, prospects, decision makers, a target market sized, or a list for outbound sales, recruiting or marketing.
---

# Build a prospect list

New to LeadFuze? If `get_account` shows `starter_leads` as available, agree on the market with the user, check it with `count_leads`, then call `get_starter_leads`. It gives 25 people with contact details and can be used once per person, so don't call it with a market the user hasn't confirmed.

1. Turn the request into filters: job titles, seniority, industry, company size, location, and which contact details must be on file. If the industry has no exact name, look it up with `list_industries`, or use `company_description` phrases for a niche. Ask one question only if the target is too vague to search.
2. Call `count_leads`. Tell the user the size of the market. If it is over about 50,000, suggest one filter that narrows it. If it is under 20, loosen the tightest filter and say which one.
3. Call `search_leads` and show the matches. Previews say which contact details are on file, not what they are.
4. Agree on how many people the user wants, and say that each new person uses one LeadFuze credit.
   - Up to 100 people to use right here: `reveal_leads` with the people they picked.
   - A bigger list, or a file: `export_leads` with `max_people` set to the agreed number, then `get_export` for the link.
5. When working in a project folder and the user wants a file, write the revealed people to a CSV with the columns name, job_title, company, domain, business_email, mobile_phone, direct_phone, linkedin_url.

Do not guess or build an email address from a pattern. If a field is missing, leave it empty.
