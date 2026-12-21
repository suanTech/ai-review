export function datePrefix(now: Date) {
	const month = String(now.getUTCMonth() + 1).padStart(2, '0');
	const day = String(now.getUTCDate()).padStart(2, '0');
	return `${String(now.getUTCFullYear())}.${month}.${day}`;
}

export function nextVersion(tags: readonly string[], now: Date) {
	const prefix = `${datePrefix(now)}.`;
	const todays = tags.filter((tag) => tag.startsWith(prefix)).length;
	return `${prefix}${String(todays + 1)}`;
}
