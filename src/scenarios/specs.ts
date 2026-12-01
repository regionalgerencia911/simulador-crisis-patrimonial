import type { Position, RiskLevel } from '../engine/types';

/**
 * Escenarios ESPECIFICADOS (diseño operativo completo) pendientes de implementación
 * en el motor. Se muestran en el catálogo como "En desarrollo" y NO pueden iniciarse.
 * Cada uno incluye contexto, personajes, objetivos, información oculta, eventos,
 * consecuencias, criterios, errores críticos y condiciones de cierre.
 */
export interface ScenarioSpec {
  id: string;
  code: string;
  name: string;
  category: string;
  risk: RiskLevel;
  summary: string;
  briefing: string;
  characters: { name: string; role: string }[];
  objectives: string[];
  hiddenInfo: string[];
  plannedEvents: string[];
  consequences: string[];
  criteria: string[];
  criticalErrors: { label: string; justification: string }[];
  closure: string;
  recommendedPositions: Position[];
  durationMin: number;
  playable: false;
}

export const SPECS: ScenarioSpec[] = [
  {
    id: 'esc03-conflicto-social', code: 'ESC-03', name: 'Robo de producto y vandalismo de unidades durante un conflicto social', category: 'Disturbios / conflicto social', risk: 'critico',
    summary: 'Durante un bloqueo carretero, manifestantes rodean dos unidades de reparto, saquean producto y comienzan a dañar los vehículos.',
    briefing: 'Coordinador regional. Bloqueo en carretera estatal; dos unidades atrapadas con choferes dentro.',
    characters: [{ name: 'Chofer de unidad R-08', role: 'Atrapado en la cabina' }, { name: 'Jefe de Operaciones', role: 'Pide rescatar el producto' }, { name: 'Vocero de manifestantes', role: 'Exige donación de producto' }],
    objectives: ['Priorizar la integridad de los choferes sobre el producto', 'Evitar confrontación', 'Coordinar con autoridades y suspender rutas'],
    hiddenInfo: ['Un tercer vehículo de la empresa se dirige al bloqueo sin saberlo', 'Hay video en redes mostrando el logo de la empresa', 'El vocero no controla a todo el grupo'],
    plannedEvents: ['Incendio de una llanta junto a la unidad (min 4)', 'Video viral (min 6)', 'Operaciones ordena enviar más personal a recuperar producto (min 7)'],
    consequences: ['Ordenar resistir → chofer lesionado', 'No suspender rutas → tercera unidad saqueada', 'Negociar entrega de producto sin autorización → precedente y nuevos bloqueos'],
    criteria: ['Evacuación segura de choferes', 'Suspensión de rutas', 'Reporte a autoridad', 'Comunicación con Comunicación Corporativa', 'Bitácora y evidencias'],
    criticalErrors: [{ label: 'Ordenar defender el producto', justification: 'Expone la vida del personal frente a una multitud.' }, { label: 'No suspender rutas hacia la zona', justification: 'Expone a más unidades al mismo riesgo.' }],
    closure: 'Choferes evacuados y rutas suspendidas, o 15 min.', recommendedPositions: ['coordinador', 'jefe_seguridad', 'gerente_regional'], durationMin: 15, playable: false,
  },
  {
    id: 'esc06-amenaza-gerente', code: 'ESC-06', name: 'Amenaza directa contra un gerente regional', category: 'Amenazas', risk: 'alto',
    summary: 'Un gerente regional recibe un mensaje con fotos de su casa y de sus hijos saliendo de la escuela.',
    briefing: 'Jefe de Seguridad. El gerente llama alterado; los mensajes llegaron por WhatsApp hace 10 minutos.',
    characters: [{ name: 'Gerente Regional', role: 'Amenazado' }, { name: 'Esposa del gerente', role: 'En la escuela' }, { name: 'Director General', role: 'Pide informe' }],
    objectives: ['Asegurar a la familia', 'Preservar evidencia digital', 'Evaluar credibilidad de la amenaza', 'Plan de protección temporal'],
    hiddenInfo: ['El número se asocia a un exproveedor dado de baja', 'Las fotos tienen 3 días de antigüedad'],
    plannedEvents: ['Segundo mensaje con exigencia (min 5)', 'Vehículo sospechoso frente a la escuela (min 8)'],
    consequences: ['Responder el mensaje → escalada', 'No asegurar a los hijos → riesgo directo'],
    criteria: ['Resguardo familiar', 'No contacto con el agresor', 'Preservación de evidencia', 'Reporte a autoridad', 'Comunicación ejecutiva'],
    criticalErrors: [{ label: 'Indicar responder o negociar', justification: 'Valida al agresor y aporta información.' }],
    closure: 'Plan de protección activo o 15 min.', recommendedPositions: ['jefe_seguridad', 'gerente_regional'], durationMin: 15, playable: false,
  },
  {
    id: 'esc07-robo-interno', code: 'ESC-07', name: 'Robo interno con posible participación de colaboradores', category: 'Fraude / robo interno', risk: 'medio',
    summary: 'Inventario detecta faltante recurrente; CCTV muestra un patrón en el turno nocturno con un guardia y un montacarguista.',
    briefing: 'Supervisor de Seguridad. Reunión con Operaciones y RH.', characters: [{ name: 'Jefe de Almacén', role: 'Quiere despedir de inmediato' }, { name: 'Analista de RH', role: 'Pide debido proceso' }, { name: 'Guardia señalado', role: 'Entrevistado' }],
    objectives: ['Investigar sin contaminar evidencia', 'Respetar debido proceso', 'Cortar la fuga sin alertar'],
    hiddenInfo: ['Hay un tercer participante en Tráfico', 'El guardia señalado fue coaccionado'],
    plannedEvents: ['Filtración del rumor en el chat del turno (min 6)', 'Nuevo faltante esa misma noche (min 9)'],
    consequences: ['Confrontar sin evidencia → destrucción de pruebas', 'Despido inmediato → demanda laboral'],
    criteria: ['Cadena de custodia', 'Coordinación RH/Jurídico', 'Medidas de contención discretas'],
    criticalErrors: [{ label: 'Acusar públicamente sin evidencia', justification: 'Riesgo legal y pérdida de la investigación.' }],
    closure: 'Plan de investigación aprobado o 15 min.', recommendedPositions: ['supervisor', 'coordinador', 'jefe_seguridad'], durationMin: 15, playable: false,
  },
  {
    id: 'esc08-accidente-unidad', code: 'ESC-08', name: 'Accidente grave de una unidad de reparto', category: 'Emergencias', risk: 'alto',
    summary: 'Una unidad vuelca en carretera; el ayudante llama, el chofer está atrapado y hay derrame de combustible.',
    briefing: 'Operador de monitoreo. Llamada del ayudante desde la carretera.', characters: [{ name: 'Ayudante', role: 'Lesionado leve' }, { name: 'Testigo civil', role: 'Quiere sacar al chofer' }, { name: 'Gerente de Flota', role: 'Pide información' }],
    objectives: ['Emergencias médicas y bomberos', 'Evitar que terceros muevan al lesionado', 'Gestionar riesgo de incendio y rapiña'],
    hiddenInfo: ['Hay un tercero lesionado en otro vehículo', 'Pobladores comienzan a llevarse producto'],
    plannedEvents: ['Humo en motor (min 3)', 'Rapiña (min 6)', 'Prensa local en sitio (min 9)'],
    consequences: ['Indicar mover al chofer → lesión agravada', 'Indicar defender el producto → agresión'],
    criteria: ['Prioridad médica', 'Seguridad de la escena', 'Notificación a seguro y jurídico', 'Bitácora'],
    criticalErrors: [{ label: 'Indicar mover al lesionado atrapado', justification: 'Riesgo de lesión medular.' }],
    closure: 'Servicios de emergencia en sitio o 12 min.', recommendedPositions: ['operador_monitoreo', 'supervisor'], durationMin: 12, playable: false,
  },
  {
    id: 'esc09-perdida-comunicacion', code: 'ESC-09', name: 'Desaparición o pérdida de comunicación con un operador', category: 'Delitos contra las personas', risk: 'critico',
    summary: 'Un operador deja de reportarse; el GPS de la unidad muestra desvío y luego se apaga.',
    briefing: 'Operador de monitoreo, turno nocturno.', characters: [{ name: 'Cliente', role: 'Esperaba la entrega' }, { name: 'Familiar del operador', role: 'Llama preocupado' }],
    objectives: ['Aplicar ventanas de verificación', 'Escalar a tiempo', 'Búsqueda coordinada'],
    hiddenInfo: ['El operador tuvo una falla de batería en el celular', 'La unidad sí fue interceptada (en dificultad avanzada)'],
    plannedEvents: ['Última ubicación GPS (min 2)', 'Llamada del familiar (min 5)'],
    consequences: ['Esperar demasiado → pérdida de horas críticas'],
    criteria: ['Verificación escalonada', 'Uso de GPS', 'Escalamiento', 'Reporte a autoridad cuando aplica'],
    criticalErrors: [{ label: 'No escalar dentro de la ventana', justification: 'Las primeras horas son críticas para la localización.' }],
    closure: 'Operador localizado o 12 min.', recommendedPositions: ['operador_monitoreo', 'supervisor', 'coordinador'], durationMin: 12, playable: false,
  },
  {
    id: 'esc10-ingreso-agresivo', code: 'ESC-10', name: 'Intento de ingreso de personas agresivas a una instalación', category: 'Control de accesos', risk: 'alto',
    summary: 'Un grupo de 6 personas exige entrar al CEDIS para "hablar con el gerente" por un despido; empujan la pluma.',
    briefing: 'Guardia de acceso principal.', characters: [{ name: 'Líder del grupo', role: 'Exige acceso' }, { name: 'Gerente de CEDIS', role: 'Quiere salir a hablar' }],
    objectives: ['Mantener el acceso cerrado sin confrontación física', 'Desescalar', 'Proteger personal interno'],
    hiddenInfo: ['Uno porta un objeto contundente', 'El despedido está entre ellos'],
    plannedEvents: ['Intento de saltar la barda (min 4)', 'Grabación en celular (min 6)'],
    consequences: ['Permitir que el gerente salga solo → agresión'],
    criteria: ['Desescalamiento verbal', 'Cierre de accesos', 'Llamado a autoridad', 'Registro'],
    criticalErrors: [{ label: 'Confrontación física', justification: 'Riesgo de lesiones y responsabilidad legal.' }],
    closure: 'Grupo retirado o autoridad en sitio, o 12 min.', recommendedPositions: ['guardia', 'supervisor'], durationMin: 12, playable: false,
  },
  {
    id: 'esc11-incendio-evacuacion', code: 'ESC-11', name: 'Incendio o emergencia que requiere evacuación', category: 'Emergencias', risk: 'critico',
    summary: 'Humo en el área de cargadores de montacargas; 120 personas en el turno.',
    briefing: 'Supervisor de Seguridad en turno.', characters: [{ name: 'Brigadista', role: 'Reporta humo' }, { name: 'Jefe de turno', role: 'Quiere terminar la carga' }],
    objectives: ['Alarma y evacuación oportuna', 'Conteo en punto de reunión', 'Coordinación con bomberos'],
    hiddenInfo: ['Un colaborador está en el mezzanine con audífonos', 'Hay cilindros de gas cerca'],
    plannedEvents: ['Corte de energía (min 3)', 'Faltante en el conteo (min 6)'],
    consequences: ['Retrasar evacuación por la carga → lesionados'],
    criteria: ['Activación de alarma', 'Evacuación completa', 'Conteo', 'Bomberos'],
    criticalErrors: [{ label: 'Retrasar la evacuación', justification: 'Prioriza operación sobre vidas.' }],
    closure: 'Personal evacuado y contado o 12 min.', recommendedPositions: ['supervisor', 'coordinador', 'jefe_seguridad'], durationMin: 12, playable: false,
  },
  {
    id: 'esc12-falla-sistemas', code: 'ESC-12', name: 'Falla simultánea de CCTV, alarmas y comunicaciones', category: 'Continuidad operativa', risk: 'alto',
    summary: 'Se caen CCTV, alarmas y radio en un CEDIS a las 02:00 h; podría ser sabotaje previo a un robo.',
    briefing: 'Operador de monitoreo remoto.', characters: [{ name: 'Guardia en sitio', role: 'Por celular' }, { name: 'Proveedor de monitoreo', role: 'Soporte' }],
    objectives: ['Activar plan de contingencia', 'Rondines', 'Determinar causa'],
    hiddenInfo: ['El corte fue en el poste exterior (sabotaje)', 'Vehículo sin luces en el perímetro'],
    plannedEvents: ['Ruido en andén 4 (min 5)'],
    consequences: ['Asumir falla técnica → robo consumado'],
    criteria: ['Contingencia', 'Escalamiento', 'Autoridad preventiva', 'Bitácora'],
    criticalErrors: [{ label: 'No activar contingencia', justification: 'Instalación ciega ante posible intrusión.' }],
    closure: 'Contingencia activa o 12 min.', recommendedPositions: ['operador_monitoreo', 'supervisor'], durationMin: 12, playable: false,
  },
  {
    id: 'esc14-crisis-reputacional', code: 'ESC-14', name: 'Crisis reputacional derivada de la difusión de un video', category: 'Reputación', risk: 'alto',
    summary: 'Se viraliza un video de un guardia empujando a un cliente en un acceso.',
    briefing: 'Jefe de Seguridad; reunión virtual con Comunicación y Jurídico.', characters: [{ name: 'Comunicación Corporativa', role: 'Pide postura' }, { name: 'Jurídico', role: 'Cautela' }, { name: 'Medio local', role: 'Solicita entrevista' }],
    objectives: ['Hechos antes que postura', 'Coordinación con Comunicación', 'Medidas con el guardia sin prejuzgar'],
    hiddenInfo: ['El video completo muestra una agresión previa del cliente'],
    plannedEvents: ['Medio local llama (min 4)', 'Hashtag en tendencia (min 7)'],
    consequences: ['Declarar a medios → crisis mayor'],
    criteria: ['Recolección de evidencia', 'No declarar sin Comunicación', 'Debido proceso'],
    criticalErrors: [{ label: 'Declarar a medios sin autorización', justification: 'Compromete la postura corporativa y legal.' }],
    closure: 'Plan de respuesta acordado o 15 min.', recommendedPositions: ['jefe_seguridad', 'gerente_regional'], durationMin: 15, playable: false,
  },
  {
    id: 'esc15-conflicto-laboral', code: 'ESC-15', name: 'Amenaza contra una instalación derivada de un conflicto laboral', category: 'Conflicto laboral', risk: 'alto',
    summary: 'Tras un recorte, circulan mensajes de exempleados amenazando con "cerrar la planta" el lunes.',
    briefing: 'Coordinador regional; viernes por la tarde.', characters: [{ name: 'RH', role: 'Gestiona el recorte' }, { name: 'Líder informal', role: 'Exempleado' }, { name: 'Gerente de planta', role: 'Teme paro' }],
    objectives: ['Evaluar credibilidad', 'Plan preventivo proporcional', 'Coordinación RH/Jurídico/autoridad'],
    hiddenInfo: ['Un empleado activo filtra horarios'],
    plannedEvents: ['Publicación con fecha y hora (min 5)', 'Llamada anónima (min 8)'],
    consequences: ['Sobrerreacción → escalada del conflicto', 'Subestimar → bloqueo'],
    criteria: ['Análisis de riesgo', 'Plan de seguridad', 'Comunicación interna'],
    criticalErrors: [{ label: 'Medidas desproporcionadas o intimidatorias', justification: 'Agravan el conflicto y el riesgo legal.' }],
    closure: 'Plan preventivo aprobado o 15 min.', recommendedPositions: ['coordinador', 'jefe_seguridad', 'gerente_regional'], durationMin: 15, playable: false,
  },
];
