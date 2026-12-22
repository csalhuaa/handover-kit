import type { Locale } from './config.js';

/** Strings of the facts feature (blocks, check, CLI). Kept apart from the main catalogue. */
export interface FactsStrings {
  tbc: string;
  hidden: string;
  empty: string;
  yes: string;
  no: string;
  heuristic: string;
  profile: string;
  noDefault: string;
  blocks: {
    invalidArg: (raw: string, usage: string) => string;
    unknownService: (name: string, known: string[]) => string;
    noFileMatch: (pattern: string, known: string[]) => string;
    uncertain: (block: string, what: string, reasons: string[]) => string;
    incompleteEnvFile: (service: string, files: string[]) => string;
    missing: (block: string) => string;
    changesNoRange: (reason: string) => string;
    changesMore: (count: number, range: string) => string;
    captions: { variables: string; services: string; migrations: string; scripts: string; changes: string };
    headers: {
      variables: string[];
      services: string[];
      migrations: string[];
      scripts: string[];
      changes: string[];
      origin: string;
    };
    usage: { variables: string; services: string; migrations: string; scripts: string; changes: string };
    healthcheck: { none: string; disabled: string; present: string };
    type: Record<string, string>;
  };
  check: {
    missing: string;
    invalid: (details: string) => string;
    dirty: (files?: string[]) => string;
    commitMismatch: (factsShort: string, deliveredShort: string) => string;
    uncertain: (n: number) => string;
  };
  cli: {
    extracted: (out: string, c: { env: number; services: number; scripts: number; migrations: number; ci: number; commits: number; uncertain: number }, commit: string, dirty: boolean) => string;
    uncertainHeading: string;
    problemsHeading: string;
    contextWritten: (out: string, lines: number) => string;
    contextNeedsManifest: string;
    contextFactsMissing: string;
  };
  context: {
    title: string;
    indexNote: string[];
    product: string;
    delivered: string;
    stack: string;
    services: string;
    env: (total: number, required: number, codeOnly: number, secrets: number) => string;
    scripts: string;
    migrations: (n: number, dirs: number) => string;
    ci: string;
    changes: (commits: number, from: string, to: string) => string;
    changesNone: string;
    endpoints: (n: number) => string;
    tables: (n: number, cols: number) => string;
    deps: (n: number, direct: number) => string;
    tests: string;
    findings: (open: number, total: number) => string;
    documents: string;
    uncertain: (n: number) => string;
    uncertainItem: string;
    blocks: string;
    notExtracted: string;
    ambiguous: (fields: string) => string;
    stale: string;
  };
}

