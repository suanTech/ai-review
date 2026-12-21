import { assert, expect, it, vi } from 'vitest';
import { generateReview } from './gemini.ts';

const input = {
	model: 'gemini-4-neon',
	key: 'fake-key',
	instructions: 'Review this change',
	prompt: 'diff --git a/example b/example'
};
const valid = {
	confidence: 5,
	confidenceReason: 'Tested',
	keyPoints: ['Adds checks'],
	files: [],
	findings: []
};
function reply(text: string, finishReason = 'STOP') {
	return Response.json({
		usageMetadata: {
			promptTokenCount: 42,
			candidatesTokenCount: 15,
			thoughtsTokenCount: 7,
			cachedContentTokenCount: 8
		},
		candidates: [
			{ finishReason, content: { parts: [{ thought: true, text: 'hidden' }, { text }] } }
		]
	});
}
it('makes one schema-constrained request without tools and counts thought tokens', async () => {
	const send = vi.fn<typeof fetch>().mockResolvedValue(reply(JSON.stringify(valid)));
	const usage = vi.fn();
	await expect(generateReview(input, usage, send)).resolves.toMatchObject(valid);
	expect(send).toHaveBeenCalledTimes(1);
	const [url, init] = send.mock.calls[0] ?? [];
	assert(typeof url === 'string' && typeof init?.body === 'string');
	expect(url).toBe(
		'https://generativelanguage.googleapis.com/v1beta/models/gemini-4-neon:generateContent'
	);
	const body: unknown = JSON.parse(init.body);
	expect(body).not.toHaveProperty('tools');
	expect(body).toMatchObject({
		generationConfig: {
			maxOutputTokens: 8192,
			thinkingConfig: { thinkingLevel: 'LOW' },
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
	expect(usage).toHaveBeenCalledWith({ inputTokens: 42, cachedTokens: 8, outputTokens: 22 });
});
it('limits the serialized request in bytes before sending', async () => {
	const send = vi.fn<typeof fetch>();
	await expect(
		generateReview({ ...input, prompt: '🌏'.repeat(32768) }, vi.fn(), send)
	).rejects.toThrow(/128 KiB/);
	expect(send).not.toHaveBeenCalled();
});
it.each([
	reply('{"path":"a".replace("a","b")}'),
	reply('{}'),
	reply(JSON.stringify({ ...valid, confidence: 3 })),
	reply(JSON.stringify(valid), 'MAX_TOKENS'),
	Response.json({ candidates: [] }),
	new Response('private error', { status: 429 })
])('fails closed without a retry', async (response) => {
	const send = vi.fn<typeof fetch>().mockResolvedValue(response);
	await expect(generateReview(input, vi.fn(), send)).rejects.toThrow(/Gemini/);
	expect(send).toHaveBeenCalledTimes(1);
});

it('reports a truncated response and still accounts for the request', async () => {
	const send = vi.fn<typeof fetch>().mockResolvedValue(reply('{}', 'MAX_TOKENS'));
	const usage = vi.fn();
	await expect(generateReview(input, usage, send)).rejects.toThrow(/MAX_TOKENS/);
	expect(usage).toHaveBeenCalledTimes(1);
	expect(send).toHaveBeenCalledTimes(1);
});
