# Scale Plan Under Constraints

## 1. Throughput Target

- Rows: `5,000,000`
- Deadline: `2 hours = 7,200 seconds`
- Current throughput: about `10 rows/second`
- Required throughput: `5,000,000 / 7,200 = 694.4 rows/second`
- Safety factor: target `900-1,000 accounted rows/second`

The important metric is accounted throughput:

```text
accounted rows = successfully processed rows + rows classified into a durable failure category
```

At `10 rows/second`, the current worker processes about `72,000` rows in 2 hours. Processing `5,000,000` rows would take about `138.9` hours before retries, provider latency, MongoDB writes, final aggregation, and deployment variance. The plan must parallelize the batch path end to end; Rust or Kubernetes alone does not solve quota, fan-out, idempotency, writes, progress, or support visibility.

## 2. Smallest Architecture Change

Build one enterprise weekly batch path around the existing TypeScript worker logic. Do not rewrite the ordinary single-job analysis path.

```text
Browser upload / signed URL
  -> S3 source object
  -> BatchRun record
  -> streaming CSV splitter
  -> S3 shard files + manifest
  -> queue shard-pointer messages
  -> horizontally scaled worker pool
  -> provider calls with bounded concurrency
  -> bulk upsert row results and shard progress
  -> shard summaries / failed rows
  -> final aggregation
  -> reviewed report metadata
  -> console progress and partial/final result display
```

Smallest production-grade changes:

- Keep the current worker language and core transformation logic.
- Add `BatchRun` metadata: `runId`, customer, source file, status, total rows, total shards, progress, started/completed timestamps, and last update.
- Add a streaming CSV splitter so the 10GB input is never loaded fully into memory.
- Add `AnalysisShardRequested` messages alongside existing `AnalysisRequested` messages; queue shard pointers, not row payloads.
- Process shards with bounded provider concurrency and MongoDB bulk writes.
- Write shard-level summaries so final reporting merges summaries instead of scanning 5 million detailed rows.
- Expose batch progress to the operations console without building a full design system.

Initial shard size can be `5,000` rows:

```text
5,000,000 rows / 5,000 rows per shard = 1,000 shard messages
```

That keeps retry granularity small while avoiding 5 million queue messages.

## 3. Work Partitioning And Idempotency

- Shard key: `runId + shardId`
- Job identity: one `BatchRun` per customer upload, with deterministic `runId` created at ingestion.
- Idempotency key: `hash(customerId + sourceObjectKey + sourceETag + schemaVersion)` for upload acceptance; `runId + shardId + attempt` for shard processing.
- Row identity: `recordKey = hash(runId + sourceRowNumber + stableExternalId)`
- Provider request identity: `providerRequestKey = hash(provider + normalizedInput)` if provider-side dedupe is available.
- Retry policy: retry transient shard failures with exponential backoff and jitter; do not retry permanent validation failures.
- Dead-letter policy: after retry budget exhaustion, put shard in DLQ and mark it `FAILED` with an error category.
- Duplicate ledger prevention: publish customer-visible billing/usage effects only after the run reaches a consistent terminal state, and key any billable event by `runId` so replays cannot create duplicate ledger entries.

Queue delivery should be treated as at-least-once. Correctness comes from deterministic keys and idempotent writes, not exactly-once delivery.

MongoDB row result writes should use bulk upsert:

```text
filter: { runId, recordKey }
update: {
  $setOnInsert: { createdAt, sourceRowNumber },
  $set: { status, normalizedResult, errorCategory, updatedAt }
}
upsert: true
```

Terminal transitions should be monotonic. A stale retry must not replace a successful row result with a later transient failure. This is the same write-ownership principle used for delayed preliminary analysis updates.

## 4. Frontend Progress And Degrade UX

- Upload progress: browser uploads the 10GB CSV through a signed URL and shows byte-level upload progress. After the object is accepted, the UI switches from upload progress to batch-run progress.
- Queue position or estimated state: show `ACCEPTED`, `SPLITTING`, `QUEUED`, `PROCESSING`, `FINALIZING`, `COMPLETED`, `COMPLETED_WITH_ERRORS`, or `FAILED`; show ETA only when it is based on recent accounted throughput.
- Partial result display: show partial result only as `PARTIAL` or `COMPLETED_WITH_ERRORS`; never label partial output as final reviewed result.
- Failure bucket display: show low-cardinality buckets such as `validation.required_field_missing`, `third_party.timeout`, and `third_party.rate_limited` with counts and retryability.
- Retry affordance: retry only retryable failed shards/buckets, show the idempotency key/replay scope, and make clear that retry does not create a new billable event.
- Stale-data indicator: if `lastUpdatedAt` is older than the threshold, keep the last progress visible but show `Progress may be stale`.
- Accessibility considerations: progress updates use text plus `aria-live`; failed/partial/complete states are not color-only; keyboard users can reach retry and failure-bucket details.

Example batch progress API shape:

```json
{
  "runId": "run-2026-06-19-enterprise-a",
  "status": "PROCESSING",
  "totalRows": 5000000,
  "processedRows": 3100000,
  "succeededRows": 3060000,
  "failedRows": 40000,
  "accountedRows": 3100000,
  "totalShards": 1000,
  "completedShards": 620,
  "retryingShards": 12,
  "failedBuckets": [
    { "category": "third_party.timeout", "count": 22000, "retryable": true },
    { "category": "validation.required_field_missing", "count": 18000, "retryable": false }
  ],
  "etaSeconds": 2800,
  "lastUpdatedAt": "2026-06-19T09:42:00Z",
  "staleAfterSeconds": 60,
  "degradeMode": null
}
```

## 5. Concurrency And Backpressure

