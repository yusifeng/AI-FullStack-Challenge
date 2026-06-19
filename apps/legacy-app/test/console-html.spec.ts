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
        expect(html).toContain('aria-live="polite"');
    });

    it('loads and creates jobs through the customer-facing console contract routes', () => {
        const html = renderConsoleHtml();

        expect(html).toContain("fetch('/api/analysis/' + encodeURIComponent(jobId) + '/console')");
        expect(html).toContain("fetch('/api/analysis',");
        expect(html).toContain('renderJob(await response.json())');
    });

    it('does not render internal metadata labels or provider debugging fields', () => {
        const html = renderConsoleHtml();

        expect(html).not.toMatch(/rawPrompt|providerMetadata|providerBalance|credential|routingWeight|settlement|debug payload/i);
    });
});
