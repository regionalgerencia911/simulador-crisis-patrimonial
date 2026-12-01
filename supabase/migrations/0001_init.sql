-- Centro de Simulación y Evaluación de Crisis Patrimoniales
-- Esquema inicial con Row Level Security (RLS).
-- Ejecutar en Supabase → SQL Editor (o `supabase db push`).

create extension if not exists pgcrypto;

-- ───────────────────────── Perfiles ─────────────────────────
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null,
  email text not null,
  role text not null default 'participante' check (role in ('admin','instructor','gerente','participante')),
  position text not null default 'guardia' check (position in ('guardia','operador_monitoreo','supervisor','coordinador','jefe_seguridad','gerente_regional')),
  region text not null default '',
  site text not null default '',
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- Rol y región del usuario actual (security definer evita recursión en políticas).
create or replace function public.app_role() returns text
language sql stable security definer set search_path = public as
$$ select role from public.profiles where id = auth.uid() and active $$;

create or replace function public.app_region() returns text
language sql stable security definer set search_path = public as
$$ select region from public.profiles where id = auth.uid() $$;

-- Crea el perfil al registrarse un usuario (rol participante por defecto).
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as
$$
begin
  insert into public.profiles (id, name, email)
  values (new.id, coalesce(new.raw_user_meta_data->>'name', split_part(new.email, '@', 1)), new.email)
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
for each row execute function public.handle_new_user();

-- ───────────────────────── Asignaciones ─────────────────────────
create table if not exists public.assignments (
  id uuid primary key default gen_random_uuid(),
  scenario_id text not null,
  participant_id uuid not null references public.profiles(id) on delete cascade,
  difficulty text not null check (difficulty in ('basico','intermedio','avanzado')),
  modality text not null check (modality in ('llamada','reunion','multicanal')),
  duration_min int not null check (duration_min between 3 and 60),
  objectives jsonb not null default '[]',
  status text not null default 'pendiente' check (status in ('pendiente','en_curso','completada')),
  is_recovery boolean not null default false,
  parent_result_id uuid,
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  due_date date,
  notes text
);
create index if not exists assignments_participant_idx on public.assignments(participant_id);

-- ───────────────────────── Resultados ─────────────────────────
create table if not exists public.results (
  id uuid primary key default gen_random_uuid(),
  assignment_id uuid references public.assignments(id) on delete set null,
  participant_id uuid not null references public.profiles(id) on delete cascade,
  participant jsonb not null,
  region text not null default '',
  site text not null default '',
  scenario_id text not null,
  scenario_name text not null,
  difficulty text not null,
  started_at timestamptz not null,
  ended_at timestamptz not null,
  duration_sec int not null,
  score int not null check (score between 0 and 100),
  passed boolean not null,
  outcome text not null,
  critical_count int not null default 0,
  evaluation jsonb not null,
  state jsonb not null,               -- incluye transcripción y línea de tiempo
  conversation_mode text not null default 'demo',
  transcript_purged boolean not null default false
);
create index if not exists results_participant_idx on public.results(participant_id);
create index if not exists results_ended_idx on public.results(ended_at desc);

-- ───────────────────────── Configuración, escenarios, auditoría ─────────────────────────
create table if not exists public.settings (
  id int primary key default 1 check (id = 1),
  data jsonb not null
);

create table if not exists public.custom_scenarios (
  id text primary key,
  scenario jsonb not null,
  active boolean not null default true,
  updated_at timestamptz not null default now()
);

create table if not exists public.audit_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  user_id uuid,
  user_name text,
  action text not null,
  detail text
);

-- ───────────────────────── RLS ─────────────────────────
alter table public.profiles enable row level security;
alter table public.assignments enable row level security;
alter table public.results enable row level security;
alter table public.settings enable row level security;
alter table public.custom_scenarios enable row level security;
alter table public.audit_log enable row level security;

-- Perfiles: cada quien ve el suyo; instructor/admin ven todos; gerente ve su región.
drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles for select using (
  id = auth.uid() or app_role() in ('admin','instructor') or (app_role() = 'gerente' and region = app_region())
);
drop policy if exists profiles_write on public.profiles;
create policy profiles_write on public.profiles for all using (app_role() in ('admin','instructor')) with check (
  app_role() = 'admin' or (app_role() = 'instructor' and role = 'participante')
);

