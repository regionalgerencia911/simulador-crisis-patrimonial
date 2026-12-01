# Plan de evolución hacia simulación avanzada por voz

## Situación actual (implementado)

| Capa | Tecnología | Credenciales |
|---|---|---|
| Reconocimiento de voz | Web Speech API del navegador (es-MX), presionar para hablar | Ninguna |
| Comprensión | Claude (`/api/ai`, op `classify`) | `ANTHROPIC_API_KEY` |
| Respuesta del personaje | Claude (`/api/ai`, op `speak`) acotado por el motor | `ANTHROPIC_API_KEY` |
| Voz del personaje | ElevenLabs (`/api/tts`) o `speechSynthesis` del navegador | `ELEVENLABS_*` (opcional) |
| Interrupción | Al activar el micrófono se detiene la voz del personaje | — |

Latencia típica por turno con IA: fin de dictado → clasificación (modelo rápido) → motor (<5 ms) → respuesta del personaje → TTS. Estimado 2–4 s según proveedor y red.

**Limitaciones conocidas:** el dictado del navegador no es continuo (turnos por botón), su calidad varía por navegador, y en Chrome el audio se procesa en servidores de Google. No hay detección automática de interrupciones mientras el personaje habla.

## Fase 4b — Reducir latencia (corto plazo)

1. Respuesta en streaming desde `/api/ai` y TTS por oraciones (empezar a hablar con la primera oración).
2. Clasificación y redacción en paralelo cuando la regla aplicable ya es predecible.
3. Caché de audio para aperturas y líneas fijas de cada personaje.

## Fase 5 — Voz continua con STT propio

1. Captura de audio con `MediaRecorder`/AudioWorklet y detección de actividad de voz (VAD) en el cliente.
2. STT de servidor en streaming (p. ej. Deepgram, AssemblyAI, Azure Speech o Google Cloud Speech) mediante una función con credenciales en variables de entorno.
3. Interrupción natural (*barge-in*): si el VAD detecta voz del participante mientras el personaje habla, se corta el audio y se procesa el nuevo turno.
4. Registro opcional de audio en Supabase Storage con la misma política de retención.

## Fase 6 — Conversación en tiempo real

Arquitectura objetivo: **WebRTC/WebSocket** entre navegador y un servicio de voz en tiempo real, manteniendo el motor como fuente de verdad:

```
Navegador ⇄ (audio en tiempo real) ⇄ Servicio de voz ⇄ Orquestador (motor de crisis + reglas) ⇄ LLM
```

- El orquestador expone al modelo una **herramienta** por intención (o una herramienta `registrar_intencion`) y devuelve las líneas/hechos autorizados; el modelo nunca decide hechos.
- Requiere un servicio con conexiones persistentes (las funciones de Netlify no mantienen WebSockets): p. ej. un contenedor en Fly.io/Render/Cloud Run o un proveedor de agentes de voz administrado.
- Evaluación: sin cambios (el motor ya registra intenciones, acciones y tiempos).

## Fase 7 — Integraciones

- Microsoft Teams (bot de reunión) para la modalidad de reunión, una vez validada la versión web.
- Telefonía real (p. ej. Twilio) **solo para llamadas al propio participante en ejercicios**; nunca hacia autoridades o terceros. Deshabilitado por defecto y con aprobación explícita.