const es: FactsStrings = {
  tbc: '[por confirmar]',
  hidden: '(valor oculto)',
  empty: '(vacío)',
  yes: 'Sí',
  no: 'No',
  heuristic: 'heurístico',
  profile: 'perfil',
  noDefault: 'Sin valor por defecto',
  blocks: {
    invalidArg: (raw, usage) => `Argumentos no válidos en ${raw}. Uso: ${usage}`,
    unknownService: (name, known) => `El servicio "${name}" no existe en data/facts.json. Servicios: ${known.join(', ') || '(ninguno)'}`,
    noFileMatch: (pattern, known) => `Ningún archivo compose ni de variables coincide con archivo=${pattern}. Archivos conocidos: ${known.join(', ') || '(ninguno)'}`,
    uncertain: (block, what, reasons) => `${block}: ${what} se muestra como [por confirmar]: ${reasons.join('; ')}`,
    incompleteEnvFile: (service, files) =>
      `[[VARIABLES]]: el servicio "${service}" usa env_file (${files.join(', ')}) que no está en el repositorio: la lista de sus variables puede estar incompleta`,
    missing: (block) => `[[${block}]] necesita data/facts.json. Ejecute "handover extract facts" (o "handover sync").`,
    changesNoRange: (reason) => `[[CAMBIOS]]: ${reason}`,
    changesMore: (count, range) => `y ${count} cambios más; lista completa: git log ${range}`,
    captions: {
      variables: 'Variables de entorno',
      services: 'Servicios (docker compose)',
      migrations: 'Migraciones de base de datos',
      scripts: 'Scripts y comandos del proyecto',
      changes: 'Cambios incluidos en esta entrega (lista literal de commits)',
    },
    headers: {
      variables: ['Variable', 'Servicio', 'Requerida', 'Valor por defecto', 'Valor de ejemplo'],
      services: ['Servicio', 'Imagen / build', 'Puertos (host:contenedor)', 'Volúmenes', 'Depende de', 'Healthcheck', 'Reinicio / usuario'],
      migrations: ['Orden', 'Número', 'Migración', 'Directorio', 'Reversión'],
      scripts: ['Script', 'Comando', 'Ámbito'],
      changes: ['Tipo', 'Cambio', 'Commit', 'Referencias'],
      origin: 'Origen',
    },
    usage: {
      variables: '[[VARIABLES servicio=<nombre> archivo=<ruta|glob> requeridas origen=si codigo=si]]',
      services: '[[SERVICIOS archivo=<ruta|glob> origen=si]]',
      migrations: '[[MIGRACIONES origen=si]]',
      scripts: '[[SCRIPTS tipo=npm|make|just|task origen=si]]',
      changes: '[[CAMBIOS tipos=feat,fix,perf,security,refactor,docs,chore,other max=60]]',
    },
    healthcheck: { none: 'No declarado', disabled: 'Desactivado', present: 'Sí' },
    type: { feat: 'feat', fix: 'fix', perf: 'perf', security: 'security', refactor: 'refactor', docs: 'docs', chore: 'chore', other: 'otros' },
  },
  check: {
    missing: 'Un documento usa [[VARIABLES]], [[SERVICIOS]], [[MIGRACIONES]], [[SCRIPTS]] o [[CAMBIOS]] pero no existe data/facts.json. Ejecute "handover extract facts" (o "handover sync").',
    invalid: (details) => `data/facts.json no es válido: ${details}. Ejecute "handover extract facts".`,
    dirty: (files) => `data/facts.json se extrajo con cambios sin confirmar en el repositorio${files?.length ? ` (${files.slice(0, 5).join(', ')})` : ''}. Confirme los cambios y vuelva a ejecutar "handover extract facts".`,
    commitMismatch: (f, d) => `data/facts.json se extrajo del commit ${f}, pero la entrega es del commit ${d} (el código cambió). Ejecute "handover extract facts".`,
    uncertain: (n) => `data/facts.json tiene ${n} hecho(s) ambiguo(s) (uncertain). Los bloques los muestran como [por confirmar]: verifíquelos contra el código.`,
  },
  cli: {
    extracted: (out, c, commit, dirty) =>
      `Hechos extraídos en ${out}: ${c.env} variables, ${c.services} servicios, ${c.scripts} scripts, ${c.migrations} migraciones, ${c.ci} jobs de CI, ${c.commits} commits; ${c.uncertain} ambiguos (commit ${commit}${dirty ? ', con cambios sin confirmar' : ''}).`,
    uncertainHeading: 'Hechos ambiguos (se mostrarán como [por confirmar]):',
    problemsHeading: 'Archivos que no se pudieron leer:',
    contextWritten: (out, lines) => `Contexto escrito en ${out} (${lines} líneas).`,
    contextNeedsManifest: 'handover context requiere handover.yaml (modo manifiesto).',
    contextFactsMissing: 'No existe data/facts.json: se extraen ahora los hechos.',
  },
  context: {
    title: 'Contexto del proyecto (generado por handover context)',
    indexNote: [
      'Esto es un ÍNDICE para no re-explorar el repositorio, NO un sustituto de leer el código.',
      'Cada dato viene de un extractor literal (archivo:línea) y puede ser incorrecto o incompleto: verifíquelo contra el código antes de afirmarlo.',
      'Lo ambiguo está en "Por confirmar". Los bloques ([[VARIABLES]], [[SERVICIOS]], ...) insertan estas tablas en los documentos.',
    ],
    product: 'Producto',
    delivered: 'Entrega',
    stack: 'Pistas de stack (por archivos presentes)',
    services: 'Servicios (docker compose)',
    env: (t, r, c, s) => `Variables de entorno: ${t} (${r} sin valor por defecto en compose o requeridas, ${c} solo leídas en código [heurístico], ${s} con aspecto de secreto: valores no almacenados)`,
    scripts: 'Scripts',
    migrations: (n, d) => `Migraciones: ${n} en ${d} directorio(s)`,
    ci: 'CI',
    changes: (c, f, t) => `Cambios: ${c} commits entre ${f} y ${t}`,
    changesNone: 'Cambios: sin rango delimitado (falta delivery.previousCommit o un tag anterior)',
    endpoints: (n) => `Endpoints documentados (data/api.json): ${n}`,
    tables: (n, c) => `Tablas (data/schema.json): ${n} tablas, ${c} columnas`,
    deps: (n, d) => `Dependencias (data/dependencies.json): ${n} (${d} directas)`,
    tests: 'Resultados de pruebas',
    findings: (o, t) => `Hallazgos: ${o} abiertos de ${t}`,
    documents: 'Documentos',
    uncertain: (n) => `Por confirmar (${n})`,
    uncertainItem: '',
    blocks: 'Bloques disponibles: [[VARIABLES]] [[SERVICIOS]] [[MIGRACIONES]] [[SCRIPTS]] [[CAMBIOS]] [[ENDPOINTS]] [[ESQUEMA]] [[PRUEBAS]] [[HALLAZGOS]] [[DEPENDENCIAS]]',
    notExtracted: '(sin extraer)',
    ambiguous: (fields) => `(ambiguo: ${fields})`,
    stale: 'AVISO: data/facts.json es de otro commit que la entrega: ejecute "handover extract facts".',
  },
};

