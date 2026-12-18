import { z } from 'zod';

const count = z.number().nonnegative().catch(0);

const statsSchema = z.object({
	stats: z.object({
		models: z.record(
			z.string(),
			z.object({
				api: z.object({ totalRequests: count }).catch({ totalRequests: 0 }),
				tokens: z.object({
					prompt: z.number().nonnegative(),
					candidates: z.number().nonnegative(),
					cached: count,
					thoughts: count
				})
			})
		),
		tools: z.object({ totalCalls: count }).catch({ totalCalls: 0 })
	})
});

export type Usage = {
	requests: number;
	toolCalls: number;
	inputTokens: number;
	cachedTokens: number;
	outputTokens: number;
};

export type Rates = { input: number; cachedInput: number; output: number };

export const DEFAULT_RATES: Rates = { input: 3, cachedInput: 0.3, output: 15 };

export function parseUsage(text: string): Usage | null {
	let raw: unknown;
	try {
		raw = JSON.parse(text);
	} catch {
		return null;
	}
	const result = statsSchema.safeParse(raw);
	if (!result.success) {
		return null;
	}
	const models = Object.values(result.data.stats.models);
	if (models.length === 0) {
		return null;
	}
	const usage = models.reduce<Usage>(
		(sum, m) => ({
			requests: sum.requests + m.api.totalRequests,
			toolCalls: 0,
			inputTokens: sum.inputTokens + m.tokens.prompt,
			cachedTokens: sum.cachedTokens + Math.min(m.tokens.cached, m.tokens.prompt),
			outputTokens: sum.outputTokens + m.tokens.candidates + m.tokens.thoughts
		}),
		{ requests: 0, toolCalls: 0, inputTokens: 0, cachedTokens: 0, outputTokens: 0 }
	);
	return { ...usage, toolCalls: result.data.stats.tools.totalCalls };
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
		`AI review cost: ${formatCount(usage.requests)} requests`,
		`${formatCount(usage.toolCalls)} tool calls`,
		`${formatCount(usage.inputTokens)} input tokens (${formatCount(usage.cachedTokens)} cached, ${formatCount(uncached)} uncached)`,
		`${formatCount(usage.outputTokens)} output tokens`,
		`about $${estimateCost(usage, rates).toFixed(2)}`
	].join(', ');
}
