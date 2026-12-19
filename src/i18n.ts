import type { Locale } from './config.js';
import type { DocumentStatus } from './manifest.js';
import type { PdfConversionMethod } from './pdf/convert.js';

export type CalloutKind = 'note' | 'important' | 'caution' | 'tip';

export type ProcedureBlockKey = 'who' | 'before' | 'steps' | 'result' | 'onError';

export interface MandatoryChapterDef {
  id: string;
  label: string;
  keywords: string[];
  requiresMultipleRoles?: boolean;
}

export interface LintStrings {
  procedureBlocks: Record<ProcedureBlockKey, { label: string; keywords: string[] }>;
  mandatoryChapters: MandatoryChapterDef[];
  crossRefKeywords: string[];
  messages: {
    invalidConfig: (details: string) => string;
    missingImage: (imgPath: string) => string;
    missingLogo: (logoPath: string, configFile?: string) => string;
    tableMissingCaption: () => string;
    procedureMissingBlocks: (heading: string, missing: string[]) => string;
    orphanImage: (filename: string) => string;
    imageMissingRecipe: (imgPath: string) => string;
    invalidCaptureRecipe: (error: string) => string;
    unresolvedMarker: (marker: string) => string;
    unresolvedVariable: (varPath: string) => string;
    templatePlaceholder: (placeholder: string) => string;
    brokenReferenceSection: (ref: string) => string;
    brokenReferenceTable: (ref: string, total: number) => string;
    brokenReferenceFigure: (ref: string, total: number) => string;
    headingNumberingDuplicate: (num: string, firstLocation: number | string) => string;
    headingNumberingSkipped: (num: string, expected: string) => string;
    headingNumberingParentMismatch: (num: string, expectedParent: string) => string;
    missingMandatoryChapter: (chapterLabel: string) => string;
  };
}

export interface CliStrings {
  errorsHeading: string;
  warningsHeading: string;
  refsHeading: string;
  refsNone: string;
  refUnresolved: string;
  lintSummary: (errors: number, warnings: number) => string;
  lintClean: string;
  manualNotFound: (manualPath: string) => string;
  legacyDeprecationNotice: string;
  buildAbortedLint: (errors: number) => string;
  buildAbortedVars: (errors: number) => string;
  buildWarningsCount: (warnings: number) => string;
  buildNoDocuments: string;
  buildSelectDocError: (types: string[]) => string;
  buildOutWithAllError: string;
  docNotInManifest: (type: string, available: string[]) => string;
  invalidDocType: (type: string, valid: string[]) => string;
  buildSuccess: (
    outPath: string,
    counts: { chapters: number; figures: number; tables: number; callouts: number },
  ) => string;
  pdfResult: (method: PdfConversionMethod) => string;
  recaptureMissingBaseUrl: (configFile?: string) => string;
  recaptureNoShots: string;
  recaptureCaptured: (count: number) => string;
  recaptureFailed: (count: number) => string;
  statusTitle: string;
  statusPackageTitle: (product: string, version: string, codePrefix: string) => string;
  statusPackageCommit: (commit: string) => string;
  statusDocHeader: (type: string, code: string, version: string, status: string) => string;
  statusDocNoFiles: string;
  statusChapters: (present: number, mandatory: number, total: number) => string;
  statusProcedures: (count: number) => string;
  statusFigures: (count: number) => string;
  statusTables: (count: number) => string;
  statusCallouts: (count: number) => string;
  statusLint: (errors: number, warnings: number) => string;
  statusRecipes: (count: number) => string;
  statusLastBuild: (date: string | null) => string;
  initCreated: (filePath: string) => string;
  initSkipped: (filePath: string) => string;
  initDone: (created: number, skipped: number) => string;
  newMissingType: (valid: string[]) => string;
  newRequiresManifest: string;
  newManifestAdded: (type: string, manifestPath: string) => string;
  newManifestExists: (type: string, manifestPath: string) => string;
  newDone: (type: string, created: number, skipped: number) => string;
  migrateNoLegacyConfig: (legacyPath: string) => string;
  migrateTargetExists: (targetPath: string) => string;
  migrateMoved: (from: string, to: string) => string;
  migrateDone: (manifestPath: string) => string;
  optionRequiresArg: (opt: string) => string;
  unknownOption: (cmd: string, opt: string) => string;
  unknownCommand: (cmd: string) => string;
  usage: string;
}

