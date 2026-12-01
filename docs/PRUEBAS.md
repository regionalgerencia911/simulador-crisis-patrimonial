# Pruebas

## Automatizadas (`npm test`)

`tests/engine.test.ts` — 25 pruebas:

- **Integridad** de los 5 escenarios: toda referencia (intenciones, hechos, acciones, personajes, eventos, patrones) es válida.
- **Clasificador**: reconoce significado con palabras distintas y distingue "no pague" de "pague".
- **Por escenario**: una ruta correcta que aprueba con el mejor desenlace, y rutas con errores críticos que reprueban.
- **Consecuencias**: llamar al celular de la víctima apaga el GPS y cambia el desenlace; no suspender la zona expone a otra unidad; no indicar "no contestar" provoca contacto con extorsionistas; ceder ante la directora queda registrado.
- **Coherencia del personaje**: el testigo en pánico no da el vehículo hasta ser contenido.
- **Dificultad**: eventos exclusivos por nivel.
- **Determinismo**: el mismo historial produce la misma calificación.

## Prueba de interfaz realizada

Flujo completo con navegador automatizado (Playwright, Chromium) en escritorio (1366×860) y móvil (390×844): inicio de sesión → asignación → llamada entrante → conversación → bitácora → acciones con nota → canales → cierre → reporte (98/100, aprobado), sin errores de consola. Se verificó además la llegada de una segunda llamada en ESC-01 adelantando el reloj 250 s.

## Lista de verificación manual (antes de producción)

- [ ] `/api/health` muestra `ai: true` (y `tts: true` si aplica).
- [ ] Inicio de sesión con cada rol; un participante no puede abrir `/panel`, `/asignar`, `/configuracion`.
- [ ] Un participante no ve resultados de otros (probar consultando por ID de reporte ajeno: debe responder "no encontrado").
- [ ] Gerente ve solo resultados de su región.
- [ ] Dictado por voz en Chrome/Edge de escritorio y en Android; voz del personaje audible.
- [ ] Con IA activa: el personaje no inventa datos fuera del guion (preguntar por placas, nombres, etc.).
- [ ] Llamada entrante a mitad del ejercicio, cambio de línea y colgar.
- [ ] Exportar PDF del reporte (Imprimir → Guardar como PDF).
- [ ] Asignar recuperación desde un reporte no aprobado.
- [ ] Ajustar ponderación y verificar que nuevas evaluaciones la usan.
- [ ] Registro de actividad muestra inicios de sesión, simulaciones y cambios.
