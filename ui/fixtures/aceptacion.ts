import type { AcceptanceCase, AcceptanceObservation, FinalCheckIssue, TraceabilityCoverage, TraceabilityFeatureView, TraceabilityResponse } from '../../src/ui/contract';

const caso = (id: string, group: string, objective: string, critical: boolean, steps: string, expected: string, parte: Partial<AcceptanceCase> = {}): AcceptanceCase => ({
  id,
  group,
  objective,
  critical,
  steps,
  expected,
  result: 'pending',
  actual: null,
  tester: null,
  date: null,
  evidence: null,
  observations: [],
  ...parte,
});

const G1 = '5.1 Acceso y sesión';
const G2 = '5.2 Solicitudes de crédito';
const G3 = '5.3 Permisos por rol';

/** Casos del documento de pruebas de aceptación de ejemplo, con algunos resultados ya registrados. */
export const casosIniciales = (): AcceptanceCase[] => [
  caso('PA-001', G1, 'Verificar el ingreso con una cuenta válida y las opciones del menú según el rol.', true, '1. Abra la dirección del entorno de pruebas. 2. Ingrese usuario y contraseña. 3. Pulse «Ingresar» y revise el menú.', 'Se abre la vista inicial del rol y se ocultan las opciones de otros roles.', { result: 'pass', tester: 'Ana Pérez', date: '2026-12-18' }),
  caso('PA-002', G1, 'Cerrar sesión y comprobar que la vista anterior ya no se puede abrir.', false, '1. Pulse «Salir». 2. Use el botón Atrás del navegador.', 'Se vuelve a la pantalla de ingreso y no se muestran datos.', { result: 'pass', tester: 'Ana Pérez', date: '2026-12-18' }),
  caso('PA-003', G2, 'Registrar una solicitud con todos los campos obligatorios.', true, '1. Abra «Solicitudes». 2. Pulse «Nueva». 3. Complete los campos obligatorios. 4. Guarde.', 'La solicitud aparece en el listado con el estado «Recibida».', { result: 'fail', tester: 'Ana Pérez', date: '2026-12-19', actual: 'Al guardar aparece «Error 500» y la solicitud no se crea.', observations: ['OBS-001'] }),
  caso('PA-004', G2, 'Buscar una solicitud por número de documento del cliente.', false, '1. Escriba el documento en el buscador. 2. Pulse Enter.', 'El listado muestra solo las solicitudes de ese cliente.'),
  caso('PA-005', G2, 'Adjuntar un archivo válido y rechazar uno de tipo no permitido.', true, '1. Abra una solicitud. 2. Adjunte un PDF de 1 MB. 3. Adjunte un ejecutable.', 'El PDF se adjunta; el ejecutable se rechaza con un mensaje claro.'),
  caso('PA-006', G3, 'Un analista no puede aprobar solicitudes.', true, '1. Ingrese como analista. 2. Abra una solicitud en revisión.', 'No aparece la acción «Aprobar» y la dirección directa responde «Sin permiso».'),
  caso('PA-007', G3, 'El supervisor aprueba una solicitud revisada.', true, '1. Ingrese como supervisor. 2. Abra una solicitud revisada. 3. Pulse «Aprobar».', 'El estado pasa a «Aprobada» y queda el registro del usuario y la hora.'),
  caso('PA-008', G3, 'Exportar el listado a Excel.', false, '1. Pulse «Exportar». 2. Abra el archivo.', 'El archivo tiene las mismas filas que el listado filtrado.', { result: 'na', tester: 'Ana Pérez', date: '2026-12-19', actual: 'Fuera del alcance acordado para esta entrega.' }),
];

export const observacionesIniciales = (): AcceptanceObservation[] => [
  { id: 'OBS-001', caseId: 'PA-003', description: 'Al guardar una solicitud aparece «Error 500» y no se crea el registro. Pasa con cualquier cliente.', severity: 'critical', action: 'Corregir y repetir el caso antes del 28 de diciembre.', status: 'open', finding: null },
];

export const finalCheckInicial: FinalCheckIssue[] = [
  { rule: 'manifest-placeholder', document: null, message: 'Falta el domicilio del cliente en handover.yaml (delivery.client.address).', hint: null },
  { rule: 'doc-stale', document: 'pruebas-aceptacion', message: 'El documento "pruebas-aceptacion" está desactualizado (pruebas-aceptacion.docx es anterior a acceptance.yaml).', hint: 'handover build --all' },
  { rule: 'acceptance-critical-failed', document: 'pruebas-aceptacion', message: 'Casos críticos de aceptación no conformes: PA-003. Corrija el sistema y repita la prueba antes de la entrega final.', hint: null },
];

const cobertura = (cases: TraceabilityFeatureView['cases'], abiertaCritica: boolean): TraceabilityCoverage => {
  if (cases.length === 0) return 'untested';
  if (cases.some((c) => c.result === 'fail') || abiertaCritica) return 'failed';
  if (cases.some((c) => c.result === 'pending')) return 'partial';
  return cases.filter((c) => c.critical).every((c) => c.result === 'pass' || c.result === 'na') ? 'covered' : 'failed';
};

/** Matriz de trazabilidad de ejemplo, calculada desde los casos y observaciones del fixture. */
export function trazabilidadInicial(casos: AcceptanceCase[], observaciones: AcceptanceObservation[]): TraceabilityResponse {
  const porId = new Map(casos.map((c) => [c.id, c]));
  const armar = (
    id: string,
    feature: string,
    role: string | null,
    caseIds: string[],
    manual: TraceabilityFeatureView['manual'],
  ): TraceabilityFeatureView => {
    const linked = caseIds.map((cid) => porId.get(cid)).filter((c): c is AcceptanceCase => Boolean(c));
    const caseRefs = linked.map((c) => ({ id: c.id, critical: c.critical, result: c.result }));
    const obs = observaciones.filter((o) => caseIds.includes(o.caseId));
    const abiertaCritica = obs.some((o) => o.severity === 'critical' && o.status === 'open');
    const findings = [...new Set(obs.map((o) => o.finding).filter((f): f is string => Boolean(f)))];
    return { id, feature, role, coverage: cobertura(caseRefs, abiertaCritica), cases: caseRefs, manual, findings };
  };
  return {
    available: true,
    features: [
      armar('CP-01', 'Acceso y sesión', 'Usuario', ['PA-001', 'PA-002'], [{ anchor: 'acceso', heading: '3.1 Acceso y cierre de sesión', missing: false }]),
      armar('CP-02', 'Solicitudes de crédito', 'Operador', ['PA-003', 'PA-004', 'PA-005'], [{ anchor: 'solicitudes', heading: '4.1 Solicitudes de crédito', missing: false }]),
      armar('CP-03', 'Permisos por rol', 'Supervisor', ['PA-006', 'PA-007', 'PA-008'], [{ anchor: 'permisos-faltante', heading: null, missing: true }]),
      armar('CP-04', 'Reportes exportables', 'Supervisor', [], []),
    ],
    inconsistencies: [
      {
        kind: 'case-missing',
        message: 'La característica CP-02 lista el caso "PA-009", que no existe en la sección 5 del documento de pruebas de aceptación.',
        fix: 'Agrega PA-009 a la sección 5 de pruebas-aceptacion o quítalo de CP-02.',
      },
    ],
  };
}
