import { openAiApiKey, openAiModel, anthropicApiKey, anthropicModel } from './config.js';
import { integrationConfiguration, assertAiUsageAvailable, recordAiUsage } from './data.js';

export function sanitizeAiMessages(messages) {
  return (Array.isArray(messages) ? messages : [])
    .slice(-14)
    .map(message => ({
      role: message?.role === 'assistant' ? 'assistant' : 'user',
      content: String(message?.content || '').replace(/\s+/g, ' ').trim().slice(0, 4000)
    }))
    .filter(message => message.content);
}

export function orbitAiSystemPrompt(db) {
  const eventSummary = (db.eventTypes || [])
    .slice(0, 12)
    .map(event => `${event.name} (${event.duration} min, ${event.location}, ${event.price ? `$${event.price}` : 'free'})`)
    .join('; ');
  return [
    'You are Orbit AI, a calm scheduling operations assistant inside Orbit.',
    'Help users build event types, booking forms, availability rules, reminders, routing, integrations, and launch checklists.',
    'Reply in the same language as the user unless they ask otherwise.',
    'Be practical and concise. Prefer numbered next steps when helpful.',
    'Never reveal secrets, access tokens, refresh tokens, service-role keys, or private integration data.',
    'Do not claim you made a change unless the user explicitly uses an Orbit review/apply action.',
    `Workspace host: ${db.user?.name || 'Orbit user'} (${db.user?.timezone || db.availability?.timezone || 'UTC'}).`,
    `Current event types: ${eventSummary || 'none yet'}.`
  ].join('\n');
}

export function orbitLocalAiReply(db, messages, provider) {
  const last = messages[messages.length - 1]?.content || '';
  const lower = last.toLowerCase();
  const wantsEvent = /(event|meeting|call|session|appointment|consulta|reuni|sess|webinar|class|aula)/i.test(last);
  const wantsReminder = /(reminder|email|follow|confirm|cancel|resched|lembrete|reagend|instru)/i.test(last);
  const wantsPayment = /(paid|payment|stripe|price|fee|deposit|pagamento|preço|preco|\$|€)/i.test(last);
  const wantsRouting = /(team|round robin|collective|routing|equipa|host|anfitri)/i.test(last);
  const wantsAvailability = /(availability|calendar|timezone|buffer|notice|disponibilidade|horario|horário|fuso)/i.test(last);
  const wantsBooking = /(book|schedule|reserve|marcar|agenda|agendar|reserva|call with|meeting with|reuni[aã]o com)/i.test(last);
  const hasEmail = /[^\s@]+@[^\s@]+\.[^\s@]+/.test(last);
  const languageHint = /[ãáàâçéêíóôõú]/i.test(last) ? 'Portuguese' : 'English';
  const parts = [];
  if (wantsBooking) {
    parts.push(languageHint === 'Portuguese'
      ? 'Consigo preparar essa reserva para confirmação. Vou inferir nome, data e hora sempre que possível.'
      : 'I can prepare that booking for confirmation. I will infer the invitee, date, and time where possible.');
    parts.push(hasEmail
      ? (languageHint === 'Portuguese' ? 'O email do convidado já está no pedido; revê os detalhes e confirma.' : 'The invitee email is already in the request; review the details and confirm.')
      : (languageHint === 'Portuguese' ? 'Falta o email do convidado antes de criar a reserva real.' : 'I still need the invitee email before creating the real booking.'));
    parts.push(languageHint === 'Portuguese'
      ? 'Usa “Prepare booking draft” para abrir o formulário preenchido e criar a reserva.'
      : 'Use “Prepare booking draft” to open the prefilled form and create the booking.');
    return `${parts.map((part, index) => `${index + 1}. ${part}`).join('\n')}`;
  }
  parts.push(languageHint === 'Portuguese'
    ? 'Entendi. Vou tratar isto como um pedido operacional do Orbit e transformar em passos revistos antes de qualquer alteração.'
    : 'Understood. I will treat this as an Orbit operations request and turn it into reviewed steps before anything is applied.');
  if (wantsEvent) parts.push(languageHint === 'Portuguese'
    ? 'Evento: cria ou actualiza um tipo de evento com duração, formato, localização, perguntas e texto público.'
    : 'Event type: create or update the duration, format, location, guest questions, and public-facing copy.');
  if (wantsAvailability) parts.push(languageHint === 'Portuguese'
    ? 'Disponibilidade: valida horários, buffers, notice period, fuso horário e conflitos de calendário.'
    : 'Availability: verify working hours, buffers, notice period, time zone, and calendar conflict protection.');
  if (wantsReminder) parts.push(languageHint === 'Portuguese'
    ? 'Mensagens: prepara confirmação, lembrete, cancelamento e reagendamento no tom da tua marca.'
    : 'Messages: prepare confirmation, reminder, cancellation, and rescheduling copy in your brand voice.');
  if (wantsPayment) parts.push(languageHint === 'Portuguese'
    ? 'Pagamentos: mantém o fluxo Stripe em modo seguro até checkout e webhook estarem testados.'
    : 'Payments: keep Stripe behavior review-first until checkout and webhook handling are tested.');
  if (wantsRouting) parts.push(languageHint === 'Portuguese'
    ? 'Equipa: escolhe individual, collective ou round-robin e confirma permissões dos anfitriões.'
    : 'Team routing: choose individual, collective, or round-robin and confirm host permissions.');
  if (parts.length === 1) parts.push(languageHint === 'Portuguese'
    ? 'O próximo passo recomendado é converter isto numa alteração pequena e testável: evento, definição, integração ou fluxo público.'
    : 'The recommended next step is to convert this into one small testable change: event, setting, integration, or public flow.');
  const engineNote = provider === 'orbit'
    ? ''
    : `\n\n${provider === 'openai' ? 'ChatGPT / OpenAI' : 'Claude'} is not configured on the server yet, so Orbit AI used its built-in launch planner for this response.`;
  return `${parts.map((part, index) => `${index + 1}. ${part}`).join('\n')}${engineNote}`;
}

