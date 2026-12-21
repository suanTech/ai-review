import { describe, expect, it } from 'vitest';
import {
	DEFAULT_MAX_DIFF_LINES,
	checkDiffSize,
	countChangedLines,
	dropExcludedFiles,
	parseGlobs,
	parseMaxDiffLines,
	tooLargeBlock
} from './diff-size';
import { BLOCK_END, BLOCK_START, replaceBlock } from './review';

const diff = [
	'diff --git a/src/a.ts b/src/a.ts',
	'index 111..222 100644',
	'--- a/src/a.ts',
	'+++ b/src/a.ts',
	'@@ -1,3 +1,4 @@ function x() {',
	' context',
	'-removed',
	'+added one',
	'+added two',
	' tail',
	'\\ No newline at end of file',
	'diff --git a/gone.ts b/gone.ts',
	'deleted file mode 100644',
	'--- a/gone.ts',
	'+++ /dev/null',
	'@@ -1,2 +0,0 @@',
	'-a',
	'--- b',
	'diff --git a/src/new.ts b/src/new.ts',
	'new file mode 100644',
	'--- /dev/null',
	'+++ b/src/new.ts',
	'@@ -0,0 +1,2 @@',
	'+one',
	'+++two',
	''
].join('\n');

describe('countChangedLines', () => {
	it('counts added and removed lines across files', () => {
		expect(countChangedLines(diff)).toBe(7);
	});

	it('ignores file headers, context lines and no-newline markers', () => {
		const quiet = [
			'diff --git a/a.ts b/a.ts',
			'--- a/a.ts',
			'+++ b/a.ts',
			'@@ -1,2 +1,2 @@',
			' same',
			'\\ No newline at end of file',
			'diff --git a/b.ts b/b.ts',
			'--- a/b.ts',
			'+++ b/b.ts',
			''
		].join('\n');
		expect(countChangedLines(quiet)).toBe(0);
	});

	it('counts removed and added lines that look like file headers inside a hunk', () => {
		expect(countChangedLines('@@ -1 +1 @@\n--- old\n+++ new\n')).toBe(2);
	});

	it('returns zero for an empty diff', () => {
		expect(countChangedLines('')).toBe(0);
	});
});

describe('parseMaxDiffLines', () => {
	it('reads a positive integer', () => {
		expect(parseMaxDiffLines(' 200 ')).toBe(200);
	});

	it.each([undefined, '', 'abc', '0', '-5', '12.5'])(
		'falls back to the default for %j',
		(value) => {
			expect(parseMaxDiffLines(value)).toBe(DEFAULT_MAX_DIFF_LINES);
		}
	);

	it('defaults to 1500', () => {
		expect(DEFAULT_MAX_DIFF_LINES).toBe(1500);
	});
});

describe('parseGlobs', () => {
	it('splits lines, trims and drops blanks', () => {
		expect(parseGlobs(' **/*.lock \r\n\n**/dist/**\n')).toStrictEqual(['**/*.lock', '**/dist/**']);
	});

	it('returns nothing for undefined', () => {
		expect(parseGlobs(undefined)).toStrictEqual([]);
	});
});

describe('dropExcludedFiles', () => {
	const multi = [
		'diff --git a/src/a.ts b/src/a.ts',
		'@@ -1 +1 @@',
		'-a',
		'+b',
		'diff --git a/src/a.spec.ts b/src/a.spec.ts',
		'@@ -1 +1 @@',
		'-a',
		'+b',
		'diff --git a/pnpm-lock.yaml b/pnpm-lock.yaml',
		'@@ -1 +1 @@',
		'-a',
		'+b',
		'diff --git a/src/__tests__/x.ts b/src/__tests__/x.ts',
		'@@ -1 +1 @@',
		'-a',
		'+b',
		''
	].join('\n');

	it('keeps everything without globs', () => {
		expect(dropExcludedFiles(multi, [])).toBe(multi);
	});

	it('drops matching files at any depth, including the repository root', () => {
		const kept = dropExcludedFiles(multi, ['**/*.spec.*', '**/pnpm-lock.yaml', '**/__tests__/**']);
		expect(kept).toBe(multi.split('diff --git a/src/a.spec.ts')[0]);
		expect(countChangedLines(kept)).toBe(2);
	});

	it('leaves non-matching files alone', () => {
		expect(dropExcludedFiles(multi, ['**/*.snap'])).toBe(multi);
	});
});

describe('checkDiffSize', () => {
	it('passes a diff at the limit', () => {
		expect(checkDiffSize(diff, 7)).toStrictEqual({
			lines: 7,
			total: 7,
			maxLines: 7,
			tooLarge: false
		});
	});

	it('flags a diff over the limit', () => {
		expect(checkDiffSize(diff, 6)).toStrictEqual({
			lines: 7,
			total: 7,
			maxLines: 6,
			tooLarge: true
		});
	});

	it('counts only code against the limit but reports the total', () => {
		expect(checkDiffSize(diff, 3, ['**/new.ts', '**/gone.ts'])).toStrictEqual({
			lines: 3,
			total: 7,
			maxLines: 3,
			tooLarge: false
		});
	});

	it('flags a diff whose code alone is over the limit', () => {
		expect(checkDiffSize(diff, 2, ['**/new.ts']).tooLarge).toBe(true);
	});
});

describe('tooLargeBlock', () => {
	const block = tooLargeBlock(2345, 5000, 1500);

	it('wraps the message in the review markers with the heading', () => {
		expect(block.startsWith(`${BLOCK_START}\n### AI review\n\n`)).toBe(true);
		expect(block.endsWith(`\n${BLOCK_END}`)).toBe(true);
	});

	it('states the line count and the limit', () => {
		expect(block).toContain('too large for AI review');
		expect(block).toContain('2,345 lines of code');
		expect(block).toContain('5,000 in total');
		expect(block).toContain('the limit is 1,500');
	});

	it('replaces an earlier review block in the body', () => {
		const body = `Intro\n\n${BLOCK_START}\nold review\n${BLOCK_END}\n\nOutro`;
		expect(replaceBlock(body, block)).toBe(`Intro\n\n${block}\n\nOutro`);
	});
});
