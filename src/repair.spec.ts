import { assert, expect, it, vi } from 'vitest';
import { validateOrRepair } from './repair.ts';

const review = {
	confidence: 5,
	confidenceReason: 'Covered by tests',
	keyPoints: ['Runs CI'],
	files: [{ path: '.github/workflows/verify.yml', change: 'Checks pull requests' }],
	findings: []
};
const valid = JSON.stringify(review);
const broken = valid.replace(
	'".github/workflows/verify.yml"',
	String.raw`"/.github/workflows/verify.yml".replace(/^\//,"")`
);
const config = { model: 'gemini-test', key: 'fake-key' };
const reply = (text: string) =>
	Response.json({ candidates: [{ finishReason: 'STOP', content: { parts: [{ text }] } }] });

it('accepts a valid review without another model request', async () => {
	const send = vi.fn<typeof fetch>();
	await expect(validateOrRepair(valid, config, send)).resolves.toMatchObject(review);
	expect(send).not.toHaveBeenCalled();
});

it('repairs a JavaScript expression in the Fenceplan file path using structured JSON once', async () => {
	const send = vi.fn<typeof fetch>().mockResolvedValue(reply(valid));
	await expect(validateOrRepair(broken, config, send)).resolves.toMatchObject(review);
	expect(send).toHaveBeenCalledTimes(1);
	const [url, init] = send.mock.calls[0] ?? [];
	assert(typeof url === 'string' && typeof init?.body === 'string');
	expect(url).not.toContain(config.key);
	expect(JSON.parse(init.body) as unknown).toMatchObject({
		generationConfig: {
			responseFormat: {
				text: {
					mimeType: 'APPLICATION_JSON',
					schema: {
						type: 'object',
						required: ['confidence', 'confidenceReason', 'keyPoints', 'files', 'findings']
					}
				}
			}
		}
	});
});

it.each(['invalid', '{}', JSON.stringify({ ...review, confidence: 2 })])(
	'stops after one invalid repair of %s',
	async (text) => {
		const send = vi.fn<typeof fetch>().mockResolvedValue(reply(text));
		await expect(validateOrRepair(text, config, send)).rejects.toThrow(/still invalid/);
		expect(send).toHaveBeenCalledTimes(1);
	}
);

it.each([
	new Response('private provider message', { status: 429 }),
	Response.json({ candidates: [] }),
	Response.json({
		candidates: [{ finishReason: 'MAX_TOKENS', content: { parts: [{ text: valid }] } }]
	})
])('rejects provider failures without a further attempt', async (response) => {
	const send = vi.fn<typeof fetch>().mockResolvedValue(response);
	await expect(validateOrRepair(broken, config, send)).rejects.toThrow(/repair/i);
	expect(send).toHaveBeenCalledTimes(1);
});

it('does not fabricate a review from empty output', async () => {
	const send = vi.fn<typeof fetch>();
	await expect(validateOrRepair('  ', config, send)).rejects.toThrow(/Empty/);
	expect(send).not.toHaveBeenCalled();
});
