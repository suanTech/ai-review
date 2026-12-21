import { describe, expect, it } from 'vitest';
import { DEFAULT_RATES, costLine, estimateCost, parseRate, parseUsage, type Usage } from './cost';

const usage: Usage = { inputTokens: 1_000_000, cachedTokens: 800_000, outputTokens: 30_000 };

it('caps cached tokens and defaults absent counts', () => {
	expect(
		parseUsage({ usageMetadata: { promptTokenCount: 100, cachedContentTokenCount: 500 } })
	).toStrictEqual({ inputTokens: 100, cachedTokens: 100, outputTokens: 0 });
	expect(parseUsage({})).toBeNull();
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
			'AI review cost: 1 request, 1,000,000 input tokens (800,000 cached, 200,000 uncached), 30,000 output tokens, about $1.29'
		);
	});
});
