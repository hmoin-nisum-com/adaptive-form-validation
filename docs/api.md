# REST API

Base URL `http://127.0.0.1:3001/api`. Successful responses use `{"data": ...}`. Errors use `{"error":{"message":"..."}}`. POST requests require `Content-Type: application/json`. IDs below are illustrative. Validation bodies are processed transiently and are never included in analytics.

## Health

| Endpoint | Request | Example data |
| --- | --- | --- |
| GET /health | None | `{"backend":"up","database":"up"}` |
| GET /health/ai | None | `{"reachable":true,"modelAvailable":true,"available":true,"model":"qwen3.5:4b"}` |

AI health returns availability flags even when Ollama is offline. Database failure on the main health endpoint returns an error.

## Validation

| Endpoint | Request | Example data |
| --- | --- | --- |
| POST /validation/validate | `{"fieldType":"email","value":"bad"}` | `{"valid":false,"errors":[{"code":"email","message":"Enter a valid email address."}]}` |
| POST /validation/validate-form | `{"values":{"email":"alex@example.com","phone":"+14155552671","username":"alex_123"}}` | `{"valid":true,"fields":{"email":{"valid":true,"errors":[]},"phone":{"valid":true,"errors":[]},"username":{"valid":true,"errors":[]}},"patterns":[]}` |

Field types are `email`, `phone`, `username`, `fullName`, `postalCode`, `address` and `promoCode`. Form requests require the original three fields and may include the other four for backward compatibility. Supply all seven for the demo. Optional top-level `country` on validation and pattern requests accepts `US`, `GB`, `CA` or `PK` and defaults to `US`. For example, `{"fieldType":"postalCode","value":"K1A 0B1","country":"CA"}` validates a Canadian postal format. Single-field validation does not record metrics. Form validation records one attempt per field and returns any failure patterns.

## Patterns

| Endpoint | Request | Example data |
| --- | --- | --- |
| POST /patterns/analyze | `{"fieldType":"phone","value":"+44 20.7946.0958"}` | `{"result":{"valid":false,"errors":[{"code":"phone","message":"Enter a valid phone number with a country prefix, using spaces, hyphens or parentheses."}]},"patterns":[{"id":"p1","unusual":true,"count":1,"eligible":false,"metadata":{"fieldType":"phone","failureReason":"phone","lengthBucket":"13-24","digitBucket":"8+","containsUnicode":false,"containsWhitespace":true,"hasSeparators":true,"hasRepeatedCharacters":false,"hasInternationalPrefix":true,"unusual":true}}]}` |
| GET /patterns | None | `{"attempts":3,"failures":1,"unusualCount":1,"recurringCount":0,"threshold":3,"patterns":[...]}` |

The list includes ordinary and unusual failures. Counts describe groups, and `eligible` indicates an unusual group has reached the threshold. Pattern records include timestamps and linked recommendation IDs and statuses.

## Recommendations

| Endpoint | Request | Example data |
| --- | --- | --- |
| POST /ai/analyze | `{"patternId":"p1"}` | `{"id":"r1","patternId":"p1","ruleId":"rule1","baseVersion":1,"status":"pending","payload":{...},"checks":{...}}` |
| GET /recommendations | None | `[{"id":"r1","status":"pending","payload":{...},"checks":{...}}]` |
| GET /recommendations/:id | None | `{"id":"r1","status":"pending","payload":{...},"checks":{...},"reviews":[]}` |
| POST /recommendations/:id/approve | `{}` | `{"id":"r1","status":"approved"}` |
| POST /recommendations/:id/reject | `{}` | `{"id":"r1","status":"rejected"}` |

An example payload contains `recommendationType`, `fieldType`, `suggestedPattern`, `reason`, `confidence`, `riskLevel`, `requiresHumanApproval` and `testCases`. Checks contain `schema`, `regex`, `regression`, `cases` and `errors`. Creation returns 201. Ineligible patterns and blocked or stale approvals return 409. Local AI failure returns 503. Analysis is rate-limited.

## Rules and audit

| Endpoint | Request | Example data |
| --- | --- | --- |
| GET /rules | None | `[{"id":"rule1","fieldType":"phone","name":"phone validation","activeVersion":1,"versions":[...]}]` |
| GET /rules/:id | None | `{"id":"rule1","fieldType":"phone","activeVersion":1,"versions":[...]}` |
| GET /rules/:id/history | None | `{"versions":[...],"audit":[{"action":"rule.rollback","actor":"local-reviewer","detail":{"restored":1}}]}` |
| POST /rules/:id/rollback | `{"version":1}` | `{"id":"rule1","activeVersion":3}` |
| GET /system/audit | None | `[{"action":"rule.activated","entityId":"rule1","actor":"local-reviewer","detail":{"version":2}}]` |

A version includes its ID, number, definition, status, source, approval identity and creation timestamp. Approval is performed on a recommendation ID because a rule may have multiple proposals. Rollback creates a new version from the selected historical definition.

## Error handling

Invalid schema or malformed JSON returns 400, disallowed browser origins 403, missing records 404, state conflicts 409, oversized bodies 413, non-JSON POSTs 415, and rate limits 429. Internal errors return a generic 500. Request bodies are capped at 32 KB and individual values at 4096 characters.
