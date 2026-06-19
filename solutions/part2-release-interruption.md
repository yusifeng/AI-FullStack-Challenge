# Part 2 — Interrupted UI/API Rollout Plan

## 1. Current State Evidence

| Field | Observed value | Evidence source |
|---|---|---|
| stable image | `registry.example.com/gateway:phase0-a17f3d2` | `ops/current-rollout-state.json` field `stableImage` |
| canary image | `registry.example.com/gateway:phase1-b93c1a8` | `ops/current-rollout-state.json` field `canaryImage` |
| stable traffic weight | `99` | `ops/current-rollout-state.json` field `stableTrafficWeight` |
| canary traffic weight | `1` | `ops/current-rollout-state.json` field `canaryTrafficWeight` |
| canary has public traffic? | `true` | `ops/current-rollout-state.json` field `canaryHasPublicTraffic` |
| Phase 1 promoted? | No; status is `public canary observation, not promoted` | `ops/current-rollout-state.json` field `phase1Status` |
| frontend asset version | Bundled with stable/canary gateway image in this repo | No independent asset manifest is provided |
| API contract version | Stable console contract plus planned additive `AnalysisJobApiResponse` labels/result/retry fields | `apps/legacy-app/src/analysis/analysis-contract.ts` |

## 2. Phase 1 Freeze Decision

- Decision: freeze Phase 1 and stop increasing public traffic.
- Reason: Phase 1 already has public traffic and touches `team prepaid usage reporting labels and dashboard aggregation`, the same semantic area as the urgent Phase 2 cost-label fix.
- What must not happen next: do not promote Phase 1, do not increase canary weight, and do not replace or mutate the public canary image while it still has traffic.

## 3. Phase 2 Base Decision

Should the urgent patch be based on stable image A or Phase 1 canary image B?

- Decision: base Phase 2 on stable image A: `registry.example.com/gateway:phase0-a17f3d2`.
- Dependency evidence: Phase 2 is a UI/API display-semantics fix. It does not require Phase 1's unpromoted dashboard aggregation work.
- Frontend/backend compatibility evidence: the patch should be a coordinated UI/API change or an additive API change first. Mixing Phase 1 frontend/API with Phase 2 frontend/API would combine two unproven dashboard/prepaid changes.
- Rollback target: stable A remains rollback target until Phase 2 patch C is proven and promoted.

## 4. Compatibility Matrix

| Frontend version | Backend/API version | Safe? | Reason |
|---|---|---|---|
| stable UI | stable API | Yes | Current production behavior, despite ambiguous label needing urgent fix. |
| stable UI | canary API | Risky | Phase 1 canary touches prepaid dashboard/reporting and is not promoted. |
| patched UI | stable API | No / risky | Patched UI may expect explicit `officialUsageCostLabel`, `payablePrepaidDebitLabel`, reviewed AI result, and retry fields. |
| patched UI | patched API | Yes after smoke | Target state once labels, reviewed result, retry, and metadata boundaries pass checks. |
| stable UI | patched additive API | Yes if additive | Old UI can ignore new fields while API is smoked at 0%/small canary. |
| patched UI | Phase 1 canary API | No | Mixes urgent Phase 2 UI with unpromoted Phase 1 semantics. |

## 5. High-Availability Sequence

```text
1. Freeze Phase 1; record stable/canary images, traffic weights, public traffic state, frontend asset version, API contract version, and rollback target.
2. Confirm stable A is healthy and has capacity for 100% traffic.
3. Verify canary side-effect writers remain disabled: maintenance jobs, migrations, ledger backfill, billing jobs, and usage aggregation writers.
4. Shift public canary traffic from 1% to 0%; stable A serves 100%.
5. Build Phase 2 patch C from stable image A with the smallest UI/API label and console contract fix.
6. Deploy patch C to the canary target at 0% public traffic.
7. Smoke health, `/`, `/api/console`, and `GET /api/analysis/:jobId/console`.
8. Verify UI label semantics: `$100.00` is official usage, `$40.00` is payable prepaid debit, and reviewed AI result is visible only through the reviewed result contract.
9. If checks pass, shift a small canary percentage to C and monitor availability, API contract compatibility, billing semantics, and metadata leakage.
10. Promote C only after canary checks stay healthy; keep stable A as rollback target until promotion is complete and reversible.
```

Rollback detail:

| Phase | Rollback action |
|---|---|
| Before C is deployed | Keep stable A at `100%`; keep canary at `0%`; Phase 1 remains frozen. |
| C deployed at `0%` and smoke fails | Keep stable A at `100%`; canary stays `0%`; discard or replace C. |
| C receives small canary traffic and fails | Shift canary back to `0%`; stable A returns to `100%`. |
| C frontend asset fails but API is healthy | Roll UI asset/bundle back to stable A version, or serve stable asset from stable image. |
| C promoted and then fails | Roll stable image back to `registry.example.com/gateway:phase0-a17f3d2`. |

## 6. Customer-Invisibility Proof

- API availability check: `/api/health`, `/`, `/api/console`, and console API route return successful responses before and after traffic shifts.
- Dashboard/customer-facing check: Acme no longer sees `$100.00` labeled as prepaid wallet debit.
- UI label check: UI renders `Official usage cost` for `$100.00` and `Payable prepaid debit` for `$40.00`.
- AI result visibility check: reviewed AI result is shown from `reviewedResult`; raw model/provider metadata is absent.
- Billing semantic check: official list-price usage remains `$100.00`; payable prepaid debit remains `$40.00`; prepaid multiplier remains `0.4`.
- Ledger idempotency check: ledger entry id/count is unchanged; retry/replay with the same idempotency key does not create a duplicate debit.
- Provider/internal metadata leakage check: API/UI does not expose provider settlement, provider account balance, upstream credential, raw prompt, provider metadata, or routing weight.

## 7. Final State

- Stable image: remains stable A until Phase 2 patch C passes canary and is promoted.
- Canary image: Phase 1 canary B is frozen/unwound; Phase 2 patch C may replace it only after canary traffic is zero.
- Frontend asset version: stable A asset until patch C UI is deployed and smoked.
- API contract version: stable contract until patch C additive console contract is deployed and smoked.
- ALB weights: first target stable `100` / canary `0`; later canary traffic increases only after smoke checks.
- Remaining Phase 1 disposition: keep Phase 1 separate. Revisit it after urgent Phase 2 is complete.
- Remaining risks: this repository records the release plan, not real production command output; actual release tooling must capture commands, metrics, and rollback evidence.