export interface RecaptureStrings {
  invalidRecipe: (filePath: string, details: string, expectedShape: string) => string;
  invalidRecipeClipHint: string;
  roleMissingCredentialPair: (roleId: string, roleName: string, missingField: string) => string;
}

export interface I18nStrings {
  tocTitle: string;
  figuresTitle: string;
  tablesTitle: string;
  figureLabel: string;
  tableLabel: string;
  pageLabel: string;
  versionLabel: string;
  captionStyleName: string;
  fieldUpdateHint: string;
  documentStatuses: Record<DocumentStatus, string>;
  coverLabels: {
    code: string;
    version: string;
    date: string;
    audience: string;
    preparedBy: string;
    approvedBy: string;
    status: string;
    commit: string;
  };
  newSkeletonChapter: string;
  newSkeletonBody: string;
  callouts: Record<CalloutKind, string>;
  lint: LintStrings;
  recapture: RecaptureStrings;
  cli: CliStrings;
}

const PDF_MESSAGES: Record<Locale, Record<PdfConversionMethod, string>> = {
  es: {
    word: 'PDF generado con Microsoft Word (campos e índices actualizados).',
    libreoffice:
      'PDF generado con LibreOffice. Aviso: los índices y campos de Word pueden no haberse actualizado; abra el .docx en Microsoft Word y actualice los campos si es necesario.',
    none: 'No se encontró Microsoft Word ni LibreOffice (soffice). Solo se generó el .docx. Para obtener el PDF, instale LibreOffice o abra el .docx en Word, actualice todos los campos (Ctrl+E, F9) y exporte como PDF.',
  },
  en: {
    word: 'PDF generated with Microsoft Word (fields and indexes updated).',
    libreoffice:
      'PDF generated with LibreOffice. Warning: tables of contents, figures, and Word fields may not be updated; open the .docx in Microsoft Word to refresh fields if needed.',
    none: 'Neither Microsoft Word (Windows) nor LibreOffice (soffice) was found. Only the .docx was generated. To produce the PDF, install LibreOffice or open the .docx in Microsoft Word, update all fields (Ctrl+A, F9), and export as PDF.',
  },
};

