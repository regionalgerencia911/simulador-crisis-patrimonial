import type { Config } from '@netlify/functions';
import { z } from 'zod';
import { authenticate, json, sbAdmin, sbError, supabaseConfigured } from '../lib/server';

/** Alta de cuentas de acceso (solo Administrador). Usa la llave service_role, que nunca sale del servidor. */
const Body = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().toLowerCase().email().max(200),
  role: z.enum(['admin', 'instructor', 'gerente', 'participante']),
  position: z.enum(['guardia', 'operador_monitoreo', 'supervisor', 'coordinador', 'jefe_seguridad', 'gerente_regional']),
  region: z.string().max(80).default(''),
  site: z.string().max(120).default(''),
  active: z.boolean().default(true),
  password: z.string().min(10).max(72).optional(),
});

export default async (req: Request) => {
  try {
    if (req.method !== 'POST') return json({ error: 'Método no permitido' }, 405);
    if (!supabaseConfigured()) return json({ error: 'Supabase no configurado en el servidor' }, 503);
    const caller = await authenticate(req);
    if (caller instanceof Response) return caller;
    if (caller.role !== 'admin') return json({ error: 'Solo un Administrador puede crear cuentas' }, 403);

    const parsed = Body.safeParse(await req.json().catch(() => ({})));
    if (!parsed.success) {
      const f = parsed.error.issues[0];
      const msg = f?.path[0] === 'password' ? 'La contraseña debe tener al menos 10 caracteres.' : f?.path[0] === 'email' ? 'Correo inválido.' : `Dato inválido: ${String(f?.path[0] ?? '')}`;
      return json({ error: msg }, 400);
    }
    const b = parsed.data;

    const created = b.password
      ? await sbAdmin('/auth/v1/admin/users', { method: 'POST', body: JSON.stringify({ email: b.email, password: b.password, email_confirm: true, user_metadata: { name: b.name } }) })
      : await sbAdmin('/auth/v1/invite', { method: 'POST', body: JSON.stringify({ email: b.email, data: { name: b.name } }) });
    if (!created.ok || !created.data?.id) {
      const m = sbError(created);
      return json({ error: /already|registered|exists/i.test(m) ? 'Ya existe una cuenta con ese correo.' : m }, 400);
    }

    const profile = { id: created.data.id, name: b.name, email: b.email, role: b.role, position: b.position, region: b.region, site: b.site, active: b.active };
    const up = await sbAdmin('/rest/v1/profiles?on_conflict=id', {
      method: 'POST',
      headers: { prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify(profile),
    });
    if (!up.ok) return json({ error: `Cuenta creada, pero no se guardó el perfil: ${sbError(up)}` }, 400);

    await sbAdmin('/rest/v1/audit_log', {
      method: 'POST',
      headers: { prefer: 'return=minimal' },
      body: JSON.stringify({ user_id: caller.id, user_name: caller.name, action: 'crear_usuario', detail: `${b.email} (${b.role})` }),
    });
    return json({ profile });
  } catch (e) {
    console.error('[admin-users]', e);
    return json({ error: `Error del servidor: ${(e as Error).message}` }, 500);
  }
};

export const config: Config = { path: '/api/admin-users' };
