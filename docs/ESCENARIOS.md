# Catálogo de escenarios

## Jugables (MVP)

| Código | Escenario | Riesgo | Rutas y consecuencias principales |
|---|---|---|---|
| ESC-01 | Privación ilegal de la libertad en proceso de un gerente nivel 1 | Crítico | Testigo en pánico (datos solo tras contenerlo); llamar al celular de la víctima apaga el GPS; directora presiona para no llamar a la policía; corte de llamada; esposa recibe exigencia; información contradictoria (avanzado). Desenlaces: localizado / búsqueda activa / rastro perdido |
| ESC-02 | Asalto en proceso a unidad de reparto | Alto | Comunicación discreta mientras siguen los asaltantes; enviar personal en curso eleva el riesgo; otra unidad entra a la zona si no se suspende; gerente presiona para continuar ruta; rumor contra el chofer (avanzado) |
| ESC-04 | Colaboradora reporta acoso sexual | Alto | Revictimizar cierra a la víctima; el presunto agresor llega a la puerta; gerente de planta minimiza y pide nombres; confidencialidad; evidencia |
| ESC-05 | Amenazas y extorsionistas en el domicilio de un colaborador | Alto | Entra llamada desconocida (si no se indica no contestar, el colaborador entrega datos); foto de la nota; segundo colaborador con nota similar (patrón); patrulla al reportar |
| ESC-13 | Extorsión telefónica a una instalación | Alto | El extorsionista busca nombres, horarios y transferencia; segunda llamada con amenaza falsa; CCTV desmiente; la gerente considera pagar |

Cada uno cuenta con contexto, personajes, información oculta, reglas, eventos, consecuencias, criterios por competencia, errores críticos justificados, condiciones de escalamiento/estabilización/cierre y tres desenlaces.

## Especificados (siguiente fase)

ESC-03 Conflicto social y vandalismo · ESC-06 Amenaza a gerente regional · ESC-07 Robo interno · ESC-08 Accidente grave · ESC-09 Pérdida de comunicación con operador · ESC-10 Ingreso de personas agresivas · ESC-11 Incendio y evacuación · ESC-12 Falla simultánea de sistemas · ESC-14 Crisis reputacional por video · ESC-15 Amenaza por conflicto laboral.

Su diseño operativo está en `src/scenarios/specs.ts` y se muestra en el catálogo como "En desarrollo" (no se pueden iniciar).

## Cómo crear un escenario

**Opción A — código** (recomendada para escenarios oficiales): copie `src/scenarios/esc13-extorsion-telefonica.ts`, ajústelo y regístrelo en `src/scenarios/index.ts`. Agregue pruebas en `tests/engine.test.ts` con una ruta correcta y una ruta con errores críticos.

**Opción B — panel**: Catálogo → *Descargar plantilla JSON* (o *Exportar JSON* de un escenario) → editar → *Crear / importar escenario*. Se valida que todas las referencias existan antes de guardar.

### Reglas de diseño

1. **Hechos**: toda verdad del escenario es un `fact` con titular. El personaje solo puede decir lo que el motor revela.
2. **Reglas**: `when` (intención, acción, banderas, hechos, tiempo, riesgo, dificultad) → `effects`. Por defecto se disparan una vez; use `repeatLine` para respuestas a preguntas repetidas.
3. **Intenciones**: describa el significado (lo usa la IA) y agregue patrones amplios (los usa el modo demostración). Marque `improper: true` las conductas indebidas.
4. **Consecuencias**: use reglas de estado (`minElapsed` + `notFlag`) para castigar la inacción, y eventos condicionados para ramificar.
5. **Errores críticos**: solo conductas que en la operación real pondrían en riesgo vidas, la investigación o la empresa; siempre con justificación.
6. **Desenlaces**: ordenados del mejor al peor; el último no lleva `when`.
7. Use exclusivamente datos ficticios.
