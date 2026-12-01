# Arquitectura

## Principio central

**La IA interpreta; el motor decide.**

- El **motor de crisis** (`src/engine/engine.ts`) es determinista. Controla los hechos, el estado, los eventos, las consecuencias, el escalamiento y el cierre. Nada de lo que diga la IA puede cambiar la historia.
- La **IA** (Anthropic Claude, vía `/api/ai`) hace solo dos cosas:
  1. **Clasificar** lo que dijo el participante en intenciones del escenario (por significado, no por palabras).
  2. **Dar voz** al personaje reformulando las líneas que el motor autorizó, sin poder agregar hechos.
- Si la IA no está configurada o falla, se usan el clasificador heurístico (patrones) y las líneas canónicas del guion.

## Flujo de un turno

```
Participante (voz → Web Speech → texto, o texto)
   │
   ▼
classify()  ── /api/ai {op:'classify'} ──► Claude ──► ["preguntar_ubicacion","calmar"]
   │                (respaldo: classifyHeuristic)
   ▼
processUtterance()  [MOTOR]
   • registra intenciones y conductas indebidas
   • contención emocional del interlocutor
   • ejecuta reglas: revela hechos, fija banderas, ajusta riesgo, dispara eventos
   • eventos por tiempo/condición, escalamiento, fin por tiempo
   ▼
Reply { character, lines[] (canónicas), newFacts[], emotion }
   │
   ▼
speak() ── /api/ai {op:'speak', guidance, allowedFacts} ──► Claude ──► texto natural
   │                (respaldo: líneas canónicas)
   ▼
Transcripción + voz (ElevenLabs /api/tts o speechSynthesis del navegador)
```

Además: `performAction()` (consola), `addLogEntry()` (bitácora), `tick()` cada segundo (eventos por tiempo, consecuencias por inacción), `answerCall()/switchTo()/hangUp()` (líneas), `endSession()` y `evaluate()`.

## Modelo de escenario (`src/engine/types.ts`)

Cada escenario define: identificador, nombre, nivel de riesgo, contexto (briefing), notas del instructor (información oculta), personajes (persona, voz, apertura, respuestas de respaldo), **hechos** (verdad canónica, con titular), **intenciones** propias, **reglas** (condición → efectos), **eventos** (por tiempo, condición o disparo; con filtro por dificultad), condiciones de **escalamiento**, **estabilización** y **cierre**, **criterios** de evaluación, **errores críticos** justificados, **desenlaces** y recomendaciones.

Efectos disponibles: `reveal`, `say`, `set`, `risk`, `emotion`, `trigger`, `disconnect`, `reconnect`, `end`, `note`.

La dificultad modifica: tiempos de eventos y ventanas de evaluación (básico ×1.4, avanzado ×0.8), eventos exclusivos (p. ej. información contradictoria solo en avanzado) y cooperación de personajes (en intermedio/avanzado algunos datos requieren contener primero al interlocutor).

## Evaluación (`src/engine/evaluate.ts`)

- Criterios por escenario, cada uno asignado a una competencia y con puntos.
- Calificación = Σ (cumplimiento de la competencia × ponderación) normalizada a 100. Ponderación inicial: Comunicación 20, Evaluación inicial 15, Toma de decisiones 25, Activación de protocolos 20, Coordinación 10, Registro 10 (configurable).
- Penalización por conducta indebida (promesas, minimizar, culpar, especular…): 3 pts c/u, máx. 12.
- **Errores críticos**: si se cometen, el resultado es *No aprobado* aunque la calificación sea alta.
- Determinista: el mismo historial produce la misma calificación. El significado se evalúa al clasificar intenciones, por lo que no se penalizan palabras distintas.

## Datos

Interfaz única `Repo` (`src/lib/repo.ts`) con dos implementaciones:
- `LocalRepo` — modo demostración (localStorage).
- `SupabaseRepo` — producción (Postgres + Auth + RLS).

Tablas: `profiles`, `assignments`, `results` (incluye `state` con transcripción y línea de tiempo, y `evaluation`), `settings`, `custom_scenarios`, `audit_log`.

## Seguridad

| Control | Implementación |
|---|---|
| Autenticación | Supabase Auth (correo/contraseña; altas solo por Administrador vía `/api/admin-users`) |
| Roles y permisos | `admin`, `instructor`, `gerente`, `participante`; rutas protegidas en el cliente y **RLS** en base de datos |
| Secretos | Solo en variables de entorno de Netlify (servidor). El navegador recibe únicamente URL y llave pública de Supabase |
| Funciones | Exigen JWT válido y perfil activo; validación con Zod; límites de tamaño y de frecuencia |
| Comunicaciones externas | No existen. Todas las acciones de la consola son simuladas |
| Auditoría | Inicio/cierre de sesión, simulaciones, asignaciones, cambios de configuración, altas de usuarios, escenarios |
| Transcripciones | Visibles solo para el participante, instructores/admin y gerentes de su región; depuración automática por política de retención (`purge_expired_transcripts`) |
| Encabezados | `X-Frame-Options`, `nosniff`, `Referrer-Policy`, `Permissions-Policy` (solo micrófono) |

**Nota de privacidad de voz:** el dictado usa la Web Speech API del navegador; en Chrome el audio puede procesarse en servidores de Google. Si la política corporativa lo prohíbe, use texto o integre un STT propio (ver `PLAN-VOZ.md`).

## Extensibilidad

- **Escenarios**: nuevos archivos en `src/scenarios/` o importación JSON desde el panel (validados con `validateScenario`).
- **Proveedor de IA**: la lógica vive en `netlify/functions/ai.ts`; cambiar de proveedor implica modificar solo `callClaude()`.
- **Voz**: `src/lib/voice.ts` (cliente) y `netlify/functions/tts.ts` (servidor).
