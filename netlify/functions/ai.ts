import type { Config } from '@netlify/functions';
import { z } from 'zod';
import { authenticate, env, json, rateLimited } from '../lib/server';

/**
 * Proxy seguro hacia la API de Mensajes de Anthropic (https://api.anthropic.com/v1/messages).
 * Dos operaciones:
 *  - classify: interpreta el SIGNIFICADO de lo que dijo el participante y lo mapea a intenciones
 *              definidas por el escenario. No decide consecuencias: eso lo hace el motor de reglas.
 *  - speak:    redacta la respuesta oral del personaje usando SOLO las líneas guía y los hechos
 *              autorizados por el motor. No puede inventar hechos.
 */

const Line = z.object({ speaker: z.string().max(80), text: z.string().max(1500) });

const ClassifySchema = z.object({
  op: z.literal('classify'),
  utterance: z.string().min(1).max(1500),
  interlocutor: z.string().max(200),
  intents: z.array(z.object({ id: z.string().max(60), description: z.string().max(400) })).min(1).max(80),
  transcript: z.array(Line).max(12),
});

const SpeakSchema = z.object({
  op: z.literal('speak'),
  character: z.object({ name: z.string().max(100), role: z.string().max(150), persona: z.string().max(1500) }),
  emotion: z.string().max(20),
  guidance: z.array(z.string().max(800)).min(1).max(8),
  isFallback: z.boolean(),
  allowedFacts: z.array(z.string().max(400)).max(30),
  transcript: z.array(Line).max(12),
});

const Body = z.discriminatedUnion('op', [ClassifySchema, SpeakSchema]);

async function callClaude(model: string, system: string, user: string, maxTokens: number, temperature: number): Promise<string> {
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'x-api-key': env('ANTHROPIC_API_KEY'),
      'anthropic-version': '2023-06-01',
      'content-type': 'application/json',
    },
    body: JSON.stringify({ model, max_tokens: maxTokens, temperature, system, messages: [{ role: 'user', content: user }] }),
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    throw new Error(`Anthropic ${res.status}: ${detail.slice(0, 300)}`);
  }
  const data: any = await res.json();
  return (data.content ?? []).filter((b: any) => b.type === 'text').map((b: any) => b.text).join('').trim();
}

const fmtTranscript = (t: { speaker: string; text: string }[]) => (t.length ? t.map((l) => `${l.speaker}: ${l.text}`).join('\n') : '(inicio de la conversación)');

export default async (req: Request) => {
  if (req.method !== 'POST') return json({ error: 'Método no permitido' }, 405);
  if (!env('ANTHROPIC_API_KEY')) return json({ error: 'IA no configurada (ANTHROPIC_API_KEY)' }, 503);
  const caller = await authenticate(req);
  if (caller instanceof Response) return caller;
  if (rateLimited(`ai:${caller.id}`, 90)) return json({ error: 'Demasiadas solicitudes' }, 429);

  let body: z.infer<typeof Body>;
  try {
    body = Body.parse(await req.json());
  } catch {
    return json({ error: 'Solicitud inválida' }, 400);
  }

  try {
    if (body.op === 'classify') {
      const system = [
        'Eres el clasificador de intenciones de un simulador corporativo de capacitación en Seguridad Patrimonial.',
        'Recibes lo que dijo el PARTICIPANTE (un colaborador de seguridad) a un personaje ficticio y una lista de intenciones posibles.',
        'Devuelve TODAS las intenciones que el participante expresó por su significado, aunque use palabras distintas a las descripciones.',
        'No inventes intenciones fuera de la lista. Si ninguna aplica, devuelve una lista vacía.',
        'Responde ÚNICAMENTE con JSON válido con la forma {"intents":["id1","id2"]}, sin texto adicional.',
      ].join(' ');
      const user = [
        `Interlocutor actual: ${body.interlocutor}`,
        `Conversación reciente:\n${fmtTranscript(body.transcript)}`,
        `Intenciones posibles:\n${body.intents.map((i) => `- ${i.id}: ${i.description}`).join('\n')}`,
        `Lo que dijo el participante ahora: """${body.utterance}"""`,
      ].join('\n\n');
      const out = await callClaude(env('ANTHROPIC_MODEL_CLASSIFY') || 'claude-haiku-5-5', system, user, 200, 0);
      const match = out.match(/\{[\s\S]*\}/);
      const parsed = match ? JSON.parse(match[0]) : { intents: [] };
      const valid = new Set(body.intents.map((i) => i.id));
      const intents = Array.isArray(parsed.intents) ? parsed.intents.filter((i: unknown) => typeof i === 'string' && valid.has(i)) : [];
      return json({ intents });
    }

    const system = [
      `Interpretas a ${body.character.name}, ${body.character.role}, en una simulación de capacitación con personajes y datos ficticios.`,
      `Personalidad: ${body.character.persona}`,
      `Estado emocional actual: ${body.emotion}.`,
      'REGLAS OBLIGATORIAS:',
      '1. Tu respuesta debe comunicar el contenido de las LÍNEAS GUÍA. Puedes reformularlas con naturalidad, pero sin cambiar su significado.',
      '2. No afirmes ningún hecho (nombres, lugares, cantidades, armas, vehículos, horas, montos) que no esté en las LÍNEAS GUÍA o en HECHOS AUTORIZADOS.',
      '3. Si las líneas guía expresan que no sabes algo, mantente en ello; no completes con suposiciones.',
      '4. Habla como persona real por teléfono: 1 a 3 oraciones, español de México, sin markdown, sin listas, sin comillas.',
      '5. Conserva las acotaciones entre paréntesis solo si vienen en las líneas guía (p. ej. "(susurrando)").',
      '6. Nunca digas que eres una IA ni menciones el simulador o la capacitación.',
    ].join('\n');
    const user = [
      `Conversación reciente:\n${fmtTranscript(body.transcript)}`,
      `HECHOS AUTORIZADOS que tu personaje ya puede mencionar:\n${body.allowedFacts.length ? body.allowedFacts.map((f) => `- ${f}`).join('\n') : '- (ninguno adicional)'}`,
      `LÍNEAS GUÍA para esta respuesta:\n${body.guidance.map((g) => `- ${g}`).join('\n')}`,
      body.isFallback ? 'Nota: el participante dijo algo que tu personaje no sabe responder o no entendió; responde según la línea guía.' : '',
      'Escribe solo lo que dice tu personaje ahora.',
    ].join('\n\n');
    const text = await callClaude(env('ANTHROPIC_MODEL') || 'claude-sonnet-5-5', system, user, 220, 0.7);
    return json({ text: text.replace(/^["“]|["”]$/g, '') });
  } catch (e) {
    console.error('[ai]', (e as Error).message);
    return json({ error: 'Error del proveedor de IA' }, 502);
  }
};

export const config: Config = { path: '/api/ai' };
