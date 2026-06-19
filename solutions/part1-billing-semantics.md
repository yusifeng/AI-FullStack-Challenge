# Part 1 — UI/API Billing Semantics Incident

## 1. Business Glossary

| Term | Meaning in this incident | Source of truth | Must not be confused with |
|---|---|---|---|
| customer balance | Acme prepaid wallet balance after ledger credits/debits. | Customer wallet ledger. | provider balance / load-balancing weight |
| provider balance | Upstream provider account balance, quota, or settlement state. | Provider billing/account system. | customer wallet |
| load balance | Routing or traffic weight across deployments/providers. | Load balancer/routing config. | money |
| official cost / total cost | List-price usage before the customer multiplier; here `$100.00`. | Raw usage event plus official rate card. | actual payable debit |
| actual cost / payable cost | Customer payable wallet debit after contract terms; here `$40.00`. Prefer `payable prepaid debit` in UI. | Customer wallet ledger. | official list price |
| raw usage event | Immutable metering fact from gateway/workflow activity. | Metering stream. | ledger entry |
| ledger entry | Financial debit or credit affecting customer wallet balance. | Customer wallet ledger. | dashboard aggregate |
| team prepaid multiplier | Customer package multiplier; here `0.4`. | Customer contract/package config. | provider discount |
| API cost field | Contract field such as `usage.officialUsageCostCents` or `usage.payablePrepaidDebitCents`. | `AnalysisJobApiResponse` / API contract mapper. | UI label / ledger column |
| dashboard label | Human-facing UI label rendered by the console/dashboard. | Frontend copy plus API DTO label fields. | source-of-truth value |
| reviewed AI result | Customer-visible, reviewed analysis summary and confidence. | Reviewed result contract derived from `AnalysisJob`. | raw model output / provider metadata |

## 2. Incident Classification

This is primarily a UI/API semantic contract and dashboard label bug, not proven ledger corruption, not a wrong debit, and not a proven double-billing bug.

The prompt's numbers are internally consistent:

```text
official list-price usage = $100.00
team prepaid multiplier = 0.4
payable prepaid debit = $100.00 * 0.4 = $40.00
```

The customer-facing problem is that `Total usage cost: $100.00` appears where a customer expects the amount deducted from the prepaid wallet. The API and UI should not use one ambiguous `cost` field or labels such as `actual cost` without defining whether the value is official usage reporting, payable debit, or provider settlement.

The display should distinguish:

- `Official usage cost: $100.00`
- `Payable prepaid debit: $40.00`
- `Prepaid multiplier: 0.4`

## 3. Source-Of-Truth Map

```text
Raw usage event
  -> official rate-card calculation
  -> official usage reporting: $100.00

Customer package multiplier: 0.4
  -> payable debit calculation
  -> wallet ledger debit: $40.00
  -> customer wallet balance

Analysis job
  -> worker/review pipeline
  -> reviewed AI result contract
  -> customer/support console

Console/dashboard
  -> reads API DTO/read projections
  -> labels each value by meaning
```

- Customer balance source of truth: customer wallet ledger.
- Official usage reporting source of truth: raw usage events plus official rate card.
- Reviewed AI analysis result source of truth: customer-facing reviewed result contract from the completed `AnalysisJob`, not raw model output.
- The prepaid multiplier affects payable debit and wallet-impact displays. It does not alter raw usage events, official list-price reporting, provider balances, or routing weights.
- Historical ledger entries should not be rewritten; historical UI can be re-rendered or relabeled from existing source-of-truth data.

## 4. API And UI Contract

API fields returned by `GET /api/analysis/:jobId/console`:

- `status`
- `usage.officialUsageCostCents`
- `usage.officialUsageCostLabel`
- `usage.payablePrepaidDebitCents`
- `usage.payablePrepaidDebitLabel`
- `usage.prepaidMultiplier`
- `reviewedResult.summary`
- `reviewedResult.confidence`
- `reviewedResult.reviewedAt`
- `retry.canRetry`
- `retry.idempotencyKey`
- `retry.lastError` only if sanitized

UI labels rendered:

- `Official usage cost`
- `Payable prepaid debit`
- `Prepaid multiplier`
- `Reviewed AI result`
- `Retry / failure handling`

Empty/loading/error states affected:

- Empty: no job selected; show no cost values.
- Loading: fetch console contract and avoid stale totals.
- Error: show sanitized failure copy and trace/retry guidance, not provider internals.
- Partial/failed: make retry eligibility explicit and use idempotency key to avoid duplicate debit.
- Complete: show reviewed AI result and separate official/payable cost labels.

Internal fields that must not be exposed:

- raw prompts
- raw provider metadata
- provider credentials
- provider account balances
- provider settlement data
- internal routing weights
- unreviewed raw model output

Compatibility expectation for older frontend/backend versions:

- Stable UI plus additive patched API is safe if old UI ignores new fields.
- Patched UI plus stable API is risky unless the UI has fallback copy for missing `usage`, `reviewedResult`, and `retry` fields.
- Phase 1 canary UI/API should not be mixed with the urgent Phase 2 patch because both touch prepaid dashboard/reporting semantics.

## 5. Fix Plan

- Layer to change: API DTO/contract mapper and dashboard/console label rendering.
- Layers explicitly not changed: raw usage, official reporting, wallet ledger writes, provider balances, provider credentials, provider settlement, routing/load-balancing weights.
- Historical data treatment: do not rewrite ledger entries. Relabel/re-render derived dashboard history if needed.
- Idempotency risk: do not add another debit path; this console slice shows retry guidance only, and any future retry/replay must use job-scoped idempotency and preserve ledger entry count.
- Customer-facing wording risk: avoid unqualified `Total usage cost` and `actual cost`; prefer explicit official/payable labels.
- Accessibility risk: status and cost changes must be text-visible and screen-reader readable, not only color-coded.

## 6. Verification Evidence

Repository inspection shows the current app has a customer-facing console contract mapper but no real wallet, ledger, provider-balance, or routing-weight implementation in this repo. Those are challenge-domain source-of-truth boundaries to preserve.

Source inspection command used during triage:

```text
rg -n "balance|usage|cost|ledger|prepaid|provider|route|weight|billing|wallet|official|actual" -S . -g '!node_modules' -g '!dist'
```

Expected checks:

| Check | Expected result |
|---|---|
| Official list-price usage | `$100.00` remains official usage reporting. |
| Payable prepaid debit | `$40.00` remains customer wallet debit. |
| Customer balance | Decreases by `$40.00`, not `$100.00`. |
| API contract | Returns explicit official/payable labels and reviewed AI result fields. |
| UI label rendering | Shows `Official usage cost` and `Payable prepaid debit` separately. |
| Provider balance | No provider account/quota/settlement write. |
| Load-balancing weight | Routing weights unchanged. |
| Retry | Same job/usage event does not create another debit. |
| Metadata leakage | Raw prompts, provider metadata, credentials, and routing data absent from API/UI. |

Command output evidence still to collect after implementation:

```text
pnpm --filter legacy-app test
pnpm run build
pnpm run verify:submission
```
