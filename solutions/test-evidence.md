# Test Evidence

This file collects the command and local runtime evidence used to verify the focused AI workflow console slice.

## Environment

- Date: `2026-06-19`
- Local app: `http://localhost:3000/api/console`
- Database: local MongoDB on `127.0.0.1:27017`
- App command: `pnpm start:legacy`

## Submission Verifier

Command:

```bash
pnpm run verify:submission
```

Result:

```text
✅ docs/CHALLENGE_FULLSTACK_AI_WORKFLOW.md: Found full-stack AI workflow challenge prompt.
✅ apps/legacy-app/src/console/console.controller.ts: Found legacy full-stack console surface.
✅ apps/legacy-app/src/analysis/analysis-contract.ts: Found customer-facing API contract mapper.
✅ solutions/spec.md: Found spec-driven triage before code.
✅ solutions/ai-collaboration-log.md: Found AI collaboration chronology.
✅ solutions/decision-log.md: Found semantic, source-of-truth, and contract decisions.
✅ solutions/release-command-log.md: Found release state and command timeline.
✅ solutions/part1-billing-semantics.md: Found UI/API billing semantic incident report.
✅ solutions/part2-release-interruption.md: Found interrupted UI/API rollout plan.
✅ solutions/refactor-plan.md: Found surgical full-stack refactor plan.
✅ solutions/scale-plan.md: Found scale and frontend degrade plan under constraints.
✅ Spec content: Spec appears filled.
✅ AI log entries: Found 19 timestamped AI collaboration entries; expected at least 4.
✅ Human correction evidence: AI log must show where the human accepted, rejected, or corrected AI output.
✅ Semantic glossary: Semantic glossary covers overloaded terms.
✅ Release state evidence: Release log includes required state fields.
✅ UI/API billing semantics report: Billing report appears filled.
✅ Interrupted UI/API rollout report: Rollout report appears filled.
✅ Surgical refactor plan: Refactor plan includes scope controls.
✅ Scale plan: Scale plan includes required operational controls.
```

## Focused Legacy App Tests

Command:

```bash
pnpm --filter legacy-app test -- --runInBand
```

Result:

```text
PASS test/bug-repro.spec.ts
PASS test/console-html.spec.ts
PASS test/analysis-controller.spec.ts
PASS test/analysis-contract.spec.ts

Test Suites: 4 passed, 4 total
Tests:       29 passed, 29 total
Snapshots:   0 total
```

Coverage intent:

- `test/bug-repro.spec.ts`: delayed preliminary refresh must not overwrite worker-owned job results.
- `test/analysis-contract.spec.ts`: customer-facing console API contract separates official usage cost from payable prepaid debit, maps statuses, gates reviewed results by job status, preserves retry/idempotency semantics, normalizes provider-variant interests, and avoids leaking provider/internal metadata.
- `test/analysis-controller.spec.ts`: missing console jobs return the shared customer-facing API error shape.
- `test/console-html.spec.ts`: `/api/console` renders the focused Tailwind shell, calls the expected API routes, shows required customer-facing labels, adapts older console API responses into a stable UI view model with unknown retry availability, and avoids internal metadata labels.

## Legacy App Build

Command:

```bash
pnpm --filter legacy-app build
```

Result:

```text
> legacy-app@1.0.0 build
> nest build
```

Exit status: `0`.

## Local Console Smoke

Commands / actions:

```bash
pnpm start:legacy
```

Then open:

```text
http://localhost:3000/api/console
```

Observed local app startup:

```text
✅ Connected to MongoDB
🚀 LegacyApp is running on http://localhost:3000
```

Browser smoke path:

1. Opened `/api/console`.
2. Created an analysis job from the console.
3. Loaded the created job through `GET /api/analysis/:jobId/console`.
4. Confirmed customer-facing labels and reviewed-result section render safe placeholder text while the job is queued.

Observed job:

```text
jobId: ec487198-54d5-4d89-ae76-374d08859bc1
status: queued
official usage cost: $100.00
payable prepaid debit: $40.00
source reference: acme-qbr.csv
```

## Console API Evidence

Command:

```bash
curl -sS http://localhost:3000/api/analysis/ec487198-54d5-4d89-ae76-374d08859bc1/console
```

Observed response:

```json
{
  "id": "ec487198-54d5-4d89-ae76-374d08859bc1",
  "userId": "acme-team",
  "sourceDataUrl": "https://example.invalid/acme-qbr.csv",
  "status": "queued",
  "createdAt": "2026-06-19T14:00:02.109Z",
  "updatedAt": "2026-06-19T14:00:04.141Z",
  "usage": {
    "officialUsageCostCents": 10000,
    "officialUsageCostLabel": "Official usage cost",
    "payablePrepaidDebitCents": 4000,
    "payablePrepaidDebitLabel": "Payable prepaid debit",
    "prepaidMultiplier": 0.4
  },
  "reviewedResult": {
    "summary": "No reviewed AI result is available yet.",
    "confidence": 0
  },
  "retry": {
    "canRetry": false,
    "idempotencyKey": "analysis:ec487198-54d5-4d89-ae76-374d08859bc1",
    "recommendation": "Wait for processing to finish before retrying. Guidance only; no retry is executed from this console."
  }
}
```

This response demonstrates the customer-facing console contract: explicit usage labels, separate payable prepaid debit, safe reviewed-result placeholder while queued, retry idempotency key, and guidance-only retry copy. The API keeps `sourceDataUrl`; the UI renders it as a source reference rather than exposing the full URL.

## Console Error Contract Evidence

Command:

```bash
curl -sS -o /tmp/not-found-console.json -w '%{http_code}' http://localhost:3000/api/analysis/not-a-real-job/console
cat /tmp/not-found-console.json
```

Observed response:

```text
404
{"code":"NOT_FOUND","message":"Analysis job not found: not-a-real-job","retryable":false}
```

This confirms the customer-facing console endpoint uses the shared `AnalysisApiErrorResponse` shape instead of Nest's default `{ message, error, statusCode }` response.
