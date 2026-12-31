# AI and regex safety

## Privacy

Only the field type, enumerated failure reason, coarse length and digit buckets, boolean shape flags, selected rule properties and fixed synthetic examples are sent to Ollama. No raw values, passwords, tokens or request bodies enter the prompt or analytics. Fingerprints are hashes of fixed-category metadata, never hashes of input values. Validation values are not logged. The server processes submitted values transiently to validate them. Country context is limited to the supported country codes. Removed fields are excluded from new analysis.

## Provider

The backend calls the configured local `/api/chat` endpoint with the existing model, JSON schema output, a timeout and temperature zero. Responses are parsed and validated with Zod. The application forces human approval even if the model returns a false approval flag. Invalid JSON, invalid schemas, field mismatches, timeouts and unavailable services produce a safe error. Model confidence is display information only.

## Rule checks

A candidate must preserve the existing deterministic field type and required/length constraints. Actionable proposals can change a pattern and, for phones or postal codes, propose additional separators. Postal changes are scoped to the selected country. Library-based validation remains in force. Recommendations for keeping a rule, using a library or gathering more evidence cannot be activated as regex changes.

Patterns must be anchored, at most 256 characters and within bounded complexity limits. Nested repetition, excessive repetition bounds, unsupported lookaround and backreferences are rejected. RE2 is the only execution engine for dynamic patterns. There is no fallback to JavaScript RegExp. Input is bounded at 4096 characters and field-specific limits also apply. RE2 provides linear-time matching; complexity checks are additional resource controls.

Independent positive and negative regression cases run alongside model-suggested cases. Phone format changes must accept a known synthetic formatted number. Checks run again on approval and rollback. Unsafe proposals retain their rejection reason for review. Passing tests do not prove complete semantic correctness, so human review remains mandatory.

## Deployment boundary

Origin restrictions and JSON-only POSTs reduce browser cross-origin exposure. The API listens on loopback and limits AI requests. These controls do not authenticate local callers. Public or multi-user deployment requires authentication, authorization, CSRF protections appropriate to the chosen authentication mechanism, and durable reviewer identities.
