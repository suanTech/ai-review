import { z } from 'zod';

const usageSchema = z.object({
	usageMetadata: z.object({
		promptTokenCount: z.number().nonnegative(),
		cachedContentTokenCount: z.number().nonnegative().default(0),
		candidatesTokenCount: z.number().nonnegative().default(0),
		thoughtsTokenCount: z.number().nonnegative().default(0)
	})
});

export type Usage = { inputTokens: number; cachedTokens: number; outputTokens: number };

export type Rates = { input: number; cachedInput: number; output: number };

export const DEFAULT_RATES: Rates = { input: 3, cachedInput: 0.3, output: 15 };

export function parseUsage(data: unknown): Usage | null {
	const result = usageSchema.safeParse(data);
	if (!result.success) {
		return null;
	}
	const m = result.data.usageMetadata;
	return {
		inputTokens: m.promptTokenCount,
		cachedTokens: Math.min(m.promptTokenCount, m.cachedContentTokenCount),
		outputTokens: m.candidatesTokenCount + m.thoughtsTokenCount
	};
}

export function parseRate(value: string | undefined, fallback: number) {
	const parsed = Number(value?.trim() || Number.NaN);
	return Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback;
}

export function estimateCost(usage: Usage, rates: Rates) {
	const uncached = usage.inputTokens - usage.cachedTokens;
	return (
		(uncached * rates.input +
			usage.cachedTokens * rates.cachedInput +
			usage.outputTokens * rates.output) /
		1_000_000
	);
}

const formatCount = (value: number) => value.toLocaleString('en-US');

export function costLine(usage: Usage, rates: Rates) {
	const uncached = usage.inputTokens - usage.cachedTokens;
	return [
		'AI review cost: 1 request',
		`${formatCount(usage.inputTokens)} input tokens (${formatCount(usage.cachedTokens)} cached, ${formatCount(uncached)} uncached)`,
		`${formatCount(usage.outputTokens)} output tokens`,
		`about $${estimateCost(usage, rates).toFixed(2)}`
	].join(', ');
}
