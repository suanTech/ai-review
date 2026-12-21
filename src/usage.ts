import { appendFileSync } from 'node:fs';
import { DEFAULT_RATES, costLine, parseRate, type Usage } from './cost.ts';

export function reportUsage(usage: Usage, label = '') {
	const line =
		(label ? `${label} — ` : '') +
		costLine(usage, {
			input: parseRate(process.env['INPUT_COST_PER_MILLION'], DEFAULT_RATES.input),
			cachedInput: parseRate(
				process.env['CACHED_INPUT_COST_PER_MILLION'],
				DEFAULT_RATES.cachedInput
			),
			output: parseRate(process.env['OUTPUT_COST_PER_MILLION'], DEFAULT_RATES.output)
		});
	process.stdout.write(`${line}\n`);
	const summary = process.env['GITHUB_STEP_SUMMARY'];
	if (summary) {
		appendFileSync(summary, `${line}\n`);
	}
}
