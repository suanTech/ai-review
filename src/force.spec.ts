import { describe, expect, it } from 'vitest';
import { FORCE_COMMAND, canForce, isForceComment } from './force';

describe('isForceComment', () => {
	it('accepts the exact command on a comment event, ignoring surrounding whitespace', () => {
		expect(isForceComment('issue_comment', '  /review force\n')).toBe(true);
	});

	it.each(['/review', '/review force please', '/review  force', '/Review force', '', undefined])(
		'rejects the body %j',
		(body) => {
			expect(isForceComment('issue_comment', body)).toBe(false);
		}
	);

	it.each(['pull_request', 'push', undefined])('rejects the event %j', (event) => {
		expect(isForceComment(event, FORCE_COMMAND)).toBe(false);
	});
});

describe('canForce', () => {
	it('allows the repository owner without a permission lookup', () => {
		expect(canForce('Suan', 'suan', undefined)).toBe(true);
	});

	it.each(['admin', 'maintain', 'write'])('allows %s access', (permission) => {
		expect(canForce('helper', 'suan', permission)).toBe(true);
	});

	it.each(['triage', 'read', 'none', '', undefined])('rejects %j access', (permission) => {
		expect(canForce('helper', 'suan', permission)).toBe(false);
	});
});
