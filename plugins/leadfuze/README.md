# LeadFuze: B2B Lead Database for Claude

Find B2B leads, enrich contacts, validate emails and phone numbers, and find in-market buyers with intent data, all from Claude. LeadFuze is for sales teams, recruiters, agencies, marketers and founders who need accurate contact data without leaving the conversation.

## Get started

1. Install the plugin and connect **LeadFuze** when Claude asks.
2. Sign in. If you are new to LeadFuze, create your account on that page with your work email and the 6-digit code we send you.
3. Ask for your starter leads: 25 people from any market you describe, with contact details.

In Claude Code you can also install it straight from this repository, then run `/mcp`, choose **leadfuze** and sign in:

```
/plugin marketplace add leadfuze/mcp-server
/plugin install leadfuze@leadfuze
```

## What you can ask

| Product | Try |
|---|---|
| B2B lead database | "Find VPs of Operations at Texas trucking companies with 100 to 500 employees" |
| Contact enrichment | "Fill in job titles and phone numbers for the contacts in leads.csv" |
| Email and phone validation | "Check the emails in newsletter.csv and split out the risky ones" |
| Buyer intent data | "Who is researching payroll software right now?" |

## Skills

- `build-prospect-list`: from a description of your ideal customer to a list
- `enrich-contacts`: complete a contact or a CSV
- `validate-contacts`: clean a list before you email or call
- `find-in-market-buyers`: buyer intent topics and scans

## What it uses and what it sees

Searching and counting use nothing. Revealing, exporting, enriching, validating and intent scans use your LeadFuze account's balance, and the skills agree the number with you first.

The plugin connects to `https://mcp.leadfuze.com/claude` with your LeadFuze sign-in. It sends the searches, emails, phone numbers and URLs you ask it to look up. It installs no hooks and runs no background programs. You can disconnect at any time.

## Where the contact data comes from

LeadFuze's business contact data comes from data co-op members, data partners and the open web. We hold it based on our and our customers' legitimate interest in business-to-business outreach, and we follow US privacy laws, including the CCPA. Anyone listed can be removed at https://www.leadfuze.com/opt-out/ or by emailing support@leadfuze.com.

## Where the contact data comes from

LeadFuze's business contact data comes from data co-op members, data partners and the open web. We hold it based on our and our customers' legitimate interest in business-to-business outreach, and we follow US privacy laws, including the CCPA. Anyone listed can be removed at https://www.leadfuze.com/opt-out/ or by emailing support@leadfuze.com.

## Website visitors and consent

Website visitor results come only from sites where the user has installed the LeadFuze pixel. Site owners can set it to load only after a visitor accepts in their consent banner. Visitors who are identified can opt out at the same address.

[Privacy](https://www.leadfuze.com/privacy/) · [Terms](https://www.leadfuze.com/terms/) · [API reference](https://www.leadfuze.com/api-docs/) · help@leadfuze.com