export function extractOpenAiText(data) {
  if (data?.output_text) return data.output_text;
  const chunks = [];
  for (const item of data?.output || []) {
    for (const content of item.content || []) {
      if (content.type === 'output_text' && content.text) chunks.push(content.text);
      if (content.type === 'text' && content.text) chunks.push(content.text);
    }
  }
  return chunks.join('\n').trim();
}

export async function callOpenAiChat(db, messages) {
  const response = await fetch('https://api.openai.com/v1/responses', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${openAiApiKey}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      model: openAiModel,
      instructions: orbitAiSystemPrompt(db),
      input: messages.map(message => ({ role: message.role, content: message.content }))
    })
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data?.error?.message || `OpenAI request failed (${response.status}).`);
  return extractOpenAiText(data) || 'OpenAI returned an empty response.';
}

export async function callAnthropicChat(db, messages) {
  const response = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'x-api-key': anthropicApiKey,
      'anthropic-version': '2023-06-01',
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      model: anthropicModel,
      max_tokens: 900,
      system: orbitAiSystemPrompt(db),
      messages: messages.map(message => ({ role: message.role === 'assistant' ? 'assistant' : 'user', content: message.content }))
    })
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data?.error?.message || `Claude request failed (${response.status}).`);
  return (data.content || []).filter(item => item.type === 'text').map(item => item.text).join('\n').trim() || 'Claude returned an empty response.';
}

export async function orbitAiChat(db, payload = {}) {
  const provider = ['orbit', 'openai', 'claude'].includes(payload.provider) ? payload.provider : 'orbit';
  const messages = sanitizeAiMessages(payload.messages);
  if (!messages.length) {
    const error = new Error('Send a message for Orbit AI to answer.');
    error.statusCode = 400;
    throw error;
  }
  assertAiUsageAvailable(db);
  let content;
  let mode = 'local';
  if (provider === 'openai' && openAiApiKey) {
    content = await callOpenAiChat(db, messages);
    mode = 'openai';
  } else if (provider === 'claude' && anthropicApiKey) {
    content = await callAnthropicChat(db, messages);
    mode = 'anthropic';
  } else {
    content = orbitLocalAiReply(db, messages, provider);
  }
  const aiUsage = await recordAiUsage(db, provider);
  return {
    provider,
    mode,
    configured: provider === 'orbit' || integrationConfiguration(provider),
    model: provider === 'openai' ? openAiModel : provider === 'claude' ? anthropicModel : 'orbit-launch-planner',
    aiUsage,
    message: { role: 'assistant', content },
    actions: [
      { id: 'review-change', label: 'Prepare reviewed change' },
      { id: 'event-draft', label: 'Create event draft' },
      { id: 'settings', label: 'Open settings' }
    ]
  };
}
