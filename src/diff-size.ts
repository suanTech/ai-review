import { wrapBlock } from './review.ts';

export const DEFAULT_MAX_DIFF_LINES = 1500;

export function countChangedLines(diff: string) {
	let count = 0;
	let inHunk = false;
	for (const line of diff.split('\n')) {
		if (line.startsWith('diff --git ')) {
			inHunk = false;
		} else if (line.startsWith('@@ ')) {
			inHunk = true;
		} else if (inHunk && (line.startsWith('+') || line.startsWith('-'))) {
			count += 1;
		}
	}
	return count;
}

export function parseMaxDiffLines(value: string | undefined) {
	const parsed = Number(value?.trim() || Number.NaN);
	return Number.isInteger(parsed) && parsed > 0 ? parsed : DEFAULT_MAX_DIFF_LINES;
}

export function checkDiffSize(diff: string, maxLines: number) {
	const lines = countChangedLines(diff);
	return { lines, maxLines, tooLarge: lines > maxLines };
}

const formatCount = (value: number) => value.toLocaleString('en-US');

export function tooLargeBlock(lines: number, maxLines: number) {
	return wrapBlock(
		`Skipped: this pull request is too large for AI review. It changes ${formatCount(lines)} lines and the limit is ${formatCount(maxLines)}. Split it into smaller pull requests to get a review.`
	);
}
