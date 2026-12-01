import type { Config } from '@netlify/functions';
import { createClient } from '@supabase/supabase-js';
import { z } from 'zod';
import { authenticate, env, json, supabaseConfigured } from '../lib/server';

/** Alta de cuentas de acceso (solo Administrador). Usa la llave service_role, que nunca sale del servidor. */
const Body = z.object({
  name: z.string().min(2).max(120),
  email: z.string().email().max(200),
  role: z.enum(['admin', 'instructor', 'gerente', 'participante']),
  position: z.enum(['guardia', 'operador_monitoreo', 'supervisor', 'coordinador', 'jefe_seguridad', 'gerente_regional']),
  region: z.string().max(80).default(''),
  site: z.string().max(120).default(''),
  active: z.boolean().default(true),
  password: z.string().min(10).max(72).optional(),
});

export default async (req: Request) => {
  if (req.method !== 'POST') return json({ error: 'Método no permitido' }, 405);
  if (!supabaseConfigured()) return json({ error: 'Supabase no configurado' }, 503);
  const caller = await authenticate(req);
  if (caller instanceof Response) return caller;
  if (caller.role !== 'admin') return json({ error: 'Solo un Administrador puede crear cuentas' }, 403);

  let b: z.infer<typeof Body>;
  try {
    b = Body.parse(await req.json());
  } catch (e) {
    return json({ error: 'Datos inválidos' }, 400);
  }
  const admin = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false } });
  const created = b.password
    ? await admin.auth.admin.createUser({ email: b.email, password: b.password, email_confirm: true, user_metadata: { name: b.name } })
    : await admin.auth.admin.inviteUserByEmail(b.email, { data: { name: b.name } });
  if (created.error || !created.data.user) return json({ error: created.error?.message ?? 'No se pudo crear el usuario' }, 400);

  const profile = { id: created.data.user.id, name: b.name, email: b.email, role: b.role, position: b.position, region: b.region, site: b.site, active: b.active };
  const { error } = await admin.from('profiles').upsert(profile);
  if (error) return json({ error: error.message }, 400);
  await admin.from('audit_log').insert({ user_id: caller.id, user_name: caller.name, action: 'crear_usuario', detail: `${b.email} (${b.role})` });
  return json({ profile });
};

export const config: Config = { path: '/api/admin-users' };