- Worker count: start around `90-120` worker tasks if provider quota allows it. The mathematical floor is about `70` current-speed workers, but that leaves no retry or tail-latency buffer.
- Per-provider concurrency cap: centrally configured and enforced by token bucket or leased counters. It must be based on confirmed provider quota.
- Queue visibility / lease: visibility timeout should exceed expected shard processing time, with heartbeat extension for long shards.
- Rate-limit handling: on `429`, timeout, or provider saturation, reduce concurrency, extend leases, and requeue with jittered backoff.
- UI behavior when backend is throttled: show degraded throughput or provider-limited state, keep upload accepted, avoid promising ETA precision, and do not encourage repeated resubmission.

The first capacity gate is provider quota. If the third-party API is one row per request with 1 second average latency, `700 rows/second` implies roughly `700` concurrent provider requests. If p95 latency is 1.5 seconds, needed concurrency approaches `1,000`. If the provider offers a batch API, use it first; for example, `100 rows/request` turns `700 rows/second` into about `7 provider requests/second`.

Backpressure rules:

- If provider `429`, timeout, or 5xx rates cross threshold, reduce worker concurrency and let queue age rise rather than creating a retry storm.
- If MongoDB bulk write latency rises, reduce worker concurrency and tune batch sizes.
- If DLQ starts growing, stop increasing worker count and inspect dominant error categories.
- If final aggregation falls behind, pause new enterprise batch starts until the current run is accounted.

## 6. Debuggability Without Alert Floods

A 1% row failure rate means `50,000` failures. That cannot become `50,000` logs or alerts.

- Error sampling: log shard summaries and sample representative rows per error category; store full failure details in S3 with PII redaction.
- Failure buckets: use stable categories such as `csv.malformed_row`, `validation.required_field_missing`, `third_party.rate_limited`, `third_party.timeout`, `third_party.bad_response_shape`, `mongo.bulk_write_failed`, and `worker.unhandled_exception`.
- Representative payload capture: write failed rows to S3 partitioned by `runId / shardId / errorCategory`, with raw values redacted or referenced rather than printed into centralized logs.
- Alert thresholds: alert on aggregate signals, not individual bad rows.
- Operator dashboard: show ETA, accounted throughput, shard terminal count, queue age, worker count, provider p50/p95/p99, provider error rates, Mongo bulk write latency, DLQ depth, and top error categories.
- Customer-safe error copy: distinguish retryable provider degradation from permanent validation failure without exposing provider payloads or internal prompts.

Alert only on signals that need action:

| Alert | Trigger |
|---|---|
| SLA risk | ETA exceeds 120 minutes or queue oldest-message age keeps growing. |
| No progress | Accounted row count is flat for several minutes. |
| Failure spike | Row failure rate exceeds threshold, for example `>2%` for 10 minutes. |
| Provider degraded | `429`, timeout, or 5xx rate crosses threshold. |
| DLQ growth | Any shard enters DLQ or DLQ depth keeps increasing. |
| Mongo degraded | Bulk write latency or write errors exceed threshold. |
| Aggregation stuck | All shards are terminal but final report is not produced. |

## 7. What Not To Rebuild In Two Weeks

| Do not rebuild | Reason | Two-week alternative |
|---|---|---|
| Full Rust worker rewrite | Bottleneck is likely external I/O, quota, retries, writes, and aggregation rather than TypeScript CPU. | Keep TypeScript; profile later and rewrite only proven CPU hot paths behind stable contracts. |
| New Kubernetes platform | It can run more workers but does not solve sharding, idempotency, quota, DLQ, progress, or alert design. | Use the existing compute platform or managed batch/worker runtime with queue-driven scaling. |
| Full design system or per-row live UI | Too broad and high-cardinality for a focused operations slice. | Lean console progress panel backed by `BatchRun` progress fields. |
| Distributed exactly-once processing | Expensive and unrealistic under deadline. | At-least-once queue plus deterministic idempotency keys and upsert. |
| Complete billing platform rewrite | Scale issue is batch processing/reporting; billing effects should remain source-of-truth controlled. | Emit idempotent run-level usage after internal consistency checks. |
| Multi-region active-active | Too much platform scope for first delivery. | Single-region durable S3 input, retryable shards, DLQ, and rollback runbook. |

## 8. Degrade / Rollback Plan

- If behind schedule: stop accepting new enterprise batch starts, increase worker count only within provider/Mongo limits, reduce shard size for retry granularity, and produce a partial result marked `PARTIAL` or `COMPLETED_WITH_ERRORS` if all rows are either processed or durably classified.
- If provider is degraded: lower concurrency, increase backoff, classify provider failures separately, keep failed shard pointers replayable, and report provider capacity as the blocking dependency.
- If bad data rate spikes: keep processing valid rows, write invalid rows to failure buckets, mark partial result clearly, and fail fast if required columns/schema validation fail at ingestion.
- If billing/usage confidence is low: pause customer-visible metering effects, preserve raw inputs/shard outputs/summaries, and rerun aggregation after validation. Do not rewrite historical usage or emit duplicate ledger entries.
- If frontend/backend versions are incompatible: keep stable UI/API live, deploy additive API first at 0% canary, and roll back patched UI assets independently if labels/results render incorrectly.
- If progress data is stale: keep last known progress visible with a stale-data banner and avoid new ETA claims.
- If bad batch implementation is deployed: disable the enterprise batch feature flag, stop new S3 event ingestion for this path, leave existing raw files in S3, drain or pause shard queues, and continue serving the existing single-job analysis path.

Rollback target is the current non-batch `AnalysisRequested` worker path. The new batch path should be feature-flagged by customer/run type so it can be disabled without changing ordinary analysis behavior.
