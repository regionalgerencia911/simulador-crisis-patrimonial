# Centro de Simulación y Evaluación de Crisis Patrimoniales

Aplicación web para capacitar y evaluar a colaboradores de Seguridad Patrimonial (guardias, operadores de monitoreo, supervisores, coordinadores, jefes y gerentes) mediante **crisis simuladas**: el participante recibe una llamada, conversa con personajes virtuales por voz o texto, ejecuta acciones operativas, enfrenta eventos inesperados y obtiene un **reporte de evaluación** automático.

> Todos los personajes, lugares y datos son ficticios. **Ninguna comunicación externa es real**: 911, autoridades, familiares y áreas internas son simulados.

## Qué incluye (MVP — Fase 3/4)

| Módulo | Estado |
|---|---|
| Motor de crisis dinámico (reglas deterministas, estado, eventos, consecuencias, escalamiento) | ✅ |
| 5 escenarios completos y jugables (ESC-01, 02, 04, 05, 13) | ✅ |
| 10 escenarios adicionales especificados (contexto, personajes, información oculta, eventos, criterios, errores críticos) | 🟡 En catálogo, no jugables aún |
| Llamada simulada: timbre, contestar, temporizador, conexión, líneas en espera, colgar, transcripción | ✅ |
| Voz: dictado (Web Speech) + voz del personaje (navegador o ElevenLabs) con interrupción | ✅ |
| IA conversacional (Anthropic Claude) vía función segura; respaldo por guion en modo demostración | ✅ (requiere `ANTHROPIC_API_KEY`) |
| Modalidades: llamada, multicanal (alertas, mensajes, reportes, autoridades, imágenes ficticias), reunión virtual | ✅ |
| Consola de acciones simuladas + bitácora + cierre del incidente | ✅ |
| Evaluación 0–100 con ponderación configurable, mínimo aprobatorio y errores críticos | ✅ |
| Reporte individual ejecutivo con exportación a PDF | ✅ |
| Panel del instructor: asignación, colaboradores, resultados, comparativos, estadísticas, filtros, recuperación, CSV | ✅ |
| Autenticación y 4 roles (Administrador, Instructor, Gerente, Participante) con RLS en Supabase | ✅ (requiere Supabase) |
| Registro de actividad y retención de transcripciones | ✅ |
| Pruebas automatizadas del motor y los 5 escenarios | ✅ 25 pruebas |

## Inicio rápido (modo demostración)

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # pruebas del motor
```

Sin variables de entorno la app arranca en **modo demostración**: usuarios de prueba, datos en el navegador, personajes con respuestas del guion e interpretación por palabras clave. La interfaz lo indica claramente; no se presenta como conversación con IA.

Para probar las funciones (`/api/*`) localmente use `npx netlify dev`.

## Producción

1. Supabase: ejecute `supabase/migrations/0001_init.sql`.
2. Netlify: conecte este repositorio y configure las variables de `.env.example`.
3. Cree el primer administrador (ver `docs/DESPLIEGUE.md`).

## Documentación

- [`docs/ARQUITECTURA.md`](docs/ARQUITECTURA.md) — módulos, flujo de un turno, modelo de datos, seguridad.
- [`docs/DESPLIEGUE.md`](docs/DESPLIEGUE.md) — instalación, variables de entorno, Supabase y Netlify paso a paso.
- [`docs/ESCENARIOS.md`](docs/ESCENARIOS.md) — catálogo y cómo crear escenarios nuevos.
- [`docs/PLAN-VOZ.md`](docs/PLAN-VOZ.md) — evolución hacia voz en tiempo real.
- [`docs/PRUEBAS.md`](docs/PRUEBAS.md) — pruebas automatizadas y lista de verificación manual.

## Estructura

```
src/engine/        Motor de crisis (tipos, reglas, evaluación, validación, biblioteca de intenciones/acciones)
src/scenarios/     Escenarios jugables + especificaciones del catálogo
src/lib/           Datos (demo/Supabase), autenticación, IA, voz
src/pages/         Simulación, reporte, panel, asignación, colaboradores, catálogo, configuración
netlify/functions/ API segura: ai, tts, health, admin-users
netlify/lib/       Utilidades de servidor (auth, límites)
supabase/          Esquema SQL con RLS
tests/             Pruebas (Vitest)
```
