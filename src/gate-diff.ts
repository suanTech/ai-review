import { appendFileSync, readFileSync } from 'node:fs';
import { checkDiffSize, parseGlobs, parseMaxDiffLines, tooLargeBlock } from './diff-size.ts';
import { canForce, isForceComment } from './force.ts';
import { gh, required, writeBodyBlock } from './gh.ts';

function forceAllowed() {
	if (!isForceComment(process.env['EVENT_NAME'], process.env['COMMENT_BODY'])) {
		return false;
	}
	const commenter = required('COMMENT_USER');
	const repo = required('GITHUB_REPOSITORY');
	let permission: string | undefined;
	try {
		permission = gh([
			'api',
			`repos/${repo}/collaborators/${commenter}/permission`,
			'--jq',
			'.permission'
		]).trim();
	} catch {
		permission = undefined;
	}
	return canForce(commenter, required('REPO_OWNER'), permission);
}

function main() {
	const diff = readFileSync(required('DIFF_FILE'), 'utf8');
	const { lines, total, maxLines, tooLarge } = checkDiffSize(
		diff,
		parseMaxDiffLines(process.env['MAX_DIFF_LINES']),
		parseGlobs(process.env['COUNT_EXCLUDE'])
	);
	const summary = `${String(lines)} counted lines (${String(total)} in total)`;
	if (tooLarge && forceAllowed()) {
		appendFileSync(required('GITHUB_OUTPUT'), 'too_large=false\n');
		console.log(
			`::notice title=Size limit bypassed::/review force skipped the size gate. The diff has ${summary}, over the limit of ${String(maxLines)}.`
		);
		return;
	}
	appendFileSync(required('GITHUB_OUTPUT'), `too_large=${String(tooLarge)}\n`);
	if (!tooLarge) {
		console.log(`Diff has ${summary} (limit ${String(maxLines)}).`);
		return;
	}
	const repo = required('GITHUB_REPOSITORY');
	const prNumber = required('PR_NUMBER');
	if (process.env['DRY_RUN'] !== 'true') {
		writeBodyBlock(`repos/${repo}/pulls/${prNumber}`, tooLargeBlock(lines, total, maxLines));
	}
	console.log(
		`::notice title=Review skipped::The diff has ${summary}, over the limit of ${String(maxLines)}.`
	);
}

try {
	main();
} catch (error) {
	console.error(
		`::error title=Diff size check failed::${error instanceof Error ? error.message : String(error)}`
	);
	process.exit(1);
}
