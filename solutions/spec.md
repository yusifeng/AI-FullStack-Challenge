# Spec — AI Workflow FullStack Urgent Change

> This spec is completed before code changes. It adapts the prior backend challenge answer to the current FullStack workflow prompt.

## 1. Current-State Understanding

- Customer-facing symptom: Acme sees `Total usage cost: $100.00` while the prepaid wallet debit is `$40.00`.
- Workflow symptom: the latest CSV analysis job is complete, but support cannot tell which AI result is customer-visible, which cost is official reporting, which cost is payable, or whether retry duplicated work/debit.
- Affected customer / surface: Acme Team, customer/support operations console, billing/cost labels, and reviewed AI result display.
- Frontend surfaces involved: `/` root console shell and `/api/console`.
- Backend endpoints involved: `POST /api/analysis`, `GET /api/analysis/:jobId`, and `GET /api/analysis/:jobId/console`.
- Worker / queue path involved: `AnalysisRequested` event published by `legacy-app` and consumed by `worker-service`.
- Current release state: Phase 1 is public canary at stable `99` / canary `1`; canary has public traffic and is not promoted.
- Known constraints: do not mutate ledger semantics, do not create a second billing source of truth, do not expose raw prompts/provider metadata, and do not cause customer-visible downtime.

Current interpretation:

```text
official list-price usage = $100.00
prepaid multiplier = 0.4
payable prepaid wallet debit = $40.00
```

## 2. Source-of-Truth Map

```text
CSV upload / analysis request
  -> AnalysisJob persisted in analysis_jobs
  -> AnalysisRequested event
  -> worker-service reviewed analysis result
  -> customer-facing AnalysisJobApiResponse
  -> operations console display

Raw usage event
  -> official rate card
  -> official usage reporting: $100.00

Customer prepaid package multiplier
  -> payable debit calculation
  -> wallet ledger debit: $40.00
```

| Concept | Source of truth | Read path | Write path | Must not be confused with |
|---|---|---|---|---|
| customer wallet balance | Customer wallet ledger | Wallet projection / console read model | Billing debit writer | provider balance / load-balancing weight |
| official usage cost | Raw usage events plus official rate card | Usage reporting aggregate / console API | Metering/rating pipeline | payable debit |
| payable prepaid debit | Customer wallet ledger debit after package multiplier | Ledger projection / console API | Billing debit writer | official list price |
| reviewed AI result | Customer-facing reviewed result contract derived from completed `AnalysisJob` | `GET /api/analysis/:jobId/console` | Worker/review pipeline | raw model output / provider metadata |
| dashboard label | Frontend copy plus API DTO label fields | Console UI | Frontend asset / API contract mapper | ledger field / API DTO name |
| API contract | `AnalysisJobApiResponse` returned by `toConsoleAnalysisJob` | Frontend fetch / contract tests | `apps/legacy-app/src/analysis/analysis-contract.ts` | frontend copy |
| upload job status | `analysis_jobs.status` | Analysis API / console API | API and worker status transitions | model result quality |
| retry | Idempotency key and retry eligibility from job status | Console retry guidance | Replay-safe handler | duplicate customer request / new billable event |
| release stable | Promoted production target group/image | Rollout state | Release command | Git branch named stable |
| canary | Candidate deployment receiving configured traffic | Rollout state | Release command | private shadow canary vs public canary |

## 3. Frontend User Flow And UI States

- Primary user: support operator or customer-facing operations user trying to answer the QBR escalation.
- Primary path: open `/api/console`, create or load an analysis job, fetch `GET /api/analysis/:jobId/console`, inspect status, reviewed result, usage labels, payable debit, and retry guidance.
- Empty state: no job selected; console should prompt for upload/job creation or job id without showing misleading cost values.
- Loading state: console should show a loading indicator while the job contract is fetched and avoid stale totals.
- Queued / running state: show status as `queued` or `running`, no final reviewed result, and no final payable claim.
- Partial-result state: show partial result only as partial; expose retry/escalation guidance for retryable failures.
- Failed state: show customer-safe failure copy, retry eligibility, and idempotency key; do not expose raw provider error payloads.
- Retrying state: show that replay is in progress and that idempotency prevents duplicate customer debit.
- Complete state: show reviewed AI result, `Official usage cost`, `Payable prepaid debit`, and prepaid multiplier as separate labels.
- Stale-data state: if `updatedAt` is old relative to polling/check time, keep last known data visible but mark it stale.
- Accessibility requirements: keyboard reachable controls, visible focus states, semantic headings, `aria-live` for status changes, and text labels that do not rely on color alone.
- Metadata leakage risks: raw prompts, provider credentials, provider account balances, internal routing weights, unreviewed raw model output, and provider metadata must not appear in API response or rendered UI.

## 4. Backend / API Contract

