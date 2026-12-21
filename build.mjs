import { build } from 'esbuild';

await build({
	entryPoints: ['src/post-review.ts', 'src/gate-diff.ts', 'src/generate-review.ts'],
	outdir: 'dist',
	outExtension: { '.js': '.mjs' },
	bundle: true,
	platform: 'node',
	format: 'esm',
	target: 'node24',
	legalComments: 'none'
});
