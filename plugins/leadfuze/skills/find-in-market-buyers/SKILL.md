---
name: find-in-market-buyers
description: Find people researching a product, service or competitor right now with buyer intent data. Use when the user asks who is in the market, wants warm leads, or mentions intent data or buying signals.
---

# Find in-market buyers

1. Ask what the buyer would be reading about, or work it out from what the user sells. Search two or three wordings with `search_intent_topics`: the category, the problem, and a well-known competitor.
2. Recommend the one or two closest topics and say why. Each topic uses one Intent Scan, so start only the ones the user agrees to, with `start_intent_scan`.
3. Scans run in the background. Check with `get_intent_scans` when the user asks, and give them the link to open the matched people in LeadFuze.
4. While a scan runs, offer to size the same audience with `count_leads`.

Intent shows interest in a topic. Do not tell the user that a person is ready to buy, and do not suggest opening a message with what someone read.
