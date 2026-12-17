import { build } from 'esbuild';

await build({
	entryPoints: ['src/post-review.ts'],
	outfile: 'dist/post-review.mjs',
	bundle: true,
	platform: 'node',
	format: 'esm',
	target: 'node24',
	legalComments: 'none'
});
