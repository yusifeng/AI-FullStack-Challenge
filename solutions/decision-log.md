# Decision Log

> Required. Record semantic and contract decisions before modifying billing, usage, routing, failover, release, API, or customer-facing UI behavior.

## Business And Product Glossary

| Term | Meaning in this task | Source of truth | Must not be confused with |
|---|---|---|---|
| balance | Customer wallet balance is tenant money/credit. Provider balance is upstream account/quota/settlement. Load balance is routing weight. | Customer wallet ledger; provider account system; routing config. | provider account balance / load-balancing weight / customer wallet |
| account | Customer account is the billed tenant/team. Provider account is our upstream vendor account. Upstream credential is the key/token used for provider calls. Console user is the logged-in operator/customer user. | Customer account store; provider config; credential store; auth/session system. | customer account / provider account / upstream credential / logged-in console user |
| usage | Raw usage is metered activity. Ledger usage is a financial entry. Dashboard usage is a read projection. UI event usage is frontend telemetry. | Raw usage events; customer wallet ledger; reporting projection; frontend analytics. | raw usage event / ledger entry / dashboard aggregate / UI event |
| total cost | In this incident, the ambiguous label likely points at official list-price usage: `$100.00`. | Raw usage events plus official rate card. | official list price / customer payable amount |
| actual cost | In customer-facing copy this is ambiguous; use `payable prepaid debit` for the amount deducted from wallet, here `$40.00`. | Customer wallet ledger debit. | deducted ledger amount / provider settlement amount |
| payable debit | Customer wallet debit after contract terms and prepaid multiplier. | Customer wallet ledger. | official usage reporting |
| dashboard label | Human-facing copy such as `Official usage cost` or `Payable prepaid debit`. | Frontend copy and API label fields. | ledger field / API property / internal metric name |
| API DTO | Customer-facing response shape such as `AnalysisJobApiResponse`; it names the contract but is not the database schema. | `apps/legacy-app/src/analysis/analysis-contract.ts` and shared types. | frontend copy / database schema |
| generated result | AI-produced result must be distinguished from reviewed insight and exported report. Customer UI may show reviewed insight only. | Worker/review pipeline and `AnalysisJobApiResponse.reviewedResult`. | raw model output / reviewed insight / exported report |
| upload job | The persisted analysis job created for an uploaded CSV or data URL. | `analysis_jobs` document keyed by `jobId`. | file object / worker attempt / customer report |
| retry | A replay of failed or partial work protected by idempotency; it must not imply a new billable event. | Retry/idempotency contract and job attempt metadata. | duplicate customer request / idempotent replay / new billable event |
| stable | The promoted customer-serving deployment target/image. | Rollout/load balancer state. | Git branch / deployment stable target group / stable API contract |
| canary | Candidate deployment receiving configured traffic; current Phase 1 canary has public traffic. | Rollout/load balancer state. | private shadow canary / public traffic canary |

## Decision Entries

### 2026-06-19 18:34 CST — UI/API billing semantics

- Context: Acme sees `Total usage cost: $100.00`; prepaid wallet debit is `$40.00`; prepaid multiplier is `0.4`.
- Decision: Treat this as a UI/API semantic contract and dashboard label bug unless new evidence proves ledger corruption. Preserve `$100.00` as official list-price usage and `$40.00` as payable prepaid wallet debit.
- Source of truth: Customer balance comes from the wallet ledger. Official usage reporting comes from raw usage events plus the official rate card. The prepaid multiplier applies to the payable debit.
- API / UI contract impact: `AnalysisJobApiResponse.usage` must expose separate official usage and payable debit fields/labels so the frontend does not infer semantics from ambiguous names.
- Alternatives rejected: rewriting historical ledger entries, changing official usage to `$40.00`, changing wallet debit to `$100.00`, adding another billing source of truth, or touching provider/routing state.
- Risk: `Total usage cost` and `actual cost` are ambiguous in a prepaid-wallet customer surface.
- Verification: Check official usage remains `$100.00`, wallet debit remains `$40.00`, customer balance changes by `$40.00`, provider balances and load-balancing weights are unchanged, and retry does not double debit.

