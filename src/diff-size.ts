import { posix } from 'node:path';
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

export function parseGlobs(value: string | undefined) {
	return (value ?? '')
		.split('\n')
		.map((glob) => glob.trim())
		.filter((glob) => glob !== '');
}

export function dropExcludedFiles(diff: string, globs: string[]) {
	if (globs.length === 0) {
		return diff;
	}
	const sections = diff.split(/^(?=diff --git )/m);
	return sections
		.filter((section) => {
			const path = /^diff --git a\/.+ b\/(.+)$/m.exec(section)?.[1];
			return path === undefined || !globs.some((glob) => posix.matchesGlob(path, glob));
		})
		.join('');
}

export function parseMaxDiffLines(value: string | undefined) {
	const parsed = Number(value?.trim() || Number.NaN);
	return Number.isInteger(parsed) && parsed > 0 ? parsed : DEFAULT_MAX_DIFF_LINES;
}

export function checkDiffSize(diff: string, maxLines: number, countExclude: string[] = []) {
	const total = countChangedLines(diff);
	const lines = countChangedLines(dropExcludedFiles(diff, countExclude));
	return { lines, total, maxLines, tooLarge: lines > maxLines };
}

const formatCount = (value: number) => value.toLocaleString('en-US');

export function tooLargeBlock(lines: number, total: number, maxLines: number) {
	return wrapBlock(
		`Skipped: this pull request is too large for AI review. It changes ${formatCount(lines)} lines of code (${formatCount(total)} in total, including tests, fixtures and generated files) and the limit is ${formatCount(maxLines)}. Split it into smaller pull requests to get a review, or ask the repository owner to comment \`/review force\`.`
	);
}
