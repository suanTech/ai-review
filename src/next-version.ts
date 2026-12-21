import { readFileSync } from 'node:fs';
import { nextVersion } from './version.ts';

const tags = readFileSync(0, 'utf8')
	.split('\n')
	.map((line) => line.trim())
	.filter(Boolean);
process.stdout.write(`${nextVersion(tags, new Date())}\n`);