### 2026-06-19 18:35 CST — Customer-facing analysis contract

- Context: The current challenge requires the console to show status, reviewed AI result, usage labels, and retry guidance without leaking raw provider metadata.
- Decision: Use `AnalysisJobApiResponse` produced by `toConsoleAnalysisJob` as the customer-facing API DTO. Internal `AnalysisJob` remains the persistence object and should not be assembled directly into UI labels.
- Source of truth: `analysis_jobs.status` for upload job status; reviewed result fields from the contract mapper; ledger/rate-card systems for financial truth.
- API / UI contract impact: UI renders `usage.officialUsageCostLabel`, `usage.payablePrepaidDebitLabel`, `reviewedResult`, and `retry` fields from the console contract.
- Alternatives rejected: building labels ad hoc in HTML, exposing raw worker/provider payloads, or making the frontend infer billing semantics from field names.
- Risk: Contract drift can cause patched UI to mislabel values or leak internal result metadata.
- Verification: Contract tests should cover label mapping, status mapping, retry idempotency key, and absence of raw prompt/provider/routing fields.

### 2026-06-19 18:36 CST — Reviewed result is not raw model output

- Context: Support needs to know which AI result is safe to show to Acme.
- Decision: Customer UI may show only reviewed insight from `reviewedResult`. Raw prompts, provider payloads, provider balances, credentials, routing weights, and unreviewed model metadata are internal.
- Source of truth: Customer-visible insight is the reviewed result contract derived from completed/approved `AnalysisJob` state.
- API / UI contract impact: Console should not render raw provider response, prompt text, provider account data, credential names, or internal routing metadata.
- Alternatives rejected: exposing raw provider output for faster support debugging.
- Risk: Debugging convenience can become a metadata leakage incident.
- Verification: API and HTML tests should assert forbidden metadata terms are absent from customer-facing responses.

### 2026-06-19 18:37 CST — Phase 2 urgent patch base

- Context: Phase 1 is live as public canary at 1% traffic, still observing, and not promoted. Its change area is prepaid usage reporting labels and dashboard aggregation. Phase 2 is an urgent display fix in the same business area.
- Decision: Freeze Phase 1 and base the urgent Phase 2 patch on stable image `registry.example.com/gateway:phase0-a17f3d2`, not canary image `registry.example.com/gateway:phase1-b93c1a8`.
- Source of truth: Rollout state comes from `ops/current-rollout-state.json`; billing display semantics come from the UI/API billing semantics decision.
- API / UI contract impact: Treat the urgent patch as coordinated UI/API unless backend changes are strictly additive and old UI can ignore them.
- Alternatives rejected: promoting Phase 1 during the incident, updating the public canary in place while it has traffic, or combining Phase 1 and Phase 2 into one release candidate.
- Risk: Basing Phase 2 on Phase 1 mixes two variables in the same dashboard/prepaid area and makes rollback/debugging unclear.
- Verification: Confirm stable A can handle 100% traffic, shift Phase 1 public traffic to zero before replacing it, smoke Phase 2 for availability and unchanged billing semantics, and keep stable A as rollback target.

### 2026-06-19 18:38 CST — Delayed preliminary result write ownership

- Context: `legacy-app` saves a new analysis job with quick, low-confidence demographics and status `PENDING`, publishes an event for `worker-service`, then schedules a delayed quick-demographics refresh. The worker may complete first and write higher-confidence demographics with status `COMPLETED`.
- Decision: Treat `analysis_jobs.status` as the source of truth for write ownership. The delayed quick refresh may update only jobs still in `PENDING`; it must not overwrite worker-owned `PROCESSING`, `COMPLETED`, `PARTIAL`, `RETRYING`, or `FAILED` states.
- Source of truth: Persisted `analysis_jobs` document, especially `jobId`, `status`, `demographics`, and timestamps.
- API / UI contract impact: Protects the reviewed result/customer-facing contract from being regressed by a late preliminary refresh.
- Alternatives rejected: removing quick preliminary results, removing the worker pipeline, adding broad worker recovery/replay infrastructure, or using timer ordering to decide ownership.
- Risk: A non-atomic read-then-write check could still race with the worker; status must be part of the update predicate.
- Verification: Add or reuse a fake-timer regression test proving delayed quick refresh does not overwrite a completed result.

