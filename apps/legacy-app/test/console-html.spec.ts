import { renderConsoleHtml } from '../src/console/console.controller';

describe('AI workflow console HTML', () => {
    it('renders the focused console shell with Tailwind and customer-facing labels', () => {
        const html = renderConsoleHtml();

        expect(html).toContain('https://cdn.tailwindcss.com');
        expect(html).toContain('AI Workflow Console');
        expect(html).toContain('Create analysis job');
        expect(html).toContain('Load existing job');
        expect(html).toContain('Official usage cost');
        expect(html).toContain('Payable prepaid debit');
        expect(html).toContain('Reviewed AI result');
        expect(html).toContain('Retry / failure handling');
        expect(html).toContain('Retry guidance');
        expect(html).toContain('function formatSourceReference(value)');
        expect(html).toContain('sourceReferenceText: formatSourceReference(sourceDataUrl)');
        expect(html).toContain('elements.source.textContent = job.sourceReferenceText');
        expect(html).toContain('aria-live="polite"');
    });

    it('loads and creates jobs through the customer-facing console contract routes', () => {
        const html = renderConsoleHtml();

        expect(html).toContain("fetch('/api/analysis/' + encodeURIComponent(jobId) + '/console')");
        expect(html).toContain("fetch('/api/analysis',");
        expect(html).toContain('renderJob(await response.json())');
        expect(html).toContain("elements.createDataUrl.value.trim() || defaultSourceDataUrl");
        expect(html).toContain('https://example.invalid/acme-qbr.csv');
        expect(html).toContain('placeholder="Optional source URL"');
        expect(html).not.toContain('https://uploads.example.com/acme-team/qbr-analysis.csv');
    });

    it('falls back when older console API responses omit nested fields', () => {
        const html = renderConsoleHtml();

        expect(html).toContain('function normalizeConsoleJob(data)');
        expect(html).toContain('const usage = data.usage || {}');
        expect(html).toContain('const reviewedResult = data.reviewedResult || {}');
        expect(html).toContain('const retry = data.retry || {}');
        expect(html).toContain('function formatRetryAvailability(canRetry)');
        expect(html).toContain("return 'Unknown'");
        expect(html).toContain('availabilityText: formatRetryAvailability(retry.canRetry)');
        expect(html).toContain('elements.retryAvailable.textContent = job.retry.availabilityText');
        expect(html).toContain('defaultRetryRecommendation');
        expect(html).toContain('Retry guidance is unavailable for this API version');
        expect(html).toContain('retry.recommendation || defaultRetryRecommendation');
    });

    it('clears stale job values when a selected job cannot be loaded', () => {
        const html = renderConsoleHtml();

        expect(html).toContain('function resetJobDetails()');
        expect(html).toContain("elements.jobId.textContent = 'Not loaded'");
        expect(html).toContain("elements.officialValue.textContent = 'Not loaded'");
        expect(html).not.toContain("elements.officialValue.textContent = '$0.00'");
        expect(html).toContain('resetJobDetails();');
        expect(html).toContain("setNotice(await readErrorMessage(response, 'Analysis job could not be loaded.'), 'error')");
    });

    it('does not render internal metadata labels or provider debugging fields', () => {
        const html = renderConsoleHtml();

        expect(html).not.toMatch(/rawPrompt|providerMetadata|providerBalance|credential|routingWeight|settlement|debug payload/i);
    });
});
