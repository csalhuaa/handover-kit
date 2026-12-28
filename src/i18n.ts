import type { DestinationType, HandoverScope, MissingDatum, PlanPart } from './plan.js';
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
  diagramTooDense: (file: string, kind: 'flowchart' | 'er', count: number, max: number) => string;
  flowWithoutText: (file: string) => string;
  imageOutsidePackage: (file: string) => string;
  flowMarkOutdated: (capture: string) => string;
    missingLogo: (logoPath: string, configFile?: string) => string;
    tableMissingCaption: () => string;
    procedureMissingBlocks: (heading: string, missing: string[]) => string;
    orphanImage: (filename: string) => string;
    imageMissingRecipe: (imgPath: string) => string;
    invalidCaptureRecipe: (error: string) => string;
    unresolvedMarker: (marker: string) => string;
    openQuestion: (question: string) => string;
    brokenAnchor: (anchor: string) => string;
    pendingVerification: (missing: string) => string;
    unresolvedVariable: (varPath: string) => string;
    unresolvedRef: (ref: string, reason: 'doc' | 'excluded' | 'anchor' | 'number', docKey: string, anchor: string) => string;
    citesExcludedDoc: (varPath: string, docType: string) => string;
    notApplicable: string;
    refText: (number: string, title: string) => string;
    unresolvedVariableMissingDoc: (varPath: string, docType: string) => string;
    multilineVariableValue: (varPath: string) => string;
    variableInCode: (varPath: string) => string;
    templatePlaceholder: (placeholder: string) => string;
    groupedTemplatePlaceholders: (count: number, examples: string[]) => string;
    groupedUnresolvedMarkers: (count: number, examples: string[]) => string;
    groupedOpenQuestions: (count: number, examples: string[]) => string;
    groupedPendingVerifications: (count: number, examples: string[]) => string;
    lineExample: (line: number | undefined, token: string) => string;
    brokenReferenceSection: (ref: string) => string;
    brokenReferenceTable: (ref: string, total: number) => string;
    brokenReferenceFigure: (ref: string, total: number) => string;
    headingNumberingDuplicate: (num: string, firstLocation: number | string) => string;
    headingNumberingSkipped: (num: string, expected: string) => string;
    headingNumberingParentMismatch: (num: string, expectedParent: string) => string;
    missingMandatoryChapter: (chapterLabel: string) => string;
  };
}

export interface ManifestStrings {
  fileNotFound: string;
  neitherConfigExists: (manifestFile: string, legacyFile: string) => string;
  yamlParseError: (msg: string) => string;
  mustBeMapping: string;
  validationFailed: (details: string) => string;
  commitRequired: string;
  commitMustBeQuoted: string;
  codePrefixRequired: string;
  providerMembersFormat: string;
  credentialsInConfig: (key: string) => string;
  duplicateDocType: (type: string) => string;
  referenceDocNotFound: (refPath: string, resolvedPath: string) => string;
  referenceDocInvalid: (refPath: string, reason: string) => string;
  customIdRequired: string;
  customIdInvalid: (id: string) => string;
  customIdReserved: (id: string) => string;
  customTitleRequired: string;
  customCodeRequired: string;
  customCodeInvalid: (code: string) => string;
  customCodeDuplicate: (code: string) => string;
  customFieldsOnlyCustom: (type: string) => string;
  manualFieldsOnlyManual: (type: string) => string;
}

export interface FindingsStrings {
  severities: Record<'blocker' | 'high' | 'medium' | 'low', string>;
  statuses: Record<'open' | 'fixed' | 'accepted' | 'rejected', string>;
  verifiedLabel: string;
  validation: {
    yamlParseError: (msg: string, line?: number) => string;
    mustBeSequence: string;
    validationFailed: (details: string) => string;
    invalidId: string;
    duplicateId: (id: string, firstLine?: number) => string;
    commitMustBeQuoted: string;
    fixRequiredWhenFixed: string;
    fixCommitRequiredWhenFixed: string;
  };
}

export interface ResultsStrings {
  invalidSlug: (name: string) => string;
  fileNotFound: (filePath: string) => string;
  unsupportedFormat: (filePath: string) => string;
  gitRepoError: (repoDir: string, details: string) => string;
  invalidStoredFile: (filePath: string, details: string) => string;
  commitNotFound: (ref: string, repoDir: string) => string;
  explicitCommitNotice: (commit: string) => string;
  imported: (
    name: string,
    format: string,
    outPath: string,
    counts: { total: number; passed: number; failed: number; skipped: number },
    commit: string,
    dirty: boolean,
  ) => string;
  testUsage: string;
  testCommandRequired: string;
  testReportRequired: string;
  testDirtyTree: (files: string[]) => string;
  testReportMissing: (report: string, exitCode: number | null, cwd: string) => string;
  testStaleReportsIgnored: (count: number, report: string) => string;
  suiteErrorsWarning: (count: number) => string;
  testHeadChanged: (before: string, after: string) => string;
  testStarting: (command: string, cwd: string) => string;
  testNonZeroExit: (exitCode: number) => string;
  testSpawnError: (details: string) => string;
}

export interface DependenciesStrings {
  invalidDataFile: (filePath: string, details: string) => string;
  invalidNotesFile: (filePath: string, details: string) => string;
  extracted: (
    outPath: string,
    counts: { total: number; directProd: number; allProd: number; dev: number; noAssertion: number; skippedOptional?: number },
    commit: string,
    dirty: boolean,
  ) => string;
  exportedSpdx: (filePath: string) => string;
  exportedCycloneDx: (filePath: string) => string;
  nodeModulesMissingNotice: string;
  excludedWorkspacesNotice: (workspaces: string[]) => string;
  unknownLicensesNotice: (licenses: string[]) => string;
  sbomImported: (files: string[], tools: string[]) => string;
  sbomNoGraphNotice: (files: string[]) => string;
  sbomCommandFailed: (command: string, details: string) => string;
  sbomFileMissing: (file: string) => string;
  noSourceHint: string;
}

export interface SchemaStrings {
  dockerMissing: string;
  psqlMissing: string;
  urlEnvMissing: (name: string) => string;
  urlInvalid: (name: string) => string;
  containerFailed: (name: string, details: string) => string;
  engineUrlRequired: string;
  pgliteFailed: (details: string) => string;
  pgliteMigrateHint: string;
  migrateRequired: string;
  migrating: (command: string) => string;
  migrateFailed: (command: string, code: number, tail: string) => string;
  introspectionFailed: string;
  sqliteSourceRequired: string;
  sqliteUnavailable: (nodeVersion: string) => string;
  sqliteFileMissing: (file: string) => string;
  sqliteOpenFailed: (file: string, details: string) => string;
  sqlNoFiles: (patterns: string[]) => string;
  sqlFailed: (file: string, details: string) => string;
  roomDirMissing: (dir: string) => string;
  roomNoSchema: (dir: string) => string;
  roomJsonInvalid: (file: string, details: string) => string;
  roomImplNote: (files: string[]) => string;
  roomImplStale: (files: string[], commitDate: string) => string;
  roomStatementSkipped: (statement: string, details: string) => string;
  mysqlSourceRequired: string;
  mysqlConnectFailed: (details: string) => string;
  configMissing: string;
  invalidDataFile: (filePath: string, details: string) => string;
  invalidNotesFile: (filePath: string, details: string) => string;
  extracted: (outPath: string, tables: number, columns: number, functions: number, commit: string, dirty: boolean) => string;
}

export interface ApiStrings {
  configMissing: string;
  fileMissing: (location: string) => string;
  fetchFailed: (location: string, details: string) => string;
  notOpenApi: (location: string) => string;
  invalidDataFile: (filePath: string, details: string) => string;
  invalidNotesFile: (filePath: string, details: string) => string;
  skippedExternalRefs: (paths: string[]) => string;
  extracted: (outPath: string, operations: number, tags: number, commit: string, dirty: boolean) => string;
}

export interface BlocksStrings {
  agreements: { caption: string; headers: string[]; accepted: string; fix: string; none: string; pending: string; toAgree: string; undecidedQuestion: string; deadlineQuestion: string; provider: string };
  manuals: {
    none: string;
    one: (title: string, code: string, version: string) => string;
    several: string;
    caption: string;
    headers: [string, string, string];
  };
  captions: {
    deliverables: string;
    documents: string;
    findingsAll: string;
    findingsOpen: string;
    findingsFixed: string;
    tests: string;
    contacts: string;
    environments: string;
    parties: string;
    depsSummary: string;
    depsSummaryExcluded: (excluded: string[]) => string;
    depsDirect: string;
    depsByLicense: (licenses: string) => string;
  };
  plan: {
    destination: string;
    temporary: string;
    scope: string;
    accounts: string;
    support: string;
    channels: string;
    where: string;
    testers: string;
    /** Column titles of the two-column tables. */
    pair: [string, string];
    accountHeaders: [string, string, string];
    testerHeaders: [string, string, string];
    labels: Record<
      | 'destination' | 'service' | 'system' | 'domain' | 'https' | 'operator' | 'distribution'
      | 'platform' | 'url' | 'until' | 'moveData' | 'scope'
      | 'duration' | 'start' | 'covered' | 'excluded' | 'contact' | 'hours' | 'response'
      | 'where' | 'from' | 'to',
      string
    >;
    noTemporary: string;
    moveData: Record<'yes' | 'no', string>;
    noAccounts: string;
    coordination: string;
    tester: string;
    support_: string;
    supportRole: string;
    temporaryNote: string;
    workaround: (text: string) => string;
  };
  headers: {
    deliverables: [string, string, string, string];
    documents: [string, string, string, string];
    findings: [string, string, string, string, string];
    tests: [string, string, string, string, string, string, string];
    testsWithFiles: [string, string, string, string, string, string, string, string];
    contacts: [string, string, string, string];
    environments: [string, string, string];
    parties: [string, string, string, string, string];
    depsSummary: [string, string, string];
    depsDirect: [string, string, string, string, string];
    depsByLicense: [string, string, string, string, string, string];
  };
  depsTotalLabel: string;
  depsSkippedOptionalFootnote: (count: number) => string;
  depsKindDirectProd: string;
  depsKindTransitiveProd: string;
  depsKindDirectDev: string;
  emptyBlock: string;
  depsKindTransitiveDev: string;
  acceptance: {
    logCaption: string;
    logHeaders: [string, string, string, string, string];
    /** Labels of the checkbox line of the Estado column (the recorded result is marked). */
    checks: { pass: string; fail: string; na: string };
    obsCaption: string;
    obsHeaders: [string, string, string, string, string, string];
    severities: Record<'critical' | 'medium' | 'low', string>;
    statuses: Record<'open' | 'resolved', string>;
    findingRef: (id: string) => string;
    summaryCaption: string;
    summaryHeaders: [string, string];
    summaryRows: { total: string; critical: string; pass: string; fail: string; na: string; pending: string };
    traceCaption: string;
    traceHeaders: [string, string, string, string, string];
    traceManualMissing: string;
    traceResult: (counts: { total: number; pass: number; fail: number; na: number; pending: number }) => string;
  };
  defaultClientRole: string;
  taxIdLabel: string;
  defaultProviderRole: string;
  errors: {
    unknownBlock: (raw: string) => string;
    unexpectedArgs: (name: string, args: string) => string;
    invalidFilterArg: (raw: string) => string;
    invalidDepsArg: (raw: string) => string;
    missingDepsData: string;
    invalidSchemaArg: (raw: string) => string;
    unknownSchemaTable: (table: string) => string;
    ambiguousSchemaTable: (table: string) => string;
    invalidApiArg: (raw: string) => string;
    unknownApiTag: (tag: string) => string;
  };
  schema: {
    summaryCaption: string;
    pgliteNote: (serverVersion: string) => string;
    summaryHeaders: [string, string];
    summaryRows: { tables: string; columns: string; foreignKeys: string; checks: string; indexes: string; triggers: string; functions: string };
    columnsCaption: (table: string) => string;
    columnsHeaders: [string, string, string, string, string];
    yes: string;
    no: string;
    noDescription: string;
    functionsCaption: string;
    functionsHeaders: [string, string, string, string, string];
    relationsCaption: string;
    relationsHeaders: [string, string, string, string];
  };
  api: {
    summaryCaption: string;
    summaryHeaders: [string, string];
    total: string;
    tagCaption: (tag: string) => string;
    headers: [string, string, string, string];
    public: string;
    authenticated: string;
    noSummary: string;
    untagged: string;
    deprecated: string;
  };
}

export interface LayoutStrings {
  pageLabel: (n: number) => string;
  sectionLabel: (sec: string) => string;
  docLabel: string;
  tableWord: string;
  imageWord: string;
  wideTable: string;
  wideTableDetail: (table: string, widthCm: number, textWidthCm: number) => string;
  cellOverflow: string;
  cellOverflowDetail: (table: string, token: string, colWidthCm: number, count: number) => string;
  imageOverflow: string;
  imageOverflowDetail: (img: string, widthCm: number, heightCm: number, textWidthCm: number, textHeightCm: number) => string;
  imageSmall: string;
  imageSmallDetail: (img: string, widthCm: number) => string;
  orphanHeading: string;
  sparsePage: string;
  sparsePageDetail: (lines: number, refLines: number, pct: number) => string;
  longTable: string;
  longTableDetail: (table: string, start: number, end: number, span: number) => string;
  skippedPrefix: (reason: string) => string;
  skippedNoDocx: string;
  skippedNoPdf: string;
  skippedNoPdftotext: string;
  skippedPdfExtractFailed: string;
  noAlerts: string;
  reminder: string;
}

export interface CheckStrings {
  summary: (errors: number, warnings: number) => string;
  briefTotal: (errors: number, warnings: number) => string;
  clean: string;
  sourceCommitMissingConfig: string;
  sourceRepoNotGit: (repoDir: string) => string;
  sourceCommitUnset: string;
  sourceCommitNotFound: (commit: string, repoDir: string) => string;
  sourceHeadDiffers: (headShort: string, deliveredShort: string) => string;
  resultInvalid: (details: string) => string;
  resultCommitMismatch: (name: string, resultShort: string, deliveredShort: string) => string;
  resultDirty: (name: string, dirtyFiles?: string[]) => string;
  resultUnverifiedProvenance: (name: string) => string;
  dataInvalid: (relFile: string, details: string, extractor: 'dependencies' | 'schema' | 'api') => string;
  dataCommitMismatch: (relFile: string, dataShort: string, deliveredShort: string, extractor: 'dependencies' | 'schema' | 'api') => string;
  dataDirty: (relFile: string, extractor: 'dependencies' | 'schema' | 'api', dirtyFiles?: string[]) => string;
  depsNotesInvalid: (details: string) => string;
  depsMissingPurpose: (pkgName: string, version: string) => string;
  depsAttentionLicense: (pkgName: string, version: string, license: string) => string;
  depsNoAssertion: (
    workspace: string,
    count: number,
    vendors: Array<{ vendor: string; pattern: string; count: number }>,
    fromSbom?: boolean,
  ) => string;
  schemaUndescribed: (table: string, count: number, columns: string[]) => string;
  schemaNoteUnknownTable: (table: string) => string;
  schemaNoteAmbiguousTable: (table: string) => string;
  schemaMissing: string;
  depsInstallHint: string;
  moreIssues: (count: number) => string;
  codeCounts: (counts: string) => string;
  fixHints: {
    commitOutside: string;
    resultCommitOutside: (name: string | undefined) => string;
    schemaMissing: string;
    resultsImport: (name: string | undefined) => string;
  };
  apiMissing: string;
  apiNoSummary: (count: number, keys: string[]) => string;
  apiNoteStale: (key: string) => string;
  schemaNoteUnknownColumn: (table: string, column: string) => string;
  findingFixCommitMissing: (id: string) => string;
  findingFixCommitUnknown: (id: string, commit: string, repoDir: string) => string;
  findingFixNotInDelivery: (id: string, fixCommit: string, deliveredShort: string) => string;
  blockerFindingOpen: (id: string, title: string) => string;
  planUndecided: (part: string, documents: string[]) => string;
  deliveryUndecided: (name: string, key: string) => string;
  copyOutdated: (document: string, copies: string) => string;
  findingNotCited: (id: string, document: string) => string;
  agreementPending: (undecided: number, undated: number, documents: string) => string;
  deliveryMissing: (data: number, documents: number) => string;
  findingWithoutAgreement: (ids: string[]) => string;
  docDirMissing: (type: string, relDir: string) => string;
  docNotBuilt: (type: string, outFile: string) => string;
  pdfMissing: (type: string, pdfFile: string) => string;
  pdfStale: (type: string, pdfFile: string, docxFile: string) => string;
  readingTestMissing: (type: string) => string;
  readingTestStale: (type: string, flowFile: string) => string;
  completenessMissing: (type: string) => string;
  completenessStale: (type: string, newerFile: string) => string;
  completenessGap: (type: string, item: string) => string;
  readingTestInvalid: (type: string, file: string, problem: 'yaml' | 'shape') => string;
  completenessInvalid: (type: string, file: string, problem: 'yaml' | 'shape' | 'covered') => string;
  docStale: (type: string, outFile: string, newerSource: string) => string;
  manifestPlaceholder: (fieldPath: string, placeholder: string) => string;
  unknownFindingRef: (id: string) => string;
  reviewOpen: (count: number) => string;
  findingsMissing: string;
  unwritten: (count: number) => string;
  unwrittenDocs: (count: number) => string;
  reviewInvalid: (details: string) => string;
  acceptanceInvalid: (details: string) => string;
  acceptanceUnknownCase: (id: string, where: string) => string;
  acceptancePending: (pending: number, total: number) => string;
  acceptanceCriticalFailed: (ids: string[]) => string;
  acceptanceCriticalObservation: (ids: string[]) => string;
  traceCaseMissing: (featureId: string, caseId: string) => string;
  traceCaseOrphan: (caseId: string) => string;
  traceInconsistent: (caseId: string, featureId: string) => string;
  traceFeatureUntested: (featureId: string) => string;
  traceManualRefMissing: (ref: string, where: string) => string;
  traceManualExcluded: (key: string) => string;
}

export interface CliStrings {
  flowImages: (count: number, dir: string) => string;
  errorsHeading: string;
  warningsHeading: string;
  refsHeading: string;
  refsNone: string;
  refUnresolved: string;
  lintSummary: (errors: number, warnings: number) => string;
  lintTotal: (documents: number, errors: number, warnings: number) => string;
  lintClean: string;
  manualNotFound: (manualPath: string) => string;
  legacyDeprecationNotice: string;
  buildAbortedLint: (errors: number) => string;
  buildPreviousSetAside: (files: string[]) => string;
  buildPreviousStuck: (files: string[]) => string;
  buildAbortedVars: (errors: number) => string;
  buildAbortedBlocks: (errors: number) => string;
  buildWarningsCount: (warnings: number) => string;
  buildNoDocuments: string;
  buildSelectDocError: (types: string[]) => string;
  buildOutWithAllError: string;
  docNotInManifest: (type: string, available: string[]) => string;
  invalidDocType: (type: string, valid: string[]) => string;
  buildSkipped: (file: string) => string;
  buildSuccess: (
    outPath: string,
    counts: { chapters: number; figures: number; tables: number; callouts: number },
  ) => string;
  pdfResult: (method: PdfConversionMethod, fieldsUpdated?: boolean) => string;
  recaptureMissingBaseUrl: (configFile?: string) => string;
  recaptureMissingAndroid: (configFile?: string) => string;
  recaptureNoShots: string;
  recaptureCaptured: (count: number) => string;
  recaptureFailed: (count: number) => string;
  recaptureDumpHeader: (count: number) => string;
  recaptureDumpRequiresAndroid: string;
  resultsMissingSubcommand: string;
  resultsRequiresManifest: string;
  extractMissingSubcommand: string;
  extractRequiresManifest: string;
  setCommitRequiresManifest: string;
  setCommitNoSource: string;
  setCommitRefNotFound: (ref: string) => string;
  setCommitDirty: (files: string[]) => string;
  setCommitUnchanged: (commit: string) => string;
  setCommitDone: (previous: string, next: string) => string;
  setCommitStale: (items: string[]) => string;
  setCommitNothingStale: string;
  statusTitle: string;
  statusCheck: (errors: number, warnings: number) => string;
  statusPackageTitle: (product: string, version: string, codePrefix: string) => string;
  statusPackageCommit: (commit: string) => string;
  statusFindingsSummary: (
    total: number,
    open: number,
    bySeverity: Record<'blocker' | 'high' | 'medium' | 'low', number>,
  ) => string;
  statusFindingsNone: string;
  statusResultsHeading: string;
  statusResultsNone: string;
  statusResultLine: (
    name: string,
    format: string,
    counts: { total: number; passed: number; failed: number; skipped: number },
    commit: string,
    date: string,
    dirty: boolean,
  ) => string;
  statusDataHeading: string;
  statusDataNone: string;
  statusDataDependenciesLine: (
    relFile: string,
    counts: { total: number; directProd: number; allProd: number; dev: number; noAssertion: number },
    commit: string,
    date: string,
    dirty: boolean,
  ) => string;
  statusDataApiLine: (
    relFile: string,
    counts: { operations: number; tags: number },
    commit: string,
    date: string,
    dirty: boolean,
  ) => string;
  statusDataSchemaLine: (
    relFile: string,
    counts: { tables: number; columns: number; functions: number },
    commit: string,
    date: string,
    dirty: boolean,
  ) => string;
  statusDocHeader: (type: string, code: string, version: string, status: string) => string;
  statusDocNoFiles: string;
  statusChapters: (present: number, mandatory: number, total: number) => string;
  statusProcedures: (count: number) => string;
  statusFigures: (count: number) => string;
  statusTables: (count: number) => string;
  statusCallouts: (count: number) => string;
  statusLint: (errors: number, warnings: number) => string;
  statusRecipes: (count: number) => string;
  statusLastBuild: (date: string | null, fileName?: string) => string;
  initCreated: (filePath: string) => string;
  initSkipped: (filePath: string) => string;
  initDone: (created: number, skipped: number) => string;
  initBadDocs: (unknown: string[], valid: string[]) => string;
  initExists: (dir: string) => string;
  newMissingType: (valid: string[]) => string;
  newCustomProblems: (problems: string[]) => string;
  newCustomIdExists: (id: string) => string;
  newRequiresManifest: string;
  newManifestAdded: (type: string, manifestPath: string) => string;
  newManifestExists: (type: string, manifestPath: string) => string;
  newNoTemplateNotice: (type: string) => string;
  newDone: (type: string, created: number, skipped: number) => string;
    documentIncluded: (type: string) => string;
    documentExcluded: (type: string) => string;
    documentAlready: (type: string, included: boolean) => string;
    documentUnknown: (type: string, known: string[]) => string;
    newVariantOnlyDeployment: string;
    viewInvalid: (value: string, valid: string[]) => string;
    viewOnlyManual: string;
    manualNotFoundKey: (key: string, manuals: string[]) => string;
    manualUpdated: (key: string) => string;
    newVariantInvalid: (variant: string, valid: string[]) => string;
    newVariantWritten: (docDir: string) => string;
  migrateNoLegacyConfig: (legacyPath: string) => string;
  migrateTargetExists: (targetPath: string) => string;
  migrateMoved: (from: string, to: string) => string;
  migrateDone: (manifestPath: string) => string;
  optionRequiresArg: (opt: string) => string;
  unknownOption: (cmd: string, opt: string) => string;
  unknownCommand: (cmd: string) => string;
  doctor: DoctorStrings;
  initChecklist: string[];
  initChecklistInternal: string[];
  initChecklistTitle: string;
  usage: string;
}

export interface SyncStrings {
  line: Record<'up-to-date' | 'extracted' | 'skipped' | 'suggestion' | 'failed' | 'would-run', (name: string, detail: string) => string>;
  reason: {
    forced: string;
    missing: string;
    invalid: (details: string) => string;
    unknownRepoState: string;
    changed: (from: string, to: string) => string;
    byFlag: string;
    noLockfile: string;
    dockerUnavailable: string;
  };
  detail: (commit: string, dirty: boolean) => string;
  suggestSchema: (hints: string[], snippet: string) => string;
  suggestApi: (file: string, snippet: string) => string;
  noSchemaDetected: string;
  noApiDetected: string;
  suggestSbom: (hints: string[]) => string;
  skippedRef: (ref: string) => string;
  staleResult: (name: string, resultCommit: string, deliveredCommit: string, command: string) => string;
  summary: (extracted: number, upToDate: number, skipped: number, suggestions: number, failed: number, wouldRun: number) => string;
  unknownExtractor: (name: string, valid: string[]) => string;
  headNotDelivered: (head: string, delivered: string) => string;
}

export interface DoctorStrings {
  title: string;
  okTag: string;
  missingTag: string;
  warnTag: string;
  nodeOk: (v: string) => string;
  nodeFail: (v: string) => string;
  pdfWord: string;
  pdfLibre: (p: string, origin?: string) => string;
  pdfNone: string;
  chromiumOk: string;
  chromiumMissing: string;
  adbOk: (bin: string, source: string, devices: string[]) => string;
  adbMissing: string;
  dockerOk: (v: string) => string;
  dockerMissing: string;
  toolSource: (source: 'env' | 'config' | 'path' | 'known', envVar?: string) => string;
  toolInvalid: (where: string, value: string) => string;
  installWith: (command: string, envVar: string, configKey: string) => string;
  gitNone: string;
  gitOk: (sha: string, dirty: boolean) => string;
  packageNone: string;
  packageOk: (docs: number) => string;
  packageBroken: (msg: string) => string;
  summaryOk: string;
  summaryFail: string;
}

