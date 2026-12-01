import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { LocalRepo, type Repo } from './repo';
import { SupabaseRepo } from './supabaseRepo';

/** Solo se exponen al navegador la URL y la llave pública (anon) de Supabase. Nunca secretos. */
const SB_URL = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const SB_ANON = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const supabase: SupabaseClient | null = SB_URL && SB_ANON ? createClient(SB_URL, SB_ANON) : null;
export const DEMO_MODE = !supabase;
export const repo: Repo = supabase ? new SupabaseRepo(supabase) : new LocalRepo();

export interface ServerCapabilities {
  reachable: boolean;
  ai: boolean;
  tts: boolean;
  aiModel?: string;
}

let caps: Promise<ServerCapabilities> | null = null;

/** Consulta qué integraciones del servidor están configuradas (sin revelar secretos). */
export function getCapabilities(): Promise<ServerCapabilities> {
  if (!caps) {
    caps = fetch('/api/health')
      .then(async (r) => {
        if (!r.ok || !(r.headers.get('content-type') ?? '').includes('json')) return { reachable: false, ai: false, tts: false };
        const j = await r.json();
        return { reachable: true, ai: !!j.ai, tts: !!j.tts, aiModel: j.aiModel };
      })
      .catch(() => ({ reachable: false, ai: false, tts: false }));
  }
  return caps;
}

export async function authHeaders(): Promise<Record<string, string>> {
  const h: Record<string, string> = { 'content-type': 'application/json' };
  if (supabase) {
    const { data } = await supabase.auth.getSession();
    if (data.session) h.authorization = `Bearer ${data.session.access_token}`;
  }
  return h;
}
