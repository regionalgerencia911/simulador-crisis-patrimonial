import type { Config } from '@netlify/functions';
import { env, json, supabaseConfigured } from '../lib/server';

/** Indica qué integraciones están configuradas. Nunca devuelve valores de secretos. */
export default async () =>
  json({
    ok: true,
    ai: !!env('ANTHROPIC_API_KEY'),
    aiModel: env('ANTHROPIC_MODEL') || 'claude-sonnet-5-5',
    tts: !!env('ELEVENLABS_API_KEY'),
    serverAuth: supabaseConfigured(),
    externalCommunications: false,
  });

export const config: Config = { path: '/api/health' };
