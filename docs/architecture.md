# Architecture

The web app owns interaction state. The hook delegates validation to the shared core or to optional asynchronous callbacks. Its revision counters prevent stale responses from changing current state. The API remains authoritative for submissions.

The core implements required, length, email, phone, username, full name, country-specific postal code, address, promo code, allowed-character, custom-function and optional pattern checks. Email uses a baseline Zod check. Phone validation uses libphonenumber-js with extraction disabled. Pattern execution requires an explicitly supplied evaluator. The API supplies RE2.

Express routes parse requests with shared Zod schemas and delegate to focused services. Validation reads the active rule version. Pattern detection converts failures into fixed categories and groups them by a hash of those categories. Only unusual groups above the threshold can request AI analysis. The provider interface isolates Ollama and provides a mock for tests.

## Persistence

Prisma maps to SQLite. Rule identifies a field and points to its active version number. RuleVersion stores immutable definitions and version numbers, with status changes marking active and archived versions. Recommendation stores the proposed payload, base version, checks and review status, linked to a Pattern. Review records decisions. AuditEvent records creation, review, activation and rollback. Metric stores aggregate attempt and failure totals. No table stores submitted values.

Approval checks the base version and reruns safety tests in a transaction. Rollback copies a historical definition into a new version. Concurrent changes are rejected when the recommendation's base version is stale. The local SQLite write transaction serializes changes.

## Boundaries

The browser calls only the Express API. Ollama is called by the backend provider. Database access is kept in service and infrastructure modules. This POC assumes a trusted local workstation and a single reviewer identity.

Postal country is request context, not a separately validated form field. Pattern fingerprints include the country and active rule version. Older evidence and removed field records remain in the database for history.