export interface RecaptureStrings {
  invalidRecipe: (filePath: string, details: string, expectedShape: string) => string;
  invalidAndroidRecipe: (filePath: string, details: string, expectedShape: string) => string;
  invalidRecipeClipHint: string;
  roleMissingCredentialPair: (roleId: string, roleName: string, missingField: string) => string;
  loginNoSession: (roleId: string) => string;
}

export interface DiagramsStrings {
  fileMissing: (file: string) => string;
  drawioMissing: (name: string) => string;
  chromiumMissing: (name: string) => string;
  renderFailed: (name: string, tool: string, detail: string) => string;
  staleUsed: (name: string, detail: string) => string;
  sourceMissing: (name: string) => string;
  invalidXml: (name: string, line: number, column: number, detail: string) => string;
  blankImage: (name: string) => string;
  buildFailed: (count: number) => string;
  rendered: (name: string) => string;
  cached: (name: string) => string;
  noDiagrams: string;
  orphaned: (paths: string[]) => string;
  pruned: (count: number) => string;
  summary: (rendered: number, cached: number, problems: number) => string;
  checkStale: (name: string) => string;
  checkMissing: (name: string) => string;
  checkFix: string;
  doctorOk: (bin: string, origin?: string) => string;
  doctorMissing: string;
  erCaption: (title: string | null) => string;
  erAutoGrouped: (tables: number, groups: number) => string;
  erUnrelated: (tables: string[]) => string;
  erEmpty: string;
}

export interface StampStrings {
  missingDocument: string;
  noRecord: (type: string) => string;
  invalid: (file: string, detail: string) => string;
  notAMap: string;
  recorded: (file: string, count: number) => string;
}

export interface SkillsStrings {
  usage: string;
  unknownSubcommand: (sub: string) => string;
  unknownTarget: (target: string, names: string[]) => string;
  sourceMissing: (dir: string) => string;
  installed: (count: number) => string;
  backedUp: (from: string, to: string) => string;
  skippedHeading: (count: number) => string;
  reasons: Record<'foreign' | 'link' | 'not-folder', string>;
  nothingInstalled: string;
}

export interface PlanStrings {
  /** What changes in an internal delivery: nobody is «el cliente». */
  internal: {
    partNames: Partial<PlanStrings['partNames']>;
    destinations: Partial<PlanStrings['destinations']>;
    questions: Partial<PlanStrings['questions']>;
    notApplicable: string;
    supportCaption: string;
  };
  partNames: Record<PlanPart, string>;
  destinations: Record<DestinationType, string>;
  /** Asked in the document where a decision, or one of its data, is still missing. */
  questions: Record<MissingDatum, string>;
  /** Same for the optional data of the delivery that nobody answered nor declared as not applying. */
  deliveryQuestions: Record<string, string>;
  /** Names of those data, for check messages. */
  deliveryNames: Record<string, string>;
  scopes: Record<HandoverScope, string>;
}

export interface I18nStrings {
  tocTitle: string;
  figuresTitle: string;
  tablesTitle: string;
  figureLabel: string;
  tableLabel: string;
  pageLabel: string;
  pageOf: string;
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
  newSkeleton: {
    purpose: { title: string; guide: string };
    contents: { title: string; guide: string };
    references: { title: string; guide: string; block: string };
  };
  callouts: Record<CalloutKind, string>;
  manifest: ManifestStrings;
  findings: FindingsStrings;
  results: ResultsStrings;
  dependencies: DependenciesStrings;
  schema: SchemaStrings;
  api: ApiStrings;
  blocks: BlocksStrings;
  check: CheckStrings;
  layout: LayoutStrings;
  lint: LintStrings;
  manualView: {
    same: string;
    unreadable: string;
    retake: (names: string[], phone: boolean) => string;
    drop: (names: string[], phone: boolean) => string;
    addPhone: string;
    removeSection: string;
    nothing: string;
  };
  recapture: RecaptureStrings;
  sync: SyncStrings;
  diagrams: DiagramsStrings;
  stamp: StampStrings;
  skills: SkillsStrings;
  plan: PlanStrings;
  ui: UiStrings;
  cli: CliStrings;
}

export interface UiStrings {
  highFindings: { title: (n: number) => string; detail: string };
  agreements: { title: (n: number) => string; detail: string };
  depsWithoutPurpose: (n: number) => string;
  notBuiltTitle: string;
  notBuiltBody: string;
  started: (url: string) => string;
  stopHint: string;
  reused: (url: string) => string;
  background: (url: string) => string;
  stopped: string;
  notRunning: string;
  stopFailed: string;
  startFailed: (cause: string) => string;
  invalidPort: (value: string) => string;
  unauthorized: string;
  invalidHost: string;
  invalidOrigin: string;
  notFound: string;
  methodNotAllowed: string;
  invalidQuery: (detail: string) => string;
  invalidJson: string;
  bodyTooLarge: string;
  pathDenied: string;
  fileNotFound: string;
  fileTooLarge: string;
  markerTitle: (marker: string) => string;
  docLine: (docTitle: string, line: number) => string;
  lineOnly: (line: number) => string;
  groupedOccurrences: (count: number) => string;
  reviewConflict: string;
  reviewNotFound: (id: string) => string;
  reviewInvalidBody: (details: string) => string;
  findingsConflict: string;
  findingsNotFound: (id: string) => string;
  findingsInvalidBody: (details: string) => string;
  acceptanceConflict: string;
  acceptanceCaseNotFound: (id: string) => string;
  acceptanceObservationNotFound: (id: string) => string;
  acceptanceInvalidBody: (details: string) => string;
  acceptanceAlreadyPromoted: (id: string, finding: string) => string;
  acceptancePromotedNote: (obsId: string, caseId: string, action: string | null) => string;
  notesConflict: (file: string) => string;
  notesInvalidBody: (details: string) => string;
  notesUnknownKey: (key: string) => string;
  documentNotFound: (type: string) => string;
  actionBusy: string;
  actionInvalid: (detail: string) => string;
  setupRequired: string;
  decisionNeedsOpenFinding: string;
  plan: {
    title: string;
    missing: (parts: string[]) => string;
    conflict: string;
    invalid: (details: string) => string;
    secret: string;
    badText: string;
    badDate: (value: string) => string;
    contactName: string;
    temporaryName: string;
    supportRole: string;
  };
  deliveryData: {
    title: string;
    missing: (n: number) => string;
    other: (placeholder: string) => string;
    commit: string;
    conflict: string;
    invalid: (details: string) => string;
    badDate: (value: string) => string;
    required: (key: string) => string;
    badPrefix: string;
    badText: string;
  };
  activity: {
    findings: string;
    delivery: string;
    notes: string;
    results: string;
    acceptance: string;
    data: string;
    other: string;
  };
  setupExists: string;
  setupInvalid: (field: string) => string;
  setupBlocked: (path: string) => string;
  actionMissingCli: string;
  actionNotFound: string;
  reviewCli: {
    usage: string;
    empty: string;
    emptyOpen: string;
    resolved: (id: string) => string;
    missingNote: string;
    stillAsked: (id: string, places: string[]) => string;
    missingId: string;
    outdated: string;
    decisions: { agent: string; person: string };
  };
  actions: {
    sync: string;
    syncForce: string;
    buildAll: string;
    buildDoc: (doc: string) => string;
    diagrams: string;
    check: string;
    lint: string;
    extractFacts: string;
  };
}

