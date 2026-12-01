import type { Config } from '@netlify/functions';
import { z } from 'zod';
import { authenticate, env, json, rateLimited } from '../lib/server';

/**
 * Síntesis de voz con ElevenLabs (opcional).
 * Endpoint: POST https://api.elevenlabs.io/v1/text-to-speech/{voice_id}  (encabezado xi-api-key)
 * Variables: ELEVENLABS_API_KEY, ELEVENLABS_VOICE_ID_F, ELEVENLABS_VOICE_ID_M, ELEVENLABS_MODEL_ID (opcional).
 * Si no está configurado, el cliente usa la voz del navegador.
 */
const Body = z.object({ text: z.string().min(1).max(800), gender: z.enum(['f', 'm']), voiceId: z.string().max(64).optional() });

export default async (req: Request) => {
  if (req.method !== 'POST') return json({ error: 'Método no permitido' }, 405);
  if (!env('ELEVENLABS_API_KEY')) return json({ error: 'TTS no configurado' }, 503);
  const caller = await authenticate(req);
  if (caller instanceof Response) return caller;
  if (rateLimited(`tts:${caller.id}`, 90)) return json({ error: 'Demasiadas solicitudes' }, 429);

  let body: z.infer<typeof Body>;
  try {
    body = Body.parse(await req.json());
  } catch {
    return json({ error: 'Solicitud inválida' }, 400);
  }
  const voiceId = body.voiceId || (body.gender === 'f' ? env('ELEVENLABS_VOICE_ID_F') : env('ELEVENLABS_VOICE_ID_M'));
  if (!voiceId) return json({ error: 'Falta ELEVENLABS_VOICE_ID_F / ELEVENLABS_VOICE_ID_M' }, 503);

  const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}?output_format=mp3_44100_128`, {
    method: 'POST',
    headers: { 'xi-api-key': env('ELEVENLABS_API_KEY'), 'content-type': 'application/json', accept: 'audio/mpeg' },
    body: JSON.stringify({ text: body.text, model_id: env('ELEVENLABS_MODEL_ID') || 'eleven_multilingual_v2' }),
  });
  if (!res.ok) {
    console.error('[tts]', res.status, (await res.text().catch(() => '')).slice(0, 200));
    return json({ error: 'Error del proveedor de voz' }, 502);
  }
  return new Response(await res.arrayBuffer(), { status: 200, headers: { 'content-type': 'audio/mpeg', 'cache-control': 'no-store' } });
};

export const config: Config = { path: '/api/tts' };
