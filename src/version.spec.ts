import { describe, expect, it } from 'vitest';
import { datePrefix, nextVersion } from './version';

const noon = new Date('2026-12-21T12:00:00Z');

describe('nextVersion', () => {
	it('starts at 1 on the first release of the day', () => {
		expect(nextVersion(['v1', 'v1.0.0', '2026.12.20.3'], noon)).toBe('2026.12.21.1');
	});

	it('starts at 1 with no tags at all', () => {
		expect(nextVersion([], noon)).toBe('2026.12.21.1');
	});

	it('counts the tags already made today', () => {
		expect(nextVersion(['2026.12.21.1', '2026.12.21.2', '2026.12.20.5'], noon)).toBe(
			'2026.12.21.3'
		);
	});

	it('rolls over to N=1 on a new UTC day', () => {
		const tags = ['2026.12.21.1', '2026.12.21.2'];
		expect(nextVersion(tags, new Date('2026-12-22T00:00:00Z'))).toBe('2026.12.22.1');
	});

	it('uses UTC, not local time, near midnight', () => {
		expect(datePrefix(new Date('2026-12-21T23:59:59Z'))).toBe('2026.12.21');
		expect(datePrefix(new Date('2027-01-01T00:00:00Z'))).toBe('2027.01.01');
	});

	it('does not confuse a longer date prefix', () => {
		expect(nextVersion(['2026.12.211.1'], noon)).toBe('2026.12.21.1');
	});
});
