import { HttpException, HttpStatus } from '@nestjs/common';
import { AnalysisController } from '../src/analysis/analysis.controller';
import type { AnalysisService } from '../src/analysis/analysis.service';

describe('AnalysisController console contract', () => {
    it('returns the shared error shape when a console job is missing', async () => {
        const analysisService = {
            getAnalysisById: jest.fn().mockResolvedValue(null),
        } as unknown as AnalysisService;
        const controller = new AnalysisController(analysisService);

        try {
            await controller.getConsoleAnalysis('missing-job');
            throw new Error('Expected getConsoleAnalysis to throw');
        } catch (error: unknown) {
            expect(error).toBeInstanceOf(HttpException);
            const httpError = error as HttpException;
            expect(httpError.getStatus()).toBe(HttpStatus.NOT_FOUND);
            expect(httpError.getResponse()).toEqual({
                code: 'NOT_FOUND',
                message: 'Analysis job not found: missing-job',
                retryable: false,
            });
        }
    });
});
