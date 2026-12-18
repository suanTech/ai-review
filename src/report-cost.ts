import { appendFileSync, readFileSync } from 'node:fs';
import { DEFAULT_RATES, costLine, parseRate, parseUsage } from './cost.ts';

function main() {
	const statsFile = process.env['STATS_FILE'];
	if (!statsFile) {
		return;
	}
	const usage = parseUsage(readFileSync(statsFile, 'utf8'));
	if (!usage) {
		return;
	}
	const line = costLine(usage, {
		input: parseRate(process.env['INPUT_COST_PER_MILLION'], DEFAULT_RATES.input),
		cachedInput: parseRate(process.env['CACHED_INPUT_COST_PER_MILLION'], DEFAULT_RATES.cachedInput),
		output: parseRate(process.env['OUTPUT_COST_PER_MILLION'], DEFAULT_RATES.output)
	});
	console.log(line);
	const summary = process.env['GITHUB_STEP_SUMMARY'];
	if (summary) {
		appendFileSync(summary, `${line}\n`);
	}
}

try {
	main();
} catch {
	process.exitCode = 0;
}
