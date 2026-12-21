import { z } from 'zod';
import { parseReview, reviewSchema } from './review.ts';
import { parseUsage, type Usage } from './cost.ts';

function outputSchema() {
	const schema = z.toJSONSchema(reviewSchema, {
		override({ jsonSchema }) {
			delete jsonSchema.minLength;
			if (jsonSchema.exclusiveMinimum === 0) {
				delete jsonSchema.exclusiveMinimum;
				jsonSchema.minimum = 1;
			}
		}
	});
	delete schema.$schema;
	return schema;
}

const responseSchema = z.object({
	candidates: z.tuple([
		z.object({
			finishReason: z.literal('STOP'),
			content: z.object({
				parts: z.array(z.object({ text: z.string(), thought: z.boolean().optional() }))
			})
		})
	])
});
type Input = { key: string; model: string; instructions: string; prompt: string };
function requestBody(input: Input) {
	const body = JSON.stringify({
		systemInstruction: { parts: [{ text: input.instructions }] },
		contents: [{ role: 'user', parts: [{ text: input.prompt }] }],
		generationConfig: {
			candidateCount: 1,
			maxOutputTokens: 8192,
			...(/^(models\/)?gemini-4-neon(?:-|$)/.test(input.model)
				? { thinkingConfig: { thinkingLevel: 'LOW' } }
				: {}),
			responseFormat: { text: { mimeType: 'APPLICATION_JSON', schema: outputSchema() } }
		}
	});
	if (Buffer.byteLength(body) > 128 * 1024) {
		throw new Error('Review exceeds the 128 KiB request budget. Split the PR or reduce context.');
	}
	return body;
}

export async function generateReview(
	input: Input,
	report: (usage: Usage) => void,
	send: typeof fetch = fetch
) {
	const model = encodeURIComponent(input.model.replace(/^models\//, ''));
	const result = await send(
		`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
		{
			method: 'POST',
			redirect: 'error',
			signal: AbortSignal.timeout(180000),
			headers: { 'content-type': 'application/json', 'x-goog-api-key': input.key },
			body: requestBody(input)
		}
	);
	if (!result.ok) {
		throw new Error(`Gemini request failed (HTTP ${String(result.status)}). No retry.`);
	}
	const data: unknown = await result.json();
	const usage = parseUsage(data);
	if (usage) {
		report(usage);
	}
	const response = responseSchema.safeParse(data);
	if (!response.success) {
		const reason = z
			.object({
				candidates: z.array(z.object({ finishReason: z.string().regex(/^[A-Z_]{1,50}$/) }))
			})
			.safeParse(data);
		const finish = reason.data?.candidates[0]?.finishReason ?? 'NO_COMPLETE_CANDIDATE';
		throw new Error(`Gemini returned no complete review (${finish}). No retry.`);
	}
	const text = response.data.candidates[0].content.parts
		.filter((p) => !p.thought)
		.map((p) => p.text)
		.join('');
	try {
		JSON.parse(text);
		return parseReview(text);
	} catch {
		throw new Error('Gemini output failed JSON or review schema validation. No review posted.');
	}
}
