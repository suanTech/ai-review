import { appendFileSync, readFileSync } from 'node:fs';
import { checkDiffSize, parseMaxDiffLines, tooLargeBlock } from './diff-size.ts';
import { required, writeBodyBlock } from './gh.ts';

function main() {
	const diff = readFileSync(required('DIFF_FILE'), 'utf8');
	const { lines, maxLines, tooLarge } = checkDiffSize(
		diff,
		parseMaxDiffLines(process.env['MAX_DIFF_LINES'])
	);
	appendFileSync(required('GITHUB_OUTPUT'), `too_large=${String(tooLarge)}\n`);
	if (!tooLarge) {
		console.log(`Diff has ${String(lines)} changed lines (limit ${String(maxLines)}).`);
		return;
	}
	const repo = required('GITHUB_REPOSITORY');
	const prNumber = required('PR_NUMBER');
	writeBodyBlock(`repos/${repo}/pulls/${prNumber}`, tooLargeBlock(lines, maxLines));
	console.log(
		`::notice title=Review skipped::The diff has ${String(lines)} changed lines, over the limit of ${String(maxLines)}.`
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