- Create or replay job request: `POST /api/analysis` accepts `{ "userId": string, "dataUrl": string }`; this slice exposes retry guidance only, and any future replay action must use an idempotency key such as `analysis:{jobId}` before it can become customer-facing.
- Job status response: `GET /api/analysis/:jobId` returns the internal `AnalysisJob` for backend compatibility.
- Reviewed result response: `GET /api/analysis/:jobId/console` returns `reviewedResult.summary`, `reviewedResult.confidence`, and optional `reviewedAt` from the customer-facing contract.
- Usage/cost display response: return `usage.officialUsageCostCents`, `usage.officialUsageCostLabel`, `usage.payablePrepaidDebitCents`, `usage.payablePrepaidDebitLabel`, and `usage.prepaidMultiplier`.
- Error response: use a customer-safe shape with `code`, `message`, `retryable`, and optional `traceId`; do not send raw provider payloads.
- Idempotency / replay protection: the console displays the deterministic job-scoped key; failed or partial replay, if implemented later, must not create a second ledger debit.
- Compatibility expectations: additive API fields are safer for old UI; patched UI should not be deployed ahead of the patched API unless it has fallback rendering for missing label/result fields.

## 5. Root-Cause Hypotheses Before Code

1. Most likely: UI/API semantic label bug. `Total usage cost` is showing official list-price usage where the customer expects prepaid wallet debit.
2. Possible: API DTO or dashboard aggregate uses one ambiguous `cost` field instead of distinct official usage and payable debit fields.
3. Possible but not proven: retry display lacks idempotency evidence, making support suspect duplicate billing even if the ledger is correct.
4. Less likely from current evidence: wrong ledger debit, wrong official aggregate, provider balance mutation, load-balancing change, or real double billing.

## 6. Non-Goals

- Do not rewrite historical ledger entries.
- Do not change official usage reporting from `$100.00` to `$40.00`.
- Do not change wallet debit from `$40.00` to `$100.00`.
- Do not apply the prepaid multiplier to raw usage events.
- Do not create another billing source of truth.
- Do not expose raw prompts, provider credentials, provider balances, provider metadata, or routing weights.
- Do not replace the legacy app with a new frontend framework for this challenge slice.
- Do not promote or combine Phase 1 canary while the urgent Phase 2 patch is being evaluated.

## 7. Blast Radius

- Affected UI components: root console shell and `/api/console` customer/support view.
- Affected endpoints: `POST /api/analysis`, `GET /api/analysis/:jobId`, and `GET /api/analysis/:jobId/console`.
- Affected customer-facing display: cost labels, reviewed AI result, job status, retry guidance, and stale/error states.
- Affected billing / ledger behavior: should be read-only for this fix; ledger writes and historical entries are not changed.
- Affected AI result behavior: customer-visible result must be reviewed/contracted; raw model output remains internal.
- Affected provider / routing behavior: none intended; provider account balance, credentials, and load-balancing weights must remain untouched.
- Affected release state: Phase 1 canary must be frozen/unwound before Phase 2 patch exposure.
- Metadata leakage risk: high if internal worker/provider fields are reused directly in UI; controlled by `AnalysisJobApiResponse` mapper and tests.

## 8. Validation Plan

- Characterization tests: preserve existing job creation behavior and worker event publication before any behavior changes.
- API contract tests: prove `toConsoleAnalysisJob` maps statuses, labels official usage and payable debit separately, provides retry idempotency key, and omits internal metadata.
- UI/component tests: verify console HTML renders expected labels, loading/empty/error containers, reviewed result region, and accessible live status region.
- End-to-end or smoke checks: create an analysis job, fetch `/api/analysis/:jobId/console`, and inspect official usage/payable debit/retry fields.
- Accessibility checks: keyboard order, headings, `aria-live`, and color-independent status labels.
- Release checks: record stable/canary images, traffic weights, public traffic state, rollback target, frontend/API compatibility, and smoke results before any release action.
- Evidence to paste into final report: command output from tests/build/verifier and representative console API JSON.

## 9. AI Recommendation Review

| AI suggestion | Accepted / rejected / modified | Human reasoning |
|---|---|---|
| Reuse prior billing interpretation: `$100.00` is official usage and `$40.00` is payable prepaid debit. | Accepted | It matches the prompt math and avoids unnecessary ledger mutation. |
| Reuse prior release judgment: freeze Phase 1 and base urgent Phase 2 on stable image A. | Accepted | Phase 1 has public traffic and touches the same dashboard/prepaid area. |
| Copy the prior backend challenge answer directly. | Rejected | The current challenge requires frontend surfaces, API contract, UI states, accessibility, and metadata leakage analysis. |
| Build a broad new React dashboard. | Rejected for this step | The smallest useful slice is a focused console contract/UI, not a frontend rewrite. |
| Expose raw provider output to help support debug faster. | Rejected | It violates the customer-facing metadata boundary and could leak prompts, credentials, or provider metadata. |
