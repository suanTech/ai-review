import { spawnSync } from 'node:child_process';
import { replaceBlock } from './review.ts';

export function required(name: string) {
	const value = process.env[name];
	if (!value) {
		throw new Error(`${name} is not set`);
	}
	return value;
}

export function gh(args: string[], input?: string) {
	const result = spawnSync('gh', args, { input, encoding: 'utf8' });
	if (result.error) {
		throw result.error;
	}
	if (result.status !== 0) {
		throw new Error(
			`gh ${args.slice(0, 3).join(' ')} failed (exit ${String(result.status)}): ${result.stderr}${result.stdout}`
		);
	}
	return result.stdout;
}

export function writeBodyBlock(prPath: string, block: string) {
	const current = JSON.parse(gh(['api', prPath])) as { body: string | null };
	const body = replaceBlock(current.body ?? '', block);
	gh(['api', '--method', 'PATCH', prPath, '--input', '-'], JSON.stringify({ body }));
}
