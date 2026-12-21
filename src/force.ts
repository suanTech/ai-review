export const FORCE_COMMAND = '/review force';

const WRITE_PERMISSIONS = new Set(['admin', 'maintain', 'write']);

export function isForceComment(eventName: string | undefined, body: string | undefined) {
	return eventName === 'issue_comment' && body?.trim() === FORCE_COMMAND;
}

export function canForce(commenter: string, repoOwner: string, permission: string | undefined) {
	return (
		commenter.toLowerCase() === repoOwner.toLowerCase() ||
		(permission !== undefined && WRITE_PERMISSIONS.has(permission))
	);
}
