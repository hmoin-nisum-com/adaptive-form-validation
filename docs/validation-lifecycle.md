# Validation lifecycle

1. The browser optionally validates on blur or change. Submission always uses the API in the playground.
2. The server reads the current active definitions and evaluates deterministic rules.
3. Form submissions increment field-attempt and failure counters. Failed values are reduced to fixed metadata categories. Raw values are discarded after the request.
4. Similar metadata is grouped into a pattern. Ordinary failures remain ordinary. A valid international phone with unsupported separators is potentially unusual.
5. Once the threshold is reached, a reviewer can request local AI analysis from Patterns.
6. The provider returns a structured proposal. The server checks the schema, compiles the pattern with RE2 and runs independent regression cases plus proposed test cases.
7. A passing proposal is pending review. Failed proposals are blocked. Non-actionable advice is informational. A reviewer can reject either.
8. Approval rechecks safety and verifies the base version. The new active version, archived prior status, review and audit records are written in one transaction.
9. Rollback rechecks the historical definition and creates a new version containing it. Existing definitions remain available.

Full names support Unicode, mononyms and common name punctuation. Usernames allow dots, hyphens and underscores between alphanumeric parts. Addresses require letters, reasonable length and common punctuation. Promo codes allow case variations, digits, hyphens and underscores between parts.

Postal validation checks the selected country. US accepts five digits or ZIP+4, UK and Canada accept their standard spaced formats case-insensitively, and Pakistan accepts five digits. Reviewed separator changes apply only to the selected country. These checks do not establish that a postal code exists.

Phone validation uses libphonenumber-js with extraction disabled. Spaces, hyphens and parentheses are accepted in the current default. A reviewed format change can allow additional separators such as dots while retaining number validity checks. AI never determines validity for a submitted value.

Evidence is grouped by active rule version and, for postal codes, country. Changing a rule requires collecting fresh evidence for the new version. Legacy records remain stored for history.
