import { appendFileSync, readFileSync } from 'node:fs';
import { buildPlan, parseDiffLines, parseExistingComments, parseReview } from './review.ts';
import { gh, required, writeBodyBlock } from './gh.ts';
import {
	isApprovalDenied,
	parseApproveMinConfidence,
	parseRequestChangesOn,
	postWithFallback,
	staleReviewIds,
	type PastReview,
	type ReviewPayload
} from './verdict.ts';

function dismissStale(prPath: string, verdict: Parameters<typeof staleReviewIds>[1], sha: string) {
	const reviews = JSON.parse(
		gh(['api', '--paginate', '--slurp', `${prPath}/reviews`])
	) as PastReview[][];
	for (const id of staleReviewIds(reviews.flat(), verdict)) {
		try {
			gh(
				['api', '--method', 'PUT', `${prPath}/reviews/${String(id)}/dismissals`, '--input', '-'],
				JSON.stringify({ message: `Superseded by a newer AI review on ${sha}` })
			);
		} catch (error) {
			console.log(
				`::warning title=Stale review not dismissed::${error instanceof Error ? error.message : String(error)}`
			);
		}
	}
}

function postReview(prPath: string, payload: ReviewPayload | null) {
	if (!payload) {
		return;
	}
	const { downgraded } = postWithFallback(
		(body) =>
			gh(['api', '--method', 'POST', `${prPath}/reviews`, '--input', '-'], JSON.stringify(body)),
		payload
	);
	if (downgraded) {
		console.log(
			'::notice title=Approval not permitted::GitHub Actions cannot approve pull requests here, so the review was posted as a comment. Enable Settings, Actions, General, Workflow permissions, "Allow GitHub Actions to create and approve pull requests".'
		);
	}
}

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
		verdictOptions: {
			requestChangesOn: parseRequestChangesOn(process.env['REQUEST_CHANGES_ON']),
			approveMinConfidence: parseApproveMinConfidence(process.env['APPROVE_MIN_CONFIDENCE'])
		},
		...(Number.isInteger(maxComments) && maxComments > 0 ? { maxComments } : {})
	});

	const prPath = `repos/${repo}/pulls/${prNumber}`;
	postReview(prPath, plan.review);
	writeBodyBlock(prPath, plan.block);
	appendFileSync(required('GITHUB_OUTPUT'), `verdict=${plan.verdict}\n`);
	try {
		dismissStale(prPath, plan.verdict, headSha);
	} catch (error) {
		console.log(
			`::warning title=Stale reviews not checked::${error instanceof Error ? error.message : String(error)}`
		);
	}
	console.log(
		`Posted a ${plan.verdict} review with ${String(plan.review?.comments.length ?? 0)} inline comment(s) and updated the PR description on ${repo}#${prNumber}`
	);
}

try {
	main();
} catch (error) {
	console.error(
		`::error title=AI review not posted::${error instanceof Error ? error.message : String(error)}`
	);
	process.exit(1);
}