-- Asignaciones: participante ve y actualiza (estatus) las suyas; instructor/admin gestionan.
drop policy if exists assignments_select on public.assignments;
create policy assignments_select on public.assignments for select using (
  participant_id = auth.uid() or app_role() in ('admin','instructor','gerente')
);
drop policy if exists assignments_manage on public.assignments;
create policy assignments_manage on public.assignments for all using (app_role() in ('admin','instructor')) with check (app_role() in ('admin','instructor'));
drop policy if exists assignments_participant_update on public.assignments;
create policy assignments_participant_update on public.assignments for update using (participant_id = auth.uid()) with check (participant_id = auth.uid());

-- Resultados: participante inserta y ve los suyos; instructor/admin ven todos; gerente su región.
drop policy if exists results_select on public.results;
create policy results_select on public.results for select using (
  participant_id = auth.uid() or app_role() in ('admin','instructor') or (app_role() = 'gerente' and region = app_region())
);
drop policy if exists results_insert on public.results;
create policy results_insert on public.results for insert with check (participant_id = auth.uid() or app_role() in ('admin','instructor'));
drop policy if exists results_admin_update on public.results;
create policy results_admin_update on public.results for update using (app_role() = 'admin');

-- Configuración: lectura autenticada, escritura admin.
drop policy if exists settings_select on public.settings;
create policy settings_select on public.settings for select using (auth.uid() is not null);
drop policy if exists settings_write on public.settings;
create policy settings_write on public.settings for all using (app_role() = 'admin') with check (app_role() = 'admin');

-- Escenarios personalizados: lectura autenticada, escritura instructor/admin.
drop policy if exists custom_select on public.custom_scenarios;
create policy custom_select on public.custom_scenarios for select using (auth.uid() is not null);
drop policy if exists custom_write on public.custom_scenarios;
create policy custom_write on public.custom_scenarios for all using (app_role() in ('admin','instructor')) with check (app_role() in ('admin','instructor'));

-- Auditoría: cualquier usuario autenticado registra; solo admin consulta.
drop policy if exists audit_insert on public.audit_log;
create policy audit_insert on public.audit_log for insert with check (auth.uid() is not null and user_id = auth.uid());
drop policy if exists audit_select on public.audit_log;
create policy audit_select on public.audit_log for select using (app_role() = 'admin');

-- ───────────────────────── Retención de transcripciones ─────────────────────────
-- Depura el contenido conversacional de resultados más antiguos que settings.data->>'retentionDays'
-- conservando calificación y evaluación. Programar con pg_cron (ver docs/DESPLIEGUE.md).
create or replace function public.purge_expired_transcripts() returns int
language plpgsql security definer set search_path = public as
$$
declare days int; n int;
begin
  select coalesce((data->>'retentionDays')::int, 180) into days from public.settings where id = 1;
  update public.results
     set state = jsonb_set(state, '{timeline}',
           coalesce((select jsonb_agg(case when e->>'kind' in ('participant','character','log')
                                           then jsonb_set(e, '{text}', '"[depurado]"') else e end)
                     from jsonb_array_elements(state->'timeline') e), '[]'::jsonb)),
         transcript_purged = true
   where not transcript_purged and ended_at < now() - make_interval(days => coalesce(days, 180));
  get diagnostics n = row_count;
  return n;
end $$;

insert into public.settings (id, data)
values (1, '{"weights":{"comunicacion":20,"evaluacion":15,"decisiones":25,"protocolos":20,"coordinacion":10,"registro":10},"passingScore":80,"retentionDays":180,"disabledScenarios":[]}')
on conflict (id) do nothing;

-- ───────────────────────── Permisos de la Data API ─────────────────────────
-- Necesarios si el proyecto se creó sin "Grant API access to new tables automatically".
-- El acceso real a cada fila lo siguen controlando las políticas RLS de arriba.
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;
grant execute on function public.app_role(), public.app_region() to authenticated;
revoke execute on function public.purge_expired_transcripts() from anon, authenticated;
