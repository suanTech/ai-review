import { validateOrRepair, outputSchema } from './repair.ts';
import { reportUsage } from './usage.ts';
import { readFileSync, writeFileSync } from 'node:fs';
import { buildPlan, parseDiffLines, parseExistingComments, parseReview } from './review.ts';
import { gh, required, writeBodyBlock } from './gh.ts';

function main() {
	const reviewFile = required('REVIEW_FILE');
	const diffFile = required('DIFF_FILE');
	const existingFile = required('EXISTING_FILE');
	const repo = required('GITHUB_REPOSITORY');
	const prNumber = required('PR_NUMBER');
	const headSha = required('HEAD_SHA');
	const maxComments = Number(process.env['MAX_COMMENTS'] ?? '');

	const review = parseReview(readFileSync(reviewFile, 'utf8'));
	const plan = buildPlan(review, parseDiffLines(readFileSync(diffFile, 'utf8')), {
		headSha,
		existing: parseExistingComments(readFileSync(existingFile, 'utf8')),
		...(Number.isInteger(maxComments) && maxComments > 0 ? { maxComments } : {})
	});

	const prPath = `repos/${repo}/pulls/${prNumber}`;
	if (plan.review) {
		gh(
			['api', '--method', 'POST', `${prPath}/reviews`, '--input', '-'],
			JSON.stringify(plan.review)
		);
	}
	writeBodyBlock(prPath, plan.block);
	console.log(
		`Posted ${String(plan.review?.comments.length ?? 0)} inline comment(s) and updated the PR description on ${repo}#${prNumber}`
	);
}

try {
	if (process.argv[2] === '--schema') {
		console.log(JSON.stringify(outputSchema()));
	} else if (process.argv[2] === '--validate') {
		const review = await validateOrRepair(process.env['GEMINI_RESPONSE'] ?? '', {
			model: required('GEMINI_MODEL'),
			key: required('GEMINI_API_KEY'),
			onUsage(inputTokens, outputTokens) {
				reportUsage(
					{ requests: 1, toolCalls: 0, cachedTokens: 0, inputTokens, outputTokens },
					'Repair'
				);
			}
		});
		writeFileSync(required('REVIEW_FILE'), JSON.stringify(review));
	} else {
		main();
	}
} catch (error) {
	console.error(
		`::error title=AI review not posted::${error instanceof Error ? error.message : String(error)}`
	);
	process.exit(1);
}
