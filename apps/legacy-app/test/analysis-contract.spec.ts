import { toAnalysisApiErrorResponse, toConsoleAnalysisJob } from '../src/analysis/analysis-contract';
import type {
    AnalysisJob,
    AnalysisStatus,
    ConsoleAnalysisStatus,
} from '@senior-challenge/shared-types';

const BASE_TIME = '2026-06-19T10:00:00.000Z';

function makeJob(overrides: Partial<AnalysisJob> = {}): AnalysisJob {
    return {
        jobId: 'job-acme-1',
        userId: 'acme-team',
        dataUrl: 's3://analysis-inputs/acme.csv',
        status: 'COMPLETED',
        createdAt: BASE_TIME,
        updatedAt: BASE_TIME,
        completedAt: BASE_TIME,
        ...overrides,
    };
}

describe('toConsoleAnalysisJob', () => {
    it('separates official usage cost from payable prepaid debit', () => {
        const response = toConsoleAnalysisJob(makeJob({
            officialUsageCostCents: 10000,
            payablePrepaidDebitCents: 4000,
            prepaidMultiplier: 0.4,
        }));

        expect(response.usage).toEqual({
            officialUsageCostCents: 10000,
            officialUsageCostLabel: 'Official usage cost',
            payablePrepaidDebitCents: 4000,
            payablePrepaidDebitLabel: 'Payable prepaid debit',
            prepaidMultiplier: 0.4,
        });
    });

    it('uses safe default cost labels for legacy jobs without explicit billing fields', () => {
        const response = toConsoleAnalysisJob(makeJob());

        expect(response.usage.officialUsageCostCents).toBe(10000);
        expect(response.usage.officialUsageCostLabel).toBe('Official usage cost');
        expect(response.usage.payablePrepaidDebitCents).toBe(4000);
        expect(response.usage.payablePrepaidDebitLabel).toBe('Payable prepaid debit');
        expect(response.usage.prepaidMultiplier).toBe(0.4);
    });

    it.each<readonly [AnalysisStatus, ConsoleAnalysisStatus]>([
        ['PENDING', 'queued'],
        ['PROCESSING', 'running'],
        ['PARTIAL', 'partial'],
        ['FAILED', 'failed'],
        ['RETRYING', 'retrying'],
        ['COMPLETED', 'complete'],
    ])('maps %s to customer-facing status %s', (status, expectedStatus) => {
        expect(toConsoleAnalysisJob(makeJob({ status })).status).toBe(expectedStatus);
    });

    it('returns a reviewed AI result without exposing raw provider metadata', () => {
        const response = toConsoleAnalysisJob(makeJob({
            demographics: {
                ageRange: '25-34',
                gender: 'female',
                location: 'US',
                interests: ['fashion', 'travel'],
                confidence: 0.85,
            },
        }));

        expect(response.reviewedResult).toEqual({
            summary: 'Age range 25-34; location US; interests fashion, travel',
            confidence: 0.85,
            reviewedAt: BASE_TIME,
        });
        expect(JSON.stringify(response)).not.toMatch(/rawPrompt|providerMetadata|providerBalance|routingWeight|credential/i);
    });

    it('returns a safe reviewed-result placeholder when no reviewed result is available', () => {
        const response = toConsoleAnalysisJob(makeJob({
            status: 'PENDING',
            demographics: undefined,
            completedAt: undefined,
        }));

        expect(response.reviewedResult).toEqual({
            summary: 'No reviewed AI result is available yet.',
            confidence: 0,
        });
    });

    it.each<readonly [AnalysisStatus, boolean]>([
        ['PENDING', false],
        ['PROCESSING', false],
        ['PARTIAL', true],
        ['FAILED', true],
        ['RETRYING', false],
        ['COMPLETED', false],
    ])('sets retry eligibility for %s jobs', (status, canRetry) => {
        const response = toConsoleAnalysisJob(makeJob({ status }));

        expect(response.retry.canRetry).toBe(canRetry);
        expect(response.retry.idempotencyKey).toBe('analysis:job-acme-1');
    });

    it('provides customer-safe retry guidance for partial jobs', () => {
        const response = toConsoleAnalysisJob(makeJob({ status: 'PARTIAL' }));

        expect(response.retry).toEqual(expect.objectContaining({
            canRetry: true,
            idempotencyKey: 'analysis:job-acme-1',
            recommendation: 'Retry failed segments with the same idempotency key; escalate rows that continue to fail.',
        }));
    });

    it('does not expose raw provider failure details in retry copy', () => {
        const response = toConsoleAnalysisJob(makeJob({
            status: 'FAILED',
            error: 'providerMetadata.rawPrompt leaked with credential=secret and routingWeight=75',
        }));

        expect(response.retry.canRetry).toBe(true);
        expect(response.retry.lastError).toBe('Analysis failed. Retry may be available if the failure was transient.');
        expect(response.retry.recommendation).toBe('Retry only if the failure was transient; use the idempotency key to avoid duplicate debit.');
        expect(JSON.stringify(response)).not.toMatch(/rawPrompt|providerMetadata|credential|routingWeight|secret/i);
    });

    it('builds the shared customer-facing API error shape', () => {
        expect(toAnalysisApiErrorResponse('NOT_FOUND', 'Analysis job not found: missing-job', false)).toEqual({
            code: 'NOT_FOUND',
            message: 'Analysis job not found: missing-job',
            retryable: false,
        });
    });
});
