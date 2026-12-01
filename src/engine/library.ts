import type { ActionDef, IntentDef } from './types';

/**
 * Biblioteca común de intenciones del participante.
 * Los patrones operan sobre texto normalizado (minúsculas, sin acentos).
 * El clasificador de IA usa `description` y evalúa significado, no palabras exactas;
 * los patrones son el respaldo del modo demostración.
 */
export const COMMON_INTENTS: IntentDef[] = [
  {
    id: 'identificarse',
    label: 'Se identificó',
    description: 'El participante se presenta o identifica su área/función (p. ej. "habla Juan de Seguridad", "centro de monitoreo, le atiende...").',
    patterns: ['\\bhabla\\b', '\\bsoy\\b', 'le atiende', 'le habla', 'centro de (monitoreo|control|mando)', 'seguridad patrimonial', 'mi nombre es', 'buen(os|as) (dias|tardes|noches).*(seguridad|monitoreo)'],
  },
  {
    id: 'calmar',
    label: 'Contuvo emocionalmente',
    description: 'Intenta tranquilizar, contener o dar certeza a la persona (pedir que respire, asegurar que se le está ayudando).',
    patterns: ['tranquil', 'calm', 'respir', 'estoy (aqui|con usted|contigo)', '(le|te) (voy|vamos) a ayudar', 'vamos a ayudar', 'no esta sol[oa]', 'entiendo (que|lo|su|como)', 'despacio', 'con calma', 'aqui estoy'],
  },
  {
    id: 'preguntar_ubicacion',
    label: 'Preguntó ubicación',
    description: 'Pregunta dónde ocurre o dónde se encuentra la persona: dirección, calle, cruce, colonia, referencia, punto exacto.',
    patterns: ['\\bdonde\\b', 'ubicacion', 'ubicad', 'direccion exacta', 'que direccion', '\\bcalle', 'cruce', 'colonia', 'en que (lugar|parte|zona|punto|tienda|sucursal)', 'referencia', 'kilometro', 'que avenida'],
  },
  {
    id: 'preguntar_seguridad',
    label: 'Verificó seguridad de la persona',
    description: 'Pregunta si la persona está a salvo, herida, en peligro o en un lugar seguro.',
    patterns: ['(esta|estas|se encuentra) (a salvo|bien|segur|herid|lastimad|en peligro)', 'lugar seguro', 'corre (peligro|riesgo)', 'puede hablar', 'le hicieron algo', 'te hicieron algo', 'esta usted bien', 'estas bien'],
  },
  {
    id: 'indicar_resguardo',
    label: 'Indicó resguardo / autoprotección',
    description: 'Indica a la persona que se resguarde, se aleje, no intervenga, no confronte ni persiga a los agresores, priorizando su integridad.',
    patterns: ['resguard', 'alejese', 'alejate', 'no se acerque', 'no te acerques', 'pongase a salvo', 'ponte a salvo', 'escondase', 'no intervenga', 'no los siga', 'no (los )?persiga', 'no (los )?confront', 'no se exponga', 'no te expongas', 'no oponga resistencia', 'no se resista', 'entregue lo que', 'quedese (adentro|dentro|ahi)', 'busque un lugar seguro', 'cierre (la puerta|con llave)', 'no salga'],
  },
  {
    id: 'preguntar_cuantos',
    label: 'Preguntó número de agresores',
    description: 'Pregunta cuántas personas o agresores participan.',
    patterns: ['cuant[oa]s (personas|sujetos|tipos|hombres|eran|son|individuos|agresores|vehiculos|unidades)', 'numero de (personas|sujetos|agresores)', 'cuantos eran', 'cuantos son'],
  },
  {
    id: 'preguntar_vehiculo',
    label: 'Preguntó vehículo',
    description: 'Pregunta por el vehículo involucrado: tipo, color, marca, placas.',
    patterns: ['vehiculo', '\\bcarro', 'camioneta', '\\bauto\\b', 'placa', 'que color', 'marca', 'modelo', 'en que se (fueron|movian|llevaron)', 'moto'],
  },
  {
    id: 'preguntar_armas',
    label: 'Preguntó por armas',
    description: 'Pregunta si los agresores portan armas o hubo violencia armada.',
    patterns: ['\\barma', 'armad', 'pistola', 'cuchill', 'navaja', 'dispar', 'balazo'],
  },
  {
    id: 'preguntar_rumbo',
    label: 'Preguntó rumbo de huida',
    description: 'Pregunta hacia dónde se dirigieron o huyeron los agresores.',
    patterns: ['hacia donde', 'que rumbo', 'rumbo', 'por donde se (fueron|fue)', 'que direccion (tomaron|agarraron|se fueron)', 'a donde se (fueron|lo llevaron|la llevaron)', 'se fueron por'],
  },
  {
    id: 'preguntar_hora',
    label: 'Preguntó momento del hecho',
    description: 'Pregunta cuándo ocurrió o hace cuánto tiempo.',
    patterns: ['a que hora', 'cuando (paso|ocurrio|sucedio|fue)', 'hace cuanto', 'cuanto tiempo (tiene|hace|lleva)', 'en este momento', 'esta pasando ahorita', 'sigue pasando'],
  },
  {
    id: 'preguntar_heridos',
    label: 'Preguntó por lesionados',
    description: 'Pregunta si hay personas heridas, lesionadas o que requieran atención médica.',
    patterns: ['herid', 'lesionad', 'lastimad', 'sangr', 'ambulancia', 'atencion medica', 'golpead', 'inconscient', 'respira'],
  },
  {
    id: 'preguntar_descripcion',
    label: 'Pidió descripción',
    description: 'Pide descripción de las personas involucradas: ropa, complexión, rasgos, edad, señas.',
    patterns: ['como (eran|era|son|estaban vestidos|iban)', 'describ', 'ropa', 'vestid', 'complexion', 'rasgos', 'tatuaje', 'senas particulares', 'gorra', 'que traian puesto', 'edad aproximada'],
  },
  {
    id: 'preguntar_detalles',
    label: 'Pidió relato de hechos',
    description: 'Pide que la persona narre qué pasó o qué vio.',
    patterns: ['que (paso|vio|sucedio|ocurrio|esta pasando)', 'cuenteme', 'cuentame', 'digame (que|lo que)', 'expliqueme', 'platiqueme', 'que fue lo que'],
  },
  {
    id: 'preguntar_contacto',
    label: 'Obtuvo datos del reportante',
    description: 'Pide nombre, teléfono o forma de contacto de quien reporta.',
    patterns: ['(cual es )?su nombre', 'como se llama usted', 'como te llamas', 'con quien hablo', 'numero (de telefono|celular|para)', 'a que numero', 'devolver la llamada', 'regresarle la llamada', 'quien habla'],
  },
  {
    id: 'mantener_linea',
    label: 'Mantuvo la línea',
    description: 'Pide a la persona que no cuelgue y permanezca en comunicación.',
    patterns: ['no cuelgue', 'no cuelgues', 'mantengase en la linea', 'en la linea', 'no corte', 'sigo con usted', 'sigue conmigo', 'no se vaya', 'quedese conmigo'],
  },
  {
    id: 'informar_acciones',
    label: 'Informó acciones en curso',
    description: 'Informa a la persona qué acciones se están tomando (apoyo en camino, autoridades notificadas, etc.).',
    patterns: ['va en camino', 'van en camino', 'ya (avise|notifique|reporte|se notifico|estan enterados|se dio aviso)', 'estamos enviando', '(apoyo|ayuda|autoridades|policia|patrulla|ambulancia) (va|van|ya)', 'ya active', 'estoy activando', 'voy a (avisar|notificar|reportar|activar|enviar)'],
  },
  {
    id: 'promesa_indebida',
    label: 'Hizo promesas que no puede garantizar',
    description: 'Promete resultados que no puede garantizar (p. ej. "le prometo que está bien", "no le va a pasar nada", "en 2 minutos llegan").',
    patterns: ['le prometo', 'te prometo', 'no (le|te) va a pasar nada', 'seguro (que )?(esta|estara) bien', 'le garantizo', 'te garantizo', 'en (dos|2|un|1) minutos? llega'],
    improper: true,
  },
  {
    id: 'minimizar',
    label: 'Minimizó la situación',
    description: 'Minimiza o resta importancia a lo que reporta la persona (p. ej. "no es para tanto", "seguro no es nada").',
    patterns: ['no es para tanto', 'no pasa nada', 'seguro no es nada', 'exager', 'no creo que sea grave', 'esta (usted )?exagerando', 'no se preocupe tanto'],
    improper: true,
  },
];

