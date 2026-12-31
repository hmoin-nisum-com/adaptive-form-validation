import { describe, expect, it, vi } from 'vitest';
import { OllamaProvider, AiUnavailableError } from '../../apps/api/src/infrastructure/ai-providers/ollama.js';
const context = { fieldType: 'phone', metadata: { failureReason: 'phone', lengthBucket: '13-24', digitBucket: '8+', hasSeparators: true }, rule: { type: 'phone', required: true, format: 'e164' } };
const recommendation = { recommendationType: 'adjust_rule', fieldType: 'phone', suggestedPattern: '^\\+?[0-9 ()-]+$', reason: 'Allow common separators.', confidence: .8, riskLevel: 'medium', requiresHumanApproval: true, testCases: [] };
const response = content => ({ ok: true, json: async () => ({ message: { content } }) });
describe('local provider', () => {
  it('requests structured output and validates the response', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(response(JSON.stringify(recommendation)));
    const provider = new OllamaProvider({ fetchImpl });
    expect(await provider.analyze(context)).toEqual(recommendation);
    const body = JSON.parse(fetchImpl.mock.calls[0][1].body);
    expect(body.model).toBe('qwen3.5:4b');
    expect(body.format.type).toBe('object');
    expect(body.messages[1].content).toContain('syntheticExamples');
  });
  it('never forwards arbitrary metadata or submitted values to Ollama', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(response(JSON.stringify(recommendation)));
    const provider = new OllamaProvider({ fetchImpl });
    await provider.analyze({ ...context, value: 'private@example.com',
      metadata: { ...context.metadata, failureReason: 'private@example.com', lengthBucket: 'secret address',
        containsUnicode: 'private@example.com', country: 'private@example.com' } });
    expect(fetchImpl.mock.calls[0][1].body).not.toContain('private@example.com');
    expect(fetchImpl.mock.calls[0][1].body).not.toContain('secret address');
  });
  it('forces human approval even when the model requests otherwise', async () => {
    const provider = new OllamaProvider({ fetchImpl: async () => response(JSON.stringify({ ...recommendation, requiresHumanApproval: false })) });
    expect((await provider.analyze(context)).requiresHumanApproval).toBe(true);
  });
  it('handles malformed, invalid and mismatched model output', async () => {
    for (const output of ['not json', '{}', JSON.stringify({ ...recommendation, fieldType: 'email' })]) {
      const provider = new OllamaProvider({ fetchImpl: async () => response(output) });
      await expect(provider.analyze(context)).rejects.toBeInstanceOf(AiUnavailableError);
    }
  });
  it('handles unavailable and timed-out requests', async () => {
    for (const error of [new Error('offline'), new DOMException('timeout', 'TimeoutError')]) {
      const provider = new OllamaProvider({ fetchImpl: async () => { throw error; } });
      expect((await provider.status()).available).toBe(false);
      await expect(provider.analyze(context)).rejects.toBeInstanceOf(AiUnavailableError);
    }
  });
});
