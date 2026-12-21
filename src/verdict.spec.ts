import { describe, expect, it } from 'vitest';
import {
	BOT_LOGIN,
	decideVerdict,
	isApprovalDenied,
	parseApproveMinConfidence,
	parseRequestChangesOn,
	postWithFallback,
	staleReviewIds,
	verdictLabel
} from './verdict';

const finding = (priority: 'P1' | 'P2' | 'P3') => ({ priority }) as never;
const options = { requestChangesOn: 'P1', approveMinConfidence: 4 } as const;

describe('decideVerdict', () => {
	it('requests changes on any P1', () => {
		expect(
			decideVerdict({ findings: [finding('P3'), finding('P1')], confidence: 5 }, options)
		).toBe('REQUEST_CHANGES');
	});

	it('only comments on P2 and P3 findings', () => {
		expect(
			decideVerdict({ findings: [finding('P2'), finding('P3')], confidence: 5 }, options)
		).toBe('COMMENT');
	});

	it('approves with no findings and enough confidence', () => {
		expect(decideVerdict({ findings: [], confidence: 4 }, options)).toBe('APPROVE');
	});

	it('comments with no findings but low confidence', () => {
		expect(decideVerdict({ findings: [], confidence: 3, gaps: ['x'] }, options)).toBe('COMMENT');
	});

	it('comments when gaps are reported even at full confidence', () => {
		expect(decideVerdict({ findings: [], confidence: 5, gaps: ['x'] }, options)).toBe('COMMENT');
	});

	it('honours a lower request_changes_on threshold', () => {
		expect(
			decideVerdict(
				{ findings: [finding('P2')], confidence: 5 },
				{ requestChangesOn: 'P2', approveMinConfidence: 4 }
			)
		).toBe('REQUEST_CHANGES');
	});

	it('honours a higher approve_min_confidence', () => {
		expect(
			decideVerdict({ findings: [], confidence: 4 }, { ...options, approveMinConfidence: 5 })
		).toBe('COMMENT');
	});
});

describe('input parsing', () => {
	it.each([
		['P2', 'P2'],
		[' p3 ', 'P3'],
		['', 'P1'],
		['bogus', 'P1'],
		[undefined, 'P1']
	])('parses request_changes_on %j', (value, expected) => {
		expect(parseRequestChangesOn(value)).toBe(expected);
	});

	it.each([
		['5', 5],
		['', 4],
		['0', 4],
		['6', 4],
		['x', 4]
	])('parses approve_min_confidence %j', (value, expected) => {
		expect(parseApproveMinConfidence(value)).toBe(expected);
	});
});

describe('verdictLabel', () => {
	it('names each verdict', () => {
		expect(verdictLabel('APPROVE')).toBe('Approve');
		expect(verdictLabel('REQUEST_CHANGES')).toBe('Changes requested');
		expect(verdictLabel('COMMENT')).toBe('Comment');
	});
});

describe('isApprovalDenied', () => {
	it('recognises a 422 and the Actions message', () => {
		expect(isApprovalDenied('gh api failed: HTTP 422: Unprocessable')).toBe(true);
		expect(isApprovalDenied('GitHub Actions is not permitted to approve pull requests.')).toBe(
			true
		);
	});

	it('ignores other failures', () => {
		expect(isApprovalDenied('HTTP 500: boom')).toBe(false);
		expect(isApprovalDenied('HTTP 403: forbidden')).toBe(false);
	});
});

describe('staleReviewIds', () => {
	const reviews = [
		{ id: 1, state: 'CHANGES_REQUESTED', user: { login: BOT_LOGIN, type: 'Bot' } },
		{ id: 2, state: 'CHANGES_REQUESTED', user: { login: 'alice', type: 'User' } },
		{ id: 3, state: 'COMMENTED', user: { login: BOT_LOGIN, type: 'Bot' } },
		{ id: 4, state: 'CHANGES_REQUESTED', user: { login: 'alice[bot]', type: 'Bot' } },
		{ id: 5, state: 'CHANGES_REQUESTED', user: null }
	];

	it('dismisses only the bot own requests for changes', () => {
		expect(staleReviewIds(reviews, 'APPROVE')).toStrictEqual([1]);
		expect(staleReviewIds(reviews, 'COMMENT')).toStrictEqual([1]);
	});

	it('dismisses nothing when the new verdict still requests changes', () => {
		expect(staleReviewIds(reviews, 'REQUEST_CHANGES')).toStrictEqual([]);
	});
});

describe('postWithFallback', () => {
	const approve = { event: 'APPROVE', comments: [{}], body: 'x' };
	const denied = () => {
		throw new Error(
			'gh api failed: HTTP 422: GitHub Actions is not permitted to approve pull requests.'
		);
	};

	it('posts once when it works', () => {
		const sent: string[] = [];
		const result = postWithFallback((p) => sent.push(p.event), approve);
		expect(sent).toStrictEqual(['APPROVE']);
		expect(result.downgraded).toBe(false);
	});

	it('falls back to a comment with an empty body when approval is denied', () => {
		const sent: { event: string; body: string }[] = [];
		const result = postWithFallback((p) => {
			if (p.event === 'APPROVE') {
				denied();
			}
			sent.push(p);
		}, approve);
		expect(sent).toStrictEqual([{ event: 'COMMENT', comments: [{}], body: '' }]);
		expect(result.downgraded).toBe(true);
	});

	it('posts nothing more when an approval without comments is denied', () => {
		const sent: string[] = [];
		const result = postWithFallback(
			(p) => {
				sent.push(p.event);
				denied();
			},
			{ ...approve, comments: [] }
		);
		expect(sent).toStrictEqual(['APPROVE']);
		expect(result.downgraded).toBe(true);
	});

	it('rethrows other failures and failures of other events', () => {
		expect(() =>
			postWithFallback(() => {
				throw new Error('HTTP 500');
			}, approve)
		).toThrow('HTTP 500');
		expect(() => postWithFallback(denied, { ...approve, event: 'REQUEST_CHANGES' })).toThrow('422');
	});
});
