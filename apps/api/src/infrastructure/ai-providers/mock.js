import { AiUnavailableError } from './ollama.js';
export class MockAiProvider {
  constructor(response, { unavailable = false } = {}) { this.response = response; this.unavailable = unavailable; this.calls = []; }
  async status() { return { reachable: !this.unavailable, modelAvailable: !this.unavailable, available: !this.unavailable, model: 'mock' }; }
  async analyze(context) {
    this.calls.push(context);
    if (this.unavailable) throw new AiUnavailableError('Local AI is unavailable.');
    return structuredClone(this.response);
  }
}
