# LeadFuze for Claude, ChatGPT and other AI apps

Find B2B leads, enrich contacts, validate emails and phone numbers, find buyers by intent, and see who visited your website, from any app that speaks the Model Context Protocol.

This repository holds:

- `src/`, `ui/`: the hosted server at `https://mcp.leadfuze.com/mcp` and the result cards it shows
- `/claude` on the same server: everything except the website visitor tools, for Claude's directory
- `plugins/leadfuze/`: the Claude plugin, listed by `.claude-plugin/marketplace.json`
- `listing/`: title, subtitle, description, keywords, review cases and screenshots for both directories
- `scripts/package-chatgpt.mjs`: builds the ChatGPT plugin ZIP from the same skills and listing

## Connect

**Claude Code**

```
/plugin marketplace add leadfuze/mcp-server
/plugin install leadfuze@leadfuze
```

Then run `/mcp`, choose **leadfuze** and sign in.

**Claude (web, desktop, mobile):** Settings, Connectors, Add custom connector, `https://mcp.leadfuze.com/mcp`.

**Anything else:** use the same address. Apps that support sign-in will open LeadFuze. For the ones that don't, send an API key from your LeadFuze account:

```json
{
  "mcpServers": {
    "leadfuze": {
      "url": "https://mcp.leadfuze.com/mcp",
      "headers": { "Authorization": "Bearer lfz_your_api_key_here" }
    }
  }
}
```

No account yet? Create one on the sign-in page with your work email and the code we send you, then ask for your 25 starter leads.

## Tools

| Product | Tools | Uses your balance |
|---|---|---|
| Starter leads for a new account | `get_starter_leads` | Once per person |
| B2B lead database | `count_leads`, `search_leads`, `get_more_leads`, `list_industries`, `find_companies`, `get_export` | No |
| | `reveal_leads`, `export_leads` | 1 credit per new person |
| Contact enrichment | `enrich_contact` | 1 credit per match |
| Email and phone validation | `validate_emails`, `validate_phones` | 1 validation each |
| Buyer intent data | `search_intent_topics`, `get_intent_scans` | No |
| | `start_intent_scan` | 1 Intent Scan per topic |
| Identity resolution pixel | `list_pixel_sites`, `get_site_visitors` | No |
| Account | `get_account` | No |

Only business contact details are returned. Home addresses, personal emails, dates of birth and household data are removed before anything reaches the conversation.

Version 2 replaces `enrich_by_email` and `enrich_by_linkedin` with `enrich_contact`, and `validate_email` with `validate_emails`.

## Develop

```
npm install
npm test                 # builds, then runs everything against a made-up LeadFuze API
npm run dev              # http://localhost:3000/mcp
npm run screenshots      # listing/screenshots, from sample data
npm run package:chatgpt  # build/leadfuze-chatgpt-plugin.zip
claude plugin validate ./plugins/leadfuze --profile directory --strict
```

| Variable | Default | |
|---|---|---|
| `PUBLIC_URL` | `https://mcp.leadfuze.com` | This server's public address. Sign-ins are issued for it. |
| `LEADFUZE_AUTH_SERVER` | `https://console.leadfuze.com` | Where people sign in |
| `LEADFUZE_API_BASE` | `https://console.leadfuze.com/api/v1` | LeadFuze API |
| `LEADFUZE_APP_URL` | `https://console.leadfuze.com/app` | For links people open |
| `OPENAI_APPS_CHALLENGE` | | Domain token from OpenAI's plugin page, served at `/.well-known/openai-apps-challenge` |
| `PORT` | `3000` | |
| `LEADFUZE_API_KEY` | | Local (stdio) mode only |

[Privacy](https://www.leadfuze.com/privacy/) · [Terms](https://www.leadfuze.com/terms/) · [API reference](https://www.leadfuze.com/api-docs/) · help@leadfuze.com · MIT license
