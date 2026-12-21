import type { Review } from './review.ts';

export type Verdict = 'APPROVE' | 'REQUEST_CHANGES' | 'COMMENT';

export const BOT_LOGIN = 'github-actions[bot]';
export const DEFAULT_APPROVE_MIN_CONFIDENCE = 4;

const RANKED = ['P1', 'P2', 'P3'] as const;
type Priority = (typeof RANKED)[number];

export function parseRequestChangesOn(value: string | undefined): Priority {
	const trimmed = value?.trim().toUpperCase();
	return RANKED.find((priority) => priority === trimmed) ?? 'P1';
}

export function parseApproveMinConfidence(value: string | undefined) {
	const parsed = Number(value?.trim() || Number.NaN);
	return Number.isInteger(parsed) && parsed >= 1 && parsed <= 5
		? parsed
		: DEFAULT_APPROVE_MIN_CONFIDENCE;
}

export function decideVerdict(
	review: Pick<Review, 'findings' | 'confidence' | 'gaps'>,
	options: { requestChangesOn: Priority; approveMinConfidence: number }
): Verdict {
	const cutoff = RANKED.indexOf(options.requestChangesOn);
	if (review.findings.some((f) => RANKED.indexOf(f.priority) <= cutoff)) {
		return 'REQUEST_CHANGES';
	}
	if (
		review.findings.length === 0 &&
		(review.gaps?.length ?? 0) === 0 &&
		review.confidence >= options.approveMinConfidence
	) {
		return 'APPROVE';
	}
	return 'COMMENT';
}

export function verdictLabel(verdict: Verdict) {
	switch (verdict) {
		case 'APPROVE':
			return 'Approve';
		case 'REQUEST_CHANGES':
			return 'Changes requested';
		case 'COMMENT':
			return 'Comment';
	}
}

export function isApprovalDenied(message: string) {
	return /not permitted to approve|HTTP 422/i.test(message);
}

export type PastReview = {
	id: number;
	state: string;
	user: { login: string; type: string } | null;
};

export function staleReviewIds(reviews: PastReview[], verdict: Verdict, botLogin = BOT_LOGIN) {
	if (verdict === 'REQUEST_CHANGES') {
		return [];
	}
	return reviews
		.filter(
			(r) => r.state === 'CHANGES_REQUESTED' && r.user?.login === botLogin && r.user.type === 'Bot'
		)
		.map((r) => r.id);
}

export type ReviewPayload = { event: string; comments: unknown[]; body: string };

export function postWithFallback(post: (payload: ReviewPayload) => void, payload: ReviewPayload) {
	try {
		post(payload);
		return { downgraded: false };
	} catch (error) {
		const message = error instanceof Error ? error.message : String(error);
		if (payload.event !== 'APPROVE' || !isApprovalDenied(message)) {
			throw error;
		}
		if (payload.comments.length > 0) {
			post({ ...payload, event: 'COMMENT', body: '' });
		}
		return { downgraded: true };
	}
}
