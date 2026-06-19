import { Controller, Get, Header } from '@nestjs/common';

const DEFAULT_SOURCE_DATA_URL = 'https://example.invalid/acme-qbr.csv';
const DEFAULT_RETRY_RECOMMENDATION = 'Retry guidance is unavailable for this API version. This console provides guidance only and does not execute retries.';

@Controller()
export class RootConsoleController {
    @Get()
    @Header('content-type', 'text/html; charset=utf-8')
    getRootConsole(): string {
        return renderConsoleHtml();
    }
}

@Controller('console')
export class ConsoleController {
    @Get()
    @Header('content-type', 'text/html; charset=utf-8')
    getConsole(): string {
        return renderConsoleHtml();
    }
}

export function renderConsoleHtml(): string {
    return `<!doctype html>
<html lang="en" class="h-full bg-slate-50">
    <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1">
        <title>AI Workflow Console</title>
        <script src="https://cdn.tailwindcss.com"></script>
        <script>
            tailwind.config = {
                theme: {
                    extend: {
                        colors: {
                            ink: '#17202a',
                            trust: '#0f766e',
                            line: '#d9e2e7'
                        }
                    }
                }
            };
        </script>
    </head>
    <body class="h-full text-ink antialiased">
        <main class="mx-auto flex min-h-full w-full max-w-6xl flex-col gap-6 px-4 py-6 sm:px-6 lg:px-8">
            <header class="flex flex-col gap-4 border-b border-line pb-5 md:flex-row md:items-end md:justify-between">
                <div>
                    <p class="text-sm font-semibold uppercase tracking-wide text-slate-500">Acme Team</p>
                    <h1 class="mt-1 text-3xl font-semibold tracking-normal text-ink">AI Workflow Console</h1>
                </div>
                <div class="rounded-md border border-teal-200 bg-teal-50 px-4 py-3 text-sm font-medium text-teal-900">
                    QBR readiness
                </div>
            </header>

            <section class="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(280px,360px)]" aria-label="Analysis controls">
                <form id="create-form" class="rounded-lg border border-line bg-white p-5 shadow-sm" autocomplete="off">
                    <h2 class="text-lg font-semibold text-ink">Create analysis job</h2>
                    <div class="mt-4 grid gap-4 sm:grid-cols-2">
                        <label class="block">
                            <span class="text-sm font-medium text-slate-700">Customer user id</span>
                            <input id="create-user-id" name="userId" class="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-ink outline-none transition focus:border-trust focus:ring-2 focus:ring-teal-100" value="acme-team" required>
                        </label>
                        <label class="block">
                            <span class="text-sm font-medium text-slate-700">CSV source URL</span>
                            <input id="create-data-url" name="dataUrl" class="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-ink outline-none transition focus:border-trust focus:ring-2 focus:ring-teal-100" placeholder="Optional source URL">
                        </label>
                    </div>
                    <button type="submit" class="mt-4 inline-flex items-center justify-center rounded-md bg-ink px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-700 focus:outline-none focus:ring-2 focus:ring-ink focus:ring-offset-2">
                        Create job
                    </button>
                </form>

                <form id="load-form" class="rounded-lg border border-line bg-white p-5 shadow-sm" autocomplete="off">
                    <h2 class="text-lg font-semibold text-ink">Load existing job</h2>
                    <label class="mt-4 block">
                        <span class="text-sm font-medium text-slate-700">Analysis job id</span>
                        <input id="job-id-input" name="jobId" class="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-ink outline-none transition focus:border-trust focus:ring-2 focus:ring-teal-100" placeholder="job id" required>
                    </label>
                    <button type="submit" class="mt-4 inline-flex items-center justify-center rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-ink shadow-sm transition hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-ink focus:ring-offset-2">
                        Load job
                    </button>
                </form>
            </section>

            <section id="notice" class="rounded-lg border border-slate-200 bg-white px-4 py-3 text-sm text-slate-700 shadow-sm" aria-live="polite">
                No job loaded.
            </section>

            <section class="grid gap-4 lg:grid-cols-3" aria-label="Analysis summary">
                <article class="rounded-lg border border-line bg-white p-5 shadow-sm">
                    <div class="flex items-start justify-between gap-4">
                        <h2 class="text-lg font-semibold text-ink">Analysis job</h2>
                        <span id="job-status" class="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-slate-600">empty</span>
                    </div>
                    <dl class="mt-5 grid gap-3 text-sm">
                        <div>
                            <dt class="text-slate-500">Job id</dt>
                            <dd id="job-id" class="mt-1 break-all font-semibold text-ink">Not loaded</dd>
                        </div>
                        <div>
                            <dt class="text-slate-500">Latest update</dt>
                            <dd id="job-updated-at" class="mt-1 font-semibold text-ink">Not loaded</dd>
                        </div>
                        <div>
                            <dt class="text-slate-500">Source</dt>
                            <dd id="job-source" class="mt-1 break-all font-semibold text-ink">Not loaded</dd>
                        </div>
                    </dl>
                </article>

                <article class="rounded-lg border border-line bg-white p-5 shadow-sm">
                    <h2 class="text-lg font-semibold text-ink">Usage and cost</h2>
                    <dl class="mt-5 grid gap-3 text-sm">
                        <div>
                            <dt id="official-label" class="text-slate-500">Official usage cost</dt>
                            <dd id="official-value" class="mt-1 text-2xl font-semibold text-ink">Not loaded</dd>
                        </div>
                        <div>
                            <dt id="payable-label" class="text-slate-500">Payable prepaid debit</dt>
                            <dd id="payable-value" class="mt-1 text-2xl font-semibold text-trust">Not loaded</dd>
                        </div>
                        <div>
                            <dt class="text-slate-500">Prepaid multiplier</dt>
                            <dd id="multiplier-value" class="mt-1 font-semibold text-ink">Not loaded</dd>
                        </div>
                    </dl>
                </article>

                <article class="rounded-lg border border-line bg-white p-5 shadow-sm">
                    <h2 class="text-lg font-semibold text-ink">Retry / failure handling</h2>
                    <dl class="mt-5 grid gap-3 text-sm">
                        <div>
                            <dt class="text-slate-500">Retry available</dt>
                            <dd id="retry-available" class="mt-1 font-semibold text-ink">Not loaded</dd>
                        </div>
                        <div>
                            <dt class="text-slate-500">Idempotency key</dt>
                            <dd id="retry-key" class="mt-1 break-all font-semibold text-ink">Not loaded</dd>
                        </div>
                        <div>
                            <dt class="text-slate-500">Failure note</dt>
                            <dd id="retry-error" class="mt-1 font-semibold text-ink">None</dd>
                        </div>
                        <div>
                            <dt class="text-slate-500">Retry guidance</dt>
                            <dd id="retry-recommendation" class="mt-1 font-semibold text-ink">Not loaded</dd>
                        </div>
                    </dl>
                </article>
            </section>

            <section class="rounded-lg border border-line bg-white p-5 shadow-sm" aria-labelledby="result-heading">
                <div class="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                    <h2 id="result-heading" class="text-lg font-semibold text-ink">Reviewed AI result</h2>
                    <span id="result-confidence" class="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-slate-600">confidence unavailable</span>
                </div>
                <p id="reviewed-result" class="mt-4 max-w-3xl text-sm leading-6 text-slate-700">No reviewed AI result is available yet.</p>
            </section>
        </main>

        <script>
            const elements = {
                createForm: document.getElementById('create-form'),
                loadForm: document.getElementById('load-form'),
                createUserId: document.getElementById('create-user-id'),
                createDataUrl: document.getElementById('create-data-url'),
                jobIdInput: document.getElementById('job-id-input'),
                notice: document.getElementById('notice'),
                status: document.getElementById('job-status'),
                jobId: document.getElementById('job-id'),
                updatedAt: document.getElementById('job-updated-at'),
                source: document.getElementById('job-source'),
                officialLabel: document.getElementById('official-label'),
                officialValue: document.getElementById('official-value'),
                payableLabel: document.getElementById('payable-label'),
                payableValue: document.getElementById('payable-value'),
                multiplier: document.getElementById('multiplier-value'),
                retryAvailable: document.getElementById('retry-available'),
                retryKey: document.getElementById('retry-key'),
                retryError: document.getElementById('retry-error'),
                retryRecommendation: document.getElementById('retry-recommendation'),
                result: document.getElementById('reviewed-result'),
                confidence: document.getElementById('result-confidence')
            };

            const defaultSourceDataUrl = '${DEFAULT_SOURCE_DATA_URL}';
            const defaultRetryRecommendation = '${DEFAULT_RETRY_RECOMMENDATION}';

            const statusClasses = {
                queued: 'bg-slate-100 text-slate-700',
                running: 'bg-sky-100 text-sky-800',
                partial: 'bg-amber-100 text-amber-900',
                failed: 'bg-rose-100 text-rose-800',
                retrying: 'bg-indigo-100 text-indigo-800',
                complete: 'bg-teal-100 text-teal-900',
                empty: 'bg-slate-100 text-slate-600'
            };

            function setNotice(message, tone = 'neutral') {
                const tones = {
                    neutral: 'border-slate-200 bg-white text-slate-700',
                    loading: 'border-sky-200 bg-sky-50 text-sky-900',
                    success: 'border-teal-200 bg-teal-50 text-teal-900',
                    warning: 'border-amber-200 bg-amber-50 text-amber-900',
                    error: 'border-rose-200 bg-rose-50 text-rose-900'
                };
                elements.notice.className = 'rounded-lg border px-4 py-3 text-sm shadow-sm ' + tones[tone];
                elements.notice.textContent = message;
            }

            function formatMoney(cents) {
                return new Intl.NumberFormat('en-US', {
                    style: 'currency',
                    currency: 'USD'
                }).format((Number(cents) || 0) / 100);
            }

            function formatOptionalMoney(cents) {
                return typeof cents === 'number' ? formatMoney(cents) : 'Not loaded';
            }

            function formatRetryAvailability(canRetry) {
                if (canRetry === true) {
                    return 'Yes';
                }
                if (canRetry === false) {
                    return 'No';
                }
                return 'Unknown';
            }

            function formatDate(value) {
                if (!value) {
                    return 'Not available';
                }
                return new Intl.DateTimeFormat('en-US', {
                    dateStyle: 'medium',
                    timeStyle: 'short'
                }).format(new Date(value));
            }

            function formatSourceReference(value) {
                if (!value || value === 'Not loaded') {
                    return 'Not loaded';
                }

                try {
                    const sourceUrl = new URL(value);
                    const sourceParts = sourceUrl.pathname.split('/').filter(Boolean);
                    return sourceParts[sourceParts.length - 1] || sourceUrl.hostname || 'Source reference';
                } catch {
                    const sourceWithoutQuery = String(value).split(/[?#]/)[0];
                    const sourceParts = sourceWithoutQuery.split('/').filter(Boolean);
                    return sourceParts[sourceParts.length - 1] || 'Source reference';
                }
            }

            function isStale(updatedAt) {
                if (!updatedAt) {
                    return false;
                }
                return Date.now() - new Date(updatedAt).getTime() > 5 * 60 * 1000;
            }

            function setStatus(status) {
                const safeStatus = normalizeStatus(status);
                elements.status.className = 'rounded-full px-3 py-1 text-xs font-semibold uppercase tracking-wide ' + (statusClasses[safeStatus] || statusClasses.empty);
                elements.status.textContent = safeStatus;
            }

            function normalizeStatus(status) {
                const statusMap = {
                    PENDING: 'queued',
                    PROCESSING: 'running',
                    PARTIAL: 'partial',
                    FAILED: 'failed',
                    RETRYING: 'retrying',
                    COMPLETED: 'complete'
                };
                return statusMap[status] || status || 'empty';
            }

            function resetJobDetails() {
                setStatus('empty');
                elements.jobId.textContent = 'Not loaded';
                elements.updatedAt.textContent = 'Not loaded';
                elements.source.textContent = 'Not loaded';
                elements.officialLabel.textContent = 'Official usage cost';
                elements.officialValue.textContent = 'Not loaded';
                elements.payableLabel.textContent = 'Payable prepaid debit';
                elements.payableValue.textContent = 'Not loaded';
                elements.multiplier.textContent = 'Not loaded';
                elements.retryAvailable.textContent = 'Not loaded';
                elements.retryKey.textContent = 'Not loaded';
                elements.retryError.textContent = 'None';
                elements.retryRecommendation.textContent = 'Not loaded';
                elements.result.textContent = 'No reviewed AI result is available yet.';
                elements.confidence.textContent = 'confidence unavailable';
            }

            async function readErrorMessage(response, fallback) {
                try {
                    const error = await response.json();
                    return error.message || fallback;
                } catch (parseError) {
                    return fallback;
                }
            }

            function normalizeConsoleJob(data) {
                const usage = data.usage || {};
                const reviewedResult = data.reviewedResult || {};
                const retry = data.retry || {};
                const updatedAt = data.updatedAt;
                const sourceDataUrl = data.sourceDataUrl || data.dataUrl || 'Not loaded';
                return {
                    idText: data.id || data.jobId || 'Unknown job',
                    status: normalizeStatus(data.status),
                    updatedAt,
                    updatedAtText: formatDate(updatedAt),
                    sourceReferenceText: formatSourceReference(sourceDataUrl),
                    usage: {
                        officialLabelText: usage.officialUsageCostLabel || 'Official usage cost',
                        officialValueText: formatOptionalMoney(usage.officialUsageCostCents),
                        payableLabelText: usage.payablePrepaidDebitLabel || 'Payable prepaid debit',
                        payableValueText: formatOptionalMoney(usage.payablePrepaidDebitCents),
                        multiplierText: typeof usage.prepaidMultiplier === 'number' ? String(usage.prepaidMultiplier) : 'Not loaded'
                    },
                    reviewedResult: {
                        summaryText: reviewedResult.summary || 'No reviewed AI result is available yet.',
                        confidenceText: typeof reviewedResult.confidence === 'number'
                            ? 'confidence ' + Math.round(reviewedResult.confidence * 100) + '%'
                            : 'confidence unavailable'
                    },
                    retry: {
                        availabilityText: formatRetryAvailability(retry.canRetry),
                        idempotencyKeyText: retry.idempotencyKey || 'Not available',
                        lastErrorText: retry.lastError || 'None',
                        recommendationText: retry.recommendation || defaultRetryRecommendation
                    }
                };
            }

            function renderJob(data) {
                const job = normalizeConsoleJob(data);
                setStatus(job.status);
                elements.jobId.textContent = job.idText;
                elements.updatedAt.textContent = job.updatedAtText;
                elements.source.textContent = job.sourceReferenceText;
                elements.officialLabel.textContent = job.usage.officialLabelText;
                elements.officialValue.textContent = job.usage.officialValueText;
                elements.payableLabel.textContent = job.usage.payableLabelText;
                elements.payableValue.textContent = job.usage.payableValueText;
                elements.multiplier.textContent = job.usage.multiplierText;
                elements.retryAvailable.textContent = job.retry.availabilityText;
                elements.retryKey.textContent = job.retry.idempotencyKeyText;
                elements.retryError.textContent = job.retry.lastErrorText;
                elements.retryRecommendation.textContent = job.retry.recommendationText;
                elements.result.textContent = job.reviewedResult.summaryText;
                elements.confidence.textContent = job.reviewedResult.confidenceText;

                if (isStale(job.updatedAt)) {
                    setNotice('Progress may be stale. Last update: ' + formatDate(job.updatedAt), 'warning');
                    return;
                }

                setNotice('Loaded job ' + job.idText + '.', 'success');
            }

            async function loadJob(jobId) {
                if (!jobId) {
                    setNotice('Enter an analysis job id.', 'warning');
                    return;
                }

                setNotice('Loading analysis job...', 'loading');
                try {
                    const response = await fetch('/api/analysis/' + encodeURIComponent(jobId) + '/console');
                    if (!response.ok) {
                        resetJobDetails();
                        setNotice(await readErrorMessage(response, 'Analysis job could not be loaded.'), 'error');
                        return;
                    }

                    renderJob(await response.json());
                } catch (error) {
                    resetJobDetails();
                    setNotice('Analysis job could not be loaded.', 'error');
                }
            }

            elements.loadForm.addEventListener('submit', async (event) => {
                event.preventDefault();
                await loadJob(elements.jobIdInput.value.trim());
            });

            elements.createForm.addEventListener('submit', async (event) => {
                event.preventDefault();
                setNotice('Creating analysis job...', 'loading');
                try {
                    const response = await fetch('/api/analysis', {
                        method: 'POST',
                        headers: { 'content-type': 'application/json' },
                        body: JSON.stringify({
                            userId: elements.createUserId.value.trim(),
                            dataUrl: elements.createDataUrl.value.trim() || defaultSourceDataUrl
                        })
                    });

                    if (!response.ok) {
                        setNotice(await readErrorMessage(response, 'Analysis job could not be created.'), 'error');
                        return;
                    }

                    const job = await response.json();
                    elements.jobIdInput.value = job.jobId;
                    await loadJob(job.jobId);
                } catch (error) {
                    setNotice('Analysis job could not be created.', 'error');
                }
            });
        </script>
    </body>
</html>`;
}
