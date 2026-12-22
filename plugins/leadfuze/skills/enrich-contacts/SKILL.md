---
name: enrich-contacts
description: Complete contact records from an email, phone number or LinkedIn URL. Use when the user wants to know who someone is, fill gaps in a CRM export or CSV, or add job titles, companies and phone numbers to a list.
---

# Enrich contacts

1. For one person, call `enrich_contact` with the email, LinkedIn URL or phone number. Prefer the work email, then LinkedIn, then phone.
2. For a list or CSV, count the rows that need data and tell the user the most credits it can use: one per match, none when there is no match. Start only after they agree. Skip rows that are already complete and remove duplicates first.
3. Keep what the user already has. Put new values in empty fields, and show conflicts, such as a new employer, side by side instead of overwriting.
4. Finish with how many rows matched, how many did not, and what changed. Write files as a new copy, not over the original.

Report a miss as a miss. Never fill a field from memory.
