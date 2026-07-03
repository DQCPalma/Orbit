export class DeterministicReasoner {
  constructor() { this.id = 'deterministic'; }
  async reason({ intent, options }) {
    return { provider: this.id, summary: intent.explanation, recommendedOptionId: options[0]?.id, ambiguities: intent.missingInformation || [], advisoryOnly: true };
  }
}

class HttpReasoner {
  constructor({ id, apiKey, model, endpoint, fetchImpl = globalThis.fetch }) {
    this.id = id; this.apiKey = apiKey; this.model = model; this.endpoint = endpoint; this.fetch = fetchImpl;
  }
  available() { return Boolean(this.apiKey && this.fetch); }
  prompt(input) {
    return JSON.stringify({ task: 'Improve ambiguity analysis and plan explanation only. Do not change constraints, permissions, or business rules.', intent: input.intent, options: input.options });
  }
}

export class OpenAIReasoner extends HttpReasoner {
  constructor(options = {}) { super({ id: 'openai', endpoint: 'https://api.openai.com/v1/responses', model: 'gpt-5-mini', ...options }); }
  async reason(input) {
    if (!this.available()) throw new Error('OpenAI reasoning is not configured.');
    const response = await this.fetch(this.endpoint, { method: 'POST', headers: { Authorization: `Bearer ${this.apiKey}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ model: this.model, input: this.prompt(input) }) });
    if (!response.ok) throw new Error(`OpenAI reasoning failed (${response.status}).`);
    const data = await response.json();
    return { provider: this.id, text: data.output_text || '', advisoryOnly: true };
  }
}

export class AnthropicReasoner extends HttpReasoner {
  constructor(options = {}) { super({ id: 'anthropic', endpoint: 'https://api.anthropic.com/v1/messages', model: 'claude-sonnet-4-5', ...options }); }
  async reason(input) {
    if (!this.available()) throw new Error('Anthropic reasoning is not configured.');
    const response = await this.fetch(this.endpoint, { method: 'POST', headers: { 'x-api-key': this.apiKey, 'anthropic-version': '2023-06-01', 'Content-Type': 'application/json' }, body: JSON.stringify({ model: this.model, max_tokens: 800, messages: [{ role: 'user', content: this.prompt(input) }] }) });
    if (!response.ok) throw new Error(`Anthropic reasoning failed (${response.status}).`);
    const data = await response.json();
    return { provider: this.id, text: data.content?.[0]?.text || '', advisoryOnly: true };
  }
}

export class GeminiReasoner extends HttpReasoner {
  constructor(options = {}) { super({ id: 'gemini', endpoint: 'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent', model: 'gemini-2.5-flash', ...options }); }
  async reason(input) {
    if (!this.available()) throw new Error('Gemini reasoning is not configured.');
    const response = await this.fetch(`${this.endpoint}?key=${encodeURIComponent(this.apiKey)}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ contents: [{ parts: [{ text: this.prompt(input) }] }] }) });
    if (!response.ok) throw new Error(`Gemini reasoning failed (${response.status}).`);
    const data = await response.json();
    return { provider: this.id, text: data.candidates?.[0]?.content?.parts?.[0]?.text || '', advisoryOnly: true };
  }
}

export async function reasonWithFallback(input, providers = [], fallback = new DeterministicReasoner()) {
  const failures = [];
  for (const provider of providers) {
    if (!provider.available?.()) continue;
    try { return { ...(await provider.reason(input)), failures }; } catch (error) { failures.push({ provider: provider.id, message: error.message }); }
  }
  return { ...(await fallback.reason(input)), failures, fallback: true };
}
