import { createClient } from '@supabase/supabase-js';

/** Utilidades compartidas de las funciones serverless. Los secretos solo se leen aquí (process.env). */

export const env = (k: string) => (process.env[k] ?? '').trim();

export function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });
}

export interface Caller {
  id: string;
  role: string;
  name: string;
}

export const supabaseConfigured = () => !!(env('SUPABASE_URL') && env('SUPABASE_SERVICE_ROLE_KEY'));

/**
 * Autenticación de funciones:
 *  - Con Supabase configurado: exige un JWT válido de sesión y obtiene el rol desde `profiles`.
 *  - Sin Supabase: solo permite el acceso si ALLOW_UNAUTHENTICATED_AI=true (uso piloto/demostración),
 *    para no exponer la llave del proveedor de IA a cualquier visitante.
 */
export async function authenticate(req: Request): Promise<Caller | Response> {
  if (supabaseConfigured()) {
    const token = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
    if (!token) return json({ error: 'No autenticado' }, 401);
    const admin = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false } });
    const { data, error } = await admin.auth.getUser(token);
    if (error || !data.user) return json({ error: 'Sesión inválida' }, 401);
    const { data: prof } = await admin.from('profiles').select('role,name,active').eq('id', data.user.id).maybeSingle();
    if (!prof || prof.active === false) return json({ error: 'Usuario sin perfil activo' }, 403);
    return { id: data.user.id, role: prof.role, name: prof.name };
  }
  if (env('ALLOW_UNAUTHENTICATED_AI') === 'true') return { id: 'demo', role: 'participante', name: 'Demo' };
  return json({ error: 'Configure Supabase (SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY) o ALLOW_UNAUTHENTICATED_AI=true para un piloto.' }, 401);
}

/** Límite de solicitudes por usuario (mejor esfuerzo, por instancia de función). */
const buckets = new Map<string, { n: number; reset: number }>();
export function rateLimited(key: string, max = 60, windowMs = 60_000): boolean {
  const now = Date.now();
  const b = buckets.get(key);
  if (!b || b.reset < now) {
    buckets.set(key, { n: 1, reset: now + windowMs });
    return false;
  }
  b.n += 1;
  return b.n > max;
}
