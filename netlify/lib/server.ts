/**
 * Utilidades compartidas de las funciones serverless. Los secretos solo se leen aquí (process.env).
 *
 * Nota: en el servidor se usa la API REST de Supabase con `fetch` en lugar de supabase-js,
 * porque supabase-js requiere WebSocket nativo (Node 22+) y fallaba en el entorno de funciones.
 */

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

const sbUrl = () => env('SUPABASE_URL').replace(/\/+$/, '');

/** Llamada a Supabase con la llave service_role (solo servidor). */
export async function sbAdmin(path: string, init: RequestInit = {}): Promise<{ ok: boolean; status: number; data: any }> {
  const key = env('SUPABASE_SERVICE_ROLE_KEY');
  const res = await fetch(`${sbUrl()}${path}`, {
    ...init,
    headers: { apikey: key, authorization: `Bearer ${key}`, 'content-type': 'application/json', ...(init.headers ?? {}) },
  });
  const text = await res.text();
  let data: any = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  return { ok: res.ok, status: res.status, data };
}

export const sbError = (r: { status: number; data: any }) =>
  (r.data && (r.data.msg || r.data.message || r.data.error_description || r.data.error)) || `Supabase ${r.status}`;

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
    const userRes = await fetch(`${sbUrl()}/auth/v1/user`, {
      headers: { apikey: env('SUPABASE_SERVICE_ROLE_KEY'), authorization: `Bearer ${token}` },
    });
    if (!userRes.ok) return json({ error: 'Sesión inválida o vencida. Vuelva a iniciar sesión.' }, 401);
    const user = await userRes.json();
    const prof = await sbAdmin(`/rest/v1/profiles?id=eq.${encodeURIComponent(user.id)}&select=role,name,active`);
    const p = Array.isArray(prof.data) ? prof.data[0] : null;
    if (!p || p.active === false) return json({ error: 'Usuario sin perfil activo' }, 403);
    return { id: user.id, role: p.role, name: p.name };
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
