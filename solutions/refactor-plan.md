# Surgical FullStack Refactor Plan

> Complete before touching messy hot-path code.

## 1. Target

- File: `apps/legacy-app/src/analysis/analysis-contract.ts`
- Function / class / component: `toConsoleAnalysisJob`
- Consumer component/surface: `apps/legacy-app/src/console/console.controller.ts`
- Supporting safety target: `AnalysisService.delayedUpdate` can later use an atomic status guard so preliminary results do not overwrite worker-owned reviewed results.
- Why this is in scope: the console must render customer-safe status, reviewed AI result, cost labels, and retry guidance from a stable contract instead of inferring semantics from internal `AnalysisJob` fields.

## 2. Current Responsibility Leak

The console currently contains placeholder copy, while the internal `AnalysisJob` mixes job status, preliminary demographics, optional reviewed result data, usage/cost values, and worker state. If the UI assembles customer-facing labels directly from internal fields, it can repeat the incident by calling official usage a wallet debit, exposing unreviewed result metadata, or hiding retry/idempotency semantics.

The smallest FullStack boundary is a pure API DTO mapper:

```text
AnalysisJob
  -> toConsoleAnalysisJob
  -> AnalysisJobApiResponse
  -> console UI
```

This keeps UI labels, status mapping, reviewed result shaping, and retry hints in one contract boundary.

## 3. Characterization Test

- Existing behavior to lock: `POST /api/analysis` still creates a pending job and publishes one `AnalysisRequested` event.
- Existing route to lock: `GET /api/analysis/:jobId` still returns the internal job for existing consumers.
- New behavior to prove: `GET /api/analysis/:jobId/console` returns a customer-facing DTO with explicit usage labels, reviewed AI result, and retry guidance.
- Test files: `apps/legacy-app/test/analysis-contract.spec.ts` covers the console API contract, `apps/legacy-app/test/console-html.spec.ts` covers the focused UI shell, and `apps/legacy-app/test/bug-repro.spec.ts` preserves the delayed-overwrite regression.
- Expected failure mode if behavior changes accidentally: UI/API contract regresses to one ambiguous `cost` field, maps a failed/partial job as complete, leaks raw metadata, or omits retry idempotency.

## 4. Extraction Boundary

- Extracted helper / function / component: `toConsoleAnalysisJob(job: AnalysisJob): AnalysisJobApiResponse`
- Inputs: internal `AnalysisJob`.
- Outputs: customer-facing `AnalysisJobApiResponse`.
- Side effects: none.
- Frontend/backend contract impact: additive console API contract used by the frontend to render status, usage labels, reviewed result, and retry state.
- Why this is the smallest safe boundary: it avoids a broad frontend rewrite and avoids changing ledger, worker orchestration, provider routing, or persistence schema. The mapper is the single place where ambiguous backend fields become customer-safe UI semantics.

Supporting backend safety extraction, if implemented:

- Helper: `DatabaseService.updateJobIfStatus(jobId, expectedStatus, updates)`.
- Purpose: prevent delayed preliminary demographics from overwriting worker-owned reviewed result state.
- Boundary: one atomic database predicate `{ jobId, status: expectedStatus }`, not a read-before-write check.

## 5. Explicitly Rejected AI Rewrite Ideas

| Suggested rewrite | Why rejected |
|---|---|
| Build a new React/Next dashboard | Too broad for the challenge; a focused console shell backed by `GET /api/analysis/:jobId/console` is enough. |
| Introduce a new billing platform | The evidence indicates a UI/API label contract issue, not proven ledger corruption. |
| Expose raw provider payloads for support debugging | Violates metadata leakage boundary and customer-facing contract safety. |
| Replace worker orchestration | Out of scope for one verified console path; preserve current worker event flow. |
| Rewrite historical ledger entries | Would mutate the financial source of truth to solve a display problem. |
| Combine Phase 1 and Phase 2 release trains | Mixes unpromoted dashboard aggregation changes with the urgent label fix. |

## 6. Verification

- Tests run:
  - `pnpm test`
  - `pnpm run build`
  - `pnpm run verify:submission`
- UI and API evidence:
  - Contract tests cover status mapping: `PENDING`, `PROCESSING`, `PARTIAL`, `FAILED`, `RETRYING`, `COMPLETED`.
  - Contract tests cover usage labels: `Official usage cost` and `Payable prepaid debit`.
  - Contract tests cover retry eligibility, idempotency key, guidance-only retry copy, reviewed-result status gating, and metadata leakage prevention.
  - Console HTML tests cover the Tailwind shell, create/load routes, empty/error states, older API compatibility fallback, three-state retry availability, source reference rendering, and absence of internal metadata labels.
  - Local command evidence is recorded in `solutions/test-evidence.md`.
- Remaining risk: if the console grows beyond this focused challenge slice, the compatibility adapter embedded in the server-rendered HTML should be extracted into a separately testable frontend module.
