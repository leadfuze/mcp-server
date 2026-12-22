# LeadFuze for Claude Code

Find B2B leads, enrich contacts, validate emails and phone numbers, find buyers by intent, and see who visited your website, all from Claude Code.

## Install

```
/plugin marketplace add leadfuze/mcp-server
/plugin install leadfuze@leadfuze
```

Then run `/mcp`, choose **leadfuze** and sign in. If you are new to LeadFuze, create your account on that page with your work email and the 6-digit code we send you. Then ask for your starter leads: 25 people from any market you describe, with contact details.

## What you can ask

| Product | Try |
|---|---|
| B2B lead database | "Find VPs of Operations at Texas trucking companies with 100 to 500 employees" |
| Contact enrichment | "Fill in job titles and phone numbers for the contacts in leads.csv" |
| Email and phone validation | "Check the emails in newsletter.csv and split out the risky ones" |
| Buyer intent data | "Who is researching payroll software right now?" |
| Identity resolution pixel | "Who visited our pricing page today?" |

## Skills

- `build-prospect-list`: from a description of your ideal customer to a list
- `enrich-contacts`: complete a contact or a CSV
- `validate-contacts`: clean a list before you email or call
- `find-in-market-buyers`: buyer intent topics and scans
- `follow-up-website-visitors`: who came to your site and who to contact first

## What it uses and what it sees

Searching and counting use nothing. Revealing, exporting, enriching, validating and intent scans use your LeadFuze account's balance, and the skills agree the number with you first.

The plugin connects to `https://mcp.leadfuze.com/mcp` with your LeadFuze sign-in. It sends the searches, emails, phone numbers and URLs you ask it to look up. It installs no hooks and runs no background programs. Disconnect any time from `/mcp`.

[Privacy](https://www.leadfuze.com/privacy/) · [Terms](https://www.leadfuze.com/terms/) · [API reference](https://www.leadfuze.com/api-docs/) · help@leadfuze.com