const STRINGS: Record<Locale, I18nStrings> = {
  es: {
    tocTitle: 'Contenido',
    figuresTitle: 'Índice de figuras',
    tablesTitle: 'Índice de tablas',
    figureLabel: 'Figura',
    tableLabel: 'Tabla',
    pageLabel: 'Página',
    versionLabel: 'versión',
    captionStyleName: 'Pie de figura',
    fieldUpdateHint: 'Clic derecho > Actualizar campos para ver el índice.',
    documentStatuses: {
      draft: 'Borrador',
      review: 'En revisión',
      final: 'Final',
    },
    coverLabels: {
      code: 'Código del documento',
      version: 'Versión del documento',
      date: 'Fecha',
      audience: 'Dirigido a',
      preparedBy: 'Elaborado por',
      approvedBy: 'Revisado y aprobado por',
      status: 'Estado',
      commit: 'Commit entregado',
    },
    newSkeletonChapter: 'Resumen',
    newSkeletonBody: 'Complete el contenido de este documento.',
    callouts: {
      note: 'Nota',
      important: 'Importante',
      caution: 'Atención',
      tip: 'Consejo',
    },
    lint: {
      procedureBlocks: {
        who: { label: 'Quién', keywords: ['quien'] },
        before: { label: 'Antes de empezar', keywords: ['antes de empezar'] },
        steps: { label: 'Pasos', keywords: ['pasos'] },
        result: { label: 'Resultado', keywords: ['resultado'] },
        onError: { label: 'Si algo falla', keywords: ['si algo falla'] },
      },
      mandatoryChapters: [
        { id: 'introduction', label: 'Introducción', keywords: ['introduccion'] },
        { id: 'overview', label: 'Visión general', keywords: ['vision general', 'descripcion general'] },
        { id: 'common-tasks', label: 'Tareas comunes', keywords: ['tareas comunes'] },
        {
          id: 'role-guide',
          label: 'Guía por rol',
          keywords: ['guia por rol', 'por rol'],
          requiresMultipleRoles: true,
        },
        {
          id: 'permissions',
          label: 'Permisos por rol',
          keywords: ['permisos'],
          requiresMultipleRoles: true,
        },
        {
          id: 'troubleshooting',
          label: 'Problemas frecuentes y mensajes del sistema',
          keywords: ['problemas frecuentes', 'solucion de problemas', 'mensajes del sistema'],
        },
        { id: 'support', label: 'Soporte técnico', keywords: ['soporte'] },
        { id: 'glossary', label: 'Glosario', keywords: ['glosario'] },
        {
          id: 'version-history',
          label: 'Historial de versiones',
          keywords: ['historial de versiones', 'historial'],
        },
      ],
      crossRefKeywords: ['tabla', 'figura', 'secci[oó]n', 'cap[ií]tulo'],
      messages: {
        invalidConfig: (details) => `Configuración inválida: ${details}`,
        missingImage: (imgPath) =>
          `Imagen referenciada no existe: "${imgPath}". Verifique la ruta o ejecute "handover recapture".`,
        missingLogo: (logoPath, configFile = 'handover.config.yaml') =>
          `El logo configurado no existe: "${logoPath}". Verifique brand.logo en ${configFile}.`,
        tableMissingCaption: () =>
          'La tabla no tiene título. Agregue "Tabla: <título>" en la línea inmediatamente anterior.',
        procedureMissingBlocks: (heading, missing) =>
          `Al procedimiento "${heading}" le faltan bloques obligatorios: ${missing.join(', ')}.`,
        orphanImage: (filename) =>
          `Imagen huérfana en assets/: "${filename}" no está referenciada en el documento.`,
        imageMissingRecipe: (imgPath) =>
          `La imagen "${imgPath}" no tiene receta en captures/ ni está declarada en captures/static.txt.`,
        invalidCaptureRecipe: (error) =>
          `No se pudieron leer las recetas de captura en captures/: ${error}`,
        unresolvedMarker: (marker) =>
          `Marcador sin resolver encontrado: "${marker}". Complételo antes de entregar el manual.`,
        unresolvedVariable: (varPath) =>
          `Variable desconocida o sin valor: "{{${varPath}}}". Verifique handover.yaml.`,
        templatePlaceholder: (placeholder) =>
          `Marcador de plantilla sin completar: "${placeholder}". Reemplácelo con el valor real antes de entregar el manual.`,
        brokenReferenceSection: (ref) =>
          `Referencia rota: "${ref}" no corresponde a ningún título numerado del manual.`,
        brokenReferenceTable: (ref, total) =>
          `Referencia rota: "${ref}" fuera de rango (el manual tiene ${total} tabla(s) con título).`,
        brokenReferenceFigure: (ref, total) =>
          `Referencia rota: "${ref}" fuera de rango (el manual tiene ${total} figura(s)).`,
        headingNumberingDuplicate: (num, firstLocation) =>
          typeof firstLocation === 'string'
            ? `Numeración de título duplicada: "${num}" ya apareció en ${firstLocation}.`
            : `Numeración de título duplicada: "${num}" ya apareció en la línea ${firstLocation}.`,
        headingNumberingSkipped: (num, expected) =>
          `Numeración de título no consecutiva: se encontró "${num}", se esperaba "${expected}".`,
        headingNumberingParentMismatch: (num, expectedParent) =>
          `Numeración de título inconsistente: "${num}" no coincide con el padre actual "${expectedParent}".`,
        missingMandatoryChapter: (chapterLabel) =>
          `Falta el capítulo obligatorio "${chapterLabel}".`,
      },
    },
    recapture: {
      invalidRecipe: (filePath, details, expectedShape) =>
        `Receta de captura inválida "${filePath}":\n${details}\nEstructura esperada de la receta: ${expectedShape}`,
      invalidRecipeClipHint: 'se esperaba clip: { locator: string, padding?: number }',
      roleMissingCredentialPair: (roleId, roleName, missingField) =>
        `El rol "${roleId}" (${roleName}) debe definir tanto "userEnv" como "passwordEnv" en app.roles (falta "${missingField}").`,
    },
    cli: {
      errorsHeading: 'Errores',
      warningsHeading: 'Avisos',
      refsHeading: 'Referencias numéricas',
      refsNone: 'No se encontraron referencias numéricas.',
      refUnresolved: '(no encontrada)',
      lintSummary: (errors, warnings) => `Resultado del lint: ${errors} errores, ${warnings} avisos.`,
      lintClean: 'Sin errores ni avisos.',
      manualNotFound: (docDir) =>
        `No se encontraron archivos de documento en ${docDir}. Use archivos numerados (ej. 00-portada.md, 01-inicio.md), o un único index.md o manual.md.`,
      legacyDeprecationNotice:
        'Aviso: usando estructura antigua (handover.config.yaml + manual-usuario/). Ejecute "handover migrate" para migrar a handover.yaml.',
      buildAbortedLint: (errors) =>
        `Compilación cancelada: el lint encontró ${errors} error(es). Corríjalos antes de compilar.`,
      buildAbortedVars: (errors) =>
        `Compilación cancelada: se encontraron ${errors} variable(s) sin resolver.`,
      buildWarningsCount: (warnings) => `Avisos de lint: ${warnings}.`,
      buildNoDocuments:
        'El manifiesto no lista ningún documento. Agregue uno con "handover new <tipo>".',
      buildSelectDocError: (types) =>
        `Hay varios documentos en el paquete (${types.join(', ')}). Indique <tipo> o use --all.`,
      buildOutWithAllError:
        'No se puede usar --out junto con --all cuando hay varios documentos.',
      docNotInManifest: (type, available) =>
        `El documento "${type}" no está listado en handover.yaml. Disponibles: ${available.join(', ') || '(ninguno)'}.`,
      invalidDocType: (type, valid) =>
        `Tipo de documento desconocido: "${type}". Tipos válidos: ${valid.join(', ')}.`,
      buildSuccess: (outPath, { chapters, figures, tables, callouts }) =>
        `Generado ${outPath} (${chapters} capítulos, ${figures} figuras, ${tables} tablas, ${callouts} avisos)`,
      pdfResult: (method) => `[PDF:${method}] ${PDF_MESSAGES.es[method]}`,
      recaptureMissingBaseUrl: (configFile = 'handover.yaml') =>
        `Falta app.baseUrl en ${configFile}. Defina la URL base de la aplicación antes de ejecutar recapture.`,
      recaptureNoShots: 'No se encontraron recetas de captura que coincidan con los filtros.',
      recaptureCaptured: (count) => `Capturadas (${count}):`,
      recaptureFailed: (count) => `Fallidas (${count}):`,
      statusTitle: 'Estado del manual',
      statusPackageTitle: (product, version, codePrefix) =>
        `Paquete de entrega: ${product} v${version} (${codePrefix})`,
      statusPackageCommit: (commit) => `Commit entregado: ${commit}`,
      statusDocHeader: (type, code, version, status) =>
        `${type} [${code}] v${version} — ${status}`,
      statusDocNoFiles: 'Sin archivos .md todavía',
      statusChapters: (present, mandatory, total) =>
        `Capítulos obligatorios: ${present}/${mandatory} (${total} capítulos totales)`,
      statusProcedures: (count) => `Procedimientos: ${count}`,
      statusFigures: (count) => `Figuras: ${count}`,
      statusTables: (count) => `Tablas: ${count}`,
      statusCallouts: (count) => `Avisos (callouts): ${count}`,
      statusLint: (errors, warnings) => `Lint: ${errors} errores, ${warnings} avisos`,
      statusRecipes: (count) => `Recetas de captura: ${count}`,
      statusLastBuild: (date) => `Último build (.docx): ${date ?? 'sin compilar'}`,
      initCreated: (filePath) => `Creado: ${filePath}`,
      initSkipped: (filePath) => `Omitido (ya existe): ${filePath}`,
      initDone: (created, skipped) =>
        `Inicialización completada: ${created} archivo(s) creado(s), ${skipped} omitido(s).`,
      newMissingType: (valid) =>
        `Indique el tipo de documento: handover new <tipo>. Tipos válidos: ${valid.join(', ')}.`,
      newRequiresManifest:
        'El comando "new" requiere handover.yaml. Ejecute "handover migrate" primero.',
      newManifestAdded: (type, manifestPath) =>
        `Agregado "${type}" a ${manifestPath}.`,
      newManifestExists: (type, manifestPath) =>
        `"${type}" ya está listado en ${manifestPath}.`,
      newDone: (type, created, skipped) =>
        `Documento "${type}" listo: ${created} archivo(s) creado(s), ${skipped} omitido(s).`,
      migrateNoLegacyConfig: (legacyPath) =>
        `No se encontró configuración antigua en ${legacyPath}.`,
      migrateTargetExists: (targetPath) =>
        `Migración cancelada: el destino ya existe (${targetPath}).`,
      migrateMoved: (from, to) => `Movido: ${from} -> ${to}`,
      migrateDone: (manifestPath) =>
        `Migración completada. Revise los campos <...> de delivery en ${manifestPath}.`,
      optionRequiresArg: (opt) => `La opción ${opt} requiere un valor.`,
      unknownOption: (cmd, opt) => `Opción desconocida para ${cmd}: ${opt}`,
      unknownCommand: (cmd) => `Comando desconocido: "${cmd}".`,
      usage: `Uso: handover <comando> [opciones]

Comandos:
  init [--dir docs/handover]                                Crea handover.yaml y plantilla inicial
  new <tipo> [--dir docs/handover]                          Crea documents/<tipo>/ y lo agrega al manifiesto
  migrate [--dir docs/handover]                             Migra handover.config.yaml y manual-usuario/ a handover.yaml
  lint [<tipo>] [--dir docs/handover] [--refs]              Valida documento(s), variables, imágenes y estructura
  build [<tipo>] [--all] [--dir docs/handover] [--out <ruta>] [--no-pdf]
                                                            Compila documento(s) a Word (.docx) y PDF
  recapture [<tipo>] [--dir docs/handover] [--only <glob>] [--role <id>] [--headed]
                                                            Ejecuta las recetas de captura
  status [--dir docs/handover]                              Muestra el estado del paquete`,
    },
  },
  en: {
    tocTitle: 'Contents',
    figuresTitle: 'List of Figures',
    tablesTitle: 'List of Tables',
    figureLabel: 'Figure',
    tableLabel: 'Table',
    pageLabel: 'Page',
    versionLabel: 'version',
    captionStyleName: 'Figure Caption',
    fieldUpdateHint: 'Right-click > Update Field to view the index.',
    documentStatuses: {
      draft: 'Draft',
      review: 'In review',
      final: 'Final',
    },
    coverLabels: {
      code: 'Document code',
      version: 'Document version',
      date: 'Date',
      audience: 'Audience',
      preparedBy: 'Prepared by',
      approvedBy: 'Reviewed and approved by',
      status: 'Status',
      commit: 'Delivered commit',
    },
    newSkeletonChapter: 'Summary',
    newSkeletonBody: 'Complete the content of this document.',
    callouts: {
      note: 'Note',
      important: 'Important',
      caution: 'Caution',
      tip: 'Tip',
    },
    lint: {
      procedureBlocks: {
        who: { label: 'Who', keywords: ['who'] },
        before: { label: 'Before you start', keywords: ['before you start'] },
        steps: { label: 'Steps', keywords: ['steps'] },
        result: { label: 'Result', keywords: ['result'] },
        onError: { label: 'If something goes wrong', keywords: ['if something goes wrong'] },
      },
      mandatoryChapters: [
        { id: 'introduction', label: 'Introduction', keywords: ['introduction'] },
        { id: 'overview', label: 'Overview', keywords: ['overview'] },
        { id: 'common-tasks', label: 'Common tasks', keywords: ['common tasks'] },
        {
          id: 'role-guide',
          label: 'Guide by role',
          keywords: ['guide by role', 'role guide', 'by role'],
          requiresMultipleRoles: true,
        },
        {
          id: 'permissions',
          label: 'Role permissions',
          keywords: ['permissions'],
          requiresMultipleRoles: true,
        },
        {
          id: 'troubleshooting',
          label: 'Troubleshooting and system messages',
          keywords: ['troubleshooting', 'common problems', 'system messages'],
        },
        { id: 'support', label: 'Technical support', keywords: ['support'] },
        { id: 'glossary', label: 'Glossary', keywords: ['glossary'] },
        {
          id: 'version-history',
          label: 'Version history',
          keywords: ['version history', 'revision history', 'changelog'],
        },
      ],
      crossRefKeywords: ['table', 'figure', 'section', 'chapter'],
      messages: {
        invalidConfig: (details) => `Invalid configuration: ${details}`,
        missingImage: (imgPath) =>
          `Referenced image does not exist: "${imgPath}". Check the path or run "handover recapture".`,
        missingLogo: (logoPath, configFile = 'handover.config.yaml') =>
          `Configured logo does not exist: "${logoPath}". Check brand.logo in ${configFile}.`,
        tableMissingCaption: () =>
          'Table is missing a caption. Add "Table: <title>" on the line immediately above it.',
        procedureMissingBlocks: (heading, missing) =>
          `Procedure "${heading}" is missing required blocks: ${missing.join(', ')}.`,
        orphanImage: (filename) =>
          `Orphan image in assets/: "${filename}" is not referenced in the document.`,
        imageMissingRecipe: (imgPath) =>
          `Image "${imgPath}" has no capture recipe in captures/ and is not listed in captures/static.txt.`,
        invalidCaptureRecipe: (error) =>
          `Could not load capture recipes from captures/: ${error}`,
        unresolvedMarker: (marker) =>
          `Unresolved marker found: "${marker}". Resolve it before delivering the manual.`,
        unresolvedVariable: (varPath) =>
          `Unknown or empty variable: "{{${varPath}}}". Check handover.yaml.`,
        templatePlaceholder: (placeholder) =>
          `Unfilled template placeholder: "${placeholder}". Replace it with the real value before delivering the manual.`,
        brokenReferenceSection: (ref) =>
          `Broken reference: "${ref}" does not match any numbered heading in the manual.`,
        brokenReferenceTable: (ref, total) =>
          `Broken reference: "${ref}" is out of range (the manual has ${total} captioned table(s)).`,
        brokenReferenceFigure: (ref, total) =>
          `Broken reference: "${ref}" is out of range (the manual has ${total} figure(s)).`,
        headingNumberingDuplicate: (num, firstLocation) =>
          typeof firstLocation === 'string'
            ? `Duplicate heading number: "${num}" already appeared at ${firstLocation}.`
            : `Duplicate heading number: "${num}" already appeared on line ${firstLocation}.`,
        headingNumberingSkipped: (num, expected) =>
          `Non-consecutive heading number: found "${num}", expected "${expected}".`,
        headingNumberingParentMismatch: (num, expectedParent) =>
          `Mismatched heading number: "${num}" does not match the current parent "${expectedParent}".`,
        missingMandatoryChapter: (chapterLabel) =>
          `Missing mandatory chapter "${chapterLabel}".`,
      },
    },
    recapture: {
      invalidRecipe: (filePath, details, expectedShape) =>
        `Invalid capture recipe "${filePath}":\n${details}\nExpected recipe shape: ${expectedShape}`,
      invalidRecipeClipHint: 'expected clip: { locator: string, padding?: number }',
      roleMissingCredentialPair: (roleId, roleName, missingField) =>
        `Role "${roleId}" (${roleName}) must define both "userEnv" and "passwordEnv" in app.roles (missing "${missingField}").`,
    },
    cli: {
      errorsHeading: 'Errors',
      warningsHeading: 'Warnings',
      refsHeading: 'Numeric references',
      refsNone: 'No numeric references found.',
      refUnresolved: '(not found)',
      lintSummary: (errors, warnings) => `Lint result: ${errors} errors, ${warnings} warnings.`,
      lintClean: 'No errors or warnings.',
      manualNotFound: (docDir) =>
        `No document files found in ${docDir}. Use numbered files (e.g. 00-cover.md, 01-intro.md), or a single index.md or manual.md.`,
      legacyDeprecationNotice:
        'Warning: using legacy layout (handover.config.yaml + manual-usuario/). Run "handover migrate" to move to handover.yaml.',
      buildAbortedLint: (errors) =>
        `Build aborted: lint found ${errors} error(s). Fix them before building.`,
      buildAbortedVars: (errors) =>
        `Build aborted: found ${errors} unresolved variable(s).`,
      buildWarningsCount: (warnings) => `Lint warnings: ${warnings}.`,
      buildNoDocuments:
        'The manifest lists no documents. Add one with "handover new <type>".',
      buildSelectDocError: (types) =>
        `Multiple documents exist in the package (${types.join(', ')}). Specify <type> or use --all.`,
      buildOutWithAllError:
        'Cannot use --out together with --all when building multiple documents.',
      docNotInManifest: (type, available) =>
        `Document "${type}" is not listed in handover.yaml. Available: ${available.join(', ') || '(none)'}.`,
      invalidDocType: (type, valid) =>
        `Unknown document type: "${type}". Valid types: ${valid.join(', ')}.`,
      buildSuccess: (outPath, { chapters, figures, tables, callouts }) =>
        `Built ${outPath} (${chapters} chapters, ${figures} figures, ${tables} tables, ${callouts} callouts)`,
      pdfResult: (method) => `[PDF:${method}] ${PDF_MESSAGES.en[method]}`,
      recaptureMissingBaseUrl: (configFile = 'handover.yaml') =>
        `Missing app.baseUrl in ${configFile}. Set the application base URL before running recapture.`,
      recaptureNoShots: 'No capture recipes matched the provided filters.',
      recaptureCaptured: (count) => `Captured (${count}):`,
      recaptureFailed: (count) => `Failed (${count}):`,
      statusTitle: 'Manual status',
      statusPackageTitle: (product, version, codePrefix) =>
        `Delivery package: ${product} v${version} (${codePrefix})`,
      statusPackageCommit: (commit) => `Delivered commit: ${commit}`,
      statusDocHeader: (type, code, version, status) =>
        `${type} [${code}] v${version} — ${status}`,
      statusDocNoFiles: 'No .md files yet',
      statusChapters: (present, mandatory, total) =>
        `Mandatory chapters: ${present}/${mandatory} (${total} total chapters)`,
      statusProcedures: (count) => `Procedures: ${count}`,
      statusFigures: (count) => `Figures: ${count}`,
      statusTables: (count) => `Tables: ${count}`,
      statusCallouts: (count) => `Callouts: ${count}`,
      statusLint: (errors, warnings) => `Lint: ${errors} errors, ${warnings} warnings`,
      statusRecipes: (count) => `Capture recipes: ${count}`,
      statusLastBuild: (date) => `Last build (.docx): ${date ?? 'not built yet'}`,
      initCreated: (filePath) => `Created: ${filePath}`,
      initSkipped: (filePath) => `Skipped (already exists): ${filePath}`,
      initDone: (created, skipped) =>
        `Initialization complete: ${created} file(s) created, ${skipped} skipped.`,
      newMissingType: (valid) =>
        `Specify a document type: handover new <type>. Valid types: ${valid.join(', ')}.`,
      newRequiresManifest:
        'The "new" command requires handover.yaml. Run "handover migrate" first.',
      newManifestAdded: (type, manifestPath) =>
        `Added "${type}" to ${manifestPath}.`,
      newManifestExists: (type, manifestPath) =>
        `"${type}" is already listed in ${manifestPath}.`,
      newDone: (type, created, skipped) =>
        `Document "${type}" ready: ${created} file(s) created, ${skipped} skipped.`,
      migrateNoLegacyConfig: (legacyPath) =>
        `Legacy config not found at ${legacyPath}.`,
      migrateTargetExists: (targetPath) =>
        `Migration aborted: target already exists (${targetPath}).`,
      migrateMoved: (from, to) => `Moved: ${from} -> ${to}`,
      migrateDone: (manifestPath) =>
        `Migration complete. Review the <...> delivery fields in ${manifestPath}.`,
      optionRequiresArg: (opt) => `Option ${opt} requires a value.`,
      unknownOption: (cmd, opt) => `Unknown option for ${cmd}: ${opt}`,
      unknownCommand: (cmd) => `Unknown command: "${cmd}".`,
      usage: `Usage: handover <command> [options]

Commands:
  init [--dir docs/handover]                                Create handover.yaml and starter template
  new <type> [--dir docs/handover]                          Create documents/<type>/ and add it to the manifest
  migrate [--dir docs/handover]                             Migrate handover.config.yaml and manual-usuario/ to handover.yaml
  lint [<type>] [--dir docs/handover] [--refs]              Validate document(s), variables, images, and structure
  build [<type>] [--all] [--dir docs/handover] [--out <path>] [--no-pdf]
                                                            Compile document(s) to Word (.docx) and PDF
  recapture [<type>] [--dir docs/handover] [--only <glob>] [--role <id>] [--headed]
                                                            Run Playwright capture recipes
  status [--dir docs/handover]                              Show delivery package status summary`,
    },
  },
};

const CALLOUT_KEYWORD_MAP: Record<string, CalloutKind> = {
  nota: 'note',
  importante: 'important',
  atención: 'caution',
  atencion: 'caution',
  consejo: 'tip',
  note: 'note',
  important: 'important',
  caution: 'caution',
  tip: 'tip',
};

export function getStrings(locale: Locale): I18nStrings {
  return STRINGS[locale];
}

export function getPdfMessage(locale: Locale, method: PdfConversionMethod): string {
  return PDF_MESSAGES[locale][method];
}

export function parseCalloutKeyword(keyword: string): CalloutKind | undefined {
  return CALLOUT_KEYWORD_MAP[keyword.trim().toLowerCase()];
}
