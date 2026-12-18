import { describe, expect, it } from 'vitest';
import { DEFAULT_RATES, costLine, estimateCost, parseRate, parseUsage, type Usage } from './cost';

const output = (models: Record<string, unknown>, tools: unknown = { totalCalls: 25 }) =>
	JSON.stringify({ response: '{}', stats: { models, tools } });

const model = (tokens: Record<string, number>, totalRequests = 10) => ({
	api: { totalRequests, totalErrors: 0, totalLatencyMs: 1000 },
	tokens: { total: 0, tool: 0, ...tokens }
});

const usage: Usage = {
	requests: 12,
	toolCalls: 25,
	inputTokens: 1_000_000,
	cachedTokens: 800_000,
	outputTokens: 30_000
};

describe('parseUsage', () => {
	it('reads requests, tool calls and tokens', () => {
		const text = output({
			'gemini-4-neon': model(
				{ prompt: 1_000_000, cached: 800_000, candidates: 20_000, thoughts: 10_000 },
				12
			)
		});
		expect(parseUsage(text)).toStrictEqual(usage);
	});

	it('sums every model in the stats', () => {
		const text = output({
			'gemini-4-neon': model(
				{ prompt: 900_000, cached: 800_000, candidates: 20_000, thoughts: 10_000 },
				10
			),
			'gemini-4-lite': model({ prompt: 100_000, cached: 0, candidates: 0, thoughts: 0 }, 2)
		});
		expect(parseUsage(text)).toStrictEqual(usage);
	});

	it('treats missing cached, thoughts, requests and tool counts as zero', () => {
		const text = JSON.stringify({
			stats: { models: { m: { tokens: { prompt: 100, candidates: 5 } } } }
		});
		expect(parseUsage(text)).toStrictEqual({
			requests: 0,
			toolCalls: 0,
			inputTokens: 100,
			cachedTokens: 0,
			outputTokens: 5
		});
	});

	it('never counts more cached tokens than prompt tokens', () => {
		const text = output({ m: model({ prompt: 100, cached: 500, candidates: 0, thoughts: 0 }) });
		expect(parseUsage(text)?.cachedTokens).toBe(100);
	});

	it.each([
		['text that is not JSON', 'Gemini failed'],
		['JSON without stats', JSON.stringify({ response: '{}' })],
		['stats with no models', output({})],
		['a model without token counts', output({ m: { api: { totalRequests: 1 } } })]
	])('returns null for %s', (_, text) => {
		expect(parseUsage(text)).toBeNull();
	});
});

describe('estimateCost', () => {
	it('prices uncached input, cached input and output separately', () => {
		expect(estimateCost(usage, DEFAULT_RATES)).toBeCloseTo(0.6 + 0.24 + 0.45, 10);
	});

	it('uses the rates it is given', () => {
		expect(estimateCost(usage, { input: 1, cachedInput: 0, output: 2 })).toBeCloseTo(0.26, 10);
	});

	it('is zero with no tokens', () => {
		expect(
			estimateCost({ ...usage, inputTokens: 0, cachedTokens: 0, outputTokens: 0 }, DEFAULT_RATES)
		).toBe(0);
	});
});

describe('parseRate', () => {
	it('reads a decimal rate', () => {
		expect(parseRate(' 0.30 ', 9)).toBe(0.3);
	});

	it('accepts zero', () => {
		expect(parseRate('0', 9)).toBe(0);
	});

	it.each([undefined, '', 'free', '-1'])('falls back for %j', (value) => {
		expect(parseRate(value, 9)).toBe(9);
	});
});

describe('costLine', () => {
	it('summarises usage and the estimated cost on one line', () => {
		expect(costLine(usage, DEFAULT_RATES)).toBe(
			'AI review cost: 12 requests, 25 tool calls, 1,000,000 input tokens (800,000 cached, 200,000 uncached), 30,000 output tokens, about $1.29'
		);
	});
});
