# Intelligent Form Validation AI

## Overview

This local proof of concept (POC) explores how a team can improve form rules when people enter a legitimate format the current rule does not support.

For example, a phone number may use dots between groups of digits. The current rule accepts common separators such as spaces and hyphens, so it can reject the dotted format even when the underlying number is valid. The POC groups repeated unusual failures and gives a reviewer the option to request a suggested rule change.

The application validates every submission using active rules. AI can suggest a change, and a person must approve a proposal that passes the safety checks. The POC demonstrates this workflow locally. It has not measured business impact or outcomes for real users.

## What is included

| Field | What the POC checks |
| --- | --- |
| Email | Basic email format |
| Phone | Number validity and supported separators |
| Username | Letters, numbers and supported separators |
| Full name | Letters, including Unicode names, and common punctuation |
| Postal code | Format for the selected United States, United Kingdom, Canada or Pakistan context |
| Address | Length, letters and supported punctuation |
| Promo code | Allowed characters and separator placement |

The playground offers nine example scenarios. Two are valid by default and seven show an error or an unusual format. Examples include an email with two @ signs, a dotted phone number and a Canadian postal code with a hyphen.

These checks do not establish whether a mailbox or phone number is reachable, an address is deliverable, a postal code exists or a promo code can be redeemed.

## Walkthrough

### 1. Try a form submission

In Playground, select **Unusual Phone Format**, then select **Validate form**. The phone field is rejected under the current rule and the other fields in this example pass. The form explains the result.

Repeat the submission to collect evidence. The default threshold is three occurrences. Repeating one example is useful for a demo, but the count does not represent three unique users.

![Playground showing a rejected dotted phone example](poc-screenshots/playground.png)

### 2. Inspect the pattern

Open **Patterns**. Similar unusual failures are grouped by categories such as field type, failure reason and length range. Once the threshold is reached, **Analyze with AI** requests a proposal from the local model.

The model receives generalized metadata, selected rule properties and fixed synthetic examples. It does not receive the submitted phone number. Evidence is scoped to the active rule version. Postal patterns also include the selected country.

![Patterns showing three occurrences and the analysis action](poc-screenshots/patterns.png)

### 3. Review the proposal

Open **Recommendations** to compare the current and suggested rules. Expand the supporting evidence and safety checks for more detail.

A passing proposal can be approved or rejected. A failed proposal is blocked. Approval rechecks the rule and its base version before activating a new version. In **Rules**, a reviewer can restore an earlier definition as a new version, preserving the history.

Model confidence is an estimate from the model. It does not establish that the suggestion is correct.

![Recommendation review showing a pending local AI proposal](poc-screenshots/recommendation.png)

## How the system works

The React workspace provides the form and review screens. The Express API checks submissions against the active rules. The validation core handles field checks, including phone-number validation. Normal validation continues when the local AI service is unavailable.

When an eligible pattern is analyzed, Ollama runs the configured Qwen model locally. The server checks the proposal structure, uses RE2 for supported pattern matching and runs independent positive and negative regression examples. Prisma and SQLite store rule versions, review decisions, audit events and aggregate metadata.

Submitted values are processed transiently for validation. Raw values are excluded from analytics and model prompts. The POC assumes a trusted local workstation and a single reviewer identity.

## Evidence and limitations

Local verification passed lint, the build and all 27 automated tests across six files. Integration tests use an isolated SQLite database and a mock AI provider. A separate live Qwen smoke test exercised approval and rollback. Live model output can vary, and proposals can be blocked.

The POC has no production reviewer authentication or authorization. Deployment would also require monitoring, retention controls, durable reviewer identities and broader regression coverage. The safety checks cannot prove that a rule is correct for every input.

## Recommended next step

Sponsor a limited pilot with a named reviewer and representative test examples. Agree on how to measure false accepts, false rejects and review effort before the pilot begins. Add the required access controls and operational safeguards before exposing the application to multiple users.

For setup and technical detail, see the [project README](../README.md), [validation lifecycle](validation-lifecycle.md), [AI safety notes](ai-safety.md) and [verification report](implementation-report.md).
