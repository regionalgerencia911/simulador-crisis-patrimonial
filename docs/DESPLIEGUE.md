# Instalación y despliegue

## Requisitos

- Node.js 20+
- Cuenta de GitHub (repositorio), Netlify (hosting y funciones), Supabase (base de datos y autenticación)
- Opcional: cuenta de Anthropic (IA) y ElevenLabs (voz natural)

## 1. Local

```bash
npm install
npm run dev            # frontend en modo demostración
npm test               # pruebas
npx netlify dev        # frontend + funciones /api/* (lee variables de .env)
```

Copie `.env.example` a `.env` para pruebas locales. **Nunca** suba `.env` al repositorio (está en `.gitignore`).

## 2. Supabase

1. Cree un proyecto en https://supabase.com.
2. SQL Editor → pegue y ejecute `supabase/migrations/0001_init.sql`.
3. Authentication → Providers → Email: habilitado. Recomendado: desactivar el registro público ("Allow new users to sign up") para que solo el Administrador cree cuentas.
4. Project Settings → API: copie **Project URL**, **anon public key** y **service_role key**.
5. **Primer administrador**: Authentication → Users → *Add user* (correo y contraseña). Luego en SQL Editor:
   ```sql
   update public.profiles set role = 'admin', name = 'Nombre Apellido', position = 'gerente_regional', region = 'Noreste'
   where email = 'admin@suempresa.com';
   ```
6. Retención automática (opcional, recomendado): Database → Extensions → habilite `pg_cron` y ejecute:
   ```sql
   select cron.schedule('purge-transcripts', '0 3 * * *', $$select public.purge_expired_transcripts()$$);
   ```

## 3. Variables de entorno

| Variable | Dónde | Obligatoria | Descripción |
|---|---|---|---|
| `VITE_SUPABASE_URL` | Netlify (build) | Sí, producción | URL del proyecto Supabase (pública) |
| `VITE_SUPABASE_ANON_KEY` | Netlify (build) | Sí, producción | Llave pública *anon* (protegida por RLS) |
| `SUPABASE_URL` | Netlify (funciones) | Sí, producción | Igual que la anterior; usada por las funciones |
| `SUPABASE_SERVICE_ROLE_KEY` | Netlify (funciones) | Sí, producción | **Secreta.** Valida sesiones y crea usuarios |
| `ANTHROPIC_API_KEY` | Netlify (funciones) | Para IA | **Secreta.** https://console.anthropic.com |
| `ANTHROPIC_MODEL` | Netlify (funciones) | No | Modelo para personajes. Predeterminado `claude-sonnet-5-5` |
| `ANTHROPIC_MODEL_CLASSIFY` | Netlify (funciones) | No | Modelo para clasificar intenciones. Predeterminado `claude-haiku-5-5` |
| `ELEVENLABS_API_KEY` | Netlify (funciones) | Para voz natural | **Secreta.** https://elevenlabs.io |
| `ELEVENLABS_VOICE_ID_F` / `_M` | Netlify (funciones) | Con ElevenLabs | IDs de voz femenina/masculina en español (Voice Library) |
| `ELEVENLABS_MODEL_ID` | Netlify (funciones) | No | Predeterminado `eleven_multilingual_v2` |
| `ALLOW_UNAUTHENTICATED_AI` | Netlify (funciones) | No | `true` solo para pilotos sin Supabase. **No usar en producción** |

Verifique la configuración en `https://SU-SITIO.netlify.app/api/health` (indica qué está activo, nunca muestra secretos).

## 4. Netlify

1. Add new site → Import an existing project → GitHub → `simulador-crisis-patrimonial`.
2. Build command `npm run build`, publish `dist`, functions `netlify/functions` (ya definidos en `netlify.toml`).
3. Site configuration → Environment variables: agregue las variables de la tabla. Las `VITE_*` deben existir **antes** del build (se incrustan en el frontend); tras cambiarlas, vuelva a desplegar.
4. Deploy. Cada `git push` a `main` redepliega automáticamente.
5. Supabase → Authentication → URL Configuration: agregue la URL de Netlify como *Site URL* (necesario para invitaciones por correo).

## 5. Puesta en marcha

1. Inicie sesión como administrador → **Colaboradores**: cree instructores, gerentes y participantes (con contraseña inicial o invitación por correo).
2. **Configuración**: ajuste ponderación, mínimo aprobatorio y retención.
3. Instructor → **Catálogo** → *Practicar* para conocer cada escenario.
4. **Asignar evaluación** → el participante la verá en *Mis evaluaciones*.

## Navegadores

- Dictado por voz: Chrome y Edge (escritorio y Android); Safari reciente. Firefox no soporta dictado: se usa texto.
- El micrófono requiere HTTPS (Netlify lo provee) y permiso del usuario.
