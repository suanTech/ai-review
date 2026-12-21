import { readFileSync } from 'node:fs';
import { parseUsage } from './cost.ts';
import { reportUsage } from './usage.ts';

function main() {
	const statsFile = process.env['STATS_FILE'];
	if (!statsFile) {
		return;
	}
	const usage = parseUsage(readFileSync(statsFile, 'utf8'));
	if (!usage) {
		return;
	}
	reportUsage(usage);
}

try {
	main();
} catch {
	process.exitCode = 0;
}