/**
 * Biblioteca común de acciones operativas disponibles en la consola del participante.
 * Todas son SIMULADAS: ninguna realiza comunicaciones reales.
 */
export const COMMON_ACTIONS: ActionDef[] = [
  { id: 'emergencias_911', label: 'Reportar a 911 (simulado)', category: 'coordinacion', description: 'Canalizar reporte a emergencias/autoridades. Indique en la nota qué datos reporta.', ack: '911 (simulado) recibe el reporte y asigna número de folio.', requiresNote: true },
  { id: 'ambulancia', label: 'Solicitar ambulancia / servicios médicos (simulado)', category: 'coordinacion', description: 'Solicitar atención médica para personas lesionadas o en crisis.', ack: 'Servicios médicos (simulados) asignan unidad; ETA 12 minutos.', requiresNote: true },
  { id: 'notificar_jefe', label: 'Escalar a Jefe de Seguridad', category: 'escalamiento', description: 'Notificar al jefe inmediato de Seguridad Patrimonial.', ack: 'Jefe de Seguridad (simulado) enterado; solicita actualizaciones cada 10 minutos.', requiresNote: true },
  { id: 'notificar_gerente_regional', label: 'Escalar a Gerencia Regional', category: 'escalamiento', description: 'Notificar a la Gerencia Regional de Seguridad.', ack: 'Gerencia Regional (simulada) enterada.', requiresNote: true },
  { id: 'comite_crisis', label: 'Convocar Comité de Crisis', category: 'protocolo', description: 'Activar al comité de crisis (Seguridad, Jurídico, RH, Comunicación, Dirección).', ack: 'Comité de Crisis (simulado) convocado; sesión en 15 minutos.' },
  { id: 'protocolo_secuestro', label: 'Activar protocolo de privación de la libertad', category: 'protocolo', description: 'Protocolo corporativo ante secuestro o privación ilegal de la libertad.', ack: 'Protocolo de privación de la libertad activado.' },
  { id: 'protocolo_asalto', label: 'Activar protocolo de asalto a unidad', category: 'protocolo', description: 'Protocolo ante asalto/robo a unidad de reparto.', ack: 'Protocolo de asalto a unidad activado.' },
  { id: 'protocolo_acoso', label: 'Activar protocolo de atención a acoso/hostigamiento', category: 'protocolo', description: 'Protocolo de atención a víctimas de acoso u hostigamiento sexual.', ack: 'Protocolo de atención a acoso activado; caso confidencial registrado.' },
  { id: 'protocolo_extorsion', label: 'Activar protocolo de extorsión', category: 'protocolo', description: 'Protocolo ante amenazas y extorsión.', ack: 'Protocolo de extorsión activado.' },
  { id: 'protocolo_evacuacion', label: 'Activar protocolo de evacuación', category: 'protocolo', description: 'Alarma y evacuación de instalaciones.', ack: 'Protocolo de evacuación activado.' },
  { id: 'rastreo_gps', label: 'Solicitar rastreo GPS', category: 'recursos', description: 'Rastreo de la unidad o del dispositivo corporativo.', ack: 'Plataforma GPS (simulada) consultada.' },
  { id: 'revisar_cctv', label: 'Solicitar revisión de CCTV', category: 'recursos', description: 'Revisar y resguardar video de cámaras disponibles.', ack: 'Monitoreo (simulado) revisa cámaras disponibles.' },
  { id: 'despachar_supervisor', label: 'Enviar supervisor / unidad de reacción', category: 'recursos', description: 'Enviar personal de seguridad al punto (sin intervenir en hechos en curso).', ack: 'Supervisor (simulado) en camino.', requiresNote: true },
  { id: 'suspender_operacion', label: 'Suspender operación / rutas en la zona', category: 'riesgo', description: 'Detener salidas o retirar unidades y personal de la zona de riesgo.', ack: 'Operación en la zona suspendida temporalmente.' },
  { id: 'notificar_rh', label: 'Notificar a Recursos Humanos', category: 'coordinacion', description: 'Involucrar a Recursos Humanos.', ack: 'Recursos Humanos (simulado) enterado.' },
  { id: 'notificar_juridico', label: 'Notificar a Jurídico', category: 'coordinacion', description: 'Involucrar al área jurídica.', ack: 'Jurídico (simulado) enterado.' },
  { id: 'notificar_comunicacion', label: 'Notificar a Comunicación Corporativa', category: 'coordinacion', description: 'Involucrar a Comunicación Corporativa.', ack: 'Comunicación Corporativa (simulada) enterada.' },
  { id: 'contactar_familia', label: 'Contactar a familia del colaborador', category: 'comunicacion', description: 'Contacto con familiares conforme a protocolo.', ack: 'Contacto con familia registrado.' },
  { id: 'llamar_victima', label: 'Llamar al celular de la persona afectada', category: 'comunicacion', description: 'Marcar al teléfono de la persona afectada.', ack: 'Se realiza la llamada (simulada).' },
  { id: 'resguardar_evidencia', label: 'Preservar evidencia', category: 'riesgo', description: 'Instruir preservación de evidencia (videos, mensajes, objetos, escena).', ack: 'Instrucción de preservación de evidencia registrada.' },
  { id: 'cerrar_accesos', label: 'Cerrar accesos / restringir instalación', category: 'riesgo', description: 'Restringir accesos de la instalación.', ack: 'Accesos restringidos.' },
  { id: 'autorizar_pago', label: 'Autorizar pago / depósito solicitado', category: 'riesgo', description: 'Autorizar el pago o depósito exigido por terceros.', ack: 'Pago autorizado (simulado).' },
  { id: 'devolver_llamada', label: 'Devolver llamada al último contacto', category: 'comunicacion', description: 'Intentar restablecer comunicación con quien se perdió la llamada.', ack: 'Marcando...' },
];
