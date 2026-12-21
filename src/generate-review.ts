import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DEFAULT_RATES, costLine, parseRate, type Usage } from './cost.ts';
import { generateReview } from './gemini.ts';
import { required } from './gh.ts';

function report(usage: Usage) {
	const line = costLine(usage, {
		input: parseRate(process.env['INPUT_COST_PER_MILLION'], DEFAULT_RATES.input),
		cachedInput: parseRate(process.env['CACHED_INPUT_COST_PER_MILLION'], DEFAULT_RATES.cachedInput),
		output: parseRate(process.env['OUTPUT_COST_PER_MILLION'], DEFAULT_RATES.output)
	});
	process.stdout.write(`${line}\n`);
	const summary = process.env['GITHUB_STEP_SUMMARY'];
	if (summary) {
		appendFileSync(summary, `${line}\n`);
	}
}

try {
	const review = await generateReview(
		{
			key: required('GEMINI_API_KEY'),
			model: required('GEMINI_MODEL'),
			instructions: readFileSync(join(required('ACTION_PATH'), 'review-instructions.md'), 'utf8'),
			prompt: readFileSync(required('PROMPT_FILE'), 'utf8')
		},
		report
	);
	writeFileSync(required('REVIEW_FILE'), JSON.stringify(review), { flag: 'wx', mode: 0o600 });
	process.stdout.write('Structured review validated.\n');
} catch (error) {
	process.stderr.write(
		`::error title=Review generation failed::${error instanceof Error ? error.message : 'Unknown error'}\n`
	);
	process.exitCode = 1;
}