const en: FactsStrings = {
  tbc: '[to be confirmed]',
  hidden: '(value hidden)',
  empty: '(empty)',
  yes: 'Yes',
  no: 'No',
  heuristic: 'heuristic',
  profile: 'profile',
  noDefault: 'No default value',
  blocks: {
    invalidArg: (raw, usage) => `Invalid arguments in ${raw}. Usage: ${usage}`,
    unknownService: (name, known) => `Service "${name}" does not exist in data/facts.json. Services: ${known.join(', ') || '(none)'}`,
    noFileMatch: (pattern, known) => `No compose or variables file matches file=${pattern}. Known files: ${known.join(', ') || '(none)'}`,
    uncertain: (block, what, reasons) => `${block}: ${what} is shown as [to be confirmed]: ${reasons.join('; ')}`,
    incompleteEnvFile: (service, files) =>
      `[[VARIABLES]]: service "${service}" uses env_file (${files.join(', ')}) which is not in the repository: its variable list may be incomplete`,
    missing: (block) => `[[${block}]] needs data/facts.json. Run "handover extract facts" (or "handover sync").`,
    changesNoRange: (reason) => `[[CHANGES]]: ${reason}`,
    changesMore: (count, range) => `and ${count} more changes; full list: git log ${range}`,
    captions: {
      variables: 'Environment variables',
      services: 'Services (docker compose)',
      migrations: 'Database migrations',
      scripts: 'Project scripts and commands',
      changes: 'Changes included in this delivery (literal commit list)',
    },
    headers: {
      variables: ['Variable', 'Service', 'Required', 'Default value', 'Example value'],
      services: ['Service', 'Image / build', 'Ports (host:container)', 'Volumes', 'Depends on', 'Healthcheck', 'Restart / user'],
      migrations: ['Order', 'Number', 'Migration', 'Directory', 'Rollback'],
      scripts: ['Script', 'Command', 'Scope'],
      changes: ['Type', 'Change', 'Commit', 'References'],
      origin: 'Source',
    },
    usage: {
      variables: '[[VARIABLES service=<name> file=<path|glob> required source=yes code=yes]]',
      services: '[[SERVICES file=<path|glob> source=yes]]',
      migrations: '[[MIGRATIONS source=yes]]',
      scripts: '[[SCRIPTS kind=npm|make|just|task source=yes]]',
      changes: '[[CHANGES types=feat,fix,perf,security,refactor,docs,chore,other max=60]]',
    },
    healthcheck: { none: 'Not declared', disabled: 'Disabled', present: 'Yes' },
    type: { feat: 'feat', fix: 'fix', perf: 'perf', security: 'security', refactor: 'refactor', docs: 'docs', chore: 'chore', other: 'other' },
  },
  check: {
    missing: 'A document uses [[VARIABLES]], [[SERVICES]], [[MIGRATIONS]], [[SCRIPTS]] or [[CHANGES]] but data/facts.json does not exist. Run "handover extract facts" (or "handover sync").',
    invalid: (details) => `data/facts.json is not valid: ${details}. Run "handover extract facts".`,
    dirty: (files) => `data/facts.json was extracted with uncommitted changes in the repository${files?.length ? ` (${files.slice(0, 5).join(', ')})` : ''}. Commit them and run "handover extract facts" again.`,
    commitMismatch: (f, d) => `data/facts.json was extracted from commit ${f}, but the delivery is commit ${d} (the code changed). Run "handover extract facts".`,
    uncertain: (n) => `data/facts.json has ${n} ambiguous (uncertain) fact(s). Blocks show them as [to be confirmed]: verify them against the code.`,
  },
  cli: {
    extracted: (out, c, commit, dirty) =>
      `Facts extracted to ${out}: ${c.env} variables, ${c.services} services, ${c.scripts} scripts, ${c.migrations} migrations, ${c.ci} CI jobs, ${c.commits} commits; ${c.uncertain} ambiguous (commit ${commit}${dirty ? ', with uncommitted changes' : ''}).`,
    uncertainHeading: 'Ambiguous facts (shown as [to be confirmed]):',
    problemsHeading: 'Files that could not be read:',
    contextWritten: (out, lines) => `Context written to ${out} (${lines} lines).`,
    contextNeedsManifest: 'handover context requires handover.yaml (manifest mode).',
    contextFactsMissing: 'data/facts.json does not exist: extracting facts now.',
  },
  context: {
    title: 'Project context (generated by handover context)',
    indexNote: [
      'This is an INDEX so the repository is not re-explored, NOT a substitute for reading the code.',
      'Every item comes from a literal extractor (file:line) and may be wrong or incomplete: verify it against the code before asserting it.',
      'Anything ambiguous is under "To be confirmed". Blocks ([[VARIABLES]], [[SERVICES]], ...) insert these tables into the documents.',
    ],
    product: 'Product',
    delivered: 'Delivery',
    stack: 'Stack hints (from files present)',
    services: 'Services (docker compose)',
    env: (t, r, c, s) => `Environment variables: ${t} (${r} without a compose default or required, ${c} only read in code [heuristic], ${s} look like secrets: values not stored)`,
    scripts: 'Scripts',
    migrations: (n, d) => `Migrations: ${n} in ${d} directory(ies)`,
    ci: 'CI',
    changes: (c, f, t) => `Changes: ${c} commits between ${f} and ${t}`,
    changesNone: 'Changes: no range (delivery.previousCommit or an earlier tag is missing)',
    endpoints: (n) => `Documented endpoints (data/api.json): ${n}`,
    tables: (n, c) => `Tables (data/schema.json): ${n} tables, ${c} columns`,
    deps: (n, d) => `Dependencies (data/dependencies.json): ${n} (${d} direct)`,
    tests: 'Test results',
    findings: (o, t) => `Findings: ${o} open of ${t}`,
    documents: 'Documents',
    uncertain: (n) => `To be confirmed (${n})`,
    uncertainItem: '',
    blocks: 'Available blocks: [[VARIABLES]] [[SERVICES]] [[MIGRATIONS]] [[SCRIPTS]] [[CHANGES]] [[ENDPOINTS]] [[SCHEMA]] [[TESTS]] [[FINDINGS]] [[DEPENDENCIES]]',
    notExtracted: '(not extracted)',
    ambiguous: (fields) => `(ambiguous: ${fields})`,
    stale: 'WARNING: data/facts.json is from a different commit than the delivery: run "handover extract facts".',
  },
};

export function getFactsStrings(locale: Locale): FactsStrings {
  return locale === 'en' ? en : es;
}
