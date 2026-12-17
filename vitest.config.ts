import { defineConfig } from 'vitest/config';

export default defineConfig({
	test: {
		environment: 'node',
		expect: { requireAssertions: true },
		include: ['src/**/*.{test,spec}.ts', 'eslint/**/*.{test,spec}.ts']
	}
});