### 2026-06-19 21:08 CST — Console error and retry guidance contract

- Context: FullStack review found that failed job loads could leave stale job details on screen, and the console API had a shared error type that was not used by the customer-facing console endpoint.
- Decision: Treat failed console loads as an empty/error UI state that must clear stale customer-visible values. Use `AnalysisApiErrorResponse` for console endpoint not-found responses. Add retry recommendation copy to the console contract so support can distinguish wait, retry, and escalation guidance without exposing raw provider details. Treat retry copy as guidance only; this console slice does not execute retries.
- Source of truth: `AnalysisJob.status` and `AnalysisJobApiResponse.retry` for customer-facing retry guidance; `AnalysisApiErrorResponse` for console API error responses.
- API / UI contract impact: Adds customer-safe `retry.recommendation`; keeps existing retry/idempotency fields; clears stale values when the selected job cannot be loaded; renders safe fallbacks if an older API version omits nested `usage`, `reviewedResult`, or `retry` fields; shows source data as a reference instead of expanding the full URL in the UI.
- Alternatives rejected: exposing raw worker failure payloads, implementing a full retry action, or leaving old job data visible after a failed lookup.
- Risk: Retry copy can be mistaken for an executed retry if worded too strongly, so the UI should present guidance rather than a hidden side effect.
- Verification: Contract and HTML tests should cover retry recommendation, structured not-found error shape, stale-value clearing behavior, and older API fallback rendering. Other legacy validation/provider failure paths remain outside this focused console-detail hardening unless the product scope expands.

### 2026-06-19 21:33 CST — Reviewed result state gating

- Context: FullStack review identified that preliminary quick demographics on a queued job could be rendered as `Reviewed AI result`.
- Decision: Only `COMPLETED` and explicitly `PARTIAL` jobs may convert demographics into a customer-facing reviewed-result summary. `PENDING`, `PROCESSING`, `RETRYING`, and `FAILED` jobs must show the safe placeholder.
- Source of truth: `AnalysisJob.status` gates whether demographics can be treated as customer-visible reviewed insight.
- API / UI contract impact: Queued jobs can still show status, usage labels, and retry guidance, but must not show preliminary demographics as reviewed insight.
- Alternatives rejected: trusting any `demographics` object as reviewed, or exposing quick preliminary demographics with only UI copy.
- Risk: Treating preliminary demographics as reviewed output would break the challenge's customer-safe AI result boundary.
- Verification: Contract tests should cover `PENDING + demographics` and provider-variant interests normalization.

### 2026-06-19 22:12 CST — Console compatibility view model

- Context: Multiple review passes found the same class of frontend/backend mismatch risk: new console UI code may run against an older API response during canary, rollback, or independently deployed assets.
- Decision: Treat `normalizeConsoleJob()` as the console compatibility adapter from raw API response to stable UI view model, not as scattered per-field fallback logic. The rendering layer should consume text-ready fields such as retry availability, source reference, cost labels, and result confidence.
- Source of truth: The newest `AnalysisJobApiResponse` remains the preferred contract; missing fields from older responses represent unknown data, not negative business facts.
- API / UI contract impact: Missing `retry.canRetry` now renders as `Unknown` instead of `No`; explicit `true` and `false` from the API still render as `Yes` and `No`.
- Alternatives rejected: inferring retry availability from status alone, or continuing to coerce missing booleans with `Boolean(...)`.
- Risk: Inferring `Yes` without an idempotency key could overpromise retry safety; rendering `Unknown` is safer for customer support during version mismatch.
- Verification: HTML tests should assert the adapter and three-state retry availability behavior remain present.
