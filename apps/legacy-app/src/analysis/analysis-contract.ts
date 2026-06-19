import type {
    AnalysisApiErrorResponse,
    AnalysisJob,
    AnalysisJobApiResponse,
    AnalysisStatus,
    ConsoleAnalysisStatus,
    ReviewedAiResult,
    UsageCostDisplay,
} from '@senior-challenge/shared-types';

const DEFAULT_OFFICIAL_USAGE_COST_CENTS = 10000;
const DEFAULT_PAYABLE_PREPAID_DEBIT_CENTS = 4000;
const DEFAULT_PREPAID_MULTIPLIER = 0.4;
const CUSTOMER_SAFE_RETRY_ERROR = 'Analysis failed. Retry may be available if the failure was transient.';

export function toConsoleAnalysisJob(job: AnalysisJob): AnalysisJobApiResponse {
    return {
        id: job.jobId,
        userId: job.userId,
        sourceDataUrl: job.dataUrl,
        status: toConsoleStatus(job.status),
        createdAt: job.createdAt,
        updatedAt: job.updatedAt,
        completedAt: job.completedAt,
        usage: toUsageCostDisplay(job),
        reviewedResult: toReviewedResult(job),
        retry: {
            canRetry: job.status === 'FAILED' || job.status === 'PARTIAL',
            idempotencyKey: `analysis:${job.jobId}`,
            lastError: toCustomerSafeError(job.error),
            recommendation: toRetryRecommendation(job.status),
        },
    };
}

export function toAnalysisApiErrorResponse(
    code: AnalysisApiErrorResponse['code'],
    message: string,
    retryable: boolean,
    traceId?: string,
): AnalysisApiErrorResponse {
    return traceId ? { code, message, retryable, traceId } : { code, message, retryable };
}

function toConsoleStatus(status: AnalysisJob['status']): ConsoleAnalysisStatus {
    switch (status) {
        case 'PENDING':
            return 'queued';
        case 'PROCESSING':
            return 'running';
        case 'PARTIAL':
            return 'partial';
        case 'FAILED':
            return 'failed';
        case 'RETRYING':
            return 'retrying';
        case 'COMPLETED':
            return 'complete';
    }
}

function toUsageCostDisplay(job: AnalysisJob): UsageCostDisplay {
    return {
        officialUsageCostCents: job.officialUsageCostCents ?? DEFAULT_OFFICIAL_USAGE_COST_CENTS,
        officialUsageCostLabel: 'Official usage cost',
        payablePrepaidDebitCents: job.payablePrepaidDebitCents ?? DEFAULT_PAYABLE_PREPAID_DEBIT_CENTS,
        payablePrepaidDebitLabel: 'Payable prepaid debit',
        prepaidMultiplier: job.prepaidMultiplier ?? DEFAULT_PREPAID_MULTIPLIER,
    };
}

function toReviewedResult(job: AnalysisJob): ReviewedAiResult {
    const demographics = job.demographics;
    if (!demographics) {
        return {
            summary: 'No reviewed AI result is available yet.',
            confidence: 0,
        };
    }

    const segments = [
        demographics.ageRange ? `Age range ${demographics.ageRange}` : undefined,
        demographics.location ? `location ${demographics.location}` : undefined,
        demographics.interests?.length ? `interests ${demographics.interests.join(', ')}` : undefined,
    ].filter((segment): segment is string => Boolean(segment));

    return {
        summary: segments.length > 0 ? segments.join('; ') : 'Reviewed audience insight is available.',
        confidence: demographics.confidence ?? 0,
        reviewedAt: job.completedAt,
    };
}

function toCustomerSafeError(error?: string): string | undefined {
    return error ? CUSTOMER_SAFE_RETRY_ERROR : undefined;
}

function toRetryRecommendation(status: AnalysisStatus): string {
    switch (status) {
        case 'PENDING':
        case 'PROCESSING':
            return 'Wait for processing to finish before retrying.';
        case 'PARTIAL':
            return 'Retry failed segments with the same idempotency key; escalate rows that continue to fail.';
        case 'FAILED':
            return 'Retry only if the failure was transient; use the idempotency key to avoid duplicate debit.';
        case 'RETRYING':
            return 'Retry is already in progress; do not start another replay.';
        case 'COMPLETED':
            return 'No retry is recommended for completed analysis.';
    }
}