const PDF_MESSAGES: Record<Locale, Record<PdfConversionMethod, string>> = {
  es: {
    word: 'PDF generado con Microsoft Word (campos e índices actualizados).',
    libreoffice:
      'PDF generado con LibreOffice. Aviso: los índices y campos de Word pueden no haberse actualizado; abra el .docx en Microsoft Word y actualice los campos si es necesario.',
    docker:
      'PDF generado con LibreOffice en Docker. Aviso: los índices y campos de Word pueden no haberse actualizado; la imagen no tiene python3-uno.',
    none: 'No hay motor PDF disponible (Microsoft Word, LibreOffice o Docker). Solo se generó el .docx. Para obtener PDF: instale LibreOffice o Word, o active pdf.engine: docker en handover.yaml.',
  },
  en: {
    word: 'PDF generated with Microsoft Word (fields and indexes updated).',
    libreoffice:
      'PDF generated with LibreOffice. Warning: tables of contents, figures, and Word fields may not be updated; open the .docx in Microsoft Word to refresh fields if needed.',
    docker:
      'PDF generated with LibreOffice in Docker. Warning: Word fields and indexes may not be updated; the image lacks python3-uno.',
    none: 'No PDF engine available (Microsoft Word, LibreOffice or Docker). Only the .docx was generated. To get PDFs: install LibreOffice or Word, or set pdf.engine: docker in handover.yaml.',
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
    pageOf: 'de',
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
    newSkeleton: {
      purpose: {
        title: 'Propósito',
        guide: 'guía: Describa el propósito de este documento, su alcance y el público al que va dirigido.',
      },
      contents: {
        title: 'Contenido',
        guide: 'guía: Desarrolle el contenido principal de este documento con las secciones, tablas o procedimientos que correspondan.',
      },
      references: {
        title: 'Referencias',
        guide: 'guía: Liste los documentos relacionados y las fuentes de referencia. Puede conservar [[DOCUMENTOS]] para mostrar automáticamente los demás documentos del paquete.',
        block: '[[DOCUMENTOS]]',
      },
    },
    callouts: {
      note: 'Nota',
      important: 'Importante',
      caution: 'Atención',
      tip: 'Consejo',
    },
    manifest: {
      fileNotFound: 'Archivo no encontrado.',
      neitherConfigExists: (manifestFile, legacyFile) =>
        `Archivo no encontrado (no existe ni ${manifestFile} ni ${legacyFile}).`,
      yamlParseError: (msg) => `Error de sintaxis YAML: ${msg}`,
      mustBeMapping: 'El manifiesto debe contener un mapeo YAML.',
      validationFailed: (details) => `Validación fallida:\n${details}`,
      commitRequired: 'delivery.source.commit es obligatorio.',
      commitMustBeQuoted:
        'Debe ser una cadena entre comillas (ej. commit: "3117940"). YAML interpreta los SHAs numéricos o en notación científica sin comillas como números.',
      codePrefixRequired: 'delivery.codePrefix es obligatorio.',
      providerMembersFormat:
        'Debe ser una lista de textos con el formato "Nombre (Rol)" (p. ej. "Ana Pérez (Líder técnico)"), no objetos.',
      credentialsInConfig: (key) =>
        `No almacene credenciales en la configuración ("${key}"); use userEnv y passwordEnv en su lugar.`,
      duplicateDocType: (type) => `Tipo de documento duplicado "${type}" en el manifiesto.`,
      referenceDocNotFound: (refPath, resolvedPath) =>
        `No se encontró el documento de referencia "${refPath}" (esperado en ${resolvedPath}). Verifique brand.referenceDoc.`,
      referenceDocInvalid: (refPath, reason) =>
        `El documento de referencia "${refPath}" no es un archivo .docx/.dotx válido: ${reason}.`,
      customIdRequired: 'Un documento "personalizado" requiere "id" (identificador en minúsculas con guiones, p. ej. plan-capacitacion).',
      customIdInvalid: (id) => `El id "${id}" no es válido: use minúsculas, números y guiones (p. ej. plan-capacitacion).`,
      customIdReserved: (id) => `El id "${id}" coincide con un tipo de documento predefinido; elija otro.`,
      customTitleRequired: 'Un documento "personalizado" requiere "title".',
      customCodeRequired: 'Un documento "personalizado" requiere "code" (sigla en mayúsculas, p. ej. PC).',
      customCodeInvalid: (code) => `La sigla "${code}" no es válida: use de 1 a 6 letras mayúsculas o números (p. ej. PC).`,
      customCodeDuplicate: (code) => `La sigla "${code}" ya la usa otro documento del manifiesto.`,
      customFieldsOnlyCustom: (type) => `"id" y "code" solo se usan con type: personalizado (aquí type: ${type}).`,
      manualFieldsOnlyManual: (type) => `"view" y "application" solo se usan en un manual de usuario, no en "${type}".`,
    },
    findings: {
      severities: {
        blocker: 'Bloqueante',
        high: 'Alta',
        medium: 'Media',
        low: 'Baja',
      },
      statuses: {
        open: 'Abierto',
        fixed: 'Corregido',
        accepted: 'Aceptado',
        rejected: 'Rechazado',
      },
      verifiedLabel: 'Verificado',
      validation: {
        yamlParseError: (msg, line) =>
          line !== undefined
            ? `Error de sintaxis YAML (línea ${line}): ${msg}`
            : `Error de sintaxis YAML: ${msg}`,
        mustBeSequence: 'findings.yaml debe contener una lista YAML de hallazgos.',
        validationFailed: (details) => `Validación fallida:\n${details}`,
        invalidId: 'El id debe tener el formato H-001 (H- seguido de al menos 3 dígitos).',
        duplicateId: (id, firstLine) =>
          firstLine !== undefined
            ? `Id de hallazgo duplicado "${id}" (primera aparición en la línea ${firstLine}).`
            : `Id de hallazgo duplicado "${id}".`,
        commitMustBeQuoted:
          'Debe ser una cadena entre comillas (ej. commit: "c31710a"). YAML interpreta los SHAs numéricos o en notación científica sin comillas como números.',
        fixRequiredWhenFixed: 'Los hallazgos con status "fixed" requieren el campo fix.',
        fixCommitRequiredWhenFixed: 'Los hallazgos con status "fixed" requieren fix.commit.',
      },
    },
    results: {
      invalidSlug: (name) =>
        `Nombre de resultado inválido "${name}". Use un slug (solo minúsculas, dígitos y guiones, ej. backend-unit).`,
      fileNotFound: (filePath) => `Archivo de resultados no encontrado: ${filePath}.`,
      unsupportedFormat: (filePath) =>
        `Formato de resultados no reconocido en ${filePath}. Formatos soportados: JUnit XML, Vitest JSON, Jest JSON y Playwright JSON.`,
      gitRepoError: (repoDir, details) =>
        `No se pudo leer el estado de Git en ${repoDir}: ${details}`,
      invalidStoredFile: (filePath, details) =>
        `Archivo de resultado inválido (${filePath}): ${details}`,
      commitNotFound: (ref, repoDir) => `El commit indicado con --commit ("${ref}") no existe en el repositorio (${repoDir}).`,
      explicitCommitNotice: (commit) =>
        `Resultados atribuidos al commit ${commit} indicado con --commit (sin cambios sin confirmar). Asegúrese de que las pruebas se ejecutaron en ese commit.`,
      imported: (name, format, outPath, { total, passed, failed, skipped }, commit, dirty) =>
        `Importado "${name}" (${format}) -> ${outPath} (${total} total, ${passed} aprobadas, ${failed} fallidas, ${skipped} omitidas · commit ${commit}${dirty ? ' · cambios sin confirmar' : ''})`,
      testUsage:
        'Uso: handover test <nombre> --report <archivo|carpeta|glob> [--allow-dirty] [--cwd <ruta>] [--dir docs/handover] -- <comando...>',
      testCommandRequired:
        'Falta el comando de pruebas. Escríbalo después de "--", por ejemplo: handover test api --report reports/junit.xml -- pnpm test',
      testReportRequired:
        'Falta --report <archivo>: el comando de pruebas debe escribir un informe JUnit/Vitest/Jest/Playwright y se indica aquí su ruta.',
      testDirtyTree: (files) =>
        `El árbol de trabajo tiene cambios fuera de docs/handover${files.length > 0 ? `: ${files.join(', ')}` : ''}. Confirme los cambios para que las pruebas queden atadas a un commit, o use --allow-dirty (el resultado quedará marcado como dirty).`,
      testStaleReportsIgnored: (count, report) =>
        `Se ignoraron ${count} archivo(s) de ${report} anteriores a esta ejecución (informes antiguos, no son evidencia de esta corrida).`,
      testReportMissing: (report, exitCode, cwd) =>
        `El comando terminó${exitCode === null ? '' : ` con código ${exitCode}`} sin generar el informe ${report}. Revise que el comando escriba el informe en esa ruta. --report se resuelve respecto a --cwd (o a la raíz del repositorio); aquí es ${cwd}. Si el informe se escribe en otro directorio, use --cwd <dir>.`,
      suiteErrorsWarning: (count) =>
        `${count} ${count === 1 ? 'suite de pruebas no pudo ejecutarse' : 'suites de pruebas no pudieron ejecutarse'} (error al cargarlas, por ejemplo un módulo inexistente); se cuentan como fallos. Revise la salida del comando.`,
      testHeadChanged: (before, after) =>
        `HEAD cambió durante la ejecución de las pruebas (${before} -> ${after}); no se registra el resultado.`,
      testStarting: (command, cwd) => `Ejecutando pruebas: ${command} (en ${cwd})`,
      testNonZeroExit: (exitCode) =>
        `El comando terminó con código ${exitCode}; el resultado se registró igualmente (pruebas fallidas son resultados).`,
      testSpawnError: (details) => `No se pudo ejecutar el comando de pruebas: ${details}`,
    },
    dependencies: {
      invalidDataFile: (filePath, details) =>
        `Archivo de datos de dependencias inválido (${filePath}): ${details}`,
      invalidNotesFile: (filePath, details) =>
        `Archivo de notas de dependencias inválido (${filePath}): ${details}`,
      extracted: (outPath, { total, directProd, allProd, dev, noAssertion, skippedOptional }, commit, dirty) => {
        const skippedPart = skippedOptional ? `, ${skippedOptional} opcionales omitidos` : '';
        return `Extraídas dependencias -> ${outPath} (${directProd} directas prod, ${allProd} prod totales, ${dev} dev, ${total} total, ${noAssertion} NOASSERTION${skippedPart} · commit ${commit}${dirty ? ' · cambios sin confirmar' : ''})`;
      },
      exportedSpdx: (filePath) => `Exportado SPDX 2.3 -> ${filePath}`,
      exportedCycloneDx: (filePath) => `Exportado CycloneDX 1.5 -> ${filePath}`,
      nodeModulesMissingNotice:
        'Aviso: no se encontró node_modules; se extrajo el grafo con licencia NOASSERTION. Instale las dependencias primero para leer las licencias.',
      excludedWorkspacesNotice: (workspaces) =>
        `Aviso: workspaces excluidos: ${workspaces.join(', ')}.`,
      unknownLicensesNotice: (licenses) =>
        `Aviso: se encontraron cadenas de licencia no reconocidas como SPDX estándar (se conservaron tal cual): ${licenses.join(', ')}.`,
      sbomImported: (files, tools) =>
        `SBOM importado: ${files.join(', ')}${tools.length > 0 ? ` (generado con ${tools.join('; ')})` : ''}.`,
      sbomNoGraphNotice: (files) =>
        `Aviso: ${files.join(', ')} no trae grafo de dependencias; todos los paquetes se marcaron como directos. Regenérelo con un generador que lo incluya (CycloneDX con "dependencies" o SPDX con relaciones DEPENDS_ON).`,
      sbomCommandFailed: (command, details) => `El comando de SBOM falló (${command}): ${details}`,
      sbomFileMissing: (file) =>
        `No existe el SBOM ${file} (dependencies.sbom). Genérelo (dependencies.sbomCommand) o corrija la ruta.`,
      noSourceHint:
        'No hay lockfile de Node ni SBOM. Para otros ecosistemas (Gradle, Maven, Python, Go...) genere un SBOM y use `handover extract dependencies --from <archivo>` o configure dependencies.sbom en handover.yaml.',
    },
    schema: {
      dockerMissing:
        'No se encontró Docker en funcionamiento. Inícielo, o defina schema.urlEnv en handover.yaml para usar una base existente.',
      psqlMissing: 'No se encontró psql en el PATH; es necesario para leer una base indicada con schema.urlEnv.',
      urlEnvMissing: (name) => `La variable de entorno ${name} (schema.urlEnv) no está definida.`,
      urlInvalid: (name) => `La variable de entorno ${name} no contiene una URL de conexión válida.`,
      containerFailed: (name, details) => `No se pudo iniciar la base temporal (${name}): ${details}`,
      engineUrlRequired: 'schema.engine: url requiere schema.urlEnv (la variable de entorno con la URL de la base).',
      pgliteFailed: (details) =>
        `No se pudo iniciar la base temporal embebida (PGlite): ${details}\nPuede usar schema.engine: docker o schema.urlEnv en handover.yaml.`,
      pgliteMigrateHint:
        'Si el proyecto usa extensiones no soportadas por PGlite (p. ej. PostGIS) o funciones exclusivas de un Postgres completo, defina schema.engine: docker o schema.urlEnv en handover.yaml.',
      migrateRequired:
        'Defina schema.migrate en handover.yaml (el comando de migraciones del proyecto) o schema.urlEnv para leer una base existente.',
      migrating: (command) => `Aplicando migraciones en una base temporal: ${command}`,
      migrateFailed: (command, code, tail) => `Las migraciones fallaron ("${command}", código ${code}):\n${tail}`,
      introspectionFailed: 'No se pudo leer el catálogo de la base (respuesta inválida de psql).',
      sqliteSourceRequired:
        'schema.engine: sqlite requiere exactamente una de estas opciones: schema.database (archivo .db), schema.sql (archivos o globs SQL) o schema.room (módulo Android con Room).',
      sqliteUnavailable: (v) =>
        `schema.engine: sqlite usa el módulo integrado node:sqlite, que requiere Node.js 22.13 o superior (esta es la ${v}). En Node 22.5 a 22.12 ejecute con NODE_OPTIONS=--experimental-sqlite.`,
      sqliteFileMissing: (file) => `No existe el archivo SQLite "${file}" (schema.database, ruta relativa al repositorio).`,
      sqliteOpenFailed: (file, details) => `No se pudo leer la base SQLite "${file}": ${details}`,
      sqlNoFiles: (patterns) => `Ningún archivo coincide con schema.sql (${patterns.join(', ')}); las rutas son relativas al repositorio.`,
      sqlFailed: (file, details) => `El archivo SQL ${file} falló al aplicarse en SQLite: ${details}`,
      roomDirMissing: (dir) => `No existe el directorio del módulo Room "${dir}" (schema.room, ruta relativa al repositorio).`,
      roomNoSchema: (dir) =>
        `No se encontró el esquema de Room en "${dir}": ni JSON exportado (schemas/<Database>/<versión>.json) ni la clase generada *_Impl en build/generated/ksp|kapt. Compile el módulo primero (por ejemplo ./gradlew :app:kspDebugKotlin), o active exportSchema con room.schemaLocation.`,
      roomJsonInvalid: (file, details) => `El esquema exportado de Room (${file}) es inválido: ${details}`,
      roomImplStale: (files, commitDate) =>
        `ADVERTENCIA Room: la clase generada (${files.join(', ')}) es más antigua que el commit de la entrega (${commitDate}); puede no reflejar el esquema actual. Vuelva a compilar el módulo (por ejemplo ./gradlew :app:kspDebugKotlin) antes de extraer.`,
      roomImplNote: (files) =>
        `Room: no hay JSON exportado; se lee el esquema de la clase generada (${files.join(', ')}). Requiere una compilación previa y puede quedar desactualizado respecto al código.`,
      roomStatementSkipped: (statement, details) => `Room: se omitió una sentencia (${statement}...): ${details}`,
      mysqlSourceRequired:
        'schema.engine: mysql requiere schema.urlEnv (una base existente) o schema.migrate (se aplica en un contenedor mysql temporal).',
      mysqlConnectFailed: (details) => `No se pudo conectar o leer la base MySQL: ${details}`,
      configMissing: 'Falta la sección schema en handover.yaml (engine, migrate o urlEnv). Ejemplo:\n  schema:\n    migrate: "<comando de migraciones>"\n    env:\n      DATABASE_URL: "{url}"',
      invalidDataFile: (filePath, details) => `Archivo de datos del esquema inválido (${filePath}): ${details}`,
      invalidNotesFile: (filePath, details) => `Archivo de notas del esquema inválido (${filePath}): ${details}`,
      extracted: (outPath, tables, columns, functions, commit, dirty) =>
        `Extraído el esquema -> ${outPath} (${tables} tablas, ${columns} columnas, ${functions} funciones · commit ${commit}${dirty ? ' · cambios sin confirmar' : ''})`,
    },
    api: {
      configMissing: 'Falta la sección api en handover.yaml (openapi: archivo del repositorio o URL de la app en ejecución). Ejemplo:\n  api:\n    openapi: openapi.yaml',
      fileMissing: (location) => `No existe el documento OpenAPI "${location}" (ruta relativa al repositorio).`,
      fetchFailed: (location, details) => `No se pudo descargar el OpenAPI de ${location}: ${details}. ¿Está la aplicación en ejecución?`,
      notOpenApi: (location) => `"${location}" no es un documento OpenAPI válido (falta openapi/swagger o paths).`,
      invalidDataFile: (filePath, details) => `Archivo de datos de la API inválido (${filePath}): ${details}`,
      invalidNotesFile: (filePath, details) => `Archivo de notas de la API inválido (${filePath}): ${details}`,
      skippedExternalRefs: (paths) =>
        `Aviso: se omitieron ${paths.length} ruta(s) con $ref externo o no resoluble: ${paths.join(', ')}.`,
      extracted: (outPath, operations, tags, commit, dirty) =>
        `Extraída la API -> ${outPath} (${operations} operaciones en ${tags} etiquetas · commit ${commit}${dirty ? ' · cambios sin confirmar' : ''})`,
    },
    blocks: {
      agreements: {
        caption: 'Manejo acordado de las observaciones',
        headers: ['ID', 'Observación', 'Manejo acordado', 'Responsable', 'Plazo objetivo'],
        accepted: 'Se entrega así, como limitación conocida',
        fix: 'Se corregirá',
        none: 'Sin observaciones abiertas.',
        pending: 'Pendiente',
        toAgree: 'Por acordar',
        undecidedQuestion: '¿Qué hallazgos abiertos se corregirán, quién lo hará y en qué plazo?',
        deadlineQuestion: '¿En qué plazo se corregirán los hallazgos pendientes?',
        provider: 'Equipo proveedor',
      },
      manuals: {
        none: 'Para dudas sobre el uso del sistema, acuda a los contactos siguientes.',
        one: (title, code, version) => `El paso a paso completo, con lo que hacer si algo falla, está en el ${title} (${code}, versión ${version}).`,
        several: 'El paso a paso completo, con lo que hacer si algo falla, está en el manual de la aplicación que usted use.',
        caption: 'Manuales de usuario',
        headers: ['Código', 'Documento', 'Versión'],
      },
      captions: {
        deliverables: 'Entregables',
        documents: 'Documentos relacionados',
        findingsAll: 'Hallazgos',
        findingsOpen: 'Hallazgos abiertos',
        findingsFixed: 'Hallazgos corregidos',
        tests: 'Resultados de pruebas',
        contacts: 'Contactos',
        environments: 'Entornos',
        parties: 'Partes y firmas',
        depsSummary: 'Resumen de dependencias por licencia',
        depsSummaryExcluded: (excluded) =>
          `Resumen de dependencias por licencia (excluidos: ${excluded.join(', ')})`,
        depsDirect: 'Dependencias directas',
        depsByLicense: (licenses) => `Dependencias con licencia: ${licenses}`,
      },
      headers: {
        deliverables: ['#', 'Código', 'Entregable', 'Detalle / Versión'],
        documents: ['Código', 'Documento', 'Versión', 'Estado'],
        findings: ['ID', 'Descripción', 'Severidad', 'Estado', 'Corrección'],
        tests: ['Conjunto', 'Total', 'Aprobadas', 'Fallidas', 'Omitidas', 'Commit', 'Fecha'],
        testsWithFiles: ['Conjunto', 'Archivos', 'Total', 'Aprobadas', 'Fallidas', 'Omitidas', 'Commit', 'Fecha'],
        contacts: ['Rol', 'Nombre', 'Teléfono', 'Correo'],
        environments: ['Entorno', 'Dirección', 'Observaciones'],
        parties: ['Parte', 'Rol', 'Nombre', 'Firma', 'Fecha'],
        depsSummary: ['Licencia', 'Directas', 'Total'],
        depsDirect: ['Paquete', 'Versión', 'Licencia', 'Workspaces', 'Propósito'],
        depsByLicense: ['Paquete', 'Versión', 'Licencia', 'Tipo', 'Workspaces', 'Justificación'],
      },
      plan: {
        destination: 'Destino de la entrega',
        temporary: 'Entorno temporal',
        scope: 'Alcance de la entrega',
        accounts: 'Cuentas, servicios externos y costos',
        support: 'Condiciones de garantía y soporte',
        channels: 'Canales de atención',
        where: 'Lugar y fechas de las pruebas de aceptación',
        testers: 'Participantes de las pruebas de aceptación',
        pair: ['Concepto', 'Detalle'],
        accountHeaders: ['Servicio', 'A nombre de', 'Lo paga'],
        testerHeaders: ['Participación', 'Nombre', 'Rol evaluado'],
        labels: {
          destination: 'Dónde se usará', service: 'Servicio en la nube', system: 'Sistema operativo', domain: 'Dominio o dirección', https: 'HTTPS', operator: 'Quién lo opera', distribution: 'Distribución de la aplicación móvil',
          platform: 'Plataforma', url: 'Dirección', until: 'Disponible hasta', moveData: 'Sus datos', scope: 'Se entrega',
          duration: 'Garantía', start: 'Se cuenta desde', covered: 'Cubre', excluded: 'No cubre', contact: 'Contacto de soporte', hours: 'Horario', response: 'Plazo de respuesta',
          where: 'Lugar o entorno', from: 'Desde', to: 'Hasta',
        },
        noTemporary: 'No hay entorno temporal',
        moveData: { yes: 'Se trasladan al entorno definitivo', no: 'No se trasladan' },
        noAccounts: 'No se requieren cuentas de terceros',
        coordination: 'Coordinación y conformidad',
        tester: 'Prueba',
        support_: 'Apoyo técnico',
        supportRole: 'Resolución de dudas y registro de observaciones',
        temporaryNote: 'Entorno temporal',
        workaround: (text) => `Solución temporal: ${text}`,
      },
      depsTotalLabel: 'Total',
      depsSkippedOptionalFootnote: (count) =>
        `Nota: se omitieron ${count} paquete(s) opcional(es) no instalados en esta plataforma (p. ej., binarios de otro sistema operativo o arquitectura).`,
      depsKindDirectProd: 'Directa (prod)',
      depsKindTransitiveProd: 'Transitiva (prod)',
      depsKindDirectDev: 'Directa (dev)',
      emptyBlock: 'Sin registros',
      depsKindTransitiveDev: 'Transitiva (dev)',
      acceptance: {
        logCaption: 'Registro de ejecución de los casos de prueba',
        logHeaders: ['Caso', 'Resultado real obtenido', 'Estado', 'Probador y fecha', 'Evidencia u observación'],
        checks: { pass: 'Conforme', fail: 'No conforme', na: 'No aplica' },
        obsCaption: 'Registro de no conformidades y observaciones',
        obsHeaders: ['ID obs.', 'Caso PA', 'Descripción y evidencia', 'Criticidad', 'Acción acordada y plazo', 'Estado'],
        severities: { critical: 'Crítica', medium: 'Media', low: 'Baja' },
        statuses: { open: 'Abierta', resolved: 'Resuelta' },
        findingRef: (id) => `Hallazgo ${id}`,
        summaryCaption: 'Resumen de resultados de aceptación',
        summaryHeaders: ['Concepto', 'Casos'],
        summaryRows: {
          total: 'Total de casos',
          critical: 'Casos críticos',
          pass: 'Conformes',
          fail: 'No conformes',
          na: 'No aplica',
          pending: 'Sin ejecutar',
        },
        traceCaption: 'Matriz de trazabilidad',
        traceHeaders: ['Característica', 'Casos', 'Apartado del manual', 'Resultado', 'Hallazgos'],
        traceManualMissing: '[por confirmar]',
        traceResult: ({ total, pass, fail, na, pending }) => {
          if (total === 0 || pending === total) return 'Sin ejecutar';
          const base = `${pass} de ${total} conforme${pass === 1 && total === 1 ? '' : 's'}`;
          const extras: string[] = [];
          if (fail > 0) extras.push(`${fail} no conforme${fail === 1 ? '' : 's'}`);
          if (na > 0) extras.push(`${na} no aplica`);
          return extras.length > 0 ? `${base} (${extras.join(', ')})` : base;
        },
      },
      defaultClientRole: 'Representante del cliente',
      taxIdLabel: 'ID fiscal',
      defaultProviderRole: 'Proveedor',
      errors: {
        unknownBlock: (raw) =>
          `Bloque desconocido: "${raw}". Bloques válidos: [[ENTREGABLES]], [[DOCUMENTOS]], [[HALLAZGOS]], [[PRUEBAS]], [[CONTACTOS]], [[ENTORNOS]], [[PARTES]], [[DEPENDENCIAS]], [[DESTINO]], [[ENTORNO_TEMPORAL]], [[ALCANCE_ENTREGA]], [[CUENTAS]], [[SOPORTE]], [[PLAN_ACEPTACION]], [[ACUERDOS_HALLAZGOS]].`,
        unexpectedArgs: (name, args) =>
          `El bloque [[${name}]] no acepta argumentos (se recibió "${args}").`,
        invalidFilterArg: (raw) =>
          `Argumento inválido en "${raw}". Use estado=abierto|corregido|todos.`,
        invalidDepsArg: (raw) =>
          `Argumento inválido en "${raw}". Use resumen, directas o licencias=A,B (opcional: dev=si).`,
        missingDepsData:
          'No existe data/dependencies.json. Ejecute "handover extract dependencies" antes de compilar este bloque.',
        invalidSchemaArg: (raw) =>
          `Argumento inválido en "${raw}". Use resumen, tablas, tabla=<nombre>, funciones, relaciones o diagrama.`,
        unknownSchemaTable: (table) => `La tabla "${table}" no existe en data/schema.json.`,
        ambiguousSchemaTable: (table) =>
          `El nombre de tabla "${table}" es ambiguo (existe en varios esquemas). Use <esquema>.${table}.`,
        invalidApiArg: (raw) =>
          `Argumento inválido en "${raw}". Use resumen o etiqueta=<nombre>, o el bloque sin argumentos.`,
        unknownApiTag: (tag) => `La etiqueta "${tag}" no tiene operaciones en data/api.json.`,
      },
      schema: {
        summaryCaption: 'Resumen del esquema',
      pgliteNote: (v) =>
        `El esquema se extrajo con PGlite (PostgreSQL embebido, versión ${v}), no con el servidor de producción: la versión real del servidor puede diferir. Puede declararla con schema.serverVersion en handover.yaml.`,
        summaryHeaders: ['Concepto', 'Cantidad'],
        summaryRows: {
          tables: 'Tablas',
          columns: 'Columnas',
          foreignKeys: 'Claves foráneas',
          checks: 'Restricciones de validación (CHECK)',
          indexes: 'Índices',
          triggers: 'Disparadores',
          functions: 'Funciones',
        },
        columnsCaption: (table) => `Columnas de ${table}`,
        columnsHeaders: ['Columna', 'Tipo', 'Nulo', 'Valor por defecto', 'Descripción'],
        yes: 'Sí',
        no: 'No',
        noDescription: 'Sin descripción',
        functionsCaption: 'Funciones de la base de datos',
        functionsHeaders: ['Función', 'Argumentos', 'Retorna', 'Lenguaje', 'Descripción'],
        relationsCaption: 'Relaciones entre tablas (claves foráneas)',
        relationsHeaders: ['Tabla', 'Columnas', 'Referencia', 'Restricción'],
      },
      api: {
        summaryCaption: 'Resumen de la API',
        summaryHeaders: ['Área', 'Endpoints'],
        total: 'Total',
        tagCaption: (tag) => `Endpoints: ${tag}`,
        headers: ['Método', 'Ruta', 'Acceso', 'Descripción'],
        public: 'Pública',
        authenticated: 'Con sesión',
        noSummary: 'Sin descripción',
        untagged: 'Sin área',
        deprecated: '(obsoleta)',
      },
    },
    check: {
      summary: (errors, warnings) => `${errors} errores, ${warnings} avisos`,
      briefTotal: (errors, warnings) => `Total: ${errors} errores, ${warnings} avisos`,
      clean: 'Paquete consistente: 0 errores, 0 avisos',
      sourceCommitMissingConfig:
        'Falta delivery.source.commit en handover.yaml. Defina delivery.source.repo y delivery.source.commit (entre comillas).',
      sourceRepoNotGit: (repoDir) =>
        `La ruta delivery.source.repo (${repoDir}) no es un repositorio Git válido. Verifique delivery.source.repo en handover.yaml.`,
      sourceCommitUnset: 'Falta fijar el commit que se entrega: al cerrar, con el código ya confirmado, use "handover set-commit".',
      sourceCommitNotFound: (commit, repoDir) =>
        `El commit entregado "${commit}" no existe en el repositorio (${repoDir}). Verifique delivery.source.commit en handover.yaml.`,
      sourceHeadDiffers: (headShort, deliveredShort) =>
        `HEAD (${headShort}) difiere del commit entregado (${deliveredShort}). Cambie al commit entregado o, si HEAD es el que se entrega, actualice delivery.source.commit con "handover set-commit".`,
      resultInvalid: (details) =>
        `Archivo de resultado inválido: ${details}. Vuelva a importarlo con "handover results import".`,
      resultCommitMismatch: (name, resultShort, deliveredShort) =>
        `El resultado "${name}" corresponde al commit ${resultShort}, distinto al entregado (${deliveredShort}). Reimportelo desde el commit entregado con "handover results import ${name} <archivo>".`,
      resultDirty: (name, dirtyFiles) => {
        const filesPart =
          dirtyFiles && dirtyFiles.length > 0 ? `: ${dirtyFiles.join(', ')}` : '';
        return `El resultado "${name}" fue importado con cambios sin confirmar (dirty=true)${filesPart}. Confirme los cambios, vuelva a ejecutar las pruebas y reimporte con "handover results import ${name} <archivo>".`;
      },
      resultUnverifiedProvenance: (name) =>
        `El resultado "${name}" se importó a mano (runner: import) y su procedencia no está verificada. Para la entrega final ejecútelo con "handover test ${name} --report <archivo> -- <comando>".`,
      dataInvalid: (relFile, details, extractor) =>
        `Archivo de datos inválido (${relFile}): ${details}. Vuelva a generarlo con "handover extract ${extractor}".`,
      dataCommitMismatch: (relFile, dataShort, deliveredShort, extractor) =>
        `El archivo "${relFile}" corresponde al commit ${dataShort}, distinto al entregado (${deliveredShort}). Vuelva a extraerlo desde el commit entregado con "handover extract ${extractor}".`,
      dataDirty: (relFile, extractor, dirtyFiles) => {
        const filesPart =
          dirtyFiles && dirtyFiles.length > 0 ? `: ${dirtyFiles.join(', ')}` : '';
        return `El archivo "${relFile}" fue extraído con cambios sin confirmar (dirty=true)${filesPart}. Confirme los cambios y vuelva a ejecutar "handover extract ${extractor}".`;
      },
      depsNotesInvalid: (details) =>
        `Archivo docs/handover/notes/dependencies.yaml inválido: ${details}.`,
      depsMissingPurpose: (pkgName, version) =>
        `La dependencia directa de producción "${pkgName}" (${version}) no tiene propósito en docs/handover/notes/dependencies.yaml.`,
      depsAttentionLicense: (pkgName, version, license) =>
        `La dependencia "${pkgName}" (${version}) tiene licencia de atención "${license}" sin justificación en docs/handover/notes/dependencies.yaml.`,
      depsNoAssertion: (workspace, count, vendors, fromSbom) => {
        const who =
          vendors.length === 1 ? vendors[0].vendor : vendors.length === 2 ? `${vendors[0].vendor} y ${vendors[1].vendor}` : `${vendors.length} proveedores`;
        const subject = `${count} ${count === 1 ? 'dependencia' : 'dependencias'} de ${who}: no se pudo leer su licencia`;
        const where = workspace === '.' ? '' : ` en "${workspace}"`;
        const keys = vendors.slice(0, 3).map((v) => `"${v.pattern}"`).join(', ');
        return `${subject}${where}. ${
          fromSbom
            ? 'El generador del SBOM no la pudo leer. '
            : 'Instale las dependencias (pnpm install / npm ci / yarn install) y vuelva a ejecutar handover sync; si sigue igual: '
        }Búsquela en la fuente oficial y regístrela una sola vez en notes/dependencies.yaml, bajo licenses, con la clave ${keys} y su fuente: { license, source }.`;
      },
      schemaUndescribed: (table, count, columns) =>
        `La tabla "${table}" tiene ${count} columna(s) sin descripción: ${columns.slice(0, 5).join(', ')}${columns.length > 5 ? '…' : ''}. Descríbalas en docs/handover/notes/schema.yaml o márquelas en undocumented.`,
      apiMissing:
        'Un documento usa [[ENDPOINTS]] pero no existe data/api.json. Ejecute "handover extract api".',
      apiNoSummary: (count, keys) =>
        `${count} operación(es) de la API sin descripción: ${keys.slice(0, 5).join(', ')}${keys.length > 5 ? '…' : ''}. Agregue summary en el OpenAPI o en docs/handover/notes/api.yaml.`,
      apiNoteStale: (key) =>
        `docs/handover/notes/api.yaml describe la operación "${key}", que no existe en la API extraída: la nota quedó desactualizada.`,
      schemaMissing:
        'Un documento usa [[ESQUEMA]] pero no existe data/schema.json. Ejecute "handover extract schema".',
      depsInstallHint:
        'Más de la mitad de las dependencias de producción tienen licencia indeterminada (NOASSERTION): instale las dependencias (pnpm install / npm ci / yarn install) antes de handover sync para leer las licencias.',
      moreIssues: (count) => `… y ${count} más (use --verbose)`,
      codeCounts: (counts) => `Por código: ${counts}`,
      fixHints: {
        commitOutside:
          'haga commit de los cambios fuera de docs/handover y vuelva a ejecutar handover sync',
        resultCommitOutside: (name) =>
          `haga commit de los cambios fuera de docs/handover, vuelva a ejecutar las pruebas y reimporte: handover results import ${name ?? '<nombre>'} <archivo>`,
        schemaMissing:
          'handover sync (requiere Docker o schema.urlEnv); si la base de datos no forma parte de la entrega, elimine los bloques [[ESQUEMA]]',
        resultsImport: (name) => `handover results import ${name ?? '<nombre>'} <archivo>`,
      },
      schemaNoteUnknownTable: (table) =>
        `docs/handover/notes/schema.yaml describe la tabla "${table}", que no existe en el esquema extraído: la nota quedó desactualizada.`,
      schemaNoteAmbiguousTable: (table) =>
        `docs/handover/notes/schema.yaml usa el nombre ambiguo "${table}" (existe en varios esquemas). Use <esquema>.${table}.`,
      schemaNoteUnknownColumn: (table, column) =>
        `docs/handover/notes/schema.yaml describe la columna "${table}.${column}", que no existe en el esquema extraído: la nota quedó desactualizada.`,
      findingFixCommitMissing: (id) =>
        `El hallazgo ${id} tiene status "fixed" pero no define fix.commit. Agregue fix.commit (entre comillas) en findings.yaml.`,
      findingFixCommitUnknown: (id, commit, repoDir) =>
        `El hallazgo ${id} referencia un commit inexistente "${commit}" en ${repoDir}. Corrija fix.commit en findings.yaml.`,
      findingFixNotInDelivery: (id, fixCommit, deliveredShort) =>
        `El hallazgo ${id} tiene fix.commit "${fixCommit}" que no es ancestro del commit entregado (${deliveredShort}): la corrección no está en la versión entregada. Fusione el cambio o actualice delivery.source.commit.`,
      findingWithoutAgreement: (ids) =>
        `La tabla de manejo acordado del acta no dice qué se hará con ${ids.join(', ')}, que sigue(n) abierto(s) en findings.yaml. Añada su manejo, responsable y plazo.`,
      planUndecided: (part, documents) => `Sin decidir: ${part}. Se imprime como pregunta en ${documents.join(', ')}. Decídelo en «Decisiones» de handover ui (delivery.plan en handover.yaml).`,
      deliveryUndecided: (name, key) => `Falta decidir ${name} (delivery.${key}): un documento lo cita y no está escrito ni marcado como «No aplica».`,
      copyOutdated: (document, copies) => `«${document}» tiene una copia desactualizada de capturas de otro documento (${copies}). Apunte la figura al original y borre la copia.`,
      findingNotCited: (id, document) => `El hallazgo ${id} dice que afecta a «${document}», y ese documento no lo cita.`,
      agreementPending: (undecided, undated, documents) => `Hallazgos abiertos sin manejo acordado: ${undecided}; decididos sin fecha prevista: ${undated}. Se imprime como pregunta en ${documents}. Decídalo en «Hallazgos» de handover ui.`,
      deliveryMissing: (data, documents) => `${data} datos de la entrega sin completar, citados en ${documents} ${documents === 1 ? 'documento' : 'documentos'}. Complételos en handover.yaml o en «Datos de la entrega» (use --verbose para verlos).`,
      blockerFindingOpen: (id, title) =>
        `Hallazgo bloqueante abierto: ${id} — "${title}". Corríjalo y actualice su estado y fix.commit en findings.yaml.`,
      docDirMissing: (type, relDir) =>
        `No existe el directorio del documento "${type}" (${relDir}). Ejecute "handover new ${type}" o quítelo de handover.yaml.`,
      pdfMissing: (type, pdfFile) =>
        `Falta el PDF del documento "${type}" (${pdfFile}). Ejecute "handover build ${type}"; si no hay motor PDF, instale LibreOffice o Word, o active pdf.engine: docker en handover.yaml (o use pdf.engine: none si la entrega no incluye PDF).`,
      pdfStale: (type, pdfFile, docxFile) =>
        `El PDF "${pdfFile}" de ${type} es más antiguo que "${docxFile}". Vuelva a compilar.`,
      readingTestMissing: (type) =>
        `Falta registrar la prueba de lectura de 5 segundos de ${type} (cree prueba-lectura.yaml tras probar los dibujos con un lector sin contexto).`,
      readingTestStale: (type, flowFile) =>
        `El dibujo "${flowFile}" de ${type} cambió después de la última prueba de lectura (prueba-lectura.yaml). Repita la prueba, actualice el registro y ejecute "handover stamp ${type}".`,
      readingTestInvalid: (type, file, problem) =>
        `El registro ${file} de ${type} no se puede leer: ${problem === 'yaml' ? 'no es YAML válido' : 'debe ser un mapa de claves (y «huella», si está, también)'}. Corríjalo.`,
      completenessInvalid: (type, file, problem) =>
        `El registro ${file} de ${type} no sirve: ${problem === 'yaml' ? 'no es YAML válido' : problem === 'shape' ? 'debe ser un mapa de claves (y «huella», si está, también)' : 'falta «cubierto» (o «covered») con la lista de lo revisado'}. Corríjalo (handover guide completeness).`,
      completenessMissing: (type) =>
        `Falta la auditoría de completitud de ${type} con un agente independiente (cree completitud.yaml tras verificar contra el código; vea "handover guide completeness").`,
      completenessStale: (type, newerFile) =>
        `El archivo "${newerFile}" de ${type} cambió después de la última auditoría de completitud (completitud.yaml). Repita la revisión, actualice el registro y ejecute "handover stamp ${type}".`,
      completenessGap: (type, item) =>
        `Hueco pendiente en la auditoría de completitud de ${type}: ${item}.`,
      docNotBuilt: (type, outFile) =>
        `El documento "${type}" aún no está compilado (${outFile}). Ejecute "handover build ${type}".`,
      docStale: (type, outFile, newerSource) =>
        `El documento "${type}" está desactualizado (${outFile} es anterior a ${newerSource}). Ejecute "handover build ${type}".`,
      manifestPlaceholder: (fieldPath, placeholder) =>
        `Marcador sin completar en ${fieldPath}: "${placeholder}". Reemplácelo con el valor real en handover.yaml.`,
      unknownFindingRef: (id) =>
        `Referencia a hallazgo inexistente "${id}". Agréguelo a findings.yaml o corrija el identificador en el texto.`,
      findingsMissing:
        'El documento usa [[HALLAZGOS]] y no existe findings.yaml, así que dirá que no hay hallazgos. Créelo (handover guide findings); si de verdad no hay ninguno, que contenga [].',
      unwritten: (count) => `sin escribir: ${count} huecos de la plantilla.`,
      unwrittenDocs: (count) => (count === 1 ? '1 documento sin escribir.' : `${count} documentos sin escribir.`),
      reviewOpen: (count) =>
        count === 1
          ? '1 respuesta abierta en review.yaml sin aplicar.'
          : `${count} respuestas abiertas en review.yaml sin aplicar.`,
      reviewInvalid: (details) => `review.yaml inválido: ${details}`,
      acceptanceInvalid: (details) => `acceptance.yaml inválido: ${details}`,
      acceptanceUnknownCase: (id, where) =>
        `acceptance.yaml menciona el caso "${id}" (${where}), que no está en la sección 5 del documento de pruebas de aceptación. Corrija el identificador o agregue el caso al documento.`,
      acceptancePending: (pending, total) =>
        pending === 1
          ? `1 de ${total} casos de aceptación sin resultado registrado en acceptance.yaml.`
          : `${pending} de ${total} casos de aceptación sin resultado registrado en acceptance.yaml.`,
      acceptanceCriticalFailed: (ids) =>
        `Casos críticos de aceptación no conformes: ${ids.join(', ')}. Corrija el sistema y repita la prueba antes de la entrega final.`,
      acceptanceCriticalObservation: (ids) =>
        `Observaciones críticas de aceptación abiertas: ${ids.join(', ')}. Ciérrelas (estado resuelto) antes de la entrega final.`,
      traceCaseMissing: (featureId, caseId) =>
        `La característica ${featureId} lista el caso "${caseId}", que no existe en la sección 5 del documento de pruebas de aceptación.`,
      traceCaseOrphan: (caseId) =>
        `El caso "${caseId}" de la sección 5 no está listado por ninguna característica CP-xx de la sección 4.`,
      traceInconsistent: (caseId, featureId) =>
        `La trazabilidad del caso "${caseId}" nombra ${featureId}, pero ${featureId} no lista a "${caseId}" en la sección 4.`,
      traceFeatureUntested: (featureId) =>
        `La característica ${featureId} no tiene casos de prueba asociados en la sección 4.`,
      traceManualExcluded: (key) => `La trazabilidad cita el manual de usuario, que está fuera de la entrega. Vuelva a incluirlo con "handover include ${key}" o quite esas citas de los casos.`,
      traceManualRefMissing: (ref, where) =>
        `La referencia al manual "${ref}" (${where}) no coincide con ningún encabezado de manual-usuario.`,
    },
    layout: {
      pageLabel: (n) => `página ${n}`,
      sectionLabel: (sec) => `sección ${sec}`,
      docLabel: 'documento',
      tableWord: 'Tabla',
      imageWord: 'imagen',
      wideTable: 'tabla más ancha que el área de texto',
      wideTableDetail: (table, w, tw) => `${table}: ${w} cm > ${tw} cm`,
      cellOverflow: 'celda con texto largo sin salto de línea',
      cellOverflowDetail: (table, token, cw, count) =>
        count > 1
          ? `${table}: "${token}" en col. de ${cw} cm (+${count - 1} más)`
          : `${table}: "${token}" en col. de ${cw} cm`,
      imageOverflow: 'imagen supera el área de texto',
      imageOverflowDetail: (img, w, h, tw, th) => `${img}: ${w}×${h} cm > ${tw}×${th} cm`,
      imageSmall: 'imagen muy pequeña (< 4 cm de ancho)',
      imageSmallDetail: (img, w) => `${img}: ${w} cm de ancho`,
      orphanHeading: 'encabezado huérfano al final de la página',
      sparsePage: 'página casi vacía (< 15% de líneas)',
      sparsePageDetail: (lines, refLines, pct) => `${lines}/${refLines} líneas (~${pct}%)`,
      longTable: 'tabla larga repartida en varias páginas',
      longTableDetail: (table, start, end, span) => `${table}, págs. ${start}–${end} (${span} págs.)`,
      skippedPrefix: (reason) => `omitido: ${reason}`,
      skippedNoDocx: 'no existe el .docx generado (ejecute handover build)',
      skippedNoPdf: 'no hay PDF generado: se omiten encabezado huérfano, páginas casi vacías y tablas repartidas',
      skippedNoPdftotext: 'pdftotext no está en PATH: se omiten encabezado huérfano, páginas casi vacías y tablas repartidas',
      skippedPdfExtractFailed: 'no se pudo extraer texto del PDF con pdftotext: se omiten encabezado huérfano, páginas casi vacías y tablas repartidas',
      noAlerts: 'sin alertas en las comprobaciones ejecutadas',
      reminder: 'Nota: --layout solo señala páginas y lugares a revisar; no aprueba la maquetación. Revise visualmente las páginas marcadas, la portada y el índice.',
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
        diagramTooDense: (file, kind, count, max) =>
          `El diagrama ${file} tiene ${count} ${kind === 'er' ? 'entidades' : 'nodos'} (máximo recomendado ${max}): no se lee en A4 vertical. Divídalo en varios diagramas (apunte a 5 o 6 nodos, nunca más de ${max}).`,
        flowWithoutText: (file) =>
          `El flujo ${file} no tiene sus pasos en texto en el mismo apartado: agregue "[[FLUJO ${file}]]" o el procedimiento con esos pasos.`,
        imageOutsidePackage: (file) => `La imagen «${file}» está fuera del paquete de entrega. Cópiela a assets/ o use la de otro documento del paquete.`,
        flowMarkOutdated: (capture) =>
          `La marca de "${capture}" corresponde a otra imagen y no se dibuja: vuelva a capturarla con "handover recapture".`,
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
          `Marcador que no dice qué falta: "${marker}". Complételo con el dato, una pregunta concreta o lo que falta verificar (handover guide markers).`,
        brokenAnchor: (anchor) =>
          `El enlace a "#${anchor}" no lleva a ningún apartado de este documento. Corrija el ancla o, si está en otro documento, use {{ref:<tipo>#${anchor}}}.`,
        openQuestion: (question) => `Pregunta sin responder: "${question}". Complételo con la respuesta de la persona.`,
        pendingVerification: (missing) =>
          `Falta verificar: "${missing}". Complételo comprobándolo, o escríbalo como limitación.`,
        notApplicable: 'No aplica',
        citesExcludedDoc: (varPath, docType) =>
          `"{{${varPath}}}": cita el documento ${docType}, que está fuera de la entrega. Vuelva a incluirlo con "handover include ${docType}" o quite la referencia.`,
        unresolvedRef: (ref, reason, docKey, anchor) =>
          reason === 'excluded'
            ? `"{{${ref}}}": cita el documento ${docKey}, que está fuera de la entrega. Vuelva a incluirlo con "handover include ${docKey}" o quite la referencia.`
            : reason === 'doc'
            ? `"{{${ref}}}": el documento "${docKey}" no existe en el paquete.`
            : reason === 'anchor'
              ? `"{{${ref}}}": el documento "${docKey}" no tiene un encabezado con el ancla "#${anchor}". Use el formato {{ref:documento#ancla}}.`
              : `"{{${ref}}}": el encabezado "#${anchor}" de "${docKey}" no tiene número (use encabezados numerados como "2.3 Título").`,
        refText: (number, title) => `apartado ${number} del ${title}`,
        unresolvedVariable: (varPath) =>
          `Variable desconocida o sin valor: "{{${varPath}}}". Verifique handover.yaml.`,
        unresolvedVariableMissingDoc: (varPath, docType) =>
          `"{{${varPath}}}": el documento ${docType} no está en el paquete. Agréguelo con "handover new ${docType}" o quite la referencia.`,
        multilineVariableValue: (varPath) =>
          `La variable "{{${varPath}}}" contiene saltos de línea y no puede usarse en línea.`,
        variableInCode: (varPath) =>
          `La variable "{{${varPath}}}" está dentro de código en línea y se mantendrá literal. Quite las comillas invertidas o use un bloque de código con "vars" (\`\`\`text vars) si desea reemplazarla; escápela como "\\{{${varPath}}}" (se muestra como "{{") si el literal es intencional.`,
        templatePlaceholder: (placeholder) =>
          `Marcador de plantilla sin completar: "${placeholder}". Reemplácelo con el valor real antes de entregar el manual.`,
        groupedTemplatePlaceholders: (count, examples) =>
          `${count} marcadores de plantilla sin completar (${examples.length < count ? `primeros ${examples.length}: ` : ''}${examples.join(', ')}${examples.length < count ? '; use --verbose para ver todos' : ''}).`,
        groupedUnresolvedMarkers: (count, examples) =>
          `${count} marcadores que no dicen qué falta (${examples.length < count ? `primeros ${examples.length}: ` : ''}${examples.join(', ')}${examples.length < count ? '; use --verbose para ver todos' : ''}). Vea handover guide markers.`,
        groupedOpenQuestions: (count, examples) =>
          `${count} preguntas sin responder (${examples.length < count ? `primeras ${examples.length}: ` : ''}${examples.join(', ')}${examples.length < count ? '; use --verbose para ver todas' : ''}).`,
        groupedPendingVerifications: (count, examples) =>
          `${count} pasos por verificar (${examples.length < count ? `primeros ${examples.length}: ` : ''}${examples.join(', ')}${examples.length < count ? '; use --verbose para ver todos' : ''}).`,
        lineExample: (line, token) =>
          line !== undefined ? `línea ${line} "${token}"` : `"${token}"`,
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
    manualView: {
      same: 'La vista no cambió.',
      unreadable: 'No se pudieron leer las recetas de captura: hay que revisar qué capturas repetir.',
      retake: (names, phone) => `Hay que volver a tomar en ${phone ? 'celular' : 'computadora'} (handover recapture): ${names.join(', ')}.`,
      drop: (names, phone) => `Estas capturas piden ${phone ? 'computadora' : 'celular'} y ya no corresponden (hay que quitar device de su receta, o la figura): ${names.join(', ')}.`,
      addPhone: 'Faltan por revisar las capturas de celular (device: \'movil\') donde la pantalla cambia y la sección «Uso desde el celular».',
      removeSection: 'Hay que quitar la sección «Uso desde el celular» y los textos sobre el celular.',
      nothing: 'No hay capturas con receta web que repetir; conviene revisar el texto y las figuras.',
    },
    recapture: {
      invalidRecipe: (filePath, details, expectedShape) =>
        `Receta de captura inválida "${filePath}":\n${details}\nEstructura esperada de la receta: ${expectedShape}`,
      invalidAndroidRecipe: (filePath, details, expectedShape) =>
        `Receta de captura Android inválida "${filePath}":\n${details}\nEstructura esperada de la receta Android: ${expectedShape}`,
      invalidRecipeClipHint: 'se esperaba clip: { locator: string, padding?: number }',
      loginNoSession: (roleId) =>
        `el login no produjo una sesión para el rol "${roleId}": la aplicación siguió en la pantalla de login o no guardó cookies/almacenamiento. Revise las credenciales y captures/_login.capture.mjs.`,
      roleMissingCredentialPair: (roleId, roleName, missingField) =>
        `El rol "${roleId}" (${roleName}) debe definir tanto "userEnv" como "passwordEnv" en app.roles (falta "${missingField}").`,
    },
    stamp: {
      missingDocument: 'Indique el documento: handover stamp <documento>',
      noRecord: (type) => `${type} no tiene prueba-lectura.yaml ni completitud.yaml: no hay nada que sellar.`,
      invalid: (file, detail) => `${file} no es un registro YAML válido: ${detail}`,
      notAMap: 'debe ser un mapa de claves (y «huella», si está, también)',
      recorded: (file, count) => `${file}: huella de ${count} archivo(s)`,
    },
    skills: {
      usage: 'Uso: handover skills install [--target <agents|claude|codex|antigravity|all|ruta>] [--local] [--force]',
      unknownSubcommand: (sub) => `Subcomando desconocido de skills: "${sub}".`,
      unknownTarget: (target, names) =>
        `Destino desconocido: "${target}". Use ${names.join(', ')} o una ruta (para una carpeta de este directorio, ./${target}).`,
      sourceMissing: (dir) => `No se encontró la carpeta de skills: ${dir}`,
      installed: (count) => `Instaladas ${count} skills en:`,
      backedUp: (from, to) => `La carpeta anterior ${from} se guardó en ${to}.`,
      skippedHeading: (count) => `No se tocó ${count} elemento(s):`,
      reasons: {
        foreign: 'es una skill que no instaló handover. Cámbiele el nombre, o use --force (guarda antes la suya en «skills.anterior», junto a la carpeta de skills).',
        link: 'es un enlace simbólico o junction. Quite el enlace si quiere instalar ahí (--force no los reemplaza).',
        'not-folder': 'no es una carpeta. Muévalo o bórrelo y vuelva a instalar.',
      },
      nothingInstalled: 'No se instaló ninguna skill.',
    },
    diagrams: {
      fileMissing: (file) => `No existe el archivo: ${file}`,
      drawioMissing: (name) =>
        `No se puede generar "${name}": draw.io desktop no está instalado. Instálelo (https://github.com/jgraph/drawio-desktop/releases) o confirme en git el PNG renderizado ("${name}.png" y su ".png.json") desde un equipo que lo tenga.`,
      chromiumMissing: (name) =>
        `No se puede generar "${name}": no hay Chromium de Playwright ni Chrome/Edge. Instale Chrome, ejecute "npx playwright install chromium" o confirme en git el PNG renderizado desde un equipo que lo tenga.`,
      renderFailed: (name, tool, detail) => `No se pudo generar "${name}" con ${tool}:\n${detail}`,
      staleUsed: (name, detail) =>
        `El diagrama "${name}" cambió pero no se pudo volver a generar; se usa la imagen anterior, que puede estar desactualizada.\n${detail}`,
      sourceMissing: (name) => `No existe el diagrama fuente "${name}".`,
      invalidXml: (name, line, column, detail) =>
        `El diagrama "${name}" no es XML válido (línea ${line}, columna ${column}): ${detail}. No se generó la imagen y se conserva la anterior.`,
      blankImage: (name) =>
        `El diagrama "${name}" se generó prácticamente en blanco (prácticamente todos los píxeles son del mismo color): revise su contenido. No se reemplazó la imagen anterior.`,
      buildFailed: (count) => `Compilación abortada: ${count} diagrama(s) sin imagen.`,
      rendered: (name) => `generado  ${name}`,
      cached: (name) => `vigente   ${name}`,
      noDiagrams: 'No hay diagramas (.mmd/.drawio/.flujo.yaml) en el paquete.',
      orphaned: (paths) =>
        `Diagramas ER huérfanos (ya no se generan y ningún documento los usa): ${paths.join(', ')}. Elimínelos o ejecute "handover diagrams --prune".`,
      pruned: (count) => `Eliminados ${count} diagrama(s) huérfano(s) (fuente, PNG y sidecar).`,
      summary: (rendered, cached, problems) =>
        `Diagramas: ${rendered} generado(s), ${cached} vigente(s), ${problems} con problemas.`,
      checkStale: (name) =>
        `El diagrama "${name}" cambió desde que se generó su imagen: la imagen está desactualizada.`,
      checkMissing: (name) => `El diagrama "${name}" no tiene imagen generada (${name}.png).`,
      checkFix: 'handover diagrams',
      doctorOk: (bin, origin) => `draw.io desktop disponible (${bin}${origin ? `; origen: ${origin}` : ''})`,
      doctorMissing:
        'draw.io desktop no instalado (solo para diagramas .drawio; los Mermaid no lo necesitan). Instálelo o confirme en git los PNG ya generados',
      erCaption: (title) =>
        title ? `Diagrama entidad-relación: ${title}` : 'Diagrama entidad-relación de la base de datos',
      erAutoGrouped: (tables, groups) =>
        `El esquema tiene ${tables} tablas y no hay grupos definidos: se agruparon automáticamente por claves foráneas en ${groups} diagrama(s). Defina grupos en docs/handover/notes/schema.yaml para una agrupación con sentido de negocio.`,
      erUnrelated: (tables) =>
        `Tablas sin relaciones con otras (${tables.length}): ${tables.join(', ')}.`,
      erEmpty: 'No hay tablas extraídas para generar el diagrama entidad-relación.',
    },
    plan: {
      internal: {
        partNames: { support: 'Soporte' },
        destinations: { server: 'Servidor propio con Docker', cloud: 'Servicio en la nube en nuestra cuenta', provider: 'Lo opera un proveedor' },
        questions: {
          'destination.type': '¿Dónde se usará el sistema: en un servidor propio, en un servicio en la nube, operado por un proveedor, en un solo equipo o como aplicación móvil?',
          'destination.service': '¿En qué servicio en la nube se desplegará el sistema?',
          'destination.operator': '¿Quién operará el sistema?',
        },
        notApplicable: 'No aplica',
        supportCaption: 'Soporte',
      },
      partNames: { destination: 'Destino', temporary: 'Entorno temporal', handover: 'Qué se entrega', accounts: 'Cuentas y costos', support: 'Garantía y soporte', acceptance: 'Pruebas de aceptación' },
      destinations: {
        server: 'Servidor propio del cliente con Docker',
        cloud: 'Servicio en la nube en la cuenta del cliente',
        provider: 'Operado por el proveedor para el cliente',
        local: 'Solo un equipo local',
        mobile: 'Aplicación móvil (tienda o APK)',
      },
      scopes: { source: 'El código fuente', running: 'El sistema instalado y funcionando', both: 'El código fuente y el sistema instalado y funcionando' },
      questions: {
        'destination.type': '¿Dónde usará el cliente el sistema: en su propio servidor, en un servicio en la nube, operado por el proveedor, en un solo equipo o como aplicación móvil?',
        'destination.service': '¿En qué servicio en la nube de la cuenta del cliente se desplegará el sistema?',
        'destination.domain': '¿Con qué dominio o dirección se usará el sistema?',
        'destination.operator': '¿Quién operará el sistema después de la entrega?',
        temporary: '¿Hay un entorno temporal de pruebas? Indique la plataforma, la dirección y hasta cuándo estará disponible.',
        'temporary.url': '¿Cuál es la dirección del entorno temporal?',
        'temporary.until': '¿Hasta qué fecha estará disponible el entorno temporal?',
        'temporary.moveData': '¿Hay que trasladar al entorno definitivo los datos del entorno temporal?',
        handover: '¿Qué se entrega: el código fuente, el sistema instalado y funcionando, o ambos?',
        accounts: '¿Qué cuentas y servicios externos se necesitan, a nombre de quién estarán y quién los paga?',
        'accounts.owner': '¿A nombre de quién estará cada cuenta de los servicios externos?',
        'accounts.payer': '¿Quién paga cada servicio externo?',
        'support.duration': '¿Cuánto dura la garantía?',
        'support.start': '¿Desde cuándo se cuenta la garantía?',
        'support.covered': '¿Qué cubre la garantía?',
        'support.excluded': '¿Qué no cubre la garantía?',
        'support.contact': '¿A quién se contacta para pedir soporte? Indique nombre y correo o teléfono.',
        'support.hours': '¿Cuál es el horario de soporte?',
        'support.response': '¿Cuál es el plazo de respuesta del soporte?',
        'acceptance.testers': '¿Quién probará el sistema antes de aceptarlo? Indique el nombre y, si se sabe, el rol de cada persona.',
        'acceptance.where': '¿En qué entorno se harán las pruebas de aceptación?',
        'acceptance.from': '¿En qué fechas se harán las pruebas de aceptación?',
      },
      deliveryQuestions: {
        'client.taxId': '¿Cuál es el identificador fiscal del cliente? Si no aplica, márquelo así en los datos de la entrega.',
        'client.address': '¿Cuál es el domicilio legal del cliente? Si no aplica, márquelo así en los datos de la entrega.',
        'client.representative.name': '¿Quién firma por el cliente? Si no aplica, márquelo así en los datos de la entrega.',
        'client.representative.role': '¿Qué cargo tiene quien firma por el cliente? Si no aplica, márquelo así en los datos de la entrega.',
        'approver.name': '¿Quién aprueba los documentos? Si no aplica, márquelo así en los datos de la entrega.',
        'approver.role': '¿Qué cargo tiene quien aprueba los documentos? Si no aplica, márquelo así en los datos de la entrega.',
      },
      deliveryNames: {
        'client.taxId': 'el identificador fiscal del cliente',
        'client.address': 'el domicilio legal del cliente',
        'client.representative.name': 'el representante del cliente',
        'client.representative.role': 'el cargo del representante',
        'approver.name': 'quien aprueba',
        'approver.role': 'el cargo de quien aprueba',
      },
    },
    ui: {
      highFindings: { title: (n) => `${n} ${n === 1 ? 'hallazgo grave sin decidir' : 'hallazgos graves sin decidir'}`, detail: 'Decide qué se hace con cada uno antes de escribir o entregar.' },
      agreements: { title: (n) => `${n} ${n === 1 ? 'hallazgo sin manejo o sin fecha' : 'hallazgos sin manejo o sin fecha'} para el acta`, detail: 'El acta imprime qué se hará con cada uno y para cuándo. Decídelo en su ficha; la fecha puede quedar por acordar.' },
      depsWithoutPurpose: (n) => `${n} dependencias directas sin propósito en notes/dependencies.yaml`,
      notBuiltTitle: 'Interfaz web no compilada',
      notBuiltBody:
        'La carpeta dist/ui no está disponible todavía. Ejecute "pnpm build" para compilar la interfaz web y vuelva a abrir esta URL.',
      started: (url) => `Interfaz web disponible en: ${url}`,
      stopHint: 'Pulse Ctrl+C para detener el servidor.',
      reused: (url) => `La interfaz web de este paquete ya estaba abierta: ${url}`,
      background: (url) => `Interfaz web disponible en: ${url}\nQueda abierta en segundo plano; se cierra con "handover ui --stop" o tras 4 horas sin uso.`,
      stopped: 'Interfaz web detenida.',
      notRunning: 'No hay ninguna interfaz web abierta para este paquete.',
      stopFailed: 'No se pudo detener la interfaz web.',
      startFailed: (cause) => `No se pudo iniciar la interfaz web en segundo plano: ${cause}`,
      invalidPort: (value) => `Puerto inválido "${value}". Use un número entre 0 y 65535.`,
      unauthorized: 'Sesión no autorizada. Abra la URL con el token impreso por "handover ui".',
      invalidHost: 'Cabecera Host no permitida.',
      invalidOrigin: 'Cabecera Origin no permitida.',
      notFound: 'Ruta no encontrada.',
      methodNotAllowed: 'Método HTTP no permitido.',
      invalidQuery: (detail) => `Parámetros de consulta inválidos: ${detail}`,
      invalidJson: 'El cuerpo JSON no es válido.',
      bodyTooLarge: 'El cuerpo de la petición es demasiado grande.',
      pathDenied: 'Ruta de archivo denegada.',
      fileNotFound: 'Archivo no encontrado.',
      fileTooLarge: 'El archivo es demasiado grande para previsualizarlo.',
      markerTitle: (marker) => `Marcador sin resolver: ${marker}`,
      docLine: (docTitle, line) => `${docTitle}, línea ${line}`,
      lineOnly: (line) => `línea ${line}`,
      groupedOccurrences: (count) => `${count} en este folio`,
      reviewConflict: 'review.yaml cambió desde que lo leíste. Recarga y vuelve a intentarlo.',
      reviewNotFound: (id) => `No existe la nota de revisión "${id}" en review.yaml.`,
      reviewInvalidBody: (details) => `Datos de revisión inválidos: ${details}`,
      findingsConflict: 'findings.yaml cambió desde que lo leíste. Recarga y vuelve a intentarlo.',
      findingsNotFound: (id) => `No existe el hallazgo "${id}" en findings.yaml.`,
      findingsInvalidBody: (details) => `Datos de hallazgo inválidos: ${details}`,
      acceptanceConflict: 'acceptance.yaml cambió desde que lo leíste. Recarga y vuelve a intentarlo.',
      acceptanceCaseNotFound: (id) => `El caso "${id}" no está en la sección 5 del documento de pruebas de aceptación.`,
      acceptanceObservationNotFound: (id) => `No existe la observación "${id}" en acceptance.yaml.`,
      acceptanceInvalidBody: (details) => `Datos de aceptación inválidos: ${details}`,
      acceptanceAlreadyPromoted: (id, finding) => `La observación ${id} ya se registró como hallazgo ${finding}.`,
      acceptancePromotedNote: (obsId, caseId, action) =>
        `Observación ${obsId} del caso ${caseId} de las pruebas de aceptación.${action ? ` Acción acordada: ${action}` : ''}`,
      notesConflict: (file) => `${file} cambió desde que lo leíste. Recarga y vuelve a intentarlo.`,
      notesInvalidBody: (details) => `Datos de notas inválidos: ${details}`,
      notesUnknownKey: (key) => `La clave "${key}" no existe en los datos extraídos.`,
      documentNotFound: (type) => `Documento "${type}" no encontrado en el paquete.`,
      actionBusy: 'Ya hay una acción ejecutándose. Espera a que termine.',
      actionInvalid: (detail) => `Acción no permitida: ${detail}`,
      setupRequired: 'Todavía no hay un paquete de entrega: créalo primero desde la pantalla de inicio.',
      decisionNeedsOpenFinding: 'Solo se puede decidir sobre un hallazgo que exista y siga abierto. Recarga la página.',
      plan: {
        title: 'Decisiones de la entrega',
        missing: (parts) => `Sin decidir: ${parts.join(', ')}`,
        conflict: 'handover.yaml cambió desde que lo leíste. No se guardó; revisa y guarda otra vez.',
        invalid: (d) => `No se guardó la decisión (${d}).`,
        secret: 'No se guardó: un valor parece una contraseña o una clave. Aquí solo se escribe quién la tiene o cómo se entrega, nunca el valor.',
        badText: 'Escribe el dato tal cual, en una sola línea y sin marcadores como <…>, {{…}} o [por confirmar].',
        badDate: (v) => `"${v}" no es una fecha válida. Usa año-mes-día, por ejemplo 2026-03-05.`,
        contactName: 'Escribe el nombre del contacto de soporte para guardar su correo o teléfono.',
        temporaryName: 'Entorno temporal',
        supportRole: 'Soporte',
      },
      deliveryData: {
        title: 'Datos de la entrega',
        missing: (n) => (n === 1 ? 'Falta 1 dato' : `Faltan ${n} datos`),
        other: (p) => `Falta un dato de la entrega: ${p}`,
        commit: 'Falta fijar el commit que se entrega',
        conflict: 'handover.yaml cambió desde que lo leíste. No se guardó; revisa y guarda otra vez.',
        invalid: (d) => `No se guardó: ${d}`,
        badDate: (v) => `"${v}" no es una fecha válida. Usa año-mes-día, por ejemplo 2026-03-05.`,
        required: (key) => `${key} es obligatorio: no se puede marcar como «No aplica».`,
        badPrefix: 'Las siglas son de 2 a 6 letras mayúsculas o números.',
        badText: 'Escribe el dato tal cual, en una sola línea y sin marcadores como <…> o [por confirmar].',
      },
      activity: { findings: 'hallazgos', delivery: 'datos de la entrega', notes: 'notas', results: 'resultados de pruebas', acceptance: 'aceptación', data: 'datos extraídos', other: 'otros archivos' },
      setupExists: 'El paquete de entrega ya existe.',
      setupInvalid: (field) => `Dato no válido para crear el paquete: ${field}`,
      setupBlocked: (path) => `No se puede crear el paquete: "${path}" existe y no es una carpeta.`,
      actionMissingCli: 'No se encontró dist/cli.js. Ejecute "pnpm build" para compilar el CLI.',
      actionNotFound: 'Ejecución no encontrada.',
      reviewCli: {
        usage:
          'Uso: handover review list [--open] [--json] [--dir docs/handover] | handover review resolve <id> --note "<qué cambió>" [--dir docs/handover]',
        empty: 'No hay notas en review.yaml.',
        emptyOpen: 'No hay notas abiertas en review.yaml.',
        resolved: (id) => `Nota ${id} marcada como resuelta en review.yaml.`,
        missingNote: 'Debe indicar --note "<qué cambió>" al resolver una nota.',
        stillAsked: (id, places) =>
          `${id} no se cerró: la misma pregunta sigue en ${places.join(', ')}. Escriba ahí la respuesta y vuelva a intentarlo.`,
        missingId: 'Debe indicar el identificador de la nota (por ejemplo, R-0001).',
        outdated: 'el texto cambió desde la anotación',
        decisions: {
          agent: 'Decisión: la persona aprobó que el agente lo corrija en el código del producto.',
          person: 'Decisión: la persona lo corrige. No lo cambie en el código.',
        },
      },
      actions: {
        sync: 'Actualizar datos (sync)',
        syncForce: 'Forzar extracción de datos (sync --force)',
        buildAll: 'Recompilar documentos',
        buildDoc: (doc) => `Recompilar ${doc}`,
        diagrams: 'Regenerar diagramas',
        check: 'Verificar paquete',
        lint: 'Validar contenido (lint)',
        extractFacts: 'Extraer hechos del proyecto',
      },
    },
    sync: {
      line: {
        'up-to-date': (n) => `  ${n}: al día`,
        extracted: (n, d) => `  ${n}: extraído (${d})`,
        skipped: (n, d) => `  ${n}: omitido (${d})`,
        suggestion: (n, d) => `  ${n}: sugerencia. ${d}`,
        failed: (n, d) => `  ${n}: falló. ${d}`,
        'would-run': (n, d) => `  ${n}: se extraería (${d})`,
      },
      reason: {
        forced: 'se fuerza con --force',
        missing: 'no hay datos extraídos',
        invalid: (d) => `datos inválidos: ${d}`,
        unknownRepoState: 'no se pudo leer el estado del repositorio',
        changed: (f, t) => `el repositorio cambió: ${f} -> ${t}`,
        byFlag: 'indicado con --skip',
        noLockfile: 'no hay lockfile (pnpm-lock.yaml, package-lock.json o yarn.lock)',
        dockerUnavailable: 'Docker no está disponible; inícielo o defina schema.urlEnv',
      },
      detail: (c, dirty) => `commit ${c.slice(0, 7)}${dirty ? ', con cambios sin confirmar' : ''}`,
      suggestSchema: (hints, snippet) =>
        `se detectó ${hints.join(', ')}. Para extraer el esquema agregue a handover.yaml:\n${snippet.replace(/^/gm, '      ')}`,
      suggestApi: (file, snippet) =>
        `se detectó ${file}. Para extraer la API agregue a handover.yaml:\n${snippet.replace(/^/gm, '      ')}`,
      noSchemaDetected: 'schema: no se detectaron migraciones (configure schema: si aplica)',
      noApiDetected: 'api: no se detectó OpenAPI (configure api: si aplica)',
      suggestSbom: (hints) =>
        `dependencias: no hay lockfile de Node pero se detectó otro ecosistema. Genere un SBOM:\n${hints.map((h) => `  ${h}`).join('\n')}`,
      skippedRef: (r) => `Aviso: referencia externa omitida en la API: ${r}`,
      staleResult: (n, rc, dc, cmd) =>
        `Resultado desactualizado: results/${n}.json es del commit ${rc} y la entrega es ${dc}. Vuelva a ejecutar las pruebas e importe: ${cmd}`,
      summary: (e, u, s, g, f, w) =>
        `Sincronización: ${e} extraído(s), ${u} al día, ${s} omitido(s), ${g} sugerencia(s), ${f} con error${w > 0 ? `, ${w} por ejecutar (--dry-run)` : ''}.`,
      unknownExtractor: (n, v) => `Extractor desconocido: "${n}". Válidos: ${v.join(', ')}.`,
      headNotDelivered: (h, d) => `El repositorio está en el commit ${h}, pero se entrega ${d}. "check" exige datos del commit entregado: haga checkout de ${d} antes de "handover sync" (o, si ${h} es el que se entrega, ejecute "handover set-commit").`,
    },
    cli: {
      errorsHeading: 'Errores',
      warningsHeading: 'Avisos',
      refsHeading: 'Referencias numéricas',
      refsNone: 'No se encontraron referencias numéricas.',
      refUnresolved: '(no encontrada)',
      lintTotal: (documents, errors, warnings) => `Total del paquete (${documents} documentos): ${errors} errores, ${warnings} avisos`,
      lintSummary: (errors, warnings) => `Resultado del lint: ${errors} errores, ${warnings} avisos.`,
      lintClean: 'Sin errores ni avisos.',
      manualNotFound: (docDir) =>
        `No se encontraron archivos de documento en ${docDir}. Use archivos numerados (ej. 00-portada.md, 01-inicio.md), o un único index.md o manual.md.`,
      legacyDeprecationNotice:
        'Aviso: usando estructura antigua (handover.config.yaml + manual-usuario/). Ejecute "handover migrate" para migrar a handover.yaml.',
      buildPreviousStuck: (files) =>
        `No se pudo apartar ${files.join(', ')} (¿está abierto?). Es de una compilación anterior: ciérrelo y no lo entregue.`,
      buildPreviousSetAside: (files) =>
        `La salida anterior no corresponde al texto actual; se renombró para que no se confunda con la nueva: ${files.join(', ')}`,
      buildAbortedLint: (errors) =>
        `Compilación cancelada: el lint encontró ${errors} error(es). Corríjalos antes de compilar.`,
      buildAbortedVars: (errors) =>
        `Compilación cancelada: se encontraron ${errors} variable(s) sin resolver.`,
      buildAbortedBlocks: (errors) =>
        `Compilación cancelada: se encontraron ${errors} bloque(s) inválido(s).`,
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
      flowImages: (count, dir) => `Imágenes sueltas: ${count} en ${dir}`,
      buildSkipped: (file) => `Sin cambios: ${file} (use --force para compilarlo igual).`,
      buildSuccess: (outPath, { chapters, figures, tables, callouts }) =>
        `Generado ${outPath} (${chapters} capítulos, ${figures} figuras, ${tables} tablas, ${callouts} avisos)`,
      pdfResult: (method, fieldsUpdated) =>
        `[PDF:${method}] ${
          fieldsUpdated && method === 'libreoffice'
            ? 'PDF generado con LibreOffice (campos e índices actualizados).'
            : fieldsUpdated && method === 'docker'
              ? 'PDF generado con LibreOffice en Docker (campos e índices actualizados).'
              : PDF_MESSAGES.es[method]
        }`,
      recaptureMissingBaseUrl: (configFile = 'handover.yaml') =>
        `Falta app.baseUrl (o app.android para recetas Android) en ${configFile}. Defina la configuración de la aplicación antes de ejecutar recapture.`,
      recaptureMissingAndroid: (configFile = 'handover.yaml') =>
        `Falta app.android en ${configFile}. Defina al menos app.android.package para ejecutar recetas con platform: 'android'.`,
      recaptureNoShots: 'No se encontraron recetas de captura que coincidan con los filtros.',
      recaptureCaptured: (count) => `Capturadas (${count}):`,
      recaptureFailed: (count) => `Fallidas (${count}):`,
      recaptureDumpHeader: (count) => `Pantalla actual del dispositivo Android (${count} nodos con texto, descripción o id):`,
      recaptureDumpRequiresAndroid: '--dump requiere app.android en la configuración.',
      resultsMissingSubcommand:
        'Uso: handover results import <nombre> <archivo> [--commit <sha>] [--dir docs/handover]',
      resultsRequiresManifest:
        'El comando "results import" requiere handover.yaml. Ejecute "handover migrate" primero.',
      extractMissingSubcommand:
        'Uso: handover extract dependencies [--from <sbom.json>] [--dir docs/handover] [--spdx <archivo>] [--cyclonedx <archivo>] | handover extract schema [--dir docs/handover] | handover extract api [--from <archivo|url>] [--dir docs/handover] | handover extract facts [--dir docs/handover]',
      extractRequiresManifest:
        'El comando "extract" requiere handover.yaml. Ejecute "handover migrate" primero.',
      setCommitRequiresManifest:
        'El comando "set-commit" requiere handover.yaml. Ejecute "handover migrate" primero.',
      setCommitNoSource:
        'Falta delivery.source en handover.yaml: defina delivery.source.repo y delivery.source.commit antes de usar "set-commit".',
      setCommitRefNotFound: (ref) => `No se encontró el commit "${ref}" en el repositorio.`,
      setCommitDirty: (files) =>
        `Hay cambios sin confirmar fuera de la carpeta del paquete (${files.join(', ')}). Confirme o descarte esos cambios antes de fijar el commit entregado.`,
      setCommitUnchanged: (commit) => `delivery.source.commit ya es ${commit}; no hay nada que cambiar.`,
      setCommitDone: (previous, next) => `delivery.source.commit actualizado: ${previous} -> ${next}.`,
      setCommitStale: (items) =>
        `Quedaron desactualizados respecto al nuevo commit: ${items.join(', ')}. Ejecute "handover sync" para los datos extraídos y regenere los resultados con "handover test" o "handover results import".`,
      setCommitNothingStale: 'Los datos extraídos y los resultados ya corresponden al nuevo commit.',
      statusTitle: 'Estado del manual',
      statusCheck: (errors, warnings) => `Verificación: ${errors} errores, ${warnings} avisos`,
      statusPackageTitle: (product, version, codePrefix) =>
        `Paquete de entrega: ${product} v${version} (${codePrefix})`,
      statusPackageCommit: (commit) => `Commit entregado: ${commit}`,
      statusFindingsSummary: (total, open, bySeverity) =>
        `Hallazgos: ${total} total, ${open} abierto(s) (bloqueante: ${bySeverity.blocker}, alta: ${bySeverity.high}, media: ${bySeverity.medium}, baja: ${bySeverity.low})`,
      statusFindingsNone: 'Hallazgos: 0',
      statusResultsHeading: 'Resultados de pruebas:',
      statusResultsNone: 'Resultados de pruebas: ninguno',
      statusResultLine: (name, format, { total, passed, failed, skipped }, commit, date, dirty) =>
        `  - ${name} (${format}): ${total} total (${passed} aprobadas, ${failed} fallidas, ${skipped} omitidas) · ${commit} · ${date}${dirty ? ' · cambios sin confirmar' : ''}`,
      statusDataHeading: 'Datos extraídos:',
      statusDataNone: 'Datos extraídos: ninguno',
      statusDataDependenciesLine: (relFile, { total, directProd, allProd, dev, noAssertion }, commit, date, dirty) =>
        `  - ${relFile} (dependencies): ${directProd} directas prod, ${allProd} prod, ${dev} dev, ${total} total, ${noAssertion} NOASSERTION · ${commit} · ${date}${dirty ? ' · cambios sin confirmar' : ''}`,
      statusDataApiLine: (relFile, { operations, tags }, commit, date, dirty) =>
        `  - ${relFile} (api): ${operations} operaciones, ${tags} etiquetas · ${commit} · ${date}${dirty ? ' · cambios sin confirmar' : ''}`,
      statusDataSchemaLine: (relFile, { tables, columns, functions }, commit, date, dirty) =>
        `  - ${relFile} (schema): ${tables} tablas, ${columns} columnas, ${functions} funciones · ${commit} · ${date}${dirty ? ' · cambios sin confirmar' : ''}`,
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
      statusLastBuild: (date, fileName) =>
        `Último build (${fileName ?? '.docx'}): ${date ?? 'sin compilar'}`,
      initCreated: (filePath) => `Creado: ${filePath}`,
      initSkipped: (filePath) => `Omitido (ya existe): ${filePath}`,
      initBadDocs: (unknown, valid) =>
        `${unknown.length ? `Documento desconocido en --docs: ${unknown.join(', ')}.` : '--docs no nombra ningún documento.'} Tipos válidos: ${valid.join(', ')}.`,
      initExists: (dir) =>
        `Ya existe un paquete en ${dir}; init --docs no lo sobrescribe. Para agregar un documento usa "handover new <tipo>".`,
      initDone: (created, skipped) =>
        `Inicialización completada: ${created} archivo(s) creado(s), ${skipped} omitido(s).`,
      newMissingType: (valid) =>
        `Indique el tipo de documento: handover new <tipo>. Tipos válidos: ${valid.join(', ')}.`,
      newCustomProblems: (problems) =>
        `No se puede crear el documento personalizado:\n${problems.map((p) => `  - ${p}`).join('\n')}\nUso: handover new personalizado --id <id> --title "<título>" --code <SIGLA>`,
      newCustomIdExists: (id) => `Ya existe un documento con el id "${id}" en el manifiesto.`,
      newVariantOnlyDeployment: '--variant solo se usa con manual-despliegue.',
      viewInvalid: (value, valid) => `Vista no válida "${value}". Use: ${valid.join(', ')}.`,
      viewOnlyManual: '--view y --app solo se usan con el manual de usuario.',
      manualNotFoundKey: (key, manuals) => `"${key}" no es un manual de usuario del paquete. Manuales: ${manuals.join(', ') || 'ninguno'}.`,
      manualUpdated: (key) => `Manual "${key}" actualizado en handover.yaml.`,
      newVariantInvalid: (variant, valid) => `Variante desconocida: "${variant}". Válidas: ${valid.join(', ')}.`,
      newVariantWritten: (docDir) =>
        `No se cambió nada: ${docDir} ya tiene texto propio (o viene de otra versión de la plantilla) y cambiar de variante lo borraría. Si no hay nada que conservar, borre sus archivos .md y vuelva a ejecutar el comando.`,
      newRequiresManifest:
        'El comando "new" requiere handover.yaml. Ejecute "handover migrate" primero.',
      newManifestAdded: (type, manifestPath) =>
        `Agregado "${type}" a ${manifestPath}.`,
      newManifestExists: (type, manifestPath) =>
        `"${type}" ya está listado en ${manifestPath}.`,
      newNoTemplateNotice: (type) =>
        `Aviso: el tipo "${type}" aún no tiene una plantilla específica; se creó un esqueleto genérico.`,
      documentIncluded: (type) => `El documento "${type}" vuelve a estar en la entrega, con su texto.`,
      documentExcluded: (type) => `El documento "${type}" queda fuera de la entrega. Sus archivos se conservan; vuelva a incluirlo con "handover include ${type}".`,
      documentAlready: (type, included) => `El documento "${type}" ya está ${included ? 'en la' : 'fuera de la'} entrega.`,
      documentUnknown: (type, known) => `El manifiesto no lista el documento "${type}". Documentos: ${known.join(', ')}.`,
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
      doctor: {
        title: 'Diagnóstico del entorno de handover',
        okTag: 'ok',
        missingTag: 'falta',
        warnTag: 'aviso',
        nodeOk: (v) => `Node.js ${v}`,
        nodeFail: (v) => `Node.js ${v}: se requiere la versión 22 o superior. Instale Node 22+ desde https://nodejs.org`,
        pdfWord: 'Motor PDF: Microsoft Word',
        pdfLibre: (p, origin) => `Motor PDF: LibreOffice (${p}${origin ? `; origen: ${origin}` : ''})`,
        pdfNone:
          'PDF no disponible; "handover build --no-pdf" funciona. Instale Microsoft Word (Windows) o LibreOffice para generar PDF',
        chromiumOk: 'Navegador para capturas listo (Chromium de Playwright, o Chrome/Edge del equipo)',
        chromiumMissing:
          'No hay Chromium de Playwright ni Chrome/Edge (solo para capturas/recapture). Instale Chrome o ejecute: npx playwright install chromium',
        adbOk: (bin, source, devices) =>
          devices.length > 0
            ? `adb disponible (${bin}, origen: ${source}; ${devices.length} dispositivo(s): ${devices.join(', ')})`
            : `adb disponible (${bin}, origen: ${source}; sin dispositivos conectados)`,
        adbMissing:
          'adb no encontrado (solo para capturas Android con platform: android). Instale Android SDK platform-tools, defina ANDROID_HOME/HANDOVER_ADB o app.android.adb',
        dockerOk: (v) => `Docker disponible (${v})`,
        dockerMissing:
          'Docker no disponible (solo se necesita con schema.engine: docker o pdf.engine: docker). Inicie Docker Desktop o el servicio docker si lo va a usar',
        toolSource: (source, envVar) =>
          source === 'env'
            ? `variable de entorno ${envVar}`
            : source === 'config'
              ? 'handover.yaml (tools)'
              : source === 'path'
                ? 'PATH'
                : 'ubicación de instalación conocida',
        toolInvalid: (where, value) => `${where} apunta a "${value}", que no existe`,
        installWith: (command, envVar, configKey) =>
          `Instálelo con: ${command} (o indique su ruta con la variable ${envVar} o con ${configKey} en handover.yaml)`,
        gitNone: 'No es un repositorio git (se usa para el commit entregado). Ejecute: git init',
        gitOk: (sha, dirty) =>
          `git: commit ${sha}${dirty ? ', con cambios sin confirmar (confirme o descarte antes de entregar)' : ', árbol limpio'}`,
        packageNone: 'No hay paquete en esta ruta. Ejecute: handover init',
        packageOk: (docs) => `Paquete de entrega válido: ${docs} documento(s)`,
        packageBroken: (msg) => `handover.yaml no se puede leer: ${msg}`,
        summaryOk: 'Entorno listo.',
        summaryFail: 'Falta un requisito obligatorio.',
      },
      initChecklistTitle: 'Lo que aún debe aportar (o que el agente le preguntará):',
      initChecklist: [
        'Cliente: organización, representante legal con su cargo y quien aprueba los documentos',
        'Equipo proveedor: nombre y miembros (aparecen en las firmas)',
        'Contactos posteriores a la entrega: soporte, administrador, escalamiento',
        'URLs de los entornos entregados',
        'Fecha de entrega (y de firma)',
        'Documentos requeridos por el cliente o el contrato',
        'Siguiente paso: handover sync',
      ],
      initChecklistInternal: [
        'Equipo: nombre y miembros',
        'A quién pedir soporte',
        'Entornos donde se usa (URL) y fecha de entrega',
        'Siguiente paso: handover sync',
      ],
      usage: `Uso: handover <comando> [opciones]

Comandos:
  init [--dir docs/handover]                                Crea handover.yaml y plantilla inicial
  init --docs <tipo,tipo> [--dir docs/handover]             Crea el paquete con exactamente esos documentos
  init --internal [--docs <tipo,tipo>]                      Entrega para el propio equipo: sin datos del cliente ni firmas
  new <tipo> [--dir docs/handover]                          Crea documents/<tipo>/ y lo agrega al manifiesto
  exclude <tipo> [--dir docs/handover]                      Deja un documento fuera de la entrega (sus archivos se conservan)
  include <tipo> [--dir docs/handover]                      Vuelve a incluirlo
  new manual-despliegue [--variant servidor|movil]           Elige la variante (movil: app sin servidor propio)
  new manual-usuario --id <id> --title <título> --code <SIGLA> [--view <vista>] [--app <aplicación>]
                                                            Otro manual de usuario, para otra aplicación
  init --docs ... --view computer|phone|computer-phone      Qué vista muestra el manual (sin decirlo: computadora)
  manual <id> [--view <vista>] [--title <título>] [--app <aplicación>]
                                                            Cambia la vista, el título o la aplicación de un manual
  new personalizado --id <id> --title <título> --code <SIGLA> [--chapter-page-break true|false]
                                                            Crea un documento fuera del catálogo (plan de capacitación, etc.)
  migrate [--dir docs/handover]                             Migra handover.config.yaml y manual-usuario/ a handover.yaml
  lint [<tipo>] [--dir docs/handover] [--refs] [--verbose]  Valida documento(s), variables, imágenes y estructura
  build [<tipo>] [--all [--force]] [--dir docs/handover] [--out <ruta>] [--no-pdf]
                                                            Compila documento(s) a Word (.docx) y PDF
  diagrams [tipo] [--dir docs/handover] [--force] [--prune]   Genera las imágenes de los diagramas (.mmd/.drawio/.flujo.yaml) desactualizados (de un solo documento si se indica el tipo)
  diagrams [tipo] --check [--dir docs/handover]             Valida los .flujo.yaml sin generar imágenes (sin navegador)
  diagrams <archivo.flujo.yaml> [--check] [--dir docs/handover]
                                                            Genera (o valida) un solo dibujo
  recapture [<tipo>] [--dir docs/handover] [--only <glob>] [--role <id>] [--headed] [--dump]
                                                            Ejecuta las recetas de captura
  results import <nombre> <archivo> [--commit <sha>] [--dir docs/handover]
                                                            Importa resumen de pruebas (JUnit/Vitest/Jest/Playwright)
  test <nombre> --report <archivo|carpeta|glob> [--allow-dirty] [--cwd <ruta>] [--dir docs/handover] -- <comando...>
                                                            Ejecuta las pruebas del proyecto y registra el resultado atado al commit
  sync [--only <extractores>] [--skip <extractores>] [--force] [--dry-run] [--dir docs/handover]
                                                            Extrae/actualiza dependencies, schema, api y facts solo lo que cambió
  set-commit [<ref>] [--dir docs/handover]                  Fija delivery.source.commit (por defecto HEAD) y avisa de lo que queda desactualizado
  extract dependencies|schema|api|facts [--dir docs/handover] [--spdx <archivo>] [--cyclonedx <archivo>] [--from <ruta>]
                                                            Extracción individual (avanzado)
  context [--refresh] [--dir docs/handover]                 Resumen compacto del proyecto (índice para agentes) y lo guarda en data/context.md
  check [--final] [--brief] [--json] [--verbose] [--dir docs/handover]
                                                            Verifica consistencia del paquete de entrega
  check --layout [<tipo>] [--json] [--dir docs/handover]    Revisión automática de maquetación (.docx y PDF si existe)
  status [--dir docs/handover]                              Muestra el estado del paquete
  ui [--dir docs/handover] [--port <n>] [--no-open]         Abre la interfaz web local del paquete
  ui --agent [--dir docs/handover] [--port <n>] [--no-open] La deja abierta en segundo plano y devuelve la terminal (para agentes)
  ui --stop [--dir docs/handover]                           Detiene la interfaz abierta de este paquete
  review list [--open] [--json] [--dir docs/handover]       Lista las notas de review.yaml
  review resolve <id> --note "<texto>" [--dir docs/handover] Marca una nota de review.yaml como resuelta
  doctor [--dir docs/handover] [--json]                     Comprueba el entorno (Node, PDF, Chromium, Docker, git)
  guide [<tema>]                                            Guías de casos poco comunes para agentes (sin tema: lista los temas)
  stamp <tipo> [--dir docs/handover]                        Anota la huella de lo que revisaron prueba-lectura.yaml y completitud.yaml
  skills install [--target <agente|ruta>] [--local] [--force]
                                                            Instala las skills del kit para Claude Code, Codex, Antigravity u otros agentes`,
    },
  },
  en: {
    tocTitle: 'Contents',
    figuresTitle: 'List of Figures',
    tablesTitle: 'List of Tables',
    figureLabel: 'Figure',
    tableLabel: 'Table',
    pageLabel: 'Page',
    pageOf: 'of',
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
    newSkeleton: {
      purpose: {
        title: 'Purpose',
        guide: 'guide: Describe the purpose of this document, its scope, and its intended audience.',
      },
      contents: {
        title: 'Contents',
        guide: 'guide: Develop the main content of this document with the sections, tables, or procedures that apply.',
      },
      references: {
        title: 'References',
        guide: 'guide: List related documents and reference sources. You can keep [[DOCUMENTS]] to automatically list the other documents in the package.',
        block: '[[DOCUMENTS]]',
      },
    },
    callouts: {
      note: 'Note',
      important: 'Important',
      caution: 'Caution',
      tip: 'Tip',
    },
    manifest: {
      fileNotFound: 'File not found.',
      neitherConfigExists: (manifestFile, legacyFile) =>
        `File not found (neither ${manifestFile} nor ${legacyFile} exists).`,
      yamlParseError: (msg) => `YAML parse error: ${msg}`,
      mustBeMapping: 'Manifest file must contain a YAML mapping.',
      validationFailed: (details) => `Validation failed:\n${details}`,
      commitRequired: 'delivery.source.commit is required.',
      commitMustBeQuoted:
        'Must be a quoted string (e.g. commit: "3117940"). YAML parses unquoted numeric or scientific-notation SHAs as numbers.',
      codePrefixRequired: 'delivery.codePrefix is required.',
      providerMembersFormat:
        'Must be a list of strings formatted as "Name (Role)" (e.g. "Jane Doe (Tech lead)"), not objects.',
      credentialsInConfig: (key) =>
        `Credentials must not be stored in config ("${key}"); use userEnv and passwordEnv instead.`,
      duplicateDocType: (type) => `Duplicate document type "${type}" in manifest.`,
      referenceDocNotFound: (refPath, resolvedPath) =>
        `Reference document "${refPath}" was not found (expected at ${resolvedPath}). Check brand.referenceDoc.`,
      referenceDocInvalid: (refPath, reason) =>
        `Reference document "${refPath}" is not a valid .docx/.dotx file: ${reason}.`,
      customIdRequired: 'A "personalizado" document requires "id" (lowercase slug with hyphens, e.g. training-plan).',
      customIdInvalid: (id) => `Invalid id "${id}": use lowercase letters, digits and hyphens (e.g. training-plan).`,
      customIdReserved: (id) => `The id "${id}" collides with a built-in document type; choose another.`,
      customTitleRequired: 'A "personalizado" document requires "title".',
      customCodeRequired: 'A "personalizado" document requires "code" (uppercase abbreviation, e.g. TP).',
      customCodeInvalid: (code) => `Invalid code "${code}": use 1 to 6 uppercase letters or digits (e.g. TP).`,
      customCodeDuplicate: (code) => `The code "${code}" is already used by another document in the manifest.`,
      customFieldsOnlyCustom: (type) => `"id" and "code" are only used with type: personalizado (here type: ${type}).`,
      manualFieldsOnlyManual: (type) => `"view" and "application" are only used on a user manual, not on "${type}".`,
    },
    findings: {
      severities: {
        blocker: 'Blocker',
        high: 'High',
        medium: 'Medium',
        low: 'Low',
      },
      statuses: {
        open: 'Open',
        fixed: 'Fixed',
        accepted: 'Accepted',
        rejected: 'Rejected',
      },
      verifiedLabel: 'Verified',
      validation: {
        yamlParseError: (msg, line) =>
          line !== undefined ? `YAML parse error (line ${line}): ${msg}` : `YAML parse error: ${msg}`,
        mustBeSequence: 'findings.yaml must contain a YAML sequence of findings.',
        validationFailed: (details) => `Validation failed:\n${details}`,
        invalidId: 'id must match H-001 (H- followed by at least 3 digits).',
        duplicateId: (id, firstLine) =>
          firstLine !== undefined
            ? `Duplicate finding id "${id}" (first seen on line ${firstLine}).`
            : `Duplicate finding id "${id}".`,
        commitMustBeQuoted:
          'Must be a quoted string (e.g. commit: "c31710a"). YAML parses unquoted numeric or scientific-notation SHAs as numbers.',
        fixRequiredWhenFixed: 'Findings with status "fixed" require a fix object.',
        fixCommitRequiredWhenFixed: 'Findings with status "fixed" require fix.commit.',
      },
    },
    results: {
      invalidSlug: (name) =>
        `Invalid result name "${name}". Use a slug (lowercase letters, digits, and hyphens only, e.g. backend-unit).`,
      fileNotFound: (filePath) => `Results file not found: ${filePath}.`,
      unsupportedFormat: (filePath) =>
        `Unrecognized test results format in ${filePath}. Supported formats: JUnit XML, Vitest JSON, Jest JSON, and Playwright JSON.`,
      gitRepoError: (repoDir, details) => `Could not read git state in ${repoDir}: ${details}`,
      invalidStoredFile: (filePath, details) => `Invalid stored result file (${filePath}): ${details}`,
      commitNotFound: (ref, repoDir) => `The commit given with --commit ("${ref}") does not exist in the repository (${repoDir}).`,
      explicitCommitNotice: (commit) =>
        `Results attributed to commit ${commit} given with --commit (no uncommitted changes). Make sure the tests ran on that commit.`,
      imported: (name, format, outPath, { total, passed, failed, skipped }, commit, dirty) =>
        `Imported "${name}" (${format}) -> ${outPath} (${total} total, ${passed} passed, ${failed} failed, ${skipped} skipped · commit ${commit}${dirty ? ' · dirty' : ''})`,
      testUsage:
        'Usage: handover test <name> --report <file|dir|glob> [--allow-dirty] [--cwd <path>] [--dir docs/handover] -- <command...>',
      testCommandRequired:
        'Missing test command. Put it after "--", for example: handover test api --report reports/junit.xml -- pnpm test',
      testReportRequired:
        'Missing --report <file>: the test command must write a JUnit/Vitest/Jest/Playwright report and its path is given here.',
      testDirtyTree: (files) =>
        `The working tree has changes outside docs/handover${files.length > 0 ? `: ${files.join(', ')}` : ''}. Commit them so the tests are tied to a commit, or use --allow-dirty (the result will be marked dirty).`,
      testStaleReportsIgnored: (count, report) =>
        `Ignored ${count} file(s) of ${report} older than this run (stale reports are not evidence of this run).`,
      testReportMissing: (report, exitCode, cwd) =>
        `The command finished${exitCode === null ? '' : ` with exit code ${exitCode}`} without writing the report ${report}. Check that it writes the report at that path. --report is resolved relative to --cwd (or the repository root); here that is ${cwd}. If the report is written elsewhere, use --cwd <dir>.`,
      suiteErrorsWarning: (count) =>
        `${count} test ${count === 1 ? 'suite' : 'suites'} could not run (load error, for example a missing module); counted as failures. Check the command output.`,
      testHeadChanged: (before, after) =>
        `HEAD changed while the tests ran (${before} -> ${after}); the result is not recorded.`,
      testStarting: (command, cwd) => `Running tests: ${command} (in ${cwd})`,
      testNonZeroExit: (exitCode) =>
        `The command exited with code ${exitCode}; the result was recorded anyway (failing tests are still results).`,
      testSpawnError: (details) => `Could not run the test command: ${details}`,
    },
    dependencies: {
      invalidDataFile: (filePath, details) =>
        `Invalid dependencies data file (${filePath}): ${details}`,
      invalidNotesFile: (filePath, details) =>
        `Invalid dependencies notes file (${filePath}): ${details}`,
      extracted: (outPath, { total, directProd, allProd, dev, noAssertion, skippedOptional }, commit, dirty) => {
        const skippedPart = skippedOptional ? `, ${skippedOptional} optional skipped` : '';
        return `Extracted dependencies -> ${outPath} (${directProd} direct prod, ${allProd} total prod, ${dev} dev, ${total} total, ${noAssertion} NOASSERTION${skippedPart} · commit ${commit}${dirty ? ' · dirty' : ''})`;
      },
      exportedSpdx: (filePath) => `Exported SPDX 2.3 -> ${filePath}`,
      exportedCycloneDx: (filePath) => `Exported CycloneDX 1.5 -> ${filePath}`,
      nodeModulesMissingNotice:
        'Notice: node_modules not found; extracted graph with NOASSERTION licenses. Install dependencies first to read licenses.',
      excludedWorkspacesNotice: (workspaces) =>
        `Notice: excluded workspaces: ${workspaces.join(', ')}.`,
      unknownLicensesNotice: (licenses) =>
        `Notice: found non-standard SPDX license strings (kept as written): ${licenses.join(', ')}.`,
      sbomImported: (files, tools) =>
        `SBOM imported: ${files.join(', ')}${tools.length > 0 ? ` (generated with ${tools.join('; ')})` : ''}.`,
      sbomNoGraphNotice: (files) =>
        `Warning: ${files.join(', ')} has no dependency graph; every package was marked as direct. Regenerate it with a generator that includes it (CycloneDX "dependencies" or SPDX DEPENDS_ON relationships).`,
      sbomCommandFailed: (command, details) => `The SBOM command failed (${command}): ${details}`,
      sbomFileMissing: (file) =>
        `SBOM ${file} (dependencies.sbom) does not exist. Generate it (dependencies.sbomCommand) or fix the path.`,
      noSourceHint:
        'No Node lockfile or SBOM found. For other ecosystems (Gradle, Maven, Python, Go...) generate an SBOM and use `handover extract dependencies --from <file>` or set dependencies.sbom in handover.yaml.',
    },
    schema: {
      dockerMissing:
        'Docker is not running. Start it, or set schema.urlEnv in handover.yaml to read an existing database.',
      psqlMissing: 'psql was not found in PATH; it is required to read a database given with schema.urlEnv.',
      urlEnvMissing: (name) => `The environment variable ${name} (schema.urlEnv) is not set.`,
      urlInvalid: (name) => `The environment variable ${name} does not hold a valid connection URL.`,
      containerFailed: (name, details) => `Could not start the temporary database (${name}): ${details}`,
      engineUrlRequired: 'schema.engine: url requires schema.urlEnv (the environment variable holding the database URL).',
      pgliteFailed: (details) =>
        `Could not start the embedded temporary database (PGlite): ${details}\nYou can use schema.engine: docker or schema.urlEnv in handover.yaml.`,
      pgliteMigrateHint:
        'If the project uses extensions PGlite does not support (e.g. PostGIS) or features only a full Postgres has, set schema.engine: docker or schema.urlEnv in handover.yaml.',
      migrateRequired:
        'Set schema.migrate in handover.yaml (the project migration command) or schema.urlEnv to read an existing database.',
      migrating: (command) => `Applying migrations on a temporary database: ${command}`,
      migrateFailed: (command, code, tail) => `Migrations failed ("${command}", exit ${code}):\n${tail}`,
      introspectionFailed: 'Could not read the database catalog (invalid psql output).',
      sqliteSourceRequired:
        'schema.engine: sqlite requires exactly one of: schema.database (a .db file), schema.sql (SQL files or globs) or schema.room (an Android module using Room).',
      sqliteUnavailable: (v) =>
        `schema.engine: sqlite uses the built-in node:sqlite module, which needs Node.js 22.13 or later (this is ${v}). On Node 22.5 to 22.12 run with NODE_OPTIONS=--experimental-sqlite.`,
      sqliteFileMissing: (file) => `The SQLite file "${file}" does not exist (schema.database, path relative to the repository).`,
      sqliteOpenFailed: (file, details) => `Could not read the SQLite database "${file}": ${details}`,
      sqlNoFiles: (patterns) => `No file matches schema.sql (${patterns.join(', ')}); paths are relative to the repository.`,
      sqlFailed: (file, details) => `The SQL file ${file} failed to apply in SQLite: ${details}`,
      roomDirMissing: (dir) => `The Room module directory "${dir}" does not exist (schema.room, path relative to the repository).`,
      roomNoSchema: (dir) =>
        `No Room schema found in "${dir}": neither exported JSON (schemas/<Database>/<version>.json) nor a generated *_Impl class under build/generated/ksp|kapt. Build the module first (for example ./gradlew :app:kspDebugKotlin), or enable exportSchema with room.schemaLocation.`,
      roomJsonInvalid: (file, details) => `The exported Room schema (${file}) is invalid: ${details}`,
      roomImplStale: (files, commitDate) =>
        `Room WARNING: the generated class (${files.join(', ')}) is older than the delivery commit (${commitDate}); it may not reflect the current schema. Rebuild the module (for example ./gradlew :app:kspDebugKotlin) before extracting.`,
      roomImplNote: (files) =>
        `Room: no exported JSON; reading the schema from the generated class (${files.join(', ')}). It needs a prior build and may be out of date with the code.`,
      roomStatementSkipped: (statement, details) => `Room: a statement was skipped (${statement}...): ${details}`,
      mysqlSourceRequired:
        'schema.engine: mysql requires schema.urlEnv (an existing database) or schema.migrate (applied in a temporary mysql container).',
      mysqlConnectFailed: (details) => `Could not connect to or read the MySQL database: ${details}`,
      configMissing: 'The schema section is missing in handover.yaml (engine, migrate or urlEnv). Example:\n  schema:\n    migrate: "<your migration command>"\n    env:\n      DATABASE_URL: "{url}"',
      invalidDataFile: (filePath, details) => `Invalid schema data file (${filePath}): ${details}`,
      invalidNotesFile: (filePath, details) => `Invalid schema notes file (${filePath}): ${details}`,
      extracted: (outPath, tables, columns, functions, commit, dirty) =>
        `Extracted schema -> ${outPath} (${tables} tables, ${columns} columns, ${functions} functions · commit ${commit}${dirty ? ' · uncommitted changes' : ''})`,
    },
    api: {
      configMissing: 'The api section is missing in handover.yaml (openapi: a repository file or the URL of the running app). Example:\n  api:\n    openapi: openapi.yaml',
      fileMissing: (location) => `OpenAPI document "${location}" does not exist (path relative to the repository).`,
      fetchFailed: (location, details) => `Could not download the OpenAPI from ${location}: ${details}. Is the application running?`,
      notOpenApi: (location) => `"${location}" is not a valid OpenAPI document (openapi/swagger or paths missing).`,
      invalidDataFile: (filePath, details) => `Invalid API data file (${filePath}): ${details}`,
      invalidNotesFile: (filePath, details) => `Invalid API notes file (${filePath}): ${details}`,
      skippedExternalRefs: (paths) =>
        `Notice: skipped ${paths.length} path(s) with external or unresolved $ref: ${paths.join(', ')}.`,
      extracted: (outPath, operations, tags, commit, dirty) =>
        `Extracted API -> ${outPath} (${operations} operations in ${tags} tags · commit ${commit}${dirty ? ' · uncommitted changes' : ''})`,
    },
    blocks: {
      agreements: {
        caption: 'Agreed handling of the observations',
        headers: ['ID', 'Observation', 'Agreed handling', 'Responsible', 'Target date'],
        accepted: 'Delivered as is, as a known limitation',
        fix: 'Will be fixed',
        none: 'No open observations.',
        pending: 'Pending',
        toAgree: 'To be agreed',
        undecidedQuestion: 'Which open findings will be fixed, by whom and by when?',
        deadlineQuestion: 'By when will the pending findings be fixed?',
        provider: 'Provider team',
      },
      manuals: {
        none: 'For questions about using the system, ask the contacts below.',
        one: (title, code, version) => `The complete step by step, with what to do if something fails, is in the ${title} (${code}, version ${version}).`,
        several: 'The complete step by step, with what to do if something fails, is in the manual of the application you use.',
        caption: 'User manuals',
        headers: ['Code', 'Document', 'Version'],
      },
      captions: {
        deliverables: 'Deliverables',
        documents: 'Related documents',
        findingsAll: 'Findings',
        findingsOpen: 'Open findings',
        findingsFixed: 'Fixed findings',
        tests: 'Test results',
        contacts: 'Contacts',
        environments: 'Environments',
        parties: 'Parties and signatures',
        depsSummary: 'Dependencies summary by license',
        depsSummaryExcluded: (excluded) =>
          `Dependencies summary by license (excluded: ${excluded.join(', ')})`,
        depsDirect: 'Direct dependencies',
        depsByLicense: (licenses) => `Dependencies with license: ${licenses}`,
      },
      headers: {
        deliverables: ['#', 'Code', 'Deliverable', 'Detail / Version'],
        documents: ['Code', 'Document', 'Version', 'Status'],
        findings: ['ID', 'Description', 'Severity', 'Status', 'Fix'],
        tests: ['Suite', 'Total', 'Passed', 'Failed', 'Skipped', 'Commit', 'Date'],
        testsWithFiles: ['Suite', 'Files', 'Total', 'Passed', 'Failed', 'Skipped', 'Commit', 'Date'],
        contacts: ['Role', 'Name', 'Phone', 'Email'],
        environments: ['Environment', 'URL', 'Notes'],
        parties: ['Party', 'Role', 'Name', 'Signature', 'Date'],
        depsSummary: ['License', 'Direct', 'Total'],
        depsDirect: ['Package', 'Version', 'License', 'Workspaces', 'Purpose'],
        depsByLicense: ['Package', 'Version', 'License', 'Kind', 'Workspaces', 'Justification'],
      },
      plan: {
        destination: 'Delivery destination',
        temporary: 'Temporary environment',
        scope: 'Scope of the handover',
        accounts: 'Accounts, external services and costs',
        support: 'Warranty and support terms',
        channels: 'Support channels',
        where: 'Place and dates of acceptance testing',
        testers: 'Acceptance testing participants',
        pair: ['Item', 'Detail'],
        accountHeaders: ['Service', 'Account owner', 'Paid by'],
        testerHeaders: ['Participation', 'Name', 'Role tested'],
        labels: {
          destination: 'Where it will be used', service: 'Cloud service', system: 'Operating system', domain: 'Domain or address', https: 'HTTPS', operator: 'Operated by', distribution: 'Mobile app distribution',
          platform: 'Platform', url: 'Address', until: 'Available until', moveData: 'Its data', scope: 'Handed over',
          duration: 'Warranty', start: 'Runs from', covered: 'Covers', excluded: 'Does not cover', contact: 'Support contact', hours: 'Hours', response: 'Response time',
          where: 'Place or environment', from: 'From', to: 'To',
        },
        noTemporary: 'There is no temporary environment',
        moveData: { yes: 'Moved to the final environment', no: 'Not moved' },
        noAccounts: 'No third-party accounts are needed',
        coordination: 'Coordination and sign-off',
        tester: 'Tester',
        support_: 'Technical support',
        supportRole: 'Questions and recording of observations',
        temporaryNote: 'Temporary environment',
        workaround: (text) => `Workaround: ${text}`,
      },
      depsTotalLabel: 'Total',
      depsSkippedOptionalFootnote: (count) =>
        `Note: ${count} optional package(s) not installed on this platform were omitted (e.g., binaries for another OS or architecture).`,
      depsKindDirectProd: 'Direct (prod)',
      depsKindTransitiveProd: 'Transitive (prod)',
      depsKindDirectDev: 'Direct (dev)',
      emptyBlock: 'No entries',
      depsKindTransitiveDev: 'Transitive (dev)',
      acceptance: {
        logCaption: 'Execution log of the test cases',
        logHeaders: ['Case', 'Actual result', 'Status', 'Tester and date', 'Evidence or observation'],
        checks: { pass: 'Accepted', fail: 'Not accepted', na: 'Not applicable' },
        obsCaption: 'Register of non-conformities and observations',
        obsHeaders: ['Obs. ID', 'PA case', 'Description and evidence', 'Severity', 'Agreed action and deadline', 'Status'],
        severities: { critical: 'Critical', medium: 'Medium', low: 'Low' },
        statuses: { open: 'Open', resolved: 'Resolved' },
        findingRef: (id) => `Finding ${id}`,
        summaryCaption: 'Acceptance results summary',
        summaryHeaders: ['Item', 'Cases'],
        summaryRows: {
          total: 'Total cases',
          critical: 'Critical cases',
          pass: 'Accepted',
          fail: 'Not accepted',
          na: 'Not applicable',
          pending: 'Not executed',
        },
        traceCaption: 'Traceability matrix',
        traceHeaders: ['Feature', 'Cases', 'Manual section', 'Result', 'Findings'],
        traceManualMissing: '[to confirm]',
        traceResult: ({ total, pass, fail, na, pending }) => {
          if (total === 0 || pending === total) return 'Not executed';
          const base = `${pass} of ${total} passed`;
          const extras: string[] = [];
          if (fail > 0) extras.push(`${fail} failed`);
          if (na > 0) extras.push(`${na} N/A`);
          return extras.length > 0 ? `${base} (${extras.join(', ')})` : base;
        },
      },
      defaultClientRole: 'Client representative',
      taxIdLabel: 'Tax ID',
      defaultProviderRole: 'Provider',
      errors: {
        unknownBlock: (raw) =>
          `Unknown block: "${raw}". Valid blocks: [[DELIVERABLES]], [[DOCUMENTS]], [[FINDINGS]], [[TESTS]], [[CONTACTS]], [[ENVIRONMENTS]], [[PARTIES]], [[DEPENDENCIES]], [[DESTINATION]], [[TEMPORARY_ENVIRONMENT]], [[HANDOVER_SCOPE]], [[ACCOUNTS]], [[SUPPORT]], [[ACCEPTANCE_PLAN]], [[FINDING_AGREEMENTS]].`,
        unexpectedArgs: (name, args) =>
          `Block [[${name}]] does not accept arguments (got "${args}").`,
        invalidFilterArg: (raw) =>
          `Invalid argument in "${raw}". Use status=open|fixed|all.`,
        invalidDepsArg: (raw) =>
          `Invalid argument in "${raw}". Use summary, direct, or licenses=A,B (optional: dev=yes).`,
        missingDepsData:
          'data/dependencies.json does not exist. Run "handover extract dependencies" before building this block.',
        invalidSchemaArg: (raw) =>
          `Invalid argument in "${raw}". Use summary, tables, table=<name>, functions, relations or diagram.`,
        unknownSchemaTable: (table) => `Table "${table}" does not exist in data/schema.json.`,
        ambiguousSchemaTable: (table) =>
          `Table name "${table}" is ambiguous (exists in multiple schemas). Use <schema>.${table}.`,
        invalidApiArg: (raw) =>
          `Invalid argument in "${raw}". Use summary or tag=<name>, or the block without arguments.`,
        unknownApiTag: (tag) => `Tag "${tag}" has no operations in data/api.json.`,
      },
      schema: {
        summaryCaption: 'Schema summary',
      pgliteNote: (v) =>
        `The schema was extracted with PGlite (embedded PostgreSQL, version ${v}), not with the production server: the real server version may differ. You can declare it with schema.serverVersion in handover.yaml.`,
        summaryHeaders: ['Item', 'Count'],
        summaryRows: {
          tables: 'Tables',
          columns: 'Columns',
          foreignKeys: 'Foreign keys',
          checks: 'CHECK constraints',
          indexes: 'Indexes',
          triggers: 'Triggers',
          functions: 'Functions',
        },
        columnsCaption: (table) => `Columns of ${table}`,
        columnsHeaders: ['Column', 'Type', 'Null', 'Default', 'Description'],
        yes: 'Yes',
        no: 'No',
        noDescription: 'No description',
        functionsCaption: 'Database functions',
        functionsHeaders: ['Function', 'Arguments', 'Returns', 'Language', 'Description'],
        relationsCaption: 'Relationships between tables (foreign keys)',
        relationsHeaders: ['Table', 'Columns', 'References', 'Constraint'],
      },
      api: {
        summaryCaption: 'API summary',
        summaryHeaders: ['Area', 'Endpoints'],
        total: 'Total',
        tagCaption: (tag) => `Endpoints: ${tag}`,
        headers: ['Method', 'Path', 'Access', 'Description'],
        public: 'Public',
        authenticated: 'Signed in',
        noSummary: 'No description',
        untagged: 'No area',
        deprecated: '(deprecated)',
      },
    },
    check: {
      summary: (errors, warnings) => `${errors} errors, ${warnings} warnings`,
      briefTotal: (errors, warnings) => `Total: ${errors} errors, ${warnings} warnings`,
      clean: 'Package consistent: 0 errors, 0 warnings',
      sourceCommitMissingConfig:
        'Missing delivery.source.commit in handover.yaml. Set delivery.source.repo and delivery.source.commit (quoted).',
      sourceRepoNotGit: (repoDir) =>
        `Path delivery.source.repo (${repoDir}) is not a valid git repository. Check delivery.source.repo in handover.yaml.`,
      sourceCommitUnset: 'The delivered commit is not set yet: when closing, with the code committed, use "handover set-commit".',
      sourceCommitNotFound: (commit, repoDir) =>
        `Delivered commit "${commit}" does not exist in repository (${repoDir}). Check delivery.source.commit in handover.yaml.`,
      sourceHeadDiffers: (headShort, deliveredShort) =>
        `HEAD (${headShort}) differs from delivered commit (${deliveredShort}). Check out the delivered commit or, if HEAD is the one to deliver, update delivery.source.commit with "handover set-commit".`,
      resultInvalid: (details) =>
        `Invalid test result file: ${details}. Re-import it with "handover results import".`,
      resultCommitMismatch: (name, resultShort, deliveredShort) =>
        `Result "${name}" was recorded at commit ${resultShort}, which differs from delivered commit (${deliveredShort}). Re-import it from the delivered commit with "handover results import ${name} <file>".`,
      resultDirty: (name, dirtyFiles) => {
        const filesPart =
          dirtyFiles && dirtyFiles.length > 0 ? `: ${dirtyFiles.join(', ')}` : '';
        return `Result "${name}" was imported with uncommitted changes (dirty=true)${filesPart}. Commit changes, re-run tests, and re-import with "handover results import ${name} <file>".`;
      },
      resultUnverifiedProvenance: (name) =>
        `Result "${name}" was imported by hand (runner: import), so its provenance is unverified. For the final delivery run it with "handover test ${name} --report <file> -- <command>".`,
      dataInvalid: (relFile, details, extractor) =>
        `Invalid data file (${relFile}): ${details}. Re-run "handover extract ${extractor}".`,
      dataCommitMismatch: (relFile, dataShort, deliveredShort, extractor) =>
        `File "${relFile}" was extracted at commit ${dataShort}, which differs from delivered commit (${deliveredShort}). Re-extract it from the delivered commit with "handover extract ${extractor}".`,
      dataDirty: (relFile, extractor, dirtyFiles) => {
        const filesPart =
          dirtyFiles && dirtyFiles.length > 0 ? `: ${dirtyFiles.join(', ')}` : '';
        return `File "${relFile}" was extracted with uncommitted changes (dirty=true)${filesPart}. Commit changes and re-run "handover extract ${extractor}".`;
      },
      depsNotesInvalid: (details) =>
        `Invalid docs/handover/notes/dependencies.yaml file: ${details}.`,
      depsMissingPurpose: (pkgName, version) =>
        `Direct production dependency "${pkgName}" (${version}) is missing a purpose in docs/handover/notes/dependencies.yaml.`,
      depsAttentionLicense: (pkgName, version, license) =>
        `Dependency "${pkgName}" (${version}) uses attention license "${license}" without justification in docs/handover/notes/dependencies.yaml.`,
      depsNoAssertion: (workspace, count, vendors, fromSbom) => {
        const who =
          vendors.length === 1 ? vendors[0].vendor : vendors.length === 2 ? `${vendors[0].vendor} and ${vendors[1].vendor}` : `${vendors.length} vendors`;
        const subject = `${count} ${count === 1 ? 'dependency' : 'dependencies'} from ${who}: the license could not be read`;
        const where = workspace === '.' ? '' : ` in "${workspace}"`;
        const keys = vendors.slice(0, 3).map((v) => `"${v.pattern}"`).join(', ');
        return `${subject}${where}. ${
          fromSbom
            ? 'The SBOM generator could not read it. '
            : 'Install the dependencies (pnpm install / npm ci / yarn install) and re-run handover sync; if it stays: '
        }Find it at the official source and record it once in notes/dependencies.yaml, under licenses, with the key ${keys} and its source: { license, source }.`;
      },
      schemaUndescribed: (table, count, columns) =>
        `Table "${table}" has ${count} column(s) without a description: ${columns.slice(0, 5).join(', ')}${columns.length > 5 ? '…' : ''}. Describe them in docs/handover/notes/schema.yaml or list them in undocumented.`,
      apiMissing:
        'A document uses [[ENDPOINTS]] but data/api.json does not exist. Run "handover extract api".',
      apiNoSummary: (count, keys) =>
        `${count} API operation(s) without a description: ${keys.slice(0, 5).join(', ')}${keys.length > 5 ? '…' : ''}. Add a summary in the OpenAPI or in docs/handover/notes/api.yaml.`,
      apiNoteStale: (key) =>
        `docs/handover/notes/api.yaml describes operation "${key}", which does not exist in the extracted API: the note is stale.`,
      schemaMissing:
        'A document uses [[SCHEMA]] but data/schema.json does not exist. Run "handover extract schema".',
      depsInstallHint:
        'More than half of the production dependencies have an undetermined license (NOASSERTION): install the dependencies (pnpm install / npm ci / yarn install) before handover sync to read the licenses.',
      moreIssues: (count) => `… and ${count} more (use --verbose)`,
      codeCounts: (counts) => `By code: ${counts}`,
      fixHints: {
        commitOutside:
          'commit the changes outside docs/handover and run handover sync again',
        resultCommitOutside: (name) =>
          `commit the changes outside docs/handover, re-run the tests and re-import: handover results import ${name ?? '<name>'} <file>`,
        schemaMissing:
          'handover sync (needs Docker or schema.urlEnv); if the database is not part of the delivery, remove the [[SCHEMA]] blocks',
        resultsImport: (name) => `handover results import ${name ?? '<name>'} <file>`,
      },
      schemaNoteUnknownTable: (table) =>
        `docs/handover/notes/schema.yaml describes table "${table}", which does not exist in the extracted schema: the note is stale.`,
      schemaNoteAmbiguousTable: (table) =>
        `docs/handover/notes/schema.yaml uses ambiguous table name "${table}" (exists in multiple schemas). Use <schema>.${table}.`,
      schemaNoteUnknownColumn: (table, column) =>
        `docs/handover/notes/schema.yaml describes column "${table}.${column}", which does not exist in the extracted schema: the note is stale.`,
      findingFixCommitMissing: (id) =>
        `Finding ${id} has status "fixed" but is missing fix.commit. Add fix.commit (quoted) in findings.yaml.`,
      findingFixCommitUnknown: (id, commit, repoDir) =>
        `Finding ${id} references unknown commit "${commit}" in ${repoDir}. Fix fix.commit in findings.yaml.`,
      findingFixNotInDelivery: (id, fixCommit, deliveredShort) =>
        `Finding ${id} has fix.commit "${fixCommit}" which is not an ancestor of delivered commit (${deliveredShort}): the fix is not in the delivered version. Merge the fix or update delivery.source.commit.`,
      findingWithoutAgreement: (ids) =>
        `The agreed handling table of the certificate does not say what happens with ${ids.join(', ')}, still open in findings.yaml. Add the handling, owner and date.`,
      planUndecided: (part, documents) => `Undecided: ${part}. It is printed as a question in ${documents.join(', ')}. Decide it in "Decisiones" of handover ui (delivery.plan in handover.yaml).`,
      deliveryUndecided: (name, key) => `${name} (delivery.${key}) is undecided: a document cites it and it is neither written nor declared as not applying.`,
      copyOutdated: (document, copies) => `"${document}" holds an outdated copy of screenshots of another document (${copies}). Point the figure at the original and delete the copy.`,
      findingNotCited: (id, document) => `Finding ${id} says it affects "${document}", and that document does not cite it.`,
      agreementPending: (undecided, undated, documents) => `Open findings without agreed handling: ${undecided}; decided without a target date: ${undated}. Printed as a question in ${documents}. Decide it in "Findings" of handover ui.`,
      deliveryMissing: (data, documents) => `${data} delivery data not filled in, cited in ${documents} ${documents === 1 ? 'document' : 'documents'}. Fill them in handover.yaml or in "Delivery data" (use --verbose to see them).`,
      blockerFindingOpen: (id, title) =>
        `Open blocker finding: ${id} — "${title}". Resolve it and update its status and fix.commit in findings.yaml.`,
      docDirMissing: (type, relDir) =>
        `Document directory for "${type}" is missing (${relDir}). Run "handover new ${type}" or remove it from handover.yaml.`,
      pdfMissing: (type, pdfFile) =>
        `The PDF for document "${type}" is missing (${pdfFile}). Run "handover build ${type}"; if no PDF engine is available, install LibreOffice or Word, or set pdf.engine: docker in handover.yaml (or pdf.engine: none if the delivery has no PDF).`,
      pdfStale: (type, pdfFile, docxFile) =>
        `PDF "${pdfFile}" of ${type} is older than "${docxFile}". Rebuild it.`,
      readingTestMissing: (type) =>
        `Missing 5-second reading test record for ${type} (create prueba-lectura.yaml after testing the drawings with a fresh reader).`,
      readingTestStale: (type, flowFile) =>
        `Drawing "${flowFile}" of ${type} changed after the last reading test (prueba-lectura.yaml). Re-run the test and update the record. Then run "handover stamp ${type}".`,
      readingTestInvalid: (type, file, problem) =>
        `The record ${file} of ${type} cannot be read: ${problem === 'yaml' ? 'it is not valid YAML' : 'it must be a map of keys (and so must "huella", when present)'}. Fix it.`,
      completenessInvalid: (type, file, problem) =>
        `The record ${file} of ${type} is not usable: ${problem === 'yaml' ? 'it is not valid YAML' : problem === 'shape' ? 'it must be a map of keys (and so must "huella", when present)' : '"cubierto" (or "covered") with the list of what was audited is missing'}. Fix it (handover guide completeness).`,
      completenessMissing: (type) =>
        `Missing independent completeness audit for ${type} (create completitud.yaml after auditing against the code; see "handover guide completeness").`,
      completenessStale: (type, newerFile) =>
        `File "${newerFile}" of ${type} changed after the last completeness audit (completitud.yaml). Re-run the audit, update the record and run "handover stamp ${type}".`,
      completenessGap: (type, item) =>
        `Unresolved gap in completeness audit of ${type}: ${item}.`,
      docNotBuilt: (type, outFile) =>
        `Document "${type}" has never been built (${outFile}). Run "handover build ${type}".`,
      docStale: (type, outFile, newerSource) =>
        `Document "${type}" is stale (${outFile} is older than ${newerSource}). Run "handover build ${type}".`,
      manifestPlaceholder: (fieldPath, placeholder) =>
        `Unfilled placeholder in ${fieldPath}: "${placeholder}". Replace it with the real value in handover.yaml.`,
      unknownFindingRef: (id) =>
        `Unknown finding reference "${id}". Add it to findings.yaml or fix the ID in the text.`,
      findingsMissing:
        'The document uses [[HALLAZGOS]] and there is no findings.yaml, so it will say there are no findings. Create it (handover guide findings); if there really are none, make it contain [].',
      unwritten: (count) => `unwritten: ${count} template placeholders.`,
      unwrittenDocs: (count) => (count === 1 ? '1 unwritten document.' : `${count} unwritten documents.`),
      reviewOpen: (count) =>
        count === 1
          ? '1 open response in review.yaml not yet applied.'
          : `${count} open responses in review.yaml not yet applied.`,
      reviewInvalid: (details) => `Invalid review.yaml: ${details}`,
      acceptanceInvalid: (details) => `Invalid acceptance.yaml: ${details}`,
      acceptanceUnknownCase: (id, where) =>
        `acceptance.yaml mentions case "${id}" (${where}), which is not in section 5 of the acceptance tests document. Fix the identifier or add the case to the document.`,
      acceptancePending: (pending, total) =>
        pending === 1
          ? `1 of ${total} acceptance cases has no result recorded in acceptance.yaml.`
          : `${pending} of ${total} acceptance cases have no result recorded in acceptance.yaml.`,
      acceptanceCriticalFailed: (ids) =>
        `Critical acceptance cases not accepted: ${ids.join(', ')}. Fix the system and repeat the test before the final delivery.`,
      acceptanceCriticalObservation: (ids) =>
        `Open critical acceptance observations: ${ids.join(', ')}. Close them (status resolved) before the final delivery.`,
      traceCaseMissing: (featureId, caseId) =>
        `Feature ${featureId} lists case "${caseId}", which does not exist in section 5 of the acceptance tests document.`,
      traceCaseOrphan: (caseId) =>
        `Case "${caseId}" in section 5 is not listed by any CP-xx feature in section 4.`,
      traceInconsistent: (caseId, featureId) =>
        `Case "${caseId}" references ${featureId} in Traceability, but ${featureId} does not list "${caseId}" back in section 4.`,
      traceFeatureUntested: (featureId) =>
        `Feature ${featureId} has no test cases linked in section 4.`,
      traceManualExcluded: (key) => `Traceability cites the user manual, which is out of the delivery. Bring it back with "handover include ${key}" or remove those citations from the cases.`,
      traceManualRefMissing: (ref, where) =>
        `Manual reference "${ref}" (${where}) does not match any heading in manual-usuario.`,
    },
    layout: {
      pageLabel: (n) => `page ${n}`,
      sectionLabel: (sec) => `section ${sec}`,
      docLabel: 'document',
      tableWord: 'Table',
      imageWord: 'image',
      wideTable: 'table wider than text area',
      wideTableDetail: (table, w, tw) => `${table}: ${w} cm > ${tw} cm`,
      cellOverflow: 'cell with long unbreakable token',
      cellOverflowDetail: (table, token, cw, count) =>
        count > 1
          ? `${table}: "${token}" in ${cw} cm col. (+${count - 1} more)`
          : `${table}: "${token}" in ${cw} cm col.`,
      imageOverflow: 'image exceeds text area',
      imageOverflowDetail: (img, w, h, tw, th) => `${img}: ${w}×${h} cm > ${tw}×${th} cm`,
      imageSmall: 'very small image (< 4 cm wide)',
      imageSmallDetail: (img, w) => `${img}: ${w} cm wide`,
      orphanHeading: 'orphan heading at bottom of page',
      sparsePage: 'almost empty page (< 15% lines)',
      sparsePageDetail: (lines, refLines, pct) => `${lines}/${refLines} lines (~${pct}%)`,
      longTable: 'long table split across multiple pages',
      longTableDetail: (table, start, end, span) => `${table}, pp. ${start}–${end} (${span} pp.)`,
      skippedPrefix: (reason) => `skipped: ${reason}`,
      skippedNoDocx: 'generated .docx not found (run handover build)',
      skippedNoPdf: 'no PDF found: skipping orphan heading, sparse page, and split table checks',
      skippedNoPdftotext: 'pdftotext not found on PATH: skipping orphan heading, sparse page, and split table checks',
      skippedPdfExtractFailed: 'failed to extract PDF text with pdftotext: skipping orphan heading, sparse page, and split table checks',
      noAlerts: 'no alerts in executed checks',
      reminder: 'Note: --layout only points to pages and places to review; it does not approve layout. Visually inspect the flagged pages, the cover, and the table of contents.',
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
        diagramTooDense: (file, kind, count, max) =>
          `Diagram ${file} has ${count} ${kind === 'er' ? 'entities' : 'nodes'} (recommended maximum ${max}): it is unreadable on portrait A4. Split it into several diagrams (aim for 5 to 6 nodes, never more than ${max}).`,
        flowWithoutText: (file) =>
          `Flow ${file} has no written steps in the same section: add "[[FLOW ${file}]]" or the procedure with those steps.`,
        imageOutsidePackage: (file) => `The image "${file}" is outside the handover package. Copy it into assets/ or use the one of another document of the package.`,
        flowMarkOutdated: (capture) =>
          `The mark of "${capture}" belongs to another image and is not drawn: take it again with "handover recapture".`,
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
          `Marker that does not say what is missing: "${marker}". Resolve it with the fact, a concrete question or what is left to verify (handover guide markers).`,
        brokenAnchor: (anchor) =>
          `The link to "#${anchor}" leads to no section of this document. Fix the anchor or, if it is in another document, use {{ref:<type>#${anchor}}}.`,
        openQuestion: (question) => `Unanswered question: "${question}". Resolve it with the person's answer.`,
        pendingVerification: (missing) =>
          `Not verified yet: "${missing}". Resolve it by checking it, or state it as a limitation.`,
        notApplicable: 'Not applicable',
        citesExcludedDoc: (varPath, docType) =>
          `"{{${varPath}}}": cites document ${docType}, which is out of the delivery. Bring it back with "handover include ${docType}" or remove the reference.`,
        unresolvedRef: (ref, reason, docKey, anchor) =>
          reason === 'excluded'
            ? `"{{${ref}}}": cites document ${docKey}, which is out of the delivery. Bring it back with "handover include ${docKey}" or remove the reference.`
            : reason === 'doc'
            ? `"{{${ref}}}": document "${docKey}" does not exist in the package.`
            : reason === 'anchor'
              ? `"{{${ref}}}": document "${docKey}" has no heading with anchor "#${anchor}". Use the format {{ref:document#anchor}}.`
              : `"{{${ref}}}": heading "#${anchor}" of "${docKey}" is not numbered (use numbered headings such as "2.3 Title").`,
        refText: (number, title) => `section ${number} of ${title}`,
        unresolvedVariable: (varPath) =>
          `Unknown or empty variable: "{{${varPath}}}". Check handover.yaml.`,
        unresolvedVariableMissingDoc: (varPath, docType) =>
          `"{{${varPath}}}": document "${docType}" is not in the package. Add it with "handover new ${docType}" or remove the reference.`,
        multilineVariableValue: (varPath) =>
          `Variable "{{${varPath}}}" contains line breaks and cannot be used inline.`,
        variableInCode: (varPath) =>
          `Variable "{{${varPath}}}" is inside an inline code span and will be kept verbatim. Remove the backticks or use a code block marked "vars" (\`\`\`text vars) to resolve it; escape it as "\\{{${varPath}}}" (shown as "{{") if the literal is intentional.`,
        templatePlaceholder: (placeholder) =>
          `Unfilled template placeholder: "${placeholder}". Replace it with the real value before delivering the manual.`,
        groupedTemplatePlaceholders: (count, examples) =>
          `${count} unfilled template placeholders (first ${examples.length}: ${examples.join(', ')}; use --verbose to see all).`,
        groupedUnresolvedMarkers: (count, examples) =>
          `${count} markers that do not say what is missing (first ${examples.length}: ${examples.join(', ')}; use --verbose to see all). See handover guide markers.`,
        groupedOpenQuestions: (count, examples) =>
          `${count} unanswered questions (first ${examples.length}: ${examples.join(', ')}; use --verbose to see all).`,
        groupedPendingVerifications: (count, examples) =>
          `${count} steps left to verify (first ${examples.length}: ${examples.join(', ')}; use --verbose to see all).`,
        lineExample: (line, token) =>
          line !== undefined ? `line ${line} "${token}"` : `"${token}"`,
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
    manualView: {
      same: 'The view did not change.',
      unreadable: 'The capture recipes could not be read: check which screenshots must be retaken.',
      retake: (names, phone) => `Retake on a ${phone ? 'phone' : 'computer'} (handover recapture): ${names.join(', ')}.`,
      drop: (names, phone) => `These screenshots ask for a ${phone ? 'computer' : 'phone'} and no longer fit (remove device from their recipe, or the figure): ${names.join(', ')}.`,
      addPhone: 'Add phone screenshots (device: \'movil\') where the screen changes, and the section about using it on a phone.',
      removeSection: 'Remove the section about using it on a phone and the texts about the phone.',
      nothing: 'No screenshot with a web recipe to retake; check the text and the figures.',
    },
    recapture: {
      invalidRecipe: (filePath, details, expectedShape) =>
        `Invalid capture recipe "${filePath}":\n${details}\nExpected recipe shape: ${expectedShape}`,
      invalidAndroidRecipe: (filePath, details, expectedShape) =>
        `Invalid Android capture recipe "${filePath}":\n${details}\nExpected Android recipe shape: ${expectedShape}`,
      invalidRecipeClipHint: 'expected clip: { locator: string, padding?: number }',
      loginNoSession: (roleId) =>
        `login did not produce a session for role "${roleId}": the app kept showing the login screen or stored no cookies/storage. Check the credentials and captures/_login.capture.mjs.`,
      roleMissingCredentialPair: (roleId, roleName, missingField) =>
        `Role "${roleId}" (${roleName}) must define both "userEnv" and "passwordEnv" in app.roles (missing "${missingField}").`,
    },
    stamp: {
      missingDocument: 'Say which document: handover stamp <document>',
      noRecord: (type) => `${type} has no prueba-lectura.yaml or completitud.yaml: there is nothing to stamp.`,
      invalid: (file, detail) => `${file} is not a valid YAML record: ${detail}`,
      notAMap: 'it must be a map of keys (and so must "huella", when present)',
      recorded: (file, count) => `${file}: recorded the hash of ${count} file(s)`,
    },
    skills: {
      usage: 'Usage: handover skills install [--target <agents|claude|codex|antigravity|all|path>] [--local] [--force]',
      unknownSubcommand: (sub) => `Unknown skills subcommand: "${sub}".`,
      unknownTarget: (target, names) =>
        `Unknown target: "${target}". Use ${names.join(', ')} or a path (for a folder here, ./${target}).`,
      sourceMissing: (dir) => `Skills folder not found: ${dir}`,
      installed: (count) => `Installed ${count} skills into:`,
      backedUp: (from, to) => `The previous folder ${from} was renamed to ${to}.`,
      skippedHeading: (count) => `Left ${count} item(s) untouched:`,
      reasons: {
        foreign: 'a skill handover did not install. Rename it, or use --force (yours is first kept in "skills.anterior", next to the skills folder).',
        link: 'a symlink or junction. Remove the link to install there (--force does not replace links).',
        'not-folder': 'not a folder. Move or delete it and install again.',
      },
      nothingInstalled: 'No skill was installed.',
    },
    diagrams: {
      fileMissing: (file) => `File not found: ${file}`,
      drawioMissing: (name) =>
        `Cannot render "${name}": draw.io desktop is not installed. Install it (https://github.com/jgraph/drawio-desktop/releases) or commit the rendered PNG ("${name}.png" and its ".png.json") from a machine that has it.`,
      chromiumMissing: (name) =>
        `Cannot render "${name}": neither Playwright Chromium nor Chrome/Edge is installed. Install Chrome, run "npx playwright install chromium" or commit the rendered PNG from a machine that has it.`,
      renderFailed: (name, tool, detail) => `Could not render "${name}" with ${tool}:\n${detail}`,
      staleUsed: (name, detail) =>
        `Diagram "${name}" changed but could not be re-rendered; the previous image is used and may be out of date.\n${detail}`,
      sourceMissing: (name) => `Diagram source "${name}" does not exist.`,
      invalidXml: (name, line, column, detail) =>
        `Diagram "${name}" is not valid XML (line ${line}, column ${column}): ${detail}. No image was generated and the previous one is kept.`,
      blankImage: (name) =>
        `Diagram "${name}" rendered essentially blank (nearly all pixels are the same colour): check its content. The previous image was not replaced.`,
      buildFailed: (count) => `Build aborted: ${count} diagram(s) without an image.`,
      rendered: (name) => `rendered  ${name}`,
      cached: (name) => `current   ${name}`,
      noDiagrams: 'There are no diagrams (.mmd/.drawio/.flujo.yaml) in the package.',
      orphaned: (paths) =>
        `Orphaned ER diagrams (no longer generated and not used by any document): ${paths.join(', ')}. Delete them or run "handover diagrams --prune".`,
      pruned: (count) => `Deleted ${count} orphaned diagram(s) (source, PNG and sidecar).`,
      summary: (rendered, cached, problems) =>
        `Diagrams: ${rendered} rendered, ${cached} current, ${problems} with problems.`,
      checkStale: (name) =>
        `Diagram "${name}" changed since its image was rendered: the image is out of date.`,
      checkMissing: (name) => `Diagram "${name}" has no rendered image (${name}.png).`,
      checkFix: 'handover diagrams',
      doctorOk: (bin, origin) => `draw.io desktop available (${bin}${origin ? `; source: ${origin}` : ''})`,
      doctorMissing:
        'draw.io desktop not installed (only needed for .drawio diagrams; Mermaid does not need it). Install it or commit the rendered PNGs',
      erCaption: (title) =>
        title ? `Entity-relationship diagram: ${title}` : 'Entity-relationship diagram of the database',
      erAutoGrouped: (tables, groups) =>
        `The schema has ${tables} tables and no groups are defined: they were grouped automatically by foreign keys into ${groups} diagram(s). Define groups in docs/handover/notes/schema.yaml for a business-meaningful grouping.`,
      erUnrelated: (tables) =>
        `Tables with no relations to others (${tables.length}): ${tables.join(', ')}.`,
      erEmpty: 'No extracted tables to build the entity-relationship diagram from.',
    },
    plan: {
      internal: {
        partNames: { support: 'Support' },
        destinations: { server: 'Our own server with Docker', cloud: 'Cloud service in our account', provider: 'Operated by a provider' },
        questions: {
          'destination.type': 'Where will the system be used: on our own server, on a cloud service, operated by a provider, on a single computer or as a mobile app?',
          'destination.service': 'On which cloud service will the system be deployed?',
          'destination.operator': 'Who will operate the system?',
        },
        notApplicable: 'Not applicable',
        supportCaption: 'Support',
      },
      partNames: { destination: 'Destination', temporary: 'Temporary environment', handover: 'What is handed over', accounts: 'Accounts and costs', support: 'Warranty and support', acceptance: 'Acceptance testing' },
      destinations: {
        server: "The client's own server with Docker",
        cloud: "Managed cloud in the client's account",
        provider: 'Operated by the provider for the client',
        local: 'Only a local computer',
        mobile: 'Mobile app (store or APK)',
      },
      scopes: { source: 'The source code', running: 'The system installed and running', both: 'The source code and the system installed and running' },
      questions: {
        'destination.type': 'Where will the client use the system: own server, managed cloud, operated by the provider, one computer or a mobile app?',
        'destination.service': "Which cloud service of the client's account will run the system?",
        'destination.domain': 'Which domain or address will the system be used at?',
        'destination.operator': 'Who operates the system after delivery?',
        temporary: 'Is there a temporary trial environment? Give the platform, the address and until when.',
        'temporary.url': 'What is the address of the temporary environment?',
        'temporary.until': 'Until what date will the temporary environment be available?',
        'temporary.moveData': 'Must the data of the temporary environment be moved to the final one?',
        handover: 'What is handed over: the source code, the running system, or both?',
        accounts: 'Which external accounts and services are needed, who owns them and who pays?',
        'accounts.owner': 'Who owns each account of the external services?',
        'accounts.payer': 'Who pays each external service?',
        'support.duration': 'How long is the warranty?',
        'support.start': 'From when does the warranty run?',
        'support.covered': 'What does the warranty cover?',
        'support.excluded': 'What does the warranty not cover?',
        'support.contact': 'Who is contacted for support? Give a name and an email or phone.',
        'support.hours': 'What are the support hours?',
        'support.response': 'What is the support response time?',
        'acceptance.testers': 'Who will test the system before accepting it? Give the name and, if known, the role of each one.',
        'acceptance.where': 'In which environment will acceptance testing take place?',
        'acceptance.from': 'On what dates will acceptance testing take place?',
      },
      deliveryQuestions: {
        'client.taxId': "What is the client's tax id? If it does not apply, mark it so in the delivery data.",
        'client.address': "What is the client's legal address? If it does not apply, mark it so in the delivery data.",
        'client.representative.name': 'Who signs for the client? If it does not apply, mark it so in the delivery data.',
        'client.representative.role': 'What is the role of the person signing for the client? If it does not apply, mark it so in the delivery data.',
        'approver.name': 'Who approves the documents? If it does not apply, mark it so in the delivery data.',
        'approver.role': 'What is the role of the approver? If it does not apply, mark it so in the delivery data.',
      },
      deliveryNames: {
        'client.taxId': "the client's tax id",
        'client.address': "the client's legal address",
        'client.representative.name': "the client's representative",
        'client.representative.role': "the representative's role",
        'approver.name': 'the approver',
        'approver.role': "the approver's role",
      },
    },
    ui: {
      highFindings: { title: (n) => `${n} high ${n === 1 ? 'finding' : 'findings'} without a decision`, detail: 'Decide what happens with each one before writing or delivering.' },
      agreements: { title: (n) => `${n} ${n === 1 ? 'finding' : 'findings'} without handling or date for the certificate`, detail: 'The certificate prints what will happen with each one and by when. Decide it in its card; the date may stay to be agreed.' },
      depsWithoutPurpose: (n) => `${n} direct dependencies without a purpose in notes/dependencies.yaml`,
      notBuiltTitle: 'Web interface not built',
      notBuiltBody:
        'The dist/ui directory is not available yet. Run "pnpm build" to build the web interface and reload this URL.',
      started: (url) => `Web interface available at: ${url}`,
      stopHint: 'Press Ctrl+C to stop the server.',
      reused: (url) => `The web interface of this package was already running: ${url}`,
      background: (url) => `Web interface available at: ${url}\nIt stays open in the background; close it with "handover ui --stop", or it closes after 4 hours without use.`,
      stopped: 'Web interface stopped.',
      notRunning: 'No web interface is running for this package.',
      stopFailed: 'Could not stop the web interface.',
      startFailed: (cause) => `Could not start the web interface in the background: ${cause}`,
      invalidPort: (value) => `Invalid port "${value}". Use a number between 0 and 65535.`,
      unauthorized: 'Unauthorized session. Open the URL with the token printed by "handover ui".',
      invalidHost: 'Host header not allowed.',
      invalidOrigin: 'Origin header not allowed.',
      notFound: 'Not found.',
      methodNotAllowed: 'HTTP method not allowed.',
      invalidQuery: (detail) => `Invalid query parameters: ${detail}`,
      invalidJson: 'Invalid JSON request body.',
      bodyTooLarge: 'Request body is too large.',
      pathDenied: 'File path denied.',
      fileNotFound: 'File not found.',
      fileTooLarge: 'File is too large to preview.',
      markerTitle: (marker) => `Unresolved marker: ${marker}`,
      docLine: (docTitle, line) => `${docTitle}, line ${line}`,
      lineOnly: (line) => `line ${line}`,
      groupedOccurrences: (count) => `${count} in this folio`,
      reviewConflict: 'review.yaml changed since you read it. Reload and try again.',
      reviewNotFound: (id) => `Review item "${id}" was not found in review.yaml.`,
      reviewInvalidBody: (details) => `Invalid review payload: ${details}`,
      findingsConflict: 'findings.yaml changed since you read it. Reload and try again.',
      findingsNotFound: (id) => `Finding "${id}" was not found in findings.yaml.`,
      findingsInvalidBody: (details) => `Invalid finding payload: ${details}`,
      acceptanceConflict: 'acceptance.yaml changed since you read it. Reload and try again.',
      acceptanceCaseNotFound: (id) => `Case "${id}" is not in section 5 of the acceptance tests document.`,
      acceptanceObservationNotFound: (id) => `Observation "${id}" was not found in acceptance.yaml.`,
      acceptanceInvalidBody: (details) => `Invalid acceptance payload: ${details}`,
      acceptanceAlreadyPromoted: (id, finding) => `Observation ${id} was already registered as finding ${finding}.`,
      acceptancePromotedNote: (obsId, caseId, action) =>
        `Observation ${obsId} of case ${caseId} of the acceptance tests.${action ? ` Agreed action: ${action}` : ''}`,
      notesConflict: (file) => `${file} changed since you read it. Reload and try again.`,
      notesInvalidBody: (details) => `Invalid notes payload: ${details}`,
      notesUnknownKey: (key) => `Key "${key}" does not exist in extracted data.`,
      documentNotFound: (type) => `Document "${type}" was not found in the package.`,
      actionBusy: 'Another action is already running. Wait for it to finish.',
      actionInvalid: (detail) => `Action not allowed: ${detail}`,
      setupRequired: 'There is no delivery package yet: create it first from the start screen.',
      decisionNeedsOpenFinding: 'A decision needs a finding that exists and is still open. Reload the page.',
      plan: {
        title: 'Delivery decisions',
        missing: (parts) => `Undecided: ${parts.join(', ')}`,
        conflict: 'handover.yaml changed since you read it. Nothing was saved; review and save again.',
        invalid: (d) => `The decision was not saved (${d}).`,
        secret: 'Not saved: a value looks like a password or a key. Write who holds it or how it is handed over, never the value.',
        badText: 'Write the value as it is, on one line, with no markers such as <…>, {{…}} or [to be confirmed].',
        badDate: (v) => `"${v}" is not a valid date. Use year-month-day, for example 2026-03-05.`,
        contactName: 'Write the name of the support contact to save their email or phone.',
        temporaryName: 'Temporary environment',
        supportRole: 'Support',
      },
      deliveryData: {
        title: 'Delivery data',
        missing: (n) => (n === 1 ? '1 value missing' : `${n} values missing`),
        other: (p) => `Missing delivery data: ${p}`,
        commit: 'The delivered commit is not set yet',
        conflict: 'handover.yaml changed since you read it. Nothing was saved; check and save again.',
        invalid: (d) => `Not saved: ${d}`,
        badDate: (v) => `"${v}" is not a valid date. Use year-month-day, for example 2026-03-05.`,
        required: (key) => `${key} is required: it cannot be marked as not applicable.`,
        badPrefix: 'The prefix is 2 to 6 capital letters or digits.',
        badText: 'Write the value itself, on one line, without markers such as <…> or [por confirmar].',
      },
      activity: { findings: 'findings', delivery: 'delivery data', notes: 'notes', results: 'test results', acceptance: 'acceptance', data: 'extracted data', other: 'other files' },
      setupExists: 'The delivery package already exists.',
      setupInvalid: (field) => `Invalid value to create the package: ${field}`,
      setupBlocked: (path) => `Cannot create the package: "${path}" exists and is not a folder.`,
      actionMissingCli: 'Could not find dist/cli.js. Run "pnpm build" to build the CLI.',
      actionNotFound: 'Action run not found.',
      reviewCli: {
        usage:
          'Usage: handover review list [--open] [--json] [--dir docs/handover] | handover review resolve <id> --note "<what changed>" [--dir docs/handover]',
        empty: 'No items in review.yaml.',
        emptyOpen: 'No open items in review.yaml.',
        resolved: (id) => `Review item ${id} marked as resolved in review.yaml.`,
        missingNote: 'Please provide --note "<what changed>" when resolving a review item.',
        stillAsked: (id, places) =>
          `${id} was not closed: the same question is still in ${places.join(', ')}. Write the answer there and try again.`,
        missingId: 'Please provide the review item id (for example, R-0001).',
        outdated: 'the text changed since this note was written',
        decisions: {
          agent: 'Decision: the person approved that the agent fixes it in the product code.',
          person: 'Decision: the person fixes it. Do not change it in the code.',
        },
      },
      actions: {
        sync: 'Refresh data (sync)',
        syncForce: 'Force data extraction (sync --force)',
        buildAll: 'Rebuild documents',
        buildDoc: (doc) => `Rebuild ${doc}`,
        diagrams: 'Regenerate diagrams',
        check: 'Check package',
        lint: 'Lint content',
        extractFacts: 'Extract project facts',
      },
    },
    sync: {
      line: {
        'up-to-date': (n) => `  ${n}: up to date`,
        extracted: (n, d) => `  ${n}: extracted (${d})`,
        skipped: (n, d) => `  ${n}: skipped (${d})`,
        suggestion: (n, d) => `  ${n}: suggestion. ${d}`,
        failed: (n, d) => `  ${n}: failed. ${d}`,
        'would-run': (n, d) => `  ${n}: would extract (${d})`,
      },
      reason: {
        forced: 'forced with --force',
        missing: 'no extracted data',
        invalid: (d) => `invalid data: ${d}`,
        unknownRepoState: 'could not read the repository state',
        changed: (f, t) => `the repository changed: ${f} -> ${t}`,
        byFlag: 'given with --skip',
        noLockfile: 'no lockfile (pnpm-lock.yaml, package-lock.json or yarn.lock)',
        dockerUnavailable: 'Docker is not available; start it or set schema.urlEnv',
      },
      detail: (c, dirty) => `commit ${c.slice(0, 7)}${dirty ? ', with uncommitted changes' : ''}`,
      suggestSchema: (hints, snippet) =>
        `detected ${hints.join(', ')}. To extract the schema add to handover.yaml:\n${snippet.replace(/^/gm, '      ')}`,
      suggestApi: (file, snippet) =>
        `detected ${file}. To extract the API add to handover.yaml:\n${snippet.replace(/^/gm, '      ')}`,
      noSchemaDetected: 'schema: no migrations detected (configure schema: if applicable)',
      noApiDetected: 'api: no OpenAPI detected (configure api: if applicable)',
      suggestSbom: (hints) =>
        `dependencies: no Node lockfile but another ecosystem was detected. Generate an SBOM:\n${hints.map((h) => `  ${h}`).join('\n')}`,
      skippedRef: (r) => `Warning: external reference skipped in the API: ${r}`,
      staleResult: (n, rc, dc, cmd) =>
        `Stale result: results/${n}.json is from commit ${rc} and the delivery is ${dc}. Re-run the tests and import: ${cmd}`,
      summary: (e, u, s, g, f, w) =>
        `Sync: ${e} extracted, ${u} up to date, ${s} skipped, ${g} suggestion(s), ${f} failed${w > 0 ? `, ${w} pending (--dry-run)` : ''}.`,
      unknownExtractor: (n, v) => `Unknown extractor: "${n}". Valid: ${v.join(', ')}.`,
      headNotDelivered: (h, d) => `The repository is at commit ${h}, but ${d} is delivered. "check" requires data from the delivered commit: check out ${d} before "handover sync" (or, if ${h} is the one to deliver, run "handover set-commit").`,
    },
    cli: {
      errorsHeading: 'Errors',
      warningsHeading: 'Warnings',
      refsHeading: 'Numeric references',
      refsNone: 'No numeric references found.',
      refUnresolved: '(not found)',
      lintTotal: (documents, errors, warnings) => `Package total (${documents} documents): ${errors} errors, ${warnings} warnings`,
      lintSummary: (errors, warnings) => `Lint result: ${errors} errors, ${warnings} warnings.`,
      lintClean: 'No errors or warnings.',
      manualNotFound: (docDir) =>
        `No document files found in ${docDir}. Use numbered files (e.g. 00-cover.md, 01-intro.md), or a single index.md or manual.md.`,
      legacyDeprecationNotice:
        'Warning: using legacy layout (handover.config.yaml + manual-usuario/). Run "handover migrate" to move to handover.yaml.',
      buildPreviousStuck: (files) =>
        `Could not set aside ${files.join(', ')} (is it open?). It comes from an earlier build: close it and do not hand it over.`,
      buildPreviousSetAside: (files) =>
        `The previous output does not match the current text; it was renamed so it is not taken for the new one: ${files.join(', ')}`,
      buildAbortedLint: (errors) =>
        `Build aborted: lint found ${errors} error(s). Fix them before building.`,
      buildAbortedVars: (errors) =>
        `Build aborted: found ${errors} unresolved variable(s).`,
      buildAbortedBlocks: (errors) =>
        `Build aborted: found ${errors} invalid block(s).`,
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
      flowImages: (count, dir) => `Loose images: ${count} in ${dir}`,
      buildSkipped: (file) => `Up to date: ${file} (use --force to build it anyway).`,
      buildSuccess: (outPath, { chapters, figures, tables, callouts }) =>
        `Built ${outPath} (${chapters} chapters, ${figures} figures, ${tables} tables, ${callouts} callouts)`,
      pdfResult: (method, fieldsUpdated) =>
        `[PDF:${method}] ${
          fieldsUpdated && method === 'libreoffice'
            ? 'PDF generated with LibreOffice (fields and indexes updated).'
            : fieldsUpdated && method === 'docker'
              ? 'PDF generated with LibreOffice in Docker (fields and indexes updated).'
              : PDF_MESSAGES.en[method]
        }`,
      recaptureMissingBaseUrl: (configFile = 'handover.yaml') =>
        `Missing app.baseUrl (or app.android for Android recipes) in ${configFile}. Set the application configuration before running recapture.`,
      recaptureMissingAndroid: (configFile = 'handover.yaml') =>
        `Missing app.android in ${configFile}. Set at least app.android.package to run platform: 'android' recipes.`,
      recaptureNoShots: 'No capture recipes matched the provided filters.',
      recaptureCaptured: (count) => `Captured (${count}):`,
      recaptureFailed: (count) => `Failed (${count}):`,
      recaptureDumpHeader: (count) => `Current Android device screen (${count} nodes with text, description or id):`,
      recaptureDumpRequiresAndroid: '--dump requires app.android in the configuration.',
      resultsMissingSubcommand:
        'Usage: handover results import <name> <file> [--dir docs/handover]',
      resultsRequiresManifest:
        'The "results import" command requires handover.yaml. Run "handover migrate" first.',
      extractMissingSubcommand:
        'Usage: handover extract dependencies [--from <sbom.json>] [--dir docs/handover] [--spdx <file>] [--cyclonedx <file>] | handover extract schema [--dir docs/handover] | handover extract api [--from <file|url>] [--dir docs/handover] | handover extract facts [--dir docs/handover]',
      extractRequiresManifest:
        'The "extract" command requires handover.yaml. Run "handover migrate" first.',
      setCommitRequiresManifest:
        'The "set-commit" command requires handover.yaml. Run "handover migrate" first.',
      setCommitNoSource:
        'delivery.source is missing in handover.yaml: define delivery.source.repo and delivery.source.commit before using "set-commit".',
      setCommitRefNotFound: (ref) => `Commit "${ref}" was not found in the repository.`,
      setCommitDirty: (files) =>
        `There are uncommitted changes outside the package folder (${files.join(', ')}). Commit or discard them before setting the delivered commit.`,
      setCommitUnchanged: (commit) => `delivery.source.commit is already ${commit}; nothing to change.`,
      setCommitDone: (previous, next) => `delivery.source.commit updated: ${previous} -> ${next}.`,
      setCommitStale: (items) =>
        `These are now out of date for the new commit: ${items.join(', ')}. Run "handover sync" for the extracted data and regenerate results with "handover test" or "handover results import".`,
      setCommitNothingStale: 'Extracted data and results already match the new commit.',
      statusTitle: 'Manual status',
      statusCheck: (errors, warnings) => `Check: ${errors} errors, ${warnings} warnings`,
      statusPackageTitle: (product, version, codePrefix) =>
        `Delivery package: ${product} v${version} (${codePrefix})`,
      statusPackageCommit: (commit) => `Delivered commit: ${commit}`,
      statusFindingsSummary: (total, open, bySeverity) =>
        `Findings: ${total} total, ${open} open (blocker: ${bySeverity.blocker}, high: ${bySeverity.high}, medium: ${bySeverity.medium}, low: ${bySeverity.low})`,
      statusFindingsNone: 'Findings: 0',
      statusResultsHeading: 'Test results:',
      statusResultsNone: 'Test results: none',
      statusResultLine: (name, format, { total, passed, failed, skipped }, commit, date, dirty) =>
        `  - ${name} (${format}): ${total} total (${passed} passed, ${failed} failed, ${skipped} skipped) · ${commit} · ${date}${dirty ? ' · dirty' : ''}`,
      statusDataHeading: 'Extracted data:',
      statusDataNone: 'Extracted data: none',
      statusDataDependenciesLine: (relFile, { total, directProd, allProd, dev, noAssertion }, commit, date, dirty) =>
        `  - ${relFile} (dependencies): ${directProd} direct prod, ${allProd} prod, ${dev} dev, ${total} total, ${noAssertion} NOASSERTION · ${commit} · ${date}${dirty ? ' · dirty' : ''}`,
      statusDataApiLine: (relFile, { operations, tags }, commit, date, dirty) =>
        `  - ${relFile} (api): ${operations} operations, ${tags} tags · ${commit} · ${date}${dirty ? ' · dirty' : ''}`,
      statusDataSchemaLine: (relFile, { tables, columns, functions }, commit, date, dirty) =>
        `  - ${relFile} (schema): ${tables} tables, ${columns} columns, ${functions} functions · ${commit} · ${date}${dirty ? ' · dirty' : ''}`,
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
      statusLastBuild: (date, fileName) =>
        `Last build (${fileName ?? '.docx'}): ${date ?? 'not built yet'}`,
      initCreated: (filePath) => `Created: ${filePath}`,
      initSkipped: (filePath) => `Skipped (already exists): ${filePath}`,
      initBadDocs: (unknown, valid) =>
        `${unknown.length ? `Unknown document in --docs: ${unknown.join(', ')}.` : '--docs names no document.'} Valid types: ${valid.join(', ')}.`,
      initExists: (dir) =>
        `There is already a package in ${dir}; init --docs does not overwrite it. To add a document use "handover new <type>".`,
      initDone: (created, skipped) =>
        `Initialization complete: ${created} file(s) created, ${skipped} skipped.`,
      newMissingType: (valid) =>
        `Specify a document type: handover new <type>. Valid types: ${valid.join(', ')}.`,
      newCustomProblems: (problems) =>
        `Cannot create the custom document:\n${problems.map((p) => `  - ${p}`).join('\n')}\nUsage: handover new personalizado --id <id> --title "<title>" --code <CODE>`,
      newCustomIdExists: (id) => `A document with id "${id}" already exists in the manifest.`,
      newVariantOnlyDeployment: '--variant only applies to manual-despliegue.',
      viewInvalid: (value, valid) => `Invalid view "${value}". Use: ${valid.join(', ')}.`,
      viewOnlyManual: '--view and --app are only used with the user manual.',
      manualNotFoundKey: (key, manuals) => `"${key}" is not a user manual of the package. Manuals: ${manuals.join(', ') || 'none'}.`,
      manualUpdated: (key) => `Manual "${key}" updated in handover.yaml.`,
      newVariantInvalid: (variant, valid) => `Unknown variant: "${variant}". Valid: ${valid.join(', ')}.`,
      newVariantWritten: (docDir) =>
        `Nothing changed: ${docDir} already has text of its own (or comes from another template version) and switching variants would delete it. If nothing has to be kept, delete its .md files and run the command again.`,
      newRequiresManifest:
        'The "new" command requires handover.yaml. Run "handover migrate" first.',
      newManifestAdded: (type, manifestPath) =>
        `Added "${type}" to ${manifestPath}.`,
      newManifestExists: (type, manifestPath) =>
        `"${type}" is already listed in ${manifestPath}.`,
      newNoTemplateNotice: (type) =>
        `Notice: document type "${type}" does not have a specific template yet; created a generic skeleton.`,
      documentIncluded: (type) => `Document "${type}" is back in the delivery, with its text.`,
      documentExcluded: (type) => `Document "${type}" is out of the delivery. Its files are kept; bring it back with "handover include ${type}".`,
      documentAlready: (type, included) => `Document "${type}" is already ${included ? 'in' : 'out of'} the delivery.`,
      documentUnknown: (type, known) => `The manifest does not list document "${type}". Documents: ${known.join(', ')}.`,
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
      doctor: {
        title: 'handover environment diagnostics',
        okTag: 'ok',
        missingTag: 'missing',
        warnTag: 'warning',
        nodeOk: (v) => `Node.js ${v}`,
        nodeFail: (v) => `Node.js ${v}: version 22 or later is required. Install Node 22+ from https://nodejs.org`,
        pdfWord: 'PDF engine: Microsoft Word',
        pdfLibre: (p, origin) => `PDF engine: LibreOffice (${p}${origin ? `; source: ${origin}` : ''})`,
        pdfNone:
          'PDF not available; "handover build --no-pdf" works. Install Microsoft Word (Windows) or LibreOffice to generate PDF',
        chromiumOk: 'Browser for screenshots ready (Playwright Chromium, or the installed Chrome/Edge)',
        chromiumMissing:
          'Neither Playwright Chromium nor Chrome/Edge found (only for screenshots/recapture). Install Chrome or run: npx playwright install chromium',
        adbOk: (bin, source, devices) =>
          devices.length > 0
            ? `adb available (${bin}, source: ${source}; ${devices.length} device(s): ${devices.join(', ')})`
            : `adb available (${bin}, source: ${source}; no devices connected)`,
        adbMissing:
          'adb not found (only for Android captures with platform: android). Install Android SDK platform-tools, set ANDROID_HOME/HANDOVER_ADB, or app.android.adb',
        dockerOk: (v) => `Docker available (${v})`,
        dockerMissing:
          'Docker not available (only needed with schema.engine: docker or pdf.engine: docker). Start Docker Desktop or the docker service if you will use it',
        toolSource: (source, envVar) =>
          source === 'env'
            ? `environment variable ${envVar}`
            : source === 'config'
              ? 'handover.yaml (tools)'
              : source === 'path'
                ? 'PATH'
                : 'known install location',
        toolInvalid: (where, value) => `${where} points to "${value}", which does not exist`,
        installWith: (command, envVar, configKey) =>
          `Install it with: ${command} (or give its path with the ${envVar} variable or ${configKey} in handover.yaml)`,
        gitNone: 'Not a git repository (used for the delivered commit). Run: git init',
        gitOk: (sha, dirty) =>
          `git: commit ${sha}${dirty ? ', with uncommitted changes (commit or discard them before delivery)' : ', clean working tree'}`,
        packageNone: 'No package at this path. Run: handover init',
        packageOk: (docs) => `Valid delivery package: ${docs} document(s)`,
        packageBroken: (msg) => `handover.yaml cannot be read: ${msg}`,
        summaryOk: 'Environment ready.',
        summaryFail: 'A mandatory requirement is missing.',
      },
      initChecklistTitle: 'What you still need to provide (or the agent will ask you):',
      initChecklist: [
        'Client: organization, legal representative with their role, and who approves the documents',
        'Provider team: name and members (they appear in the signatures)',
        'Post-delivery contacts: support, administrator, escalation',
        'URLs of the delivered environments',
        'Delivery date (and signature date)',
        'Documents required by the client or the contract',
        'Next step: handover sync',
      ],
      initChecklistInternal: [
        'Team: name and members',
        'Who to ask for support',
        'Environments where it is used (URLs) and the delivery date',
        'Next step: handover sync',
      ],
      usage: `Usage: handover <command> [options]

Commands:
  init [--dir docs/handover]                                Create handover.yaml and starter template
  init --docs <type,type> [--dir docs/handover]             Create the package with exactly those documents
  init --internal [--docs <type,type>]                      Delivery to your own team: no client data and no signatures
  new <type> [--dir docs/handover]                          Create documents/<type>/ and add it to the manifest
  exclude <type> [--dir docs/handover]                      Leave a document out of the delivery (its files are kept)
  include <type> [--dir docs/handover]                      Bring it back
  new manual-despliegue [--variant servidor|movil]           Pick the variant (movil: app with no server of its own)
  new manual-usuario --id <id> --title <title> --code <CODE> [--view <view>] [--app <application>]
                                                            Another user manual, for another application
  init --docs ... --view computer|phone|computer-phone      Which view the manual shows (not said: computer)
  manual <id> [--view <view>] [--title <title>] [--app <application>]
                                                            Change the view, title or application of a manual
  new personalizado --id <id> --title <title> --code <CODE> [--chapter-page-break true|false]
                                                            Create a document outside the catalog (training plan, etc.)
  migrate [--dir docs/handover]                             Migrate handover.config.yaml and manual-usuario/ to handover.yaml
  lint [<type>] [--dir docs/handover] [--refs] [--verbose]  Validate document(s), variables, images, and structure
  build [<type>] [--all [--force]] [--dir docs/handover] [--out <path>] [--no-pdf]
                                                            Compile document(s) to Word (.docx) and PDF
  diagrams [type] [--dir docs/handover] [--force] [--prune]   Render the images of outdated diagrams (.mmd/.drawio/.flujo.yaml) (one document only when a type is given)
  diagrams [type] --check [--dir docs/handover]             Validate the .flujo.yaml files without rendering (no browser)
  diagrams <file.flujo.yaml> [--check] [--dir docs/handover]
                                                            Render (or validate) a single drawing
  recapture [<type>] [--dir docs/handover] [--only <glob>] [--role <id>] [--headed] [--dump]
                                                            Run Playwright capture recipes
  results import <name> <file> [--commit <sha>] [--dir docs/handover]
                                                            Import test summary (JUnit/Vitest/Jest/Playwright)
  test <name> --report <file|dir|glob> [--allow-dirty] [--cwd <path>] [--dir docs/handover] -- <command...>
                                                            Run the project's tests and record the result tied to the commit
  sync [--only <extractors>] [--skip <extractors>] [--force] [--dry-run] [--dir docs/handover]
                                                            Extract/refresh dependencies, schema, api and facts only when changed
  set-commit [<ref>] [--dir docs/handover]                  Set delivery.source.commit (default HEAD) and report what is now stale
  extract dependencies|schema|api|facts [--dir docs/handover] [--spdx <file>] [--cyclonedx <file>] [--from <path>]
                                                            Single extractor (advanced)
  context [--refresh] [--dir docs/handover]                 Compact project summary (index for agents); also saved to data/context.md
  check [--final] [--brief] [--json] [--verbose] [--dir docs/handover]
                                                            Verify delivery package consistency
  check --layout [<type>] [--json] [--dir docs/handover]    Automatic layout check (.docx and PDF if present)
  status [--dir docs/handover]                              Show delivery package status summary
  ui [--dir docs/handover] [--port <n>] [--no-open]         Open the local web interface for the package
  ui --agent [--dir docs/handover] [--port <n>] [--no-open] Keep it open in the background and return the terminal (for agents)
  ui --stop [--dir docs/handover]                           Stop the running interface of this package
  review list [--open] [--json] [--dir docs/handover]       List notes in review.yaml
  review resolve <id> --note "<note>" [--dir docs/handover] Mark a review.yaml note as resolved
  doctor [--dir docs/handover] [--json]                     Check the environment (Node, PDF, Chromium, Docker, git)
  guide [<topic>]                                           Guides for uncommon cases, written for agents (no topic: list them)
  stamp <type> [--dir docs/handover]                        Record the hashes of what prueba-lectura.yaml and completitud.yaml reviewed
  skills install [--target <agent|path>] [--local] [--force]
                                                            Install the kit skills for Claude Code, Codex, Antigravity or other agents`,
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

/** The decision names, destinations and questions, in the words of a client delivery or of an internal one. */
export function planWords(locale: Locale, internal?: boolean): Pick<PlanStrings, 'partNames' | 'destinations' | 'questions'> {
  const { plan } = STRINGS[locale];
  if (!internal) return plan;
  return {
    partNames: { ...plan.partNames, ...plan.internal.partNames },
    destinations: { ...plan.destinations, ...plan.internal.destinations },
    questions: { ...plan.questions, ...plan.internal.questions },
  };
}

export function getPdfMessage(locale: Locale, method: PdfConversionMethod): string {
  return PDF_MESSAGES[locale][method];
}

export function parseCalloutKeyword(keyword: string): CalloutKind | undefined {
  return CALLOUT_KEYWORD_MAP[keyword.trim().toLowerCase()];
}
