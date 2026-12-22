---
name: validate-contacts
description: Check that email addresses can receive mail and that phone numbers are real before outreach. Use when the user wants to clean a list, cut bounces, verify emails, or tell mobiles from landlines.
---

# Validate emails and phone numbers

1. Remove duplicates and rows with an obviously broken format, then tell the user how many checks are left. Each uses one validation.
2. Call `validate_emails` or `validate_phones` with up to 50 at a time.
3. Sort the results for the user:
   - valid: safe to use
   - risky: often a domain that accepts every address, so the mailbox can't be confirmed. Suggest sending to these last and in small batches.
   - invalid: remove
   - unknown: check again later
4. For phone numbers, list mobiles and landlines separately, because texting only works on mobiles.

Give the totals first, then the rows that need a decision.
