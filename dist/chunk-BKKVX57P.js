// src/i18n.ts
var PDF_MESSAGES = {
  es: {
    word: "PDF generado con Microsoft Word (campos e \xEDndices actualizados).",
    libreoffice: "PDF generado con LibreOffice. Aviso: los \xEDndices y campos de Word pueden no haberse actualizado; abra el .docx en Microsoft Word y actualice los campos si es necesario.",
    docker: "PDF generado con LibreOffice en Docker. Aviso: los \xEDndices y campos de Word pueden no haberse actualizado; la imagen no tiene python3-uno.",
    none: "No hay motor PDF disponible (Microsoft Word, LibreOffice o Docker). Solo se gener\xF3 el .docx. Para obtener PDF: instale LibreOffice o Word, o active pdf.engine: docker en handover.yaml."
  },
  en: {
    word: "PDF generated with Microsoft Word (fields and indexes updated).",
    libreoffice: "PDF generated with LibreOffice. Warning: tables of contents, figures, and Word fields may not be updated; open the .docx in Microsoft Word to refresh fields if needed.",
    docker: "PDF generated with LibreOffice in Docker. Warning: Word fields and indexes may not be updated; the image lacks python3-uno.",
    none: "No PDF engine available (Microsoft Word, LibreOffice or Docker). Only the .docx was generated. To get PDFs: install LibreOffice or Word, or set pdf.engine: docker in handover.yaml."
  }
};
var STRINGS = {
  es: {
    tocTitle: "Contenido",
    figuresTitle: "\xCDndice de figuras",
    tablesTitle: "\xCDndice de tablas",
    figureLabel: "Figura",
    tableLabel: "Tabla",
    pageLabel: "P\xE1gina",
    pageOf: "de",
    versionLabel: "versi\xF3n",
    captionStyleName: "Pie de figura",
    fieldUpdateHint: "Clic derecho > Actualizar campos para ver el \xEDndice.",
    documentStatuses: {
      draft: "Borrador",
      review: "En revisi\xF3n",
      final: "Final"
    },
    coverLabels: {
      code: "C\xF3digo del documento",
      version: "Versi\xF3n del documento",
      date: "Fecha",
      audience: "Dirigido a",
      preparedBy: "Elaborado por",
      approvedBy: "Revisado y aprobado por",
      status: "Estado",
      commit: "Commit entregado"
    },
    newSkeleton: {
      purpose: {
        title: "Prop\xF3sito",
        guide: "gu\xEDa: Describa el prop\xF3sito de este documento, su alcance y el p\xFAblico al que va dirigido."
      },
      contents: {
        title: "Contenido",
        guide: "gu\xEDa: Desarrolle el contenido principal de este documento con las secciones, tablas o procedimientos que correspondan."
      },
      references: {
        title: "Referencias",
        guide: "gu\xEDa: Liste los documentos relacionados y las fuentes de referencia. Puede conservar [[DOCUMENTOS]] para mostrar autom\xE1ticamente los dem\xE1s documentos del paquete.",
        block: "[[DOCUMENTOS]]"
      }
    },
    callouts: {
      note: "Nota",
      important: "Importante",
      caution: "Atenci\xF3n",
      tip: "Consejo"
    },
    manifest: {
      fileNotFound: "Archivo no encontrado.",
      neitherConfigExists: (manifestFile, legacyFile) => `Archivo no encontrado (no existe ni ${manifestFile} ni ${legacyFile}).`,
      yamlParseError: (msg) => `Error de sintaxis YAML: ${msg}`,
      mustBeMapping: "El manifiesto debe contener un mapeo YAML.",
      validationFailed: (details) => `Validaci\xF3n fallida:
${details}`,
      commitRequired: "delivery.source.commit es obligatorio.",
      commitMustBeQuoted: 'Debe ser una cadena entre comillas (ej. commit: "3117940"). YAML interpreta los SHAs num\xE9ricos o en notaci\xF3n cient\xEDfica sin comillas como n\xFAmeros.',
      codePrefixRequired: "delivery.codePrefix es obligatorio.",
      providerMembersFormat: 'Debe ser una lista de textos con el formato "Nombre (Rol)" (p. ej. "Ana P\xE9rez (L\xEDder t\xE9cnico)"), no objetos.',
      credentialsInConfig: (key) => `No almacene credenciales en la configuraci\xF3n ("${key}"); use userEnv y passwordEnv en su lugar.`,
      duplicateDocType: (type) => `Tipo de documento duplicado "${type}" en el manifiesto.`,
      referenceDocNotFound: (refPath, resolvedPath) => `No se encontr\xF3 el documento de referencia "${refPath}" (esperado en ${resolvedPath}). Verifique brand.referenceDoc.`,
      referenceDocInvalid: (refPath, reason) => `El documento de referencia "${refPath}" no es un archivo .docx/.dotx v\xE1lido: ${reason}.`,
      customIdRequired: 'Un documento "personalizado" requiere "id" (identificador en min\xFAsculas con guiones, p. ej. plan-capacitacion).',
      customIdInvalid: (id) => `El id "${id}" no es v\xE1lido: use min\xFAsculas, n\xFAmeros y guiones (p. ej. plan-capacitacion).`,
      customIdReserved: (id) => `El id "${id}" coincide con un tipo de documento predefinido; elija otro.`,
      customTitleRequired: 'Un documento "personalizado" requiere "title".',
      customCodeRequired: 'Un documento "personalizado" requiere "code" (sigla en may\xFAsculas, p. ej. PC).',
      customCodeInvalid: (code) => `La sigla "${code}" no es v\xE1lida: use de 1 a 6 letras may\xFAsculas o n\xFAmeros (p. ej. PC).`,
      customCodeDuplicate: (code) => `La sigla "${code}" ya la usa otro documento del manifiesto.`,
      customFieldsOnlyCustom: (type) => `"id" y "code" solo se usan con type: personalizado (aqu\xED type: ${type}).`,
      manualFieldsOnlyManual: (type) => `"view" y "application" solo se usan en un manual de usuario, no en "${type}".`
    },
    findings: {
      severities: {
        blocker: "Bloqueante",
        high: "Alta",
        medium: "Media",
        low: "Baja"
      },
      statuses: {
        open: "Abierto",
        fixed: "Corregido",
        accepted: "Aceptado",
        rejected: "Rechazado"
      },
      verifiedLabel: "Verificado",
      validation: {
        yamlParseError: (msg, line) => line !== void 0 ? `Error de sintaxis YAML (l\xEDnea ${line}): ${msg}` : `Error de sintaxis YAML: ${msg}`,
        mustBeSequence: "findings.yaml debe contener una lista YAML de hallazgos.",
        validationFailed: (details) => `Validaci\xF3n fallida:
${details}`,
        invalidId: "El id debe tener el formato H-001 (H- seguido de al menos 3 d\xEDgitos).",
        duplicateId: (id, firstLine) => firstLine !== void 0 ? `Id de hallazgo duplicado "${id}" (primera aparici\xF3n en la l\xEDnea ${firstLine}).` : `Id de hallazgo duplicado "${id}".`,
        commitMustBeQuoted: 'Debe ser una cadena entre comillas (ej. commit: "c31710a"). YAML interpreta los SHAs num\xE9ricos o en notaci\xF3n cient\xEDfica sin comillas como n\xFAmeros.',
        fixRequiredWhenFixed: 'Los hallazgos con status "fixed" requieren el campo fix.',
        fixCommitRequiredWhenFixed: 'Los hallazgos con status "fixed" requieren fix.commit.'
      }
    },
    results: {
      invalidSlug: (name) => `Nombre de resultado inv\xE1lido "${name}". Use un slug (solo min\xFAsculas, d\xEDgitos y guiones, ej. backend-unit).`,
      fileNotFound: (filePath) => `Archivo de resultados no encontrado: ${filePath}.`,
      unsupportedFormat: (filePath) => `Formato de resultados no reconocido en ${filePath}. Formatos soportados: JUnit XML, Vitest JSON, Jest JSON y Playwright JSON.`,
      gitRepoError: (repoDir, details) => `No se pudo leer el estado de Git en ${repoDir}: ${details}`,
      invalidStoredFile: (filePath, details) => `Archivo de resultado inv\xE1lido (${filePath}): ${details}`,
      commitNotFound: (ref, repoDir) => `El commit indicado con --commit ("${ref}") no existe en el repositorio (${repoDir}).`,
      explicitCommitNotice: (commit) => `Resultados atribuidos al commit ${commit} indicado con --commit (sin cambios sin confirmar). Aseg\xFArese de que las pruebas se ejecutaron en ese commit.`,
      imported: (name, format, outPath, { total, passed, failed, skipped }, commit, dirty) => `Importado "${name}" (${format}) -> ${outPath} (${total} total, ${passed} aprobadas, ${failed} fallidas, ${skipped} omitidas \xB7 commit ${commit}${dirty ? " \xB7 cambios sin confirmar" : ""})`,
      testUsage: "Uso: handover test <nombre> --report <archivo|carpeta|glob> [--allow-dirty] [--cwd <ruta>] [--dir docs/handover] -- <comando...>",
      testCommandRequired: 'Falta el comando de pruebas. Escr\xEDbalo despu\xE9s de "--", por ejemplo: handover test api --report reports/junit.xml -- pnpm test',
      testReportRequired: "Falta --report <archivo>: el comando de pruebas debe escribir un informe JUnit/Vitest/Jest/Playwright y se indica aqu\xED su ruta.",
      testDirtyTree: (files) => `El \xE1rbol de trabajo tiene cambios fuera de docs/handover${files.length > 0 ? `: ${files.join(", ")}` : ""}. Confirme los cambios para que las pruebas queden atadas a un commit, o use --allow-dirty (el resultado quedar\xE1 marcado como dirty).`,
      testStaleReportsIgnored: (count, report) => `Se ignoraron ${count} archivo(s) de ${report} anteriores a esta ejecuci\xF3n (informes antiguos, no son evidencia de esta corrida).`,
      testReportMissing: (report, exitCode, cwd) => `El comando termin\xF3${exitCode === null ? "" : ` con c\xF3digo ${exitCode}`} sin generar el informe ${report}. Revise que el comando escriba el informe en esa ruta. --report se resuelve respecto a --cwd (o a la ra\xEDz del repositorio); aqu\xED es ${cwd}. Si el informe se escribe en otro directorio, use --cwd <dir>.`,
      suiteErrorsWarning: (count) => `${count} ${count === 1 ? "suite de pruebas no pudo ejecutarse" : "suites de pruebas no pudieron ejecutarse"} (error al cargarlas, por ejemplo un m\xF3dulo inexistente); se cuentan como fallos. Revise la salida del comando.`,
      testHeadChanged: (before, after) => `HEAD cambi\xF3 durante la ejecuci\xF3n de las pruebas (${before} -> ${after}); no se registra el resultado.`,
      testStarting: (command, cwd) => `Ejecutando pruebas: ${command} (en ${cwd})`,
      testNonZeroExit: (exitCode) => `El comando termin\xF3 con c\xF3digo ${exitCode}; el resultado se registr\xF3 igualmente (pruebas fallidas son resultados).`,
      testSpawnError: (details) => `No se pudo ejecutar el comando de pruebas: ${details}`
    },
    dependencies: {
      invalidDataFile: (filePath, details) => `Archivo de datos de dependencias inv\xE1lido (${filePath}): ${details}`,
      invalidNotesFile: (filePath, details) => `Archivo de notas de dependencias inv\xE1lido (${filePath}): ${details}`,
      extracted: (outPath, { total, directProd, allProd, dev, noAssertion, skippedOptional }, commit, dirty) => {
        const skippedPart = skippedOptional ? `, ${skippedOptional} opcionales omitidos` : "";
        return `Extra\xEDdas dependencias -> ${outPath} (${directProd} directas prod, ${allProd} prod totales, ${dev} dev, ${total} total, ${noAssertion} NOASSERTION${skippedPart} \xB7 commit ${commit}${dirty ? " \xB7 cambios sin confirmar" : ""})`;
      },
      exportedSpdx: (filePath) => `Exportado SPDX 2.3 -> ${filePath}`,
      exportedCycloneDx: (filePath) => `Exportado CycloneDX 1.5 -> ${filePath}`,
      nodeModulesMissingNotice: "Aviso: no se encontr\xF3 node_modules; se extrajo el grafo con licencia NOASSERTION. Instale las dependencias primero para leer las licencias.",
      excludedWorkspacesNotice: (workspaces) => `Aviso: workspaces excluidos: ${workspaces.join(", ")}.`,
      unknownLicensesNotice: (licenses) => `Aviso: se encontraron cadenas de licencia no reconocidas como SPDX est\xE1ndar (se conservaron tal cual): ${licenses.join(", ")}.`,
      sbomImported: (files, tools) => `SBOM importado: ${files.join(", ")}${tools.length > 0 ? ` (generado con ${tools.join("; ")})` : ""}.`,
      sbomNoGraphNotice: (files) => `Aviso: ${files.join(", ")} no trae grafo de dependencias; todos los paquetes se marcaron como directos. Regen\xE9relo con un generador que lo incluya (CycloneDX con "dependencies" o SPDX con relaciones DEPENDS_ON).`,
      sbomCommandFailed: (command, details) => `El comando de SBOM fall\xF3 (${command}): ${details}`,
      sbomFileMissing: (file) => `No existe el SBOM ${file} (dependencies.sbom). Gen\xE9relo (dependencies.sbomCommand) o corrija la ruta.`,
      noSourceHint: "No hay lockfile de Node ni SBOM. Para otros ecosistemas (Gradle, Maven, Python, Go...) genere un SBOM y use `handover extract dependencies --from <archivo>` o configure dependencies.sbom en handover.yaml."
    },
    schema: {
      dockerMissing: "No se encontr\xF3 Docker en funcionamiento. In\xEDcielo, o defina schema.urlEnv en handover.yaml para usar una base existente.",
      psqlMissing: "No se encontr\xF3 psql en el PATH; es necesario para leer una base indicada con schema.urlEnv.",
      urlEnvMissing: (name) => `La variable de entorno ${name} (schema.urlEnv) no est\xE1 definida.`,
      urlInvalid: (name) => `La variable de entorno ${name} no contiene una URL de conexi\xF3n v\xE1lida.`,
      containerFailed: (name, details) => `No se pudo iniciar la base temporal (${name}): ${details}`,
      engineUrlRequired: "schema.engine: url requiere schema.urlEnv (la variable de entorno con la URL de la base).",
      pgliteFailed: (details) => `No se pudo iniciar la base temporal embebida (PGlite): ${details}
Puede usar schema.engine: docker o schema.urlEnv en handover.yaml.`,
      pgliteMigrateHint: "Si el proyecto usa extensiones no soportadas por PGlite (p. ej. PostGIS) o funciones exclusivas de un Postgres completo, defina schema.engine: docker o schema.urlEnv en handover.yaml.",
      migrateRequired: "Defina schema.migrate en handover.yaml (el comando de migraciones del proyecto) o schema.urlEnv para leer una base existente.",
      migrating: (command) => `Aplicando migraciones en una base temporal: ${command}`,
      migrateFailed: (command, code, tail) => `Las migraciones fallaron ("${command}", c\xF3digo ${code}):
${tail}`,
      introspectionFailed: "No se pudo leer el cat\xE1logo de la base (respuesta inv\xE1lida de psql).",
      sqliteSourceRequired: "schema.engine: sqlite requiere exactamente una de estas opciones: schema.database (archivo .db), schema.sql (archivos o globs SQL) o schema.room (m\xF3dulo Android con Room).",
      sqliteUnavailable: (v) => `schema.engine: sqlite usa el m\xF3dulo integrado node:sqlite, que requiere Node.js 22.13 o superior (esta es la ${v}). En Node 22.5 a 22.12 ejecute con NODE_OPTIONS=--experimental-sqlite.`,
      sqliteFileMissing: (file) => `No existe el archivo SQLite "${file}" (schema.database, ruta relativa al repositorio).`,
      sqliteOpenFailed: (file, details) => `No se pudo leer la base SQLite "${file}": ${details}`,
      sqlNoFiles: (patterns) => `Ning\xFAn archivo coincide con schema.sql (${patterns.join(", ")}); las rutas son relativas al repositorio.`,
      sqlFailed: (file, details) => `El archivo SQL ${file} fall\xF3 al aplicarse en SQLite: ${details}`,
      roomDirMissing: (dir) => `No existe el directorio del m\xF3dulo Room "${dir}" (schema.room, ruta relativa al repositorio).`,
      roomNoSchema: (dir) => `No se encontr\xF3 el esquema de Room en "${dir}": ni JSON exportado (schemas/<Database>/<versi\xF3n>.json) ni la clase generada *_Impl en build/generated/ksp|kapt. Compile el m\xF3dulo primero (por ejemplo ./gradlew :app:kspDebugKotlin), o active exportSchema con room.schemaLocation.`,
      roomJsonInvalid: (file, details) => `El esquema exportado de Room (${file}) es inv\xE1lido: ${details}`,
      roomImplStale: (files, commitDate) => `ADVERTENCIA Room: la clase generada (${files.join(", ")}) es m\xE1s antigua que el commit de la entrega (${commitDate}); puede no reflejar el esquema actual. Vuelva a compilar el m\xF3dulo (por ejemplo ./gradlew :app:kspDebugKotlin) antes de extraer.`,
      roomImplNote: (files) => `Room: no hay JSON exportado; se lee el esquema de la clase generada (${files.join(", ")}). Requiere una compilaci\xF3n previa y puede quedar desactualizado respecto al c\xF3digo.`,
      roomStatementSkipped: (statement, details) => `Room: se omiti\xF3 una sentencia (${statement}...): ${details}`,
      mysqlSourceRequired: "schema.engine: mysql requiere schema.urlEnv (una base existente) o schema.migrate (se aplica en un contenedor mysql temporal).",
      mysqlConnectFailed: (details) => `No se pudo conectar o leer la base MySQL: ${details}`,
      configMissing: 'Falta la secci\xF3n schema en handover.yaml (engine, migrate o urlEnv). Ejemplo:\n  schema:\n    migrate: "<comando de migraciones>"\n    env:\n      DATABASE_URL: "{url}"',
      invalidDataFile: (filePath, details) => `Archivo de datos del esquema inv\xE1lido (${filePath}): ${details}`,
      invalidNotesFile: (filePath, details) => `Archivo de notas del esquema inv\xE1lido (${filePath}): ${details}`,
      extracted: (outPath, tables, columns, functions, commit, dirty) => `Extra\xEDdo el esquema -> ${outPath} (${tables} tablas, ${columns} columnas, ${functions} funciones \xB7 commit ${commit}${dirty ? " \xB7 cambios sin confirmar" : ""})`
    },
    api: {
      configMissing: "Falta la secci\xF3n api en handover.yaml (openapi: archivo del repositorio o URL de la app en ejecuci\xF3n). Ejemplo:\n  api:\n    openapi: openapi.yaml",
      fileMissing: (location) => `No existe el documento OpenAPI "${location}" (ruta relativa al repositorio).`,
      fetchFailed: (location, details) => `No se pudo descargar el OpenAPI de ${location}: ${details}. \xBFEst\xE1 la aplicaci\xF3n en ejecuci\xF3n?`,
      notOpenApi: (location) => `"${location}" no es un documento OpenAPI v\xE1lido (falta openapi/swagger o paths).`,
      invalidDataFile: (filePath, details) => `Archivo de datos de la API inv\xE1lido (${filePath}): ${details}`,
      invalidNotesFile: (filePath, details) => `Archivo de notas de la API inv\xE1lido (${filePath}): ${details}`,
      skippedExternalRefs: (paths) => `Aviso: se omitieron ${paths.length} ruta(s) con $ref externo o no resoluble: ${paths.join(", ")}.`,
      extracted: (outPath, operations, tags, commit, dirty) => `Extra\xEDda la API -> ${outPath} (${operations} operaciones en ${tags} etiquetas \xB7 commit ${commit}${dirty ? " \xB7 cambios sin confirmar" : ""})`
    },
    blocks: {
      agreements: {
        caption: "Manejo acordado de las observaciones",
        headers: ["ID", "Observaci\xF3n", "Manejo acordado", "Responsable", "Plazo objetivo"],
        accepted: "Se entrega as\xED, como limitaci\xF3n conocida",
        fix: "Se corregir\xE1",
        none: "Sin observaciones abiertas.",
        pending: "Pendiente",
        toAgree: "Por acordar",
        undecidedQuestion: "\xBFQu\xE9 hallazgos abiertos se corregir\xE1n, qui\xE9n lo har\xE1 y en qu\xE9 plazo?",
        deadlineQuestion: "\xBFEn qu\xE9 plazo se corregir\xE1n los hallazgos pendientes?",
        provider: "Equipo proveedor"
      },
      manuals: {
        none: "Para dudas sobre el uso del sistema, acuda a los contactos siguientes.",
        one: (title, code, version) => `El paso a paso completo, con lo que hacer si algo falla, est\xE1 en el ${title} (${code}, versi\xF3n ${version}).`,
        several: "El paso a paso completo, con lo que hacer si algo falla, est\xE1 en el manual de la aplicaci\xF3n que usted use.",
        caption: "Manuales de usuario",
        headers: ["C\xF3digo", "Documento", "Versi\xF3n"]
      },
      captions: {
        deliverables: "Entregables",
        documents: "Documentos relacionados",
        findingsAll: "Hallazgos",
        findingsOpen: "Hallazgos abiertos",
        findingsFixed: "Hallazgos corregidos",
        tests: "Resultados de pruebas",
        contacts: "Contactos",
        environments: "Entornos",
        parties: "Partes y firmas",
        depsSummary: "Resumen de dependencias por licencia",
        depsSummaryExcluded: (excluded) => `Resumen de dependencias por licencia (excluidos: ${excluded.join(", ")})`,
        depsDirect: "Dependencias directas",
        depsByLicense: (licenses) => `Dependencias con licencia: ${licenses}`
      },
      headers: {
        deliverables: ["#", "C\xF3digo", "Entregable", "Detalle / Versi\xF3n"],
        documents: ["C\xF3digo", "Documento", "Versi\xF3n", "Estado"],
        findings: ["ID", "Descripci\xF3n", "Severidad", "Estado", "Correcci\xF3n"],
        tests: ["Conjunto", "Total", "Aprobadas", "Fallidas", "Omitidas", "Commit", "Fecha"],
        testsWithFiles: ["Conjunto", "Archivos", "Total", "Aprobadas", "Fallidas", "Omitidas", "Commit", "Fecha"],
        contacts: ["Rol", "Nombre", "Tel\xE9fono", "Correo"],
        environments: ["Entorno", "Direcci\xF3n", "Observaciones"],
        parties: ["Parte", "Rol", "Nombre", "Firma", "Fecha"],
        depsSummary: ["Licencia", "Directas", "Total"],
        depsDirect: ["Paquete", "Versi\xF3n", "Licencia", "Workspaces", "Prop\xF3sito"],
        depsByLicense: ["Paquete", "Versi\xF3n", "Licencia", "Tipo", "Workspaces", "Justificaci\xF3n"]
      },
      plan: {
        destination: "Destino de la entrega",
        temporary: "Entorno temporal",
        scope: "Alcance de la entrega",
        accounts: "Cuentas, servicios externos y costos",
        support: "Condiciones de garant\xEDa y soporte",
        channels: "Canales de atenci\xF3n",
        where: "Lugar y fechas de las pruebas de aceptaci\xF3n",
        testers: "Participantes de las pruebas de aceptaci\xF3n",
        pair: ["Concepto", "Detalle"],
        accountHeaders: ["Servicio", "A nombre de", "Lo paga"],
        testerHeaders: ["Participaci\xF3n", "Nombre", "Rol evaluado"],
        labels: {
          destination: "D\xF3nde se usar\xE1",
          service: "Servicio en la nube",
          system: "Sistema operativo",
          domain: "Dominio o direcci\xF3n",
          https: "HTTPS",
          operator: "Qui\xE9n lo opera",
          distribution: "Distribuci\xF3n de la aplicaci\xF3n m\xF3vil",
          platform: "Plataforma",
          url: "Direcci\xF3n",
          until: "Disponible hasta",
          moveData: "Sus datos",
          scope: "Se entrega",
          duration: "Garant\xEDa",
          start: "Se cuenta desde",
          covered: "Cubre",
          excluded: "No cubre",
          contact: "Contacto de soporte",
          hours: "Horario",
          response: "Plazo de respuesta",
          where: "Lugar o entorno",
          from: "Desde",
          to: "Hasta"
        },
        noTemporary: "No hay entorno temporal",
        moveData: { yes: "Se trasladan al entorno definitivo", no: "No se trasladan" },
        noAccounts: "No se requieren cuentas de terceros",
        coordination: "Coordinaci\xF3n y conformidad",
        tester: "Prueba",
        support_: "Apoyo t\xE9cnico",
        supportRole: "Resoluci\xF3n de dudas y registro de observaciones",
        temporaryNote: "Entorno temporal",
        workaround: (text3) => `Soluci\xF3n temporal: ${text3}`
      },
      depsTotalLabel: "Total",
      depsSkippedOptionalFootnote: (count) => `Nota: se omitieron ${count} paquete(s) opcional(es) no instalados en esta plataforma (p. ej., binarios de otro sistema operativo o arquitectura).`,
      depsKindDirectProd: "Directa (prod)",
      depsKindTransitiveProd: "Transitiva (prod)",
      depsKindDirectDev: "Directa (dev)",
      emptyBlock: "Sin registros",
      depsKindTransitiveDev: "Transitiva (dev)",
      acceptance: {
        logCaption: "Registro de ejecuci\xF3n de los casos de prueba",
        logHeaders: ["Caso", "Resultado real obtenido", "Estado", "Probador y fecha", "Evidencia u observaci\xF3n"],
        checks: { pass: "Conforme", fail: "No conforme", na: "No aplica" },
        obsCaption: "Registro de no conformidades y observaciones",
        obsHeaders: ["ID obs.", "Caso PA", "Descripci\xF3n y evidencia", "Criticidad", "Acci\xF3n acordada y plazo", "Estado"],
        severities: { critical: "Cr\xEDtica", medium: "Media", low: "Baja" },
        statuses: { open: "Abierta", resolved: "Resuelta" },
        findingRef: (id) => `Hallazgo ${id}`,
        summaryCaption: "Resumen de resultados de aceptaci\xF3n",
        summaryHeaders: ["Concepto", "Casos"],
        summaryRows: {
          total: "Total de casos",
          critical: "Casos cr\xEDticos",
          pass: "Conformes",
          fail: "No conformes",
          na: "No aplica",
          pending: "Sin ejecutar"
        },
        traceCaption: "Matriz de trazabilidad",
        traceHeaders: ["Caracter\xEDstica", "Casos", "Apartado del manual", "Resultado", "Hallazgos"],
        traceManualMissing: "[por confirmar]",
        traceResult: ({ total, pass, fail, na, pending }) => {
          if (total === 0 || pending === total) return "Sin ejecutar";
          const base = `${pass} de ${total} conforme${pass === 1 && total === 1 ? "" : "s"}`;
          const extras = [];
          if (fail > 0) extras.push(`${fail} no conforme${fail === 1 ? "" : "s"}`);
          if (na > 0) extras.push(`${na} no aplica`);
          return extras.length > 0 ? `${base} (${extras.join(", ")})` : base;
        }
      },
      defaultClientRole: "Representante del cliente",
      taxIdLabel: "ID fiscal",
      defaultProviderRole: "Proveedor",
      errors: {
        unknownBlock: (raw) => `Bloque desconocido: "${raw}". Bloques v\xE1lidos: [[ENTREGABLES]], [[DOCUMENTOS]], [[HALLAZGOS]], [[PRUEBAS]], [[CONTACTOS]], [[ENTORNOS]], [[PARTES]], [[DEPENDENCIAS]], [[DESTINO]], [[ENTORNO_TEMPORAL]], [[ALCANCE_ENTREGA]], [[CUENTAS]], [[SOPORTE]], [[PLAN_ACEPTACION]], [[ACUERDOS_HALLAZGOS]].`,
        unexpectedArgs: (name, args) => `El bloque [[${name}]] no acepta argumentos (se recibi\xF3 "${args}").`,
        invalidFilterArg: (raw) => `Argumento inv\xE1lido en "${raw}". Use estado=abierto|corregido|todos.`,
        invalidDepsArg: (raw) => `Argumento inv\xE1lido en "${raw}". Use resumen, directas o licencias=A,B (opcional: dev=si).`,
        missingDepsData: 'No existe data/dependencies.json. Ejecute "handover extract dependencies" antes de compilar este bloque.',
        invalidSchemaArg: (raw) => `Argumento inv\xE1lido en "${raw}". Use resumen, tablas, tabla=<nombre>, funciones, relaciones o diagrama.`,
        unknownSchemaTable: (table) => `La tabla "${table}" no existe en data/schema.json.`,
        ambiguousSchemaTable: (table) => `El nombre de tabla "${table}" es ambiguo (existe en varios esquemas). Use <esquema>.${table}.`,
        invalidApiArg: (raw) => `Argumento inv\xE1lido en "${raw}". Use resumen o etiqueta=<nombre>, o el bloque sin argumentos.`,
        unknownApiTag: (tag) => `La etiqueta "${tag}" no tiene operaciones en data/api.json.`
      },
      schema: {
        summaryCaption: "Resumen del esquema",
        pgliteNote: (v) => `El esquema se extrajo con PGlite (PostgreSQL embebido, versi\xF3n ${v}), no con el servidor de producci\xF3n: la versi\xF3n real del servidor puede diferir. Puede declararla con schema.serverVersion en handover.yaml.`,
        summaryHeaders: ["Concepto", "Cantidad"],
        summaryRows: {
          tables: "Tablas",
          columns: "Columnas",
          foreignKeys: "Claves for\xE1neas",
          checks: "Restricciones de validaci\xF3n (CHECK)",
          indexes: "\xCDndices",
          triggers: "Disparadores",
          functions: "Funciones"
        },
        columnsCaption: (table) => `Columnas de ${table}`,
        columnsHeaders: ["Columna", "Tipo", "Nulo", "Valor por defecto", "Descripci\xF3n"],
        yes: "S\xED",
        no: "No",
        noDescription: "Sin descripci\xF3n",
        functionsCaption: "Funciones de la base de datos",
        functionsHeaders: ["Funci\xF3n", "Argumentos", "Retorna", "Lenguaje", "Descripci\xF3n"],
        relationsCaption: "Relaciones entre tablas (claves for\xE1neas)",
        relationsHeaders: ["Tabla", "Columnas", "Referencia", "Restricci\xF3n"]
      },
      api: {
        summaryCaption: "Resumen de la API",
        summaryHeaders: ["\xC1rea", "Endpoints"],
        total: "Total",
        tagCaption: (tag) => `Endpoints: ${tag}`,
        headers: ["M\xE9todo", "Ruta", "Acceso", "Descripci\xF3n"],
        public: "P\xFAblica",
        authenticated: "Con sesi\xF3n",
        noSummary: "Sin descripci\xF3n",
        untagged: "Sin \xE1rea",
        deprecated: "(obsoleta)"
      }
    },
    check: {
      summary: (errors, warnings) => `${errors} errores, ${warnings} avisos`,
      briefTotal: (errors, warnings) => `Total: ${errors} errores, ${warnings} avisos`,
      clean: "Paquete consistente: 0 errores, 0 avisos",
      sourceCommitMissingConfig: "Falta delivery.source.commit en handover.yaml. Defina delivery.source.repo y delivery.source.commit (entre comillas).",
      sourceRepoNotGit: (repoDir) => `La ruta delivery.source.repo (${repoDir}) no es un repositorio Git v\xE1lido. Verifique delivery.source.repo en handover.yaml.`,
      sourceCommitUnset: 'Falta fijar el commit que se entrega: al cerrar, con el c\xF3digo ya confirmado, use "handover set-commit".',
      sourceCommitNotFound: (commit, repoDir) => `El commit entregado "${commit}" no existe en el repositorio (${repoDir}). Verifique delivery.source.commit en handover.yaml.`,
      sourceHeadDiffers: (headShort, deliveredShort) => `HEAD (${headShort}) difiere del commit entregado (${deliveredShort}). Cambie al commit entregado o, si HEAD es el que se entrega, actualice delivery.source.commit con "handover set-commit".`,
      resultInvalid: (details) => `Archivo de resultado inv\xE1lido: ${details}. Vuelva a importarlo con "handover results import".`,
      resultCommitMismatch: (name, resultShort, deliveredShort) => `El resultado "${name}" corresponde al commit ${resultShort}, distinto al entregado (${deliveredShort}). Reimportelo desde el commit entregado con "handover results import ${name} <archivo>".`,
      resultDirty: (name, dirtyFiles) => {
        const filesPart = dirtyFiles && dirtyFiles.length > 0 ? `: ${dirtyFiles.join(", ")}` : "";
        return `El resultado "${name}" fue importado con cambios sin confirmar (dirty=true)${filesPart}. Confirme los cambios, vuelva a ejecutar las pruebas y reimporte con "handover results import ${name} <archivo>".`;
      },
      resultUnverifiedProvenance: (name) => `El resultado "${name}" se import\xF3 a mano (runner: import) y su procedencia no est\xE1 verificada. Para la entrega final ejec\xFAtelo con "handover test ${name} --report <archivo> -- <comando>".`,
      dataInvalid: (relFile, details, extractor) => `Archivo de datos inv\xE1lido (${relFile}): ${details}. Vuelva a generarlo con "handover extract ${extractor}".`,
      dataCommitMismatch: (relFile, dataShort, deliveredShort, extractor) => `El archivo "${relFile}" corresponde al commit ${dataShort}, distinto al entregado (${deliveredShort}). Vuelva a extraerlo desde el commit entregado con "handover extract ${extractor}".`,
      dataDirty: (relFile, extractor, dirtyFiles) => {
        const filesPart = dirtyFiles && dirtyFiles.length > 0 ? `: ${dirtyFiles.join(", ")}` : "";
        return `El archivo "${relFile}" fue extra\xEDdo con cambios sin confirmar (dirty=true)${filesPart}. Confirme los cambios y vuelva a ejecutar "handover extract ${extractor}".`;
      },
      depsNotesInvalid: (details) => `Archivo docs/handover/notes/dependencies.yaml inv\xE1lido: ${details}.`,
      depsMissingPurpose: (pkgName, version) => `La dependencia directa de producci\xF3n "${pkgName}" (${version}) no tiene prop\xF3sito en docs/handover/notes/dependencies.yaml.`,
      depsAttentionLicense: (pkgName, version, license) => `La dependencia "${pkgName}" (${version}) tiene licencia de atenci\xF3n "${license}" sin justificaci\xF3n en docs/handover/notes/dependencies.yaml.`,
      depsNoAssertion: (workspace, count, vendors, fromSbom) => {
        const who = vendors.length === 1 ? vendors[0].vendor : vendors.length === 2 ? `${vendors[0].vendor} y ${vendors[1].vendor}` : `${vendors.length} proveedores`;
        const subject = `${count} ${count === 1 ? "dependencia" : "dependencias"} de ${who}: no se pudo leer su licencia`;
        const where = workspace === "." ? "" : ` en "${workspace}"`;
        const keys = vendors.slice(0, 3).map((v) => `"${v.pattern}"`).join(", ");
        return `${subject}${where}. ${fromSbom ? "El generador del SBOM no la pudo leer. " : "Instale las dependencias (pnpm install / npm ci / yarn install) y vuelva a ejecutar handover sync; si sigue igual: "}B\xFAsquela en la fuente oficial y reg\xEDstrela una sola vez en notes/dependencies.yaml, bajo licenses, con la clave ${keys} y su fuente: { license, source }.`;
      },
      schemaUndescribed: (table, count, columns) => `La tabla "${table}" tiene ${count} columna(s) sin descripci\xF3n: ${columns.slice(0, 5).join(", ")}${columns.length > 5 ? "\u2026" : ""}. Descr\xEDbalas en docs/handover/notes/schema.yaml o m\xE1rquelas en undocumented.`,
      apiMissing: 'Un documento usa [[ENDPOINTS]] pero no existe data/api.json. Ejecute "handover extract api".',
      apiNoSummary: (count, keys) => `${count} operaci\xF3n(es) de la API sin descripci\xF3n: ${keys.slice(0, 5).join(", ")}${keys.length > 5 ? "\u2026" : ""}. Agregue summary en el OpenAPI o en docs/handover/notes/api.yaml.`,
      apiNoteStale: (key) => `docs/handover/notes/api.yaml describe la operaci\xF3n "${key}", que no existe en la API extra\xEDda: la nota qued\xF3 desactualizada.`,
      schemaMissing: 'Un documento usa [[ESQUEMA]] pero no existe data/schema.json. Ejecute "handover extract schema".',
      depsInstallHint: "M\xE1s de la mitad de las dependencias de producci\xF3n tienen licencia indeterminada (NOASSERTION): instale las dependencias (pnpm install / npm ci / yarn install) antes de handover sync para leer las licencias.",
      moreIssues: (count) => `\u2026 y ${count} m\xE1s (use --verbose)`,
      codeCounts: (counts) => `Por c\xF3digo: ${counts}`,
      fixHints: {
        commitOutside: "haga commit de los cambios fuera de docs/handover y vuelva a ejecutar handover sync",
        resultCommitOutside: (name) => `haga commit de los cambios fuera de docs/handover, vuelva a ejecutar las pruebas y reimporte: handover results import ${name ?? "<nombre>"} <archivo>`,
        schemaMissing: "handover sync (requiere Docker o schema.urlEnv); si la base de datos no forma parte de la entrega, elimine los bloques [[ESQUEMA]]",
        resultsImport: (name) => `handover results import ${name ?? "<nombre>"} <archivo>`
      },
      schemaNoteUnknownTable: (table) => `docs/handover/notes/schema.yaml describe la tabla "${table}", que no existe en el esquema extra\xEDdo: la nota qued\xF3 desactualizada.`,
      schemaNoteAmbiguousTable: (table) => `docs/handover/notes/schema.yaml usa el nombre ambiguo "${table}" (existe en varios esquemas). Use <esquema>.${table}.`,
      schemaNoteUnknownColumn: (table, column) => `docs/handover/notes/schema.yaml describe la columna "${table}.${column}", que no existe en el esquema extra\xEDdo: la nota qued\xF3 desactualizada.`,
      findingFixCommitMissing: (id) => `El hallazgo ${id} tiene status "fixed" pero no define fix.commit. Agregue fix.commit (entre comillas) en findings.yaml.`,
      findingFixCommitUnknown: (id, commit, repoDir) => `El hallazgo ${id} referencia un commit inexistente "${commit}" en ${repoDir}. Corrija fix.commit en findings.yaml.`,
      findingFixNotInDelivery: (id, fixCommit, deliveredShort) => `El hallazgo ${id} tiene fix.commit "${fixCommit}" que no es ancestro del commit entregado (${deliveredShort}): la correcci\xF3n no est\xE1 en la versi\xF3n entregada. Fusione el cambio o actualice delivery.source.commit.`,
      findingWithoutAgreement: (ids) => `La tabla de manejo acordado del acta no dice qu\xE9 se har\xE1 con ${ids.join(", ")}, que sigue(n) abierto(s) en findings.yaml. A\xF1ada su manejo, responsable y plazo.`,
      planUndecided: (part, documents) => `Sin decidir: ${part}. Se imprime como pregunta en ${documents.join(", ")}. Dec\xEDdelo en \xABDecisiones\xBB de handover ui (delivery.plan en handover.yaml).`,
      deliveryUndecided: (name, key) => `Falta decidir ${name} (delivery.${key}): un documento lo cita y no est\xE1 escrito ni marcado como \xABNo aplica\xBB.`,
      copyOutdated: (document, copies) => `\xAB${document}\xBB tiene una copia desactualizada de capturas de otro documento (${copies}). Apunte la figura al original y borre la copia.`,
      findingNotCited: (id, document) => `El hallazgo ${id} dice que afecta a \xAB${document}\xBB, y ese documento no lo cita.`,
      agreementPending: (undecided, undated, documents) => `Hallazgos abiertos sin manejo acordado: ${undecided}; decididos sin fecha prevista: ${undated}. Se imprime como pregunta en ${documents}. Dec\xEDdalo en \xABHallazgos\xBB de handover ui.`,
      deliveryMissing: (data, documents) => `${data} datos de la entrega sin completar, citados en ${documents} ${documents === 1 ? "documento" : "documentos"}. Compl\xE9telos en handover.yaml o en \xABDatos de la entrega\xBB (use --verbose para verlos).`,
      blockerFindingOpen: (id, title) => `Hallazgo bloqueante abierto: ${id} \u2014 "${title}". Corr\xEDjalo y actualice su estado y fix.commit en findings.yaml.`,
      docDirMissing: (type, relDir) => `No existe el directorio del documento "${type}" (${relDir}). Ejecute "handover new ${type}" o qu\xEDtelo de handover.yaml.`,
      pdfMissing: (type, pdfFile) => `Falta el PDF del documento "${type}" (${pdfFile}). Ejecute "handover build ${type}"; si no hay motor PDF, instale LibreOffice o Word, o active pdf.engine: docker en handover.yaml (o use pdf.engine: none si la entrega no incluye PDF).`,
      pdfStale: (type, pdfFile, docxFile) => `El PDF "${pdfFile}" de ${type} es m\xE1s antiguo que "${docxFile}". Vuelva a compilar.`,
      readingTestMissing: (type) => `Falta registrar la prueba de lectura de 5 segundos de ${type} (cree prueba-lectura.yaml tras probar los dibujos con un lector sin contexto).`,
      readingTestStale: (type, flowFile) => `El dibujo "${flowFile}" de ${type} cambi\xF3 despu\xE9s de la \xFAltima prueba de lectura (prueba-lectura.yaml). Repita la prueba, actualice el registro y ejecute "handover stamp ${type}".`,
      readingTestInvalid: (type, file, problem) => `El registro ${file} de ${type} no se puede leer: ${problem === "yaml" ? "no es YAML v\xE1lido" : "debe ser un mapa de claves (y \xABhuella\xBB, si est\xE1, tambi\xE9n)"}. Corr\xEDjalo.`,
      completenessInvalid: (type, file, problem) => `El registro ${file} de ${type} no sirve: ${problem === "yaml" ? "no es YAML v\xE1lido" : problem === "shape" ? "debe ser un mapa de claves (y \xABhuella\xBB, si est\xE1, tambi\xE9n)" : "falta \xABcubierto\xBB (o \xABcovered\xBB) con la lista de lo revisado"}. Corr\xEDjalo (handover guide completeness).`,
      completenessMissing: (type) => `Falta la auditor\xEDa de completitud de ${type} con un agente independiente (cree completitud.yaml tras verificar contra el c\xF3digo; vea "handover guide completeness").`,
      completenessStale: (type, newerFile) => `El archivo "${newerFile}" de ${type} cambi\xF3 despu\xE9s de la \xFAltima auditor\xEDa de completitud (completitud.yaml). Repita la revisi\xF3n, actualice el registro y ejecute "handover stamp ${type}".`,
      completenessGap: (type, item) => `Hueco pendiente en la auditor\xEDa de completitud de ${type}: ${item}.`,
      docNotBuilt: (type, outFile) => `El documento "${type}" a\xFAn no est\xE1 compilado (${outFile}). Ejecute "handover build ${type}".`,
      docStale: (type, outFile, newerSource) => `El documento "${type}" est\xE1 desactualizado (${outFile} es anterior a ${newerSource}). Ejecute "handover build ${type}".`,
      manifestPlaceholder: (fieldPath2, placeholder) => `Marcador sin completar en ${fieldPath2}: "${placeholder}". Reempl\xE1celo con el valor real en handover.yaml.`,
      unknownFindingRef: (id) => `Referencia a hallazgo inexistente "${id}". Agr\xE9guelo a findings.yaml o corrija el identificador en el texto.`,
      findingsMissing: "El documento usa [[HALLAZGOS]] y no existe findings.yaml, as\xED que dir\xE1 que no hay hallazgos. Cr\xE9elo (handover guide findings); si de verdad no hay ninguno, que contenga [].",
      unwritten: (count) => `sin escribir: ${count} huecos de la plantilla.`,
      unwrittenDocs: (count) => count === 1 ? "1 documento sin escribir." : `${count} documentos sin escribir.`,
      reviewOpen: (count) => count === 1 ? "1 respuesta abierta en review.yaml sin aplicar." : `${count} respuestas abiertas en review.yaml sin aplicar.`,
      reviewInvalid: (details) => `review.yaml inv\xE1lido: ${details}`,
      acceptanceInvalid: (details) => `acceptance.yaml inv\xE1lido: ${details}`,
      acceptanceUnknownCase: (id, where) => `acceptance.yaml menciona el caso "${id}" (${where}), que no est\xE1 en la secci\xF3n 5 del documento de pruebas de aceptaci\xF3n. Corrija el identificador o agregue el caso al documento.`,
      acceptancePending: (pending, total) => pending === 1 ? `1 de ${total} casos de aceptaci\xF3n sin resultado registrado en acceptance.yaml.` : `${pending} de ${total} casos de aceptaci\xF3n sin resultado registrado en acceptance.yaml.`,
      acceptanceCriticalFailed: (ids) => `Casos cr\xEDticos de aceptaci\xF3n no conformes: ${ids.join(", ")}. Corrija el sistema y repita la prueba antes de la entrega final.`,
      acceptanceCriticalObservation: (ids) => `Observaciones cr\xEDticas de aceptaci\xF3n abiertas: ${ids.join(", ")}. Ci\xE9rrelas (estado resuelto) antes de la entrega final.`,
      traceCaseMissing: (featureId, caseId) => `La caracter\xEDstica ${featureId} lista el caso "${caseId}", que no existe en la secci\xF3n 5 del documento de pruebas de aceptaci\xF3n.`,
      traceCaseOrphan: (caseId) => `El caso "${caseId}" de la secci\xF3n 5 no est\xE1 listado por ninguna caracter\xEDstica CP-xx de la secci\xF3n 4.`,
      traceInconsistent: (caseId, featureId) => `La trazabilidad del caso "${caseId}" nombra ${featureId}, pero ${featureId} no lista a "${caseId}" en la secci\xF3n 4.`,
      traceFeatureUntested: (featureId) => `La caracter\xEDstica ${featureId} no tiene casos de prueba asociados en la secci\xF3n 4.`,
      traceManualExcluded: (key) => `La trazabilidad cita el manual de usuario, que est\xE1 fuera de la entrega. Vuelva a incluirlo con "handover include ${key}" o quite esas citas de los casos.`,
      traceManualRefMissing: (ref, where) => `La referencia al manual "${ref}" (${where}) no coincide con ning\xFAn encabezado de manual-usuario.`
    },
    layout: {
      pageLabel: (n) => `p\xE1gina ${n}`,
      sectionLabel: (sec) => `secci\xF3n ${sec}`,
      docLabel: "documento",
      tableWord: "Tabla",
      imageWord: "imagen",
      wideTable: "tabla m\xE1s ancha que el \xE1rea de texto",
      wideTableDetail: (table, w, tw) => `${table}: ${w} cm > ${tw} cm`,
      cellOverflow: "celda con texto largo sin salto de l\xEDnea",
      cellOverflowDetail: (table, token, cw, count) => count > 1 ? `${table}: "${token}" en col. de ${cw} cm (+${count - 1} m\xE1s)` : `${table}: "${token}" en col. de ${cw} cm`,
      imageOverflow: "imagen supera el \xE1rea de texto",
      imageOverflowDetail: (img, w, h, tw, th) => `${img}: ${w}\xD7${h} cm > ${tw}\xD7${th} cm`,
      imageSmall: "imagen muy peque\xF1a (< 4 cm de ancho)",
      imageSmallDetail: (img, w) => `${img}: ${w} cm de ancho`,
      orphanHeading: "encabezado hu\xE9rfano al final de la p\xE1gina",
      sparsePage: "p\xE1gina casi vac\xEDa (< 15% de l\xEDneas)",
      sparsePageDetail: (lines, refLines, pct) => `${lines}/${refLines} l\xEDneas (~${pct}%)`,
      longTable: "tabla larga repartida en varias p\xE1ginas",
      longTableDetail: (table, start, end, span) => `${table}, p\xE1gs. ${start}\u2013${end} (${span} p\xE1gs.)`,
      skippedPrefix: (reason) => `omitido: ${reason}`,
      skippedNoDocx: "no existe el .docx generado (ejecute handover build)",
      skippedNoPdf: "no hay PDF generado: se omiten encabezado hu\xE9rfano, p\xE1ginas casi vac\xEDas y tablas repartidas",
      skippedNoPdftotext: "pdftotext no est\xE1 en PATH: se omiten encabezado hu\xE9rfano, p\xE1ginas casi vac\xEDas y tablas repartidas",
      skippedPdfExtractFailed: "no se pudo extraer texto del PDF con pdftotext: se omiten encabezado hu\xE9rfano, p\xE1ginas casi vac\xEDas y tablas repartidas",
      noAlerts: "sin alertas en las comprobaciones ejecutadas",
      reminder: "Nota: --layout solo se\xF1ala p\xE1ginas y lugares a revisar; no aprueba la maquetaci\xF3n. Revise visualmente las p\xE1ginas marcadas, la portada y el \xEDndice."
    },
    lint: {
      procedureBlocks: {
        who: { label: "Qui\xE9n", keywords: ["quien"] },
        before: { label: "Antes de empezar", keywords: ["antes de empezar"] },
        steps: { label: "Pasos", keywords: ["pasos"] },
        result: { label: "Resultado", keywords: ["resultado"] },
        onError: { label: "Si algo falla", keywords: ["si algo falla"] }
      },
      mandatoryChapters: [
        { id: "introduction", label: "Introducci\xF3n", keywords: ["introduccion"] },
        { id: "overview", label: "Visi\xF3n general", keywords: ["vision general", "descripcion general"] },
        { id: "common-tasks", label: "Tareas comunes", keywords: ["tareas comunes"] },
        {
          id: "role-guide",
          label: "Gu\xEDa por rol",
          keywords: ["guia por rol", "por rol"],
          requiresMultipleRoles: true
        },
        {
          id: "permissions",
          label: "Permisos por rol",
          keywords: ["permisos"],
          requiresMultipleRoles: true
        },
        {
          id: "troubleshooting",
          label: "Problemas frecuentes y mensajes del sistema",
          keywords: ["problemas frecuentes", "solucion de problemas", "mensajes del sistema"]
        },
        { id: "support", label: "Soporte t\xE9cnico", keywords: ["soporte"] },
        { id: "glossary", label: "Glosario", keywords: ["glosario"] },
        {
          id: "version-history",
          label: "Historial de versiones",
          keywords: ["historial de versiones", "historial"]
        }
      ],
      crossRefKeywords: ["tabla", "figura", "secci[o\xF3]n", "cap[i\xED]tulo"],
      messages: {
        invalidConfig: (details) => `Configuraci\xF3n inv\xE1lida: ${details}`,
        missingImage: (imgPath) => `Imagen referenciada no existe: "${imgPath}". Verifique la ruta o ejecute "handover recapture".`,
        diagramTooDense: (file, kind, count, max) => `El diagrama ${file} tiene ${count} ${kind === "er" ? "entidades" : "nodos"} (m\xE1ximo recomendado ${max}): no se lee en A4 vertical. Div\xEDdalo en varios diagramas (apunte a 5 o 6 nodos, nunca m\xE1s de ${max}).`,
        flowWithoutText: (file) => `El flujo ${file} no tiene sus pasos en texto en el mismo apartado: agregue "[[FLUJO ${file}]]" o el procedimiento con esos pasos.`,
        imageOutsidePackage: (file) => `La imagen \xAB${file}\xBB est\xE1 fuera del paquete de entrega. C\xF3piela a assets/ o use la de otro documento del paquete.`,
        flowMarkOutdated: (capture) => `La marca de "${capture}" corresponde a otra imagen y no se dibuja: vuelva a capturarla con "handover recapture".`,
        missingLogo: (logoPath, configFile = "handover.config.yaml") => `El logo configurado no existe: "${logoPath}". Verifique brand.logo en ${configFile}.`,
        tableMissingCaption: () => 'La tabla no tiene t\xEDtulo. Agregue "Tabla: <t\xEDtulo>" en la l\xEDnea inmediatamente anterior.',
        procedureMissingBlocks: (heading, missing) => `Al procedimiento "${heading}" le faltan bloques obligatorios: ${missing.join(", ")}.`,
        orphanImage: (filename) => `Imagen hu\xE9rfana en assets/: "${filename}" no est\xE1 referenciada en el documento.`,
        imageMissingRecipe: (imgPath) => `La imagen "${imgPath}" no tiene receta en captures/ ni est\xE1 declarada en captures/static.txt.`,
        invalidCaptureRecipe: (error) => `No se pudieron leer las recetas de captura en captures/: ${error}`,
        unresolvedMarker: (marker) => `Marcador que no dice qu\xE9 falta: "${marker}". Compl\xE9telo con el dato, una pregunta concreta o lo que falta verificar (handover guide markers).`,
        brokenAnchor: (anchor2) => `El enlace a "#${anchor2}" no lleva a ning\xFAn apartado de este documento. Corrija el ancla o, si est\xE1 en otro documento, use {{ref:<tipo>#${anchor2}}}.`,
        openQuestion: (question) => `Pregunta sin responder: "${question}". Compl\xE9telo con la respuesta de la persona.`,
        pendingVerification: (missing) => `Falta verificar: "${missing}". Compl\xE9telo comprob\xE1ndolo, o escr\xEDbalo como limitaci\xF3n.`,
        notApplicable: "No aplica",
        citesExcludedDoc: (varPath, docType) => `"{{${varPath}}}": cita el documento ${docType}, que est\xE1 fuera de la entrega. Vuelva a incluirlo con "handover include ${docType}" o quite la referencia.`,
        unresolvedRef: (ref, reason, docKey, anchor2) => reason === "excluded" ? `"{{${ref}}}": cita el documento ${docKey}, que est\xE1 fuera de la entrega. Vuelva a incluirlo con "handover include ${docKey}" o quite la referencia.` : reason === "doc" ? `"{{${ref}}}": el documento "${docKey}" no existe en el paquete.` : reason === "anchor" ? `"{{${ref}}}": el documento "${docKey}" no tiene un encabezado con el ancla "#${anchor2}". Use el formato {{ref:documento#ancla}}.` : `"{{${ref}}}": el encabezado "#${anchor2}" de "${docKey}" no tiene n\xFAmero (use encabezados numerados como "2.3 T\xEDtulo").`,
        refText: (number, title) => `apartado ${number} del ${title}`,
        unresolvedVariable: (varPath) => `Variable desconocida o sin valor: "{{${varPath}}}". Verifique handover.yaml.`,
        unresolvedVariableMissingDoc: (varPath, docType) => `"{{${varPath}}}": el documento ${docType} no est\xE1 en el paquete. Agr\xE9guelo con "handover new ${docType}" o quite la referencia.`,
        multilineVariableValue: (varPath) => `La variable "{{${varPath}}}" contiene saltos de l\xEDnea y no puede usarse en l\xEDnea.`,
        variableInCode: (varPath) => `La variable "{{${varPath}}}" est\xE1 dentro de c\xF3digo en l\xEDnea y se mantendr\xE1 literal. Quite las comillas invertidas o use un bloque de c\xF3digo con "vars" (\`\`\`text vars) si desea reemplazarla; esc\xE1pela como "\\{{${varPath}}}" (se muestra como "{{") si el literal es intencional.`,
        templatePlaceholder: (placeholder) => `Marcador de plantilla sin completar: "${placeholder}". Reempl\xE1celo con el valor real antes de entregar el manual.`,
        groupedTemplatePlaceholders: (count, examples) => `${count} marcadores de plantilla sin completar (${examples.length < count ? `primeros ${examples.length}: ` : ""}${examples.join(", ")}${examples.length < count ? "; use --verbose para ver todos" : ""}).`,
        groupedUnresolvedMarkers: (count, examples) => `${count} marcadores que no dicen qu\xE9 falta (${examples.length < count ? `primeros ${examples.length}: ` : ""}${examples.join(", ")}${examples.length < count ? "; use --verbose para ver todos" : ""}). Vea handover guide markers.`,
        groupedOpenQuestions: (count, examples) => `${count} preguntas sin responder (${examples.length < count ? `primeras ${examples.length}: ` : ""}${examples.join(", ")}${examples.length < count ? "; use --verbose para ver todas" : ""}).`,
        groupedPendingVerifications: (count, examples) => `${count} pasos por verificar (${examples.length < count ? `primeros ${examples.length}: ` : ""}${examples.join(", ")}${examples.length < count ? "; use --verbose para ver todos" : ""}).`,
        lineExample: (line, token) => line !== void 0 ? `l\xEDnea ${line} "${token}"` : `"${token}"`,
        brokenReferenceSection: (ref) => `Referencia rota: "${ref}" no corresponde a ning\xFAn t\xEDtulo numerado del manual.`,
        brokenReferenceTable: (ref, total) => `Referencia rota: "${ref}" fuera de rango (el manual tiene ${total} tabla(s) con t\xEDtulo).`,
        brokenReferenceFigure: (ref, total) => `Referencia rota: "${ref}" fuera de rango (el manual tiene ${total} figura(s)).`,
        headingNumberingDuplicate: (num, firstLocation) => typeof firstLocation === "string" ? `Numeraci\xF3n de t\xEDtulo duplicada: "${num}" ya apareci\xF3 en ${firstLocation}.` : `Numeraci\xF3n de t\xEDtulo duplicada: "${num}" ya apareci\xF3 en la l\xEDnea ${firstLocation}.`,
        headingNumberingSkipped: (num, expected) => `Numeraci\xF3n de t\xEDtulo no consecutiva: se encontr\xF3 "${num}", se esperaba "${expected}".`,
        headingNumberingParentMismatch: (num, expectedParent) => `Numeraci\xF3n de t\xEDtulo inconsistente: "${num}" no coincide con el padre actual "${expectedParent}".`,
        missingMandatoryChapter: (chapterLabel) => `Falta el cap\xEDtulo obligatorio "${chapterLabel}".`
      }
    },
    manualView: {
      same: "La vista no cambi\xF3.",
      unreadable: "No se pudieron leer las recetas de captura: hay que revisar qu\xE9 capturas repetir.",
      retake: (names, phone) => `Hay que volver a tomar en ${phone ? "celular" : "computadora"} (handover recapture): ${names.join(", ")}.`,
      drop: (names, phone) => `Estas capturas piden ${phone ? "computadora" : "celular"} y ya no corresponden (hay que quitar device de su receta, o la figura): ${names.join(", ")}.`,
      addPhone: "Faltan por revisar las capturas de celular (device: 'movil') donde la pantalla cambia y la secci\xF3n \xABUso desde el celular\xBB.",
      removeSection: "Hay que quitar la secci\xF3n \xABUso desde el celular\xBB y los textos sobre el celular.",
      nothing: "No hay capturas con receta web que repetir; conviene revisar el texto y las figuras."
    },
    recapture: {
      invalidRecipe: (filePath, details, expectedShape) => `Receta de captura inv\xE1lida "${filePath}":
${details}
Estructura esperada de la receta: ${expectedShape}`,
      invalidAndroidRecipe: (filePath, details, expectedShape) => `Receta de captura Android inv\xE1lida "${filePath}":
${details}
Estructura esperada de la receta Android: ${expectedShape}`,
      invalidRecipeClipHint: "se esperaba clip: { locator: string, padding?: number }",
      loginNoSession: (roleId) => `el login no produjo una sesi\xF3n para el rol "${roleId}": la aplicaci\xF3n sigui\xF3 en la pantalla de login o no guard\xF3 cookies/almacenamiento. Revise las credenciales y captures/_login.capture.mjs.`,
      roleMissingCredentialPair: (roleId, roleName, missingField) => `El rol "${roleId}" (${roleName}) debe definir tanto "userEnv" como "passwordEnv" en app.roles (falta "${missingField}").`
    },
    stamp: {
      missingDocument: "Indique el documento: handover stamp <documento>",
      noRecord: (type) => `${type} no tiene prueba-lectura.yaml ni completitud.yaml: no hay nada que sellar.`,
      invalid: (file, detail) => `${file} no es un registro YAML v\xE1lido: ${detail}`,
      notAMap: "debe ser un mapa de claves (y \xABhuella\xBB, si est\xE1, tambi\xE9n)",
      recorded: (file, count) => `${file}: huella de ${count} archivo(s)`
    },
    skills: {
      usage: "Uso: handover skills install [--target <agents|claude|codex|antigravity|all|ruta>] [--local] [--force]",
      unknownSubcommand: (sub) => `Subcomando desconocido de skills: "${sub}".`,
      unknownTarget: (target, names) => `Destino desconocido: "${target}". Use ${names.join(", ")} o una ruta (para una carpeta de este directorio, ./${target}).`,
      sourceMissing: (dir) => `No se encontr\xF3 la carpeta de skills: ${dir}`,
      installed: (count) => `Instaladas ${count} skills en:`,
      backedUp: (from, to) => `La carpeta anterior ${from} se guard\xF3 en ${to}.`,
      skippedHeading: (count) => `No se toc\xF3 ${count} elemento(s):`,
      reasons: {
        foreign: "es una skill que no instal\xF3 handover. C\xE1mbiele el nombre, o use --force (guarda antes la suya en \xABskills.anterior\xBB, junto a la carpeta de skills).",
        link: "es un enlace simb\xF3lico o junction. Quite el enlace si quiere instalar ah\xED (--force no los reemplaza).",
        "not-folder": "no es una carpeta. Mu\xE9valo o b\xF3rrelo y vuelva a instalar."
      },
      nothingInstalled: "No se instal\xF3 ninguna skill."
    },
    diagrams: {
      fileMissing: (file) => `No existe el archivo: ${file}`,
      drawioMissing: (name) => `No se puede generar "${name}": draw.io desktop no est\xE1 instalado. Inst\xE1lelo (https://github.com/jgraph/drawio-desktop/releases) o confirme en git el PNG renderizado ("${name}.png" y su ".png.json") desde un equipo que lo tenga.`,
      chromiumMissing: (name) => `No se puede generar "${name}": no hay Chromium de Playwright ni Chrome/Edge. Instale Chrome, ejecute "npx playwright install chromium" o confirme en git el PNG renderizado desde un equipo que lo tenga.`,
      renderFailed: (name, tool, detail) => `No se pudo generar "${name}" con ${tool}:
${detail}`,
      staleUsed: (name, detail) => `El diagrama "${name}" cambi\xF3 pero no se pudo volver a generar; se usa la imagen anterior, que puede estar desactualizada.
${detail}`,
      sourceMissing: (name) => `No existe el diagrama fuente "${name}".`,
      invalidXml: (name, line, column, detail) => `El diagrama "${name}" no es XML v\xE1lido (l\xEDnea ${line}, columna ${column}): ${detail}. No se gener\xF3 la imagen y se conserva la anterior.`,
      blankImage: (name) => `El diagrama "${name}" se gener\xF3 pr\xE1cticamente en blanco (pr\xE1cticamente todos los p\xEDxeles son del mismo color): revise su contenido. No se reemplaz\xF3 la imagen anterior.`,
      buildFailed: (count) => `Compilaci\xF3n abortada: ${count} diagrama(s) sin imagen.`,
      rendered: (name) => `generado  ${name}`,
      cached: (name) => `vigente   ${name}`,
      noDiagrams: "No hay diagramas (.mmd/.drawio/.flujo.yaml) en el paquete.",
      orphaned: (paths) => `Diagramas ER hu\xE9rfanos (ya no se generan y ning\xFAn documento los usa): ${paths.join(", ")}. Elim\xEDnelos o ejecute "handover diagrams --prune".`,
      pruned: (count) => `Eliminados ${count} diagrama(s) hu\xE9rfano(s) (fuente, PNG y sidecar).`,
      summary: (rendered, cached, problems) => `Diagramas: ${rendered} generado(s), ${cached} vigente(s), ${problems} con problemas.`,
      checkStale: (name) => `El diagrama "${name}" cambi\xF3 desde que se gener\xF3 su imagen: la imagen est\xE1 desactualizada.`,
      checkMissing: (name) => `El diagrama "${name}" no tiene imagen generada (${name}.png).`,
      checkFix: "handover diagrams",
      doctorOk: (bin, origin) => `draw.io desktop disponible (${bin}${origin ? `; origen: ${origin}` : ""})`,
      doctorMissing: "draw.io desktop no instalado (solo para diagramas .drawio; los Mermaid no lo necesitan). Inst\xE1lelo o confirme en git los PNG ya generados",
      erCaption: (title) => title ? `Diagrama entidad-relaci\xF3n: ${title}` : "Diagrama entidad-relaci\xF3n de la base de datos",
      erAutoGrouped: (tables, groups) => `El esquema tiene ${tables} tablas y no hay grupos definidos: se agruparon autom\xE1ticamente por claves for\xE1neas en ${groups} diagrama(s). Defina grupos en docs/handover/notes/schema.yaml para una agrupaci\xF3n con sentido de negocio.`,
      erUnrelated: (tables) => `Tablas sin relaciones con otras (${tables.length}): ${tables.join(", ")}.`,
      erEmpty: "No hay tablas extra\xEDdas para generar el diagrama entidad-relaci\xF3n."
    },
    plan: {
      internal: {
        partNames: { support: "Soporte" },
        destinations: { server: "Servidor propio con Docker", cloud: "Servicio en la nube en nuestra cuenta", provider: "Lo opera un proveedor" },
        questions: {
          "destination.type": "\xBFD\xF3nde se usar\xE1 el sistema: en un servidor propio, en un servicio en la nube, operado por un proveedor, en un solo equipo o como aplicaci\xF3n m\xF3vil?",
          "destination.service": "\xBFEn qu\xE9 servicio en la nube se desplegar\xE1 el sistema?",
          "destination.operator": "\xBFQui\xE9n operar\xE1 el sistema?"
        },
        notApplicable: "No aplica",
        supportCaption: "Soporte"
      },
      partNames: { destination: "Destino", temporary: "Entorno temporal", handover: "Qu\xE9 se entrega", accounts: "Cuentas y costos", support: "Garant\xEDa y soporte", acceptance: "Pruebas de aceptaci\xF3n" },
      destinations: {
        server: "Servidor propio del cliente con Docker",
        cloud: "Servicio en la nube en la cuenta del cliente",
        provider: "Operado por el proveedor para el cliente",
        local: "Solo un equipo local",
        mobile: "Aplicaci\xF3n m\xF3vil (tienda o APK)"
      },
      scopes: { source: "El c\xF3digo fuente", running: "El sistema instalado y funcionando", both: "El c\xF3digo fuente y el sistema instalado y funcionando" },
      questions: {
        "destination.type": "\xBFD\xF3nde usar\xE1 el cliente el sistema: en su propio servidor, en un servicio en la nube, operado por el proveedor, en un solo equipo o como aplicaci\xF3n m\xF3vil?",
        "destination.service": "\xBFEn qu\xE9 servicio en la nube de la cuenta del cliente se desplegar\xE1 el sistema?",
        "destination.domain": "\xBFCon qu\xE9 dominio o direcci\xF3n se usar\xE1 el sistema?",
        "destination.operator": "\xBFQui\xE9n operar\xE1 el sistema despu\xE9s de la entrega?",
        temporary: "\xBFHay un entorno temporal de pruebas? Indique la plataforma, la direcci\xF3n y hasta cu\xE1ndo estar\xE1 disponible.",
        "temporary.url": "\xBFCu\xE1l es la direcci\xF3n del entorno temporal?",
        "temporary.until": "\xBFHasta qu\xE9 fecha estar\xE1 disponible el entorno temporal?",
        "temporary.moveData": "\xBFHay que trasladar al entorno definitivo los datos del entorno temporal?",
        handover: "\xBFQu\xE9 se entrega: el c\xF3digo fuente, el sistema instalado y funcionando, o ambos?",
        accounts: "\xBFQu\xE9 cuentas y servicios externos se necesitan, a nombre de qui\xE9n estar\xE1n y qui\xE9n los paga?",
        "accounts.owner": "\xBFA nombre de qui\xE9n estar\xE1 cada cuenta de los servicios externos?",
        "accounts.payer": "\xBFQui\xE9n paga cada servicio externo?",
        "support.duration": "\xBFCu\xE1nto dura la garant\xEDa?",
        "support.start": "\xBFDesde cu\xE1ndo se cuenta la garant\xEDa?",
        "support.covered": "\xBFQu\xE9 cubre la garant\xEDa?",
        "support.excluded": "\xBFQu\xE9 no cubre la garant\xEDa?",
        "support.contact": "\xBFA qui\xE9n se contacta para pedir soporte? Indique nombre y correo o tel\xE9fono.",
        "support.hours": "\xBFCu\xE1l es el horario de soporte?",
        "support.response": "\xBFCu\xE1l es el plazo de respuesta del soporte?",
        "acceptance.testers": "\xBFQui\xE9n probar\xE1 el sistema antes de aceptarlo? Indique el nombre y, si se sabe, el rol de cada persona.",
        "acceptance.where": "\xBFEn qu\xE9 entorno se har\xE1n las pruebas de aceptaci\xF3n?",
        "acceptance.from": "\xBFEn qu\xE9 fechas se har\xE1n las pruebas de aceptaci\xF3n?"
      },
      deliveryQuestions: {
        "client.taxId": "\xBFCu\xE1l es el identificador fiscal del cliente? Si no aplica, m\xE1rquelo as\xED en los datos de la entrega.",
        "client.address": "\xBFCu\xE1l es el domicilio legal del cliente? Si no aplica, m\xE1rquelo as\xED en los datos de la entrega.",
        "client.representative.name": "\xBFQui\xE9n firma por el cliente? Si no aplica, m\xE1rquelo as\xED en los datos de la entrega.",
        "client.representative.role": "\xBFQu\xE9 cargo tiene quien firma por el cliente? Si no aplica, m\xE1rquelo as\xED en los datos de la entrega.",
        "approver.name": "\xBFQui\xE9n aprueba los documentos? Si no aplica, m\xE1rquelo as\xED en los datos de la entrega.",
        "approver.role": "\xBFQu\xE9 cargo tiene quien aprueba los documentos? Si no aplica, m\xE1rquelo as\xED en los datos de la entrega."
      },
      deliveryNames: {
        "client.taxId": "el identificador fiscal del cliente",
        "client.address": "el domicilio legal del cliente",
        "client.representative.name": "el representante del cliente",
        "client.representative.role": "el cargo del representante",
        "approver.name": "quien aprueba",
        "approver.role": "el cargo de quien aprueba"
      }
    },
    ui: {
      highFindings: { title: (n) => `${n} ${n === 1 ? "hallazgo grave sin decidir" : "hallazgos graves sin decidir"}`, detail: "Decide qu\xE9 se hace con cada uno antes de escribir o entregar." },
      agreements: { title: (n) => `${n} ${n === 1 ? "hallazgo sin manejo o sin fecha" : "hallazgos sin manejo o sin fecha"} para el acta`, detail: "El acta imprime qu\xE9 se har\xE1 con cada uno y para cu\xE1ndo. Dec\xEDdelo en su ficha; la fecha puede quedar por acordar." },
      depsWithoutPurpose: (n) => `${n} dependencias directas sin prop\xF3sito en notes/dependencies.yaml`,
      notBuiltTitle: "Interfaz web no compilada",
      notBuiltBody: 'La carpeta dist/ui no est\xE1 disponible todav\xEDa. Ejecute "pnpm build" para compilar la interfaz web y vuelva a abrir esta URL.',
      started: (url) => `Interfaz web disponible en: ${url}`,
      stopHint: "Pulse Ctrl+C para detener el servidor.",
      reused: (url) => `La interfaz web de este paquete ya estaba abierta: ${url}`,
      background: (url) => `Interfaz web disponible en: ${url}
Queda abierta en segundo plano; se cierra con "handover ui --stop" o tras 4 horas sin uso.`,
      stopped: "Interfaz web detenida.",
      notRunning: "No hay ninguna interfaz web abierta para este paquete.",
      stopFailed: "No se pudo detener la interfaz web.",
      startFailed: (cause) => `No se pudo iniciar la interfaz web en segundo plano: ${cause}`,
      invalidPort: (value) => `Puerto inv\xE1lido "${value}". Use un n\xFAmero entre 0 y 65535.`,
      unauthorized: 'Sesi\xF3n no autorizada. Abra la URL con el token impreso por "handover ui".',
      invalidHost: "Cabecera Host no permitida.",
      invalidOrigin: "Cabecera Origin no permitida.",
      notFound: "Ruta no encontrada.",
      methodNotAllowed: "M\xE9todo HTTP no permitido.",
      invalidQuery: (detail) => `Par\xE1metros de consulta inv\xE1lidos: ${detail}`,
      invalidJson: "El cuerpo JSON no es v\xE1lido.",
      bodyTooLarge: "El cuerpo de la petici\xF3n es demasiado grande.",
      pathDenied: "Ruta de archivo denegada.",
      fileNotFound: "Archivo no encontrado.",
      fileTooLarge: "El archivo es demasiado grande para previsualizarlo.",
      markerTitle: (marker) => `Marcador sin resolver: ${marker}`,
      docLine: (docTitle, line) => `${docTitle}, l\xEDnea ${line}`,
      lineOnly: (line) => `l\xEDnea ${line}`,
      groupedOccurrences: (count) => `${count} en este folio`,
      reviewConflict: "review.yaml cambi\xF3 desde que lo le\xEDste. Recarga y vuelve a intentarlo.",
      reviewNotFound: (id) => `No existe la nota de revisi\xF3n "${id}" en review.yaml.`,
      reviewInvalidBody: (details) => `Datos de revisi\xF3n inv\xE1lidos: ${details}`,
      findingsConflict: "findings.yaml cambi\xF3 desde que lo le\xEDste. Recarga y vuelve a intentarlo.",
      findingsNotFound: (id) => `No existe el hallazgo "${id}" en findings.yaml.`,
      findingsInvalidBody: (details) => `Datos de hallazgo inv\xE1lidos: ${details}`,
      acceptanceConflict: "acceptance.yaml cambi\xF3 desde que lo le\xEDste. Recarga y vuelve a intentarlo.",
      acceptanceCaseNotFound: (id) => `El caso "${id}" no est\xE1 en la secci\xF3n 5 del documento de pruebas de aceptaci\xF3n.`,
      acceptanceObservationNotFound: (id) => `No existe la observaci\xF3n "${id}" en acceptance.yaml.`,
      acceptanceInvalidBody: (details) => `Datos de aceptaci\xF3n inv\xE1lidos: ${details}`,
      acceptanceAlreadyPromoted: (id, finding) => `La observaci\xF3n ${id} ya se registr\xF3 como hallazgo ${finding}.`,
      acceptancePromotedNote: (obsId, caseId, action) => `Observaci\xF3n ${obsId} del caso ${caseId} de las pruebas de aceptaci\xF3n.${action ? ` Acci\xF3n acordada: ${action}` : ""}`,
      notesConflict: (file) => `${file} cambi\xF3 desde que lo le\xEDste. Recarga y vuelve a intentarlo.`,
      notesInvalidBody: (details) => `Datos de notas inv\xE1lidos: ${details}`,
      notesUnknownKey: (key) => `La clave "${key}" no existe en los datos extra\xEDdos.`,
      documentNotFound: (type) => `Documento "${type}" no encontrado en el paquete.`,
      actionBusy: "Ya hay una acci\xF3n ejecut\xE1ndose. Espera a que termine.",
      actionInvalid: (detail) => `Acci\xF3n no permitida: ${detail}`,
      setupRequired: "Todav\xEDa no hay un paquete de entrega: cr\xE9alo primero desde la pantalla de inicio.",
      decisionNeedsOpenFinding: "Solo se puede decidir sobre un hallazgo que exista y siga abierto. Recarga la p\xE1gina.",
      plan: {
        title: "Decisiones de la entrega",
        missing: (parts) => `Sin decidir: ${parts.join(", ")}`,
        conflict: "handover.yaml cambi\xF3 desde que lo le\xEDste. No se guard\xF3; revisa y guarda otra vez.",
        invalid: (d) => `No se guard\xF3 la decisi\xF3n (${d}).`,
        secret: "No se guard\xF3: un valor parece una contrase\xF1a o una clave. Aqu\xED solo se escribe qui\xE9n la tiene o c\xF3mo se entrega, nunca el valor.",
        badText: "Escribe el dato tal cual, en una sola l\xEDnea y sin marcadores como <\u2026>, {{\u2026}} o [por confirmar].",
        badDate: (v) => `"${v}" no es una fecha v\xE1lida. Usa a\xF1o-mes-d\xEDa, por ejemplo 2026-03-05.`,
        contactName: "Escribe el nombre del contacto de soporte para guardar su correo o tel\xE9fono.",
        temporaryName: "Entorno temporal",
        supportRole: "Soporte"
      },
      deliveryData: {
        title: "Datos de la entrega",
        missing: (n) => n === 1 ? "Falta 1 dato" : `Faltan ${n} datos`,
        other: (p) => `Falta un dato de la entrega: ${p}`,
        commit: "Falta fijar el commit que se entrega",
        conflict: "handover.yaml cambi\xF3 desde que lo le\xEDste. No se guard\xF3; revisa y guarda otra vez.",
        invalid: (d) => `No se guard\xF3: ${d}`,
        badDate: (v) => `"${v}" no es una fecha v\xE1lida. Usa a\xF1o-mes-d\xEDa, por ejemplo 2026-03-05.`,
        required: (key) => `${key} es obligatorio: no se puede marcar como \xABNo aplica\xBB.`,
        badPrefix: "Las siglas son de 2 a 6 letras may\xFAsculas o n\xFAmeros.",
        badText: "Escribe el dato tal cual, en una sola l\xEDnea y sin marcadores como <\u2026> o [por confirmar]."
      },
      activity: { findings: "hallazgos", delivery: "datos de la entrega", notes: "notas", results: "resultados de pruebas", acceptance: "aceptaci\xF3n", data: "datos extra\xEDdos", other: "otros archivos" },
      setupExists: "El paquete de entrega ya existe.",
      setupInvalid: (field) => `Dato no v\xE1lido para crear el paquete: ${field}`,
      setupBlocked: (path25) => `No se puede crear el paquete: "${path25}" existe y no es una carpeta.`,
      actionMissingCli: 'No se encontr\xF3 dist/cli.js. Ejecute "pnpm build" para compilar el CLI.',
      actionNotFound: "Ejecuci\xF3n no encontrada.",
      reviewCli: {
        usage: 'Uso: handover review list [--open] [--json] [--dir docs/handover] | handover review resolve <id> --note "<qu\xE9 cambi\xF3>" [--dir docs/handover]',
        empty: "No hay notas en review.yaml.",
        emptyOpen: "No hay notas abiertas en review.yaml.",
        resolved: (id) => `Nota ${id} marcada como resuelta en review.yaml.`,
        missingNote: 'Debe indicar --note "<qu\xE9 cambi\xF3>" al resolver una nota.',
        stillAsked: (id, places) => `${id} no se cerr\xF3: la misma pregunta sigue en ${places.join(", ")}. Escriba ah\xED la respuesta y vuelva a intentarlo.`,
        missingId: "Debe indicar el identificador de la nota (por ejemplo, R-0001).",
        outdated: "el texto cambi\xF3 desde la anotaci\xF3n",
        decisions: {
          agent: "Decisi\xF3n: la persona aprob\xF3 que el agente lo corrija en el c\xF3digo del producto.",
          person: "Decisi\xF3n: la persona lo corrige. No lo cambie en el c\xF3digo."
        }
      },
      actions: {
        sync: "Actualizar datos (sync)",
        syncForce: "Forzar extracci\xF3n de datos (sync --force)",
        buildAll: "Recompilar documentos",
        buildDoc: (doc) => `Recompilar ${doc}`,
        diagrams: "Regenerar diagramas",
        check: "Verificar paquete",
        lint: "Validar contenido (lint)",
        extractFacts: "Extraer hechos del proyecto"
      }
    },
    sync: {
      line: {
        "up-to-date": (n) => `  ${n}: al d\xEDa`,
        extracted: (n, d) => `  ${n}: extra\xEDdo (${d})`,
        skipped: (n, d) => `  ${n}: omitido (${d})`,
        suggestion: (n, d) => `  ${n}: sugerencia. ${d}`,
        failed: (n, d) => `  ${n}: fall\xF3. ${d}`,
        "would-run": (n, d) => `  ${n}: se extraer\xEDa (${d})`
      },
      reason: {
        forced: "se fuerza con --force",
        missing: "no hay datos extra\xEDdos",
        invalid: (d) => `datos inv\xE1lidos: ${d}`,
        unknownRepoState: "no se pudo leer el estado del repositorio",
        changed: (f, t) => `el repositorio cambi\xF3: ${f} -> ${t}`,
        byFlag: "indicado con --skip",
        noLockfile: "no hay lockfile (pnpm-lock.yaml, package-lock.json o yarn.lock)",
        dockerUnavailable: "Docker no est\xE1 disponible; in\xEDcielo o defina schema.urlEnv"
      },
      detail: (c, dirty) => `commit ${c.slice(0, 7)}${dirty ? ", con cambios sin confirmar" : ""}`,
      suggestSchema: (hints, snippet) => `se detect\xF3 ${hints.join(", ")}. Para extraer el esquema agregue a handover.yaml:
${snippet.replace(/^/gm, "      ")}`,
      suggestApi: (file, snippet) => `se detect\xF3 ${file}. Para extraer la API agregue a handover.yaml:
${snippet.replace(/^/gm, "      ")}`,
      noSchemaDetected: "schema: no se detectaron migraciones (configure schema: si aplica)",
      noApiDetected: "api: no se detect\xF3 OpenAPI (configure api: si aplica)",
      suggestSbom: (hints) => `dependencias: no hay lockfile de Node pero se detect\xF3 otro ecosistema. Genere un SBOM:
${hints.map((h) => `  ${h}`).join("\n")}`,
      skippedRef: (r) => `Aviso: referencia externa omitida en la API: ${r}`,
      staleResult: (n, rc, dc, cmd) => `Resultado desactualizado: results/${n}.json es del commit ${rc} y la entrega es ${dc}. Vuelva a ejecutar las pruebas e importe: ${cmd}`,
      summary: (e, u, s2, g, f, w) => `Sincronizaci\xF3n: ${e} extra\xEDdo(s), ${u} al d\xEDa, ${s2} omitido(s), ${g} sugerencia(s), ${f} con error${w > 0 ? `, ${w} por ejecutar (--dry-run)` : ""}.`,
      unknownExtractor: (n, v) => `Extractor desconocido: "${n}". V\xE1lidos: ${v.join(", ")}.`,
      headNotDelivered: (h, d) => `El repositorio est\xE1 en el commit ${h}, pero se entrega ${d}. "check" exige datos del commit entregado: haga checkout de ${d} antes de "handover sync" (o, si ${h} es el que se entrega, ejecute "handover set-commit").`
    },
    cli: {
      errorsHeading: "Errores",
      warningsHeading: "Avisos",
      refsHeading: "Referencias num\xE9ricas",
      refsNone: "No se encontraron referencias num\xE9ricas.",
      refUnresolved: "(no encontrada)",
      lintTotal: (documents, errors, warnings) => `Total del paquete (${documents} documentos): ${errors} errores, ${warnings} avisos`,
      lintSummary: (errors, warnings) => `Resultado del lint: ${errors} errores, ${warnings} avisos.`,
      lintClean: "Sin errores ni avisos.",
      manualNotFound: (docDir) => `No se encontraron archivos de documento en ${docDir}. Use archivos numerados (ej. 00-portada.md, 01-inicio.md), o un \xFAnico index.md o manual.md.`,
      legacyDeprecationNotice: 'Aviso: usando estructura antigua (handover.config.yaml + manual-usuario/). Ejecute "handover migrate" para migrar a handover.yaml.',
      buildPreviousStuck: (files) => `No se pudo apartar ${files.join(", ")} (\xBFest\xE1 abierto?). Es de una compilaci\xF3n anterior: ci\xE9rrelo y no lo entregue.`,
      buildPreviousSetAside: (files) => `La salida anterior no corresponde al texto actual; se renombr\xF3 para que no se confunda con la nueva: ${files.join(", ")}`,
      buildAbortedLint: (errors) => `Compilaci\xF3n cancelada: el lint encontr\xF3 ${errors} error(es). Corr\xEDjalos antes de compilar.`,
      buildAbortedVars: (errors) => `Compilaci\xF3n cancelada: se encontraron ${errors} variable(s) sin resolver.`,
      buildAbortedBlocks: (errors) => `Compilaci\xF3n cancelada: se encontraron ${errors} bloque(s) inv\xE1lido(s).`,
      buildWarningsCount: (warnings) => `Avisos de lint: ${warnings}.`,
      buildNoDocuments: 'El manifiesto no lista ning\xFAn documento. Agregue uno con "handover new <tipo>".',
      buildSelectDocError: (types) => `Hay varios documentos en el paquete (${types.join(", ")}). Indique <tipo> o use --all.`,
      buildOutWithAllError: "No se puede usar --out junto con --all cuando hay varios documentos.",
      docNotInManifest: (type, available) => `El documento "${type}" no est\xE1 listado en handover.yaml. Disponibles: ${available.join(", ") || "(ninguno)"}.`,
      invalidDocType: (type, valid) => `Tipo de documento desconocido: "${type}". Tipos v\xE1lidos: ${valid.join(", ")}.`,
      flowImages: (count, dir) => `Im\xE1genes sueltas: ${count} en ${dir}`,
      buildSkipped: (file) => `Sin cambios: ${file} (use --force para compilarlo igual).`,
      buildSuccess: (outPath, { chapters, figures, tables, callouts }) => `Generado ${outPath} (${chapters} cap\xEDtulos, ${figures} figuras, ${tables} tablas, ${callouts} avisos)`,
      pdfResult: (method, fieldsUpdated) => `[PDF:${method}] ${fieldsUpdated && method === "libreoffice" ? "PDF generado con LibreOffice (campos e \xEDndices actualizados)." : fieldsUpdated && method === "docker" ? "PDF generado con LibreOffice en Docker (campos e \xEDndices actualizados)." : PDF_MESSAGES.es[method]}`,
      recaptureMissingBaseUrl: (configFile = "handover.yaml") => `Falta app.baseUrl (o app.android para recetas Android) en ${configFile}. Defina la configuraci\xF3n de la aplicaci\xF3n antes de ejecutar recapture.`,
      recaptureMissingAndroid: (configFile = "handover.yaml") => `Falta app.android en ${configFile}. Defina al menos app.android.package para ejecutar recetas con platform: 'android'.`,
      recaptureNoShots: "No se encontraron recetas de captura que coincidan con los filtros.",
      recaptureCaptured: (count) => `Capturadas (${count}):`,
      recaptureFailed: (count) => `Fallidas (${count}):`,
      recaptureDumpHeader: (count) => `Pantalla actual del dispositivo Android (${count} nodos con texto, descripci\xF3n o id):`,
      recaptureDumpRequiresAndroid: "--dump requiere app.android en la configuraci\xF3n.",
      resultsMissingSubcommand: "Uso: handover results import <nombre> <archivo> [--commit <sha>] [--dir docs/handover]",
      resultsRequiresManifest: 'El comando "results import" requiere handover.yaml. Ejecute "handover migrate" primero.',
      extractMissingSubcommand: "Uso: handover extract dependencies [--from <sbom.json>] [--dir docs/handover] [--spdx <archivo>] [--cyclonedx <archivo>] | handover extract schema [--dir docs/handover] | handover extract api [--from <archivo|url>] [--dir docs/handover] | handover extract facts [--dir docs/handover]",
      extractRequiresManifest: 'El comando "extract" requiere handover.yaml. Ejecute "handover migrate" primero.',
      setCommitRequiresManifest: 'El comando "set-commit" requiere handover.yaml. Ejecute "handover migrate" primero.',
      setCommitNoSource: 'Falta delivery.source en handover.yaml: defina delivery.source.repo y delivery.source.commit antes de usar "set-commit".',
      setCommitRefNotFound: (ref) => `No se encontr\xF3 el commit "${ref}" en el repositorio.`,
      setCommitDirty: (files) => `Hay cambios sin confirmar fuera de la carpeta del paquete (${files.join(", ")}). Confirme o descarte esos cambios antes de fijar el commit entregado.`,
      setCommitUnchanged: (commit) => `delivery.source.commit ya es ${commit}; no hay nada que cambiar.`,
      setCommitDone: (previous, next) => `delivery.source.commit actualizado: ${previous} -> ${next}.`,
      setCommitStale: (items) => `Quedaron desactualizados respecto al nuevo commit: ${items.join(", ")}. Ejecute "handover sync" para los datos extra\xEDdos y regenere los resultados con "handover test" o "handover results import".`,
      setCommitNothingStale: "Los datos extra\xEDdos y los resultados ya corresponden al nuevo commit.",
      statusTitle: "Estado del manual",
      statusCheck: (errors, warnings) => `Verificaci\xF3n: ${errors} errores, ${warnings} avisos`,
      statusPackageTitle: (product, version, codePrefix) => `Paquete de entrega: ${product} v${version} (${codePrefix})`,
      statusPackageCommit: (commit) => `Commit entregado: ${commit}`,
      statusFindingsSummary: (total, open, bySeverity) => `Hallazgos: ${total} total, ${open} abierto(s) (bloqueante: ${bySeverity.blocker}, alta: ${bySeverity.high}, media: ${bySeverity.medium}, baja: ${bySeverity.low})`,
      statusFindingsNone: "Hallazgos: 0",
      statusResultsHeading: "Resultados de pruebas:",
      statusResultsNone: "Resultados de pruebas: ninguno",
      statusResultLine: (name, format, { total, passed, failed, skipped }, commit, date, dirty) => `  - ${name} (${format}): ${total} total (${passed} aprobadas, ${failed} fallidas, ${skipped} omitidas) \xB7 ${commit} \xB7 ${date}${dirty ? " \xB7 cambios sin confirmar" : ""}`,
      statusDataHeading: "Datos extra\xEDdos:",
      statusDataNone: "Datos extra\xEDdos: ninguno",
      statusDataDependenciesLine: (relFile, { total, directProd, allProd, dev, noAssertion }, commit, date, dirty) => `  - ${relFile} (dependencies): ${directProd} directas prod, ${allProd} prod, ${dev} dev, ${total} total, ${noAssertion} NOASSERTION \xB7 ${commit} \xB7 ${date}${dirty ? " \xB7 cambios sin confirmar" : ""}`,
      statusDataApiLine: (relFile, { operations, tags }, commit, date, dirty) => `  - ${relFile} (api): ${operations} operaciones, ${tags} etiquetas \xB7 ${commit} \xB7 ${date}${dirty ? " \xB7 cambios sin confirmar" : ""}`,
      statusDataSchemaLine: (relFile, { tables, columns, functions }, commit, date, dirty) => `  - ${relFile} (schema): ${tables} tablas, ${columns} columnas, ${functions} funciones \xB7 ${commit} \xB7 ${date}${dirty ? " \xB7 cambios sin confirmar" : ""}`,
      statusDocHeader: (type, code, version, status) => `${type} [${code}] v${version} \u2014 ${status}`,
      statusDocNoFiles: "Sin archivos .md todav\xEDa",
      statusChapters: (present, mandatory, total) => `Cap\xEDtulos obligatorios: ${present}/${mandatory} (${total} cap\xEDtulos totales)`,
      statusProcedures: (count) => `Procedimientos: ${count}`,
      statusFigures: (count) => `Figuras: ${count}`,
      statusTables: (count) => `Tablas: ${count}`,
      statusCallouts: (count) => `Avisos (callouts): ${count}`,
      statusLint: (errors, warnings) => `Lint: ${errors} errores, ${warnings} avisos`,
      statusRecipes: (count) => `Recetas de captura: ${count}`,
      statusLastBuild: (date, fileName) => `\xDAltimo build (${fileName ?? ".docx"}): ${date ?? "sin compilar"}`,
      initCreated: (filePath) => `Creado: ${filePath}`,
      initSkipped: (filePath) => `Omitido (ya existe): ${filePath}`,
      initBadDocs: (unknown2, valid) => `${unknown2.length ? `Documento desconocido en --docs: ${unknown2.join(", ")}.` : "--docs no nombra ning\xFAn documento."} Tipos v\xE1lidos: ${valid.join(", ")}.`,
      initExists: (dir) => `Ya existe un paquete en ${dir}; init --docs no lo sobrescribe. Para agregar un documento usa "handover new <tipo>".`,
      initDone: (created, skipped) => `Inicializaci\xF3n completada: ${created} archivo(s) creado(s), ${skipped} omitido(s).`,
      newMissingType: (valid) => `Indique el tipo de documento: handover new <tipo>. Tipos v\xE1lidos: ${valid.join(", ")}.`,
      newCustomProblems: (problems) => `No se puede crear el documento personalizado:
${problems.map((p) => `  - ${p}`).join("\n")}
Uso: handover new personalizado --id <id> --title "<t\xEDtulo>" --code <SIGLA>`,
      newCustomIdExists: (id) => `Ya existe un documento con el id "${id}" en el manifiesto.`,
      newVariantOnlyDeployment: "--variant solo se usa con manual-despliegue.",
      viewInvalid: (value, valid) => `Vista no v\xE1lida "${value}". Use: ${valid.join(", ")}.`,
      viewOnlyManual: "--view y --app solo se usan con el manual de usuario.",
      manualNotFoundKey: (key, manuals) => `"${key}" no es un manual de usuario del paquete. Manuales: ${manuals.join(", ") || "ninguno"}.`,
      manualUpdated: (key) => `Manual "${key}" actualizado en handover.yaml.`,
      newVariantInvalid: (variant, valid) => `Variante desconocida: "${variant}". V\xE1lidas: ${valid.join(", ")}.`,
      newVariantWritten: (docDir) => `No se cambi\xF3 nada: ${docDir} ya tiene texto propio (o viene de otra versi\xF3n de la plantilla) y cambiar de variante lo borrar\xEDa. Si no hay nada que conservar, borre sus archivos .md y vuelva a ejecutar el comando.`,
      newRequiresManifest: 'El comando "new" requiere handover.yaml. Ejecute "handover migrate" primero.',
      newManifestAdded: (type, manifestPath) => `Agregado "${type}" a ${manifestPath}.`,
      newManifestExists: (type, manifestPath) => `"${type}" ya est\xE1 listado en ${manifestPath}.`,
      newNoTemplateNotice: (type) => `Aviso: el tipo "${type}" a\xFAn no tiene una plantilla espec\xEDfica; se cre\xF3 un esqueleto gen\xE9rico.`,
      documentIncluded: (type) => `El documento "${type}" vuelve a estar en la entrega, con su texto.`,
      documentExcluded: (type) => `El documento "${type}" queda fuera de la entrega. Sus archivos se conservan; vuelva a incluirlo con "handover include ${type}".`,
      documentAlready: (type, included) => `El documento "${type}" ya est\xE1 ${included ? "en la" : "fuera de la"} entrega.`,
      documentUnknown: (type, known) => `El manifiesto no lista el documento "${type}". Documentos: ${known.join(", ")}.`,
      newDone: (type, created, skipped) => `Documento "${type}" listo: ${created} archivo(s) creado(s), ${skipped} omitido(s).`,
      migrateNoLegacyConfig: (legacyPath) => `No se encontr\xF3 configuraci\xF3n antigua en ${legacyPath}.`,
      migrateTargetExists: (targetPath) => `Migraci\xF3n cancelada: el destino ya existe (${targetPath}).`,
      migrateMoved: (from, to) => `Movido: ${from} -> ${to}`,
      migrateDone: (manifestPath) => `Migraci\xF3n completada. Revise los campos <...> de delivery en ${manifestPath}.`,
      optionRequiresArg: (opt) => `La opci\xF3n ${opt} requiere un valor.`,
      unknownOption: (cmd, opt) => `Opci\xF3n desconocida para ${cmd}: ${opt}`,
      unknownCommand: (cmd) => `Comando desconocido: "${cmd}".`,
      doctor: {
        title: "Diagn\xF3stico del entorno de handover",
        okTag: "ok",
        missingTag: "falta",
        warnTag: "aviso",
        nodeOk: (v) => `Node.js ${v}`,
        nodeFail: (v) => `Node.js ${v}: se requiere la versi\xF3n 22 o superior. Instale Node 22+ desde https://nodejs.org`,
        pdfWord: "Motor PDF: Microsoft Word",
        pdfLibre: (p, origin) => `Motor PDF: LibreOffice (${p}${origin ? `; origen: ${origin}` : ""})`,
        pdfNone: 'PDF no disponible; "handover build --no-pdf" funciona. Instale Microsoft Word (Windows) o LibreOffice para generar PDF',
        chromiumOk: "Navegador para capturas listo (Chromium de Playwright, o Chrome/Edge del equipo)",
        chromiumMissing: "No hay Chromium de Playwright ni Chrome/Edge (solo para capturas/recapture). Instale Chrome o ejecute: npx playwright install chromium",
        adbOk: (bin, source, devices) => devices.length > 0 ? `adb disponible (${bin}, origen: ${source}; ${devices.length} dispositivo(s): ${devices.join(", ")})` : `adb disponible (${bin}, origen: ${source}; sin dispositivos conectados)`,
        adbMissing: "adb no encontrado (solo para capturas Android con platform: android). Instale Android SDK platform-tools, defina ANDROID_HOME/HANDOVER_ADB o app.android.adb",
        dockerOk: (v) => `Docker disponible (${v})`,
        dockerMissing: "Docker no disponible (solo se necesita con schema.engine: docker o pdf.engine: docker). Inicie Docker Desktop o el servicio docker si lo va a usar",
        toolSource: (source, envVar) => source === "env" ? `variable de entorno ${envVar}` : source === "config" ? "handover.yaml (tools)" : source === "path" ? "PATH" : "ubicaci\xF3n de instalaci\xF3n conocida",
        toolInvalid: (where, value) => `${where} apunta a "${value}", que no existe`,
        installWith: (command, envVar, configKey) => `Inst\xE1lelo con: ${command} (o indique su ruta con la variable ${envVar} o con ${configKey} en handover.yaml)`,
        gitNone: "No es un repositorio git (se usa para el commit entregado). Ejecute: git init",
        gitOk: (sha2, dirty) => `git: commit ${sha2}${dirty ? ", con cambios sin confirmar (confirme o descarte antes de entregar)" : ", \xE1rbol limpio"}`,
        packageNone: "No hay paquete en esta ruta. Ejecute: handover init",
        packageOk: (docs) => `Paquete de entrega v\xE1lido: ${docs} documento(s)`,
        packageBroken: (msg) => `handover.yaml no se puede leer: ${msg}`,
        summaryOk: "Entorno listo.",
        summaryFail: "Falta un requisito obligatorio."
      },
      initChecklistTitle: "Lo que a\xFAn debe aportar (o que el agente le preguntar\xE1):",
      initChecklist: [
        "Cliente: organizaci\xF3n, representante legal con su cargo y quien aprueba los documentos",
        "Equipo proveedor: nombre y miembros (aparecen en las firmas)",
        "Contactos posteriores a la entrega: soporte, administrador, escalamiento",
        "URLs de los entornos entregados",
        "Fecha de entrega (y de firma)",
        "Documentos requeridos por el cliente o el contrato",
        "Siguiente paso: handover sync"
      ],
      initChecklistInternal: [
        "Equipo: nombre y miembros",
        "A qui\xE9n pedir soporte",
        "Entornos donde se usa (URL) y fecha de entrega",
        "Siguiente paso: handover sync"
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
  new manual-usuario --id <id> --title <t\xEDtulo> --code <SIGLA> [--view <vista>] [--app <aplicaci\xF3n>]
                                                            Otro manual de usuario, para otra aplicaci\xF3n
  init --docs ... --view computer|phone|computer-phone      Qu\xE9 vista muestra el manual (sin decirlo: computadora)
  manual <id> [--view <vista>] [--title <t\xEDtulo>] [--app <aplicaci\xF3n>]
                                                            Cambia la vista, el t\xEDtulo o la aplicaci\xF3n de un manual
  new personalizado --id <id> --title <t\xEDtulo> --code <SIGLA> [--chapter-page-break true|false]
                                                            Crea un documento fuera del cat\xE1logo (plan de capacitaci\xF3n, etc.)
  migrate [--dir docs/handover]                             Migra handover.config.yaml y manual-usuario/ a handover.yaml
  lint [<tipo>] [--dir docs/handover] [--refs] [--verbose]  Valida documento(s), variables, im\xE1genes y estructura
  build [<tipo>] [--all [--force]] [--dir docs/handover] [--out <ruta>] [--no-pdf]
                                                            Compila documento(s) a Word (.docx) y PDF
  diagrams [tipo] [--dir docs/handover] [--force] [--prune]   Genera las im\xE1genes de los diagramas (.mmd/.drawio/.flujo.yaml) desactualizados (de un solo documento si se indica el tipo)
  diagrams [tipo] --check [--dir docs/handover]             Valida los .flujo.yaml sin generar im\xE1genes (sin navegador)
  diagrams <archivo.flujo.yaml> [--check] [--dir docs/handover]
                                                            Genera (o valida) un solo dibujo
  recapture [<tipo>] [--dir docs/handover] [--only <glob>] [--role <id>] [--headed] [--dump]
                                                            Ejecuta las recetas de captura
  results import <nombre> <archivo> [--commit <sha>] [--dir docs/handover]
                                                            Importa resumen de pruebas (JUnit/Vitest/Jest/Playwright)
  test <nombre> --report <archivo|carpeta|glob> [--allow-dirty] [--cwd <ruta>] [--dir docs/handover] -- <comando...>
                                                            Ejecuta las pruebas del proyecto y registra el resultado atado al commit
  sync [--only <extractores>] [--skip <extractores>] [--force] [--dry-run] [--dir docs/handover]
                                                            Extrae/actualiza dependencies, schema, api y facts solo lo que cambi\xF3
  set-commit [<ref>] [--dir docs/handover]                  Fija delivery.source.commit (por defecto HEAD) y avisa de lo que queda desactualizado
  extract dependencies|schema|api|facts [--dir docs/handover] [--spdx <archivo>] [--cyclonedx <archivo>] [--from <ruta>]
                                                            Extracci\xF3n individual (avanzado)
  context [--refresh] [--dir docs/handover]                 Resumen compacto del proyecto (\xEDndice para agentes) y lo guarda en data/context.md
  check [--final] [--brief] [--json] [--verbose] [--dir docs/handover]
                                                            Verifica consistencia del paquete de entrega
  check --layout [<tipo>] [--json] [--dir docs/handover]    Revisi\xF3n autom\xE1tica de maquetaci\xF3n (.docx y PDF si existe)
  status [--dir docs/handover]                              Muestra el estado del paquete
  ui [--dir docs/handover] [--port <n>] [--no-open]         Abre la interfaz web local del paquete
  ui --agent [--dir docs/handover] [--port <n>] [--no-open] La deja abierta en segundo plano y devuelve la terminal (para agentes)
  ui --stop [--dir docs/handover]                           Detiene la interfaz abierta de este paquete
  review list [--open] [--json] [--dir docs/handover]       Lista las notas de review.yaml
  review resolve <id> --note "<texto>" [--dir docs/handover] Marca una nota de review.yaml como resuelta
  doctor [--dir docs/handover] [--json]                     Comprueba el entorno (Node, PDF, Chromium, Docker, git)
  guide [<tema>]                                            Gu\xEDas de casos poco comunes para agentes (sin tema: lista los temas)
  stamp <tipo> [--dir docs/handover]                        Anota la huella de lo que revisaron prueba-lectura.yaml y completitud.yaml
  skills install [--target <agente|ruta>] [--local] [--force]
                                                            Instala las skills del kit para Claude Code, Codex, Antigravity u otros agentes`
    }
  },
  en: {
    tocTitle: "Contents",
    figuresTitle: "List of Figures",
    tablesTitle: "List of Tables",
    figureLabel: "Figure",
    tableLabel: "Table",
    pageLabel: "Page",
    pageOf: "of",
    versionLabel: "version",
    captionStyleName: "Figure Caption",
    fieldUpdateHint: "Right-click > Update Field to view the index.",
    documentStatuses: {
      draft: "Draft",
      review: "In review",
      final: "Final"
    },
    coverLabels: {
      code: "Document code",
      version: "Document version",
      date: "Date",
      audience: "Audience",
      preparedBy: "Prepared by",
      approvedBy: "Reviewed and approved by",
      status: "Status",
      commit: "Delivered commit"
    },
    newSkeleton: {
      purpose: {
        title: "Purpose",
        guide: "guide: Describe the purpose of this document, its scope, and its intended audience."
      },
      contents: {
        title: "Contents",
        guide: "guide: Develop the main content of this document with the sections, tables, or procedures that apply."
      },
      references: {
        title: "References",
        guide: "guide: List related documents and reference sources. You can keep [[DOCUMENTS]] to automatically list the other documents in the package.",
        block: "[[DOCUMENTS]]"
      }
    },
    callouts: {
      note: "Note",
      important: "Important",
      caution: "Caution",
      tip: "Tip"
    },
    manifest: {
      fileNotFound: "File not found.",
      neitherConfigExists: (manifestFile, legacyFile) => `File not found (neither ${manifestFile} nor ${legacyFile} exists).`,
      yamlParseError: (msg) => `YAML parse error: ${msg}`,
      mustBeMapping: "Manifest file must contain a YAML mapping.",
      validationFailed: (details) => `Validation failed:
${details}`,
      commitRequired: "delivery.source.commit is required.",
      commitMustBeQuoted: 'Must be a quoted string (e.g. commit: "3117940"). YAML parses unquoted numeric or scientific-notation SHAs as numbers.',
      codePrefixRequired: "delivery.codePrefix is required.",
      providerMembersFormat: 'Must be a list of strings formatted as "Name (Role)" (e.g. "Jane Doe (Tech lead)"), not objects.',
      credentialsInConfig: (key) => `Credentials must not be stored in config ("${key}"); use userEnv and passwordEnv instead.`,
      duplicateDocType: (type) => `Duplicate document type "${type}" in manifest.`,
      referenceDocNotFound: (refPath, resolvedPath) => `Reference document "${refPath}" was not found (expected at ${resolvedPath}). Check brand.referenceDoc.`,
      referenceDocInvalid: (refPath, reason) => `Reference document "${refPath}" is not a valid .docx/.dotx file: ${reason}.`,
      customIdRequired: 'A "personalizado" document requires "id" (lowercase slug with hyphens, e.g. training-plan).',
      customIdInvalid: (id) => `Invalid id "${id}": use lowercase letters, digits and hyphens (e.g. training-plan).`,
      customIdReserved: (id) => `The id "${id}" collides with a built-in document type; choose another.`,
      customTitleRequired: 'A "personalizado" document requires "title".',
      customCodeRequired: 'A "personalizado" document requires "code" (uppercase abbreviation, e.g. TP).',
      customCodeInvalid: (code) => `Invalid code "${code}": use 1 to 6 uppercase letters or digits (e.g. TP).`,
      customCodeDuplicate: (code) => `The code "${code}" is already used by another document in the manifest.`,
      customFieldsOnlyCustom: (type) => `"id" and "code" are only used with type: personalizado (here type: ${type}).`,
      manualFieldsOnlyManual: (type) => `"view" and "application" are only used on a user manual, not on "${type}".`
    },
    findings: {
      severities: {
        blocker: "Blocker",
        high: "High",
        medium: "Medium",
        low: "Low"
      },
      statuses: {
        open: "Open",
        fixed: "Fixed",
        accepted: "Accepted",
        rejected: "Rejected"
      },
      verifiedLabel: "Verified",
      validation: {
        yamlParseError: (msg, line) => line !== void 0 ? `YAML parse error (line ${line}): ${msg}` : `YAML parse error: ${msg}`,
        mustBeSequence: "findings.yaml must contain a YAML sequence of findings.",
        validationFailed: (details) => `Validation failed:
${details}`,
        invalidId: "id must match H-001 (H- followed by at least 3 digits).",
        duplicateId: (id, firstLine) => firstLine !== void 0 ? `Duplicate finding id "${id}" (first seen on line ${firstLine}).` : `Duplicate finding id "${id}".`,
        commitMustBeQuoted: 'Must be a quoted string (e.g. commit: "c31710a"). YAML parses unquoted numeric or scientific-notation SHAs as numbers.',
        fixRequiredWhenFixed: 'Findings with status "fixed" require a fix object.',
        fixCommitRequiredWhenFixed: 'Findings with status "fixed" require fix.commit.'
      }
    },
    results: {
      invalidSlug: (name) => `Invalid result name "${name}". Use a slug (lowercase letters, digits, and hyphens only, e.g. backend-unit).`,
      fileNotFound: (filePath) => `Results file not found: ${filePath}.`,
      unsupportedFormat: (filePath) => `Unrecognized test results format in ${filePath}. Supported formats: JUnit XML, Vitest JSON, Jest JSON, and Playwright JSON.`,
      gitRepoError: (repoDir, details) => `Could not read git state in ${repoDir}: ${details}`,
      invalidStoredFile: (filePath, details) => `Invalid stored result file (${filePath}): ${details}`,
      commitNotFound: (ref, repoDir) => `The commit given with --commit ("${ref}") does not exist in the repository (${repoDir}).`,
      explicitCommitNotice: (commit) => `Results attributed to commit ${commit} given with --commit (no uncommitted changes). Make sure the tests ran on that commit.`,
      imported: (name, format, outPath, { total, passed, failed, skipped }, commit, dirty) => `Imported "${name}" (${format}) -> ${outPath} (${total} total, ${passed} passed, ${failed} failed, ${skipped} skipped \xB7 commit ${commit}${dirty ? " \xB7 dirty" : ""})`,
      testUsage: "Usage: handover test <name> --report <file|dir|glob> [--allow-dirty] [--cwd <path>] [--dir docs/handover] -- <command...>",
      testCommandRequired: 'Missing test command. Put it after "--", for example: handover test api --report reports/junit.xml -- pnpm test',
      testReportRequired: "Missing --report <file>: the test command must write a JUnit/Vitest/Jest/Playwright report and its path is given here.",
      testDirtyTree: (files) => `The working tree has changes outside docs/handover${files.length > 0 ? `: ${files.join(", ")}` : ""}. Commit them so the tests are tied to a commit, or use --allow-dirty (the result will be marked dirty).`,
      testStaleReportsIgnored: (count, report) => `Ignored ${count} file(s) of ${report} older than this run (stale reports are not evidence of this run).`,
      testReportMissing: (report, exitCode, cwd) => `The command finished${exitCode === null ? "" : ` with exit code ${exitCode}`} without writing the report ${report}. Check that it writes the report at that path. --report is resolved relative to --cwd (or the repository root); here that is ${cwd}. If the report is written elsewhere, use --cwd <dir>.`,
      suiteErrorsWarning: (count) => `${count} test ${count === 1 ? "suite" : "suites"} could not run (load error, for example a missing module); counted as failures. Check the command output.`,
      testHeadChanged: (before, after) => `HEAD changed while the tests ran (${before} -> ${after}); the result is not recorded.`,
      testStarting: (command, cwd) => `Running tests: ${command} (in ${cwd})`,
      testNonZeroExit: (exitCode) => `The command exited with code ${exitCode}; the result was recorded anyway (failing tests are still results).`,
      testSpawnError: (details) => `Could not run the test command: ${details}`
    },
    dependencies: {
      invalidDataFile: (filePath, details) => `Invalid dependencies data file (${filePath}): ${details}`,
      invalidNotesFile: (filePath, details) => `Invalid dependencies notes file (${filePath}): ${details}`,
      extracted: (outPath, { total, directProd, allProd, dev, noAssertion, skippedOptional }, commit, dirty) => {
        const skippedPart = skippedOptional ? `, ${skippedOptional} optional skipped` : "";
        return `Extracted dependencies -> ${outPath} (${directProd} direct prod, ${allProd} total prod, ${dev} dev, ${total} total, ${noAssertion} NOASSERTION${skippedPart} \xB7 commit ${commit}${dirty ? " \xB7 dirty" : ""})`;
      },
      exportedSpdx: (filePath) => `Exported SPDX 2.3 -> ${filePath}`,
      exportedCycloneDx: (filePath) => `Exported CycloneDX 1.5 -> ${filePath}`,
      nodeModulesMissingNotice: "Notice: node_modules not found; extracted graph with NOASSERTION licenses. Install dependencies first to read licenses.",
      excludedWorkspacesNotice: (workspaces) => `Notice: excluded workspaces: ${workspaces.join(", ")}.`,
      unknownLicensesNotice: (licenses) => `Notice: found non-standard SPDX license strings (kept as written): ${licenses.join(", ")}.`,
      sbomImported: (files, tools) => `SBOM imported: ${files.join(", ")}${tools.length > 0 ? ` (generated with ${tools.join("; ")})` : ""}.`,
      sbomNoGraphNotice: (files) => `Warning: ${files.join(", ")} has no dependency graph; every package was marked as direct. Regenerate it with a generator that includes it (CycloneDX "dependencies" or SPDX DEPENDS_ON relationships).`,
      sbomCommandFailed: (command, details) => `The SBOM command failed (${command}): ${details}`,
      sbomFileMissing: (file) => `SBOM ${file} (dependencies.sbom) does not exist. Generate it (dependencies.sbomCommand) or fix the path.`,
      noSourceHint: "No Node lockfile or SBOM found. For other ecosystems (Gradle, Maven, Python, Go...) generate an SBOM and use `handover extract dependencies --from <file>` or set dependencies.sbom in handover.yaml."
    },
    schema: {
      dockerMissing: "Docker is not running. Start it, or set schema.urlEnv in handover.yaml to read an existing database.",
      psqlMissing: "psql was not found in PATH; it is required to read a database given with schema.urlEnv.",
      urlEnvMissing: (name) => `The environment variable ${name} (schema.urlEnv) is not set.`,
      urlInvalid: (name) => `The environment variable ${name} does not hold a valid connection URL.`,
      containerFailed: (name, details) => `Could not start the temporary database (${name}): ${details}`,
      engineUrlRequired: "schema.engine: url requires schema.urlEnv (the environment variable holding the database URL).",
      pgliteFailed: (details) => `Could not start the embedded temporary database (PGlite): ${details}
You can use schema.engine: docker or schema.urlEnv in handover.yaml.`,
      pgliteMigrateHint: "If the project uses extensions PGlite does not support (e.g. PostGIS) or features only a full Postgres has, set schema.engine: docker or schema.urlEnv in handover.yaml.",
      migrateRequired: "Set schema.migrate in handover.yaml (the project migration command) or schema.urlEnv to read an existing database.",
      migrating: (command) => `Applying migrations on a temporary database: ${command}`,
      migrateFailed: (command, code, tail) => `Migrations failed ("${command}", exit ${code}):
${tail}`,
      introspectionFailed: "Could not read the database catalog (invalid psql output).",
      sqliteSourceRequired: "schema.engine: sqlite requires exactly one of: schema.database (a .db file), schema.sql (SQL files or globs) or schema.room (an Android module using Room).",
      sqliteUnavailable: (v) => `schema.engine: sqlite uses the built-in node:sqlite module, which needs Node.js 22.13 or later (this is ${v}). On Node 22.5 to 22.12 run with NODE_OPTIONS=--experimental-sqlite.`,
      sqliteFileMissing: (file) => `The SQLite file "${file}" does not exist (schema.database, path relative to the repository).`,
      sqliteOpenFailed: (file, details) => `Could not read the SQLite database "${file}": ${details}`,
      sqlNoFiles: (patterns) => `No file matches schema.sql (${patterns.join(", ")}); paths are relative to the repository.`,
      sqlFailed: (file, details) => `The SQL file ${file} failed to apply in SQLite: ${details}`,
      roomDirMissing: (dir) => `The Room module directory "${dir}" does not exist (schema.room, path relative to the repository).`,
      roomNoSchema: (dir) => `No Room schema found in "${dir}": neither exported JSON (schemas/<Database>/<version>.json) nor a generated *_Impl class under build/generated/ksp|kapt. Build the module first (for example ./gradlew :app:kspDebugKotlin), or enable exportSchema with room.schemaLocation.`,
      roomJsonInvalid: (file, details) => `The exported Room schema (${file}) is invalid: ${details}`,
      roomImplStale: (files, commitDate) => `Room WARNING: the generated class (${files.join(", ")}) is older than the delivery commit (${commitDate}); it may not reflect the current schema. Rebuild the module (for example ./gradlew :app:kspDebugKotlin) before extracting.`,
      roomImplNote: (files) => `Room: no exported JSON; reading the schema from the generated class (${files.join(", ")}). It needs a prior build and may be out of date with the code.`,
      roomStatementSkipped: (statement, details) => `Room: a statement was skipped (${statement}...): ${details}`,
      mysqlSourceRequired: "schema.engine: mysql requires schema.urlEnv (an existing database) or schema.migrate (applied in a temporary mysql container).",
      mysqlConnectFailed: (details) => `Could not connect to or read the MySQL database: ${details}`,
      configMissing: 'The schema section is missing in handover.yaml (engine, migrate or urlEnv). Example:\n  schema:\n    migrate: "<your migration command>"\n    env:\n      DATABASE_URL: "{url}"',
      invalidDataFile: (filePath, details) => `Invalid schema data file (${filePath}): ${details}`,
      invalidNotesFile: (filePath, details) => `Invalid schema notes file (${filePath}): ${details}`,
      extracted: (outPath, tables, columns, functions, commit, dirty) => `Extracted schema -> ${outPath} (${tables} tables, ${columns} columns, ${functions} functions \xB7 commit ${commit}${dirty ? " \xB7 uncommitted changes" : ""})`
    },
    api: {
      configMissing: "The api section is missing in handover.yaml (openapi: a repository file or the URL of the running app). Example:\n  api:\n    openapi: openapi.yaml",
      fileMissing: (location) => `OpenAPI document "${location}" does not exist (path relative to the repository).`,
      fetchFailed: (location, details) => `Could not download the OpenAPI from ${location}: ${details}. Is the application running?`,
      notOpenApi: (location) => `"${location}" is not a valid OpenAPI document (openapi/swagger or paths missing).`,
      invalidDataFile: (filePath, details) => `Invalid API data file (${filePath}): ${details}`,
      invalidNotesFile: (filePath, details) => `Invalid API notes file (${filePath}): ${details}`,
      skippedExternalRefs: (paths) => `Notice: skipped ${paths.length} path(s) with external or unresolved $ref: ${paths.join(", ")}.`,
      extracted: (outPath, operations, tags, commit, dirty) => `Extracted API -> ${outPath} (${operations} operations in ${tags} tags \xB7 commit ${commit}${dirty ? " \xB7 uncommitted changes" : ""})`
    },
    blocks: {
      agreements: {
        caption: "Agreed handling of the observations",
        headers: ["ID", "Observation", "Agreed handling", "Responsible", "Target date"],
        accepted: "Delivered as is, as a known limitation",
        fix: "Will be fixed",
        none: "No open observations.",
        pending: "Pending",
        toAgree: "To be agreed",
        undecidedQuestion: "Which open findings will be fixed, by whom and by when?",
        deadlineQuestion: "By when will the pending findings be fixed?",
        provider: "Provider team"
      },
      manuals: {
        none: "For questions about using the system, ask the contacts below.",
        one: (title, code, version) => `The complete step by step, with what to do if something fails, is in the ${title} (${code}, version ${version}).`,
        several: "The complete step by step, with what to do if something fails, is in the manual of the application you use.",
        caption: "User manuals",
        headers: ["Code", "Document", "Version"]
      },
      captions: {
        deliverables: "Deliverables",
        documents: "Related documents",
        findingsAll: "Findings",
        findingsOpen: "Open findings",
        findingsFixed: "Fixed findings",
        tests: "Test results",
        contacts: "Contacts",
        environments: "Environments",
        parties: "Parties and signatures",
        depsSummary: "Dependencies summary by license",
        depsSummaryExcluded: (excluded) => `Dependencies summary by license (excluded: ${excluded.join(", ")})`,
        depsDirect: "Direct dependencies",
        depsByLicense: (licenses) => `Dependencies with license: ${licenses}`
      },
      headers: {
        deliverables: ["#", "Code", "Deliverable", "Detail / Version"],
        documents: ["Code", "Document", "Version", "Status"],
        findings: ["ID", "Description", "Severity", "Status", "Fix"],
        tests: ["Suite", "Total", "Passed", "Failed", "Skipped", "Commit", "Date"],
        testsWithFiles: ["Suite", "Files", "Total", "Passed", "Failed", "Skipped", "Commit", "Date"],
        contacts: ["Role", "Name", "Phone", "Email"],
        environments: ["Environment", "URL", "Notes"],
        parties: ["Party", "Role", "Name", "Signature", "Date"],
        depsSummary: ["License", "Direct", "Total"],
        depsDirect: ["Package", "Version", "License", "Workspaces", "Purpose"],
        depsByLicense: ["Package", "Version", "License", "Kind", "Workspaces", "Justification"]
      },
      plan: {
        destination: "Delivery destination",
        temporary: "Temporary environment",
        scope: "Scope of the handover",
        accounts: "Accounts, external services and costs",
        support: "Warranty and support terms",
        channels: "Support channels",
        where: "Place and dates of acceptance testing",
        testers: "Acceptance testing participants",
        pair: ["Item", "Detail"],
        accountHeaders: ["Service", "Account owner", "Paid by"],
        testerHeaders: ["Participation", "Name", "Role tested"],
        labels: {
          destination: "Where it will be used",
          service: "Cloud service",
          system: "Operating system",
          domain: "Domain or address",
          https: "HTTPS",
          operator: "Operated by",
          distribution: "Mobile app distribution",
          platform: "Platform",
          url: "Address",
          until: "Available until",
          moveData: "Its data",
          scope: "Handed over",
          duration: "Warranty",
          start: "Runs from",
          covered: "Covers",
          excluded: "Does not cover",
          contact: "Support contact",
          hours: "Hours",
          response: "Response time",
          where: "Place or environment",
          from: "From",
          to: "To"
        },
        noTemporary: "There is no temporary environment",
        moveData: { yes: "Moved to the final environment", no: "Not moved" },
        noAccounts: "No third-party accounts are needed",
        coordination: "Coordination and sign-off",
        tester: "Tester",
        support_: "Technical support",
        supportRole: "Questions and recording of observations",
        temporaryNote: "Temporary environment",
        workaround: (text3) => `Workaround: ${text3}`
      },
      depsTotalLabel: "Total",
      depsSkippedOptionalFootnote: (count) => `Note: ${count} optional package(s) not installed on this platform were omitted (e.g., binaries for another OS or architecture).`,
      depsKindDirectProd: "Direct (prod)",
      depsKindTransitiveProd: "Transitive (prod)",
      depsKindDirectDev: "Direct (dev)",
      emptyBlock: "No entries",
      depsKindTransitiveDev: "Transitive (dev)",
      acceptance: {
        logCaption: "Execution log of the test cases",
        logHeaders: ["Case", "Actual result", "Status", "Tester and date", "Evidence or observation"],
        checks: { pass: "Accepted", fail: "Not accepted", na: "Not applicable" },
        obsCaption: "Register of non-conformities and observations",
        obsHeaders: ["Obs. ID", "PA case", "Description and evidence", "Severity", "Agreed action and deadline", "Status"],
        severities: { critical: "Critical", medium: "Medium", low: "Low" },
        statuses: { open: "Open", resolved: "Resolved" },
        findingRef: (id) => `Finding ${id}`,
        summaryCaption: "Acceptance results summary",
        summaryHeaders: ["Item", "Cases"],
        summaryRows: {
          total: "Total cases",
          critical: "Critical cases",
          pass: "Accepted",
          fail: "Not accepted",
          na: "Not applicable",
          pending: "Not executed"
        },
        traceCaption: "Traceability matrix",
        traceHeaders: ["Feature", "Cases", "Manual section", "Result", "Findings"],
        traceManualMissing: "[to confirm]",
        traceResult: ({ total, pass, fail, na, pending }) => {
          if (total === 0 || pending === total) return "Not executed";
          const base = `${pass} of ${total} passed`;
          const extras = [];
          if (fail > 0) extras.push(`${fail} failed`);
          if (na > 0) extras.push(`${na} N/A`);
          return extras.length > 0 ? `${base} (${extras.join(", ")})` : base;
        }
      },
      defaultClientRole: "Client representative",
      taxIdLabel: "Tax ID",
      defaultProviderRole: "Provider",
      errors: {
        unknownBlock: (raw) => `Unknown block: "${raw}". Valid blocks: [[DELIVERABLES]], [[DOCUMENTS]], [[FINDINGS]], [[TESTS]], [[CONTACTS]], [[ENVIRONMENTS]], [[PARTIES]], [[DEPENDENCIES]], [[DESTINATION]], [[TEMPORARY_ENVIRONMENT]], [[HANDOVER_SCOPE]], [[ACCOUNTS]], [[SUPPORT]], [[ACCEPTANCE_PLAN]], [[FINDING_AGREEMENTS]].`,
        unexpectedArgs: (name, args) => `Block [[${name}]] does not accept arguments (got "${args}").`,
        invalidFilterArg: (raw) => `Invalid argument in "${raw}". Use status=open|fixed|all.`,
        invalidDepsArg: (raw) => `Invalid argument in "${raw}". Use summary, direct, or licenses=A,B (optional: dev=yes).`,
        missingDepsData: 'data/dependencies.json does not exist. Run "handover extract dependencies" before building this block.',
        invalidSchemaArg: (raw) => `Invalid argument in "${raw}". Use summary, tables, table=<name>, functions, relations or diagram.`,
        unknownSchemaTable: (table) => `Table "${table}" does not exist in data/schema.json.`,
        ambiguousSchemaTable: (table) => `Table name "${table}" is ambiguous (exists in multiple schemas). Use <schema>.${table}.`,
        invalidApiArg: (raw) => `Invalid argument in "${raw}". Use summary or tag=<name>, or the block without arguments.`,
        unknownApiTag: (tag) => `Tag "${tag}" has no operations in data/api.json.`
      },
      schema: {
        summaryCaption: "Schema summary",
        pgliteNote: (v) => `The schema was extracted with PGlite (embedded PostgreSQL, version ${v}), not with the production server: the real server version may differ. You can declare it with schema.serverVersion in handover.yaml.`,
        summaryHeaders: ["Item", "Count"],
        summaryRows: {
          tables: "Tables",
          columns: "Columns",
          foreignKeys: "Foreign keys",
          checks: "CHECK constraints",
          indexes: "Indexes",
          triggers: "Triggers",
          functions: "Functions"
        },
        columnsCaption: (table) => `Columns of ${table}`,
        columnsHeaders: ["Column", "Type", "Null", "Default", "Description"],
        yes: "Yes",
        no: "No",
        noDescription: "No description",
        functionsCaption: "Database functions",
        functionsHeaders: ["Function", "Arguments", "Returns", "Language", "Description"],
        relationsCaption: "Relationships between tables (foreign keys)",
        relationsHeaders: ["Table", "Columns", "References", "Constraint"]
      },
      api: {
        summaryCaption: "API summary",
        summaryHeaders: ["Area", "Endpoints"],
        total: "Total",
        tagCaption: (tag) => `Endpoints: ${tag}`,
        headers: ["Method", "Path", "Access", "Description"],
        public: "Public",
        authenticated: "Signed in",
        noSummary: "No description",
        untagged: "No area",
        deprecated: "(deprecated)"
      }
    },
    check: {
      summary: (errors, warnings) => `${errors} errors, ${warnings} warnings`,
      briefTotal: (errors, warnings) => `Total: ${errors} errors, ${warnings} warnings`,
      clean: "Package consistent: 0 errors, 0 warnings",
      sourceCommitMissingConfig: "Missing delivery.source.commit in handover.yaml. Set delivery.source.repo and delivery.source.commit (quoted).",
      sourceRepoNotGit: (repoDir) => `Path delivery.source.repo (${repoDir}) is not a valid git repository. Check delivery.source.repo in handover.yaml.`,
      sourceCommitUnset: 'The delivered commit is not set yet: when closing, with the code committed, use "handover set-commit".',
      sourceCommitNotFound: (commit, repoDir) => `Delivered commit "${commit}" does not exist in repository (${repoDir}). Check delivery.source.commit in handover.yaml.`,
      sourceHeadDiffers: (headShort, deliveredShort) => `HEAD (${headShort}) differs from delivered commit (${deliveredShort}). Check out the delivered commit or, if HEAD is the one to deliver, update delivery.source.commit with "handover set-commit".`,
      resultInvalid: (details) => `Invalid test result file: ${details}. Re-import it with "handover results import".`,
      resultCommitMismatch: (name, resultShort, deliveredShort) => `Result "${name}" was recorded at commit ${resultShort}, which differs from delivered commit (${deliveredShort}). Re-import it from the delivered commit with "handover results import ${name} <file>".`,
      resultDirty: (name, dirtyFiles) => {
        const filesPart = dirtyFiles && dirtyFiles.length > 0 ? `: ${dirtyFiles.join(", ")}` : "";
        return `Result "${name}" was imported with uncommitted changes (dirty=true)${filesPart}. Commit changes, re-run tests, and re-import with "handover results import ${name} <file>".`;
      },
      resultUnverifiedProvenance: (name) => `Result "${name}" was imported by hand (runner: import), so its provenance is unverified. For the final delivery run it with "handover test ${name} --report <file> -- <command>".`,
      dataInvalid: (relFile, details, extractor) => `Invalid data file (${relFile}): ${details}. Re-run "handover extract ${extractor}".`,
      dataCommitMismatch: (relFile, dataShort, deliveredShort, extractor) => `File "${relFile}" was extracted at commit ${dataShort}, which differs from delivered commit (${deliveredShort}). Re-extract it from the delivered commit with "handover extract ${extractor}".`,
      dataDirty: (relFile, extractor, dirtyFiles) => {
        const filesPart = dirtyFiles && dirtyFiles.length > 0 ? `: ${dirtyFiles.join(", ")}` : "";
        return `File "${relFile}" was extracted with uncommitted changes (dirty=true)${filesPart}. Commit changes and re-run "handover extract ${extractor}".`;
      },
      depsNotesInvalid: (details) => `Invalid docs/handover/notes/dependencies.yaml file: ${details}.`,
      depsMissingPurpose: (pkgName, version) => `Direct production dependency "${pkgName}" (${version}) is missing a purpose in docs/handover/notes/dependencies.yaml.`,
      depsAttentionLicense: (pkgName, version, license) => `Dependency "${pkgName}" (${version}) uses attention license "${license}" without justification in docs/handover/notes/dependencies.yaml.`,
      depsNoAssertion: (workspace, count, vendors, fromSbom) => {
        const who = vendors.length === 1 ? vendors[0].vendor : vendors.length === 2 ? `${vendors[0].vendor} and ${vendors[1].vendor}` : `${vendors.length} vendors`;
        const subject = `${count} ${count === 1 ? "dependency" : "dependencies"} from ${who}: the license could not be read`;
        const where = workspace === "." ? "" : ` in "${workspace}"`;
        const keys = vendors.slice(0, 3).map((v) => `"${v.pattern}"`).join(", ");
        return `${subject}${where}. ${fromSbom ? "The SBOM generator could not read it. " : "Install the dependencies (pnpm install / npm ci / yarn install) and re-run handover sync; if it stays: "}Find it at the official source and record it once in notes/dependencies.yaml, under licenses, with the key ${keys} and its source: { license, source }.`;
      },
      schemaUndescribed: (table, count, columns) => `Table "${table}" has ${count} column(s) without a description: ${columns.slice(0, 5).join(", ")}${columns.length > 5 ? "\u2026" : ""}. Describe them in docs/handover/notes/schema.yaml or list them in undocumented.`,
      apiMissing: 'A document uses [[ENDPOINTS]] but data/api.json does not exist. Run "handover extract api".',
      apiNoSummary: (count, keys) => `${count} API operation(s) without a description: ${keys.slice(0, 5).join(", ")}${keys.length > 5 ? "\u2026" : ""}. Add a summary in the OpenAPI or in docs/handover/notes/api.yaml.`,
      apiNoteStale: (key) => `docs/handover/notes/api.yaml describes operation "${key}", which does not exist in the extracted API: the note is stale.`,
      schemaMissing: 'A document uses [[SCHEMA]] but data/schema.json does not exist. Run "handover extract schema".',
      depsInstallHint: "More than half of the production dependencies have an undetermined license (NOASSERTION): install the dependencies (pnpm install / npm ci / yarn install) before handover sync to read the licenses.",
      moreIssues: (count) => `\u2026 and ${count} more (use --verbose)`,
      codeCounts: (counts) => `By code: ${counts}`,
      fixHints: {
        commitOutside: "commit the changes outside docs/handover and run handover sync again",
        resultCommitOutside: (name) => `commit the changes outside docs/handover, re-run the tests and re-import: handover results import ${name ?? "<name>"} <file>`,
        schemaMissing: "handover sync (needs Docker or schema.urlEnv); if the database is not part of the delivery, remove the [[SCHEMA]] blocks",
        resultsImport: (name) => `handover results import ${name ?? "<name>"} <file>`
      },
      schemaNoteUnknownTable: (table) => `docs/handover/notes/schema.yaml describes table "${table}", which does not exist in the extracted schema: the note is stale.`,
      schemaNoteAmbiguousTable: (table) => `docs/handover/notes/schema.yaml uses ambiguous table name "${table}" (exists in multiple schemas). Use <schema>.${table}.`,
      schemaNoteUnknownColumn: (table, column) => `docs/handover/notes/schema.yaml describes column "${table}.${column}", which does not exist in the extracted schema: the note is stale.`,
      findingFixCommitMissing: (id) => `Finding ${id} has status "fixed" but is missing fix.commit. Add fix.commit (quoted) in findings.yaml.`,
      findingFixCommitUnknown: (id, commit, repoDir) => `Finding ${id} references unknown commit "${commit}" in ${repoDir}. Fix fix.commit in findings.yaml.`,
      findingFixNotInDelivery: (id, fixCommit, deliveredShort) => `Finding ${id} has fix.commit "${fixCommit}" which is not an ancestor of delivered commit (${deliveredShort}): the fix is not in the delivered version. Merge the fix or update delivery.source.commit.`,
      findingWithoutAgreement: (ids) => `The agreed handling table of the certificate does not say what happens with ${ids.join(", ")}, still open in findings.yaml. Add the handling, owner and date.`,
      planUndecided: (part, documents) => `Undecided: ${part}. It is printed as a question in ${documents.join(", ")}. Decide it in "Decisiones" of handover ui (delivery.plan in handover.yaml).`,
      deliveryUndecided: (name, key) => `${name} (delivery.${key}) is undecided: a document cites it and it is neither written nor declared as not applying.`,
      copyOutdated: (document, copies) => `"${document}" holds an outdated copy of screenshots of another document (${copies}). Point the figure at the original and delete the copy.`,
      findingNotCited: (id, document) => `Finding ${id} says it affects "${document}", and that document does not cite it.`,
      agreementPending: (undecided, undated, documents) => `Open findings without agreed handling: ${undecided}; decided without a target date: ${undated}. Printed as a question in ${documents}. Decide it in "Findings" of handover ui.`,
      deliveryMissing: (data, documents) => `${data} delivery data not filled in, cited in ${documents} ${documents === 1 ? "document" : "documents"}. Fill them in handover.yaml or in "Delivery data" (use --verbose to see them).`,
      blockerFindingOpen: (id, title) => `Open blocker finding: ${id} \u2014 "${title}". Resolve it and update its status and fix.commit in findings.yaml.`,
      docDirMissing: (type, relDir) => `Document directory for "${type}" is missing (${relDir}). Run "handover new ${type}" or remove it from handover.yaml.`,
      pdfMissing: (type, pdfFile) => `The PDF for document "${type}" is missing (${pdfFile}). Run "handover build ${type}"; if no PDF engine is available, install LibreOffice or Word, or set pdf.engine: docker in handover.yaml (or pdf.engine: none if the delivery has no PDF).`,
      pdfStale: (type, pdfFile, docxFile) => `PDF "${pdfFile}" of ${type} is older than "${docxFile}". Rebuild it.`,
      readingTestMissing: (type) => `Missing 5-second reading test record for ${type} (create prueba-lectura.yaml after testing the drawings with a fresh reader).`,
      readingTestStale: (type, flowFile) => `Drawing "${flowFile}" of ${type} changed after the last reading test (prueba-lectura.yaml). Re-run the test and update the record. Then run "handover stamp ${type}".`,
      readingTestInvalid: (type, file, problem) => `The record ${file} of ${type} cannot be read: ${problem === "yaml" ? "it is not valid YAML" : 'it must be a map of keys (and so must "huella", when present)'}. Fix it.`,
      completenessInvalid: (type, file, problem) => `The record ${file} of ${type} is not usable: ${problem === "yaml" ? "it is not valid YAML" : problem === "shape" ? 'it must be a map of keys (and so must "huella", when present)' : '"cubierto" (or "covered") with the list of what was audited is missing'}. Fix it (handover guide completeness).`,
      completenessMissing: (type) => `Missing independent completeness audit for ${type} (create completitud.yaml after auditing against the code; see "handover guide completeness").`,
      completenessStale: (type, newerFile) => `File "${newerFile}" of ${type} changed after the last completeness audit (completitud.yaml). Re-run the audit, update the record and run "handover stamp ${type}".`,
      completenessGap: (type, item) => `Unresolved gap in completeness audit of ${type}: ${item}.`,
      docNotBuilt: (type, outFile) => `Document "${type}" has never been built (${outFile}). Run "handover build ${type}".`,
      docStale: (type, outFile, newerSource) => `Document "${type}" is stale (${outFile} is older than ${newerSource}). Run "handover build ${type}".`,
      manifestPlaceholder: (fieldPath2, placeholder) => `Unfilled placeholder in ${fieldPath2}: "${placeholder}". Replace it with the real value in handover.yaml.`,
      unknownFindingRef: (id) => `Unknown finding reference "${id}". Add it to findings.yaml or fix the ID in the text.`,
      findingsMissing: "The document uses [[HALLAZGOS]] and there is no findings.yaml, so it will say there are no findings. Create it (handover guide findings); if there really are none, make it contain [].",
      unwritten: (count) => `unwritten: ${count} template placeholders.`,
      unwrittenDocs: (count) => count === 1 ? "1 unwritten document." : `${count} unwritten documents.`,
      reviewOpen: (count) => count === 1 ? "1 open response in review.yaml not yet applied." : `${count} open responses in review.yaml not yet applied.`,
      reviewInvalid: (details) => `Invalid review.yaml: ${details}`,
      acceptanceInvalid: (details) => `Invalid acceptance.yaml: ${details}`,
      acceptanceUnknownCase: (id, where) => `acceptance.yaml mentions case "${id}" (${where}), which is not in section 5 of the acceptance tests document. Fix the identifier or add the case to the document.`,
      acceptancePending: (pending, total) => pending === 1 ? `1 of ${total} acceptance cases has no result recorded in acceptance.yaml.` : `${pending} of ${total} acceptance cases have no result recorded in acceptance.yaml.`,
      acceptanceCriticalFailed: (ids) => `Critical acceptance cases not accepted: ${ids.join(", ")}. Fix the system and repeat the test before the final delivery.`,
      acceptanceCriticalObservation: (ids) => `Open critical acceptance observations: ${ids.join(", ")}. Close them (status resolved) before the final delivery.`,
      traceCaseMissing: (featureId, caseId) => `Feature ${featureId} lists case "${caseId}", which does not exist in section 5 of the acceptance tests document.`,
      traceCaseOrphan: (caseId) => `Case "${caseId}" in section 5 is not listed by any CP-xx feature in section 4.`,
      traceInconsistent: (caseId, featureId) => `Case "${caseId}" references ${featureId} in Traceability, but ${featureId} does not list "${caseId}" back in section 4.`,
      traceFeatureUntested: (featureId) => `Feature ${featureId} has no test cases linked in section 4.`,
      traceManualExcluded: (key) => `Traceability cites the user manual, which is out of the delivery. Bring it back with "handover include ${key}" or remove those citations from the cases.`,
      traceManualRefMissing: (ref, where) => `Manual reference "${ref}" (${where}) does not match any heading in manual-usuario.`
    },
    layout: {
      pageLabel: (n) => `page ${n}`,
      sectionLabel: (sec) => `section ${sec}`,
      docLabel: "document",
      tableWord: "Table",
      imageWord: "image",
      wideTable: "table wider than text area",
      wideTableDetail: (table, w, tw) => `${table}: ${w} cm > ${tw} cm`,
      cellOverflow: "cell with long unbreakable token",
      cellOverflowDetail: (table, token, cw, count) => count > 1 ? `${table}: "${token}" in ${cw} cm col. (+${count - 1} more)` : `${table}: "${token}" in ${cw} cm col.`,
      imageOverflow: "image exceeds text area",
      imageOverflowDetail: (img, w, h, tw, th) => `${img}: ${w}\xD7${h} cm > ${tw}\xD7${th} cm`,
      imageSmall: "very small image (< 4 cm wide)",
      imageSmallDetail: (img, w) => `${img}: ${w} cm wide`,
      orphanHeading: "orphan heading at bottom of page",
      sparsePage: "almost empty page (< 15% lines)",
      sparsePageDetail: (lines, refLines, pct) => `${lines}/${refLines} lines (~${pct}%)`,
      longTable: "long table split across multiple pages",
      longTableDetail: (table, start, end, span) => `${table}, pp. ${start}\u2013${end} (${span} pp.)`,
      skippedPrefix: (reason) => `skipped: ${reason}`,
      skippedNoDocx: "generated .docx not found (run handover build)",
      skippedNoPdf: "no PDF found: skipping orphan heading, sparse page, and split table checks",
      skippedNoPdftotext: "pdftotext not found on PATH: skipping orphan heading, sparse page, and split table checks",
      skippedPdfExtractFailed: "failed to extract PDF text with pdftotext: skipping orphan heading, sparse page, and split table checks",
      noAlerts: "no alerts in executed checks",
      reminder: "Note: --layout only points to pages and places to review; it does not approve layout. Visually inspect the flagged pages, the cover, and the table of contents."
    },
    lint: {
      procedureBlocks: {
        who: { label: "Who", keywords: ["who"] },
        before: { label: "Before you start", keywords: ["before you start"] },
        steps: { label: "Steps", keywords: ["steps"] },
        result: { label: "Result", keywords: ["result"] },
        onError: { label: "If something goes wrong", keywords: ["if something goes wrong"] }
      },
      mandatoryChapters: [
        { id: "introduction", label: "Introduction", keywords: ["introduction"] },
        { id: "overview", label: "Overview", keywords: ["overview"] },
        { id: "common-tasks", label: "Common tasks", keywords: ["common tasks"] },
        {
          id: "role-guide",
          label: "Guide by role",
          keywords: ["guide by role", "role guide", "by role"],
          requiresMultipleRoles: true
        },
        {
          id: "permissions",
          label: "Role permissions",
          keywords: ["permissions"],
          requiresMultipleRoles: true
        },
        {
          id: "troubleshooting",
          label: "Troubleshooting and system messages",
          keywords: ["troubleshooting", "common problems", "system messages"]
        },
        { id: "support", label: "Technical support", keywords: ["support"] },
        { id: "glossary", label: "Glossary", keywords: ["glossary"] },
        {
          id: "version-history",
          label: "Version history",
          keywords: ["version history", "revision history", "changelog"]
        }
      ],
      crossRefKeywords: ["table", "figure", "section", "chapter"],
      messages: {
        invalidConfig: (details) => `Invalid configuration: ${details}`,
        missingImage: (imgPath) => `Referenced image does not exist: "${imgPath}". Check the path or run "handover recapture".`,
        diagramTooDense: (file, kind, count, max) => `Diagram ${file} has ${count} ${kind === "er" ? "entities" : "nodes"} (recommended maximum ${max}): it is unreadable on portrait A4. Split it into several diagrams (aim for 5 to 6 nodes, never more than ${max}).`,
        flowWithoutText: (file) => `Flow ${file} has no written steps in the same section: add "[[FLOW ${file}]]" or the procedure with those steps.`,
        imageOutsidePackage: (file) => `The image "${file}" is outside the handover package. Copy it into assets/ or use the one of another document of the package.`,
        flowMarkOutdated: (capture) => `The mark of "${capture}" belongs to another image and is not drawn: take it again with "handover recapture".`,
        missingLogo: (logoPath, configFile = "handover.config.yaml") => `Configured logo does not exist: "${logoPath}". Check brand.logo in ${configFile}.`,
        tableMissingCaption: () => 'Table is missing a caption. Add "Table: <title>" on the line immediately above it.',
        procedureMissingBlocks: (heading, missing) => `Procedure "${heading}" is missing required blocks: ${missing.join(", ")}.`,
        orphanImage: (filename) => `Orphan image in assets/: "${filename}" is not referenced in the document.`,
        imageMissingRecipe: (imgPath) => `Image "${imgPath}" has no capture recipe in captures/ and is not listed in captures/static.txt.`,
        invalidCaptureRecipe: (error) => `Could not load capture recipes from captures/: ${error}`,
        unresolvedMarker: (marker) => `Marker that does not say what is missing: "${marker}". Resolve it with the fact, a concrete question or what is left to verify (handover guide markers).`,
        brokenAnchor: (anchor2) => `The link to "#${anchor2}" leads to no section of this document. Fix the anchor or, if it is in another document, use {{ref:<type>#${anchor2}}}.`,
        openQuestion: (question) => `Unanswered question: "${question}". Resolve it with the person's answer.`,
        pendingVerification: (missing) => `Not verified yet: "${missing}". Resolve it by checking it, or state it as a limitation.`,
        notApplicable: "Not applicable",
        citesExcludedDoc: (varPath, docType) => `"{{${varPath}}}": cites document ${docType}, which is out of the delivery. Bring it back with "handover include ${docType}" or remove the reference.`,
        unresolvedRef: (ref, reason, docKey, anchor2) => reason === "excluded" ? `"{{${ref}}}": cites document ${docKey}, which is out of the delivery. Bring it back with "handover include ${docKey}" or remove the reference.` : reason === "doc" ? `"{{${ref}}}": document "${docKey}" does not exist in the package.` : reason === "anchor" ? `"{{${ref}}}": document "${docKey}" has no heading with anchor "#${anchor2}". Use the format {{ref:document#anchor}}.` : `"{{${ref}}}": heading "#${anchor2}" of "${docKey}" is not numbered (use numbered headings such as "2.3 Title").`,
        refText: (number, title) => `section ${number} of ${title}`,
        unresolvedVariable: (varPath) => `Unknown or empty variable: "{{${varPath}}}". Check handover.yaml.`,
        unresolvedVariableMissingDoc: (varPath, docType) => `"{{${varPath}}}": document "${docType}" is not in the package. Add it with "handover new ${docType}" or remove the reference.`,
        multilineVariableValue: (varPath) => `Variable "{{${varPath}}}" contains line breaks and cannot be used inline.`,
        variableInCode: (varPath) => `Variable "{{${varPath}}}" is inside an inline code span and will be kept verbatim. Remove the backticks or use a code block marked "vars" (\`\`\`text vars) to resolve it; escape it as "\\{{${varPath}}}" (shown as "{{") if the literal is intentional.`,
        templatePlaceholder: (placeholder) => `Unfilled template placeholder: "${placeholder}". Replace it with the real value before delivering the manual.`,
        groupedTemplatePlaceholders: (count, examples) => `${count} unfilled template placeholders (first ${examples.length}: ${examples.join(", ")}; use --verbose to see all).`,
        groupedUnresolvedMarkers: (count, examples) => `${count} markers that do not say what is missing (first ${examples.length}: ${examples.join(", ")}; use --verbose to see all). See handover guide markers.`,
        groupedOpenQuestions: (count, examples) => `${count} unanswered questions (first ${examples.length}: ${examples.join(", ")}; use --verbose to see all).`,
        groupedPendingVerifications: (count, examples) => `${count} steps left to verify (first ${examples.length}: ${examples.join(", ")}; use --verbose to see all).`,
        lineExample: (line, token) => line !== void 0 ? `line ${line} "${token}"` : `"${token}"`,
        brokenReferenceSection: (ref) => `Broken reference: "${ref}" does not match any numbered heading in the manual.`,
        brokenReferenceTable: (ref, total) => `Broken reference: "${ref}" is out of range (the manual has ${total} captioned table(s)).`,
        brokenReferenceFigure: (ref, total) => `Broken reference: "${ref}" is out of range (the manual has ${total} figure(s)).`,
        headingNumberingDuplicate: (num, firstLocation) => typeof firstLocation === "string" ? `Duplicate heading number: "${num}" already appeared at ${firstLocation}.` : `Duplicate heading number: "${num}" already appeared on line ${firstLocation}.`,
        headingNumberingSkipped: (num, expected) => `Non-consecutive heading number: found "${num}", expected "${expected}".`,
        headingNumberingParentMismatch: (num, expectedParent) => `Mismatched heading number: "${num}" does not match the current parent "${expectedParent}".`,
        missingMandatoryChapter: (chapterLabel) => `Missing mandatory chapter "${chapterLabel}".`
      }
    },
    manualView: {
      same: "The view did not change.",
      unreadable: "The capture recipes could not be read: check which screenshots must be retaken.",
      retake: (names, phone) => `Retake on a ${phone ? "phone" : "computer"} (handover recapture): ${names.join(", ")}.`,
      drop: (names, phone) => `These screenshots ask for a ${phone ? "computer" : "phone"} and no longer fit (remove device from their recipe, or the figure): ${names.join(", ")}.`,
      addPhone: "Add phone screenshots (device: 'movil') where the screen changes, and the section about using it on a phone.",
      removeSection: "Remove the section about using it on a phone and the texts about the phone.",
      nothing: "No screenshot with a web recipe to retake; check the text and the figures."
    },
    recapture: {
      invalidRecipe: (filePath, details, expectedShape) => `Invalid capture recipe "${filePath}":
${details}
Expected recipe shape: ${expectedShape}`,
      invalidAndroidRecipe: (filePath, details, expectedShape) => `Invalid Android capture recipe "${filePath}":
${details}
Expected Android recipe shape: ${expectedShape}`,
      invalidRecipeClipHint: "expected clip: { locator: string, padding?: number }",
      loginNoSession: (roleId) => `login did not produce a session for role "${roleId}": the app kept showing the login screen or stored no cookies/storage. Check the credentials and captures/_login.capture.mjs.`,
      roleMissingCredentialPair: (roleId, roleName, missingField) => `Role "${roleId}" (${roleName}) must define both "userEnv" and "passwordEnv" in app.roles (missing "${missingField}").`
    },
    stamp: {
      missingDocument: "Say which document: handover stamp <document>",
      noRecord: (type) => `${type} has no prueba-lectura.yaml or completitud.yaml: there is nothing to stamp.`,
      invalid: (file, detail) => `${file} is not a valid YAML record: ${detail}`,
      notAMap: 'it must be a map of keys (and so must "huella", when present)',
      recorded: (file, count) => `${file}: recorded the hash of ${count} file(s)`
    },
    skills: {
      usage: "Usage: handover skills install [--target <agents|claude|codex|antigravity|all|path>] [--local] [--force]",
      unknownSubcommand: (sub) => `Unknown skills subcommand: "${sub}".`,
      unknownTarget: (target, names) => `Unknown target: "${target}". Use ${names.join(", ")} or a path (for a folder here, ./${target}).`,
      sourceMissing: (dir) => `Skills folder not found: ${dir}`,
      installed: (count) => `Installed ${count} skills into:`,
      backedUp: (from, to) => `The previous folder ${from} was renamed to ${to}.`,
      skippedHeading: (count) => `Left ${count} item(s) untouched:`,
      reasons: {
        foreign: 'a skill handover did not install. Rename it, or use --force (yours is first kept in "skills.anterior", next to the skills folder).',
        link: "a symlink or junction. Remove the link to install there (--force does not replace links).",
        "not-folder": "not a folder. Move or delete it and install again."
      },
      nothingInstalled: "No skill was installed."
    },
    diagrams: {
      fileMissing: (file) => `File not found: ${file}`,
      drawioMissing: (name) => `Cannot render "${name}": draw.io desktop is not installed. Install it (https://github.com/jgraph/drawio-desktop/releases) or commit the rendered PNG ("${name}.png" and its ".png.json") from a machine that has it.`,
      chromiumMissing: (name) => `Cannot render "${name}": neither Playwright Chromium nor Chrome/Edge is installed. Install Chrome, run "npx playwright install chromium" or commit the rendered PNG from a machine that has it.`,
      renderFailed: (name, tool, detail) => `Could not render "${name}" with ${tool}:
${detail}`,
      staleUsed: (name, detail) => `Diagram "${name}" changed but could not be re-rendered; the previous image is used and may be out of date.
${detail}`,
      sourceMissing: (name) => `Diagram source "${name}" does not exist.`,
      invalidXml: (name, line, column, detail) => `Diagram "${name}" is not valid XML (line ${line}, column ${column}): ${detail}. No image was generated and the previous one is kept.`,
      blankImage: (name) => `Diagram "${name}" rendered essentially blank (nearly all pixels are the same colour): check its content. The previous image was not replaced.`,
      buildFailed: (count) => `Build aborted: ${count} diagram(s) without an image.`,
      rendered: (name) => `rendered  ${name}`,
      cached: (name) => `current   ${name}`,
      noDiagrams: "There are no diagrams (.mmd/.drawio/.flujo.yaml) in the package.",
      orphaned: (paths) => `Orphaned ER diagrams (no longer generated and not used by any document): ${paths.join(", ")}. Delete them or run "handover diagrams --prune".`,
      pruned: (count) => `Deleted ${count} orphaned diagram(s) (source, PNG and sidecar).`,
      summary: (rendered, cached, problems) => `Diagrams: ${rendered} rendered, ${cached} current, ${problems} with problems.`,
      checkStale: (name) => `Diagram "${name}" changed since its image was rendered: the image is out of date.`,
      checkMissing: (name) => `Diagram "${name}" has no rendered image (${name}.png).`,
      checkFix: "handover diagrams",
      doctorOk: (bin, origin) => `draw.io desktop available (${bin}${origin ? `; source: ${origin}` : ""})`,
      doctorMissing: "draw.io desktop not installed (only needed for .drawio diagrams; Mermaid does not need it). Install it or commit the rendered PNGs",
      erCaption: (title) => title ? `Entity-relationship diagram: ${title}` : "Entity-relationship diagram of the database",
      erAutoGrouped: (tables, groups) => `The schema has ${tables} tables and no groups are defined: they were grouped automatically by foreign keys into ${groups} diagram(s). Define groups in docs/handover/notes/schema.yaml for a business-meaningful grouping.`,
      erUnrelated: (tables) => `Tables with no relations to others (${tables.length}): ${tables.join(", ")}.`,
      erEmpty: "No extracted tables to build the entity-relationship diagram from."
    },
    plan: {
      internal: {
        partNames: { support: "Support" },
        destinations: { server: "Our own server with Docker", cloud: "Cloud service in our account", provider: "Operated by a provider" },
        questions: {
          "destination.type": "Where will the system be used: on our own server, on a cloud service, operated by a provider, on a single computer or as a mobile app?",
          "destination.service": "On which cloud service will the system be deployed?",
          "destination.operator": "Who will operate the system?"
        },
        notApplicable: "Not applicable",
        supportCaption: "Support"
      },
      partNames: { destination: "Destination", temporary: "Temporary environment", handover: "What is handed over", accounts: "Accounts and costs", support: "Warranty and support", acceptance: "Acceptance testing" },
      destinations: {
        server: "The client's own server with Docker",
        cloud: "Managed cloud in the client's account",
        provider: "Operated by the provider for the client",
        local: "Only a local computer",
        mobile: "Mobile app (store or APK)"
      },
      scopes: { source: "The source code", running: "The system installed and running", both: "The source code and the system installed and running" },
      questions: {
        "destination.type": "Where will the client use the system: own server, managed cloud, operated by the provider, one computer or a mobile app?",
        "destination.service": "Which cloud service of the client's account will run the system?",
        "destination.domain": "Which domain or address will the system be used at?",
        "destination.operator": "Who operates the system after delivery?",
        temporary: "Is there a temporary trial environment? Give the platform, the address and until when.",
        "temporary.url": "What is the address of the temporary environment?",
        "temporary.until": "Until what date will the temporary environment be available?",
        "temporary.moveData": "Must the data of the temporary environment be moved to the final one?",
        handover: "What is handed over: the source code, the running system, or both?",
        accounts: "Which external accounts and services are needed, who owns them and who pays?",
        "accounts.owner": "Who owns each account of the external services?",
        "accounts.payer": "Who pays each external service?",
        "support.duration": "How long is the warranty?",
        "support.start": "From when does the warranty run?",
        "support.covered": "What does the warranty cover?",
        "support.excluded": "What does the warranty not cover?",
        "support.contact": "Who is contacted for support? Give a name and an email or phone.",
        "support.hours": "What are the support hours?",
        "support.response": "What is the support response time?",
        "acceptance.testers": "Who will test the system before accepting it? Give the name and, if known, the role of each one.",
        "acceptance.where": "In which environment will acceptance testing take place?",
        "acceptance.from": "On what dates will acceptance testing take place?"
      },
      deliveryQuestions: {
        "client.taxId": "What is the client's tax id? If it does not apply, mark it so in the delivery data.",
        "client.address": "What is the client's legal address? If it does not apply, mark it so in the delivery data.",
        "client.representative.name": "Who signs for the client? If it does not apply, mark it so in the delivery data.",
        "client.representative.role": "What is the role of the person signing for the client? If it does not apply, mark it so in the delivery data.",
        "approver.name": "Who approves the documents? If it does not apply, mark it so in the delivery data.",
        "approver.role": "What is the role of the approver? If it does not apply, mark it so in the delivery data."
      },
      deliveryNames: {
        "client.taxId": "the client's tax id",
        "client.address": "the client's legal address",
        "client.representative.name": "the client's representative",
        "client.representative.role": "the representative's role",
        "approver.name": "the approver",
        "approver.role": "the approver's role"
      }
    },
    ui: {
      highFindings: { title: (n) => `${n} high ${n === 1 ? "finding" : "findings"} without a decision`, detail: "Decide what happens with each one before writing or delivering." },
      agreements: { title: (n) => `${n} ${n === 1 ? "finding" : "findings"} without handling or date for the certificate`, detail: "The certificate prints what will happen with each one and by when. Decide it in its card; the date may stay to be agreed." },
      depsWithoutPurpose: (n) => `${n} direct dependencies without a purpose in notes/dependencies.yaml`,
      notBuiltTitle: "Web interface not built",
      notBuiltBody: 'The dist/ui directory is not available yet. Run "pnpm build" to build the web interface and reload this URL.',
      started: (url) => `Web interface available at: ${url}`,
      stopHint: "Press Ctrl+C to stop the server.",
      reused: (url) => `The web interface of this package was already running: ${url}`,
      background: (url) => `Web interface available at: ${url}
It stays open in the background; close it with "handover ui --stop", or it closes after 4 hours without use.`,
      stopped: "Web interface stopped.",
      notRunning: "No web interface is running for this package.",
      stopFailed: "Could not stop the web interface.",
      startFailed: (cause) => `Could not start the web interface in the background: ${cause}`,
      invalidPort: (value) => `Invalid port "${value}". Use a number between 0 and 65535.`,
      unauthorized: 'Unauthorized session. Open the URL with the token printed by "handover ui".',
      invalidHost: "Host header not allowed.",
      invalidOrigin: "Origin header not allowed.",
      notFound: "Not found.",
      methodNotAllowed: "HTTP method not allowed.",
      invalidQuery: (detail) => `Invalid query parameters: ${detail}`,
      invalidJson: "Invalid JSON request body.",
      bodyTooLarge: "Request body is too large.",
      pathDenied: "File path denied.",
      fileNotFound: "File not found.",
      fileTooLarge: "File is too large to preview.",
      markerTitle: (marker) => `Unresolved marker: ${marker}`,
      docLine: (docTitle, line) => `${docTitle}, line ${line}`,
      lineOnly: (line) => `line ${line}`,
      groupedOccurrences: (count) => `${count} in this folio`,
      reviewConflict: "review.yaml changed since you read it. Reload and try again.",
      reviewNotFound: (id) => `Review item "${id}" was not found in review.yaml.`,
      reviewInvalidBody: (details) => `Invalid review payload: ${details}`,
      findingsConflict: "findings.yaml changed since you read it. Reload and try again.",
      findingsNotFound: (id) => `Finding "${id}" was not found in findings.yaml.`,
      findingsInvalidBody: (details) => `Invalid finding payload: ${details}`,
      acceptanceConflict: "acceptance.yaml changed since you read it. Reload and try again.",
      acceptanceCaseNotFound: (id) => `Case "${id}" is not in section 5 of the acceptance tests document.`,
      acceptanceObservationNotFound: (id) => `Observation "${id}" was not found in acceptance.yaml.`,
      acceptanceInvalidBody: (details) => `Invalid acceptance payload: ${details}`,
      acceptanceAlreadyPromoted: (id, finding) => `Observation ${id} was already registered as finding ${finding}.`,
      acceptancePromotedNote: (obsId, caseId, action) => `Observation ${obsId} of case ${caseId} of the acceptance tests.${action ? ` Agreed action: ${action}` : ""}`,
      notesConflict: (file) => `${file} changed since you read it. Reload and try again.`,
      notesInvalidBody: (details) => `Invalid notes payload: ${details}`,
      notesUnknownKey: (key) => `Key "${key}" does not exist in extracted data.`,
      documentNotFound: (type) => `Document "${type}" was not found in the package.`,
      actionBusy: "Another action is already running. Wait for it to finish.",
      actionInvalid: (detail) => `Action not allowed: ${detail}`,
      setupRequired: "There is no delivery package yet: create it first from the start screen.",
      decisionNeedsOpenFinding: "A decision needs a finding that exists and is still open. Reload the page.",
      plan: {
        title: "Delivery decisions",
        missing: (parts) => `Undecided: ${parts.join(", ")}`,
        conflict: "handover.yaml changed since you read it. Nothing was saved; review and save again.",
        invalid: (d) => `The decision was not saved (${d}).`,
        secret: "Not saved: a value looks like a password or a key. Write who holds it or how it is handed over, never the value.",
        badText: "Write the value as it is, on one line, with no markers such as <\u2026>, {{\u2026}} or [to be confirmed].",
        badDate: (v) => `"${v}" is not a valid date. Use year-month-day, for example 2026-03-05.`,
        contactName: "Write the name of the support contact to save their email or phone.",
        temporaryName: "Temporary environment",
        supportRole: "Support"
      },
      deliveryData: {
        title: "Delivery data",
        missing: (n) => n === 1 ? "1 value missing" : `${n} values missing`,
        other: (p) => `Missing delivery data: ${p}`,
        commit: "The delivered commit is not set yet",
        conflict: "handover.yaml changed since you read it. Nothing was saved; check and save again.",
        invalid: (d) => `Not saved: ${d}`,
        badDate: (v) => `"${v}" is not a valid date. Use year-month-day, for example 2026-03-05.`,
        required: (key) => `${key} is required: it cannot be marked as not applicable.`,
        badPrefix: "The prefix is 2 to 6 capital letters or digits.",
        badText: "Write the value itself, on one line, without markers such as <\u2026> or [por confirmar]."
      },
      activity: { findings: "findings", delivery: "delivery data", notes: "notes", results: "test results", acceptance: "acceptance", data: "extracted data", other: "other files" },
      setupExists: "The delivery package already exists.",
      setupInvalid: (field) => `Invalid value to create the package: ${field}`,
      setupBlocked: (path25) => `Cannot create the package: "${path25}" exists and is not a folder.`,
      actionMissingCli: 'Could not find dist/cli.js. Run "pnpm build" to build the CLI.',
      actionNotFound: "Action run not found.",
      reviewCli: {
        usage: 'Usage: handover review list [--open] [--json] [--dir docs/handover] | handover review resolve <id> --note "<what changed>" [--dir docs/handover]',
        empty: "No items in review.yaml.",
        emptyOpen: "No open items in review.yaml.",
        resolved: (id) => `Review item ${id} marked as resolved in review.yaml.`,
        missingNote: 'Please provide --note "<what changed>" when resolving a review item.',
        stillAsked: (id, places) => `${id} was not closed: the same question is still in ${places.join(", ")}. Write the answer there and try again.`,
        missingId: "Please provide the review item id (for example, R-0001).",
        outdated: "the text changed since this note was written",
        decisions: {
          agent: "Decision: the person approved that the agent fixes it in the product code.",
          person: "Decision: the person fixes it. Do not change it in the code."
        }
      },
      actions: {
        sync: "Refresh data (sync)",
        syncForce: "Force data extraction (sync --force)",
        buildAll: "Rebuild documents",
        buildDoc: (doc) => `Rebuild ${doc}`,
        diagrams: "Regenerate diagrams",
        check: "Check package",
        lint: "Lint content",
        extractFacts: "Extract project facts"
      }
    },
    sync: {
      line: {
        "up-to-date": (n) => `  ${n}: up to date`,
        extracted: (n, d) => `  ${n}: extracted (${d})`,
        skipped: (n, d) => `  ${n}: skipped (${d})`,
        suggestion: (n, d) => `  ${n}: suggestion. ${d}`,
        failed: (n, d) => `  ${n}: failed. ${d}`,
        "would-run": (n, d) => `  ${n}: would extract (${d})`
      },
      reason: {
        forced: "forced with --force",
        missing: "no extracted data",
        invalid: (d) => `invalid data: ${d}`,
        unknownRepoState: "could not read the repository state",
        changed: (f, t) => `the repository changed: ${f} -> ${t}`,
        byFlag: "given with --skip",
        noLockfile: "no lockfile (pnpm-lock.yaml, package-lock.json or yarn.lock)",
        dockerUnavailable: "Docker is not available; start it or set schema.urlEnv"
      },
      detail: (c, dirty) => `commit ${c.slice(0, 7)}${dirty ? ", with uncommitted changes" : ""}`,
      suggestSchema: (hints, snippet) => `detected ${hints.join(", ")}. To extract the schema add to handover.yaml:
${snippet.replace(/^/gm, "      ")}`,
      suggestApi: (file, snippet) => `detected ${file}. To extract the API add to handover.yaml:
${snippet.replace(/^/gm, "      ")}`,
      noSchemaDetected: "schema: no migrations detected (configure schema: if applicable)",
      noApiDetected: "api: no OpenAPI detected (configure api: if applicable)",
      suggestSbom: (hints) => `dependencies: no Node lockfile but another ecosystem was detected. Generate an SBOM:
${hints.map((h) => `  ${h}`).join("\n")}`,
      skippedRef: (r) => `Warning: external reference skipped in the API: ${r}`,
      staleResult: (n, rc, dc, cmd) => `Stale result: results/${n}.json is from commit ${rc} and the delivery is ${dc}. Re-run the tests and import: ${cmd}`,
      summary: (e, u, s2, g, f, w) => `Sync: ${e} extracted, ${u} up to date, ${s2} skipped, ${g} suggestion(s), ${f} failed${w > 0 ? `, ${w} pending (--dry-run)` : ""}.`,
      unknownExtractor: (n, v) => `Unknown extractor: "${n}". Valid: ${v.join(", ")}.`,
      headNotDelivered: (h, d) => `The repository is at commit ${h}, but ${d} is delivered. "check" requires data from the delivered commit: check out ${d} before "handover sync" (or, if ${h} is the one to deliver, run "handover set-commit").`
    },
    cli: {
      errorsHeading: "Errors",
      warningsHeading: "Warnings",
      refsHeading: "Numeric references",
      refsNone: "No numeric references found.",
      refUnresolved: "(not found)",
      lintTotal: (documents, errors, warnings) => `Package total (${documents} documents): ${errors} errors, ${warnings} warnings`,
      lintSummary: (errors, warnings) => `Lint result: ${errors} errors, ${warnings} warnings.`,
      lintClean: "No errors or warnings.",
      manualNotFound: (docDir) => `No document files found in ${docDir}. Use numbered files (e.g. 00-cover.md, 01-intro.md), or a single index.md or manual.md.`,
      legacyDeprecationNotice: 'Warning: using legacy layout (handover.config.yaml + manual-usuario/). Run "handover migrate" to move to handover.yaml.',
      buildPreviousStuck: (files) => `Could not set aside ${files.join(", ")} (is it open?). It comes from an earlier build: close it and do not hand it over.`,
      buildPreviousSetAside: (files) => `The previous output does not match the current text; it was renamed so it is not taken for the new one: ${files.join(", ")}`,
      buildAbortedLint: (errors) => `Build aborted: lint found ${errors} error(s). Fix them before building.`,
      buildAbortedVars: (errors) => `Build aborted: found ${errors} unresolved variable(s).`,
      buildAbortedBlocks: (errors) => `Build aborted: found ${errors} invalid block(s).`,
      buildWarningsCount: (warnings) => `Lint warnings: ${warnings}.`,
      buildNoDocuments: 'The manifest lists no documents. Add one with "handover new <type>".',
      buildSelectDocError: (types) => `Multiple documents exist in the package (${types.join(", ")}). Specify <type> or use --all.`,
      buildOutWithAllError: "Cannot use --out together with --all when building multiple documents.",
      docNotInManifest: (type, available) => `Document "${type}" is not listed in handover.yaml. Available: ${available.join(", ") || "(none)"}.`,
      invalidDocType: (type, valid) => `Unknown document type: "${type}". Valid types: ${valid.join(", ")}.`,
      flowImages: (count, dir) => `Loose images: ${count} in ${dir}`,
      buildSkipped: (file) => `Up to date: ${file} (use --force to build it anyway).`,
      buildSuccess: (outPath, { chapters, figures, tables, callouts }) => `Built ${outPath} (${chapters} chapters, ${figures} figures, ${tables} tables, ${callouts} callouts)`,
      pdfResult: (method, fieldsUpdated) => `[PDF:${method}] ${fieldsUpdated && method === "libreoffice" ? "PDF generated with LibreOffice (fields and indexes updated)." : fieldsUpdated && method === "docker" ? "PDF generated with LibreOffice in Docker (fields and indexes updated)." : PDF_MESSAGES.en[method]}`,
      recaptureMissingBaseUrl: (configFile = "handover.yaml") => `Missing app.baseUrl (or app.android for Android recipes) in ${configFile}. Set the application configuration before running recapture.`,
      recaptureMissingAndroid: (configFile = "handover.yaml") => `Missing app.android in ${configFile}. Set at least app.android.package to run platform: 'android' recipes.`,
      recaptureNoShots: "No capture recipes matched the provided filters.",
      recaptureCaptured: (count) => `Captured (${count}):`,
      recaptureFailed: (count) => `Failed (${count}):`,
      recaptureDumpHeader: (count) => `Current Android device screen (${count} nodes with text, description or id):`,
      recaptureDumpRequiresAndroid: "--dump requires app.android in the configuration.",
      resultsMissingSubcommand: "Usage: handover results import <name> <file> [--dir docs/handover]",
      resultsRequiresManifest: 'The "results import" command requires handover.yaml. Run "handover migrate" first.',
      extractMissingSubcommand: "Usage: handover extract dependencies [--from <sbom.json>] [--dir docs/handover] [--spdx <file>] [--cyclonedx <file>] | handover extract schema [--dir docs/handover] | handover extract api [--from <file|url>] [--dir docs/handover] | handover extract facts [--dir docs/handover]",
      extractRequiresManifest: 'The "extract" command requires handover.yaml. Run "handover migrate" first.',
      setCommitRequiresManifest: 'The "set-commit" command requires handover.yaml. Run "handover migrate" first.',
      setCommitNoSource: 'delivery.source is missing in handover.yaml: define delivery.source.repo and delivery.source.commit before using "set-commit".',
      setCommitRefNotFound: (ref) => `Commit "${ref}" was not found in the repository.`,
      setCommitDirty: (files) => `There are uncommitted changes outside the package folder (${files.join(", ")}). Commit or discard them before setting the delivered commit.`,
      setCommitUnchanged: (commit) => `delivery.source.commit is already ${commit}; nothing to change.`,
      setCommitDone: (previous, next) => `delivery.source.commit updated: ${previous} -> ${next}.`,
      setCommitStale: (items) => `These are now out of date for the new commit: ${items.join(", ")}. Run "handover sync" for the extracted data and regenerate results with "handover test" or "handover results import".`,
      setCommitNothingStale: "Extracted data and results already match the new commit.",
      statusTitle: "Manual status",
      statusCheck: (errors, warnings) => `Check: ${errors} errors, ${warnings} warnings`,
      statusPackageTitle: (product, version, codePrefix) => `Delivery package: ${product} v${version} (${codePrefix})`,
      statusPackageCommit: (commit) => `Delivered commit: ${commit}`,
      statusFindingsSummary: (total, open, bySeverity) => `Findings: ${total} total, ${open} open (blocker: ${bySeverity.blocker}, high: ${bySeverity.high}, medium: ${bySeverity.medium}, low: ${bySeverity.low})`,
      statusFindingsNone: "Findings: 0",
      statusResultsHeading: "Test results:",
      statusResultsNone: "Test results: none",
      statusResultLine: (name, format, { total, passed, failed, skipped }, commit, date, dirty) => `  - ${name} (${format}): ${total} total (${passed} passed, ${failed} failed, ${skipped} skipped) \xB7 ${commit} \xB7 ${date}${dirty ? " \xB7 dirty" : ""}`,
      statusDataHeading: "Extracted data:",
      statusDataNone: "Extracted data: none",
      statusDataDependenciesLine: (relFile, { total, directProd, allProd, dev, noAssertion }, commit, date, dirty) => `  - ${relFile} (dependencies): ${directProd} direct prod, ${allProd} prod, ${dev} dev, ${total} total, ${noAssertion} NOASSERTION \xB7 ${commit} \xB7 ${date}${dirty ? " \xB7 dirty" : ""}`,
      statusDataApiLine: (relFile, { operations, tags }, commit, date, dirty) => `  - ${relFile} (api): ${operations} operations, ${tags} tags \xB7 ${commit} \xB7 ${date}${dirty ? " \xB7 dirty" : ""}`,
      statusDataSchemaLine: (relFile, { tables, columns, functions }, commit, date, dirty) => `  - ${relFile} (schema): ${tables} tables, ${columns} columns, ${functions} functions \xB7 ${commit} \xB7 ${date}${dirty ? " \xB7 dirty" : ""}`,
      statusDocHeader: (type, code, version, status) => `${type} [${code}] v${version} \u2014 ${status}`,
      statusDocNoFiles: "No .md files yet",
      statusChapters: (present, mandatory, total) => `Mandatory chapters: ${present}/${mandatory} (${total} total chapters)`,
      statusProcedures: (count) => `Procedures: ${count}`,
      statusFigures: (count) => `Figures: ${count}`,
      statusTables: (count) => `Tables: ${count}`,
      statusCallouts: (count) => `Callouts: ${count}`,
      statusLint: (errors, warnings) => `Lint: ${errors} errors, ${warnings} warnings`,
      statusRecipes: (count) => `Capture recipes: ${count}`,
      statusLastBuild: (date, fileName) => `Last build (${fileName ?? ".docx"}): ${date ?? "not built yet"}`,
      initCreated: (filePath) => `Created: ${filePath}`,
      initSkipped: (filePath) => `Skipped (already exists): ${filePath}`,
      initBadDocs: (unknown2, valid) => `${unknown2.length ? `Unknown document in --docs: ${unknown2.join(", ")}.` : "--docs names no document."} Valid types: ${valid.join(", ")}.`,
      initExists: (dir) => `There is already a package in ${dir}; init --docs does not overwrite it. To add a document use "handover new <type>".`,
      initDone: (created, skipped) => `Initialization complete: ${created} file(s) created, ${skipped} skipped.`,
      newMissingType: (valid) => `Specify a document type: handover new <type>. Valid types: ${valid.join(", ")}.`,
      newCustomProblems: (problems) => `Cannot create the custom document:
${problems.map((p) => `  - ${p}`).join("\n")}
Usage: handover new personalizado --id <id> --title "<title>" --code <CODE>`,
      newCustomIdExists: (id) => `A document with id "${id}" already exists in the manifest.`,
      newVariantOnlyDeployment: "--variant only applies to manual-despliegue.",
      viewInvalid: (value, valid) => `Invalid view "${value}". Use: ${valid.join(", ")}.`,
      viewOnlyManual: "--view and --app are only used with the user manual.",
      manualNotFoundKey: (key, manuals) => `"${key}" is not a user manual of the package. Manuals: ${manuals.join(", ") || "none"}.`,
      manualUpdated: (key) => `Manual "${key}" updated in handover.yaml.`,
      newVariantInvalid: (variant, valid) => `Unknown variant: "${variant}". Valid: ${valid.join(", ")}.`,
      newVariantWritten: (docDir) => `Nothing changed: ${docDir} already has text of its own (or comes from another template version) and switching variants would delete it. If nothing has to be kept, delete its .md files and run the command again.`,
      newRequiresManifest: 'The "new" command requires handover.yaml. Run "handover migrate" first.',
      newManifestAdded: (type, manifestPath) => `Added "${type}" to ${manifestPath}.`,
      newManifestExists: (type, manifestPath) => `"${type}" is already listed in ${manifestPath}.`,
      newNoTemplateNotice: (type) => `Notice: document type "${type}" does not have a specific template yet; created a generic skeleton.`,
      documentIncluded: (type) => `Document "${type}" is back in the delivery, with its text.`,
      documentExcluded: (type) => `Document "${type}" is out of the delivery. Its files are kept; bring it back with "handover include ${type}".`,
      documentAlready: (type, included) => `Document "${type}" is already ${included ? "in" : "out of"} the delivery.`,
      documentUnknown: (type, known) => `The manifest does not list document "${type}". Documents: ${known.join(", ")}.`,
      newDone: (type, created, skipped) => `Document "${type}" ready: ${created} file(s) created, ${skipped} skipped.`,
      migrateNoLegacyConfig: (legacyPath) => `Legacy config not found at ${legacyPath}.`,
      migrateTargetExists: (targetPath) => `Migration aborted: target already exists (${targetPath}).`,
      migrateMoved: (from, to) => `Moved: ${from} -> ${to}`,
      migrateDone: (manifestPath) => `Migration complete. Review the <...> delivery fields in ${manifestPath}.`,
      optionRequiresArg: (opt) => `Option ${opt} requires a value.`,
      unknownOption: (cmd, opt) => `Unknown option for ${cmd}: ${opt}`,
      unknownCommand: (cmd) => `Unknown command: "${cmd}".`,
      doctor: {
        title: "handover environment diagnostics",
        okTag: "ok",
        missingTag: "missing",
        warnTag: "warning",
        nodeOk: (v) => `Node.js ${v}`,
        nodeFail: (v) => `Node.js ${v}: version 22 or later is required. Install Node 22+ from https://nodejs.org`,
        pdfWord: "PDF engine: Microsoft Word",
        pdfLibre: (p, origin) => `PDF engine: LibreOffice (${p}${origin ? `; source: ${origin}` : ""})`,
        pdfNone: 'PDF not available; "handover build --no-pdf" works. Install Microsoft Word (Windows) or LibreOffice to generate PDF',
        chromiumOk: "Browser for screenshots ready (Playwright Chromium, or the installed Chrome/Edge)",
        chromiumMissing: "Neither Playwright Chromium nor Chrome/Edge found (only for screenshots/recapture). Install Chrome or run: npx playwright install chromium",
        adbOk: (bin, source, devices) => devices.length > 0 ? `adb available (${bin}, source: ${source}; ${devices.length} device(s): ${devices.join(", ")})` : `adb available (${bin}, source: ${source}; no devices connected)`,
        adbMissing: "adb not found (only for Android captures with platform: android). Install Android SDK platform-tools, set ANDROID_HOME/HANDOVER_ADB, or app.android.adb",
        dockerOk: (v) => `Docker available (${v})`,
        dockerMissing: "Docker not available (only needed with schema.engine: docker or pdf.engine: docker). Start Docker Desktop or the docker service if you will use it",
        toolSource: (source, envVar) => source === "env" ? `environment variable ${envVar}` : source === "config" ? "handover.yaml (tools)" : source === "path" ? "PATH" : "known install location",
        toolInvalid: (where, value) => `${where} points to "${value}", which does not exist`,
        installWith: (command, envVar, configKey) => `Install it with: ${command} (or give its path with the ${envVar} variable or ${configKey} in handover.yaml)`,
        gitNone: "Not a git repository (used for the delivered commit). Run: git init",
        gitOk: (sha2, dirty) => `git: commit ${sha2}${dirty ? ", with uncommitted changes (commit or discard them before delivery)" : ", clean working tree"}`,
        packageNone: "No package at this path. Run: handover init",
        packageOk: (docs) => `Valid delivery package: ${docs} document(s)`,
        packageBroken: (msg) => `handover.yaml cannot be read: ${msg}`,
        summaryOk: "Environment ready.",
        summaryFail: "A mandatory requirement is missing."
      },
      initChecklistTitle: "What you still need to provide (or the agent will ask you):",
      initChecklist: [
        "Client: organization, legal representative with their role, and who approves the documents",
        "Provider team: name and members (they appear in the signatures)",
        "Post-delivery contacts: support, administrator, escalation",
        "URLs of the delivered environments",
        "Delivery date (and signature date)",
        "Documents required by the client or the contract",
        "Next step: handover sync"
      ],
      initChecklistInternal: [
        "Team: name and members",
        "Who to ask for support",
        "Environments where it is used (URLs) and the delivery date",
        "Next step: handover sync"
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
                                                            Install the kit skills for Claude Code, Codex, Antigravity or other agents`
    }
  }
};
var CALLOUT_KEYWORD_MAP = {
  nota: "note",
  importante: "important",
  atenci\u00F3n: "caution",
  atencion: "caution",
  consejo: "tip",
  note: "note",
  important: "important",
  caution: "caution",
  tip: "tip"
};
function getStrings(locale) {
  return STRINGS[locale];
}
function planWords(locale, internal) {
  const { plan } = STRINGS[locale];
  if (!internal) return plan;
  return {
    partNames: { ...plan.partNames, ...plan.internal.partNames },
    destinations: { ...plan.destinations, ...plan.internal.destinations },
    questions: { ...plan.questions, ...plan.internal.questions }
  };
}
function parseCalloutKeyword(keyword) {
  return CALLOUT_KEYWORD_MAP[keyword.trim().toLowerCase()];
}

// src/config.ts
import fs from "fs";
import path from "path";
import YAML from "yaml";
import { z } from "zod";
var HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;
var FORBIDDEN_CREDENTIAL_KEYS = /* @__PURE__ */ new Set([
  "password",
  "pass",
  "secret",
  "token",
  "apiKey",
  "api_key",
  "user",
  "username",
  "email"
]);
function createRoleSchema(locale) {
  return z.object({
    id: z.string().min(1),
    name: z.string().min(1),
    userEnv: z.string().min(1).optional(),
    passwordEnv: z.string().min(1).optional()
  }).passthrough().superRefine((obj, ctx) => {
    const m = getStrings(locale).manifest;
    for (const key of Object.keys(obj)) {
      if (FORBIDDEN_CREDENTIAL_KEYS.has(key)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: [key],
          message: m.credentialsInConfig(key)
        });
      }
    }
  });
}
var viewportSchema = z.object({
  width: z.number().int().positive().default(1366),
  height: z.number().int().positive().default(800),
  /** Pixels per screen pixel of computer screenshots (default 2). The printed size does not change, only the sharpness. */
  scale: z.number().min(1).max(4).optional()
});
var brandSchema = z.object({
  primaryColor: z.string().regex(HEX_COLOR_RE, "Must be a 6-digit hex color like #1F3A5F").default("#1F3A5F"),
  logo: z.string().min(1).optional(),
  font: z.string().min(1).default("Calibri"),
  referenceDoc: z.string().min(1).optional(),
  /** Copy the reference document's headers and footers (default: true when referenceDoc is set). */
  referenceHeaders: z.boolean().optional(),
  /** Fill color of table header rows (default: reference Heading1 color, else primaryColor). */
  tableHeaderColor: z.string().regex(HEX_COLOR_RE, "Must be a 6-digit hex color like #1F3A5F").optional()
});
var androidAppSchema = z.object({
  package: z.string().min(1),
  activity: z.string().min(1).optional(),
  launchUrl: z.string().min(1).optional(),
  serial: z.string().min(1).optional(),
  adb: z.string().min(1).optional(),
  reverse: z.array(z.number().int().min(1).max(65535)).optional(),
  timezone: z.string().min(1).optional(),
  demoMode: z.boolean().default(true)
});
function createAppSchema(locale) {
  return z.object({
    baseUrl: z.string().url().optional(),
    viewport: viewportSchema.default({ width: 1366, height: 800 }),
    roles: z.array(createRoleSchema(locale)).default([]),
    android: androidAppSchema.optional()
  });
}
var appSchema = createAppSchema("es");
function useValidationLanguage(locale) {
  if (locale === "en") {
    z.config(z.locales.en());
    return;
  }
  const spanish = z.locales.es().localeError;
  z.config({
    localeError: (issue) => {
      if (issue.code === "invalid_type" && issue.input === void 0) return "Falta este dato.";
      if (issue.code === "too_small" && issue.origin === "string" && issue.minimum === 1) return "No puede quedar vac\xEDo.";
      return spanish(issue);
    }
  });
}
function createHandoverConfigSchema(locale) {
  useValidationLanguage(locale);
  return z.object({
    locale: z.enum(["es", "en"]).default("es"),
    organization: z.string().min(1, "organization is required"),
    author: z.string().default(""),
    /** Internal delivery (delivery.internal): no client, no signatures, procedures without a "Quién" block. */
    internal: z.boolean().optional(),
    brand: brandSchema.default({
      primaryColor: "#1F3A5F",
      font: "Calibri"
    }),
    app: createAppSchema(locale).prefault({
      viewport: { width: 1366, height: 800 },
      roles: []
    })
  });
}
var handoverConfigSchema = createHandoverConfigSchema("es");
var ConfigError = class extends Error {
  constructor(configPath, message) {
    super(`${configPath}: ${message}`);
    this.configPath = configPath;
    this.name = "ConfigError";
  }
  configPath;
};
function loadConfig(configPath) {
  const resolved = path.resolve(configPath);
  if (!fs.existsSync(resolved)) {
    throw new ConfigError(resolved, "File not found.");
  }
  let raw;
  try {
    const content = fs.readFileSync(resolved, "utf8");
    raw = YAML.parse(content);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    throw new ConfigError(resolved, `YAML parse error: ${msg}`);
  }
  if (raw === null || raw === void 0 || typeof raw !== "object") {
    throw new ConfigError(resolved, "Config file must contain a YAML mapping.");
  }
  const locale = "locale" in raw && raw.locale === "en" ? "en" : "es";
  const parsed = createHandoverConfigSchema(locale).safeParse(raw);
  if (!parsed.success) {
    const details = parsed.error.issues.map((issue) => {
      const field = issue.path.length > 0 ? issue.path.join(".") : "<root>";
      return `  - ${field}: ${issue.message}`;
    }).join("\n");
    throw new ConfigError(resolved, `Validation failed:
${details}`);
  }
  return parsed.data;
}

// src/manifest.ts
import fs3 from "fs";
import path3 from "path";
import YAML2, { isSeq, YAMLSeq, isMap, isScalar } from "yaml";
import { z as z2 } from "zod";

// src/plan.ts
var PLAN_PARTS = ["destination", "temporary", "handover", "accounts", "support", "acceptance"];
var DESTINATIONS = ["server", "cloud", "provider", "local", "mobile"];
var HOSTED = ["server", "cloud", "provider"];
var supportContact = (contacts = []) => contacts.find((c) => c.support) ?? contacts.find((c) => /soporte|support/i.test(c.role));
var temporaryEnvironment = (environments = []) => environments.find((e) => e.temporary);
var ALL = {
  destination: ["destination.type"],
  temporary: ["temporary"],
  handover: ["handover"],
  accounts: ["accounts"],
  support: ["support.duration", "support.start", "support.covered", "support.excluded", "support.contact", "support.hours", "support.response"],
  acceptance: ["acceptance.testers", "acceptance.where", "acceptance.from"]
};
function missingOf(part, source) {
  const plan = source.plan ?? {};
  switch (part) {
    case "destination": {
      const d = plan.destination;
      if (!d || d === "unknown") return ALL.destination;
      const out = [];
      if (d.type === "cloud" && !d.service) out.push("destination.service");
      if (HOSTED.includes(d.type)) {
        if (!d.domain) out.push("destination.domain");
        if (!d.operator) out.push("destination.operator");
      }
      return out;
    }
    case "temporary": {
      const t = plan.temporary;
      if (t === "none") return [];
      const env = temporaryEnvironment(source.environments);
      if (!t || t === "unknown") return ALL.temporary;
      const out = [];
      if (!env) out.push("temporary.url");
      if (!t.until) out.push("temporary.until");
      if (!t.moveData) out.push("temporary.moveData");
      return out;
    }
    case "handover":
      return !plan.handover || plan.handover === "unknown" ? ALL.handover : [];
    case "accounts": {
      const a = plan.accounts;
      if (a === "none") return [];
      if (!a || a === "unknown" || a.length === 0) return ALL.accounts;
      const out = [];
      if (a.some((r) => !r.owner)) out.push("accounts.owner");
      if (a.some((r) => !r.payer)) out.push("accounts.payer");
      return out;
    }
    case "support": {
      const s2 = plan.support && plan.support !== "unknown" ? plan.support : {};
      const contact = supportContact(source.contacts);
      const has = { ...s2, contact: contact && (contact.email || contact.phone) };
      const asked = source.internal ? ["support.contact"] : ALL.support;
      return asked.filter((k) => !has[k.slice("support.".length)]);
    }
    case "acceptance": {
      const a = plan.acceptance && plan.acceptance !== "unknown" ? plan.acceptance : {};
      return ALL.acceptance.filter((k) => k === "acceptance.testers" ? !a.testers?.length : !a[k.slice("acceptance.".length)]);
    }
  }
}
function partStatus(part, source) {
  const value = source.plan?.[part];
  if (source.internal && (part === "temporary" || part === "handover") && (value === void 0 || value === "unknown")) return { state: "decided", missing: [] };
  const missing = missingOf(part, source);
  if (value === "unknown") return { state: "unknown", missing };
  if (value === void 0) return { state: "pending", missing };
  return { state: missing.length === 0 ? "decided" : "partial", missing };
}
var PART_DOCUMENTS = {
  destination: ["manual-despliegue", "manual-tecnico", "pruebas-aceptacion", "acta-entrega"],
  temporary: ["manual-despliegue", "pruebas-aceptacion", "acta-entrega"],
  handover: ["acta-entrega", "manual-despliegue"],
  accounts: ["manual-despliegue", "acta-entrega"],
  support: ["acta-entrega", "manual-usuario", "guias-rapidas", "guia-visual"],
  acceptance: ["pruebas-aceptacion"]
};
var PART_BLOCKS = {
  destination: ["DESTINO", "DESTINATION"],
  temporary: ["ENTORNO_TEMPORAL", "TEMPORARY_ENVIRONMENT"],
  handover: ["ALCANCE_ENTREGA", "HANDOVER_SCOPE"],
  accounts: ["CUENTAS", "ACCOUNTS"],
  support: ["SOPORTE", "SUPPORT"],
  acceptance: ["PLAN_ACEPTACION", "ACCEPTANCE_PLAN"]
};
var PLAN_BLOCK_NAMES = new Set(Object.values(PART_BLOCKS).flat());
var partOfBlock = (name) => PLAN_PARTS.find((p) => PART_BLOCKS[p].includes(name));
var REVISE_PREFIX = "Cambi\xF3 el destino de la entrega";

// src/tools.ts
import fs2 from "fs";
import os from "os";
import path2 from "path";
var TOOL_ENV_VARS = {
  drawio: "HANDOVER_DRAWIO",
  soffice: "HANDOVER_SOFFICE"
};
var configured = {};
var configuredBase = process.cwd();
function setConfiguredTools(tools, baseDir = process.cwd()) {
  configured = { ...tools ?? {} };
  configuredBase = baseDir;
}
function clean(value) {
  const v = value?.trim().replace(/^"(.*)"$/, "$1").replace(/^'(.*)'$/, "$1").trim();
  return v ? v : null;
}
function resolveToolOverride(tool, env = process.env, exists = fs2.existsSync) {
  const envVar = TOOL_ENV_VARS[tool];
  const fromEnv = clean(env[envVar]);
  if (fromEnv) {
    const bin = path2.resolve(fromEnv);
    return exists(bin) ? { bin, source: "env", envVar } : { bin: null, source: null, invalid: { source: "env", value: fromEnv, envVar } };
  }
  const fromConfig = clean(configured[tool]);
  if (fromConfig) {
    const bin = path2.resolve(configuredBase, fromConfig);
    return exists(bin) ? { bin, source: "config" } : { bin: null, source: null, invalid: { source: "config", value: fromConfig } };
  }
  return null;
}
function homeDir(env = process.env) {
  return env.HOME || env.USERPROFILE || os.homedir();
}
function installHint(tool, platform = process.platform) {
  if (tool === "drawio") {
    if (platform === "win32") return "winget install --id JGraph.Draw -e";
    if (platform === "darwin") return "brew install --cask drawio";
    return "sudo snap install drawio";
  }
  if (platform === "win32") return "winget install --id TheDocumentFoundation.LibreOffice -e";
  if (platform === "darwin") return "brew install --cask libreoffice";
  return "sudo apt install libreoffice-writer python3-uno";
}

// src/manifest.ts
var MANIFEST_FILENAME = "handover.yaml";
var LEGACY_CONFIG_FILENAME = "handover.config.yaml";
var DOCUMENT_TYPES = [
  "manual-usuario",
  "manual-despliegue",
  "informe-verificacion",
  "acta-entrega",
  "pruebas-aceptacion",
  "notas-version",
  "manual-tecnico",
  "diccionario-datos",
  "dependencias-licencias",
  "guias-rapidas",
  "guia-visual"
];
var CUSTOM_DOCUMENT_TYPE = "personalizado";
var CUSTOM_ID_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;
var CUSTOM_CODE_PATTERN = /^[A-Z0-9]{1,6}$/;
var MANUAL_VIEWS = ["computer", "phone", "computer-phone"];
function isManualView(value) {
  return MANUAL_VIEWS.includes(value);
}
var DOCUMENT_CATALOG = {
  "manual-usuario": {
    sigla: "MU",
    level: "core",
    chapterPageBreak: true,
    titles: { es: "Manual de usuario", en: "User manual" }
  },
  "manual-despliegue": {
    sigla: "MD",
    level: "core",
    chapterPageBreak: true,
    titles: { es: "Manual de despliegue y operaci\xF3n", en: "Deployment and operations manual" }
  },
  "informe-verificacion": {
    sigla: "IVF",
    level: "core",
    chapterPageBreak: false,
    titles: { es: "Informe de verificaci\xF3n funcional", en: "Functional verification report" }
  },
  "acta-entrega": {
    sigla: "AE",
    level: "core",
    chapterPageBreak: false,
    titles: { es: "Acta de entrega y conformidad", en: "Delivery and acceptance certificate" }
  },
  "pruebas-aceptacion": {
    sigla: "PA",
    level: "recommended",
    chapterPageBreak: false,
    titles: { es: "Plan y casos de pruebas de aceptaci\xF3n", en: "Acceptance test plan and cases" }
  },
  "notas-version": {
    sigla: "NV",
    level: "recommended",
    chapterPageBreak: false,
    titles: { es: "Notas de versi\xF3n", en: "Release notes" }
  },
  "manual-tecnico": {
    sigla: "MT",
    level: "recommended",
    chapterPageBreak: false,
    titles: { es: "Manual t\xE9cnico", en: "Technical manual" }
  },
  "diccionario-datos": {
    sigla: "DD",
    level: "recommended",
    chapterPageBreak: true,
    titles: { es: "Diccionario de datos", en: "Data dictionary" }
  },
  "dependencias-licencias": {
    sigla: "IL",
    level: "recommended",
    chapterPageBreak: false,
    titles: {
      es: "Inventario de dependencias y licencias",
      en: "Dependencies and licenses inventory"
    }
  },
  "guias-rapidas": {
    sigla: "GR",
    level: "recommended",
    chapterPageBreak: true,
    titles: { es: "Gu\xEDas r\xE1pidas", en: "Quick guides" }
  },
  "guia-visual": {
    sigla: "GV",
    level: "recommended",
    chapterPageBreak: true,
    orientation: "landscape",
    titles: { es: "Gu\xEDa visual", en: "Visual guide" }
  }
};
function isDocumentType(value) {
  return DOCUMENT_TYPES.includes(value);
}
function documentCodeFromSigla(codePrefix, sigla) {
  return `${codePrefix}-${sigla}-001`;
}
function isUserManual(doc) {
  return doc.userManual === true || doc.type === "manual-usuario";
}
function documentKind(doc) {
  return doc.custom ? CUSTOM_DOCUMENT_TYPE : isUserManual(doc) ? "manual-usuario" : doc.type;
}
function resolveDocumentEntry(entry2, locale) {
  if (entry2.type === CUSTOM_DOCUMENT_TYPE) {
    const id = entry2.id ?? "";
    return {
      key: id,
      title: entry2.title ?? id,
      sigla: entry2.code ?? "",
      level: "custom",
      chapterPageBreak: entry2.chapterPageBreak ?? true,
      custom: true
    };
  }
  const cat = DOCUMENT_CATALOG[entry2.type];
  const extraManual = entry2.type === "manual-usuario" && entry2.id !== void 0;
  return {
    key: extraManual ? entry2.id : entry2.type,
    title: entry2.title ?? cat.titles[locale],
    sigla: extraManual ? entry2.code ?? "" : cat.sigla,
    ...entry2.type === "manual-usuario" ? { userManual: true } : {},
    level: cat.level,
    chapterPageBreak: entry2.chapterPageBreak ?? cat.chapterPageBreak,
    ...cat.orientation === "landscape" ? { landscape: true } : {},
    custom: false
  };
}
function customDocumentProblems(locale, fields) {
  const m = getStrings(locale).manifest;
  const problems = [];
  if (!fields.id) {
    problems.push(m.customIdRequired);
  } else if (!CUSTOM_ID_PATTERN.test(fields.id)) {
    problems.push(m.customIdInvalid(fields.id));
  } else if (isDocumentType(fields.id) || fields.id === CUSTOM_DOCUMENT_TYPE) {
    problems.push(m.customIdReserved(fields.id));
  }
  if (!fields.title || !fields.title.trim()) problems.push(m.customTitleRequired);
  if (!fields.code) {
    problems.push(m.customCodeRequired);
  } else if (!CUSTOM_CODE_PATTERN.test(fields.code)) {
    problems.push(m.customCodeInvalid(fields.code));
  }
  return problems;
}
function sanitizeFilename(name) {
  return name.replace(/[<>:"/\\|?*\u0000-\u001f]/g, "").replace(/\s+/g, " ").trim().replace(/[. ]+$/, "");
}
function getDocumentOutputFilename(doc, mode, titleOverride) {
  if (mode === "legacy") {
    return "manual.docx";
  }
  const title = titleOverride ?? doc.title;
  const base = sanitizeFilename(`${doc.code} ${title} v${doc.version}`);
  return `${base}.docx`;
}
var documentTypeSchema = z2.enum([...DOCUMENT_TYPES, CUSTOM_DOCUMENT_TYPE]);
var documentStatusSchema = z2.enum(["draft", "review", "final"]);
var DEFAULT_ATTENTION_LICENSES = [
  "GPL-2.0-only",
  "GPL-2.0-or-later",
  "GPL-3.0-only",
  "GPL-3.0-or-later",
  "AGPL-3.0-only",
  "AGPL-3.0-or-later",
  "SSPL-1.0"
];
var dependenciesConfigSchema = z2.object({
  attention: z2.array(z2.string().min(1)).default([...DEFAULT_ATTENTION_LICENSES]),
  exclude: z2.array(z2.string().min(1)).default([]),
  /** SBOM (CycloneDX or SPDX JSON) to import, relative to the repository; one path or several. Merged with any Node lockfile. */
  sbom: z2.union([z2.string().min(1), z2.array(z2.string().min(1)).min(1)]).optional(),
  /** Command that regenerates the SBOM; `handover sync` runs it in the repository first. One string = shell line; a list = argv (no shell). */
  sbomCommand: z2.union([z2.string().min(1), z2.array(z2.string().min(1)).min(1)]).optional()
});
var schemaConfigSchema = z2.object({
  /**
   * Database engine for the extraction. PostgreSQL: `pglite` (embedded, no Docker), `docker` (disposable container)
   * or `url` (existing database, see urlEnv); `postgres` is the legacy value: pglite, or url when urlEnv is set.
   * Other dialects: `sqlite` (database file, SQL files or Android Room, see database/sql/room) and `mysql`
   * (existing database with urlEnv, or a disposable mysql container with migrate).
   */
  engine: z2.enum(["postgres", "pglite", "docker", "url", "sqlite", "mysql"]).default("postgres"),
  /** Command run in the repository to create the schema (the project's own migration command). */
  migrate: z2.string().min(1).optional(),
  /** Docker image for the disposable database (default postgres:16-alpine, or mysql:8 with engine: mysql). */
  image: z2.string().min(1).optional(),
  /** Use an existing database instead of a container: the name of the env var holding its URL. */
  urlEnv: z2.string().min(1).optional(),
  /** engine: sqlite: an existing SQLite database file (path relative to the repository), read-only. */
  database: z2.string().min(1).optional(),
  /** engine: sqlite: SQL files or globs (relative to the repository) applied in order to an in-memory database. */
  sql: z2.array(z2.string().min(1)).min(1).optional(),
  /** engine: sqlite: Android Room module directory (exported schema JSON, or the generated *_Impl after a build). */
  room: z2.string().min(1).optional(),
  /** Schemas to read (MySQL: database names; by default the connected database). */
  schemas: z2.array(z2.string().min(1)).min(1).default(["public"]),
  /** Server version to record instead of the one reported by the extraction engine (PGlite reports its own). */
  serverVersion: z2.string().min(1).optional(),
  /** Tables to leave out (migration bookkeeping, for example). */
  excludeTables: z2.array(z2.string().min(1)).default([]),
  /** Extra env vars for the migration command; values may use {host} {port} {user} {password} {database} {url}. */
  env: z2.record(z2.string(), z2.string()).default({})
});
var toolsConfigSchema = z2.object({
  drawio: z2.string().min(1).optional(),
  soffice: z2.string().min(1).optional()
});
var apiConfigSchema = z2.object({
  /** OpenAPI document: a file path relative to the repository, or the http(s) URL of the running app. */
  openapi: z2.string().min(1),
  /** Prefix removed from every path in the document (for example "/api"). */
  basePath: z2.string().min(1).optional(),
  /** OpenAPI extension that lists the roles allowed on an operation. */
  rolesExtension: z2.string().min(1).default("x-roles")
});
var factsConfigSchema = z2.object({
  /** Heuristic scan of code for environment reads (process.env.X, os.getenv...). Default on. */
  codeEnv: z2.boolean().default(true),
  /** Extra directories (relative to the repository) with migrations. */
  migrations: z2.array(z2.string().min(1)).default([]),
  /** Paths (prefixes, relative to the repository) never scanned. */
  exclude: z2.array(z2.string().min(1)).default([]),
  /** Globs (relative to the repository) of the compose files the extractor reads. Empty: all of them. */
  compose: z2.array(z2.string().min(1)).default([])
});
var pdfConfigSchema = z2.object({
  /** auto: Word (Windows) o LibreOffice; docker solo si se pide aquí de forma explícita. */
  engine: z2.enum(["auto", "word", "libreoffice", "docker", "none"]).default("auto"),
  /** Imagen con LibreOffice para engine: docker. */
  image: z2.string().min(1).optional()
});
var stringOrDateSchema = z2.union([
  z2.string().min(1),
  z2.date().transform((d) => d.toISOString().slice(0, 10))
]);
function createCommitSchema(locale) {
  const m = getStrings(locale).manifest;
  return z2.string({
    error: (issue) => issue.input === void 0 ? m.commitRequired : m.commitMustBeQuoted
  }).min(1);
}
var personRefSchema = z2.object({
  name: z2.string().min(1),
  role: z2.string().min(1).optional()
});
var contactSchema = z2.object({
  role: z2.string().min(1),
  name: z2.string().min(1),
  phone: z2.string().optional(),
  email: z2.string().optional(),
  /** The support channel the documents print. */
  support: z2.boolean().optional()
});
var environmentSchema = z2.object({
  name: z2.string().min(1),
  url: z2.string().min(1),
  note: z2.string().optional(),
  /** Trial platform that is not the client's destination; its details are in delivery.plan.temporary. */
  temporary: z2.boolean().optional()
});
var technicalDeliverableSchema = z2.object({
  name: z2.string().min(1),
  detail: z2.string().optional()
});
var unknown = z2.literal("unknown");
var optionalText = z2.string().min(1).optional();
var planSchema = z2.object({
  destination: z2.union([
    unknown,
    z2.object({
      type: z2.enum(DESTINATIONS),
      service: optionalText,
      system: optionalText,
      domain: optionalText,
      https: optionalText,
      operator: optionalText,
      distribution: optionalText
    })
  ]).optional(),
  temporary: z2.union([unknown, z2.literal("none"), z2.object({ platform: optionalText, until: stringOrDateSchema.optional(), moveData: z2.enum(["yes", "no"]).optional() })]).optional(),
  handover: z2.union([unknown, z2.enum(["source", "running", "both"])]).optional(),
  accounts: z2.union([unknown, z2.literal("none"), z2.array(z2.object({ service: z2.string().min(1), owner: optionalText, payer: optionalText }))]).optional(),
  support: z2.union([unknown, z2.object({ duration: optionalText, start: optionalText, covered: optionalText, excluded: optionalText, hours: optionalText, response: optionalText })]).optional(),
  acceptance: z2.union([
    unknown,
    z2.object({
      testers: z2.array(z2.object({ name: z2.string().min(1), role: optionalText })).optional(),
      where: optionalText,
      from: stringOrDateSchema.optional(),
      to: stringOrDateSchema.optional()
    })
  ]).optional()
});
function createDeliverySchema(locale) {
  const m = getStrings(locale).manifest;
  const membersFormat = (issue) => issue.input === void 0 ? void 0 : m.providerMembersFormat;
  const withInternalClient = (input) => {
    if (!input || typeof input !== "object") return input;
    const d = input;
    if (d.internal !== true || d.client !== void 0) return input;
    const provider = d.provider;
    return { ...d, client: { organization: typeof provider?.name === "string" && provider.name ? provider.name : "-" } };
  };
  return z2.preprocess(withInternalClient, z2.object({
    /** Internal delivery: no client data, no signatures, and procedures need no `Quién` block. */
    internal: z2.boolean().optional(),
    codePrefix: z2.string().min(1, m.codePrefixRequired),
    product: z2.object({
      name: z2.string().min(1),
      version: z2.string().min(1)
    }),
    source: z2.object({
      repo: z2.string().min(1).default("../.."),
      commit: createCommitSchema(locale),
      branch: z2.string().min(1).optional()
    }).optional(),
    /** Commit of the previous delivery: the start of the range listed by [[CAMBIOS]] (last tag when absent). `root`: first delivery, the whole history up to the delivered commit. */
    previousCommit: z2.string().min(1).optional(),
    client: z2.object({
      organization: z2.string().min(1),
      representative: personRefSchema.optional(),
      /** Tax identifier of the organization (shown in [[PARTES]]). */
      taxId: z2.string().min(1).optional(),
      address: z2.string().min(1).optional()
    }),
    approver: personRefSchema.optional(),
    provider: z2.object({
      name: z2.string().min(1),
      taxId: z2.string().min(1).optional(),
      address: z2.string().min(1).optional(),
      members: z2.array(z2.string({ error: membersFormat }).min(1), { error: membersFormat }).default([])
    }),
    contacts: z2.array(contactSchema).default([]),
    environments: z2.array(environmentSchema).default([]),
    dates: z2.object({
      delivery: stringOrDateSchema,
      signature: stringOrDateSchema.optional()
    }),
    technicalDeliverables: z2.array(technicalDeliverableSchema).default([]),
    plan: planSchema.optional(),
    /** Optional data the person declared as not applying ("client.taxId"). Absent and not listed here: still undecided. */
    notApplicable: z2.array(z2.string().min(1)).optional()
  }));
}
var deliverySchema = createDeliverySchema("es");
var documentEntrySchema = z2.object({
  type: documentTypeSchema,
  version: z2.string().min(1).default("1.0"),
  status: documentStatusSchema.default("draft"),
  title: z2.string().min(1).optional(),
  audience: z2.string().min(1).optional(),
  chapterPageBreak: z2.boolean().optional(),
  /** For `type: personalizado` and additional user manuals: slug that keys the document (folder, variables, CLI). */
  id: z2.string().optional(),
  /** Same documents: short uppercase sigla used in the document code. */
  code: z2.string().optional(),
  /** Only user manuals: which screen they show (absent: computer). */
  view: z2.enum(MANUAL_VIEWS).optional(),
  /** Only user manuals: the application it covers, when the package has one manual per application. */
  application: z2.string().min(1).optional(),
  /** false: the document is out of this delivery. Its files stay; nothing builds, checks or cites it. */
  included: z2.boolean().optional()
});
function createManifestSchema(locale) {
  useValidationLanguage(locale);
  const m = getStrings(locale).manifest;
  return z2.object({
    locale: z2.enum(["es", "en"]).default("es"),
    brand: brandSchema.default({
      primaryColor: "#1F3A5F",
      font: "Calibri"
    }),
    app: createAppSchema(locale).prefault({
      viewport: { width: 1366, height: 800 },
      roles: []
    }),
    delivery: createDeliverySchema(locale),
    dependencies: dependenciesConfigSchema.optional(),
    schema: schemaConfigSchema.optional(),
    api: apiConfigSchema.optional(),
    facts: factsConfigSchema.optional(),
    pdf: pdfConfigSchema.optional(),
    tools: toolsConfigSchema.optional(),
    documents: z2.array(documentEntrySchema).default([])
  }).superRefine((manifest, ctx) => {
    const seen = /* @__PURE__ */ new Set();
    const siglas = /* @__PURE__ */ new Set();
    manifest.documents.forEach((doc, idx) => {
      if (doc.type === CUSTOM_DOCUMENT_TYPE) {
        for (const message of customDocumentProblems(manifest.locale, doc)) {
          ctx.addIssue({ code: z2.ZodIssueCode.custom, path: ["documents", idx], message });
        }
      } else if (doc.type === "manual-usuario" && (doc.id !== void 0 || doc.code !== void 0)) {
        for (const message of customDocumentProblems(manifest.locale, doc)) {
          ctx.addIssue({ code: z2.ZodIssueCode.custom, path: ["documents", idx], message });
        }
      } else if (doc.id !== void 0 || doc.code !== void 0) {
        ctx.addIssue({
          code: z2.ZodIssueCode.custom,
          path: ["documents", idx],
          message: m.customFieldsOnlyCustom(doc.type)
        });
      }
      if (doc.type !== "manual-usuario" && (doc.view !== void 0 || doc.application !== void 0)) {
        ctx.addIssue({ code: z2.ZodIssueCode.custom, path: ["documents", idx], message: m.manualFieldsOnlyManual(doc.type) });
      }
      const resolved = resolveDocumentEntry(doc, manifest.locale);
      const isDuplicateKey = Boolean(resolved.key && seen.has(resolved.key));
      if (isDuplicateKey) {
        ctx.addIssue({
          code: z2.ZodIssueCode.custom,
          path: ["documents", idx, doc.id !== void 0 ? "id" : "type"],
          message: m.duplicateDocType(resolved.key)
        });
      }
      if (resolved.sigla && siglas.has(resolved.sigla) && !isDuplicateKey) {
        ctx.addIssue({
          code: z2.ZodIssueCode.custom,
          path: ["documents", idx, doc.code !== void 0 ? "code" : "type"],
          message: m.customCodeDuplicate(resolved.sigla)
        });
      }
      if (resolved.key) seen.add(resolved.key);
      if (resolved.sigla) siglas.add(resolved.sigla);
    });
  });
}
var handoverManifestSchema = createManifestSchema("es");
function loadManifest(manifestPath) {
  const resolved = path3.resolve(manifestPath);
  const defaultM = getStrings("es").manifest;
  if (!fs3.existsSync(resolved)) {
    throw new ConfigError(resolved, defaultM.fileNotFound);
  }
  let raw;
  try {
    const content = fs3.readFileSync(resolved, "utf8");
    raw = YAML2.parse(content);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    throw new ConfigError(resolved, defaultM.yamlParseError(msg));
  }
  if (raw === null || raw === void 0 || typeof raw !== "object") {
    throw new ConfigError(resolved, defaultM.mustBeMapping);
  }
  const locale = "locale" in raw && raw.locale === "en" ? "en" : "es";
  const m = getStrings(locale).manifest;
  const parsed = createManifestSchema(locale).safeParse(raw);
  if (!parsed.success) {
    const details = parsed.error.issues.map((issue) => {
      const field = issue.path.length > 0 ? issue.path.join(".") : "<root>";
      return `  - ${field}: ${issue.message}`;
    }).join("\n");
    throw new ConfigError(resolved, m.validationFailed(details));
  }
  setConfiguredTools(parsed.data.tools, path3.dirname(resolved));
  return parsed.data;
}
function manifestToConfig(manifest) {
  return {
    locale: manifest.locale,
    organization: manifest.delivery.client.organization,
    author: manifest.delivery.provider.name,
    ...manifest.delivery.internal ? { internal: true } : {},
    brand: manifest.brand,
    app: manifest.app
  };
}
function hasPackageManifest(dir) {
  return [MANIFEST_FILENAME, LEGACY_CONFIG_FILENAME].some((name) => fs3.existsSync(path3.join(path3.resolve(dir), name)));
}
function loadPackage(dir) {
  const packageDir = path3.resolve(dir);
  const manifestPath = path3.join(packageDir, MANIFEST_FILENAME);
  if (fs3.existsSync(manifestPath)) {
    const manifest = loadManifest(manifestPath);
    const config = manifestToConfig(manifest);
    const resolved = manifest.documents.map((doc) => {
      const r = resolveDocumentEntry(doc, manifest.locale);
      return {
        type: r.key,
        custom: r.custom,
        code: documentCodeFromSigla(manifest.delivery.codePrefix, r.sigla),
        version: doc.version,
        status: doc.status,
        title: r.title,
        audience: doc.audience,
        chapterPageBreak: r.chapterPageBreak,
        ...r.landscape ? { landscape: true } : {},
        ...r.userManual ? { userManual: true } : {},
        ...doc.view ? { view: doc.view } : {},
        ...doc.application ? { application: doc.application } : {},
        dir: path3.join(packageDir, "documents", r.key),
        relDir: `documents/${r.key}`,
        included: doc.included !== false
      };
    });
    return {
      mode: "manifest",
      dir: packageDir,
      configFile: MANIFEST_FILENAME,
      configPath: manifestPath,
      manifest,
      config,
      documents: resolved.filter((d) => d.included).map(({ included: _, ...d }) => d),
      excluded: resolved.filter((d) => !d.included).map(({ included: _, ...d }) => d)
    };
  }
  const legacyPath = path3.join(packageDir, LEGACY_CONFIG_FILENAME);
  if (fs3.existsSync(legacyPath)) {
    const config = loadConfig(legacyPath);
    return {
      mode: "legacy",
      dir: packageDir,
      configFile: LEGACY_CONFIG_FILENAME,
      configPath: legacyPath,
      config,
      excluded: [],
      documents: [
        {
          type: "manual-usuario",
          code: "",
          version: "1.0",
          status: "draft",
          title: DOCUMENT_CATALOG["manual-usuario"].titles[config.locale],
          userManual: true,
          chapterPageBreak: true,
          dir: path3.join(packageDir, "manual-usuario"),
          relDir: "manual-usuario"
        }
      ]
    };
  }
  throw new ConfigError(
    manifestPath,
    getStrings("es").manifest.neitherConfigExists(MANIFEST_FILENAME, LEGACY_CONFIG_FILENAME)
  );
}
function addDocumentToManifest(manifestPath, entry2) {
  const resolved = path3.resolve(manifestPath);
  const content = fs3.readFileSync(resolved, "utf8");
  const doc = YAML2.parseDocument(content, { keepSourceTokens: true });
  if (doc.errors.length > 0) {
    const rawLocale = doc.get("locale");
    const locale = rawLocale === "en" ? "en" : "es";
    throw new ConfigError(resolved, getStrings(locale).manifest.yamlParseError(doc.errors[0].message));
  }
  const existing = doc.get("documents", true);
  if (isSeq(existing)) {
    for (const item of existing.items) {
      if (item && typeof item === "object" && "get" in item) {
        const map = item;
        const t = map.get("type");
        if (entry2.id !== void 0) {
          if (map.get("id") === entry2.id) return false;
        } else if (t === entry2.type && !map.has("id")) {
          return false;
        }
      }
    }
  }
  const itemMap = doc.createNode({
    type: entry2.type,
    ...entry2.id !== void 0 ? { id: entry2.id } : {},
    ...entry2.title !== void 0 ? { title: entry2.title } : {},
    ...entry2.code !== void 0 ? { code: entry2.code } : {},
    ...entry2.chapterPageBreak !== void 0 ? { chapterPageBreak: entry2.chapterPageBreak } : {},
    ...entry2.view !== void 0 ? { view: entry2.view } : {},
    ...entry2.application !== void 0 ? { application: entry2.application } : {},
    version: entry2.version ?? "1.0",
    status: entry2.status ?? "draft"
  });
  itemMap.flow = true;
  if (isSeq(existing) && !existing.flow && existing.items.length > 0 && existing.range) {
    const firstItem = existing.items[0];
    const lastItem = existing.items[existing.items.length - 1];
    if (firstItem?.range && lastItem?.range) {
      const eol = content.includes("\r\n") ? "\r\n" : "\n";
      const firstLineStart = content.lastIndexOf("\n", firstItem.range[0]) + 1;
      const indentMatch = /^([ \t]*)/.exec(content.slice(firstLineStart));
      const indent = indentMatch ? indentMatch[1] : "  ";
      const insertPos = lastItem.range[2];
      const needsLeadingEol = insertPos > 0 && content[insertPos - 1] !== "\n";
      const itemText = new YAML2.Document(itemMap).toString({ lineWidth: 0 }).trim();
      const insertion = `${needsLeadingEol ? eol : ""}${indent}- ${itemText}${eol}`;
      const updated = content.slice(0, insertPos) + insertion + content.slice(insertPos);
      fs3.writeFileSync(resolved, updated, "utf8");
      return true;
    }
  }
  if (isSeq(existing)) {
    existing.add(itemMap);
  } else {
    const seq = new YAMLSeq();
    seq.add(itemMap);
    doc.set("documents", seq);
  }
  fs3.writeFileSync(resolved, doc.toString(), "utf8");
  return true;
}
function findDocumentItem(list, key) {
  return list.items.find((i) => isMap(i) && (i.get("id") ?? i.get("type")) === key);
}
function setManualFields(manifestPath, key, fields) {
  const original = fs3.readFileSync(manifestPath, "utf8");
  let content = original;
  for (const [name, value] of Object.entries(fields)) {
    if (value === void 0) continue;
    const doc = YAML2.parseDocument(content);
    const list = doc.get("documents", true);
    if (doc.errors.length > 0 || !isSeq(list)) return "unknown";
    const item = findDocumentItem(list, key);
    if (!item?.range || item.get("type") !== "manual-usuario") return "unknown";
    content = editEntry(content, item, name, name === "view" && value === "computer" ? null : value);
  }
  if (content === original) return "unchanged";
  createManifestSchema(YAML2.parse(content)?.locale === "en" ? "en" : "es").parse(YAML2.parse(content));
  fs3.writeFileSync(manifestPath, content, "utf8");
  return "changed";
}
function editEntry(content, item, name, value) {
  const [start, valueEnd] = item.range;
  const entry2 = content.slice(start, valueEnd);
  const eol = content.includes("\r\n") ? "\r\n" : "\n";
  const current = item.get(name, true);
  const text3 = value === null ? "" : /^[a-z-]+$/.test(value) ? value : JSON.stringify(value);
  if (isScalar(current) && current.range) {
    if (value !== null) {
      return current.value === value ? content : content.slice(0, current.range[0]) + text3 + content.slice(current.range[1]);
    }
    const cut = item.flow ? entry2.replace(new RegExp(`,\\s*${name}\\s*:\\s*[\\w-]+`), "") : entry2.replace(new RegExp(`\\r?\\n[ \\t]+${name}[ \\t]*:[^\\r\\n]*`), "");
    return content.slice(0, start) + cut + content.slice(valueEnd);
  }
  if (value === null) return content;
  if (item.flow) {
    const brace = start + entry2.lastIndexOf("}");
    const head = content.slice(0, brace).replace(/\s+$/, "");
    return `${head}, ${name}: ${text3}${content.slice(head.length)}`;
  }
  const lineStart = content.lastIndexOf("\n", start) + 1;
  const indent = " ".repeat(start - lineStart);
  const last = start + entry2.replace(/\s+$/, "").length;
  const newline = content.indexOf("\n", last);
  const at = newline < 0 ? content.length : newline + 1;
  return `${content.slice(0, at)}${newline < 0 ? eol : ""}${indent}${name}: ${text3}${eol}${content.slice(at)}`;
}
function setDocumentIncluded(manifestPath, key, included) {
  const content = fs3.readFileSync(manifestPath, "utf8");
  const doc = YAML2.parseDocument(content);
  const list = doc.get("documents", true);
  if (doc.errors.length > 0 || !isSeq(list)) return "unknown";
  const item = findDocumentItem(list, key);
  if (!item?.range) return "unknown";
  if (item.get("included") !== false === included) return "unchanged";
  const [start, valueEnd] = item.range;
  const entry2 = content.slice(start, valueEnd);
  const eol = content.includes("\r\n") ? "\r\n" : "\n";
  let next;
  const current = item.get("included", true);
  if (isScalar(current) && current.range) {
    const cut = item.flow ? entry2.replace(/,\s*included\s*:\s*false/, "") : entry2.replace(/\r?\n[ \t]+included[ \t]*:[ \t]*false(?=[ \t]*(?:\r?\n|$))/, "");
    next = included && cut !== entry2 ? content.slice(0, start) + cut + content.slice(valueEnd) : content.slice(0, current.range[0]) + String(included) + content.slice(current.range[1]);
  } else if (item.flow) {
    const brace = start + entry2.lastIndexOf("}");
    const head = content.slice(0, brace).replace(/\s+$/, "");
    next = `${head}, included: false${content.slice(head.length)}`;
  } else {
    const lineStart = content.lastIndexOf("\n", start) + 1;
    const indent = " ".repeat(start - lineStart);
    const last = start + entry2.replace(/\s+$/, "").length;
    const newline = content.indexOf("\n", last);
    const at = newline < 0 ? content.length : newline + 1;
    next = `${content.slice(0, at)}${newline < 0 ? eol : ""}${indent}included: false${eol}${content.slice(at)}`;
  }
  createManifestSchema(doc.get("locale") === "en" ? "en" : "es").parse(YAML2.parse(next));
  fs3.writeFileSync(manifestPath, next, "utf8");
  return "changed";
}
var DEFAULT_MANIFEST_YAML = `# Manifiesto de entrega de handover-kit
locale: es                    # es | en: textos del documento (\xABFigura\xBB, \xABTabla\xBB, \xABP\xE1gina\xBB, \xABContenido\xBB)
brand:
  primaryColor: "#1F3A5F"     # t\xEDtulos y encabezados de tabla (hex de 6 d\xEDgitos)
  # logo: assets/logo.png     # opcional; ruta relativa a docs/handover/
  # referenceDoc: assets/plantilla-cliente.docx  # opcional; reutiliza estilos, m\xE1rgenes, encabezados y pies de un .docx/.dotx
  # referenceHeaders: true      # false = no copiar encabezados y pies de la plantilla
  # tableHeaderColor: "#1F3A5F" # relleno del encabezado de tabla (por defecto: color de T\xEDtulo 1 de la plantilla o primaryColor)
  font: Calibri
app:
  baseUrl: http://localhost:3000
  viewport:
    width: 1366
    height: 800
    # scale: 2                 # nitidez de las capturas de computadora (1 a 4); no cambia el tama\xF1o impreso
  roles:                      # credenciales SOLO por variables de entorno, nunca en este archivo
    - id: admin
      name: Administrador
      userEnv: HANDOVER_ADMIN_USER
      passwordEnv: HANDOVER_ADMIN_PASSWORD

delivery:
  # internal: true            # entrega interna: sin datos del cliente ni firmas, y \xABQui\xE9n\xBB opcional
  codePrefix: "<PREFIJO>"     # c\xF3digos autom\xE1ticos: <PREFIJO>-MU-001
  product:
    name: "<Nombre del sistema>"
    version: "<1.0>"
  source:
    repo: ../..
    commit: "<commit>"
    branch: main
  client:
    organization: "<Nombre de la organizaci\xF3n>"
    taxId: "<Identificador fiscal>"      # opcional; lo usa el acta de entrega ({{client.taxId}})
    address: "<Domicilio legal>"         # opcional; lo usa el acta de entrega ({{client.address}})
    representative:
      name: "<Nombre del representante>"
      role: "<Cargo>"
  approver:
    name: "<Nombre de quien aprueba>"
    role: "<Cargo>"
  provider:
    name: "<Equipo de entrega>"
    members: []               # lista de textos, p. ej.: ["Nombre Apellido (Rol)"]
  contacts: []
  environments: []
  dates:
    delivery: "<AAAA-MM-DD>"
    signature: "<AAAA-MM-DD>"
  technicalDeliverables: []

documents:                    # el orden es el del acta de entrega
  - { type: manual-usuario, version: "1.0", status: draft }
`;
function buildManifestYamlFromLegacy(config) {
  const brandObj = {
    primaryColor: config.brand.primaryColor
  };
  if (config.brand.logo) {
    brandObj.logo = config.brand.logo;
  }
  if (config.brand.referenceDoc) {
    brandObj.referenceDoc = config.brand.referenceDoc;
  }
  if (config.brand.referenceHeaders !== void 0) {
    brandObj.referenceHeaders = config.brand.referenceHeaders;
  }
  if (config.brand.tableHeaderColor) {
    brandObj.tableHeaderColor = config.brand.tableHeaderColor;
  }
  brandObj.font = config.brand.font;
  const appObj = {};
  if (config.app.baseUrl) {
    appObj.baseUrl = config.app.baseUrl;
  }
  appObj.viewport = config.app.viewport;
  appObj.roles = config.app.roles;
  const headerObj = {
    locale: config.locale,
    brand: brandObj,
    app: appObj
  };
  const deliveryObj = {
    codePrefix: "<PREFIJO>",
    product: {
      name: "<Nombre del sistema>",
      version: "<1.0>"
    },
    source: {
      repo: "../..",
      commit: "<commit>",
      branch: "main"
    },
    client: {
      organization: config.organization,
      taxId: "<Identificador fiscal>",
      address: "<Domicilio legal>",
      representative: {
        name: "<Nombre del representante>",
        role: "<Cargo>"
      }
    },
    approver: {
      name: "<Nombre de quien aprueba>",
      role: "<Cargo>"
    },
    provider: {
      name: config.author || "<Equipo de entrega>",
      members: []
    },
    contacts: [],
    environments: [],
    dates: {
      delivery: "<AAAA-MM-DD>",
      signature: "<AAAA-MM-DD>"
    },
    technicalDeliverables: []
  };
  const headerYaml = YAML2.stringify(headerObj).trimEnd();
  const deliveryDoc = new YAML2.Document({ delivery: deliveryObj });
  const commitNode = deliveryDoc.getIn(["delivery", "source", "commit"], true);
  if (YAML2.isScalar(commitNode)) {
    commitNode.type = YAML2.Scalar.QUOTE_DOUBLE;
  }
  const deliveryYaml = deliveryDoc.toString().trimEnd();
  return `# Manifiesto de entrega de handover-kit (migrado desde ${LEGACY_CONFIG_FILENAME})
${headerYaml}

${deliveryYaml}

documents:
  - { type: manual-usuario, version: "1.0", status: draft }
`;
}

// src/manual/parse.ts
import fs22 from "fs";
import path24 from "path";

// src/diagrams/paths.ts
import { createHash as createHash5 } from "crypto";
import fs21 from "fs";

// src/diagrams/flow/sources.ts
import { createHash as createHash4 } from "crypto";
import fs20 from "fs";
import path23 from "path";
import { imageSize } from "image-size";
import YAML13 from "yaml";

// src/shared-images.ts
import fs19 from "fs";
import path22 from "path";

// src/document.ts
import fs18 from "fs";
import path21 from "path";

// src/acceptance.ts
import { createHash } from "crypto";
import fs4 from "fs";
import path4 from "path";
import YAML3 from "yaml";
import { z as z3 } from "zod";
var ACCEPTANCE_FILENAME = "acceptance.yaml";
var CASE_ID_RE = /^PA-\d{3,}$/;
var OBSERVATION_ID_RE = /^OBS-\d{3,}$/;
var RECORDED_RESULTS = ["pass", "fail", "na"];
var OBSERVATION_SEVERITIES = ["critical", "medium", "low"];
var OBSERVATION_STATUSES = ["open", "resolved"];
var text = z3.string().nullish().transform((v) => v === null || v === void 0 || v === "" ? void 0 : v);
var dateText = z3.union([z3.string(), z3.date().transform((d) => d.toISOString().slice(0, 10))]).nullish().transform((v) => v === null || v === void 0 || v === "" ? void 0 : v);
var caseRecordSchema = z3.object({
  result: z3.enum(RECORDED_RESULTS).nullish().transform((v) => v ?? void 0),
  actual: text,
  tester: text,
  date: dateText,
  evidence: text
});
var observationRecordSchema = z3.object({
  id: z3.string().regex(OBSERVATION_ID_RE),
  case: z3.string().regex(CASE_ID_RE),
  description: z3.string().min(1),
  severity: z3.enum(OBSERVATION_SEVERITIES),
  action: text,
  status: z3.enum(OBSERVATION_STATUSES).default("open"),
  finding: z3.string().regex(/^H-\d{3,}$/).nullish().transform((v) => v ?? void 0)
});
var acceptanceFileSchema = z3.object({
  cases: z3.record(z3.string().regex(CASE_ID_RE), caseRecordSchema).nullish().transform((v) => v ?? {}),
  observations: z3.array(observationRecordSchema).nullish().transform((v) => v ?? [])
}).superRefine((file, ctx) => {
  const seen = /* @__PURE__ */ new Set();
  file.observations.forEach((o, idx) => {
    if (seen.has(o.id)) {
      ctx.addIssue({ code: z3.ZodIssueCode.custom, path: ["observations", idx, "id"], message: `duplicate id ${o.id}` });
    }
    seen.add(o.id);
  });
});
var AcceptanceError = class extends Error {
  constructor(acceptancePath2, message) {
    super(`Invalid acceptance record (${acceptancePath2}): ${message}`);
    this.acceptancePath = acceptancePath2;
    this.name = "AcceptanceError";
  }
  acceptancePath;
};
function sha256Buffer(buf) {
  return createHash("sha256").update(buf).digest("hex");
}
function acceptancePath(pkgDir) {
  return path4.join(path4.resolve(pkgDir), ACCEPTANCE_FILENAME);
}
function parseAcceptanceText(raw, filePath) {
  const doc = YAML3.parseDocument(raw);
  if (doc.errors.length > 0) {
    throw new AcceptanceError(filePath, doc.errors.map((e) => e.message).join("; "));
  }
  const parsed = acceptanceFileSchema.safeParse(doc.toJS() ?? {});
  if (!parsed.success) {
    const details = parsed.error.issues.map((i) => `${i.path.join(".") || "<root>"}: ${i.message}`).join("; ");
    throw new AcceptanceError(filePath, details);
  }
  return { doc, data: parsed.data };
}
function loadAcceptance(pkgDir) {
  const file = acceptancePath(pkgDir);
  if (!fs4.existsSync(file)) {
    return { exists: false, etag: null, raw: "", data: { cases: {}, observations: [] } };
  }
  const buf = fs4.readFileSync(file);
  const raw = buf.toString("utf8");
  const { data } = parseAcceptanceText(raw, file);
  return { exists: true, etag: sha256Buffer(buf), raw, data };
}
var SECTION_5_RE = /^5(?:[.)]|\s|$)/;
var PRIORITY_RE = /^\*{0,2}(Critical|Cr[ií]tic[oa]|Normal)\b\*{0,2}\s*[.:]?\*{0,2}\s*/i;
var STEPS_HEADER_RE = /^(pasos|steps)$/i;
var EXPECTED_HEADER_RE = /^(resultado esperado|expected result)$/i;
var TRACE_HEADER_RE = /^(trazabilidad|traceability)\b/i;
var CASE_HEADING_RE = /^\**(PA-\d{3,})\**(?:\s*[-\u2013\u2014:]\s*(.*))?$/;
var FIELD_LABELS = {
  prioridad: "priority",
  priority: "priority",
  trazabilidad: "traceability",
  traceability: "traceability",
  precondiciones: "preconditions",
  preconditions: "preconditions",
  pasos: "steps",
  steps: "steps",
  "resultado esperado": "expected",
  "expected result": "expected",
  objetivo: "objective",
  objective: "objective"
};
var plainText = (inlines) => inlines.map((n) => n.text).join("").trim();
function labelledItem(inlines) {
  const [first, ...rest] = inlines;
  if (first?.type !== "bold") return null;
  let label = first.text.trim();
  let value = plainText(rest);
  if (label.endsWith(":")) label = label.slice(0, -1);
  else if (value.startsWith(":")) value = value.slice(1).trim();
  else return null;
  return { label: label.trim().toLowerCase(), value };
}
function fillCase(target, fields) {
  const value = (field, separator) => fields[field]?.join(separator).trim() || null;
  const priority = PRIORITY_RE.exec(value("priority", " ") ?? "");
  target.def.critical = priority ? /^\*{0,2}(Cr|Critical)/i.test(priority[0]) : false;
  target.def.objective ||= value("objective", " ") ?? "";
  target.def.steps = value("steps", "\n");
  target.def.expected = value("expected", " ");
  target.traceability = value("traceability", " ");
}
function scanSection5(blocks) {
  const found = [];
  const seen = /* @__PURE__ */ new Set();
  let inSection = false;
  let group = "";
  let open = null;
  let field = null;
  let numberedSteps = false;
  let nextLine = 0;
  const close = () => {
    if (open) fillCase(open.target, open.fields);
    open = null;
    field = null;
  };
  const append = (text3) => {
    if (open && field && text3) (open.fields[field] ??= []).push(text3);
  };
  for (const block of blocks) {
    if (block.type === "heading") {
      close();
      if (block.level === 2) {
        inSection = SECTION_5_RE.test(block.text.trim());
        group = block.text.trim();
        continue;
      }
      if (!inSection) continue;
      const match = CASE_HEADING_RE.exec(block.text.trim());
      if (!match) {
        group = block.text.trim();
        continue;
      }
      const id = match[1];
      if (seen.has(id)) continue;
      seen.add(id);
      const objective = (match[2] ?? "").replace(/\*\*/g, "").trim();
      const target = {
        def: { id, group, objective, critical: false, steps: null, expected: null },
        traceability: null
      };
      found.push(target);
      open = { target, fields: {} };
      numberedSteps = false;
      continue;
    }
    if (!inSection) continue;
    if (open && block.type === "list_item") {
      nextLine = block.line + 1;
      const labelled = block.level === 0 ? labelledItem(block.inlines) : null;
      const text3 = plainText(block.inlines);
      if (labelled) {
        field = FIELD_LABELS[labelled.label] ?? null;
        append(labelled.value);
      } else if (field !== "steps") {
        append(text3);
      } else if (block.ordered) {
        numberedSteps = true;
        append(`${block.number}. ${text3}`);
      } else {
        append(numberedSteps ? `- ${text3}` : `${(open.fields.steps?.length ?? 0) + 1}. ${text3}`);
      }
      continue;
    }
    if (open && block.type === "paragraph" && block.line === nextLine) {
      const lines = field ? open.fields[field] : void 0;
      if (lines?.length) lines[lines.length - 1] += ` ${plainText(block.inlines)}`;
      else append(plainText(block.inlines));
      continue;
    }
    if (open && block.type === "code_block") {
      append(block.lines.join(" ").trim());
      continue;
    }
    if (block.type !== "table") continue;
    const headers = block.headers.map((h) => h.raw.trim());
    const stepsIdx = headers.findIndex((h) => STEPS_HEADER_RE.test(h));
    const expectedIdx = headers.findIndex((h) => EXPECTED_HEADER_RE.test(h));
    const traceIdx = headers.findIndex((h) => TRACE_HEADER_RE.test(h));
    for (const row of block.rows) {
      const id = row[0]?.raw.trim() ?? "";
      if (!CASE_ID_RE.test(id) || seen.has(id)) continue;
      seen.add(id);
      const rawObjective = (row[1]?.raw ?? "").trim();
      const priority = PRIORITY_RE.exec(rawObjective);
      const critical = priority ? /^\*{0,2}(Cr|Critical)/i.test(priority[0]) : false;
      const cell = (idx) => {
        const value = idx >= 0 ? (row[idx]?.raw ?? "").trim() : "";
        return value || null;
      };
      found.push({
        def: {
          id,
          group,
          objective: priority ? rawObjective.slice(priority[0].length).trim() : rawObjective,
          critical,
          steps: cell(stepsIdx),
          expected: cell(expectedIdx)
        },
        traceability: cell(traceIdx)
      });
    }
  }
  close();
  return found;
}
function extractAcceptanceCases(blocks) {
  return scanSection5(blocks).map((r) => r.def);
}
function extractCaseTraceability(blocks) {
  return scanSection5(blocks).map((r) => ({ ...r.def, traceability: r.traceability }));
}
function buildAcceptanceView(defs, data) {
  const observations = data.observations.map((o) => ({
    id: o.id,
    caseId: o.case,
    description: o.description,
    severity: o.severity,
    action: o.action ?? null,
    status: o.status,
    finding: o.finding ?? null
  }));
  const cases = defs.map((def) => {
    const rec = data.cases[def.id];
    const result = rec?.result ?? "pending";
    return {
      id: def.id,
      group: def.group,
      objective: def.objective,
      critical: def.critical,
      steps: def.steps,
      expected: def.expected,
      result,
      actual: rec?.actual ?? null,
      tester: rec?.tester ?? null,
      date: rec?.date ?? null,
      evidence: rec?.evidence ?? null,
      observations: observations.filter((o) => o.caseId === def.id).map((o) => o.id)
    };
  });
  const totals = {
    total: cases.length,
    critical: cases.filter((c) => c.critical).length,
    pass: cases.filter((c) => c.result === "pass").length,
    fail: cases.filter((c) => c.result === "fail").length,
    na: cases.filter((c) => c.result === "na").length,
    pending: cases.filter((c) => c.result === "pending").length,
    criticalPass: cases.filter((c) => c.critical && c.result === "pass").length,
    criticalFail: cases.filter((c) => c.critical && c.result === "fail").length
  };
  const criticalDone = cases.filter((c) => c.critical).every((c) => c.result === "pass" || c.result === "na");
  const criticalOpen = observations.some((o) => o.severity === "critical" && o.status === "open");
  return { cases, observations, totals, criterionMet: cases.length > 0 && criticalDone && !criticalOpen };
}

// src/traceability.ts
var FEATURE_ID_RE = /^CP-\d+$/;
var FEATURE_ID_FIND_RE = /\bCP-\d+\b/g;
var SECTION_4_RE = /^4(?:[.)]|\s|$)/;
var FEATURE_HEADER_RE = /^(caracter[ií]stica(?:\s+a\s+probar)?|feature)\b/i;
var ROLE_HEADER_RE = /^(rol|role)\b/i;
var TRACE_HEADER_RE2 = /^(trazabilidad|traceability)\b/i;
var CASES_HEADER_RE = /^(casos|cases)\b/i;
var PA_RANGE_RE = /\bPA-(\d+)\s+(?:a|to)\s+PA-(\d+)\b/gi;
var PA_SINGLE_RE = /\bPA-\d{3,}\b/g;
var MANUAL_REF_RE = /\{\{\s*ref:([\w-]+)#([\w-]+)\s*\}\}/g;
var APARTADO_REF_RE = /\b(?:apartado|section)\s+[«"“]([^»"”]+)[»"”]/gi;
var HEADING_NUM_PREFIX_RE = /^\d+(?:\.\d+)*\.?\s+/;
var PLACEHOLDER_RE = /<[^>]+>/;
var MAX_RANGE_SPAN = 500;
function expandCaseIds(raw) {
  const cleaned = raw.replace(/<[^>]*>/g, " ");
  const ids = [];
  const seen = /* @__PURE__ */ new Set();
  const add = (id) => {
    if (!seen.has(id)) {
      seen.add(id);
      ids.push(id);
    }
  };
  const withoutRanges = cleaned.replace(PA_RANGE_RE, (_full, a, b) => {
    const start = Number(a);
    const end = Number(b);
    const width = Math.max(3, a.length, b.length);
    if (Number.isFinite(start) && Number.isFinite(end) && start <= end && end - start <= MAX_RANGE_SPAN) {
      for (let n = start; n <= end; n++) {
        add(`PA-${String(n).padStart(width, "0")}`);
      }
      return " ";
    }
    return ` PA-${a.padStart(width, "0")} PA-${b.padStart(width, "0")} `;
  });
  PA_SINGLE_RE.lastIndex = 0;
  let m;
  while ((m = PA_SINGLE_RE.exec(withoutRanges)) !== null) {
    add(m[0]);
  }
  return ids;
}
function extractFeatures(blocks) {
  const features = [];
  const seen = /* @__PURE__ */ new Set();
  let inSection = false;
  for (const block of blocks) {
    if (block.type === "heading" && block.level === 2) {
      inSection = SECTION_4_RE.test(block.text.trim());
      continue;
    }
    if (!inSection || block.type !== "table") continue;
    const headers = block.headers.map((h) => h.raw.trim());
    const nameIdx = headers.findIndex((h) => FEATURE_HEADER_RE.test(h));
    const roleIdx = headers.findIndex((h) => ROLE_HEADER_RE.test(h));
    const traceIdx = headers.findIndex((h) => TRACE_HEADER_RE2.test(h));
    const casesIdx = headers.findIndex((h) => CASES_HEADER_RE.test(h));
    const cell = (row, idx) => idx >= 0 ? (row[idx]?.raw ?? "").trim() : "";
    for (const row of block.rows) {
      const id = row[0]?.raw.trim() ?? "";
      if (!FEATURE_ID_RE.test(id) || seen.has(id)) continue;
      seen.add(id);
      const rawCases = cell(row, casesIdx);
      const caseIds = expandCaseIds(rawCases);
      const role = cell(row, roleIdx) || null;
      const traceability = cell(row, traceIdx) || null;
      features.push({
        id,
        name: cell(row, nameIdx),
        role,
        traceability,
        rawCases,
        caseIds,
        isTemplate: caseIds.length === 0 && PLACEHOLDER_RE.test(rawCases)
      });
    }
  }
  return features;
}
function normalizeTitle(text3) {
  return text3.trim().replace(/\s+/g, " ").toLowerCase();
}
function loadManualHeadings(pkg) {
  return {
    manuals: new Map(pkg.documents.filter(isUserManual).map((d) => [d.type, loadHeadings(d)])),
    keys: /* @__PURE__ */ new Set(["manual-usuario", ...[...pkg.documents, ...pkg.excluded].filter(isUserManual).map((d) => d.type)])
  };
}
function loadHeadings(manualDoc) {
  const byAnchor = /* @__PURE__ */ new Map();
  const byTitle = /* @__PURE__ */ new Map();
  const src = loadDocumentSource(manualDoc.dir, manualDoc.relDir);
  if (!src) return { byAnchor, byTitle };
  for (const block of parseManual(src.markdown).blocks) {
    if (block.type !== "heading") continue;
    const text3 = block.text.trim();
    if (block.anchor && !byAnchor.has(block.anchor)) {
      byAnchor.set(block.anchor, text3);
    }
    const fullKey = normalizeTitle(text3);
    if (!byTitle.has(fullKey)) byTitle.set(fullKey, text3);
    const bare = text3.replace(HEADING_NUM_PREFIX_RE, "");
    const bareKey = normalizeTitle(bare);
    if (bareKey && !byTitle.has(bareKey)) byTitle.set(bareKey, text3);
  }
  return { byAnchor, byTitle };
}
function other(key) {
  return key && key !== "manual-usuario" ? { document: key } : {};
}
function extractManualRefs(text3, index) {
  if (!text3) return [];
  const refs = [];
  const seen = /* @__PURE__ */ new Set();
  MANUAL_REF_RE.lastIndex = 0;
  let m;
  while ((m = MANUAL_REF_RE.exec(text3)) !== null) {
    const [, document, anchor2] = m;
    if (!index.keys.has(document)) continue;
    const key = `anchor:${document}#${anchor2}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const heading = index.manuals.get(document)?.byAnchor.get(anchor2) ?? null;
    refs.push({ anchor: anchor2, ...other(document), raw: m[0], heading, missing: heading === null });
  }
  APARTADO_REF_RE.lastIndex = 0;
  while ((m = APARTADO_REF_RE.exec(text3)) !== null) {
    const title = m[1].trim();
    if (!title || PLACEHOLDER_RE.test(title)) continue;
    const key = `title:${normalizeTitle(title)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const found = [...index.manuals].find(([, h]) => h.byTitle.has(normalizeTitle(title)));
    const heading = found?.[1].byTitle.get(normalizeTitle(title)) ?? null;
    refs.push({ anchor: null, ...other(found?.[0]), raw: m[0], heading, missing: heading === null });
  }
  return refs;
}
function extractFeatureIds(text3) {
  if (!text3) return [];
  const ids = [];
  const seen = /* @__PURE__ */ new Set();
  FEATURE_ID_FIND_RE.lastIndex = 0;
  let m;
  while ((m = FEATURE_ID_FIND_RE.exec(text3)) !== null) {
    if (!seen.has(m[0])) {
      seen.add(m[0]);
      ids.push(m[0]);
    }
  }
  return ids;
}
function computeCoverage(cases, hasOpenCriticalObs) {
  if (cases.length === 0) return "untested";
  if (cases.some((c) => c.result === "fail") || hasOpenCriticalObs) return "failed";
  if (cases.some((c) => c.result === "pending")) return "partial";
  const criticalDone = cases.filter((c) => c.critical).every((c) => c.result === "pass" || c.result === "na");
  return criticalDone ? "covered" : "failed";
}
function emptyMatrix() {
  return {
    hasFeatures: false,
    isTemplate: false,
    features: [],
    cases: [],
    inconsistencies: [],
    missingManualRefs: []
  };
}
function buildTraceability(pkg, options = {}) {
  const acceptanceDoc = pkg.documents.find((d) => d.type === "pruebas-aceptacion");
  let rawMarkdown = options.sourceMarkdown;
  if (rawMarkdown === void 0) {
    if (!acceptanceDoc) return emptyMatrix();
    const src = loadDocumentSource(acceptanceDoc.dir, acceptanceDoc.relDir);
    if (!src) return emptyMatrix();
    rawMarkdown = src.markdown;
  }
  const blocks = parseManual(rawMarkdown).blocks;
  const featureDefs = extractFeatures(blocks);
  const caseDefs = extractCaseTraceability(blocks);
  let acceptanceData;
  if (options.acceptance !== void 0) {
    acceptanceData = options.acceptance ?? { cases: {}, observations: [] };
  } else {
    try {
      acceptanceData = loadAcceptance(pkg.dir).data;
    } catch {
      acceptanceData = { cases: {}, observations: [] };
    }
  }
  const view = buildAcceptanceView(caseDefs, acceptanceData);
  const caseRefById = /* @__PURE__ */ new Map();
  const allCaseRefs = view.cases.map((c) => {
    const ref = { id: c.id, critical: c.critical, result: c.result };
    caseRefById.set(c.id, ref);
    return ref;
  });
  const headingIndex = loadManualHeadings(pkg);
  const featureDefById = new Map(featureDefs.map((f) => [f.id, f]));
  const referencedCaseIds = /* @__PURE__ */ new Set();
  const inconsistencies = [];
  const missingManualRefs = [];
  const seenMissingRef = /* @__PURE__ */ new Set();
  const recordMissingRef = (ref, featureId, caseId) => {
    const key = `${featureId ?? ""}|${caseId ?? ""}|${ref.anchor ? `${ref.document ?? ""}#${ref.anchor}` : ref.raw}`;
    if (seenMissingRef.has(key)) return;
    seenMissingRef.add(key);
    missingManualRefs.push({
      ...featureId ? { featureId } : {},
      ...caseId ? { caseId } : {},
      ref
    });
  };
  const caseDefById = new Map(caseDefs.map((c) => [c.id, c]));
  const features = featureDefs.map((fDef) => {
    const cases = [];
    for (const paId of fDef.caseIds) {
      referencedCaseIds.add(paId);
      const ref = caseRefById.get(paId);
      if (ref) {
        cases.push(ref);
      } else {
        inconsistencies.push({ kind: "case-missing", featureId: fDef.id, caseId: paId });
      }
    }
    const caseIdSet = new Set(cases.map((c) => c.id));
    const featureObs = view.observations.filter((o) => caseIdSet.has(o.caseId));
    const hasOpenCriticalObs = featureObs.some(
      (o) => o.severity === "critical" && o.status === "open"
    );
    const findingIds = [];
    const seenFindings = /* @__PURE__ */ new Set();
    for (const obs of featureObs) {
      if (obs.finding && !seenFindings.has(obs.finding)) {
        seenFindings.add(obs.finding);
        findingIds.push(obs.finding);
      }
    }
    const collectedRefs = [];
    const seenRefs = /* @__PURE__ */ new Set();
    const pushRefs = (list) => {
      for (const r of list) {
        const key = r.anchor ? `anchor:${r.document ?? ""}#${r.anchor}` : `title:${normalizeTitle(r.raw)}`;
        if (!seenRefs.has(key)) {
          seenRefs.add(key);
          collectedRefs.push(r);
        }
      }
    };
    pushRefs(extractManualRefs(fDef.traceability, headingIndex));
    for (const c of cases) {
      const cDef = caseDefById.get(c.id);
      if (cDef) pushRefs(extractManualRefs(cDef.traceability, headingIndex));
    }
    for (const r of collectedRefs) {
      if (r.missing) recordMissingRef(r, fDef.id);
    }
    return {
      id: fDef.id,
      name: fDef.name,
      role: fDef.role,
      caseIds: fDef.caseIds,
      cases,
      manualRefs: collectedRefs.length > 0 ? collectedRefs : null,
      findingIds,
      coverage: computeCoverage(cases, hasOpenCriticalObs)
    };
  });
  for (const cDef of caseDefs) {
    const isOrphan = !referencedCaseIds.has(cDef.id);
    if (isOrphan) {
      inconsistencies.push({ kind: "case-orphan", caseId: cDef.id });
      for (const r of extractManualRefs(cDef.traceability, headingIndex)) {
        if (r.missing) recordMissingRef(r, void 0, cDef.id);
      }
    }
    for (const cpId of extractFeatureIds(cDef.traceability)) {
      const fDef = featureDefById.get(cpId);
      if (!fDef || !fDef.caseIds.includes(cDef.id)) {
        inconsistencies.push({ kind: "inconsistent", featureId: cpId, caseId: cDef.id });
      }
    }
  }
  const hasFeatures = featureDefs.length > 0;
  const isTemplate = hasFeatures && featureDefs.every((f) => f.isTemplate);
  return {
    hasFeatures,
    isTemplate,
    features,
    cases: allCaseRefs,
    inconsistencies,
    missingManualRefs
  };
}

// src/dependencies.ts
import { randomUUID } from "crypto";
import fs7 from "fs";
import path7 from "path";
import YAML4 from "yaml";
import { z as z4 } from "zod";

// src/git.ts
import { execFileSync } from "child_process";
import fs5 from "fs";
import path5 from "path";
function realResolve(p) {
  const resolved = path5.resolve(p);
  try {
    return fs5.realpathSync.native(resolved);
  } catch {
    return resolved;
  }
}
var GitRepoError = class extends Error {
  constructor(message) {
    super(message);
    this.name = "GitRepoError";
  }
};
function readGitInfo(repoDir, locale = "es", excludeDir) {
  const resolvedRepo = realResolve(repoDir);
  try {
    const commit = execFileSync("git", ["rev-parse", "HEAD"], {
      cwd: resolvedRepo,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"]
    }).trim();
    const statusArgs = ["status", "--porcelain", "--", "."];
    if (excludeDir) {
      const topLevel = execFileSync("git", ["rev-parse", "--show-toplevel"], {
        cwd: resolvedRepo,
        encoding: "utf8",
        stdio: ["ignore", "pipe", "pipe"]
      }).trim();
      const realTop = realResolve(topLevel);
      const rel = path5.relative(realTop, realResolve(excludeDir)).replace(/\\/g, "/").replace(/\/+$/, "");
      if (rel && !rel.startsWith("..") && !path5.isAbsolute(rel)) {
        const relFromRepo = path5.relative(resolvedRepo, path5.resolve(topLevel, rel)).replace(/\\/g, "/").replace(/\/+$/, "");
        if (relFromRepo && !relFromRepo.startsWith("..") && !path5.isAbsolute(relFromRepo)) {
          statusArgs.push(`:(exclude)${relFromRepo}`);
        }
      }
    }
    const porcelain = execFileSync("git", statusArgs, {
      cwd: resolvedRepo,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"]
    });
    const rawLines = porcelain.split(/\r?\n/).filter((line) => line.length > 0);
    const dirty = rawLines.length > 0;
    const dirtyFiles = dirty ? rawLines.slice(0, 20).map((line) => line.slice(3).trim()) : void 0;
    return {
      commit,
      dirty,
      ...dirtyFiles ? { dirtyFiles } : {}
    };
  } catch (err) {
    const details = err instanceof Error ? err.message : String(err);
    throw new GitRepoError(getStrings(locale).results.gitRepoError(resolvedRepo, details));
  }
}
function sameCodeTree(repoDir, a, b, packageDir) {
  const run2 = (cwd, args) => execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  if (a.startsWith("-") || b.startsWith("-")) return false;
  try {
    const top = run2(repoDir, ["rev-parse", "--show-toplevel"]);
    const ra = run2(top, ["rev-parse", "--verify", `${a}^{commit}`]);
    const rb = run2(top, ["rev-parse", "--verify", `${b}^{commit}`]);
    if (ra === rb) return true;
    let rel = "";
    if (packageDir) {
      rel = path5.isAbsolute(packageDir) ? path5.relative(realResolve(top), realResolve(packageDir)) : packageDir;
      rel = rel.replace(/\\/g, "/").replace(/^\.\/+/, "").replace(/\/+$/, "");
      if (rel === "." || rel.startsWith("..")) rel = "";
    }
    const args = ["diff", "--quiet", ra, rb, "--", "."];
    if (rel) args.push(`:(exclude)${rel}`);
    execFileSync("git", args, { cwd: top, stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
}
function readHeadCommitDate(repoDir) {
  try {
    const out = execFileSync("git", ["log", "-1", "--format=%cI", "HEAD"], {
      cwd: realResolve(repoDir),
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"]
    }).trim();
    const date = new Date(out);
    return Number.isNaN(date.getTime()) ? void 0 : date;
  } catch {
    return void 0;
  }
}

// src/sbom.ts
import fs6 from "fs";
import path6 from "path";
var SbomError = class extends Error {
  constructor(message) {
    super(message);
    this.name = "SbomError";
  }
};
function isObj(v) {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}
function arr(v) {
  return Array.isArray(v) ? v : [];
}
function s(v) {
  return typeof v === "string" && v.trim() ? v.trim() : void 0;
}
function parsePurl(purl) {
  const m = /^pkg:([A-Za-z0-9.+-]+)\/([^?#]+)/.exec(purl.trim());
  if (!m) return null;
  const type = m[1].toLowerCase();
  let rest = m[2];
  let version;
  const at = rest.lastIndexOf("@");
  if (at > 0) {
    version = safeDecode(rest.slice(at + 1));
    rest = rest.slice(0, at);
  }
  const segments = rest.split("/").map(safeDecode).filter((x) => x.length > 0);
  if (segments.length === 0) return null;
  const name = segments[segments.length - 1];
  const namespace = segments.length > 1 ? segments.slice(0, -1).join("/") : void 0;
  return { type, namespace, name, version };
}
function safeDecode(v) {
  try {
    return decodeURIComponent(v);
  } catch {
    return v;
  }
}
function displayName(parts, group, name) {
  if (parts) {
    if (!parts.namespace) return parts.name;
    return parts.type === "maven" ? `${parts.namespace}:${parts.name}` : `${parts.namespace}/${parts.name}`;
  }
  if (!name) return void 0;
  if (!group) return name;
  return group.startsWith("@") ? `${group}/${name}` : `${group}:${name}`;
}
var NO_LICENSE = /* @__PURE__ */ new Set(["", "NOASSERTION", "NONE", "UNKNOWN"]);
function cleanLicense(raw) {
  if (!raw || NO_LICENSE.has(raw.trim().toUpperCase())) return "NOASSERTION";
  return normalizeLicense(raw);
}
function cdxLicense(licenses) {
  const parts = [];
  for (const item of arr(licenses)) {
    if (!isObj(item)) continue;
    const expr = s(item.expression);
    if (expr) {
      parts.push(arr(licenses).length > 1 ? `(${expr})` : expr);
      continue;
    }
    const lic = item.license;
    if (!isObj(lic)) continue;
    const v = s(lic.id) ?? s(lic.name);
    if (v && !NO_LICENSE.has(v.toUpperCase())) parts.push(normalizeLicense(v));
  }
  const unique = [...new Set(parts)];
  if (unique.length === 0) return "NOASSERTION";
  return unique.length === 1 ? unique[0].replace(/^\((.*)\)$/, "$1") : unique.join(" AND ");
}
function toolFromCdx(metadata) {
  if (!isObj(metadata)) return void 0;
  const tools = metadata.tools;
  const list = Array.isArray(tools) ? tools : isObj(tools) ? [...arr(tools.components), ...arr(tools.services)] : [];
  const names = list.filter(isObj).map((t) => [s(t.name), s(t.version)].filter(Boolean).join(" ")).filter((t) => t.length > 0);
  return names.length > 0 ? names.join(", ") : void 0;
}
function entry(name, version, ecosystem, purl, license, direct, dev) {
  return {
    name,
    version,
    direct,
    dev,
    workspaces: [],
    ...ecosystem ? { ecosystem } : {},
    ...purl ? { purl } : {},
    license,
    licenseSource: license === "NOASSERTION" ? "none" : "sbom"
  };
}
function parseCycloneDx(doc) {
  const specVersion = s(doc.specVersion) ?? "unknown";
  const metadata = isObj(doc.metadata) ? doc.metadata : void 0;
  const root = metadata && isObj(metadata.component) ? metadata.component : void 0;
  const rootRef = root ? s(root["bom-ref"]) : void 0;
  const comps = [];
  const walk = (list) => {
    for (const c of arr(list)) {
      if (!isObj(c)) continue;
      comps.push({ ref: s(c["bom-ref"]), obj: c });
      walk(c.components);
    }
  };
  walk(doc.components);
  const graph = /* @__PURE__ */ new Map();
  for (const d of arr(doc.dependencies)) {
    if (!isObj(d)) continue;
    const ref = s(d.ref);
    if (!ref) continue;
    graph.set(ref, arr(d.dependsOn).filter((x) => typeof x === "string"));
  }
  const isProjectModule = (c) => /[?&]project_path=/.test(s(c.purl) ?? "");
  const componentRefs = new Set(
    comps.filter((c) => !isProjectModule(c.obj)).map((c) => c.ref).filter((r) => !!r)
  );
  const directRefs = /* @__PURE__ */ new Set();
  const hasGraph = graph.size > 0 && !!rootRef && graph.has(rootRef);
  if (hasGraph && rootRef) {
    const seen = /* @__PURE__ */ new Set([rootRef]);
    const queue = [rootRef];
    while (queue.length > 0) {
      const cur = queue.shift();
      for (const next of graph.get(cur) ?? []) {
        if (seen.has(next)) continue;
        seen.add(next);
        if (componentRefs.has(next)) directRefs.add(next);
        else queue.push(next);
      }
    }
  }
  const merged = /* @__PURE__ */ new Map();
  for (const { ref, obj } of comps) {
    const type = s(obj.type);
    if (type === "file" || type === "operating-system" || type === "data") continue;
    if (isProjectModule(obj)) continue;
    const purlStr = s(obj.purl);
    const parts = purlStr ? parsePurl(purlStr) : null;
    const name = displayName(parts, s(obj.group), s(obj.name));
    if (!name) continue;
    const version = s(obj.version) ?? parts?.version ?? "unknown";
    const scope = s(obj.scope);
    if (scope === "excluded") continue;
    const testProp = arr(obj.properties).some(
      (p) => isObj(p) && p.name === "cdx:maven:package:test" && String(p.value).toLowerCase() === "true"
    );
    const dev = scope === "optional" || testProp;
    const direct = hasGraph ? !!ref && directRefs.has(ref) : true;
    const e = entry(name, version, parts?.type, purlStr, cdxLicense(obj.licenses), direct, dev);
    const key = `${e.ecosystem ?? ""}|${name}|${version}`;
    const prev = merged.get(key);
    if (!prev) {
      merged.set(key, e);
    } else {
      prev.direct = prev.direct || e.direct;
      prev.dev = prev.dev && e.dev;
      if (prev.license === "NOASSERTION" && e.license !== "NOASSERTION") {
        prev.license = e.license;
        prev.licenseSource = e.licenseSource;
      }
    }
  }
  return {
    format: "cyclonedx",
    specVersion,
    tool: toolFromCdx(metadata),
    packages: sortEntries([...merged.values()]),
    hasGraph
  };
}
var SPDX_DEV_RELS = /* @__PURE__ */ new Set(["DEV_DEPENDENCY_OF", "TEST_DEPENDENCY_OF", "BUILD_DEPENDENCY_OF"]);
function parseSpdx(doc) {
  const specVersion = s(doc.spdxVersion) ?? "unknown";
  const creators = isObj(doc.creationInfo) ? arr(doc.creationInfo.creators) : [];
  const tool = creators.filter((c) => typeof c === "string" && c.startsWith("Tool:")).map((c) => c.slice("Tool:".length).trim()).join(", ");
  const pkgs = arr(doc.packages).filter(isObj);
  const byId = /* @__PURE__ */ new Map();
  for (const p of pkgs) {
    const id = s(p.SPDXID);
    if (id) byId.set(id, p);
  }
  const outgoing = /* @__PURE__ */ new Map();
  const described = new Set(arr(doc.documentDescribes).filter((x) => typeof x === "string"));
  const devOnlySources = /* @__PURE__ */ new Set();
  const runtimeSources = /* @__PURE__ */ new Set();
  const addEdge = (from, to) => {
    let set = outgoing.get(from);
    if (!set) outgoing.set(from, set = /* @__PURE__ */ new Set());
    set.add(to);
  };
  let relCount = 0;
  for (const r of arr(doc.relationships)) {
    if (!isObj(r)) continue;
    const type = s(r.relationshipType);
    const a = s(r.spdxElementId);
    const b = s(r.relatedSpdxElement);
    if (!type || !a || !b) continue;
    relCount++;
    if (type === "DESCRIBES" && a === "SPDXRef-DOCUMENT") described.add(b);
    else if (type === "DESCRIBED_BY" && b === "SPDXRef-DOCUMENT") described.add(a);
    else if (type === "DEPENDS_ON") {
      addEdge(a, b);
      runtimeSources.add(b);
    } else if (type === "DEPENDENCY_OF") {
      addEdge(b, a);
      runtimeSources.add(a);
    } else if (SPDX_DEV_RELS.has(type)) {
      addEdge(b, a);
      devOnlySources.add(a);
    }
  }
  const roots = [...described].filter((id) => (outgoing.get(id)?.size ?? 0) > 0);
  const hasGraph = relCount > 0 && (roots.length > 0 || described.size > 0);
  const directIds = /* @__PURE__ */ new Set();
  if (roots.length > 0) {
    for (const r of roots) for (const t of outgoing.get(r) ?? []) directIds.add(t);
  } else {
    for (const d of described) directIds.add(d);
  }
  const merged = /* @__PURE__ */ new Map();
  for (const p of pkgs) {
    const id = s(p.SPDXID);
    if (id && roots.includes(id)) continue;
    const refs = arr(p.externalRefs).filter(isObj);
    const purlRef = refs.find((r) => s(r.referenceType) === "purl");
    const purlStr = purlRef ? s(purlRef.referenceLocator) : void 0;
    const parts = purlStr ? parsePurl(purlStr) : null;
    const name = displayName(parts, void 0, s(p.name));
    if (!name) continue;
    const version = s(p.versionInfo) ?? parts?.version ?? "unknown";
    const concluded = s(p.licenseConcluded);
    const license = cleanLicense(concluded && !NO_LICENSE.has(concluded.toUpperCase()) ? concluded : s(p.licenseDeclared));
    const dev = !!id && devOnlySources.has(id) && !runtimeSources.has(id);
    const direct = hasGraph ? !!id && directIds.has(id) : true;
    const e = entry(name, version, parts?.type, purlStr, license, direct, dev);
    const key = `${e.ecosystem ?? ""}|${name}|${version}`;
    if (!merged.has(key)) merged.set(key, e);
  }
  return {
    format: "spdx",
    specVersion,
    ...tool ? { tool } : {},
    packages: sortEntries([...merged.values()]),
    hasGraph
  };
}
function sortEntries(list) {
  return list.sort((a, b) => {
    if ((a.ecosystem ?? "") !== (b.ecosystem ?? "")) return (a.ecosystem ?? "") < (b.ecosystem ?? "") ? -1 : 1;
    if (a.name !== b.name) return a.name < b.name ? -1 : 1;
    return a.version < b.version ? -1 : a.version > b.version ? 1 : 0;
  });
}
function parseSbomFile(file) {
  let text3;
  try {
    text3 = fs6.readFileSync(file, "utf8");
  } catch {
    throw new SbomError(`SBOM not found or unreadable: ${file}`);
  }
  let doc;
  try {
    doc = JSON.parse(text3.replace(/^\uFEFF/, ""));
  } catch (err) {
    throw new SbomError(
      `SBOM is not valid JSON (${path6.basename(file)}): ${err instanceof Error ? err.message : String(err)}. Only JSON is supported (CycloneDX or SPDX).`
    );
  }
  if (!isObj(doc)) throw new SbomError(`SBOM has an unexpected shape: ${path6.basename(file)}`);
  if (doc.bomFormat === "CycloneDX") return parseCycloneDx(doc);
  if (typeof doc.spdxVersion === "string") return parseSpdx(doc);
  throw new SbomError(
    `Unrecognized SBOM format in ${path6.basename(file)}: expected CycloneDX JSON (bomFormat) or SPDX JSON (spdxVersion).`
  );
}

// src/vendors.ts
var HOSTED_GROUP = /^(?:io|com)\.(?:github|gitlab)(?:\.|$)/;
function vendorOf(pkg) {
  const colon = pkg.name.indexOf(":");
  if (pkg.ecosystem === "maven" && colon > 0) {
    const group = pkg.name.slice(0, colon);
    const segments = group.split(".");
    const size = HOSTED_GROUP.test(group) ? 3 : 2;
    const vendor = segments.slice(0, size).join(".");
    return { vendor, pattern: segments.length > size ? `${vendor}.*` : `${vendor}:*` };
  }
  const slash = pkg.name.indexOf("/");
  if (pkg.name.startsWith("@") && slash > 1) {
    const scope = pkg.name.slice(0, slash);
    return { vendor: scope, pattern: `${scope}/*` };
  }
  return { vendor: pkg.name, pattern: pkg.name };
}
function matchesPackagePattern(pattern, name) {
  const source = pattern.split("*").map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join(".*");
  return new RegExp(`^${source}$`).test(name);
}
function groupUnresolvedLicenses(packages) {
  const groups = /* @__PURE__ */ new Map();
  for (const p of packages) {
    if (p.dev || p.optional === true && p.installed === false || p.license !== "NOASSERTION") continue;
    const { vendor, pattern } = vendorOf(p);
    let group = groups.get(vendor);
    if (!group) {
      group = { vendor, pattern, patterns: [], count: 0, direct: 0, packages: [] };
      groups.set(vendor, group);
    }
    if (!group.patterns.includes(pattern)) group.patterns.push(pattern);
    if (pattern.endsWith(".*")) group.pattern = pattern;
    group.count++;
    if (p.direct) group.direct++;
    group.packages.push(`${p.name}@${p.version}`);
  }
  return [...groups.values()].sort((a, b) => b.count - a.count || a.vendor.localeCompare(b.vendor));
}

// src/dependencies.ts
var DATA_DIRNAME = "data";
var DEPENDENCIES_FILENAME = "dependencies.json";
var DEPENDENCIES_REL_PATH = `${DATA_DIRNAME}/${DEPENDENCIES_FILENAME}`;
var NOTES_DIRNAME = "notes";
var DEPENDENCIES_NOTES_FILENAME = "dependencies.yaml";
var DEPENDENCIES_NOTES_REL_PATH = `${NOTES_DIRNAME}/${DEPENDENCIES_NOTES_FILENAME}`;
var TOOL_VERSION = "2.0.0";
var LICENSE_SOURCES = ["package.json", "license-file", "sbom", "manual", "none"];
var dataContractBaseSchema = z4.object({
  extractor: z4.string().min(1),
  source: z4.record(z4.string(), z4.unknown()),
  commit: z4.string().min(1),
  dirty: z4.boolean(),
  dirtyFiles: z4.array(z4.string()).max(20).optional(),
  extractedAt: z4.string().min(1)
});
var dependencyEntrySchema = z4.object({
  name: z4.string().min(1),
  version: z4.string().min(1),
  direct: z4.boolean(),
  dev: z4.boolean(),
  workspaces: z4.array(z4.string()),
  declaredAs: z4.record(z4.string(), z4.enum(["prod", "dev"])).optional(),
  /** Package ecosystem (purl type: maven, pypi, golang, npm...). Absent means npm (lockfile entries). */
  ecosystem: z4.string().min(1).optional(),
  /** Package URL as given by the SBOM. */
  purl: z4.string().min(1).optional(),
  optional: z4.boolean().optional(),
  installed: z4.boolean().optional(),
  license: z4.string().min(1),
  licenseSource: z4.enum(LICENSE_SOURCES)
});
var dependenciesDataSchema = dataContractBaseSchema.extend({
  extractor: z4.literal("dependencies"),
  source: z4.object({
    lockfiles: z4.array(z4.string()).default([]),
    /** SBOM files the data was imported from (method `sbom`). */
    sbom: z4.array(
      z4.object({
        file: z4.string(),
        format: z4.enum(["cyclonedx", "spdx"]),
        specVersion: z4.string().optional(),
        tool: z4.string().optional()
      })
    ).optional()
  }),
  excludedWorkspaces: z4.array(z4.string()).optional(),
  packages: z4.array(dependencyEntrySchema)
});
var dependenciesNotesSchema = z4.object({
  purposes: z4.record(z4.string(), z4.string()).default({}),
  exceptions: z4.record(z4.string(), z4.string()).default({}),
  /**
   * Manual license override for licenses the SBOM/lockfile could not read. Key `name@version`, `name`,
   * or a pattern with `*` (`com.acme.*`, `@acme/*`) for every package of a vendor.
   */
  licenses: z4.record(
    z4.string(),
    z4.object({
      license: z4.string().trim().min(1),
      source: z4.string().trim().min(1)
    })
  ).default({})
});
function lookupPackagePurpose(purposes, name, version) {
  return purposes[`${name}@${version}`]?.trim() || purposes[name]?.trim() || void 0;
}
function applyLicenseOverrides(packages, licenses) {
  if (!licenses || Object.keys(licenses).length === 0) return [...packages];
  const patterns = Object.keys(licenses).filter((key) => key.includes("*")).sort((a, b) => b.length - a.length || a.localeCompare(b));
  return packages.map((p) => {
    let o = licenses[`${p.name}@${p.version}`] ?? licenses[p.name];
    if (!o && p.license === "NOASSERTION") {
      const key = patterns.find((pattern) => matchesPackagePattern(pattern, p.name));
      if (key) o = licenses[key];
    }
    return o ? { ...p, license: o.license, licenseSource: "manual", licenseReference: o.source } : p;
  });
}
var DependenciesError = class extends Error {
  constructor(message) {
    super(message);
    this.name = "DependenciesError";
  }
};
function isSkippedOptional(pkg) {
  return pkg.optional === true && pkg.installed === false;
}
function matchesWorkspaceGlob(ws, pattern) {
  const normWs = ws.replace(/\\/g, "/").replace(/^\.\//, "").replace(/\/+$/, "");
  const normPat = pattern.replace(/\\/g, "/").replace(/^\.\//, "").replace(/\/+$/, "");
  if (!normPat) return false;
  if (normWs === normPat) return true;
  let reStr = "^";
  for (let i = 0; i < normPat.length; i++) {
    const ch = normPat[i];
    if (ch === "*") {
      if (normPat[i + 1] === "*") {
        reStr += ".*";
        i++;
      } else {
        reStr += "[^/]*";
      }
    } else if (ch === "?") {
      reStr += "[^/]";
    } else if (/[.+^${}()|[\]\\]/.test(ch)) {
      reStr += `\\${ch}`;
    } else {
      reStr += ch;
    }
  }
  reStr += "$";
  return new RegExp(reStr).test(normWs);
}
function shouldExcludeWorkspace(repoDir, ws, excludePatterns) {
  if (excludePatterns.some((pat) => matchesWorkspaceGlob(ws, pat))) {
    return true;
  }
  if (ws !== ".") {
    const abs = path7.join(repoDir, ws);
    if (!fs7.existsSync(abs) || !fs7.statSync(abs).isDirectory()) {
      return true;
    }
  }
  return false;
}
function hasPlatformConstraints(entry2) {
  return entry2.os !== void 0 || entry2.cpu !== void 0 || entry2.libc !== void 0;
}
var LICENSE_FILE_RE = /^(?:licen[cs]e|copying)(?:[-_.][a-z0-9]+)?$/i;
var LICENSE_NORMALIZATION_MAP = {
  "apache 2.0": "Apache-2.0",
  "apache-2.0": "Apache-2.0",
  "apache 2": "Apache-2.0",
  "apache-2": "Apache-2.0",
  "apache v2": "Apache-2.0",
  "apache2": "Apache-2.0",
  "apache license 2.0": "Apache-2.0",
  "apache license 2": "Apache-2.0",
  "apache license, version 2.0": "Apache-2.0",
  "apache software license 2.0": "Apache-2.0",
  "apache software license, version 2.0": "Apache-2.0",
  "the apache software license, version 2.0": "Apache-2.0",
  "the apache license, version 2.0": "Apache-2.0",
  "the apache license 2.0": "Apache-2.0",
  "the 3-clause bsd license": "BSD-3-Clause",
  "eclipse public license - v 1.0": "EPL-1.0",
  "eclipse public license v1.0": "EPL-1.0",
  "eclipse public license - v 2.0": "EPL-2.0",
  "eclipse public license v2.0": "EPL-2.0",
  "asl 2.0": "Apache-2.0",
  "asl-2.0": "Apache-2.0",
  "apache 1.1": "Apache-1.1",
  "apache-1.1": "Apache-1.1",
  "mit": "MIT",
  "mit license": "MIT",
  "the mit license": "MIT",
  "mit/x11": "MIT",
  "mit-0": "MIT-0",
  "isc": "ISC",
  "isc license": "ISC",
  "bsd-2-clause": "BSD-2-Clause",
  "bsd 2-clause": "BSD-2-Clause",
  "bsd 2 clause": "BSD-2-Clause",
  "bsd-2": "BSD-2-Clause",
  "bsd 2": "BSD-2-Clause",
  "bsd-2-clause license": "BSD-2-Clause",
  "simplified bsd": "BSD-2-Clause",
  "simplified bsd license": "BSD-2-Clause",
  "freebsd": "BSD-2-Clause",
  "bsd-3-clause": "BSD-3-Clause",
  "bsd 3-clause": "BSD-3-Clause",
  "bsd 3 clause": "BSD-3-Clause",
  "bsd-3": "BSD-3-Clause",
  "bsd 3": "BSD-3-Clause",
  "bsd-3-clause license": "BSD-3-Clause",
  "new bsd": "BSD-3-Clause",
  "new bsd license": "BSD-3-Clause",
  "modified bsd": "BSD-3-Clause",
  "bsd-3-clause-clear": "BSD-3-Clause-Clear",
  "bsd-4-clause": "BSD-4-Clause",
  "0bsd": "0BSD",
  "unlicense": "Unlicense",
  "the unlicense": "Unlicense",
  "blueoak-1.0.0": "BlueOak-1.0.0",
  "cc0-1.0": "CC0-1.0",
  "cc0 1.0": "CC0-1.0",
  "cc0": "CC0-1.0",
  "cc-by-3.0": "CC-BY-3.0",
  "cc by 3.0": "CC-BY-3.0",
  "cc-by-4.0": "CC-BY-4.0",
  "cc by 4.0": "CC-BY-4.0",
  "cc-by-sa-3.0": "CC-BY-SA-3.0",
  "cc-by-sa-4.0": "CC-BY-SA-4.0",
  "mpl-2.0": "MPL-2.0",
  "mpl 2.0": "MPL-2.0",
  "mpl-2": "MPL-2.0",
  "mozilla public license 2.0": "MPL-2.0",
  "mpl-1.1": "MPL-1.1",
  "zlib": "Zlib",
  "ofl-1.1": "OFL-1.1",
  "ofl 1.1": "OFL-1.1",
  "python-2.0": "Python-2.0",
  "python 2.0": "Python-2.0",
  "psf-2.0": "PSF-2.0",
  "gpl-2.0": "GPL-2.0",
  "gpl 2.0": "GPL-2.0",
  "gplv2": "GPL-2.0",
  "gpl-2.0-only": "GPL-2.0-only",
  "gpl-2.0-or-later": "GPL-2.0-or-later",
  "gpl-2.0+": "GPL-2.0-or-later",
  "gplv2+": "GPL-2.0-or-later",
  "gpl-3.0": "GPL-3.0",
  "gpl 3.0": "GPL-3.0",
  "gplv3": "GPL-3.0",
  "gpl-3.0-only": "GPL-3.0-only",
  "gpl-3.0-or-later": "GPL-3.0-or-later",
  "gpl-3.0+": "GPL-3.0-or-later",
  "gplv3+": "GPL-3.0-or-later",
  "agpl-3.0": "AGPL-3.0",
  "agpl 3.0": "AGPL-3.0",
  "agplv3": "AGPL-3.0",
  "agpl-3.0-only": "AGPL-3.0-only",
  "agpl-3.0-or-later": "AGPL-3.0-or-later",
  "agpl-3.0+": "AGPL-3.0-or-later",
  "lgpl-2.1": "LGPL-2.1",
  "lgpl 2.1": "LGPL-2.1",
  "lgpl-2.1-only": "LGPL-2.1-only",
  "lgpl-2.1-or-later": "LGPL-2.1-or-later",
  "lgpl-2.1+": "LGPL-2.1-or-later",
  "lgpl-3.0": "LGPL-3.0",
  "lgpl 3.0": "LGPL-3.0",
  "lgpl-3.0-only": "LGPL-3.0-only",
  "lgpl-3.0-or-later": "LGPL-3.0-or-later",
  "lgpl-3.0+": "LGPL-3.0-or-later",
  "sspl-1.0": "SSPL-1.0",
  "sspl 1.0": "SSPL-1.0",
  "wtfpl": "WTFPL",
  "artistic-2.0": "Artistic-2.0",
  "epl-1.0": "EPL-1.0",
  "epl-2.0": "EPL-2.0",
  "bsl-1.0": "BSL-1.0",
  "postgresql": "PostgreSQL",
  "cddl-1.0": "CDDL-1.0",
  "unlicensed": "UNLICENSED",
  "noassertion": "NOASSERTION",
  "llvm-exception": "LLVM-exception",
  "classpath-exception-2.0": "Classpath-exception-2.0",
  "gpl-1.0-only": "GPL-1.0-only",
  "gpl-1.0-or-later": "GPL-1.0-or-later",
  "gpl-1.0": "GPL-1.0"
};
var KNOWN_SPDX_IDS = new Set(Object.values(LICENSE_NORMALIZATION_MAP));
var DEPRECATED_EQUIVALENTS = {
  "gpl-2.0": ["gpl-2.0-only", "gpl-2.0-or-later"],
  "gpl-3.0": ["gpl-3.0-only", "gpl-3.0-or-later"],
  "agpl-3.0": ["agpl-3.0-only", "agpl-3.0-or-later"],
  "lgpl-2.1": ["lgpl-2.1-only", "lgpl-2.1-or-later"],
  "lgpl-3.0": ["lgpl-3.0-only", "lgpl-3.0-or-later"]
};
var SPDX_OPERATORS = /* @__PURE__ */ new Set(["AND", "OR", "WITH"]);
function normalizeSingleToken(raw) {
  const collapsed = raw.trim().replace(/\s+/g, " ");
  if (!collapsed) return "NOASSERTION";
  const mapped = LICENSE_NORMALIZATION_MAP[collapsed.toLowerCase()];
  return mapped ?? collapsed;
}
function tokenizeSpdx(expr) {
  const tokens = [];
  const re = /[()]|[^\s()]+/g;
  let match;
  while ((match = re.exec(expr)) !== null) {
    tokens.push(match[0]);
  }
  return tokens;
}
function normalizeLicense(raw) {
  const collapsed = raw.trim().replace(/\s+/g, " ");
  if (!collapsed) return "NOASSERTION";
  const wholeMapped = LICENSE_NORMALIZATION_MAP[collapsed.toLowerCase()];
  if (wholeMapped) return wholeMapped;
  const tokens = tokenizeSpdx(collapsed);
  const hasOperator = tokens.some((t) => SPDX_OPERATORS.has(t.toUpperCase()));
  if (!hasOperator) {
    return collapsed;
  }
  const out = [];
  let operandBuf = [];
  const flushOperand = () => {
    if (operandBuf.length > 0) {
      out.push(normalizeSingleToken(operandBuf.join(" ")));
      operandBuf = [];
    }
  };
  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    const upper = tok.toUpperCase();
    if (tok === "(" || tok === ")") {
      flushOperand();
      out.push(tok);
    } else if (SPDX_OPERATORS.has(upper)) {
      flushOperand();
      out.push(upper);
    } else {
      operandBuf.push(tok);
    }
  }
  flushOperand();
  return out.join(" ").replace(/\(\s+/g, "(").replace(/\s+\)/g, ")");
}
function extractLicenseIdentifiers(licenseExpr) {
  const tokens = tokenizeSpdx(licenseExpr);
  return tokens.filter((t) => t !== "(" && t !== ")" && !SPDX_OPERATORS.has(t.toUpperCase()));
}
function isKnownSpdxLicense(licenseExpr) {
  const ids = extractLicenseIdentifiers(licenseExpr);
  if (ids.length === 0) return false;
  return ids.every((id) => {
    if (KNOWN_SPDX_IDS.has(id)) return true;
    if (/^(?:LicenseRef|DocumentRef)-[A-Za-z0-9.-]+$/.test(id)) return true;
    return false;
  });
}
function expandAttentionTargets(targets) {
  const expanded = /* @__PURE__ */ new Set();
  for (const raw of targets) {
    const norm = normalizeSingleToken(raw).toLowerCase();
    if (!norm) continue;
    expanded.add(norm);
    const eqs = DEPRECATED_EQUIVALENTS[norm];
    if (eqs) {
      for (const e of eqs) expanded.add(e);
    }
    for (const [deprecated, forms] of Object.entries(DEPRECATED_EQUIVALENTS)) {
      if (forms.includes(norm)) {
        expanded.add(deprecated);
      }
    }
  }
  return expanded;
}
function licenseMatchesAny(licenseExpr, targets) {
  if (!licenseExpr || targets.length === 0) return false;
  const expanded = expandAttentionTargets(targets);
  const ids = extractLicenseIdentifiers(licenseExpr);
  return ids.some((id) => expanded.has(normalizeSingleToken(id).toLowerCase()));
}
function isAttentionLicense(licenseExpr, attentionList = DEFAULT_ATTENTION_LICENSES) {
  return licenseMatchesAny(licenseExpr, attentionList);
}
function isRecord(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function isNonExternalRef(ref) {
  return ref.startsWith("link:") || ref.startsWith("file:") || ref.startsWith("workspace:") || ref.startsWith("portal:");
}
function stripPnpmPeers(key) {
  const idx = key.indexOf("(");
  return idx === -1 ? key : key.slice(0, idx);
}
function parseNameVersion(key) {
  const clean2 = stripPnpmPeers(key.replace(/^\/+/, ""));
  if (!clean2 || isNonExternalRef(clean2)) return null;
  const atIdx = clean2.lastIndexOf("@");
  if (atIdx <= 0) return null;
  const name = clean2.slice(0, atIdx);
  const version = clean2.slice(atIdx + 1);
  if (!name || !version || isNonExternalRef(version)) return null;
  return { name, version };
}
function normalizePnpmDepKey(depName, rawVersion, nodes) {
  if (!rawVersion || isNonExternalRef(rawVersion)) return null;
  const stripped = rawVersion.replace(/^\/+/, "");
  if (nodes.has(stripped)) return stripped;
  const full = `${depName}@${stripped}`;
  if (nodes.has(full)) return full;
  if (stripped.startsWith("npm:")) {
    const aliasTarget = stripped.slice(4);
    if (nodes.has(aliasTarget)) return aliasTarget;
    const base = stripPnpmPeers(aliasTarget);
    if (nodes.has(base)) return base;
  }
  const baseFull = stripPnpmPeers(full);
  if (nodes.has(baseFull)) return baseFull;
  const baseStripped = stripPnpmPeers(stripped);
  if (nodes.has(baseStripped)) return baseStripped;
  return null;
}
function extractPnpmDepMap(obj) {
  const out = {};
  if (!isRecord(obj)) return out;
  for (const [name, val] of Object.entries(obj)) {
    if (typeof val === "string") {
      out[name] = val;
    } else if (isRecord(val) && typeof val.version === "string") {
      out[name] = val.version;
    }
  }
  return out;
}
function parsePnpmLockfile(repoDir, lockfileRel, excludePatterns) {
  const content = fs7.readFileSync(path7.join(repoDir, lockfileRel), "utf8");
  const raw = YAML4.parse(content);
  if (!isRecord(raw)) {
    throw new DependenciesError(`Invalid pnpm-lock.yaml in ${repoDir}`);
  }
  const rawSnapshots = isRecord(raw.snapshots) ? raw.snapshots : void 0;
  const rawPackages = isRecord(raw.packages) ? raw.packages : {};
  const edgeSource = rawSnapshots ?? rawPackages;
  const pkgMeta = /* @__PURE__ */ new Map();
  for (const [rawKey, entry2] of Object.entries(rawPackages)) {
    if (!isRecord(entry2)) continue;
    pkgMeta.set(rawKey.replace(/^\/+/, ""), entry2);
  }
  const nodes = /* @__PURE__ */ new Map();
  const pendingDeps = /* @__PURE__ */ new Map();
  for (const [rawKey, entry2] of Object.entries(edgeSource)) {
    const key = rawKey.replace(/^\/+/, "");
    const parsed = parseNameVersion(key);
    if (!parsed) continue;
    const baseKey = stripPnpmPeers(key);
    const meta = pkgMeta.get(key) ?? pkgMeta.get(baseKey);
    const snapOptional = isRecord(entry2) && entry2.optional === true;
    const metaOptional = meta !== void 0 && meta.optional === true;
    const platformConstraint = meta !== void 0 && hasPlatformConstraints(meta);
    nodes.set(key, {
      name: parsed.name,
      version: parsed.version,
      deps: [],
      optionalDeps: [],
      markedOptional: snapOptional || metaOptional,
      hasPlatformConstraint: platformConstraint
    });
    if (isRecord(entry2)) {
      pendingDeps.set(key, {
        req: extractPnpmDepMap(entry2.dependencies),
        opt: extractPnpmDepMap(entry2.optionalDependencies)
      });
    }
  }
  for (const [key, { req, opt }] of pendingDeps.entries()) {
    const node = nodes.get(key);
    if (!node) continue;
    for (const [depName, depVer] of Object.entries(req)) {
      const target = normalizePnpmDepKey(depName, depVer, nodes);
      if (target && !node.deps.includes(target)) {
        node.deps.push(target);
      }
    }
    for (const [depName, depVer] of Object.entries(opt)) {
      const target = normalizePnpmDepKey(depName, depVer, nodes);
      if (target && !node.deps.includes(target) && !node.optionalDeps.includes(target)) {
        node.optionalDeps.push(target);
      }
    }
  }
  const importers = {};
  if (isRecord(raw.importers)) {
    for (const [ws, imp] of Object.entries(raw.importers)) {
      if (isRecord(imp)) importers[ws] = imp;
    }
  } else {
    importers["."] = raw;
  }
  const roots = [];
  const excludedWorkspaces = [];
  for (const [ws, imp] of Object.entries(importers)) {
    if (shouldExcludeWorkspace(repoDir, ws, excludePatterns)) {
      excludedWorkspaces.push(ws);
      continue;
    }
    const reqProdDeps = extractPnpmDepMap(imp.dependencies);
    const optProdDeps = extractPnpmDepMap(imp.optionalDependencies);
    const devDeps = extractPnpmDepMap(imp.devDependencies);
    for (const [depName, depVer] of Object.entries(reqProdDeps)) {
      const target = normalizePnpmDepKey(depName, depVer, nodes);
      if (target) roots.push({ workspace: ws, key: target, dev: false, optional: false });
    }
    for (const [depName, depVer] of Object.entries(optProdDeps)) {
      const target = normalizePnpmDepKey(depName, depVer, nodes);
      if (target) roots.push({ workspace: ws, key: target, dev: false, optional: true });
    }
    for (const [depName, depVer] of Object.entries(devDeps)) {
      const target = normalizePnpmDepKey(depName, depVer, nodes);
      if (target) roots.push({ workspace: ws, key: target, dev: true, optional: false });
    }
  }
  return {
    lockfile: lockfileRel,
    nodes,
    roots,
    excludedWorkspaces: [...new Set(excludedWorkspaces)].sort()
  };
}
function npmPackageNameFromKey(pkgKey) {
  const marker = "node_modules/";
  const idx = pkgKey.lastIndexOf(marker);
  if (idx === -1) return null;
  const name = pkgKey.slice(idx + marker.length);
  return name || null;
}
function resolveNpmDepKey(fromKey, depName, allPackages) {
  let cursor = fromKey;
  while (true) {
    const candidate = cursor ? `${cursor}/node_modules/${depName}` : `node_modules/${depName}`;
    if (candidate in allPackages) {
      const entry2 = allPackages[candidate];
      if (isRecord(entry2) && entry2.link === true) {
        return null;
      }
      return candidate;
    }
    if (!cursor) return null;
    const nmIdx = cursor.lastIndexOf("/node_modules/");
    if (nmIdx !== -1) {
      cursor = cursor.slice(0, nmIdx);
    } else if (cursor.startsWith("node_modules/")) {
      cursor = "";
    } else {
      const slashIdx = cursor.lastIndexOf("/");
      cursor = slashIdx === -1 ? "" : cursor.slice(0, slashIdx);
    }
  }
}
function extractStringKeys(obj) {
  return isRecord(obj) ? Object.keys(obj) : [];
}
function parseNpmLockfile(repoDir, lockfileRel, excludePatterns) {
  const content = fs7.readFileSync(path7.join(repoDir, lockfileRel), "utf8");
  const raw = JSON.parse(content);
  if (!isRecord(raw) || !isRecord(raw.packages)) {
    throw new DependenciesError(
      `Unsupported package-lock.json format in ${repoDir} (expected lockfileVersion 2 or 3 with "packages").`
    );
  }
  const allPackages = raw.packages;
  const nodes = /* @__PURE__ */ new Map();
  const importerKeys = [];
  for (const [pkgKey, entry2] of Object.entries(allPackages)) {
    if (!isRecord(entry2)) continue;
    if (entry2.link === true) continue;
    if (pkgKey === "" || !pkgKey.includes("node_modules/")) {
      importerKeys.push(pkgKey);
      continue;
    }
    const name = typeof entry2.name === "string" && entry2.name ? entry2.name : npmPackageNameFromKey(pkgKey);
    const version = typeof entry2.version === "string" ? entry2.version : "";
    if (!name || !version) continue;
    nodes.set(pkgKey, {
      name,
      version,
      deps: [],
      optionalDeps: [],
      markedOptional: entry2.optional === true,
      hasPlatformConstraint: hasPlatformConstraints(entry2),
      lockfilePath: pkgKey
    });
  }
  for (const [pkgKey, node] of nodes.entries()) {
    const entry2 = allPackages[pkgKey];
    if (!isRecord(entry2)) continue;
    for (const depName of extractStringKeys(entry2.dependencies)) {
      const target = resolveNpmDepKey(pkgKey, depName, allPackages);
      if (target && nodes.has(target) && !node.deps.includes(target)) {
        node.deps.push(target);
      }
    }
    for (const depName of extractStringKeys(entry2.optionalDependencies)) {
      const target = resolveNpmDepKey(pkgKey, depName, allPackages);
      if (target && nodes.has(target) && !node.deps.includes(target) && !node.optionalDeps.includes(target)) {
        node.optionalDeps.push(target);
      }
    }
  }
  const roots = [];
  const excludedWorkspaces = [];
  for (const impKey of importerKeys) {
    const entry2 = allPackages[impKey];
    if (!isRecord(entry2)) continue;
    const ws = impKey === "" ? "." : impKey;
    if (shouldExcludeWorkspace(repoDir, ws, excludePatterns)) {
      excludedWorkspaces.push(ws);
      continue;
    }
    const reqProdNames = extractStringKeys(entry2.dependencies);
    const optProdNames = extractStringKeys(entry2.optionalDependencies);
    const devNames = extractStringKeys(entry2.devDependencies);
    for (const depName of reqProdNames) {
      const target = resolveNpmDepKey(impKey, depName, allPackages);
      if (target && nodes.has(target)) {
        roots.push({ workspace: ws, key: target, dev: false, optional: false });
      }
    }
    for (const depName of optProdNames) {
      const target = resolveNpmDepKey(impKey, depName, allPackages);
      if (target && nodes.has(target)) {
        roots.push({ workspace: ws, key: target, dev: false, optional: true });
      }
    }
    for (const depName of devNames) {
      const target = resolveNpmDepKey(impKey, depName, allPackages);
      if (target && nodes.has(target)) {
        roots.push({ workspace: ws, key: target, dev: true, optional: false });
      }
    }
  }
  return {
    lockfile: lockfileRel,
    nodes,
    roots,
    excludedWorkspaces: [...new Set(excludedWorkspaces)].sort()
  };
}
function unquoteYarn(value) {
  const trimmed = value.trim();
  if (trimmed.startsWith('"') && trimmed.endsWith('"') || trimmed.startsWith("'") && trimmed.endsWith("'")) {
    return trimmed.slice(1, -1);
  }
  return trimmed;
}
function splitYarnDescriptors(header) {
  const parts = [];
  let cur = "";
  let inQuote = null;
  for (let i = 0; i < header.length; i++) {
    const ch = header[i];
    if (inQuote) {
      if (ch === inQuote && header[i - 1] !== "\\") {
        inQuote = null;
      }
      cur += ch;
    } else if (ch === '"' || ch === "'") {
      inQuote = ch;
      cur += ch;
    } else if (ch === ",") {
      if (cur.trim()) parts.push(unquoteYarn(cur));
      cur = "";
    } else {
      cur += ch;
    }
  }
  if (cur.trim()) parts.push(unquoteYarn(cur));
  return parts;
}
function yarnPackageNameFromDescriptor(descriptor) {
  const atIdx = descriptor.indexOf("@", descriptor.startsWith("@") ? 1 : 0);
  if (atIdx <= 0) return null;
  return descriptor.slice(0, atIdx);
}
function parseYarnV1(content) {
  const lines = content.replace(/\r\n/g, "\n").replace(/\r/g, "\n").split("\n");
  const entries = [];
  let current = null;
  let section = null;
  const flush = () => {
    if (current && current.name && current.version) {
      entries.push(current);
    }
    current = null;
    section = null;
  };
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    if (!/^\s/.test(line)) {
      flush();
      if (trimmed.endsWith(":")) {
        const descriptors = splitYarnDescriptors(trimmed.slice(0, -1));
        const name = descriptors[0] ? yarnPackageNameFromDescriptor(descriptors[0]) ?? "" : "";
        current = {
          descriptors,
          name,
          version: "",
          isWorkspace: descriptors.some((d) => d.includes("@workspace:") || d.includes("@link:")),
          deps: {}
        };
      }
      continue;
    }
    if (!current) continue;
    const indent = line.length - line.trimStart().length;
    if (indent === 2) {
      section = null;
      if (trimmed === "dependencies:" || trimmed === "optionalDependencies:") {
        section = "deps";
      } else {
        const m = /^version\s+(.+)$/.exec(trimmed);
        if (m) {
          current.version = unquoteYarn(m[1]);
        }
      }
    } else if (indent >= 4 && section === "deps") {
      const m = /^("([^"]+)"|'([^']+)'|(\S+))\s+(.+)$/.exec(trimmed);
      if (m) {
        const depName = m[2] ?? m[3] ?? m[4];
        const depRange = unquoteYarn(m[5]);
        if (depName && depRange) {
          current.deps[depName] = depRange;
        }
      }
    }
  }
  flush();
  return entries;
}
function parseYarnBerry(content) {
  const raw = YAML4.parse(content);
  if (!isRecord(raw)) return [];
  const entries = [];
  for (const [key, val] of Object.entries(raw)) {
    if (key === "__metadata" || !isRecord(val)) continue;
    const descriptors = splitYarnDescriptors(key);
    const resolution = typeof val.resolution === "string" ? val.resolution : "";
    const isWorkspace = resolution.includes("@workspace:") || resolution.includes("@link:") || resolution.includes("@portal:");
    const name = (resolution ? yarnPackageNameFromDescriptor(resolution) : null) ?? (descriptors[0] ? yarnPackageNameFromDescriptor(descriptors[0]) : null) ?? "";
    const version = val.version !== void 0 && val.version !== null ? String(val.version) : "";
    if (!name || !version) continue;
    const deps = {};
    for (const field of ["dependencies", "optionalDependencies"]) {
      const rawDeps = val[field];
      if (isRecord(rawDeps)) {
        for (const [dName, dRange] of Object.entries(rawDeps)) {
          if (typeof dRange === "string") {
            deps[dName] = dRange;
          }
        }
      }
    }
    entries.push({ descriptors, name, version, isWorkspace, deps });
  }
  return entries;
}
function expandWorkspaceGlobs(repoDir, patterns) {
  const result = /* @__PURE__ */ new Set();
  for (const rawPattern of patterns) {
    const pattern = rawPattern.replace(/\\/g, "/").replace(/\/+$/, "");
    if (!pattern || pattern.startsWith("!")) continue;
    if (!pattern.includes("*")) {
      const abs = path7.join(repoDir, pattern);
      if (fs7.existsSync(path7.join(abs, "package.json"))) {
        result.add(pattern);
      }
      continue;
    }
    const parts = pattern.split("/");
    const walk = (dirRel, idx) => {
      if (idx >= parts.length) {
        if (fs7.existsSync(path7.join(repoDir, dirRel, "package.json"))) {
          result.add(dirRel);
        }
        return;
      }
      const seg = parts[idx];
      const baseAbs = path7.join(repoDir, dirRel);
      if (!fs7.existsSync(baseAbs) || !fs7.statSync(baseAbs).isDirectory()) return;
      if (seg === "*") {
        for (const entry2 of fs7.readdirSync(baseAbs, { withFileTypes: true })) {
          if (entry2.isDirectory() && entry2.name !== "node_modules" && !entry2.name.startsWith(".")) {
            walk(dirRel ? `${dirRel}/${entry2.name}` : entry2.name, idx + 1);
          }
        }
      } else {
        walk(dirRel ? `${dirRel}/${seg}` : seg, idx + 1);
      }
    };
    walk("", 0);
  }
  return [...result].sort();
}
function readJsonFileIfExists(filePath) {
  if (!fs7.existsSync(filePath)) return null;
  try {
    const raw = JSON.parse(fs7.readFileSync(filePath, "utf8"));
    return isRecord(raw) ? raw : null;
  } catch {
    return null;
  }
}
function resolveYarnTarget(depName, range, descriptorMap) {
  if (isNonExternalRef(range) || range.startsWith("workspace:")) return null;
  const candidates = [
    `${depName}@${range}`,
    `${depName}@npm:${range}`,
    range.startsWith("npm:") ? `${depName}@${range}` : "",
    range.startsWith("npm:") ? range.slice(4) : ""
  ].filter(Boolean);
  for (const c of candidates) {
    const hit = descriptorMap.get(c);
    if (hit) return hit;
  }
  return null;
}
function parseYarnLockfile(repoDir, lockfileRel, excludePatterns) {
  const rootPkgPath = path7.join(repoDir, "package.json");
  const rootPkg = readJsonFileIfExists(rootPkgPath);
  if (!rootPkg) {
    throw new DependenciesError(`yarn.lock requires package.json in ${repoDir}`);
  }
  const content = fs7.readFileSync(path7.join(repoDir, lockfileRel), "utf8");
  const isBerry = /^\s*__metadata\s*:/m.test(content);
  const entries = isBerry ? parseYarnBerry(content) : parseYarnV1(content);
  const nodes = /* @__PURE__ */ new Map();
  const descriptorMap = /* @__PURE__ */ new Map();
  for (const entry2 of entries) {
    if (entry2.isWorkspace) continue;
    const key = `${entry2.name}@${entry2.version}`;
    if (!nodes.has(key)) {
      nodes.set(key, { name: entry2.name, version: entry2.version, deps: [], optionalDeps: [] });
    }
    for (const d of entry2.descriptors) {
      descriptorMap.set(d, key);
    }
  }
  for (const entry2 of entries) {
    if (entry2.isWorkspace) continue;
    const key = `${entry2.name}@${entry2.version}`;
    const node = nodes.get(key);
    if (!node) continue;
    for (const [depName, depRange] of Object.entries(entry2.deps)) {
      const target = resolveYarnTarget(depName, depRange, descriptorMap);
      if (target && !node.deps.includes(target)) {
        node.deps.push(target);
      }
    }
  }
  const workspacesRel = ["."];
  const rawWs = rootPkg.workspaces;
  const wsPatterns = Array.isArray(rawWs) ? rawWs.filter((w) => typeof w === "string") : isRecord(rawWs) && Array.isArray(rawWs.packages) ? rawWs.packages.filter((w) => typeof w === "string") : [];
  if (wsPatterns.length > 0) {
    for (const ws of expandWorkspaceGlobs(repoDir, wsPatterns)) {
      if (!workspacesRel.includes(ws)) workspacesRel.push(ws);
    }
  }
  const roots = [];
  const excludedWorkspaces = [];
  for (const ws of workspacesRel) {
    if (shouldExcludeWorkspace(repoDir, ws, excludePatterns)) {
      excludedWorkspaces.push(ws);
      continue;
    }
    const pkg = ws === "." ? rootPkg : readJsonFileIfExists(path7.join(repoDir, ws, "package.json"));
    if (!pkg) continue;
    const reqProdDeps = {};
    if (isRecord(pkg.dependencies)) {
      for (const [k, v] of Object.entries(pkg.dependencies)) {
        if (typeof v === "string") reqProdDeps[k] = v;
      }
    }
    const optProdDeps = {};
    if (isRecord(pkg.optionalDependencies)) {
      for (const [k, v] of Object.entries(pkg.optionalDependencies)) {
        if (typeof v === "string") optProdDeps[k] = v;
      }
    }
    const devDeps = {};
    if (isRecord(pkg.devDependencies)) {
      for (const [k, v] of Object.entries(pkg.devDependencies)) {
        if (typeof v === "string") devDeps[k] = v;
      }
    }
    for (const [depName, range] of Object.entries(reqProdDeps)) {
      const target = resolveYarnTarget(depName, range, descriptorMap);
      if (target) roots.push({ workspace: ws, key: target, dev: false, optional: false });
    }
    for (const [depName, range] of Object.entries(optProdDeps)) {
      const target = resolveYarnTarget(depName, range, descriptorMap);
      if (target) roots.push({ workspace: ws, key: target, dev: false, optional: true });
    }
    for (const [depName, range] of Object.entries(devDeps)) {
      const target = resolveYarnTarget(depName, range, descriptorMap);
      if (target) roots.push({ workspace: ws, key: target, dev: true, optional: false });
    }
  }
  return {
    lockfile: lockfileRel,
    nodes,
    roots,
    excludedWorkspaces: [...new Set(excludedWorkspaces)].sort()
  };
}
function readHashedPnpmEntry(pnpmDir, dirName) {
  const m = /^(.+)_[0-9a-f]{32}$/i.exec(dirName);
  if (!m) return null;
  const at = m[1].indexOf("@", m[1].startsWith("@") ? 1 : 0);
  const prefix = at > 0 ? m[1].slice(0, at) : m[1];
  const nm = path7.join(pnpmDir, dirName, "node_modules");
  const candidates = [];
  try {
    for (const entry2 of fs7.readdirSync(nm, { withFileTypes: true })) {
      if (entry2.name.startsWith("@")) {
        for (const sub of fs7.readdirSync(path7.join(nm, entry2.name))) candidates.push(`${entry2.name}/${sub}`);
      } else if (entry2.name !== ".bin") {
        candidates.push(entry2.name);
      }
    }
  } catch {
    return null;
  }
  for (const cand of candidates) {
    if (!cand.replace(/\//g, "+").startsWith(prefix)) continue;
    const pkgDir = path7.join(nm, ...cand.split("/"));
    try {
      if (fs7.lstatSync(pkgDir).isSymbolicLink()) continue;
    } catch {
      continue;
    }
    const json = readJsonFileIfExists(path7.join(pkgDir, "package.json"));
    if (json && typeof json.name === "string" && typeof json.version === "string") {
      return { name: json.name, version: json.version, pkgDir };
    }
  }
  return null;
}
function buildPnpmStoreIndex(repoDir) {
  const index = /* @__PURE__ */ new Map();
  const pnpmDir = path7.join(repoDir, "node_modules", ".pnpm");
  if (!fs7.existsSync(pnpmDir) || !fs7.statSync(pnpmDir).isDirectory()) {
    return index;
  }
  for (const entry2 of fs7.readdirSync(pnpmDir, { withFileTypes: true })) {
    if (!entry2.isDirectory()) continue;
    const dirName = entry2.name;
    const hashed = readHashedPnpmEntry(pnpmDir, dirName);
    if (hashed) {
      if (!index.has(`${hashed.name}@${hashed.version}`)) index.set(`${hashed.name}@${hashed.version}`, hashed.pkgDir);
      continue;
    }
    const atIdx = dirName.indexOf("@", dirName.startsWith("@") ? 1 : 0);
    if (atIdx > 0) {
      const escapedName = dirName.slice(0, atIdx);
      const name = escapedName.startsWith("@") ? escapedName.replace(/\+/g, "/") : escapedName;
      const version = dirName.slice(atIdx + 1).split("_")[0];
      if (name && version) {
        const mapKey = `${name}@${version}`;
        const pkgDir = path7.join(pnpmDir, dirName, "node_modules", ...name.split("/"));
        if (!index.has(mapKey) && fs7.existsSync(path7.join(pkgDir, "package.json"))) {
          index.set(mapKey, pkgDir);
          continue;
        }
      }
    }
  }
  return index;
}
function findInstalledPackageDir(repoDir, name, version, workspaces, pnpmIndex, lockfilePath) {
  const parts = name.split("/");
  if (lockfilePath) {
    const exact = path7.join(repoDir, lockfilePath);
    if (fs7.existsSync(path7.join(exact, "package.json"))) {
      return exact;
    }
  }
  for (const ws of workspaces) {
    const candidate = ws === "." ? path7.join(repoDir, "node_modules", ...parts) : path7.join(repoDir, ws, "node_modules", ...parts);
    const pkgJson = readJsonFileIfExists(path7.join(candidate, "package.json"));
    if (pkgJson && (typeof pkgJson.version !== "string" || pkgJson.version === version)) {
      return candidate;
    }
  }
  const rootCandidate = path7.join(repoDir, "node_modules", ...parts);
  const rootPkgJson = readJsonFileIfExists(path7.join(rootCandidate, "package.json"));
  if (rootPkgJson && (typeof rootPkgJson.version !== "string" || rootPkgJson.version === version)) {
    return rootCandidate;
  }
  const pnpmHit = pnpmIndex.get(`${name}@${version}`);
  if (pnpmHit) return pnpmHit;
  for (const ws of workspaces) {
    const candidate = ws === "." ? path7.join(repoDir, "node_modules", ...parts) : path7.join(repoDir, ws, "node_modules", ...parts);
    if (fs7.existsSync(path7.join(candidate, "package.json"))) {
      return candidate;
    }
  }
  if (fs7.existsSync(path7.join(rootCandidate, "package.json"))) {
    return rootCandidate;
  }
  return null;
}
function hasLicenseFile(pkgDir) {
  try {
    return fs7.readdirSync(pkgDir).some((entry2) => LICENSE_FILE_RE.test(entry2));
  } catch {
    return false;
  }
}
function licenseFromFileHeading(text3) {
  const head = text3.split(/\r?\n/).map((l) => l.trim()).filter((l) => l.length > 0).slice(0, 3);
  const first = head[0] ?? "";
  if (/^(the\s+)?mit\s+license(\s+\(mit\))?$/i.test(first)) return "MIT";
  if (/^isc\s+license(\s+\(isc\))?$/i.test(first)) return "ISC";
  if (/^apache\s+license$/i.test(first) && /^version\s+2\.0\b/i.test(head[1] ?? "")) return "Apache-2.0";
  return null;
}
function licenseFromFile(pkgDir) {
  try {
    const file = fs7.readdirSync(pkgDir).find((entry2) => LICENSE_FILE_RE.test(entry2));
    if (!file) return { license: "NOASSERTION", licenseSource: "none" };
    const id = licenseFromFileHeading(fs7.readFileSync(path7.join(pkgDir, file), "utf8").slice(0, 2e3));
    return { license: id ?? "NOASSERTION", licenseSource: "license-file" };
  } catch {
    return { license: "NOASSERTION", licenseSource: "none" };
  }
}
function readPackageLicense(pkgDir) {
  if (!pkgDir) {
    return { license: "NOASSERTION", licenseSource: "none" };
  }
  const pkgJson = readJsonFileIfExists(path7.join(pkgDir, "package.json"));
  if (!pkgJson) {
    return licenseFromFile(pkgDir);
  }
  if (typeof pkgJson.license === "string" && pkgJson.license.trim().length > 0) {
    const raw = pkgJson.license.trim();
    if (/^see\s+licen[cs]e\s+in\b/i.test(raw)) {
      return { license: "NOASSERTION", licenseSource: "license-file" };
    }
    return { license: normalizeLicense(raw), licenseSource: "package.json" };
  }
  if (isRecord(pkgJson.license) && typeof pkgJson.license.type === "string" && pkgJson.license.type.trim().length > 0) {
    return { license: normalizeLicense(pkgJson.license.type), licenseSource: "package.json" };
  }
  if (Array.isArray(pkgJson.licenses) && pkgJson.licenses.length > 0) {
    const types = [];
    for (const item of pkgJson.licenses) {
      if (typeof item === "string" && item.trim()) {
        types.push(normalizeLicense(item));
      } else if (isRecord(item) && typeof item.type === "string" && item.type.trim()) {
        types.push(normalizeLicense(item.type));
      }
    }
    if (types.length === 1) {
      return { license: types[0], licenseSource: "package.json" };
    }
    if (types.length > 1) {
      return { license: `(${types.join(" OR ")})`, licenseSource: "package.json" };
    }
  }
  if (hasLicenseFile(pkgDir)) {
    return licenseFromFile(pkgDir);
  }
  return { license: "NOASSERTION", licenseSource: "none" };
}
function hasAnyNodeModules(repoDir, workspaces) {
  if (fs7.existsSync(path7.join(repoDir, "node_modules"))) return true;
  for (const ws of workspaces) {
    if (ws === ".") continue;
    if (fs7.existsSync(path7.join(repoDir, ws, "node_modules"))) return true;
  }
  return false;
}
function findLockfile(repoDir) {
  const candidates = [
    { kind: "pnpm", file: "pnpm-lock.yaml" },
    { kind: "npm", file: "package-lock.json" },
    { kind: "yarn", file: "yarn.lock" }
  ];
  for (const c of candidates) {
    if (fs7.existsSync(path7.join(repoDir, c.file))) {
      return c;
    }
  }
  return null;
}
function traverseGraph(graph) {
  const allWorkspaces = /* @__PURE__ */ new Set();
  const directProd = /* @__PURE__ */ new Set();
  const directDev = /* @__PURE__ */ new Set();
  const directProdWorkspaces = /* @__PURE__ */ new Map();
  const directDevWorkspaces = /* @__PURE__ */ new Map();
  const declaredAsByKey = /* @__PURE__ */ new Map();
  const reachableProd = /* @__PURE__ */ new Set();
  const reachableAll = /* @__PURE__ */ new Set();
  const reachableRequired = /* @__PURE__ */ new Set();
  const reachableProdWorkspaces = /* @__PURE__ */ new Map();
  const reachableWorkspaces = /* @__PURE__ */ new Map();
  const addWs = (map, key, ws) => {
    let s2 = map.get(key);
    if (!s2) {
      s2 = /* @__PURE__ */ new Set();
      map.set(key, s2);
    }
    s2.add(ws);
  };
  for (const r of graph.roots) {
    allWorkspaces.add(r.workspace);
    let declared = declaredAsByKey.get(r.key);
    if (!declared) {
      declared = {};
      declaredAsByKey.set(r.key, declared);
    }
    if (r.dev) {
      directDev.add(r.key);
      addWs(directDevWorkspaces, r.key, r.workspace);
      if (!declared[r.workspace]) declared[r.workspace] = "dev";
    } else {
      directProd.add(r.key);
      addWs(directProdWorkspaces, r.key, r.workspace);
      declared[r.workspace] = "prod";
    }
  }
  const bfs = (startKey, ws, isProd, rootOptional) => {
    const queue = [
      { key: startKey, viaOptional: rootOptional }
    ];
    const seenRequired = /* @__PURE__ */ new Set();
    const seenOptional = /* @__PURE__ */ new Set();
    while (queue.length > 0) {
      const { key: current, viaOptional } = queue.shift();
      const node = graph.nodes.get(current);
      const isOptHere = viaOptional || node?.markedOptional === true;
      const seenSet = isOptHere ? seenOptional : seenRequired;
      if (seenSet.has(current)) continue;
      seenSet.add(current);
      if (isProd) {
        reachableProd.add(current);
        addWs(reachableProdWorkspaces, current, ws);
      }
      reachableAll.add(current);
      addWs(reachableWorkspaces, current, ws);
      if (!isOptHere) {
        reachableRequired.add(current);
      }
      if (!node) continue;
      for (const next of node.deps) {
        queue.push({ key: next, viaOptional: isOptHere });
      }
      for (const next of node.optionalDeps) {
        queue.push({ key: next, viaOptional: true });
      }
    }
  };
  for (const r of graph.roots) {
    if (!r.dev) bfs(r.key, r.workspace, true, r.optional === true);
  }
  for (const r of graph.roots) {
    if (r.dev) bfs(r.key, r.workspace, false, r.optional === true);
  }
  const merged = /* @__PURE__ */ new Map();
  for (const key of reachableAll) {
    const node = graph.nodes.get(key);
    if (!node) continue;
    const id = `${node.name}@${node.version}`;
    const isDev = !reachableProd.has(key);
    const isDirect = isDev ? directDev.has(key) : directProd.has(key);
    const isOptional = node.hasPlatformConstraint === true || node.markedOptional === true || !reachableRequired.has(key);
    const wsSource = isDirect ? isDev ? directDevWorkspaces.get(key) ?? reachableWorkspaces.get(key) : directProdWorkspaces.get(key) ?? reachableProdWorkspaces.get(key) : isDev ? reachableWorkspaces.get(key) : reachableProdWorkspaces.get(key) ?? reachableWorkspaces.get(key);
    const keyDeclared = declaredAsByKey.get(key) ?? {};
    const existing = merged.get(id);
    if (existing) {
      const nextDev = existing.dev && isDev;
      const nextDirect = nextDev ? existing.direct || isDirect : !existing.dev && existing.direct || !isDev && isDirect;
      existing.dev = nextDev;
      existing.direct = nextDirect;
      existing.optional = existing.optional && isOptional;
      for (const [ws, kind] of Object.entries(keyDeclared)) {
        if (kind === "prod" || !existing.declaredAs[ws]) {
          existing.declaredAs[ws] = kind;
        }
      }
      if (wsSource) {
        if (!existing.dev && isDev) {
        } else {
          for (const w of wsSource) existing.workspaces.add(w);
        }
      }
      if (!existing.lockfilePath && node.lockfilePath) {
        existing.lockfilePath = node.lockfilePath;
      }
    } else {
      merged.set(id, {
        name: node.name,
        version: node.version,
        direct: isDirect,
        dev: isDev,
        optional: isOptional,
        workspaces: new Set(wsSource ?? []),
        declaredAs: { ...keyDeclared },
        lockfilePath: node.lockfilePath
      });
    }
  }
  const packages = [...merged.values()].sort((a, b) => {
    if (a.name !== b.name) return a.name < b.name ? -1 : 1;
    return a.version < b.version ? -1 : a.version > b.version ? 1 : 0;
  });
  return { packages, allWorkspaces };
}
function mostlyUnlicensed(data) {
  if ((data.source.sbom?.length ?? 0) > 0 && data.source.lockfiles.length === 0) return false;
  const prod = data.packages.filter((p) => !p.dev && !isSkippedOptional(p));
  if (prod.length === 0) return false;
  return prod.filter((p) => p.license === "NOASSERTION").length > prod.length / 2;
}
function summarizeDependencies(data, nodeModulesMissing = false) {
  let total = 0;
  let directProd = 0;
  let allProd = 0;
  let dev = 0;
  let noAssertion = 0;
  let skippedOptional = 0;
  const unknownSet = /* @__PURE__ */ new Set();
  for (const pkg of data.packages) {
    if (isSkippedOptional(pkg)) {
      skippedOptional++;
      continue;
    }
    total++;
    if (pkg.dev) {
      dev++;
    } else {
      allProd++;
      if (pkg.direct) directProd++;
    }
    if (pkg.license === "NOASSERTION") {
      noAssertion++;
    } else if (!isKnownSpdxLicense(pkg.license)) {
      unknownSet.add(pkg.license);
    }
  }
  return {
    total,
    directProd,
    allProd,
    dev,
    noAssertion,
    skippedOptional,
    excludedWorkspaces: data.excludedWorkspaces ?? [],
    unknownLicenses: [...unknownSet].sort(),
    nodeModulesMissing
  };
}
function purlOf(pkg) {
  return pkg.purl ?? buildPurl(pkg.name, pkg.version);
}
function buildPurl(name, version) {
  const encodedName = name.startsWith("@") ? `%40${name.slice(1).split("/").map(encodeURIComponent).join("/")}` : encodeURIComponent(name);
  return `pkg:npm/${encodedName}@${encodeURIComponent(version)}`;
}
function sanitizeSpdxId(raw) {
  return raw.replace(/[^A-Za-z0-9.-]/g, "-");
}
function formatSpdxTimestamp(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) {
    return (/* @__PURE__ */ new Date()).toISOString().replace(/\.\d{3}Z$/, "Z");
  }
  return d.toISOString().replace(/\.\d{3}Z$/, "Z");
}
function spdxLicense(pkg, extracted) {
  const license = normalizeLicense(pkg.license);
  if (license === "NOASSERTION" || license === "NONE") return license;
  const declare = (id, name) => {
    if (extracted.has(id)) return;
    const ref = pkg.licenseReference;
    extracted.set(id, {
      licenseId: id,
      name,
      extractedText: ref ? `License text not included. Checked at: ${ref}` : "License text not included; see the package.",
      ...ref && /^https?:\/\/\S+$/.test(ref) ? { seeAlsos: [ref] } : {}
    });
  };
  const tokens = extractLicenseIdentifiers(license);
  const hasOperator = /\s(?:AND|OR|WITH)\s/.test(license);
  if (!hasOperator && (license === "UNLICENSED" || !/^[A-Za-z0-9._+-]+$/.test(license) || license.startsWith("LicenseRef-"))) {
    const id = `LicenseRef-${sanitizeSpdxId(license.replace(/^LicenseRef-/, ""))}`;
    declare(id, license);
    return id;
  }
  let expression = license;
  for (const token of tokens) {
    if (!token.startsWith("LicenseRef-")) continue;
    const id = `LicenseRef-${sanitizeSpdxId(token.slice("LicenseRef-".length))}`;
    declare(id, token);
    expression = expression.replace(token, () => id);
  }
  return expression;
}
function generateSpdxDocument(data, options = { name: "software" }) {
  const created = formatSpdxTimestamp(data.extractedAt);
  const slug2 = sanitizeSpdxId(options.name.toLowerCase().replace(/\s+/g, "-")) || "software";
  const commitShort = data.commit.slice(0, 7);
  const usedIds = /* @__PURE__ */ new Set();
  const packages = [];
  const relationships = [];
  const extracted = /* @__PURE__ */ new Map();
  for (const pkg of data.packages) {
    let spdxId = `SPDXRef-Package-${sanitizeSpdxId(`${pkg.name}-${pkg.version}`)}`;
    if (usedIds.has(spdxId)) {
      let n = 2;
      while (usedIds.has(`${spdxId}-${n}`)) n++;
      spdxId = `${spdxId}-${n}`;
    }
    usedIds.add(spdxId);
    packages.push({
      SPDXID: spdxId,
      name: pkg.name,
      versionInfo: pkg.version,
      downloadLocation: "NOASSERTION",
      filesAnalyzed: false,
      licenseConcluded: "NOASSERTION",
      licenseDeclared: spdxLicense(pkg, extracted),
      externalRefs: [
        {
          referenceCategory: "PACKAGE-MANAGER",
          referenceType: "purl",
          referenceLocator: purlOf(pkg)
        }
      ]
    });
    if (pkg.direct) {
      relationships.push({
        spdxElementId: "SPDXRef-DOCUMENT",
        relationshipType: "DESCRIBES",
        relatedSpdxElement: spdxId
      });
    }
  }
  return {
    spdxVersion: "SPDX-2.3",
    dataLicense: "CC0-1.0",
    SPDXID: "SPDXRef-DOCUMENT",
    name: options.name,
    documentNamespace: `https://handover-kit.local/spdx/${slug2}-${commitShort}-${created.replace(/[:]/g, "")}`,
    creationInfo: {
      created,
      creators: [`Tool: handover-kit-${TOOL_VERSION}`]
    },
    packages,
    relationships,
    ...extracted.size > 0 ? { hasExtractedLicensingInfos: [...extracted.values()] } : {}
  };
}
function generateCycloneDxDocument(data, options = { name: "software" }) {
  const components = data.packages.map((pkg) => {
    const purl = purlOf(pkg);
    const component = {
      type: "library",
      "bom-ref": purl,
      name: pkg.name,
      version: pkg.version,
      purl,
      scope: pkg.dev ? "optional" : "required"
    };
    if (pkg.license && pkg.license !== "NOASSERTION") {
      const license = normalizeLicense(pkg.license);
      const ref = pkg.licenseReference;
      component.licenses = /\s(?:AND|OR|WITH)\s/.test(license) || KNOWN_SPDX_IDS.has(license) && license !== "UNLICENSED" ? [{ expression: license }] : [{ license: { name: license, ...ref && /^https?:\/\/\S+$/.test(ref) ? { url: ref } : {} } }];
    }
    return component;
  });
  return {
    bomFormat: "CycloneDX",
    specVersion: "1.5",
    serialNumber: `urn:uuid:${randomUUID()}`,
    version: 1,
    metadata: {
      timestamp: data.extractedAt,
      tools: [
        {
          vendor: "handover-kit",
          name: "handover",
          version: TOOL_VERSION
        }
      ],
      component: {
        type: "application",
        name: options.name,
        version: options.version ?? data.commit.slice(0, 7)
      }
    },
    components
  };
}
function extractDependencies(options) {
  const locale = options.locale ?? "es";
  const resolvedRepo = path7.resolve(options.repoDir);
  const resolvedPkgDir = path7.resolve(options.packageDir);
  if (!fs7.existsSync(resolvedRepo) || !fs7.statSync(resolvedRepo).isDirectory()) {
    throw new DependenciesError(`Repository directory not found: ${resolvedRepo}`);
  }
  let git2;
  try {
    git2 = readGitInfo(resolvedRepo, locale, resolvedPkgDir);
  } catch (err) {
    if (err instanceof GitRepoError) {
      throw new DependenciesError(err.message);
    }
    throw err;
  }
  const excludePatterns = options.excludeWorkspaces ?? [];
  const sbomPaths = (options.sbomFiles ?? []).map((f) => path7.resolve(resolvedRepo, f));
  const detected = findLockfile(resolvedRepo);
  if (!detected && sbomPaths.length === 0) {
    throw new DependenciesError(
      `No supported lockfile found in ${resolvedRepo} (expected pnpm-lock.yaml, package-lock.json, or yarn.lock) and no SBOM configured (dependencies.sbom or --from <sbom.json>).`
    );
  }
  const parsedSboms = [];
  for (const abs of sbomPaths) {
    try {
      parsedSboms.push({ file: abs, sbom: parseSbomFile(abs) });
    } catch (err) {
      if (err instanceof SbomError) throw new DependenciesError(err.message);
      throw err;
    }
  }
  let entries = [];
  let graph = null;
  let nodeModulesMissing = false;
  if (detected) {
    graph = detected.kind === "pnpm" ? parsePnpmLockfile(resolvedRepo, detected.file, excludePatterns) : detected.kind === "npm" ? parseNpmLockfile(resolvedRepo, detected.file, excludePatterns) : parseYarnLockfile(resolvedRepo, detected.file, excludePatterns);
    const { packages: aggregated, allWorkspaces } = traverseGraph(graph);
    nodeModulesMissing = !hasAnyNodeModules(resolvedRepo, allWorkspaces);
    const pnpmIndex = detected.kind === "pnpm" && !nodeModulesMissing ? buildPnpmStoreIndex(resolvedRepo) : /* @__PURE__ */ new Map();
    entries = aggregated.map((pkg) => {
      const workspaces = [...pkg.workspaces].sort();
      const declaredKeys = Object.keys(pkg.declaredAs).sort();
      const declaredAs = declaredKeys.length > 0 ? Object.fromEntries(declaredKeys.map((k) => [k, pkg.declaredAs[k]])) : void 0;
      const eco = parsedSboms.length > 0 ? { ecosystem: "npm" } : {};
      if (nodeModulesMissing) {
        return {
          name: pkg.name,
          version: pkg.version,
          direct: pkg.direct,
          dev: pkg.dev,
          workspaces,
          ...eco,
          ...declaredAs ? { declaredAs } : {},
          ...pkg.optional ? { optional: true } : {},
          license: "NOASSERTION",
          licenseSource: "none"
        };
      }
      const pkgDir = findInstalledPackageDir(
        resolvedRepo,
        pkg.name,
        pkg.version,
        workspaces,
        pnpmIndex,
        pkg.lockfilePath
      );
      const installed2 = pkgDir !== null;
      const { license, licenseSource } = readPackageLicense(pkgDir);
      return {
        name: pkg.name,
        version: pkg.version,
        direct: pkg.direct,
        dev: pkg.dev,
        workspaces,
        ...eco,
        ...declaredAs ? { declaredAs } : {},
        ...pkg.optional ? { optional: true } : {},
        ...pkg.optional && !installed2 ? { installed: false } : {},
        license,
        licenseSource
      };
    });
  }
  const sbomSources = [];
  const sbomWithoutGraph = [];
  if (parsedSboms.length > 0) {
    const index = /* @__PURE__ */ new Map();
    const keyOf = (e) => `${e.ecosystem ?? "npm"}|${e.name}|${e.version}`;
    for (const e of entries) index.set(keyOf(e), e);
    for (const { file, sbom } of parsedSboms) {
      const rel = path7.relative(resolvedRepo, file).replace(/\\/g, "/");
      const shown = rel && !rel.startsWith("..") && !path7.isAbsolute(rel) ? rel : path7.basename(file);
      sbomSources.push({
        file: shown,
        format: sbom.format,
        specVersion: sbom.specVersion,
        ...sbom.tool ? { tool: sbom.tool } : {}
      });
      if (!sbom.hasGraph) sbomWithoutGraph.push(shown);
      for (const e of sbom.packages) {
        const k = keyOf(e);
        const prev = index.get(k);
        if (!prev) {
          index.set(k, e);
          entries.push(e);
        } else if (prev.license === "NOASSERTION" && e.license !== "NOASSERTION") {
          prev.license = e.license;
          prev.licenseSource = e.licenseSource;
        }
      }
    }
    entries.sort((a, b) => {
      const ea = a.ecosystem ?? "npm";
      const eb = b.ecosystem ?? "npm";
      if (ea !== eb) return ea < eb ? -1 : 1;
      if (a.name !== b.name) return a.name < b.name ? -1 : 1;
      return a.version < b.version ? -1 : a.version > b.version ? 1 : 0;
    });
  }
  const data = {
    extractor: "dependencies",
    source: {
      lockfiles: graph ? [graph.lockfile] : [],
      ...sbomSources.length > 0 ? { sbom: sbomSources } : {}
    },
    ...graph && graph.excludedWorkspaces.length > 0 ? { excludedWorkspaces: graph.excludedWorkspaces } : {},
    commit: git2.commit,
    dirty: git2.dirty,
    ...git2.dirtyFiles && git2.dirtyFiles.length > 0 ? { dirtyFiles: git2.dirtyFiles } : {},
    extractedAt: options.extractedAt ?? (/* @__PURE__ */ new Date()).toISOString(),
    packages: entries
  };
  const outPath = path7.join(resolvedPkgDir, DATA_DIRNAME, DEPENDENCIES_FILENAME);
  fs7.mkdirSync(path7.dirname(outPath), { recursive: true });
  fs7.writeFileSync(outPath, `${JSON.stringify(data, null, 2)}
`, "utf8");
  const productName = options.productName || path7.basename(resolvedRepo);
  const delivered = withManualLicenses(resolvedPkgDir, data, locale);
  let spdxOutPath;
  if (options.spdxPath) {
    spdxOutPath = path7.resolve(options.spdxPath);
    fs7.mkdirSync(path7.dirname(spdxOutPath), { recursive: true });
    const spdx = generateSpdxDocument(delivered, { name: productName });
    fs7.writeFileSync(spdxOutPath, `${JSON.stringify(spdx, null, 2)}
`, "utf8");
  }
  let cyclonedxOutPath;
  if (options.cyclonedxPath) {
    cyclonedxOutPath = path7.resolve(options.cyclonedxPath);
    fs7.mkdirSync(path7.dirname(cyclonedxOutPath), { recursive: true });
    const cdx = generateCycloneDxDocument(delivered, {
      name: productName,
      version: options.productVersion
    });
    fs7.writeFileSync(cyclonedxOutPath, `${JSON.stringify(cdx, null, 2)}
`, "utf8");
  }
  const summary = summarizeDependencies(data, nodeModulesMissing);
  return { outPath, data, summary, spdxOutPath, cyclonedxOutPath, sbomWithoutGraph };
}
function withManualLicenses(packageDir, data, locale) {
  try {
    return { ...data, packages: applyLicenseOverrides(data.packages, loadDependenciesNotes(packageDir, locale).licenses) };
  } catch {
    return data;
  }
}
function refreshSbomExports(packageDir, product, locale = "es") {
  const data = loadDependenciesData(packageDir, locale);
  if (!data) return [];
  const delivered = withManualLicenses(packageDir, data, locale);
  const comparable = (doc) => JSON.stringify({ ...doc, serialNumber: void 0 });
  const written = [];
  const targets = [
    ["sbom.spdx.json", () => generateSpdxDocument(delivered, { name: product.name })],
    ["sbom.cdx.json", () => generateCycloneDxDocument(delivered, product)]
  ];
  for (const [file, generate] of targets) {
    const target = path7.join(path7.resolve(packageDir), DATA_DIRNAME, file);
    if (!fs7.existsSync(target)) continue;
    const next = generate();
    let current = null;
    try {
      current = JSON.parse(fs7.readFileSync(target, "utf8"));
    } catch {
    }
    if (current && comparable(current) === comparable(next)) continue;
    fs7.writeFileSync(target, `${JSON.stringify(next, null, 2)}
`, "utf8");
    written.push(target);
  }
  return written;
}
function loadDependenciesData(packageDir, locale = "es") {
  const filePath = path7.join(path7.resolve(packageDir), DATA_DIRNAME, DEPENDENCIES_FILENAME);
  if (!fs7.existsSync(filePath)) return null;
  let raw;
  try {
    raw = JSON.parse(fs7.readFileSync(filePath, "utf8"));
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    throw new DependenciesError(getStrings(locale).dependencies.invalidDataFile(filePath, msg));
  }
  const parsed = dependenciesDataSchema.safeParse(raw);
  if (!parsed.success) {
    const details = parsed.error.issues.map((i) => `${i.path.join(".") || "<root>"}: ${i.message}`).join("; ");
    throw new DependenciesError(getStrings(locale).dependencies.invalidDataFile(filePath, details));
  }
  return parsed.data;
}
function loadDependenciesNotes(packageDir, locale = "es") {
  const filePath = path7.join(path7.resolve(packageDir), NOTES_DIRNAME, DEPENDENCIES_NOTES_FILENAME);
  if (!fs7.existsSync(filePath)) {
    return { purposes: {}, exceptions: {}, licenses: {} };
  }
  let raw;
  try {
    const content = fs7.readFileSync(filePath, "utf8");
    if (!content.trim()) return { purposes: {}, exceptions: {}, licenses: {} };
    raw = YAML4.parse(content);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    throw new DependenciesError(getStrings(locale).dependencies.invalidNotesFile(filePath, msg));
  }
  if (raw === null || raw === void 0) {
    return { purposes: {}, exceptions: {}, licenses: {} };
  }
  const parsed = dependenciesNotesSchema.safeParse(raw);
  if (!parsed.success) {
    const details = parsed.error.issues.map((i) => `${i.path.join(".") || "<root>"}: ${i.message}`).join("; ");
    throw new DependenciesError(getStrings(locale).dependencies.invalidNotesFile(filePath, details));
  }
  return parsed.data;
}

// src/schema.ts
import { execFileSync as execFileSync2, spawn as spawn2, spawnSync as spawnSync2 } from "child_process";
import { randomBytes } from "crypto";
import fs9 from "fs";
import path9 from "path";
import YAML5 from "yaml";
import { z as z5 } from "zod";

// src/schema-error.ts
var SchemaError = class extends Error {
  constructor(message) {
    super(message);
    this.name = "SchemaError";
  }
};

// src/schema-mysql.ts
var MYSQL_CATALOG_QUERIES = {
  tables: `SELECT TABLE_SCHEMA AS \`schema\`, TABLE_NAME AS \`name\`, TABLE_COMMENT AS \`comment\`
    FROM information_schema.TABLES WHERE TABLE_TYPE = 'BASE TABLE' AND TABLE_SCHEMA IN (?) ORDER BY TABLE_SCHEMA, TABLE_NAME`,
  columns: `SELECT TABLE_SCHEMA AS \`schema\`, TABLE_NAME AS \`table\`, COLUMN_NAME AS \`name\`, COLUMN_TYPE AS \`type\`,
    IS_NULLABLE AS \`nullable\`, COLUMN_DEFAULT AS \`default\`, COLUMN_COMMENT AS \`comment\`, ORDINAL_POSITION AS \`position\`
    FROM information_schema.COLUMNS WHERE TABLE_SCHEMA IN (?) ORDER BY TABLE_SCHEMA, TABLE_NAME, ORDINAL_POSITION`,
  keys: `SELECT k.TABLE_SCHEMA AS \`schema\`, k.TABLE_NAME AS \`table\`, k.CONSTRAINT_NAME AS \`constraint\`, c.CONSTRAINT_TYPE AS \`kind\`,
    k.COLUMN_NAME AS \`column\`, k.ORDINAL_POSITION AS \`position\`, k.REFERENCED_TABLE_NAME AS refTable,
    k.REFERENCED_COLUMN_NAME AS refColumn, r.UPDATE_RULE AS updateRule, r.DELETE_RULE AS deleteRule
    FROM information_schema.KEY_COLUMN_USAGE k
    JOIN information_schema.TABLE_CONSTRAINTS c ON c.CONSTRAINT_SCHEMA = k.CONSTRAINT_SCHEMA AND c.TABLE_NAME = k.TABLE_NAME AND c.CONSTRAINT_NAME = k.CONSTRAINT_NAME
    LEFT JOIN information_schema.REFERENTIAL_CONSTRAINTS r ON r.CONSTRAINT_SCHEMA = k.CONSTRAINT_SCHEMA AND r.TABLE_NAME = k.TABLE_NAME AND r.CONSTRAINT_NAME = k.CONSTRAINT_NAME
    WHERE k.TABLE_SCHEMA IN (?) ORDER BY k.TABLE_SCHEMA, k.TABLE_NAME, k.CONSTRAINT_NAME, k.ORDINAL_POSITION`,
  checks: `SELECT c.CONSTRAINT_SCHEMA AS \`schema\`, t.TABLE_NAME AS \`table\`, c.CONSTRAINT_NAME AS \`constraint\`, c.CHECK_CLAUSE AS clause
    FROM information_schema.CHECK_CONSTRAINTS c
    JOIN information_schema.TABLE_CONSTRAINTS t ON t.CONSTRAINT_SCHEMA = c.CONSTRAINT_SCHEMA AND t.CONSTRAINT_NAME = c.CONSTRAINT_NAME AND t.CONSTRAINT_TYPE = 'CHECK'
    WHERE c.CONSTRAINT_SCHEMA IN (?) ORDER BY c.CONSTRAINT_SCHEMA, t.TABLE_NAME, c.CONSTRAINT_NAME`,
  statistics: `SELECT TABLE_SCHEMA AS \`schema\`, TABLE_NAME AS \`table\`, INDEX_NAME AS \`index\`, NON_UNIQUE AS nonUnique,
    COLUMN_NAME AS \`column\`, SEQ_IN_INDEX AS \`position\`, INDEX_TYPE AS \`type\`
    FROM information_schema.STATISTICS WHERE TABLE_SCHEMA IN (?) ORDER BY TABLE_SCHEMA, TABLE_NAME, INDEX_NAME, SEQ_IN_INDEX`,
  triggers: `SELECT TRIGGER_SCHEMA AS \`schema\`, EVENT_OBJECT_TABLE AS \`table\`, TRIGGER_NAME AS \`name\`, ACTION_TIMING AS timing,
    EVENT_MANIPULATION AS event, ACTION_STATEMENT AS statement
    FROM information_schema.TRIGGERS WHERE TRIGGER_SCHEMA IN (?) ORDER BY TRIGGER_SCHEMA, TRIGGER_NAME`
};
function rule(value) {
  return value && value !== "NO ACTION" && value !== "RESTRICT" ? value : "";
}
function mysqlTablesFromRows(rows2) {
  const key = (schema, table) => `${schema}\0${table}`;
  const byTable = /* @__PURE__ */ new Map();
  const tables = [];
  for (const t of rows2.tables) {
    const table = {
      schema: t.schema,
      name: t.name,
      comment: t.comment ? t.comment : null,
      columns: [],
      constraints: [],
      indexes: [],
      triggers: []
    };
    byTable.set(key(t.schema, t.name), table);
    tables.push(table);
  }
  for (const c of [...rows2.columns].sort((a, b) => Number(a.position) - Number(b.position))) {
    byTable.get(key(c.schema, c.table))?.columns.push({
      name: c.name,
      type: c.type,
      nullable: c.nullable === true || String(c.nullable).toUpperCase() === "YES",
      default: c.default === null || c.default === void 0 ? null : String(c.default),
      comment: c.comment ? c.comment : null
    });
  }
  const groups = /* @__PURE__ */ new Map();
  for (const k of rows2.keys) {
    const g = `${key(k.schema, k.table)}\0${k.constraint}`;
    groups.set(g, [...groups.get(g) ?? [], k]);
  }
  const kindMap = { "PRIMARY KEY": "primary", UNIQUE: "unique", "FOREIGN KEY": "foreign" };
  for (const group of groups.values()) {
    group.sort((a, b) => Number(a.position) - Number(b.position));
    const first = group[0];
    const table = byTable.get(key(first.schema, first.table));
    const kind = kindMap[first.kind];
    if (!table || !kind) continue;
    const columns = group.map((g) => g.column);
    if (kind === "primary") {
      table.constraints.push({ name: first.constraint, kind, definition: `PRIMARY KEY (${columns.join(", ")})`, columns, references: null });
    } else if (kind === "unique") {
      table.constraints.push({ name: first.constraint, kind, definition: `UNIQUE (${columns.join(", ")})`, columns, references: null });
    } else {
      const refColumns = group.map((g) => g.refColumn ?? "").filter(Boolean);
      const actions = [
        rule(first.updateRule) ? `ON UPDATE ${rule(first.updateRule)}` : "",
        rule(first.deleteRule) ? `ON DELETE ${rule(first.deleteRule)}` : ""
      ].filter(Boolean);
      table.constraints.push({
        name: first.constraint,
        kind,
        definition: `FOREIGN KEY (${columns.join(", ")}) REFERENCES ${first.refTable ?? ""} (${refColumns.join(", ")})${actions.length > 0 ? ` ${actions.join(" ")}` : ""}`,
        columns,
        references: { table: first.refTable ?? "", columns: refColumns }
      });
    }
  }
  for (const c of rows2.checks) {
    const table = byTable.get(key(c.schema, c.table));
    if (!table) continue;
    const clause = c.clause.trim();
    const names = table.columns.map((col) => col.name);
    const tokens = new Set((clause.match(/[A-Za-z_][A-Za-z0-9_]*/g) ?? []).map((x) => x.toLowerCase()));
    table.constraints.push({
      name: c.constraint,
      kind: "check",
      definition: `CHECK ${clause.startsWith("(") ? clause : `(${clause})`}`,
      columns: names.filter((n) => tokens.has(n.toLowerCase())),
      references: null
    });
  }
  const indexGroups = /* @__PURE__ */ new Map();
  for (const s2 of rows2.statistics) {
    const g = `${key(s2.schema, s2.table)}\0${s2.index}`;
    indexGroups.set(g, [...indexGroups.get(g) ?? [], s2]);
  }
  for (const group of indexGroups.values()) {
    group.sort((a, b) => Number(a.position) - Number(b.position));
    const first = group[0];
    const table = byTable.get(key(first.schema, first.table));
    if (!table) continue;
    const unique = Number(first.nonUnique) === 0;
    const cols = group.map((g) => g.column).filter((c) => Boolean(c));
    const using = first.type && first.type !== "BTREE" ? ` USING ${first.type}` : "";
    table.indexes.push({
      name: first.index,
      definition: `CREATE ${unique ? "UNIQUE " : ""}INDEX ${first.index} ON ${first.table} (${cols.join(", ")})${using}`
    });
  }
  for (const t of tables) t.indexes.sort((a, b) => a.name.localeCompare(b.name));
  for (const g of rows2.triggers) {
    byTable.get(key(g.schema, g.table))?.triggers.push({
      name: g.name,
      definition: `${g.timing} ${g.event} ON ${g.table} FOR EACH ROW ${g.statement}`
    });
  }
  return tables;
}

// src/schema-sqlite.ts
import fs8 from "fs";
import { createRequire } from "module";
import path8 from "path";
var SQLITE_SCHEMA_NAME = "main";
var BOOKKEEPING_TABLES = /* @__PURE__ */ new Set(["room_master_table", "android_metadata", "sqlite_sequence", "sqlite_stat1"]);
async function loadSqlite(locale) {
  const original = process.emitWarning;
  process.emitWarning = ((warning, ...rest) => {
    const first = rest[0];
    const type = typeof first === "string" ? first : first?.type;
    const text3 = typeof warning === "string" ? warning : warning.message;
    if (type === "ExperimentalWarning" && /sqlite/i.test(text3)) return;
    return original.call(process, warning, ...rest);
  });
  try {
    return createRequire(import.meta.url)("node:sqlite");
  } catch {
    throw new SchemaError(getStrings(locale).schema.sqliteUnavailable(process.versions.node));
  } finally {
    process.emitWarning = original;
  }
}
function quoteIdent(name) {
  return `"${name.replace(/"/g, '""')}"`;
}
function rows(db, sql) {
  return db.prepare(sql).all();
}
function str(v) {
  return v === null || v === void 0 ? "" : String(v);
}
function extractChecks(createSql) {
  const out = [];
  const re = /(?:CONSTRAINT\s+(`[^`]+`|"[^"]+"|\[[^\]]+\]|\w+)\s+)?CHECK\s*\(/gi;
  let m;
  while ((m = re.exec(createSql)) !== null) {
    let depth = 1;
    let i = re.lastIndex;
    let quote = null;
    const start = i;
    for (; i < createSql.length && depth > 0; i++) {
      const ch = createSql[i];
      if (quote) {
        if (ch === quote) quote = null;
      } else if (ch === "'" || ch === '"' || ch === "`") {
        quote = ch;
      } else if (ch === "(") {
        depth++;
      } else if (ch === ")") {
        depth--;
      }
    }
    if (depth !== 0) break;
    const name = m[1] ? m[1].replace(/^[`"[]|[`"\]]$/g, "") : null;
    out.push({ name, expression: createSql.slice(start, i - 1).trim() });
    re.lastIndex = i;
  }
  return out;
}
function referencedColumns(expression, columnNames) {
  const tokens = new Set((expression.match(/[A-Za-z_][A-Za-z0-9_]*/g) ?? []).map((t) => t.toLowerCase()));
  return columnNames.filter((c) => tokens.has(c.toLowerCase()));
}
function actionSuffix(onUpdate, onDelete) {
  const parts = [];
  if (onUpdate && onUpdate !== "NO ACTION") parts.push(`ON UPDATE ${onUpdate}`);
  if (onDelete && onDelete !== "NO ACTION") parts.push(`ON DELETE ${onDelete}`);
  return parts.length > 0 ? ` ${parts.join(" ")}` : "";
}
function introspectSqlite(db, schemaName = SQLITE_SCHEMA_NAME) {
  const master = rows(
    db,
    "SELECT name, sql FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite\\_%' ESCAPE '\\' ORDER BY name"
  );
  const triggers = rows(db, "SELECT name, tbl_name, sql FROM sqlite_master WHERE type = 'trigger' ORDER BY name");
  const tables = [];
  const pkByTable = /* @__PURE__ */ new Map();
  const infos = /* @__PURE__ */ new Map();
  for (const t of master) {
    const name = str(t.name);
    if (BOOKKEEPING_TABLES.has(name)) continue;
    const info = rows(db, `PRAGMA table_xinfo(${quoteIdent(name)})`).filter((c) => Number(c.hidden) !== 1);
    infos.set(name, info);
    pkByTable.set(
      name,
      info.filter((c) => Number(c.pk) > 0).sort((a, b) => Number(a.pk) - Number(b.pk)).map((c) => str(c.name))
    );
  }
  for (const t of master) {
    const name = str(t.name);
    const info = infos.get(name);
    if (!info) continue;
    const createSql = str(t.sql);
    const columnNames = info.map((c) => str(c.name));
    const pk = pkByTable.get(name) ?? [];
    const constraints = [];
    if (pk.length > 0) {
      constraints.push({
        name: `${name}_pkey`,
        kind: "primary",
        definition: `PRIMARY KEY (${pk.join(", ")})`,
        columns: pk,
        references: null
      });
    }
    const fkRows = rows(db, `PRAGMA foreign_key_list(${quoteIdent(name)})`);
    const fkGroups = /* @__PURE__ */ new Map();
    for (const r of fkRows) {
      const id = Number(r.id);
      fkGroups.set(id, [...fkGroups.get(id) ?? [], r]);
    }
    for (const group of [...fkGroups.entries()].sort((a, b) => a[0] - b[0]).map(([, g]) => g)) {
      group.sort((a, b) => Number(a.seq) - Number(b.seq));
      const refTable = str(group[0].table);
      const from = group.map((g) => str(g.from));
      const to = group.map((g, i) => g.to === null || g.to === void 0 ? (pkByTable.get(refTable) ?? [])[i] ?? "" : str(g.to));
      constraints.push({
        name: `fk_${name}_${from.join("_")}`,
        kind: "foreign",
        definition: `FOREIGN KEY (${from.join(", ")}) REFERENCES ${refTable} (${to.join(", ")})${actionSuffix(str(group[0].on_update), str(group[0].on_delete))}`,
        columns: from,
        references: { table: refTable, columns: to.filter(Boolean) }
      });
    }
    const indexRows = rows(db, `PRAGMA index_list(${quoteIdent(name)})`);
    const indexes = [];
    for (const ix of indexRows.sort((a, b) => str(a.name).localeCompare(str(b.name)))) {
      const ixName = str(ix.name);
      const cols = rows(db, `PRAGMA index_info(${quoteIdent(ixName)})`).sort((a, b) => Number(a.seqno) - Number(b.seqno)).map((c) => str(c.name)).filter(Boolean);
      const origin = str(ix.origin);
      const unique = Number(ix.unique) === 1;
      const own = rows(db, `SELECT sql FROM sqlite_master WHERE type = 'index' AND name = '${ixName.replace(/'/g, "''")}'`)[0];
      const definition = own?.sql ? str(own.sql) : `CREATE ${unique ? "UNIQUE " : ""}INDEX ${ixName} ON ${name} (${cols.join(", ")})`;
      indexes.push({ name: ixName, definition });
      if (origin === "u" && unique) {
        constraints.push({
          name: ixName,
          kind: "unique",
          definition: `UNIQUE (${cols.join(", ")})`,
          columns: cols,
          references: null
        });
      }
    }
    extractChecks(createSql).forEach((c, i) => {
      constraints.push({
        name: c.name ?? `${name}_check${i + 1}`,
        kind: "check",
        definition: `CHECK (${c.expression})`,
        columns: referencedColumns(c.expression, columnNames),
        references: null
      });
    });
    tables.push({
      schema: schemaName,
      name,
      comment: null,
      columns: info.map((c) => ({
        name: str(c.name),
        type: str(c.type),
        nullable: Number(c.notnull) === 0 && Number(c.pk) === 0,
        default: c.dflt_value === null || c.dflt_value === void 0 ? null : str(c.dflt_value),
        comment: null
      })),
      constraints,
      indexes,
      triggers: triggers.filter((g) => str(g.tbl_name) === name).map((g) => ({ name: str(g.name), definition: str(g.sql) }))
    });
  }
  return tables;
}
function sqliteVersion(db) {
  return str(rows(db, "SELECT sqlite_version() AS v")[0]?.v);
}
function expandSqlFiles(patterns, baseDir) {
  const out = [];
  for (const pattern of patterns) {
    const normalized = pattern.replace(/\\/g, "/");
    if (!/[*?]/.test(normalized)) {
      const p = path8.resolve(baseDir, normalized);
      if (fs8.existsSync(p) && fs8.statSync(p).isFile() && !out.includes(p)) out.push(p);
      continue;
    }
    const staticPrefix = normalized.split("/").slice(0, normalized.split("/").findIndex((seg) => /[*?]/.test(seg))).join("/");
    const root = path8.resolve(baseDir, staticPrefix || ".");
    const re = globToRegExp(normalized);
    const matches = walkFiles(root).filter((f) => re.test(path8.relative(baseDir, f).replace(/\\/g, "/"))).sort((a, b) => a.localeCompare(b));
    for (const m of matches) if (!out.includes(m)) out.push(m);
  }
  return out;
}
function globToRegExp(glob) {
  let re = "";
  for (let i = 0; i < glob.length; i++) {
    const ch = glob[i];
    if (ch === "*") {
      if (glob[i + 1] === "*") {
        i++;
        if (glob[i + 1] === "/") {
          i++;
          re += "(?:.*/)?";
        } else {
          re += ".*";
        }
      } else {
        re += "[^/]*";
      }
    } else if (ch === "?") {
      re += "[^/]";
    } else {
      re += ch.replace(/[.+^${}()|[\]\\]/g, "\\$&");
    }
  }
  return new RegExp(`^${re}$`);
}
var SKIPPED_DIRS = /* @__PURE__ */ new Set(["node_modules", ".git"]);
function walkFiles(root, maxDepth = 12) {
  const out = [];
  const visit = (dir, depth) => {
    if (depth > maxDepth) return;
    let entries;
    try {
      entries = fs8.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries) {
      const full = path8.join(dir, e.name);
      if (e.isDirectory()) {
        if (!SKIPPED_DIRS.has(e.name)) visit(full, depth + 1);
      } else if (e.isFile()) {
        out.push(full);
      }
    }
  };
  visit(root, 0);
  return out;
}
function relTo(repoDir, p) {
  return path8.relative(repoDir, p).replace(/\\/g, "/");
}
async function readSqliteFile(file, repoDir, locale) {
  const s2 = getStrings(locale).schema;
  const p = path8.resolve(repoDir, file);
  if (!fs8.existsSync(p) || !fs8.statSync(p).isFile()) throw new SchemaError(s2.sqliteFileMissing(file));
  const { DatabaseSync } = await loadSqlite(locale);
  let db;
  try {
    db = new DatabaseSync(p, { readOnly: true });
  } catch (err) {
    throw new SchemaError(s2.sqliteOpenFailed(file, err instanceof Error ? err.message : String(err)));
  }
  try {
    return { tables: introspectSqlite(db), serverVersion: sqliteVersion(db), method: "file", inputs: [relTo(repoDir, p)], notes: [] };
  } catch (err) {
    throw new SchemaError(s2.sqliteOpenFailed(file, err instanceof Error ? err.message : String(err)));
  } finally {
    db.close();
  }
}
async function readSqliteSql(patterns, repoDir, locale) {
  const s2 = getStrings(locale).schema;
  const files = expandSqlFiles(patterns, repoDir);
  if (files.length === 0) throw new SchemaError(s2.sqlNoFiles(patterns));
  const { DatabaseSync } = await loadSqlite(locale);
  const db = new DatabaseSync(":memory:");
  try {
    for (const f of files) {
      try {
        db.exec(fs8.readFileSync(f, "utf8"));
      } catch (err) {
        throw new SchemaError(s2.sqlFailed(relTo(repoDir, f), err instanceof Error ? err.message : String(err)));
      }
    }
    return { tables: introspectSqlite(db), serverVersion: sqliteVersion(db), method: "sql", inputs: files.map((f) => relTo(repoDir, f)), notes: [] };
  } finally {
    db.close();
  }
}
function roomEntityToTable(entity, schemaName) {
  const name = entity.tableName;
  const pk = entity.primaryKey?.columnNames ?? [];
  const constraints = [];
  if (pk.length > 0) {
    constraints.push({ name: `${name}_pkey`, kind: "primary", definition: `PRIMARY KEY (${pk.join(", ")})`, columns: pk, references: null });
  }
  for (const fk of entity.foreignKeys ?? []) {
    const from = fk.columns ?? [];
    const to = fk.referencedColumns ?? [];
    constraints.push({
      name: `fk_${name}_${from.join("_")}`,
      kind: "foreign",
      definition: `FOREIGN KEY (${from.join(", ")}) REFERENCES ${fk.table} (${to.join(", ")})${actionSuffix(str(fk.onUpdate), str(fk.onDelete))}`,
      columns: from,
      references: { table: fk.table, columns: to }
    });
  }
  const indexes = [];
  for (const ix of entity.indices ?? []) {
    const cols = ix.columnNames ?? [];
    const definition = ix.createSql ? ix.createSql.replace(/\$\{TABLE_NAME\}/g, name) : `CREATE ${ix.unique ? "UNIQUE " : ""}INDEX ${ix.name} ON ${name} (${cols.join(", ")})`;
    indexes.push({ name: ix.name, definition });
    if (ix.unique) {
      constraints.push({ name: ix.name, kind: "unique", definition: `UNIQUE (${cols.join(", ")})`, columns: cols, references: null });
    }
  }
  return {
    schema: schemaName,
    name,
    comment: null,
    columns: (entity.fields ?? []).map((f) => ({
      name: f.columnName,
      type: f.affinity ?? "",
      nullable: f.notNull !== true && !pk.includes(f.columnName),
      default: f.defaultValue === void 0 || f.defaultValue === "" ? null : f.defaultValue,
      comment: null
    })),
    constraints,
    indexes,
    triggers: []
  };
}
function findRoomJson(moduleDir) {
  const roots = [path8.join(moduleDir, "schemas"), moduleDir];
  const root = roots.find((r) => fs8.existsSync(r) && fs8.statSync(r).isDirectory() && walkFiles(r, 4).some((f) => /[\\/]\d+\.json$/.test(f)));
  if (!root) return [];
  const best = /* @__PURE__ */ new Map();
  for (const f of walkFiles(root, 4)) {
    const m = /(\d+)\.json$/.exec(path8.basename(f));
    if (!m) continue;
    const dbDir = path8.dirname(f);
    const version = Number(m[1]);
    const prev = best.get(dbDir);
    if (!prev || version > prev.version) best.set(dbDir, { db: path8.basename(dbDir), file: f, version });
  }
  return [...best.values()].sort((a, b) => a.db.localeCompare(b.db));
}
function unescapeLiteral(body) {
  return body.replace(/\\(u[0-9a-fA-F]{4}|.)/g, (_m, c) => {
    if (c.startsWith("u") && c.length === 5) return String.fromCharCode(Number.parseInt(c.slice(1), 16));
    switch (c) {
      case "n":
        return "\n";
      case "t":
        return "	";
      case "r":
        return "\r";
      default:
        return c;
    }
  });
}
function extractRoomImplSql(source) {
  const out = [];
  const re = /"((?:[^"\\\n]|\\.)*)"/g;
  let m;
  while ((m = re.exec(source)) !== null) {
    const sql = unescapeLiteral(m[1]).trim();
    if (/^CREATE\s+(?:UNIQUE\s+)?(?:VIRTUAL\s+)?(?:TABLE|INDEX|VIEW|TRIGGER)\b/i.test(sql) && !out.includes(sql)) out.push(sql);
  }
  return out;
}
function findRoomImpls(moduleDir) {
  const generated = path8.join(moduleDir, "build", "generated");
  if (!fs8.existsSync(generated)) return [];
  const byName = /* @__PURE__ */ new Map();
  const files = walkFiles(generated, 14).filter((f) => /_Impl\.(java|kt)$/.test(f)).sort((a, b) => a.localeCompare(b));
  for (const f of files) {
    if (!fs8.readFileSync(f, "utf8").includes("createAllTables")) continue;
    const key = path8.basename(f);
    const prev = byName.get(key);
    if (!prev || !/debug/i.test(prev) && /debug/i.test(f)) byName.set(key, f);
  }
  return [...byName.values()];
}
async function readRoom(moduleDirRel, repoDir, locale, commitDate) {
  const s2 = getStrings(locale).schema;
  const moduleDir = path8.resolve(repoDir, moduleDirRel);
  if (!fs8.existsSync(moduleDir) || !fs8.statSync(moduleDir).isDirectory()) throw new SchemaError(s2.roomDirMissing(moduleDirRel));
  const jsons = findRoomJson(moduleDir);
  if (jsons.length > 0) {
    const multi2 = jsons.length > 1;
    const tables2 = [];
    for (const j of jsons) {
      let parsed;
      try {
        parsed = JSON.parse(fs8.readFileSync(j.file, "utf8"));
      } catch (err) {
        throw new SchemaError(s2.roomJsonInvalid(relTo(repoDir, j.file), err instanceof Error ? err.message : String(err)));
      }
      const entities = parsed.database?.entities;
      if (!Array.isArray(entities)) throw new SchemaError(s2.roomJsonInvalid(relTo(repoDir, j.file), "database.entities"));
      const schemaName = multi2 ? j.db.split(".").pop() || j.db : SQLITE_SCHEMA_NAME;
      for (const e of entities) tables2.push(roomEntityToTable(e, schemaName));
    }
    const versions = jsons.map((j) => j.version);
    return {
      tables: tables2,
      serverVersion: `Room schema v${versions.join(", v")}`,
      method: "room-json",
      inputs: jsons.map((j) => relTo(repoDir, j.file)),
      notes: []
    };
  }
  const impls = findRoomImpls(moduleDir);
  if (impls.length === 0) throw new SchemaError(s2.roomNoSchema(moduleDirRel));
  const { DatabaseSync } = await loadSqlite(locale);
  const tables = [];
  let sqliteVer = "";
  const notes = [s2.roomImplNote(impls.map((f) => relTo(repoDir, f)))];
  const stale = commitDate ? impls.filter((f) => fs8.statSync(f).mtimeMs < commitDate.getTime()) : [];
  if (stale.length > 0) {
    notes.push(s2.roomImplStale(stale.map((f) => relTo(repoDir, f)), commitDate.toISOString()));
  }
  const multi = impls.length > 1;
  for (const f of impls) {
    const db = new DatabaseSync(":memory:");
    try {
      let applied = 0;
      for (const sql of extractRoomImplSql(fs8.readFileSync(f, "utf8"))) {
        try {
          db.exec(sql);
          applied++;
        } catch (err) {
          notes.push(s2.roomStatementSkipped(sql.slice(0, 60), err instanceof Error ? err.message : String(err)));
        }
      }
      if (applied === 0) throw new SchemaError(s2.roomNoSchema(moduleDirRel));
      const schemaName = multi ? path8.basename(f).replace(/_Impl\.(java|kt)$/, "") : SQLITE_SCHEMA_NAME;
      tables.push(...introspectSqlite(db, schemaName));
      sqliteVer = sqliteVersion(db);
    } finally {
      db.close();
    }
  }
  return { tables, serverVersion: sqliteVer, method: "room-impl", inputs: impls.map((f) => relTo(repoDir, f)), notes };
}

// src/proc.ts
import { spawn, spawnSync } from "child_process";
var tracked = /* @__PURE__ */ new Set();
var exitHooks = /* @__PURE__ */ new Set();
var installed = false;
function isProcessAlive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return err.code === "EPERM";
  }
}
function killProcessTree(pid) {
  if (!pid || !isProcessAlive(pid)) return;
  if (process.platform === "win32") {
    spawnSync("taskkill", ["/PID", String(pid), "/T", "/F"], { windowsHide: true, stdio: "ignore" });
    return;
  }
  try {
    process.kill(-pid, "SIGKILL");
  } catch {
    try {
      process.kill(pid, "SIGKILL");
    } catch {
    }
  }
}
function cleanupAll() {
  for (const pid of tracked) killProcessTree(pid);
  tracked.clear();
  for (const hook of exitHooks) {
    try {
      hook();
    } catch {
    }
  }
  exitHooks.clear();
}
function install() {
  if (installed) return;
  installed = true;
  process.on("exit", cleanupAll);
  for (const signal of ["SIGINT", "SIGTERM", "SIGHUP", "SIGBREAK"]) {
    process.once(signal, () => {
      cleanupAll();
      process.exit(130);
    });
  }
}
function trackProcess(pid) {
  if (!pid) return () => void 0;
  install();
  tracked.add(pid);
  return () => {
    tracked.delete(pid);
  };
}
async function ensureProcessGone(pid, graceMs = 5e3) {
  const deadline = Date.now() + graceMs;
  while (Date.now() < deadline) {
    if (!isProcessAlive(pid)) return false;
    await new Promise((resolve2) => setTimeout(resolve2, 200));
  }
  if (!isProcessAlive(pid)) return false;
  killProcessTree(pid);
  return true;
}
function onProcessExit(hook) {
  install();
  exitHooks.add(hook);
  return () => {
    exitHooks.delete(hook);
  };
}
function runTracked(file, args, options) {
  return new Promise((resolve2, reject) => {
    const child = spawn(file, args, {
      cwd: options.cwd,
      env: options.env,
      windowsHide: true,
      stdio: ["ignore", "pipe", "pipe"],
      detached: process.platform !== "win32"
    });
    const untrack = trackProcess(child.pid);
    const maxStdout = options.maxStdoutBytes ?? 16 * 1024 * 1024;
    const outChunks = [];
    let outBytes = 0;
    let overflow = false;
    let stderr = "";
    child.stdout?.on("data", (chunk) => {
      if (overflow) return;
      outBytes += chunk.length;
      if (outBytes > maxStdout) {
        overflow = true;
        if (child.pid) killProcessTree(child.pid);
        return;
      }
      outChunks.push(chunk);
    });
    child.stderr?.on("data", (chunk) => {
      stderr = (stderr + chunk.toString("utf8")).slice(-64 * 1024);
    });
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      if (child.pid) killProcessTree(child.pid);
    }, options.timeoutMs);
    child.on("error", (err) => {
      clearTimeout(timer);
      untrack();
      reject(err);
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      untrack();
      const stdout = Buffer.concat(outChunks).toString("utf8");
      if (overflow) {
        reject(new Error(`${file} produced more than ${maxStdout} bytes of output and was stopped.`));
      } else if (timedOut) {
        reject(new Error(`${file} did not finish within ${Math.round(options.timeoutMs / 1e3)} s and was stopped.`));
      } else if (code === 0) {
        resolve2({ stdout, stderr });
      } else {
        const tail = stderr.trim().split(/\r?\n/).slice(-5).join("\n");
        reject(new Error(`${file} exited with code ${code}${tail ? `: ${tail}` : ""}`));
      }
    });
  });
}
function spawnTrackedStream(file, args, options = {}) {
  const child = spawn(file, args, {
    cwd: options.cwd,
    env: options.env,
    windowsHide: true,
    stdio: ["ignore", "pipe", "pipe"],
    detached: process.platform !== "win32"
  });
  const untrack = trackProcess(child.pid);
  let finished = false;
  let timer;
  if (options.timeoutMs && options.timeoutMs > 0) {
    timer = setTimeout(() => {
      if (!finished && child.pid) killProcessTree(child.pid);
    }, options.timeoutMs);
    timer.unref?.();
  }
  child.stdout?.on("data", (chunk) => {
    options.onOutput?.("stdout", chunk.toString("utf8"));
  });
  child.stderr?.on("data", (chunk) => {
    options.onOutput?.("stderr", chunk.toString("utf8"));
  });
  const done = new Promise((resolve2) => {
    let settled = false;
    const finish = (result) => {
      if (settled) return;
      settled = true;
      finished = true;
      if (timer) clearTimeout(timer);
      untrack();
      resolve2(result);
    };
    child.on("error", (error) => finish({ code: null, error }));
    child.on("close", (code) => finish({ code }));
  });
  const stop = () => {
    if (!finished && child.pid) {
      killProcessTree(child.pid);
    }
  };
  return { pid: child.pid, done, stop };
}

// src/schema.ts
var SCHEMA_FILENAME = "schema.json";
var SCHEMA_REL_PATH = `${DATA_DIRNAME}/${SCHEMA_FILENAME}`;
var SCHEMA_NOTES_FILENAME = "schema.yaml";
var SCHEMA_NOTES_REL_PATH = `${NOTES_DIRNAME}/${SCHEMA_NOTES_FILENAME}`;
var columnSchema = z5.object({
  name: z5.string(),
  type: z5.string(),
  nullable: z5.boolean(),
  default: z5.string().nullable(),
  comment: z5.string().nullable()
});
var constraintSchema = z5.object({
  name: z5.string(),
  kind: z5.enum(["primary", "foreign", "unique", "check", "exclusion", "other"]),
  definition: z5.string(),
  columns: z5.array(z5.string()),
  references: z5.object({ table: z5.string(), columns: z5.array(z5.string()) }).nullable()
});
var tableSchema = z5.object({
  schema: z5.string(),
  name: z5.string(),
  comment: z5.string().nullable(),
  columns: z5.array(columnSchema),
  constraints: z5.array(constraintSchema),
  indexes: z5.array(z5.object({ name: z5.string(), definition: z5.string() })),
  triggers: z5.array(z5.object({ name: z5.string(), definition: z5.string() }))
});
var functionSchema = z5.object({
  schema: z5.string(),
  name: z5.string(),
  arguments: z5.string(),
  returns: z5.string(),
  language: z5.string(),
  comment: z5.string().nullable()
});
var schemaDataSchema = dataContractBaseSchema.extend({
  extractor: z5.literal("schema"),
  source: z5.object({
    /** SQL dialect of the extracted database. */
    engine: z5.enum(["postgres", "sqlite", "mysql"]),
    /** Same value as `engine`; recorded explicitly so readers do not have to infer it. */
    dialect: z5.enum(["postgres", "sqlite", "mysql"]).optional(),
    /** How the model was obtained: container/url/pglite (databases), file/sql (SQLite), room-json/room-impl (Android Room). */
    method: z5.enum(["container", "url", "pglite", "file", "sql", "room-json", "room-impl"]),
    migrate: z5.string().nullable(),
    serverVersion: z5.string(),
    /** Files the model was read from (SQLite file, SQL files, Room JSON or generated Impl), relative to the repository. */
    inputs: z5.array(z5.string()).optional()
  }),
  tables: z5.array(tableSchema),
  functions: z5.array(functionSchema)
});
var schemaNotesSchema = z5.object({
  groups: z5.array(
    z5.object({
      title: z5.string().min(1),
      description: z5.string().optional(),
      tables: z5.array(z5.string()).default([])
    })
  ).default([]),
  tables: z5.record(
    z5.string(),
    z5.object({
      description: z5.string().optional(),
      columns: z5.record(z5.string(), z5.string()).default({})
    })
  ).default({}),
  functions: z5.record(z5.string(), z5.string()).default({}),
  /** "table.column" entries the writer confirmed have no known meaning. */
  undocumented: z5.array(z5.string()).default([])
});
function redact(text3, password) {
  if (!password) return text3;
  let out = text3.replaceAll(password, "***");
  const encoded = encodeURIComponent(password);
  if (encoded !== password) out = out.replaceAll(encoded, "***");
  return out;
}
function buildPsqlConnection(parsed) {
  const host = parsed.hostname;
  const port = parsed.port || "5432";
  const user = decodeURIComponent(parsed.username);
  const password = decodeURIComponent(parsed.password);
  const database = decodeURIComponent(parsed.pathname.replace(/^\//, ""));
  return {
    host,
    port,
    user,
    password,
    database,
    env: {
      PGHOST: host,
      PGPORT: port,
      PGUSER: user,
      PGPASSWORD: password,
      PGDATABASE: database
    }
  };
}
function errorText(err) {
  const e = err;
  const parts = [e?.stderr, e?.stdout, e?.message].filter(Boolean).map((v) => String(v).trim()).filter(Boolean);
  return parts.length > 0 ? parts.join("\n") : String(err);
}
function introspectionSql(schemas) {
  const list = schemas.map((s2) => `'${s2.replace(/'/g, "''")}'`).join(",");
  return `
WITH t AS (
  SELECT c.oid, n.nspname AS schema, c.relname AS name, obj_description(c.oid, 'pg_class') AS comment
  FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE c.relkind IN ('r','p') AND n.nspname IN (${list}) AND NOT c.relispartition
    AND NOT EXISTS (SELECT 1 FROM pg_depend dep WHERE dep.objid = c.oid AND dep.deptype = 'e')
)
SELECT json_build_object(
  'serverVersion', current_setting('server_version'),
  'tables', COALESCE((SELECT json_agg(json_build_object(
    'schema', t.schema, 'name', t.name, 'comment', t.comment,
    'columns', COALESCE((SELECT json_agg(json_build_object(
        'name', a.attname,
        'type', format_type(a.atttypid, a.atttypmod),
        'nullable', NOT a.attnotnull,
        'default', pg_get_expr(d.adbin, d.adrelid),
        'comment', col_description(t.oid, a.attnum)) ORDER BY a.attnum)
      FROM pg_attribute a LEFT JOIN pg_attrdef d ON d.adrelid = a.attrelid AND d.adnum = a.attnum
      WHERE a.attrelid = t.oid AND a.attnum > 0 AND NOT a.attisdropped), '[]'::json),
    'constraints', COALESCE((SELECT json_agg(json_build_object(
        'name', k.conname,
        'kind', CASE k.contype WHEN 'p' THEN 'primary' WHEN 'f' THEN 'foreign' WHEN 'u' THEN 'unique'
                WHEN 'c' THEN 'check' WHEN 'x' THEN 'exclusion' ELSE 'other' END,
        'definition', pg_get_constraintdef(k.oid, true),
        'columns', COALESCE((SELECT json_agg(a2.attname ORDER BY x.ord) FROM unnest(k.conkey) WITH ORDINALITY x(num, ord)
                    JOIN pg_attribute a2 ON a2.attrelid = k.conrelid AND a2.attnum = x.num), '[]'::json),
        'references', CASE WHEN k.contype = 'f' THEN json_build_object(
            'table', (SELECT rc.relname FROM pg_class rc WHERE rc.oid = k.confrelid),
            'columns', COALESCE((SELECT json_agg(a3.attname ORDER BY y.ord) FROM unnest(k.confkey) WITH ORDINALITY y(num, ord)
                        JOIN pg_attribute a3 ON a3.attrelid = k.confrelid AND a3.attnum = y.num), '[]'::json))
          ELSE NULL END) ORDER BY k.contype, k.conname)
      FROM pg_constraint k WHERE k.conrelid = t.oid AND k.contype <> 'n'), '[]'::json),
    'indexes', COALESCE((SELECT json_agg(json_build_object('name', i.indexname, 'definition', i.indexdef) ORDER BY i.indexname)
      FROM pg_indexes i WHERE i.schemaname = t.schema AND i.tablename = t.name), '[]'::json),
    'triggers', COALESCE((SELECT json_agg(json_build_object('name', g.tgname, 'definition', pg_get_triggerdef(g.oid, true)) ORDER BY g.tgname)
      FROM pg_trigger g WHERE g.tgrelid = t.oid AND NOT g.tgisinternal), '[]'::json)
  ) ORDER BY t.schema, t.name) FROM t), '[]'::json),
  'functions', COALESCE((SELECT json_agg(json_build_object(
      'schema', n.nspname, 'name', p.proname,
      'arguments', pg_get_function_identity_arguments(p.oid),
      'returns', pg_get_function_result(p.oid),
      'language', l.lanname,
      'comment', obj_description(p.oid, 'pg_proc')) ORDER BY n.nspname, p.proname)
    FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace JOIN pg_language l ON l.oid = p.prolang
    WHERE n.nspname IN (${list}) AND p.prokind IN ('f','p')
      AND NOT EXISTS (SELECT 1 FROM pg_depend dep WHERE dep.objid = p.oid AND dep.deptype = 'e')), '[]'::json)
)::text;`;
}
function run(cmd, args, opts = {}) {
  return execFileSync2(cmd, args, {
    encoding: "utf8",
    stdio: ["pipe", "pipe", "pipe"],
    timeout: opts.timeoutMs ?? 12e4,
    input: opts.input,
    env: opts.env,
    maxBuffer: 256 * 1024 * 1024
  });
}
function startContainer(image, locale) {
  const s2 = getStrings(locale).schema;
  const name = `handover-schema-${randomBytes(4).toString("hex")}`;
  const password = randomBytes(12).toString("hex");
  const user = "handover";
  const database = "handover";
  try {
    run("docker", ["version", "--format", "{{.Server.Version}}"], { timeoutMs: 2e4 });
  } catch {
    throw new SchemaError(s2.dockerMissing);
  }
  try {
    run(
      "docker",
      [
        "run",
        "-d",
        "--rm",
        "--name",
        name,
        "-e",
        `POSTGRES_USER=${user}`,
        "-e",
        `POSTGRES_PASSWORD=${password}`,
        "-e",
        `POSTGRES_DB=${database}`,
        "-p",
        "127.0.0.1::5432",
        image
      ],
      { timeoutMs: 3e5 }
    );
  } catch (err) {
    throw new SchemaError(s2.containerFailed(name, redact(errorText(err), password)));
  }
  const unhook = onProcessExit(() => {
    spawnSync2("docker", ["rm", "-f", name], { stdio: "ignore", windowsHide: true, timeout: 2e4 });
  });
  const cleanup = () => {
    unhook();
    try {
      run("docker", ["rm", "-f", name], { timeoutMs: 6e4 });
    } catch {
    }
  };
  try {
    const portLine = run("docker", ["port", name, "5432/tcp"]).split(/\r?\n/)[0] ?? "";
    const port = portLine.split(":").pop()?.trim() ?? "";
    if (!/^\d+$/.test(port)) throw new SchemaError(s2.containerFailed(name, portLine));
    const deadline = Date.now() + 9e4;
    let ready = false;
    while (Date.now() < deadline) {
      const r = spawnSync2("docker", ["exec", name, "pg_isready", "-h", "127.0.0.1", "-U", user, "-d", database], {
        encoding: "utf8"
      });
      if (r.status === 0) {
        const q = spawnSync2("docker", ["exec", name, "psql", "-h", "127.0.0.1", "-U", user, "-d", database, "-Atc", "select 1"], {
          encoding: "utf8",
          env: { ...process.env }
        });
        if (q.status === 0) {
          ready = true;
          break;
        }
      }
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 1e3);
    }
    if (!ready) throw new SchemaError(s2.containerFailed(name, "pg_isready timeout"));
    const host = "127.0.0.1";
    return {
      url: `postgres://${user}:${password}@${host}:${port}/${database}`,
      host,
      port,
      user,
      password,
      database,
      psql: async (sql) => {
        try {
          return run("docker", ["exec", "-i", name, "psql", "-X", "-q", "-v", "ON_ERROR_STOP=1", "-At", "-U", user, "-d", database, "-f", "-"], {
            input: sql
          });
        } catch (err) {
          throw new SchemaError(redact(errorText(err), password));
        }
      },
      cleanup
    };
  } catch (err) {
    cleanup();
    throw new SchemaError(redact(err instanceof SchemaError ? err.message : errorText(err), password));
  }
}
function connectUrl(urlEnv, locale) {
  const s2 = getStrings(locale).schema;
  const url = process.env[urlEnv];
  if (!url) throw new SchemaError(s2.urlEnvMissing(urlEnv));
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    throw new SchemaError(s2.urlInvalid(urlEnv));
  }
  try {
    run("psql", ["--version"], { timeoutMs: 2e4 });
  } catch {
    throw new SchemaError(s2.psqlMissing);
  }
  const conn = buildPsqlConnection(parsed);
  return {
    url,
    host: conn.host,
    port: conn.port,
    user: conn.user,
    password: conn.password,
    database: conn.database,
    psql: async (sql) => {
      try {
        return run("psql", ["-X", "-q", "-v", "ON_ERROR_STOP=1", "-At", "-f", "-"], {
          input: sql,
          env: { ...process.env, ...conn.env }
        });
      } catch (err) {
        throw new SchemaError(redact(errorText(err), conn.password));
      }
    },
    cleanup: () => void 0
  };
}
function expandEnvTemplate(value, db) {
  return value.replace(/\{host\}/g, db.host).replace(/\{port\}/g, db.port).replace(/\{user\}/g, db.user).replace(/\{password\}/g, db.password).replace(/\{database\}/g, db.database).replace(/\{url\}/g, db.url);
}
async function runMigration(command, repoDir, db, extraEnv, locale, hint) {
  const s2 = getStrings(locale).schema;
  const env = {
    ...process.env,
    DATABASE_URL: db.url,
    ...db.engineEnv ?? {
      PGHOST: db.host,
      PGPORT: db.port,
      PGUSER: db.user,
      PGPASSWORD: db.password,
      PGDATABASE: db.database
    }
  };
  for (const [k, v] of Object.entries(extraEnv)) env[k] = expandEnvTemplate(v, db);
  const result = await new Promise((resolve2) => {
    const child = spawn2(command, { cwd: repoDir, env, shell: true, stdio: ["ignore", "pipe", "pipe"] });
    let out = "";
    const collect = (chunk) => {
      out = (out + chunk.toString("utf8")).slice(-64 * 1024);
    };
    child.stdout.on("data", collect);
    child.stderr.on("data", collect);
    const untrack = trackProcess(child.pid);
    const timer = setTimeout(() => child.pid && killProcessTree(child.pid), 6e5);
    child.on("error", (err) => {
      clearTimeout(timer);
      untrack();
      resolve2({ status: -1, out: `${out}
${err.message}` });
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      untrack();
      resolve2({ status: code, out });
    });
  });
  if (result.status !== 0) {
    const tail = result.out.trim().split(/\r?\n/).slice(-15).join("\n");
    throw new SchemaError(`${s2.migrateFailed(command, result.status ?? -1, redact(tail, db.password))}${hint ? `
${hint}` : ""}`);
  }
}
function resolveSchemaEngine(cfg) {
  if (cfg.engine === "sqlite") return "sqlite";
  if (cfg.engine === "mysql") return cfg.urlEnv ? "mysql-url" : "mysql-docker";
  if (cfg.engine === "pglite" || cfg.engine === "docker" || cfg.engine === "url") return cfg.engine;
  return cfg.urlEnv ? "url" : "pglite";
}
function schemaNeedsDocker(cfg) {
  const e = resolveSchemaEngine(cfg);
  return e === "docker" || e === "mysql-docker";
}
var PGLITE_EXTENSIONS = [
  "uuid_ossp",
  "pgcrypto",
  "citext",
  "pg_trgm",
  "hstore",
  "btree_gin",
  "btree_gist",
  "unaccent",
  "ltree",
  "fuzzystrmatch",
  "tablefunc",
  "cube",
  "earthdistance",
  "intarray"
];
async function startPglite(locale) {
  const s2 = getStrings(locale).schema;
  const password = randomBytes(12).toString("hex");
  const user = "postgres";
  const database = "postgres";
  let db;
  let server;
  const cleanup = async () => {
    try {
      await server?.stop();
    } catch {
    }
    try {
      await db?.close();
    } catch {
    }
  };
  try {
    const { PGlite } = await import("@electric-sql/pglite");
    const { PGLiteSocketServer } = await import("@electric-sql/pglite-socket");
    const extensions = {};
    for (const name of PGLITE_EXTENSIONS) {
      const mod = await import(`@electric-sql/pglite/contrib/${name}`);
      extensions[name] = mod[name];
    }
    db = await PGlite.create({ extensions });
    server = new PGLiteSocketServer({ db, host: "127.0.0.1", port: 0, maxConnections: 20 });
    await server.start();
    const port = server.getServerConn().split(":").pop() ?? "";
    if (!/^\d+$/.test(port)) throw new Error(`invalid port ${server.getServerConn()}`);
    const live = db;
    return {
      url: `postgresql://${user}:${password}@127.0.0.1:${port}/${database}?sslmode=disable`,
      host: "127.0.0.1",
      port,
      user,
      password,
      database,
      psql: async (sql) => {
        try {
          const res = await live.query(sql, [], { rowMode: "array" });
          const first = res.rows[0]?.[0];
          return first === void 0 || first === null ? "" : String(first);
        } catch (err) {
          throw new SchemaError(errorText(err));
        }
      },
      cleanup
    };
  } catch (err) {
    await cleanup();
    throw new SchemaError(s2.pgliteFailed(errorText(err)));
  }
}
var MYSQL_DEFAULT_IMAGE = "mysql:8";
function mysqlEnv(host, port, user, password, database) {
  return { MYSQL_HOST: host, MYSQL_TCP_PORT: port, MYSQL_USER: user, MYSQL_PWD: password, MYSQL_DATABASE: database };
}
function sleep(ms) {
  return new Promise((resolve2) => setTimeout(resolve2, ms));
}
async function startMysqlContainer(image, locale) {
  const s2 = getStrings(locale).schema;
  const name = `handover-schema-mysql-${randomBytes(4).toString("hex")}`;
  const password = randomBytes(12).toString("hex");
  const user = "root";
  const database = "handover";
  try {
    run("docker", ["version", "--format", "{{.Server.Version}}"], { timeoutMs: 2e4 });
  } catch {
    throw new SchemaError(s2.dockerMissing);
  }
  try {
    run(
      "docker",
      [
        "run",
        "-d",
        "--rm",
        "--name",
        name,
        "-e",
        `MYSQL_ROOT_PASSWORD=${password}`,
        "-e",
        `MYSQL_DATABASE=${database}`,
        "-p",
        "127.0.0.1::3306",
        image
      ],
      { timeoutMs: 3e5 }
    );
  } catch (err) {
    throw new SchemaError(s2.containerFailed(name, redact(errorText(err), password)));
  }
  const unhook = onProcessExit(() => {
    spawnSync2("docker", ["rm", "-f", name], { stdio: "ignore", windowsHide: true, timeout: 2e4 });
  });
  const cleanup = () => {
    unhook();
    try {
      run("docker", ["rm", "-f", name], { timeoutMs: 6e4 });
    } catch {
    }
  };
  try {
    const portLine = run("docker", ["port", name, "3306/tcp"]).split(/\r?\n/)[0] ?? "";
    const port = portLine.split(":").pop()?.trim() ?? "";
    if (!/^\d+$/.test(port)) throw new SchemaError(s2.containerFailed(name, portLine));
    const host = "127.0.0.1";
    const mysql = await import("mysql2/promise");
    const connect = () => mysql.createConnection({ host, port: Number(port), user, password, database, allowPublicKeyRetrieval: true });
    const deadline = Date.now() + 15e4;
    let ready = false;
    let lastError = "";
    while (Date.now() < deadline) {
      try {
        const c = await connect();
        await c.end();
        ready = true;
        break;
      } catch (err) {
        lastError = errorText(err).split("\n")[0];
        await sleep(1500);
      }
    }
    if (!ready) throw new SchemaError(s2.containerFailed(name, `mysql readiness timeout (${lastError})`));
    return {
      url: `mysql://${user}:${password}@${host}:${port}/${database}`,
      host,
      port,
      user,
      password,
      database,
      engineEnv: mysqlEnv(host, port, user, password, database),
      connect,
      cleanup
    };
  } catch (err) {
    cleanup();
    throw new SchemaError(redact(err instanceof SchemaError ? err.message : errorText(err), password));
  }
}
async function connectMysqlUrl(urlEnv, locale) {
  const s2 = getStrings(locale).schema;
  const url = process.env[urlEnv];
  if (!url) throw new SchemaError(s2.urlEnvMissing(urlEnv));
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    throw new SchemaError(s2.urlInvalid(urlEnv));
  }
  const password = decodeURIComponent(parsed.password);
  const mysql = await import("mysql2/promise");
  return {
    url,
    host: parsed.hostname,
    port: parsed.port || "3306",
    user: decodeURIComponent(parsed.username),
    password,
    database: decodeURIComponent(parsed.pathname.replace(/^\//, "")),
    engineEnv: mysqlEnv(parsed.hostname, parsed.port || "3306", decodeURIComponent(parsed.username), password, decodeURIComponent(parsed.pathname.replace(/^\//, ""))),
    connect: async () => {
      try {
        return await mysql.createConnection(url);
      } catch (err) {
        throw new SchemaError(s2.mysqlConnectFailed(redact(errorText(err), password)));
      }
    },
    cleanup: () => void 0
  };
}
function mysqlSchemaList(configured2, currentDatabase) {
  const own = configured2.filter((x) => x !== "public");
  return own.length > 0 ? own : [currentDatabase];
}
async function introspectMysql(conn, configuredSchemas, password, locale) {
  const s2 = getStrings(locale).schema;
  try {
    const [dbRows] = await conn.query("SELECT DATABASE() AS db, VERSION() AS v");
    const info = dbRows[0];
    const schemas = mysqlSchemaList(configuredSchemas, info?.db ?? "");
    const catalog = {};
    for (const [name, sql] of Object.entries(MYSQL_CATALOG_QUERIES)) {
      try {
        const [res] = await conn.query(sql, [schemas]);
        catalog[name] = res;
      } catch (err) {
        if (name === "checks") catalog[name] = [];
        else throw err;
      }
    }
    return { tables: mysqlTablesFromRows(catalog), serverVersion: info?.v ?? "" };
  } catch (err) {
    if (err instanceof SchemaError) throw err;
    throw new SchemaError(s2.mysqlConnectFailed(redact(errorText(err), password)));
  }
}
async function extractSchema(options) {
  const locale = options.locale ?? "es";
  const repoDir = path9.resolve(options.repoDir);
  const git2 = readGitInfo(repoDir, locale, options.packageDir);
  const cfg = options.config;
  const engine = resolveSchemaEngine(cfg);
  let raw;
  if (engine === "sqlite") {
    raw = await extractSqlite(cfg, repoDir, locale, options.log);
  } else if (engine === "mysql-url" || engine === "mysql-docker") {
    raw = await extractMysql(cfg, engine, repoDir, locale, options.log);
  } else {
    raw = await extractPostgres(cfg, engine, repoDir, locale, options.log);
  }
  const excluded = new Set(cfg.excludeTables);
  const data = {
    extractor: "schema",
    source: {
      engine: raw.dialect,
      dialect: raw.dialect,
      method: raw.method,
      migrate: cfg.migrate ?? null,
      serverVersion: cfg.serverVersion ?? raw.serverVersion,
      ...raw.inputs && raw.inputs.length > 0 ? { inputs: raw.inputs } : {}
    },
    commit: git2.commit,
    dirty: git2.dirty,
    ...git2.dirtyFiles && git2.dirtyFiles.length > 0 ? { dirtyFiles: git2.dirtyFiles } : {},
    extractedAt: options.extractedAt ?? (/* @__PURE__ */ new Date()).toISOString(),
    tables: raw.tables.filter((t) => !excluded.has(t.name)),
    functions: raw.functions
  };
  const parsed = schemaDataSchema.parse(data);
  const outPath = path9.join(options.packageDir, SCHEMA_REL_PATH);
  fs9.mkdirSync(path9.dirname(outPath), { recursive: true });
  fs9.writeFileSync(outPath, `${JSON.stringify(parsed, null, 2)}
`, "utf8");
  return { outPath, data: parsed };
}
async function extractPostgres(cfg, engine, repoDir, locale, log) {
  const s2 = getStrings(locale).schema;
  if (engine === "url" && !cfg.urlEnv) throw new SchemaError(s2.engineUrlRequired);
  if (engine !== "url" && !cfg.migrate) throw new SchemaError(s2.migrateRequired);
  const db = engine === "url" ? connectUrl(cfg.urlEnv, locale) : engine === "docker" ? startContainer(cfg.image ?? "postgres:16-alpine", locale) : await startPglite(locale);
  let raw;
  try {
    if (cfg.migrate) {
      log?.(s2.migrating(cfg.migrate));
      await runMigration(cfg.migrate, repoDir, db, cfg.env, locale, engine === "pglite" ? s2.pgliteMigrateHint : void 0);
    }
    raw = (await db.psql(introspectionSql(cfg.schemas))).trim();
  } finally {
    await db.cleanup();
  }
  let catalog;
  try {
    catalog = JSON.parse(raw.split(/\r?\n/).filter(Boolean).pop() ?? "{}");
  } catch {
    throw new SchemaError(s2.introspectionFailed);
  }
  return {
    dialect: "postgres",
    method: engine === "url" ? "url" : engine === "docker" ? "container" : "pglite",
    serverVersion: catalog.serverVersion,
    tables: catalog.tables ?? [],
    functions: catalog.functions ?? []
  };
}
async function extractSqlite(cfg, repoDir, locale, log) {
  const s2 = getStrings(locale).schema;
  const chosen = [cfg.database, cfg.sql, cfg.room].filter((v) => v !== void 0);
  if (chosen.length !== 1) throw new SchemaError(s2.sqliteSourceRequired);
  let cat;
  if (cfg.database) cat = await readSqliteFile(cfg.database, repoDir, locale);
  else if (cfg.sql) cat = await readSqliteSql(cfg.sql, repoDir, locale);
  else cat = await readRoom(cfg.room, repoDir, locale, readHeadCommitDate(repoDir));
  for (const note of cat.notes) log?.(note);
  return {
    dialect: "sqlite",
    method: cat.method,
    serverVersion: cat.serverVersion,
    tables: cat.tables,
    functions: [],
    inputs: cat.inputs
  };
}
async function extractMysql(cfg, engine, repoDir, locale, log) {
  const s2 = getStrings(locale).schema;
  if (engine === "mysql-docker" && !cfg.migrate) throw new SchemaError(s2.mysqlSourceRequired);
  const db = engine === "mysql-url" ? await connectMysqlUrl(cfg.urlEnv, locale) : await startMysqlContainer(cfg.image ?? MYSQL_DEFAULT_IMAGE, locale);
  try {
    if (cfg.migrate) {
      log?.(s2.migrating(cfg.migrate));
      await runMigration(cfg.migrate, repoDir, db, cfg.env, locale);
    }
    const conn = await db.connect();
    try {
      const { tables, serverVersion } = await introspectMysql(conn, cfg.schemas, db.password, locale);
      return { dialect: "mysql", method: engine === "mysql-url" ? "url" : "container", serverVersion, tables, functions: [] };
    } finally {
      await conn.end().catch(() => void 0);
    }
  } finally {
    await db.cleanup();
  }
}
function loadSchemaData(packageDir, locale = "es") {
  const p = path9.join(packageDir, SCHEMA_REL_PATH);
  if (!fs9.existsSync(p)) return null;
  let raw;
  try {
    raw = JSON.parse(fs9.readFileSync(p, "utf8"));
  } catch (err) {
    throw new SchemaError(getStrings(locale).schema.invalidDataFile(SCHEMA_REL_PATH, err instanceof Error ? err.message : String(err)));
  }
  const parsed = schemaDataSchema.safeParse(raw);
  if (!parsed.success) {
    const details = parsed.error.issues.map((i) => `${i.path.join(".") || "<root>"}: ${i.message}`).join("; ");
    throw new SchemaError(getStrings(locale).schema.invalidDataFile(SCHEMA_REL_PATH, details));
  }
  return parsed.data;
}
function loadSchemaNotes(packageDir, locale = "es") {
  const p = path9.join(packageDir, SCHEMA_NOTES_REL_PATH);
  if (!fs9.existsSync(p)) return schemaNotesSchema.parse({});
  let raw;
  try {
    const content = fs9.readFileSync(p, "utf8");
    raw = content.trim() ? YAML5.parse(content) ?? {} : {};
  } catch (err) {
    throw new SchemaError(getStrings(locale).schema.invalidNotesFile(SCHEMA_NOTES_REL_PATH, err instanceof Error ? err.message : String(err)));
  }
  const parsed = schemaNotesSchema.safeParse(raw);
  if (!parsed.success) {
    const details = parsed.error.issues.map((i) => `${i.path.join(".") || "<root>"}: ${i.message}`).join("; ");
    throw new SchemaError(getStrings(locale).schema.invalidNotesFile(SCHEMA_NOTES_REL_PATH, details));
  }
  return parsed.data;
}
function qualifiedTableName(table) {
  return `${table.schema}.${table.name}`;
}
function hasMultipleSchemas(data) {
  return new Set(data.tables.map((t) => t.schema)).size > 1;
}
function displayTableName(table, multiSchema) {
  return multiSchema ? qualifiedTableName(table) : table.name;
}
function resolveSchemaTable(tables, ref) {
  if (ref.includes(".")) {
    const exact = tables.find((t) => qualifiedTableName(t) === ref);
    return exact ? { table: exact } : { table: null, ambiguous: false };
  }
  const matches = tables.filter((t) => t.name === ref);
  if (matches.length === 1) return { table: matches[0] };
  if (matches.length > 1) return { table: null, ambiguous: true };
  return { table: null, ambiguous: false };
}
function tableNoteEntry(table, notes) {
  return notes.tables[qualifiedTableName(table)] ?? notes.tables[table.name];
}
function columnDescription(table, column, notes) {
  const fromNotes = tableNoteEntry(table, notes)?.columns[column]?.trim();
  if (fromNotes) return fromNotes;
  const col = table.columns.find((c) => c.name === column);
  return col?.comment?.trim() || null;
}
function tableDescription(table, notes) {
  return tableNoteEntry(table, notes)?.description?.trim() || table.comment?.trim() || null;
}
function summarizeSchema(data, notes) {
  const undocumented = new Set(notes.undocumented);
  let columns = 0;
  let undescribed = 0;
  let fks = 0;
  let checks = 0;
  let indexes = 0;
  let triggers = 0;
  for (const t of data.tables) {
    const qName = qualifiedTableName(t);
    const bareAmbiguous = resolveSchemaTable(data.tables, t.name).ambiguous === true;
    columns += t.columns.length;
    for (const c of t.columns) {
      const markedUndocumented = undocumented.has(`${qName}.${c.name}`) || !bareAmbiguous && undocumented.has(`${t.name}.${c.name}`);
      if (!columnDescription(t, c.name, notes) && !markedUndocumented) undescribed++;
    }
    fks += t.constraints.filter((k) => k.kind === "foreign").length;
    checks += t.constraints.filter((k) => k.kind === "check").length;
    indexes += t.indexes.length;
    triggers += t.triggers.length;
  }
  return {
    tables: data.tables.length,
    columns,
    foreignKeys: fks,
    checks,
    indexes,
    triggers,
    functions: data.functions.length,
    undescribedColumns: undescribed
  };
}

// src/api.ts
import fs10 from "fs";
import path10 from "path";
import YAML6 from "yaml";
import { z as z6 } from "zod";
var API_FILENAME = "api.json";
var API_REL_PATH = `${DATA_DIRNAME}/${API_FILENAME}`;
var API_NOTES_FILENAME = "api.yaml";
var API_NOTES_REL_PATH = `${NOTES_DIRNAME}/${API_NOTES_FILENAME}`;
var HTTP_METHODS = ["get", "post", "put", "patch", "delete", "head", "options", "trace"];
var operationSchema = z6.object({
  method: z6.string(),
  path: z6.string(),
  operationId: z6.string().nullable(),
  tags: z6.array(z6.string()),
  summary: z6.string().nullable(),
  description: z6.string().nullable(),
  deprecated: z6.boolean(),
  /** Effective security requirement names (operation level, else document level). Empty: public. */
  security: z6.array(z6.string()),
  /** Roles declared by the OpenAPI (extension configured in api.rolesExtension). */
  roles: z6.array(z6.string())
});
var apiDataSchema = dataContractBaseSchema.extend({
  extractor: z6.literal("api"),
  source: z6.object({
    format: z6.literal("openapi"),
    specVersion: z6.string(),
    location: z6.string(),
    method: z6.enum(["file", "url"]),
    title: z6.string().nullable(),
    apiVersion: z6.string().nullable(),
    basePath: z6.string().nullable()
  }),
  tags: z6.array(z6.object({ name: z6.string(), description: z6.string().nullable() })),
  securitySchemes: z6.array(z6.object({ name: z6.string(), type: z6.string(), scheme: z6.string().nullable() })),
  operations: z6.array(operationSchema)
});
var apiNotesSchema = z6.object({
  /** Tag display: title shown in the document and a description. Keys are OpenAPI tag names. */
  tags: z6.record(z6.string(), z6.object({ title: z6.string().optional(), description: z6.string().optional() })).default({}),
  /** Per operation, keyed "METHOD /path" as shown in the document (after basePath is removed). */
  operations: z6.record(z6.string(), z6.object({ summary: z6.string().optional(), roles: z6.array(z6.string()).optional() })).default({}),
  /** Text shown for an operation that requires a session but declares no roles. */
  authenticated: z6.string().optional()
});
var ApiError = class extends Error {
  constructor(message) {
    super(message);
    this.name = "ApiError";
  }
};
function asObject(v) {
  return v && typeof v === "object" && !Array.isArray(v) ? v : {};
}
function asString(v) {
  return typeof v === "string" && v.trim() ? v.trim() : null;
}
function securityNames(req) {
  if (!Array.isArray(req)) return null;
  if (req.some((r) => r && typeof r === "object" && Object.keys(r).length === 0)) return [];
  const names = /* @__PURE__ */ new Set();
  for (const r of req) for (const k of Object.keys(asObject(r))) names.add(k);
  return [...names];
}
function stripBase(p, basePath) {
  if (!basePath) return p;
  const base = basePath.replace(/\/+$/, "");
  if (p === base) return "/";
  return p.startsWith(`${base}/`) ? p.slice(base.length) : p;
}
function stripUrlCredentials(location) {
  try {
    const url = new URL(location);
    if (url.username || url.password) {
      url.username = "";
      url.password = "";
      return url.toString();
    }
    return location;
  } catch {
    return location;
  }
}
function redactUrlError(message, rawLocation, safeLocation) {
  if (rawLocation === safeLocation) return message;
  let out = message.replaceAll(rawLocation, safeLocation);
  try {
    const u = new URL(rawLocation);
    if (u.password) {
      out = out.replaceAll(u.password, "***");
      const decoded = decodeURIComponent(u.password);
      if (decoded !== u.password) out = out.replaceAll(decoded, "***");
    }
  } catch {
  }
  return out;
}
function resolveJsonPointer(root, pointer) {
  if (!pointer.startsWith("#/")) return void 0;
  const parts = pointer.slice(2).split("/").map((p) => p.replace(/~1/g, "/").replace(/~0/g, "~"));
  let cur = root;
  for (const part of parts) {
    if (!cur || typeof cur !== "object" || Array.isArray(cur)) return void 0;
    cur = cur[part];
  }
  return cur;
}
function parseOpenApi(doc, options) {
  const root = asObject(doc);
  const specVersion = asString(root.openapi) ?? asString(root.swagger);
  if (!specVersion || !root.paths) throw new ApiError("not-openapi");
  const info = asObject(root.info);
  const rolesKey = options.rolesExtension ?? "x-roles";
  const basePath = options.basePath ?? null;
  const docSecurity = securityNames(root.security) ?? [];
  const tags = (Array.isArray(root.tags) ? root.tags : []).map((t) => asObject(t)).filter((t) => asString(t.name)).map((t) => ({ name: asString(t.name), description: asString(t.description) }));
  const schemesObj = asObject(asObject(root.components).securitySchemes ?? root.securityDefinitions);
  const securitySchemes = Object.entries(schemesObj).map(([name, v]) => {
    const o = asObject(v);
    return { name, type: asString(o.type) ?? "unknown", scheme: asString(o.scheme) };
  });
  const operations = [];
  const skippedRefs = [];
  for (const [rawPath, item] of Object.entries(asObject(root.paths))) {
    let pathItem = asObject(item);
    const seenRefs = /* @__PURE__ */ new Set();
    let unresolved = false;
    while (typeof pathItem.$ref === "string") {
      const ref = pathItem.$ref;
      if (!ref.startsWith("#/") || seenRefs.has(ref)) {
        skippedRefs.push(rawPath);
        unresolved = true;
        break;
      }
      seenRefs.add(ref);
      const target = resolveJsonPointer(root, ref);
      if (!target || typeof target !== "object" || Array.isArray(target)) {
        skippedRefs.push(rawPath);
        unresolved = true;
        break;
      }
      pathItem = target;
    }
    if (unresolved) continue;
    for (const key of Object.keys(pathItem)) {
      const method = key.toLowerCase();
      if (!HTTP_METHODS.includes(method)) continue;
      const op = asObject(pathItem[key]);
      const rolesRaw = op[rolesKey] ?? pathItem[rolesKey];
      operations.push({
        method: method.toUpperCase(),
        path: stripBase(rawPath, basePath),
        operationId: asString(op.operationId),
        tags: Array.isArray(op.tags) ? op.tags.filter((t) => typeof t === "string") : [],
        summary: asString(op.summary),
        description: asString(op.description),
        deprecated: op.deprecated === true,
        security: securityNames(op.security) ?? docSecurity,
        roles: Array.isArray(rolesRaw) ? rolesRaw.filter((r) => typeof r === "string") : []
      });
    }
  }
  return { specVersion, title: asString(info.title), apiVersion: asString(info.version), tags, securitySchemes, operations, skippedRefs };
}
function parseText(text3) {
  const trimmed = text3.trimStart();
  return trimmed.startsWith("{") ? JSON.parse(text3) : YAML6.parse(text3);
}
async function extractApi(options) {
  const locale = options.locale ?? "es";
  const s2 = getStrings(locale).api;
  const repoDir = path10.resolve(options.repoDir);
  const location = options.from ?? options.config.openapi;
  const git2 = readGitInfo(repoDir, locale, options.packageDir);
  const isUrl = /^https?:\/\//i.test(location);
  const safeLocation = isUrl ? stripUrlCredentials(location) : location;
  let text3;
  if (isUrl) {
    let res;
    try {
      res = await fetch(location, {
        headers: { accept: "application/json, application/yaml;q=0.9, */*;q=0.5" },
        signal: AbortSignal.timeout(3e4)
      });
    } catch (err) {
      const msg = redactUrlError(err instanceof Error ? err.message : String(err), location, safeLocation);
      throw new ApiError(s2.fetchFailed(safeLocation, msg));
    }
    if (!res.ok) throw new ApiError(s2.fetchFailed(safeLocation, `HTTP ${res.status}`));
    text3 = await res.text();
  } else {
    const file = path10.resolve(repoDir, location);
    if (!fs10.existsSync(file)) throw new ApiError(s2.fileMissing(location));
    text3 = fs10.readFileSync(file, "utf8");
  }
  let parsedDoc;
  try {
    parsedDoc = parseOpenApi(parseText(text3), {
      basePath: options.config.basePath ?? null,
      rolesExtension: options.config.rolesExtension
    });
  } catch {
    throw new ApiError(s2.notOpenApi(safeLocation));
  }
  const data = {
    extractor: "api",
    source: {
      format: "openapi",
      specVersion: parsedDoc.specVersion,
      location: safeLocation,
      method: isUrl ? "url" : "file",
      title: parsedDoc.title,
      apiVersion: parsedDoc.apiVersion,
      basePath: options.config.basePath ?? null
    },
    commit: git2.commit,
    dirty: git2.dirty,
    ...git2.dirtyFiles && git2.dirtyFiles.length > 0 ? { dirtyFiles: git2.dirtyFiles } : {},
    extractedAt: options.extractedAt ?? (/* @__PURE__ */ new Date()).toISOString(),
    tags: parsedDoc.tags,
    securitySchemes: parsedDoc.securitySchemes,
    operations: parsedDoc.operations
  };
  const valid = apiDataSchema.parse(data);
  const outPath = path10.join(options.packageDir, API_REL_PATH);
  fs10.mkdirSync(path10.dirname(outPath), { recursive: true });
  fs10.writeFileSync(outPath, `${JSON.stringify(valid, null, 2)}
`, "utf8");
  return { outPath, data: valid, skippedRefs: parsedDoc.skippedRefs };
}
function loadApiData(packageDir, locale = "es") {
  const p = path10.join(packageDir, API_REL_PATH);
  if (!fs10.existsSync(p)) return null;
  let raw;
  try {
    raw = JSON.parse(fs10.readFileSync(p, "utf8"));
  } catch (err) {
    throw new ApiError(getStrings(locale).api.invalidDataFile(API_REL_PATH, err instanceof Error ? err.message : String(err)));
  }
  const parsed = apiDataSchema.safeParse(raw);
  if (!parsed.success) {
    const details = parsed.error.issues.map((i) => `${i.path.join(".") || "<root>"}: ${i.message}`).join("; ");
    throw new ApiError(getStrings(locale).api.invalidDataFile(API_REL_PATH, details));
  }
  return parsed.data;
}
function loadApiNotes(packageDir, locale = "es") {
  const p = path10.join(packageDir, API_NOTES_REL_PATH);
  if (!fs10.existsSync(p)) return apiNotesSchema.parse({});
  let raw;
  try {
    const content = fs10.readFileSync(p, "utf8");
    raw = content.trim() ? YAML6.parse(content) ?? {} : {};
  } catch (err) {
    throw new ApiError(getStrings(locale).api.invalidNotesFile(API_NOTES_REL_PATH, err instanceof Error ? err.message : String(err)));
  }
  const parsed = apiNotesSchema.safeParse(raw);
  if (!parsed.success) {
    const details = parsed.error.issues.map((i) => `${i.path.join(".") || "<root>"}: ${i.message}`).join("; ");
    throw new ApiError(getStrings(locale).api.invalidNotesFile(API_NOTES_REL_PATH, details));
  }
  return parsed.data;
}
function operationKey(op) {
  return `${op.method} ${op.path}`;
}
function orderedTags(data, notes) {
  const used = new Set(data.operations.map((o) => o.tags[0] ?? ""));
  const order = [];
  for (const t of [...Object.keys(notes?.tags ?? {}), ...data.tags.map((x) => x.name)]) {
    if (used.has(t) && !order.includes(t)) order.push(t);
  }
  const rest = [...used].filter((t) => !order.includes(t)).sort((a, b) => a.localeCompare(b));
  return [...order, ...rest];
}
function operationsOfTag(data, tag) {
  return data.operations.filter((o) => (o.tags[0] ?? "") === tag);
}
function operationSummary(op, notes) {
  return notes.operations[operationKey(op)]?.summary?.trim() || op.summary || null;
}
function operationRoles(op, notes) {
  return notes.operations[operationKey(op)]?.roles ?? op.roles;
}

// src/facts-util.ts
import { execFileSync as execFileSync3 } from "child_process";
import fs11 from "fs";
import path11 from "path";
var WALK_SKIP = /* @__PURE__ */ new Set(["node_modules", ".git", "dist", "build", "coverage", ".next", "target", "vendor", ".venv", "__pycache__"]);
var MAX_FILE_BYTES = 1e6;
function toRel(repoDir, abs) {
  return path11.relative(repoDir, abs).replace(/\\/g, "/");
}
function listRepoFiles(repoDir, packageDir, exclude = []) {
  const pkgRel = toRel(repoDir, packageDir);
  const skipPrefixes = [...exclude.map((e) => e.replace(/\\/g, "/").replace(/\/+$/, "")), ...pkgRel && !pkgRel.startsWith("..") ? [pkgRel] : []];
  const skipped = (rel) => skipPrefixes.some((p) => rel === p || rel.startsWith(`${p}/`));
  const present = (rel) => {
    try {
      return fs11.statSync(path11.join(repoDir, rel)).isFile();
    } catch {
      return false;
    }
  };
  let files = [];
  let viaGit = false;
  try {
    const out = execFileSync3("git", ["ls-files", "-co", "--exclude-standard", "-z"], {
      cwd: repoDir,
      encoding: "utf8",
      maxBuffer: 256 * 1024 * 1024,
      stdio: ["ignore", "pipe", "ignore"]
    });
    files = out.split("\0").filter(Boolean);
    viaGit = true;
  } catch {
    const walk = (rel) => {
      let entries;
      try {
        entries = fs11.readdirSync(path11.join(repoDir, rel), { withFileTypes: true });
      } catch {
        return;
      }
      for (const e of entries) {
        const child = rel ? `${rel}/${e.name}` : e.name;
        if (e.isDirectory()) {
          if (!WALK_SKIP.has(e.name)) walk(child);
        } else if (e.isFile()) files.push(child);
      }
    };
    walk("");
  }
  const result = [...new Set(files.map((f) => f.replace(/\\/g, "/")))].filter((f) => !skipped(f) && !f.split("/").includes("node_modules") && present(f)).sort();
  return { files: result, viaGit };
}
function readText(repoDir, rel) {
  try {
    const abs = path11.join(repoDir, rel);
    const st = fs11.statSync(abs);
    if (!st.isFile() || st.size > MAX_FILE_BYTES) return null;
    const buf = fs11.readFileSync(abs);
    if (buf.includes(0)) return null;
    return buf.toString("utf8").replace(/^\uFEFF/, "").replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  } catch {
    return null;
  }
}
function lineAt(text3, offset) {
  let line = 1;
  for (let i = 0; i < offset && i < text3.length; i++) if (text3.charCodeAt(i) === 10) line++;
  return line;
}
var SECRET_NAME_RE = /(PASS|SECRET|TOKEN|KEY|PRIVATE|CREDENTIAL|PWD|SALT)/i;
function isSecretName(name) {
  return SECRET_NAME_RE.test(name);
}
var SECRET_VALUE_RES = [
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
  /\b(sk|pk|rk)[-_](live|test|proj)?[-_]?[A-Za-z0-9]{16,}/,
  /\b(ghp|gho|ghs|ghu|github_pat)_[A-Za-z0-9_]{16,}/,
  /\bAKIA[0-9A-Z]{16}\b/,
  /\bxox[abprs]-[A-Za-z0-9-]{10,}/,
  /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\./,
  // URL with credentials: scheme://user:password@host
  /:\/\/[^/\s:@]+:[^/\s@]+@/
];
function valueLooksSecret(value) {
  const v = value.trim();
  if (!v) return false;
  if (SECRET_VALUE_RES.some((re) => re.test(v))) return true;
  if (v.length >= 24 && /^[A-Za-z0-9+=]+$/.test(v) && /[A-Za-z]/.test(v) && /\d/.test(v)) return true;
  return false;
}
function redactCommand(command) {
  let out = command.replace(
    /\b([A-Za-z_][A-Za-z0-9_]*)=("[^"]*"|'[^']*'|\S+)/g,
    (m, name, val) => isSecretName(name) || valueLooksSecret(val.replace(/^["']|["']$/g, "")) ? `${name}=***` : m
  );
  out = out.replace(/(--?[A-Za-z-]*(?:pass(?:word)?|secret|token|key|credential)[A-Za-z-]*)(\s+|=)("[^"]*"|'[^']*'|\S+)/gi, "$1$2***");
  out = out.replace(/(\s(?:-u|--user|--proxy-user)(?:\s+|=))("[^"]*"|'[^']*'|\S+)/g, (m, flag, val) => val.includes(":") ? `${flag}${val.split(":")[0].replace(/^["']/, "")}:***` : m);
  out = out.replace(/\b(Bearer|Basic)\s+[A-Za-z0-9._~+/=-]{8,}/g, "$1 ***");
  out = out.replace(/:\/\/([^/\s:@]+):[^/\s@]+@/g, "://$1:***@");
  const tokens = out.split(/(\s+)/);
  return tokens.map((t) => valueLooksSecret(t.replace(/^["']|["']$/g, "")) ? "***" : t).join("");
}
function oneLine(text3, max = 200) {
  const first = text3.trim().split("\n")[0].trim();
  return first.length > max ? `${first.slice(0, max - 1)}\u2026` : first;
}
var certain = () => ({ uncertain: false, reasons: [], uncertainFields: [] });
function markUncertain(u, reason, fields) {
  u.uncertain = true;
  if (!u.reasons.includes(reason)) u.reasons.push(reason);
  for (const f of fields) if (!u.uncertainFields.includes(f)) u.uncertainFields.push(f);
}
function isInterpolated(value) {
  return /\$\{[^}]*\}|\$[A-Za-z_]|\$\(|`[^`]*`/.test(value);
}
function globToRegExp2(glob) {
  const g = glob.replace(/\\/g, "/").replace(/^\.\//, "").replace(/\/+$/, "");
  let out = "";
  let depth = 0;
  for (let i = 0; i < g.length; i++) {
    const c = g[i];
    if (c === "*") {
      if (g[i + 1] === "*") {
        i++;
        if (g[i + 1] === "/") {
          i++;
          out += "(?:.*/)?";
        } else out += ".*";
      } else out += "[^/]*";
    } else if (c === "?") out += "[^/]";
    else if (c === "{") {
      depth++;
      out += "(?:";
    } else if (c === "}" && depth > 0) {
      depth--;
      out += ")";
    } else if (c === "," && depth > 0) out += "|";
    else out += c.replace(/[.+^$()|[\]\\]/g, "\\$&");
  }
  return new RegExp(`^${out}(?:/.*)?$`, "i");
}
function matchesAnyGlob(rel, globs) {
  return globs.some((g) => globToRegExp2(g).test(rel));
}

// src/facts-env.ts
var ENV_FILE_RE = /^\.?env(\.[^/]+)?\.(example|sample|template)$|^(example|sample)\.env$|^env\.(example|sample|template)$/i;
function isEnvExampleFile(rel) {
  const base = rel.split("/").pop() ?? rel;
  return ENV_FILE_RE.test(base);
}
function parseEnvFile(text3, file) {
  const out = [];
  const lines = text3.split("\n");
  for (let i = 0; i < lines.length; i++) {
    const m = /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_.-]*)\s*=(.*)$/.exec(lines[i]);
    if (!m || /^\s*#/.test(lines[i])) continue;
    const name = m[1];
    let raw = m[2].trim();
    let quote = null;
    if (raw.startsWith('"') || raw.startsWith("'")) {
      quote = raw[0];
      const end = raw.indexOf(quote, 1);
      if (end > 0) {
        raw = raw.slice(1, end);
      } else {
        let acc = raw.slice(1);
        let j = i + 1;
        while (j < lines.length && !lines[j].includes(quote)) acc += `
${lines[j++]}`;
        if (j < lines.length) acc += `
${lines[j].slice(0, lines[j].indexOf(quote))}`;
        raw = acc;
        i = j;
      }
    } else {
      raw = raw.replace(/\s+#.*$/, "").trim();
    }
    const line = lineOfIndex(lines, name, i);
    const interpolated = quote !== "'" && isInterpolated(raw);
    if (raw === "") out.push({ name, type: "env-file", file, line, passthrough: true });
    else if (interpolated) out.push({ name, type: "env-file", file, line, expr: raw, interpolated: true });
    else out.push({ name, type: "env-file", file, line, example: raw });
  }
  return out;
}
function lineOfIndex(lines, name, from) {
  for (let k = from; k >= 0; k--) if (new RegExp(`^\\s*(?:export\\s+)?${name.replace(/[.$]/g, "\\$&")}\\s*=`).test(lines[k])) return k + 1;
  return from + 1;
}
var CODE_EXT_RE = /\.(js|jsx|ts|tsx|mjs|cjs|py|java|kt|kts|cs)$/i;
var TEST_PATH_RE = /(^|\/)(tests?|__tests__|spec|specs|e2e|__mocks__|fixtures)\/|\.(test|spec)\.[a-z]+$|(^|\/)(test_[^/]+|[^/]+_test)\.py$|(^|\/)src\/test\//i;
var SPRING_FILE_RE = /(^|\/)(application|bootstrap)[^/]*\.(properties|ya?ml)$/i;
function isCodeFile(rel) {
  return CODE_EXT_RE.test(rel) && !TEST_PATH_RE.test(rel);
}
function isSpringConfig(rel) {
  return SPRING_FILE_RE.test(rel);
}
var NAME = "[A-Za-z_][A-Za-z0-9_]*";
var CODE_PATTERNS = [
  new RegExp(`process\\.env\\.(${NAME})`, "g"),
  new RegExp(`process\\.env\\[\\s*['"\`](${NAME})['"\`]\\s*\\]`, "g"),
  new RegExp(`import\\.meta\\.env\\.(${NAME})`, "g"),
  new RegExp(`os\\.environ\\[\\s*['"](${NAME})['"]\\s*\\]`, "g"),
  new RegExp(`os\\.environ\\.get\\(\\s*['"](${NAME})['"]`, "g"),
  new RegExp(`os\\.getenv\\(\\s*['"](${NAME})['"]`, "g"),
  new RegExp(`System\\.getenv\\(\\s*"(${NAME})"`, "g"),
  new RegExp(`Environment\\.GetEnvironmentVariable\\(\\s*"(${NAME})"`, "g")
];
function scanCodeEnv(text3, file) {
  const out = [];
  const seen = /* @__PURE__ */ new Set();
  for (const re of CODE_PATTERNS) {
    re.lastIndex = 0;
    let m;
    while (m = re.exec(text3)) {
      const line = lineAt(text3, m.index);
      const key = `${m[1]}:${line}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ name: m[1], type: "code-read", file, line, heuristic: true });
    }
  }
  return out;
}
function scanSpringPlaceholders(text3, file) {
  const out = [];
  const re = /\$\{([A-Z][A-Z0-9_]*)(?::([^}$]*))?\}/g;
  let m;
  while (m = re.exec(text3)) {
    const occ = { name: m[1], type: "spring-placeholder", file, line: lineAt(text3, m.index), heuristic: true };
    if (m[2] !== void 0 && m[2] !== "") occ.literalDefault = m[2];
    out.push(occ);
  }
  return out;
}
var ORIGIN_PRIORITY = {
  "env-file": 0,
  "compose-environment": 1,
  "compose-reference": 2,
  "spring-placeholder": 3,
  "code-read": 4
};
var here = (o) => `${o.file}:${o.line}`;
function buildEnvFacts(occurrences, fileServices = /* @__PURE__ */ new Map()) {
  const byName = /* @__PURE__ */ new Map();
  for (const o of occurrences) {
    const list = byName.get(o.name) ?? [];
    list.push(o);
    byName.set(o.name, list);
  }
  const facts = [];
  for (const [name, occs] of [...byName.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
    occs.sort((a, b) => ORIGIN_PRIORITY[a.type] - ORIGIN_PRIORITY[b.type] || a.file.localeCompare(b.file) || a.line - b.line);
    const nameSecret = isSecretName(name);
    const valueSecret = occs.some((o) => [o.example, o.literalDefault, o.expr].some((v) => v !== void 0 && valueLooksSecret(v))) || occs.some((o) => o.secretHint);
    const secret = nameSecret || valueSecret;
    const u = certain();
    const show = (v) => secret ? "(valor oculto)" : v;
    const declared = occs.filter((o) => o.type !== "code-read" && o.type !== "spring-placeholder");
    const codeOnly = declared.length === 0;
    const composeOccs = occs.filter((o) => o.type === "compose-environment" || o.type === "compose-reference");
    for (const o of occs.filter((x) => x.interpolated)) {
      const field = o.type === "env-file" ? "example" : "default";
      markUncertain(
        u,
        secret ? `valor interpolado o calculado en tiempo de ejecucion en ${here(o)}` : `valor interpolado o calculado en tiempo de ejecucion (${o.expr}) en ${here(o)}`,
        [field]
      );
    }
    const literals = occs.flatMap((o) => [o.example, o.literalDefault].filter((v) => v !== void 0 && v !== ""));
    const hasEmptyDefault = occs.some((o) => o.literalDefault === "");
    const distinct = [...new Set(literals)];
    if (distinct.length > 1) {
      const where = occs.filter((o) => (o.example ?? o.literalDefault) !== void 0 && (o.example ?? o.literalDefault) !== "").map((o) => `${here(o)}=${show(o.example ?? o.literalDefault)}`).join(", ");
      markUncertain(u, `definida en varios sitios con valores distintos: ${where}`, ["default", "example"]);
    }
    const requiredMarker = occs.some((o) => o.requiredMarker);
    if (requiredMarker && occs.some((o) => o.literalDefault !== void 0 || o.fallbackInExpr)) {
      const req = occs.find((o) => o.requiredMarker);
      const def = occs.find((o) => o.literalDefault !== void 0 || o.fallbackInExpr);
      markUncertain(u, `requerida con \${X:?} en ${here(req)} pero con valor por defecto en ${here(def)}: depende de que archivo compose se use`, ["required"]);
    }
    const hasDefault = occs.some((o) => o.literalDefault !== void 0 || o.fallbackInExpr) ? "yes" : composeOccs.length > 0 ? "no" : "unknown";
    const required = requiredMarker ? "yes" : composeOccs.length > 0 ? hasDefault === "yes" ? "no" : "no-default" : "unknown";
    const defaults = [...new Set(occs.map((o) => o.literalDefault).filter((v) => v !== void 0 && v !== ""))];
    if (defaults.length === 0 && hasEmptyDefault) defaults.push("");
    const examples = [...new Set(occs.map((o) => o.example).filter((v) => v !== void 0 && v !== ""))];
    const uncertainDefault = u.uncertainFields.includes("default");
    const uncertainExample = u.uncertainFields.includes("example");
    const defaultValue = !secret && !uncertainDefault && defaults.length === 1 ? defaults[0] : void 0;
    const exampleValue = !secret && !uncertainExample && examples.length === 1 ? examples[0] : void 0;
    const services = /* @__PURE__ */ new Set();
    for (const o of occs) {
      if (o.service) services.add(o.service);
      for (const s2 of fileServices.get(o.file) ?? []) if (o.type === "env-file") services.add(s2);
    }
    const literalIds = [...new Set(occs.flatMap((o) => [o.example, o.literalDefault].filter((v) => v !== void 0 && v !== "")))];
    const sources = occs.map((o) => ({
      type: o.type,
      file: o.file,
      line: o.line,
      ...o.service ? { service: o.service } : {},
      ...!secret && o.example !== void 0 ? { value: o.example } : !secret && o.literalDefault !== void 0 ? { value: o.literalDefault } : {},
      ...!secret && o.expr !== void 0 ? { expr: o.expr } : {},
      hasValue: o.example !== void 0 || o.literalDefault !== void 0 || o.expr !== void 0,
      ...o.requiredMarker ? { requiredMarker: true } : {},
      ...o.heuristic ? { heuristic: true } : {},
      ...o.interpolated ? { interpolated: true } : {},
      ...o.fallbackInExpr ? { fallback: true } : {},
      ...o.passthrough ? { passthrough: true } : {},
      ...o.example ?? o.literalDefault ? { valueId: literalIds.indexOf(o.example ?? o.literalDefault) } : {}
    }));
    const first = occs[0];
    facts.push({
      name,
      secret,
      ...secret ? { secretReason: nameSecret ? "name" : "value" } : {},
      hasDefault,
      ...defaultValue !== void 0 ? { default: defaultValue } : {},
      hasExample: examples.length > 0 || occs.some((o) => o.example !== void 0 && o.example !== ""),
      ...exampleValue !== void 0 ? { example: exampleValue } : {},
      required,
      services: [...services].sort(),
      codeOnly,
      heuristic: codeOnly || occs.every((o) => o.heuristic),
      sources,
      origin: { file: first.file, line: first.line },
      ...u
    });
  }
  return facts;
}

// src/facts-filter.ts
function parseFileGlobs(value) {
  return (value ?? "").split(",").map((g) => g.trim()).filter(Boolean);
}
function knownDeclaringFiles(facts) {
  return [.../* @__PURE__ */ new Set([...facts.source.composeFiles, ...facts.source.envFiles, ...facts.services.map((s2) => s2.file)])].sort();
}
var HIDDEN = "\0hidden";
function toOccurrence(fact, s2) {
  const literal = s2.valueId !== void 0 ? s2.value ?? `\0v${s2.valueId}` : s2.value;
  const o = { name: fact.name, type: s2.type, file: s2.file, line: s2.line };
  if (s2.service) o.service = s2.service;
  if (s2.heuristic) o.heuristic = true;
  if (fact.secret) o.secretHint = true;
  if (s2.requiredMarker) o.requiredMarker = true;
  if (s2.interpolated) o.interpolated = true;
  if (s2.fallback) o.fallbackInExpr = true;
  if (s2.passthrough) o.passthrough = true;
  if (s2.expr !== void 0) o.expr = s2.expr;
  if (literal !== void 0) {
    if (s2.type === "env-file") o.example = literal;
    else o.literalDefault = literal;
  }
  if (s2.hasValue && o.expr === void 0 && literal === void 0 && s2.type !== "env-file") o.expr = HIDDEN;
  return o;
}
function filterFactsByFile(facts, globs) {
  const services = facts.services.filter((s2) => matchesAnyGlob(s2.file, globs)).map((s2) => ({ ...s2 }));
  const selectedFiles = new Set(services.map((s2) => s2.file));
  for (const s2 of services) {
    if (!s2.mergeReason || !s2.mergedWith) continue;
    if (s2.mergedWith.some((f) => selectedFiles.has(f))) continue;
    s2.reasons = s2.reasons.filter((r) => r !== s2.mergeReason);
    if (s2.reasons.length === 0) {
      s2.uncertain = false;
      s2.uncertainFields = [];
    }
    delete s2.mergedWith;
    delete s2.mergeReason;
  }
  const fileServices = /* @__PURE__ */ new Map();
  for (const s2 of services) {
    for (const ef of s2.envFiles) if (ef.resolved) fileServices.set(ef.resolved, [...fileServices.get(ef.resolved) ?? [], s2.name]);
  }
  const env = [];
  for (const f of facts.env) {
    const kept = f.sources.filter((s2) => matchesAnyGlob(s2.file, globs));
    if (kept.length === 0) continue;
    if (kept.length === f.sources.length) env.push(f);
    else env.push(...buildEnvFacts(kept.map((s2) => toOccurrence(f, s2)), fileServices));
  }
  return { services, env };
}

// src/facts-i18n.ts
var es = {
  tbc: "[por confirmar]",
  hidden: "(valor oculto)",
  empty: "(vac\xEDo)",
  yes: "S\xED",
  no: "No",
  heuristic: "heur\xEDstico",
  profile: "perfil",
  noDefault: "Sin valor por defecto",
  blocks: {
    invalidArg: (raw, usage) => `Argumentos no v\xE1lidos en ${raw}. Uso: ${usage}`,
    unknownService: (name, known) => `El servicio "${name}" no existe en data/facts.json. Servicios: ${known.join(", ") || "(ninguno)"}`,
    noFileMatch: (pattern, known) => `Ning\xFAn archivo compose ni de variables coincide con archivo=${pattern}. Archivos conocidos: ${known.join(", ") || "(ninguno)"}`,
    uncertain: (block, what, reasons) => `${block}: ${what} se muestra como [por confirmar]: ${reasons.join("; ")}`,
    incompleteEnvFile: (service, files) => `[[VARIABLES]]: el servicio "${service}" usa env_file (${files.join(", ")}) que no est\xE1 en el repositorio: la lista de sus variables puede estar incompleta`,
    missing: (block) => `[[${block}]] necesita data/facts.json. Ejecute "handover extract facts" (o "handover sync").`,
    changesNoRange: (reason) => `[[CAMBIOS]]: ${reason}`,
    changesMore: (count, range) => `y ${count} cambios m\xE1s; lista completa: git log ${range}`,
    captions: {
      variables: "Variables de entorno",
      services: "Servicios (docker compose)",
      migrations: "Migraciones de base de datos",
      scripts: "Scripts y comandos del proyecto",
      changes: "Cambios incluidos en esta entrega (lista literal de commits)"
    },
    headers: {
      variables: ["Variable", "Servicio", "Requerida", "Valor por defecto", "Valor de ejemplo"],
      services: ["Servicio", "Imagen / build", "Puertos (host:contenedor)", "Vol\xFAmenes", "Depende de", "Healthcheck", "Reinicio / usuario"],
      migrations: ["Orden", "N\xFAmero", "Migraci\xF3n", "Directorio", "Reversi\xF3n"],
      scripts: ["Script", "Comando", "\xC1mbito"],
      changes: ["Tipo", "Cambio", "Commit", "Referencias"],
      origin: "Origen"
    },
    usage: {
      variables: "[[VARIABLES servicio=<nombre> archivo=<ruta|glob> requeridas origen=si codigo=si]]",
      services: "[[SERVICIOS archivo=<ruta|glob> origen=si]]",
      migrations: "[[MIGRACIONES origen=si]]",
      scripts: "[[SCRIPTS tipo=npm|make|just|task origen=si]]",
      changes: "[[CAMBIOS tipos=feat,fix,perf,security,refactor,docs,chore,other max=60]]"
    },
    healthcheck: { none: "No declarado", disabled: "Desactivado", present: "S\xED" },
    type: { feat: "feat", fix: "fix", perf: "perf", security: "security", refactor: "refactor", docs: "docs", chore: "chore", other: "otros" }
  },
  check: {
    missing: 'Un documento usa [[VARIABLES]], [[SERVICIOS]], [[MIGRACIONES]], [[SCRIPTS]] o [[CAMBIOS]] pero no existe data/facts.json. Ejecute "handover extract facts" (o "handover sync").',
    invalid: (details) => `data/facts.json no es v\xE1lido: ${details}. Ejecute "handover extract facts".`,
    dirty: (files) => `data/facts.json se extrajo con cambios sin confirmar en el repositorio${files?.length ? ` (${files.slice(0, 5).join(", ")})` : ""}. Confirme los cambios y vuelva a ejecutar "handover extract facts".`,
    commitMismatch: (f, d) => `data/facts.json se extrajo del commit ${f}, pero la entrega es del commit ${d} (el c\xF3digo cambi\xF3). Ejecute "handover extract facts".`,
    uncertain: (n) => `data/facts.json tiene ${n} hecho(s) ambiguo(s) (uncertain). Los bloques los muestran como [por confirmar]: verif\xEDquelos contra el c\xF3digo.`
  },
  cli: {
    extracted: (out, c, commit, dirty) => `Hechos extra\xEDdos en ${out}: ${c.env} variables, ${c.services} servicios, ${c.scripts} scripts, ${c.migrations} migraciones, ${c.ci} jobs de CI, ${c.commits} commits; ${c.uncertain} ambiguos (commit ${commit}${dirty ? ", con cambios sin confirmar" : ""}).`,
    uncertainHeading: "Hechos ambiguos (se mostrar\xE1n como [por confirmar]):",
    problemsHeading: "Archivos que no se pudieron leer:",
    contextWritten: (out, lines) => `Contexto escrito en ${out} (${lines} l\xEDneas).`,
    contextNeedsManifest: "handover context requiere handover.yaml (modo manifiesto).",
    contextFactsMissing: "No existe data/facts.json: se extraen ahora los hechos."
  },
  context: {
    title: "Contexto del proyecto (generado por handover context)",
    indexNote: [
      "Esto es un \xCDNDICE para no re-explorar el repositorio, NO un sustituto de leer el c\xF3digo.",
      "Cada dato viene de un extractor literal (archivo:l\xEDnea) y puede ser incorrecto o incompleto: verif\xEDquelo contra el c\xF3digo antes de afirmarlo.",
      'Lo ambiguo est\xE1 en "Por confirmar". Los bloques ([[VARIABLES]], [[SERVICIOS]], ...) insertan estas tablas en los documentos.'
    ],
    product: "Producto",
    delivered: "Entrega",
    stack: "Pistas de stack (por archivos presentes)",
    services: "Servicios (docker compose)",
    env: (t, r, c, s2) => `Variables de entorno: ${t} (${r} sin valor por defecto en compose o requeridas, ${c} solo le\xEDdas en c\xF3digo [heur\xEDstico], ${s2} con aspecto de secreto: valores no almacenados)`,
    scripts: "Scripts",
    migrations: (n, d) => `Migraciones: ${n} en ${d} directorio(s)`,
    ci: "CI",
    changes: (c, f, t) => `Cambios: ${c} commits entre ${f} y ${t}`,
    changesNone: "Cambios: sin rango delimitado (falta delivery.previousCommit o un tag anterior)",
    endpoints: (n) => `Endpoints documentados (data/api.json): ${n}`,
    tables: (n, c) => `Tablas (data/schema.json): ${n} tablas, ${c} columnas`,
    deps: (n, d) => `Dependencias (data/dependencies.json): ${n} (${d} directas)`,
    tests: "Resultados de pruebas",
    findings: (o, t) => `Hallazgos: ${o} abiertos de ${t}`,
    documents: "Documentos",
    uncertain: (n) => `Por confirmar (${n})`,
    uncertainItem: "",
    blocks: "Bloques disponibles: [[VARIABLES]] [[SERVICIOS]] [[MIGRACIONES]] [[SCRIPTS]] [[CAMBIOS]] [[ENDPOINTS]] [[ESQUEMA]] [[PRUEBAS]] [[HALLAZGOS]] [[DEPENDENCIAS]]",
    notExtracted: "(sin extraer)",
    ambiguous: (fields) => `(ambiguo: ${fields})`,
    stale: 'AVISO: data/facts.json es de otro commit que la entrega: ejecute "handover extract facts".'
  }
};
var en = {
  tbc: "[to be confirmed]",
  hidden: "(value hidden)",
  empty: "(empty)",
  yes: "Yes",
  no: "No",
  heuristic: "heuristic",
  profile: "profile",
  noDefault: "No default value",
  blocks: {
    invalidArg: (raw, usage) => `Invalid arguments in ${raw}. Usage: ${usage}`,
    unknownService: (name, known) => `Service "${name}" does not exist in data/facts.json. Services: ${known.join(", ") || "(none)"}`,
    noFileMatch: (pattern, known) => `No compose or variables file matches file=${pattern}. Known files: ${known.join(", ") || "(none)"}`,
    uncertain: (block, what, reasons) => `${block}: ${what} is shown as [to be confirmed]: ${reasons.join("; ")}`,
    incompleteEnvFile: (service, files) => `[[VARIABLES]]: service "${service}" uses env_file (${files.join(", ")}) which is not in the repository: its variable list may be incomplete`,
    missing: (block) => `[[${block}]] needs data/facts.json. Run "handover extract facts" (or "handover sync").`,
    changesNoRange: (reason) => `[[CHANGES]]: ${reason}`,
    changesMore: (count, range) => `and ${count} more changes; full list: git log ${range}`,
    captions: {
      variables: "Environment variables",
      services: "Services (docker compose)",
      migrations: "Database migrations",
      scripts: "Project scripts and commands",
      changes: "Changes included in this delivery (literal commit list)"
    },
    headers: {
      variables: ["Variable", "Service", "Required", "Default value", "Example value"],
      services: ["Service", "Image / build", "Ports (host:container)", "Volumes", "Depends on", "Healthcheck", "Restart / user"],
      migrations: ["Order", "Number", "Migration", "Directory", "Rollback"],
      scripts: ["Script", "Command", "Scope"],
      changes: ["Type", "Change", "Commit", "References"],
      origin: "Source"
    },
    usage: {
      variables: "[[VARIABLES service=<name> file=<path|glob> required source=yes code=yes]]",
      services: "[[SERVICES file=<path|glob> source=yes]]",
      migrations: "[[MIGRATIONS source=yes]]",
      scripts: "[[SCRIPTS kind=npm|make|just|task source=yes]]",
      changes: "[[CHANGES types=feat,fix,perf,security,refactor,docs,chore,other max=60]]"
    },
    healthcheck: { none: "Not declared", disabled: "Disabled", present: "Yes" },
    type: { feat: "feat", fix: "fix", perf: "perf", security: "security", refactor: "refactor", docs: "docs", chore: "chore", other: "other" }
  },
  check: {
    missing: 'A document uses [[VARIABLES]], [[SERVICES]], [[MIGRATIONS]], [[SCRIPTS]] or [[CHANGES]] but data/facts.json does not exist. Run "handover extract facts" (or "handover sync").',
    invalid: (details) => `data/facts.json is not valid: ${details}. Run "handover extract facts".`,
    dirty: (files) => `data/facts.json was extracted with uncommitted changes in the repository${files?.length ? ` (${files.slice(0, 5).join(", ")})` : ""}. Commit them and run "handover extract facts" again.`,
    commitMismatch: (f, d) => `data/facts.json was extracted from commit ${f}, but the delivery is commit ${d} (the code changed). Run "handover extract facts".`,
    uncertain: (n) => `data/facts.json has ${n} ambiguous (uncertain) fact(s). Blocks show them as [to be confirmed]: verify them against the code.`
  },
  cli: {
    extracted: (out, c, commit, dirty) => `Facts extracted to ${out}: ${c.env} variables, ${c.services} services, ${c.scripts} scripts, ${c.migrations} migrations, ${c.ci} CI jobs, ${c.commits} commits; ${c.uncertain} ambiguous (commit ${commit}${dirty ? ", with uncommitted changes" : ""}).`,
    uncertainHeading: "Ambiguous facts (shown as [to be confirmed]):",
    problemsHeading: "Files that could not be read:",
    contextWritten: (out, lines) => `Context written to ${out} (${lines} lines).`,
    contextNeedsManifest: "handover context requires handover.yaml (manifest mode).",
    contextFactsMissing: "data/facts.json does not exist: extracting facts now."
  },
  context: {
    title: "Project context (generated by handover context)",
    indexNote: [
      "This is an INDEX so the repository is not re-explored, NOT a substitute for reading the code.",
      "Every item comes from a literal extractor (file:line) and may be wrong or incomplete: verify it against the code before asserting it.",
      'Anything ambiguous is under "To be confirmed". Blocks ([[VARIABLES]], [[SERVICES]], ...) insert these tables into the documents.'
    ],
    product: "Product",
    delivered: "Delivery",
    stack: "Stack hints (from files present)",
    services: "Services (docker compose)",
    env: (t, r, c, s2) => `Environment variables: ${t} (${r} without a compose default or required, ${c} only read in code [heuristic], ${s2} look like secrets: values not stored)`,
    scripts: "Scripts",
    migrations: (n, d) => `Migrations: ${n} in ${d} directory(ies)`,
    ci: "CI",
    changes: (c, f, t) => `Changes: ${c} commits between ${f} and ${t}`,
    changesNone: "Changes: no range (delivery.previousCommit or an earlier tag is missing)",
    endpoints: (n) => `Documented endpoints (data/api.json): ${n}`,
    tables: (n, c) => `Tables (data/schema.json): ${n} tables, ${c} columns`,
    deps: (n, d) => `Dependencies (data/dependencies.json): ${n} (${d} direct)`,
    tests: "Test results",
    findings: (o, t) => `Findings: ${o} open of ${t}`,
    documents: "Documents",
    uncertain: (n) => `To be confirmed (${n})`,
    uncertainItem: "",
    blocks: "Available blocks: [[VARIABLES]] [[SERVICES]] [[MIGRATIONS]] [[SCRIPTS]] [[CHANGES]] [[ENDPOINTS]] [[SCHEMA]] [[TESTS]] [[FINDINGS]] [[DEPENDENCIES]]",
    notExtracted: "(not extracted)",
    ambiguous: (fields) => `(ambiguous: ${fields})`,
    stale: 'WARNING: data/facts.json is from a different commit than the delivery: run "handover extract facts".'
  }
};
function getFactsStrings(locale) {
  return locale === "en" ? en : es;
}

// src/facts-types.ts
import { z as z7 } from "zod";
var FACTS_FILENAME = "facts.json";
var FACTS_REL_PATH = `${DATA_DIRNAME}/${FACTS_FILENAME}`;
var CONTEXT_FILENAME = "context.md";
var CONTEXT_REL_PATH = `${DATA_DIRNAME}/${CONTEXT_FILENAME}`;
var provenanceSchema = z7.object({ file: z7.string(), line: z7.number().int().min(1) });
var uncertaintyShape = {
  uncertain: z7.boolean(),
  reasons: z7.array(z7.string()),
  uncertainFields: z7.array(z7.string())
};
var ENV_SOURCE_TYPES = ["env-file", "compose-environment", "compose-reference", "code-read", "spring-placeholder"];
var envSourceSchema = provenanceSchema.extend({
  type: z7.enum(ENV_SOURCE_TYPES),
  service: z7.string().optional(),
  /** Literal value as written. Never present for variables that look secret. */
  value: z7.string().optional(),
  /** Interpolation expression as written (for example ${X:-a}). Never present for secrets. */
  expr: z7.string().optional(),
  hasValue: z7.boolean(),
  /** `${X:?msg}` / `${X?msg}`: compose aborts when it is not set. */
  requiredMarker: z7.boolean().optional(),
  heuristic: z7.boolean().optional(),
  /** The value is built by interpolation (kept to recompute the variable for a subset of files). */
  interpolated: z7.boolean().optional(),
  /** `${X:-d}`: the expression carries its own fallback. */
  fallback: z7.boolean().optional(),
  /** Declared without a value. */
  passthrough: z7.boolean().optional(),
  /** Ordinal of the literal among the distinct literals of the variable (secrets are never stored, but can be compared). */
  valueId: z7.number().int().min(0).optional()
});
var envFactSchema = z7.object({
  name: z7.string(),
  /** The name or the value looks like a secret: values are never stored. */
  secret: z7.boolean(),
  secretReason: z7.enum(["name", "value"]).optional(),
  /** A literal default exists in compose (value, `${X:-d}`) or in a Spring placeholder. */
  hasDefault: z7.enum(["yes", "no", "unknown"]),
  default: z7.string().optional(),
  /** `.env.example`-style files: the value is an example, not a default of the application. */
  hasExample: z7.boolean(),
  example: z7.string().optional(),
  /** yes: `${X:?}`. no-default: declared in compose without any default. no: has a default. unknown: not derivable. */
  required: z7.enum(["yes", "no-default", "no", "unknown"]),
  services: z7.array(z7.string()),
  /** Only read from code (heuristic); not declared in any env file or compose. */
  codeOnly: z7.boolean(),
  heuristic: z7.boolean(),
  sources: z7.array(envSourceSchema),
  origin: provenanceSchema,
  ...uncertaintyShape
});
var serviceFactSchema = z7.object({
  name: z7.string(),
  file: z7.string(),
  line: z7.number().int().min(1),
  profiles: z7.array(z7.string()),
  image: z7.string().optional(),
  build: z7.object({ context: z7.string().optional(), dockerfile: z7.string().optional() }).optional(),
  ports: z7.array(z7.object({ raw: z7.string(), host: z7.string().optional(), container: z7.string().optional(), protocol: z7.string().optional() })),
  volumes: z7.array(z7.object({ raw: z7.string(), source: z7.string().optional(), target: z7.string().optional(), type: z7.string().optional() })),
  dependsOn: z7.array(z7.object({ service: z7.string(), condition: z7.string().optional() })),
  healthcheck: z7.object({ present: z7.boolean(), test: z7.string().optional(), disabled: z7.boolean().optional() }),
  restart: z7.string().optional(),
  user: z7.string().optional(),
  extends: z7.string().optional(),
  envFiles: z7.array(z7.object({ path: z7.string(), required: z7.boolean(), resolved: z7.string().nullable() })),
  environmentKeys: z7.array(z7.string()),
  /** Other compose files of the same directory that define this service (they are merged by compose). */
  mergedWith: z7.array(z7.string()).optional(),
  /** The reason added to `reasons` because of `mergedWith` (removed when a file filter leaves one definition). */
  mergeReason: z7.string().optional(),
  ...uncertaintyShape
});
var scriptFactSchema = provenanceSchema.extend({
  kind: z7.enum(["npm", "make", "just", "task"]),
  name: z7.string(),
  command: z7.string(),
  /** package name (npm) or directory of the file. */
  workspace: z7.string().optional(),
  ...uncertaintyShape
});
var migrationFactSchema = provenanceSchema.extend({
  /** Directory that groups the migrations. */
  dir: z7.string(),
  framework: z7.string().optional(),
  /** Number or version taken literally from the file name; null when the name carries none. */
  number: z7.string().nullable(),
  name: z7.string(),
  /** Path of the matching `.down` file when the migration is an up/down pair. */
  down: z7.string().optional(),
  ...uncertaintyShape
});
var ciJobSchema = provenanceSchema.extend({
  system: z7.enum(["github-actions", "gitlab-ci"]),
  id: z7.string(),
  name: z7.string().optional(),
  runsOn: z7.string().optional(),
  stage: z7.string().optional(),
  triggers: z7.array(z7.string()),
  steps: z7.array(z7.object({ line: z7.number().int().min(1), name: z7.string().optional(), uses: z7.string().optional(), run: z7.string().optional() })),
  ...uncertaintyShape
});
var CHANGE_TYPES = ["feat", "fix", "perf", "security", "refactor", "docs", "chore", "other"];
var changeSchema = z7.object({
  hash: z7.string(),
  subject: z7.string(),
  type: z7.enum(CHANGE_TYPES),
  scope: z7.string().optional(),
  breaking: z7.boolean(),
  prs: z7.array(z7.number().int())
});
var changesSchema = z7.object({
  /** Commit the range starts after (exclusive); null when no base could be found or when `fromSource` is `root` (whole history). */
  from: z7.string().nullable(),
  fromSource: z7.enum(["manifest", "tag", "root", "none"]),
  tag: z7.string().optional(),
  to: z7.string().nullable(),
  truncated: z7.boolean(),
  commits: z7.array(changeSchema),
  ...uncertaintyShape
});
var factsDataSchema = dataContractBaseSchema.extend({
  extractor: z7.literal("facts"),
  source: z7.object({
    codeEnv: z7.boolean(),
    filesScanned: z7.number().int().min(0),
    composeFiles: z7.array(z7.string()),
    envFiles: z7.array(z7.string()),
    /** Files that could not be read or parsed (never silently skipped). */
    problems: z7.array(z7.string()).default([])
  }),
  env: z7.array(envFactSchema),
  services: z7.array(serviceFactSchema),
  scripts: z7.array(scriptFactSchema),
  migrations: z7.array(migrationFactSchema),
  ci: z7.array(ciJobSchema),
  changes: changesSchema
});

// src/facts-blocks.ts
var NAMES = {
  VARIABLES: "variables",
  SERVICIOS: "services",
  SERVICES: "services",
  MIGRACIONES: "migrations",
  MIGRATIONS: "migrations",
  SCRIPTS: "scripts",
  CAMBIOS: "changes",
  CHANGES: "changes"
};
var FACTS_BLOCK_NAMES = new Set(Object.keys(NAMES));
function factsBlockKind(name) {
  return NAMES[name] ?? null;
}
var DEFAULT_MAX_CHANGES = 60;
var TRUE_VALUES = /* @__PURE__ */ new Set(["si", "s\xED", "yes", "true"]);
var KEY_ALIASES = {
  servicio: "service",
  service: "service",
  requeridas: "required",
  required: "required",
  origen: "source",
  source: "source",
  codigo: "code",
  c\u00F3digo: "code",
  code: "code",
  tipo: "kind",
  kind: "kind",
  tipos: "types",
  types: "types",
  archivo: "file",
  max: "max",
  maximo: "max",
  m\u00E1ximo: "max",
  file: "file"
};
function parseArgs(raw, allowed) {
  const out = { flags: /* @__PURE__ */ new Set(), values: /* @__PURE__ */ new Map() };
  for (const token of (raw ?? "").trim().split(/\s+/).filter(Boolean)) {
    const eq = token.indexOf("=");
    const key = KEY_ALIASES[(eq < 0 ? token : token.slice(0, eq)).toLowerCase()];
    if (!key || !allowed.includes(key)) return null;
    if (eq < 0) {
      if (key !== "required") return null;
      out.flags.add(key);
    } else {
      const value = token.slice(eq + 1);
      if (!value) return null;
      out.values.set(key, value);
    }
  }
  return out;
}
var truthy = (args, key) => args.flags.has(key) || TRUE_VALUES.has((args.values.get(key) ?? "").toLowerCase());
var originOf = (file, line) => `${file}:${line}`;
function renderFactsBlock(name, rawArgs, allFacts, locale, rawBlock) {
  const kind = factsBlockKind(name);
  if (!kind) return null;
  const s2 = getFactsStrings(locale);
  const b = s2.blocks;
  const bad = () => ({ ok: false, error: b.invalidArg(rawBlock, b.usage[kind]) });
  const allowedByKind = {
    variables: ["service", "file", "required", "source", "code"],
    services: ["file", "source"],
    migrations: ["source"],
    scripts: ["kind", "source"],
    changes: ["types", "source", "max"]
  };
  const args = parseArgs(rawArgs, allowedByKind[kind]);
  if (!args) return bad();
  const withOrigin = truthy(args, "source");
  const headersOf = (base) => withOrigin ? [...base, b.headers.origin] : base;
  const notices = [];
  const blockLabel = `[[${name}]]`;
  const cell = (fact, field, value) => fact.uncertain && fact.uncertainFields.includes(field) ? s2.tbc : value;
  const noteUncertain = (id, fact) => {
    if (fact.uncertain) notices.push(b.uncertain(blockLabel, id, fact.reasons));
  };
  if (!allFacts) return { ok: true, table: { caption: b.captions[kind], headers: headersOf(b.headers[kind]), rows: [], notices: [] } };
  let facts = allFacts;
  const fileArg = args.values.get("file");
  if (fileArg) {
    const globs = parseFileGlobs(fileArg);
    const known = knownDeclaringFiles(allFacts);
    if (globs.length === 0 || !known.some((f) => matchesAnyGlob(f, globs))) return { ok: false, error: b.noFileMatch(fileArg, known) };
    facts = { ...allFacts, ...filterFactsByFile(allFacts, globs) };
  }
  if (kind === "variables") {
    const serviceFilter = args.values.get("service");
    let list = facts.env;
    if (serviceFilter) {
      const svc = facts.services.filter((x) => x.name === serviceFilter);
      if (svc.length === 0) return { ok: false, error: b.unknownService(serviceFilter, [...new Set(facts.services.map((x) => x.name))]) };
      list = list.filter((f) => f.services.includes(serviceFilter));
      for (const x of svc) {
        const unread = x.envFiles.filter((e) => e.resolved === null).map((e) => e.path);
        if (unread.length > 0) notices.push(b.incompleteEnvFile(serviceFilter, unread));
      }
    }
    if (!truthy(args, "code")) list = list.filter((f) => !f.codeOnly);
    if (truthy(args, "required")) list = list.filter((f) => f.required === "yes" || f.required === "no-default");
    const rows3 = list.map((f) => {
      const requiredText = f.required === "yes" ? s2.yes : f.required === "no-default" ? s2.noDefault : f.required === "no" ? s2.no : "\u2014";
      const defaultText = f.secret ? f.hasDefault === "yes" ? s2.hidden : "\u2014" : f.default !== void 0 ? f.default === "" ? s2.empty : f.default : f.hasDefault === "yes" ? s2.tbc : "\u2014";
      const exampleText = f.secret ? f.hasExample ? s2.hidden : "\u2014" : f.example !== void 0 ? f.example : f.hasExample ? s2.tbc : "\u2014";
      const shownName = f.codeOnly ? `${f.name} (${s2.heuristic})` : f.name;
      const row = [shownName, f.services.join(", ") || "\u2014", cell(f, "required", requiredText), cell(f, "default", defaultText), cell(f, "example", exampleText)];
      if (withOrigin) row.push([originOf(f.origin.file, f.origin.line), ...f.sources.length > 1 ? [`(+${f.sources.length - 1})`] : []].join(" "));
      if (row.slice(2, 5).includes(s2.tbc)) noteUncertain(f.name, f);
      return row;
    });
    return { ok: true, table: { caption: b.captions.variables, headers: headersOf(b.headers.variables), rows: rows3, notices } };
  }
  if (kind === "services") {
    const rows3 = facts.services.map((x) => {
      const imageText = [x.image, x.build ? `build: ${[x.build.context ?? ".", x.build.dockerfile].filter(Boolean).join(" / ")}` : ""].filter(Boolean).join("\n") || "\u2014";
      const portsText = x.ports.map((p) => p.host && p.container ? `${p.host}:${p.container}${p.protocol ? `/${p.protocol}` : ""}` : p.raw).join("\n") || "\u2014";
      const volumesText = x.volumes.map((v) => v.raw).join("\n") || "\u2014";
      const depsText = x.dependsOn.map((d) => d.condition ? `${d.service} (${d.condition})` : d.service).join("\n") || "\u2014";
      const hcText = x.healthcheck.disabled ? b.healthcheck.disabled : x.healthcheck.present ? x.healthcheck.test ? x.healthcheck.test : b.healthcheck.present : b.healthcheck.none;
      const restartText = [x.restart ? `restart: ${x.restart}` : "", x.user ? `user: ${x.user}` : ""].filter(Boolean).join("\n") || "\u2014";
      const sameName = facts.services.filter((o) => o.name === x.name);
      const nameText = `${x.name}${sameName.length > 1 ? ` (${x.file})` : ""}${x.profiles.length > 0 ? ` (${s2.profile}: ${x.profiles.join(", ")})` : ""}${x.uncertain && x.uncertainFields.includes("name") ? ` ${s2.tbc}` : ""}`;
      const row = [
        nameText,
        cell(x, "image", imageText),
        cell(x, "ports", portsText),
        cell(x, "volumes", volumesText),
        cell(x, "dependsOn", depsText),
        cell(x, "healthcheck", hcText),
        x.uncertain && (x.uncertainFields.includes("restart") || x.uncertainFields.includes("user")) ? s2.tbc : restartText
      ];
      if (withOrigin) row.push(originOf(x.file, x.line));
      noteUncertain(`${x.name} (${x.file}:${x.line})`, x);
      return row;
    });
    return { ok: true, table: { caption: b.captions.services, headers: headersOf(b.headers.services), rows: rows3, notices } };
  }
  if (kind === "migrations") {
    const perDir = /* @__PURE__ */ new Map();
    const rows3 = facts.migrations.map((m) => {
      const order = (perDir.get(m.dir) ?? 0) + 1;
      perDir.set(m.dir, order);
      const row = [String(order), cell(m, "number", m.number ?? "\u2014"), m.name, m.dir, m.down ? s2.yes : s2.no];
      if (withOrigin) row.push([originOf(m.file, m.line), ...m.down ? [`down: ${m.down}`] : []].join("\n"));
      noteUncertain(`${m.dir}/${m.name}`, m);
      return row;
    });
    return { ok: true, table: { caption: b.captions.migrations, headers: headersOf(b.headers.migrations), rows: rows3, notices } };
  }
  if (kind === "scripts") {
    const wanted = args.values.get("kind")?.toLowerCase();
    if (wanted && !["npm", "make", "just", "task"].includes(wanted)) return bad();
    const rows3 = facts.scripts.filter((x) => !wanted || x.kind === wanted).map((x) => {
      const scope = `${x.kind}${x.workspace ? `: ${x.workspace}` : ""}`;
      const row = [x.name, cell(x, "command", x.command || "\u2014"), scope];
      if (withOrigin) row.push(originOf(x.file, x.line));
      noteUncertain(`${x.name} (${x.file}:${x.line})`, x);
      return row;
    });
    return { ok: true, table: { caption: b.captions.scripts, headers: headersOf(b.headers.scripts), rows: rows3, notices } };
  }
  const typesArg = args.values.get("types");
  let types = [...CHANGE_TYPES];
  if (typesArg) {
    const requested = typesArg.toLowerCase().split(",").map((t) => t.trim()).filter(Boolean);
    const aliases = { otros: "other", otro: "other" };
    const mapped = requested.map((t) => aliases[t] ?? t);
    if (mapped.length === 0 || mapped.some((t) => !CHANGE_TYPES.includes(t))) return bad();
    types = mapped;
  }
  const ch = facts.changes;
  if (ch.uncertain) notices.push(b.changesNoRange(ch.reasons.join("; ")));
  const maxArg = args.values.get("max");
  if (maxArg !== void 0 && !/^[1-9]\d*$/.test(maxArg)) return bad();
  const limit = maxArg !== void 0 ? Number(maxArg) : DEFAULT_MAX_CHANGES;
  const allRows = CHANGE_TYPES.filter((t) => types.includes(t)).flatMap(
    (t) => ch.commits.filter((c) => c.type === t).map((c) => [b.type[t], c.subject, c.hash.slice(0, 7), c.prs.map((n) => `#${n}`).join(", ") || "\u2014"])
  );
  const rows2 = allRows.length > limit ? allRows.slice(0, limit) : allRows;
  if (allRows.length > limit && ch.to) {
    const range = ch.from ? `${ch.from.slice(0, 7)}..${ch.to.slice(0, 7)}` : ch.to.slice(0, 7);
    rows2.push(["\u2026", b.changesMore(allRows.length - limit, range), "", ""]);
  }
  return { ok: true, table: { caption: b.captions.changes, headers: b.headers.changes, rows: rows2, notices } };
}

// src/facts.ts
import fs12 from "fs";
import path15 from "path";

// src/facts-compose.ts
import path12 from "path";
import YAML7, { isMap as isMap2, isScalar as isScalar2, isSeq as isSeq2, LineCounter } from "yaml";
var COMPOSE_RE = /^(docker-)?compose([.-][^/]*)?\.ya?ml$/i;
function isComposeFile(rel) {
  return COMPOSE_RE.test(rel.split("/").pop() ?? rel);
}
var SERVICE_VALUE_FIELDS = ["image", "ports", "volumes", "dependsOn", "healthcheck", "restart", "user"];
function str2(v) {
  if (typeof v === "string") return v;
  if (typeof v === "number" || typeof v === "boolean") return String(v);
  return void 0;
}
function pairKeyName(p) {
  return isScalar2(p.key) ? String(p.key.value) : void 0;
}
function nodeLine(lc, node) {
  const range = node?.range;
  return range ? lc.linePos(range[0]).line : void 0;
}
function blankComments(text3) {
  return text3.split("\n").map((l) => {
    const m = /(^|\s)#/.exec(l);
    return m ? l.slice(0, m.index + m[1].length) + " ".repeat(l.length - m.index - m[1].length) : l;
  }).join("\n");
}
function parsePort(raw) {
  if (isInterpolated(raw)) return {};
  let body = raw;
  let protocol;
  const slash = body.lastIndexOf("/");
  if (slash > 0 && /^(tcp|udp|sctp)$/i.test(body.slice(slash + 1))) {
    protocol = body.slice(slash + 1).toLowerCase();
    body = body.slice(0, slash);
  }
  if (body.includes("[")) return { protocol };
  const parts = body.split(":");
  if (parts.length === 1) return { container: parts[0], protocol };
  if (parts.length === 2) return { host: parts[0], container: parts[1], protocol };
  if (parts.length === 3) return { host: `${parts[0]}:${parts[1]}`, container: parts[2], protocol };
  return { protocol };
}
function envEntries(env) {
  const out = [];
  if (Array.isArray(env)) {
    for (const item of env) {
      const s2 = str2(item);
      if (s2 === void 0) continue;
      const eq = s2.indexOf("=");
      if (eq < 0) out.push({ name: s2.trim(), value: null });
      else out.push({ name: s2.slice(0, eq).trim(), value: s2.slice(eq + 1) });
    }
  } else if (env && typeof env === "object") {
    for (const [k, v] of Object.entries(env)) out.push({ name: k, value: v === null || v === void 0 ? null : str2(v) ?? null });
  }
  return out.filter((e) => e.name);
}
function parseCompose(text3, file, knownFiles) {
  const result = { services: [], occurrences: [], problems: [] };
  const lc = new LineCounter();
  let doc;
  try {
    doc = YAML7.parseDocument(text3, { lineCounter: lc, merge: true, prettyErrors: false });
  } catch (err) {
    result.problems.push(`${file}: ${err instanceof Error ? err.message : String(err)}`);
    return result;
  }
  if (doc.errors.length > 0) {
    result.problems.push(`${file}: YAML invalido (${doc.errors[0].message.split("\n")[0]})`);
    return result;
  }
  const js = doc.toJS({ maxAliasCount: -1 });
  const services = js && typeof js === "object" ? js.services : void 0;
  if (!services || typeof services !== "object") return result;
  const servicesNode = doc.get("services", true);
  const pairs = isMap2(servicesNode) ? servicesNode.items : [];
  const ranges = [];
  const lineOfService = /* @__PURE__ */ new Map();
  for (const p of pairs) {
    const name = pairKeyName(p);
    if (!name) continue;
    lineOfService.set(name, nodeLine(lc, p.key) ?? 1);
    const keyStart = p.key.range?.[0] ?? 0;
    const valueEnd = p.value?.range?.[1] ?? keyStart;
    ranges.push({ name, start: keyStart, end: valueEnd });
  }
  const serviceAt = (offset) => ranges.find((r) => offset >= r.start && offset <= r.end)?.name;
  const includeRaw = js?.include;
  const includeText = includeRaw === void 0 ? void 0 : oneLine(JSON.stringify(includeRaw));
  const composeDir = path12.posix.dirname(file);
  for (const [name, rawSvc] of Object.entries(services)) {
    const svc = rawSvc && typeof rawSvc === "object" ? rawSvc : {};
    const u = certain();
    const line = lineOfService.get(name) ?? 1;
    const fact = {
      name,
      file,
      line,
      profiles: Array.isArray(svc.profiles) ? svc.profiles.map((p) => String(p)) : [],
      ports: [],
      volumes: [],
      dependsOn: [],
      healthcheck: { present: false },
      envFiles: [],
      environmentKeys: [],
      ...u
    };
    const image = str2(svc.image);
    if (image !== void 0) {
      fact.image = image;
      if (isInterpolated(image)) markUncertain(u, `imagen interpolada (${image})`, ["image"]);
    }
    if (typeof svc.build === "string") fact.build = { context: svc.build };
    else if (svc.build && typeof svc.build === "object") {
      const b = svc.build;
      fact.build = { ...str2(b.context) !== void 0 ? { context: str2(b.context) } : {}, ...str2(b.dockerfile) !== void 0 ? { dockerfile: str2(b.dockerfile) } : {} };
      if ([fact.build.context, fact.build.dockerfile].some((v) => v && isInterpolated(v))) markUncertain(u, "build interpolado", ["image"]);
    }
    if (Array.isArray(svc.ports)) {
      for (const item of svc.ports) {
        if (item && typeof item === "object") {
          const o = item;
          const host = str2(o.published);
          const container = str2(o.target);
          const protocol = str2(o.protocol);
          fact.ports.push({ raw: `${host ?? ""}:${container ?? ""}${protocol ? `/${protocol}` : ""}`, ...host ? { host } : {}, ...container ? { container } : {}, ...protocol ? { protocol } : {} });
        } else {
          const raw = str2(item);
          if (raw === void 0) continue;
          const parsed = parsePort(raw);
          fact.ports.push({ raw, ...parsed.host ? { host: parsed.host } : {}, ...parsed.container ? { container: parsed.container } : {}, ...parsed.protocol ? { protocol: parsed.protocol } : {} });
          if (isInterpolated(raw)) markUncertain(u, `puerto interpolado (${raw})`, ["ports"]);
        }
      }
    }
    if (Array.isArray(svc.volumes)) {
      for (const item of svc.volumes) {
        if (item && typeof item === "object") {
          const o = item;
          fact.volumes.push({ raw: `${str2(o.source) ?? ""}:${str2(o.target) ?? ""}`, ...str2(o.source) ? { source: str2(o.source) } : {}, ...str2(o.target) ? { target: str2(o.target) } : {}, ...str2(o.type) ? { type: str2(o.type) } : {} });
        } else {
          const raw = str2(item);
          if (raw === void 0) continue;
          const parts = raw.split(":");
          const hasDrive = /^[A-Za-z]$/.test(parts[0]) && parts.length > 2;
          const src = parts.length > 1 ? hasDrive ? `${parts[0]}:${parts[1]}` : parts[0] : void 0;
          const tgt = parts.length > 1 ? parts[hasDrive ? 2 : 1] : parts[0];
          fact.volumes.push({ raw, ...src ? { source: src } : {}, target: tgt });
          if (isInterpolated(raw)) markUncertain(u, `volumen interpolado (${raw})`, ["volumes"]);
        }
      }
    }
    if (Array.isArray(svc.depends_on)) {
      for (const d of svc.depends_on) fact.dependsOn.push({ service: String(d) });
    } else if (svc.depends_on && typeof svc.depends_on === "object") {
      for (const [dep, cfg] of Object.entries(svc.depends_on)) {
        const condition = cfg && typeof cfg === "object" ? str2(cfg.condition) : void 0;
        fact.dependsOn.push({ service: dep, ...condition ? { condition } : {} });
      }
    }
    if (svc.healthcheck && typeof svc.healthcheck === "object") {
      const h = svc.healthcheck;
      const test = Array.isArray(h.test) ? h.test.map((t) => String(t)).join(" ") : str2(h.test);
      const disabled = h.disable === true || Array.isArray(h.test) && h.test[0] === "NONE";
      fact.healthcheck = { present: !disabled, ...test !== void 0 && !disabled ? { test: redactCommand(oneLine(test)) } : {}, ...disabled ? { disabled: true } : {} };
    }
    const restart = str2(svc.restart);
    if (restart !== void 0) {
      fact.restart = restart;
      if (isInterpolated(restart)) markUncertain(u, `restart interpolado (${restart})`, ["restart"]);
    }
    const user = str2(svc.user);
    if (user !== void 0) {
      fact.user = user;
      if (isInterpolated(user)) markUncertain(u, `user interpolado (${user})`, ["user"]);
    }
    const ext = svc.extends;
    if (ext !== void 0) {
      fact.extends = typeof ext === "string" ? ext : oneLine(JSON.stringify(ext));
      markUncertain(u, `extends (${fact.extends}): los campos pueden venir de otro servicio o archivo, no se resuelven`, [...SERVICE_VALUE_FIELDS]);
    }
    if (fact.profiles.length > 0) {
      markUncertain(u, `perfil(es) ${fact.profiles.join(", ")}: el servicio solo se levanta si se activa el perfil`, ["name"]);
    }
    if (includeText !== void 0) {
      markUncertain(u, `el archivo usa include (${includeText}): su contenido no se lee y puede cambiar este servicio`, [...SERVICE_VALUE_FIELDS]);
    }
    const envFileRaw = svc.env_file;
    const envFileList = Array.isArray(envFileRaw) ? envFileRaw : envFileRaw === void 0 ? [] : [envFileRaw];
    for (const e of envFileList) {
      const p = typeof e === "string" ? e : e && typeof e === "object" ? str2(e.path) : void 0;
      if (!p) continue;
      const required = !(e && typeof e === "object" && e.required === false);
      const norm = path12.posix.normalize(path12.posix.join(composeDir, p.replace(/\\/g, "/")));
      fact.envFiles.push({ path: p, required, resolved: knownFiles.has(norm) ? norm : null });
    }
    for (const e of envEntries(svc.environment)) {
      fact.environmentKeys.push(e.name);
      const entryLine = environmentEntryLine(doc, lc, name, e.name) ?? line;
      const base = { name: e.name, type: "compose-environment", file, line: entryLine, service: name };
      const identity = e.value !== null && new RegExp(`^\\$\\{${e.name}(:?[-?])[^}$]*\\}$`).test(e.value);
      if (identity) continue;
      if (e.value === null || e.value === "") result.occurrences.push({ ...base, passthrough: true });
      else if (isInterpolated(e.value)) result.occurrences.push({ ...base, expr: e.value, interpolated: true });
      else result.occurrences.push({ ...base, literalDefault: e.value });
    }
    Object.assign(fact, u);
    result.services.push(fact);
  }
  const clean2 = blankComments(text3).replace(/\$\$/g, "  ");
  const refRe = /\$\{([A-Za-z_][A-Za-z0-9_]*)|\$([A-Za-z_][A-Za-z0-9_]*)/g;
  let m;
  while (m = refRe.exec(clean2)) {
    const name = m[1] ?? m[2];
    let op;
    let fallbackText = "";
    let expr = m[0];
    if (m[1] !== void 0) {
      const afterName = m.index + m[0].length;
      const opMatch = /^(:?[-?+])/.exec(clean2.slice(afterName, afterName + 2));
      const bodyStart = afterName + (opMatch ? opMatch[1].length : 0);
      let depth = 1;
      let end = -1;
      for (let i = bodyStart; i < clean2.length && end < 0; i++) {
        if (clean2[i] === "{" && clean2[i - 1] === "$") depth++;
        else if (clean2[i] === "}" && --depth === 0) end = i;
      }
      if (end < 0 || !opMatch && end !== afterName) continue;
      op = opMatch?.[1];
      fallbackText = clean2.slice(bodyStart, end);
      expr = clean2.slice(m.index, end + 1);
      if (!fallbackText.includes("$")) refRe.lastIndex = end + 1;
    }
    const occ = { name, type: "compose-reference", file, line: lineAt(clean2, m.index), expr };
    const svcName = serviceAt(m.index);
    if (svcName) occ.service = svcName;
    if (op?.endsWith("?")) occ.requiredMarker = true;
    else if (op?.endsWith("-")) {
      occ.fallbackInExpr = true;
      const fallback = fallbackText;
      if (fallback.includes("$")) occ.interpolated = true;
      else occ.literalDefault = fallback;
    }
    result.occurrences.push(occ);
  }
  return result;
}
function environmentEntryLine(doc, lc, service, name) {
  const env = doc.getIn(["services", service, "environment"], true);
  if (isMap2(env)) {
    const pair = env.items.find((p) => pairKeyName(p) === name);
    return pair ? nodeLine(lc, pair.key) : void 0;
  }
  if (isSeq2(env)) {
    const item = env.items.find((i) => isScalar2(i) && (String(i.value) === name || String(i.value).startsWith(`${name}=`)));
    return item ? nodeLine(lc, item) : void 0;
  }
  return void 0;
}

// src/facts-changes.ts
import { execFileSync as execFileSync4 } from "child_process";
var MAX_COMMITS = 1e3;
function git(repoDir, args) {
  try {
    return execFileSync4("git", args, { cwd: repoDir, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], maxBuffer: 64 * 1024 * 1024 }).trim();
  } catch {
    return null;
  }
}
function resolve(repoDir, ref) {
  if (ref.startsWith("-")) return null;
  return git(repoDir, ["rev-parse", "--verify", `${ref}^{commit}`]);
}
var CC_RE = /^([A-Za-z]+)(?:\(([^)]*)\))?(!)?:\s*(.*)$/;
function classifySubject(subject) {
  const prs = [...new Set([...subject.matchAll(/(?:^|[\s(])#(\d+)\b/g)].map((m2) => Number(m2[1])))];
  const m = CC_RE.exec(subject);
  const raw = m?.[1].toLowerCase();
  const type = raw && CHANGE_TYPES.includes(raw) && raw !== "other" ? raw : "other";
  return {
    type,
    ...type !== "other" && m?.[2] ? { scope: m[2] } : {},
    breaking: type !== "other" && Boolean(m?.[3]),
    prs
  };
}
function collectChanges(repoDir, options = {}) {
  const u = certain();
  const empty = (reason, from2 = null) => {
    markUncertain(u, reason, ["commits"]);
    return { from: from2, fromSource: "none", to: null, truncated: false, commits: [], ...u };
  };
  const to = resolve(repoDir, options.to ?? "HEAD");
  if (!to) return empty("no se pudo leer el repositorio git o resolver el commit entregado");
  let from = null;
  let fromSource = "none";
  let tag;
  const fromRoot = options.previous?.trim().toLowerCase() === "root";
  if (options.previous && !fromRoot) {
    from = resolve(repoDir, options.previous);
    if (from) fromSource = "manifest";
    else markUncertain(u, `delivery.previousCommit (${options.previous}) no resuelve a un commit`, ["commits"]);
  }
  if (!from && !fromRoot) {
    const tagged = git(repoDir, ["describe", "--tags", "--abbrev=0", to]);
    let found = tagged;
    if (tagged && resolve(repoDir, tagged) === to) found = git(repoDir, ["describe", "--tags", "--abbrev=0", `${to}^`]);
    if (found) {
      tag = found;
      from = resolve(repoDir, found);
      fromSource = from ? "tag" : "none";
    }
  }
  if (fromRoot) {
    const all = git(repoDir, ["log", "--no-merges", "-n", String(MAX_COMMITS + 1), "--format=%H%x1f%s%x1e", to]);
    return finish("root", null, all);
  }
  if (!from) {
    markUncertain(u, "no hay delivery.previousCommit ni ningun tag anterior: no se puede delimitar el rango de cambios", ["commits"]);
    return { from: null, fromSource: "none", to, truncated: false, commits: [], ...u };
  }
  if (from === to) return { from, fromSource, ...tag ? { tag } : {}, to, truncated: false, commits: [], ...u };
  if (git(repoDir, ["merge-base", "--is-ancestor", from, to]) === null) {
    markUncertain(u, `el commit previo ${from.slice(0, 7)} no es ancestro de ${to.slice(0, 7)}: el rango puede no representar la entrega`, ["commits"]);
  }
  const out = git(repoDir, ["log", "--no-merges", `-n`, String(MAX_COMMITS + 1), "--format=%H%x1f%s%x1e", `${from}..${to}`]);
  return finish(fromSource, from, out);
  function finish(source, base, out2) {
    const records = (out2 ?? "").split("").map((r) => r.trim()).filter(Boolean);
    const truncated = records.length > MAX_COMMITS;
    if (truncated) markUncertain(u, `hay mas de ${MAX_COMMITS} commits en el rango: la lista esta recortada`, ["commits"]);
    const commits = records.slice(0, MAX_COMMITS).map((r) => {
      const [hash, ...rest] = r.split("");
      const subject = rest.join("").trim();
      return { hash, subject, ...classifySubject(subject) };
    });
    return { from: base, fromSource: source, ...tag ? { tag } : {}, to, truncated, commits, ...u };
  }
}

// src/facts-ci.ts
import YAML8, { isMap as isMap3, isScalar as isScalar3, LineCounter as LineCounter2 } from "yaml";
function isGithubWorkflow(rel) {
  return /(^|\/)\.github\/workflows\/[^/]+\.ya?ml$/i.test(rel);
}
function isGitlabCi(rel) {
  return /(^|\/)\.gitlab-ci\.ya?ml$/i.test(rel);
}
var GITLAB_RESERVED = /* @__PURE__ */ new Set(["stages", "variables", "default", "include", "workflow", "image", "services", "cache", "before_script", "after_script", "pages"]);
function keyLine(lc, node, key) {
  if (!isMap3(node)) return 1;
  const pair = node.items.find((p) => isScalar3(p.key) && String(p.key.value) === key);
  const range = pair && isScalar3(pair.key) ? pair.key.range : void 0;
  return range ? lc.linePos(range[0]).line : 1;
}
function parse(text3) {
  const lc = new LineCounter2();
  try {
    const doc = YAML8.parseDocument(text3, { lineCounter: lc, merge: true, prettyErrors: false });
    return doc.errors.length > 0 ? null : { doc, lc };
  } catch {
    return null;
  }
}
function parseGithubWorkflow(text3, file) {
  const parsed = parse(text3);
  if (!parsed) return [];
  const { doc, lc } = parsed;
  const js = doc.toJS({ maxAliasCount: -1 });
  const jobs = js?.jobs;
  if (!jobs || typeof jobs !== "object") return [];
  const onRaw = js?.on ?? js?.true;
  const triggers = typeof onRaw === "string" ? [onRaw] : Array.isArray(onRaw) ? onRaw.map(String) : onRaw && typeof onRaw === "object" ? Object.keys(onRaw) : [];
  const jobsNode = doc.get("jobs", true);
  const out = [];
  for (const [id, raw] of Object.entries(jobs)) {
    const job = raw && typeof raw === "object" ? raw : {};
    const u = certain();
    const stepsNode = isMap3(jobsNode) ? jobsNode.get(id, true) : void 0;
    const stepsSeq = isMap3(stepsNode) ? stepsNode.get("steps", true) : void 0;
    const steps = Array.isArray(job.steps) ? job.steps : [];
    const runsOnRaw = job["runs-on"];
    const runsOn = typeof runsOnRaw === "string" ? runsOnRaw : runsOnRaw !== void 0 ? oneLine(JSON.stringify(runsOnRaw)) : void 0;
    if (typeof job.uses === "string") markUncertain(u, `el job reutiliza un workflow (${job.uses}) cuyos pasos no se leen`, ["steps"]);
    out.push({
      system: "github-actions",
      id,
      ...typeof job.name === "string" ? { name: job.name } : {},
      ...runsOn ? { runsOn } : {},
      triggers,
      file,
      line: keyLine(lc, jobsNode, id),
      steps: steps.map((s2, i) => {
        const step = s2 && typeof s2 === "object" ? s2 : {};
        const itemNode = stepsSeq && typeof stepsSeq === "object" && "items" in stepsSeq ? stepsSeq.items[i] : void 0;
        return {
          line: itemNode?.range ? lc.linePos(itemNode.range[0]).line : 1,
          ...typeof step.name === "string" ? { name: step.name } : {},
          ...typeof step.uses === "string" ? { uses: step.uses } : {},
          ...typeof step.run === "string" ? { run: redactCommand(oneLine(step.run, 200)) } : {}
        };
      }),
      ...u
    });
  }
  return out;
}
function parseGitlabCi(text3, file) {
  const parsed = parse(text3);
  if (!parsed) return [];
  const { doc, lc } = parsed;
  const js = doc.toJS({ maxAliasCount: -1 });
  if (!js || typeof js !== "object") return [];
  const includes = js.include;
  const out = [];
  for (const [id, raw] of Object.entries(js)) {
    if (GITLAB_RESERVED.has(id) || id.startsWith(".") || !raw || typeof raw !== "object") continue;
    const job = raw;
    if (job.script === void 0 && job.trigger === void 0 && job.extends === void 0) continue;
    const u = certain();
    if (job.extends !== void 0) markUncertain(u, `el job usa extends (${oneLine(JSON.stringify(job.extends))}): puede heredar pasos de otra plantilla`, ["steps"]);
    if (includes !== void 0) markUncertain(u, "el archivo usa include: su contenido no se lee", ["steps"]);
    const script = Array.isArray(job.script) ? job.script : typeof job.script === "string" ? [job.script] : [];
    out.push({
      system: "gitlab-ci",
      id,
      ...typeof job.stage === "string" ? { stage: job.stage } : {},
      triggers: [],
      file,
      line: keyLine(lc, doc.contents, id),
      steps: script.map((s2) => ({ line: keyLine(lc, doc.get(id, true), "script"), run: redactCommand(oneLine(String(s2), 200)) })),
      ...u
    });
  }
  return out;
}

// src/facts-migrations.ts
import path13 from "path";
var IGNORED_BASENAME = /^(readme(\..*)?|__init__\.py|\.gitkeep|\.keep|migration_lock\.toml|.*\.(md|map|toml|lock|txt))$|\.d\.ts$/i;
var CODE_OR_SQL = "(?:sql|js|ts|cjs|mjs|py|rb|cs|java|kt|php|xml|yml|yaml)";
var RULES = [
  { re: /^((?:.*\/)?prisma\/migrations)\/([^/]+)\/[^/]+\.sql$/, framework: "prisma", pick: (m) => ({ dir: m[1], name: m[2] }) },
  { re: /^((?:.*\/)?alembic\/versions)\/[^/]+\.py$/, framework: "alembic", pick: (m, f) => ({ dir: m[1], name: path13.posix.basename(f) }) },
  { re: /^((?:.*\/)?db\/migrate)\/[^/]+\.rb$/, framework: "rails", pick: (m, f) => ({ dir: m[1], name: path13.posix.basename(f) }) },
  { re: /^((?:.*\/)?db\/migration)\/[^/]+\.(sql|java|kt)$/, framework: "flyway", pick: (m, f) => ({ dir: m[1], name: path13.posix.basename(f) }) },
  { re: new RegExp(`^(?:.*/)?migrations/(?:.*/)?[^/]+\\.${CODE_OR_SQL}$`), framework: "generic", pick: (_m, f) => ({ dir: path13.posix.dirname(f), name: path13.posix.basename(f) }) }
];
function migrationNumber(name) {
  let m = /^([VU])(\d+(?:[._]\d+)*)__/.exec(name);
  if (m) return `${m[1]}${m[2].replace(/_/g, ".")}`;
  m = /^(\d+)(?=[_.-]|$)/.exec(name);
  if (m) return m[1];
  return null;
}
function compareNumbers(a, b) {
  if (a === null || b === null) return a === b ? 0 : a === null ? 1 : -1;
  const pa = a.replace(/^[VU]/, "").split(".").map((x) => BigInt(x));
  const pb = b.replace(/^[VU]/, "").split(".").map((x) => BigInt(x));
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const x = pa[i] ?? 0n;
    const y = pb[i] ?? 0n;
    if (x !== y) return x < y ? -1 : 1;
  }
  return a.localeCompare(b);
}
function collectMigrations(files, extraDirs = []) {
  const extras = extraDirs.map((d) => d.replace(/\\/g, "/").replace(/\/+$/, ""));
  const found = [];
  for (const file of files) {
    const base = path13.posix.basename(file);
    if (IGNORED_BASENAME.test(base)) continue;
    let dir;
    let name = base;
    let framework;
    const extra = extras.find((d) => file.startsWith(`${d}/`));
    if (extra) {
      dir = path13.posix.dirname(file);
      framework = "manifest";
    } else {
      for (const rule2 of RULES) {
        const m = rule2.re.exec(file);
        if (!m) continue;
        const picked = rule2.pick(m, file);
        dir = picked.dir;
        name = picked.name;
        framework = rule2.framework;
        break;
      }
    }
    if (dir === void 0) continue;
    found.push({ dir, framework, number: migrationNumber(name), name, file, line: 1, ...certain() });
  }
  const unique = /* @__PURE__ */ new Map();
  for (const f of found) {
    const key = `${f.dir}\0${f.name}`;
    if (!unique.has(key)) unique.set(key, f);
  }
  const PAIR_RE = /^(.*)\.(up|down)\.([A-Za-z]+)$/i;
  const ups = /* @__PURE__ */ new Map();
  for (const f of unique.values()) {
    const m = PAIR_RE.exec(f.name);
    if (m && m[2].toLowerCase() === "up") ups.set(`${f.dir}\0${m[1]}\0${m[3].toLowerCase()}`, f);
  }
  const list = [];
  for (const f of unique.values()) {
    const m = PAIR_RE.exec(f.name);
    if (m && m[2].toLowerCase() === "down") {
      const up = ups.get(`${f.dir}\0${m[1]}\0${m[3].toLowerCase()}`);
      if (up) {
        up.down = f.file;
        continue;
      }
      markUncertain(f, "migracion de reversion (.down) sin su .up en la misma carpeta", ["name"]);
    }
    list.push(f);
  }
  const groups = /* @__PURE__ */ new Map();
  for (const f of list) {
    if (f.number === null) continue;
    const key = `${f.dir}\0${f.number}`;
    groups.set(key, [...groups.get(key) ?? [], f]);
  }
  for (const group of groups.values()) {
    if (group.length < 2) continue;
    for (const f of group) {
      markUncertain(
        f,
        `el numero ${f.number} se repite en ${group.length} migraciones de ${f.dir}: ${group.map((g) => g.name).join(", ")}`,
        ["number"]
      );
    }
  }
  return list.sort((a, b) => a.dir.localeCompare(b.dir) || compareNumbers(a.number, b.number) || a.name.localeCompare(b.name));
}

// src/facts-scripts.ts
import path14 from "path";
import YAML9, { isMap as isMap4, isScalar as isScalar4, LineCounter as LineCounter3 } from "yaml";
function isPackageJson(rel) {
  return rel === "package.json" || rel.endsWith("/package.json");
}
function isMakefile(rel) {
  return /(^|\/)(GNUmakefile|makefile|Makefile)$/.test(rel);
}
function isJustfile(rel) {
  return /(^|\/)(justfile|Justfile|\.justfile)$/.test(rel);
}
function isTaskfile(rel) {
  return /(^|\/)Taskfile\.ya?ml$/i.test(rel);
}
function parsePackageScripts(text3, file) {
  let json;
  try {
    json = JSON.parse(text3);
  } catch {
    return [];
  }
  if (!json || typeof json !== "object") return [];
  const pkg = json;
  const scripts = pkg.scripts;
  if (!scripts || typeof scripts !== "object" || Array.isArray(scripts)) return [];
  const lines = text3.split("\n");
  const start = lines.findIndex((l) => /^\s*"scripts"\s*:/.test(l));
  const indent = start >= 0 ? /^\s*/.exec(lines[start])[0] : "";
  const closesBlock = new RegExp(`^${indent}\\}`);
  const workspace = typeof pkg.name === "string" ? pkg.name : path14.posix.dirname(file) === "." ? void 0 : path14.posix.dirname(file);
  const out = [];
  for (const [name, command] of Object.entries(scripts)) {
    if (typeof command !== "string") continue;
    const u = certain();
    let line = 1;
    let count = 0;
    if (start >= 0) {
      const re = new RegExp(`^\\s*${JSON.stringify(name).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*:`);
      for (let i = start + 1; i < lines.length; i++) {
        if (closesBlock.test(lines[i])) break;
        if (re.test(lines[i])) {
          if (count === 0) line = i + 1;
          count++;
        }
      }
    }
    if (count > 1) markUncertain(u, `la clave "${name}" aparece ${count} veces en scripts: solo cuenta la ultima`, ["command"]);
    out.push({ kind: "npm", name, command: redactCommand(oneLine(command, 300)), ...workspace ? { workspace } : {}, file, line, ...u });
  }
  return out;
}
function parseMakefile(text3, file) {
  const lines = text3.split("\n");
  const out = [];
  const dir = path14.posix.dirname(file);
  for (let i = 0; i < lines.length; i++) {
    const m = /^([A-Za-z0-9_][A-Za-z0-9_.\-/$()%]*)\s*:(?![=:])\s*(.*)$/.exec(lines[i]);
    if (!m || lines[i].startsWith("	") || lines[i].startsWith(".")) continue;
    const name = m[1];
    if (name.includes("%")) continue;
    const u = certain();
    if (name.includes("$")) markUncertain(u, `el nombre del objetivo usa variables (${name}) y no se expande`, ["name"]);
    let command = "";
    for (let j = i + 1; j < lines.length; j++) {
      if (lines[j].startsWith("	")) {
        command = lines[j].trim().replace(/^[@+-]+/, "");
        break;
      }
      if (lines[j].trim() !== "" && !lines[j].trim().startsWith("#")) break;
    }
    out.push({ kind: "make", name, command: redactCommand(oneLine(command, 300)), ...dir !== "." ? { workspace: dir } : {}, file, line: i + 1, ...u });
  }
  return out;
}
function parseJustfile(text3, file) {
  const lines = text3.split("\n");
  const out = [];
  const dir = path14.posix.dirname(file);
  for (let i = 0; i < lines.length; i++) {
    const m = /^@?([A-Za-z_][A-Za-z0-9_-]*)(\s+[^:=]*)?:(?!=)/.exec(lines[i]);
    if (!m || /^\s/.test(lines[i])) continue;
    let command = "";
    for (let j = i + 1; j < lines.length; j++) {
      if (/^\s+\S/.test(lines[j])) {
        command = lines[j].trim().replace(/^[@-]+/, "");
        break;
      }
      if (lines[j].trim() !== "") break;
    }
    out.push({ kind: "just", name: m[1], command: redactCommand(oneLine(command, 300)), ...dir !== "." ? { workspace: dir } : {}, file, line: i + 1, ...certain() });
  }
  return out;
}
function parseTaskfile(text3, file) {
  const lc = new LineCounter3();
  let doc;
  try {
    doc = YAML9.parseDocument(text3, { lineCounter: lc, merge: true, prettyErrors: false });
  } catch {
    return [];
  }
  if (doc.errors.length > 0) return [];
  const tasks = doc.get("tasks", true);
  if (!isMap4(tasks)) return [];
  const dir = path14.posix.dirname(file);
  const out = [];
  for (const p of tasks.items) {
    if (!isScalar4(p.key)) continue;
    const name = String(p.key.value);
    const js = p.value && typeof p.value.toJSON === "function" ? p.value.toJSON() : p.value;
    let command = "";
    if (typeof js === "string") command = js;
    else if (Array.isArray(js)) command = String(js[0] ?? "");
    else if (js && typeof js === "object") {
      const cmds = js.cmds;
      const first = Array.isArray(cmds) ? cmds[0] : void 0;
      command = typeof first === "string" ? first : first && typeof first === "object" && "cmd" in first ? String(first.cmd) : first && typeof first === "object" && "task" in first ? `task ${String(first.task)}` : "";
    }
    const line = isScalar4(p.key) && p.key.range ? lc.linePos(p.key.range[0]).line : 1;
    out.push({ kind: "task", name, command: redactCommand(oneLine(command, 300)), ...dir !== "." ? { workspace: dir } : {}, file, line, ...certain() });
  }
  return out;
}

// src/facts.ts
var FactsError = class extends Error {
  constructor(message) {
    super(message);
    this.name = "FactsError";
  }
};
function buildFacts(options) {
  const { repoDir, packageDir } = options;
  const cfg = { codeEnv: true, migrations: [], exclude: [], compose: [], ...options.config };
  let git2;
  try {
    git2 = readGitInfo(repoDir, options.locale, packageDir);
  } catch (err) {
    throw new FactsError(err instanceof Error ? err.message : String(err));
  }
  const { files } = listRepoFiles(repoDir, packageDir, cfg.exclude);
  const fileSet = new Set(files);
  const problems = [];
  const occurrences = [];
  const services = [];
  const scripts = [];
  const ci = [];
  const envFiles = [];
  const composeFiles = [];
  for (const rel of files) {
    const wanted = isEnvExampleFile(rel) || isComposeFile(rel) || isPackageJson(rel) || isMakefile(rel) || isJustfile(rel) || isTaskfile(rel) || isGithubWorkflow(rel) || isGitlabCi(rel) || cfg.codeEnv && (isCodeFile(rel) || isSpringConfig(rel));
    if (!wanted) continue;
    if (isComposeFile(rel) && cfg.compose.length > 0 && !matchesAnyGlob(rel, cfg.compose)) continue;
    const text3 = readText(repoDir, rel);
    if (text3 === null) {
      if (!isCodeFile(rel)) problems.push(`${rel}: no se pudo leer (binario, demasiado grande o ilegible)`);
      continue;
    }
    if (isEnvExampleFile(rel)) {
      envFiles.push(rel);
      occurrences.push(...parseEnvFile(text3, rel));
    }
    if (isComposeFile(rel)) {
      const res = parseCompose(text3, rel, fileSet);
      problems.push(...res.problems);
      if (res.problems.length === 0) composeFiles.push(rel);
      services.push(...res.services);
      occurrences.push(...res.occurrences);
    }
    if (isPackageJson(rel)) scripts.push(...parsePackageScripts(text3, rel));
    if (isMakefile(rel)) scripts.push(...parseMakefile(text3, rel));
    if (isJustfile(rel)) scripts.push(...parseJustfile(text3, rel));
    if (isTaskfile(rel)) scripts.push(...parseTaskfile(text3, rel));
    if (isGithubWorkflow(rel)) ci.push(...parseGithubWorkflow(text3, rel));
    if (isGitlabCi(rel)) ci.push(...parseGitlabCi(text3, rel));
    if (cfg.codeEnv && isCodeFile(rel)) occurrences.push(...scanCodeEnv(text3, rel));
    if (cfg.codeEnv && isSpringConfig(rel)) occurrences.push(...scanSpringPlaceholders(text3, rel));
  }
  const byName = /* @__PURE__ */ new Map();
  for (const s2 of services) {
    const key = `${path15.posix.dirname(s2.file)}\0${s2.name}`;
    byName.set(key, [...byName.get(key) ?? [], s2]);
  }
  for (const group of byName.values()) {
    if (group.length < 2) continue;
    for (const s2 of group) {
      const reason = `el servicio esta definido en varios archivos compose del mismo directorio (${group.map((g) => `${g.file}:${g.line}`).join(", ")}): compose los combina y aqui no se resuelve`;
      markUncertain(s2, reason, ["image", "ports", "volumes", "dependsOn", "healthcheck", "restart", "user"]);
      s2.mergedWith = group.filter((g) => g !== s2).map((g) => g.file);
      s2.mergeReason = reason;
    }
  }
  services.sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line);
  const fileServices = /* @__PURE__ */ new Map();
  for (const s2 of services) {
    for (const ef of s2.envFiles) if (ef.resolved) fileServices.set(ef.resolved, [...fileServices.get(ef.resolved) ?? [], s2.name]);
  }
  const migrations = collectMigrations(files, cfg.migrations);
  const data = {
    extractor: "facts",
    source: { codeEnv: cfg.codeEnv, filesScanned: files.length, composeFiles, envFiles, problems },
    commit: git2.commit,
    dirty: git2.dirty,
    ...git2.dirtyFiles && git2.dirtyFiles.length > 0 ? { dirtyFiles: git2.dirtyFiles } : {},
    extractedAt: options.extractedAt ?? (/* @__PURE__ */ new Date()).toISOString(),
    env: buildEnvFacts(occurrences, fileServices),
    services,
    scripts: scripts.sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line),
    migrations,
    ci: ci.sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line),
    changes: collectChanges(repoDir, { to: options.sourceCommit, previous: options.previousCommit })
  };
  return factsDataSchema.parse(data);
}
function extractFacts(options) {
  const data = buildFacts(options);
  const outPath = path15.join(options.packageDir, FACTS_REL_PATH);
  fs12.mkdirSync(path15.dirname(outPath), { recursive: true });
  fs12.writeFileSync(outPath, `${JSON.stringify(data, null, 2)}
`, "utf8");
  return { outPath, data };
}
function loadFactsData(packageDir) {
  const p = path15.join(packageDir, FACTS_REL_PATH);
  if (!fs12.existsSync(p)) return null;
  let raw;
  try {
    raw = JSON.parse(fs12.readFileSync(p, "utf8"));
  } catch (err) {
    throw new FactsError(`${FACTS_REL_PATH}: JSON invalido (${err instanceof Error ? err.message : String(err)}). Ejecute "handover extract facts".`);
  }
  const parsed = factsDataSchema.safeParse(raw);
  if (!parsed.success) {
    const details = parsed.error.issues.map((i) => `${i.path.join(".") || "<root>"}: ${i.message}`).join("; ");
    throw new FactsError(`${FACTS_REL_PATH}: formato invalido (${details}). Ejecute "handover extract facts".`);
  }
  return parsed.data;
}
function countUncertain(data) {
  const env = data.env.filter((f) => f.uncertain).length;
  const svc = data.services.filter((f) => f.uncertain).length;
  const scr = data.scripts.filter((f) => f.uncertain).length;
  const mig = data.migrations.filter((f) => f.uncertain).length;
  const ci = data.ci.filter((f) => f.uncertain).length;
  const chg = data.changes.uncertain ? 1 : 0;
  return { env, services: svc, scripts: scr, migrations: mig, ci, changes: chg, total: env + svc + scr + mig + ci + chg };
}
function uncertainLines(facts) {
  const out = [];
  for (const f of facts.env) if (f.uncertain) out.push(`- env ${f.name} (${f.origin.file}:${f.origin.line}): ${f.reasons.join("; ")}`);
  for (const f of facts.services) if (f.uncertain) out.push(`- servicio ${f.name} (${f.file}:${f.line}): ${f.reasons.join("; ")}`);
  for (const f of facts.migrations) if (f.uncertain) out.push(`- migracion ${f.dir}/${f.name}: ${f.reasons.join("; ")}`);
  for (const f of facts.scripts) if (f.uncertain) out.push(`- script ${f.name} (${f.file}:${f.line}): ${f.reasons.join("; ")}`);
  for (const f of facts.ci) if (f.uncertain) out.push(`- CI ${f.id} (${f.file}:${f.line}): ${f.reasons.join("; ")}`);
  if (facts.changes.uncertain) out.push(`- cambios: ${facts.changes.reasons.join("; ")}`);
  for (const p of facts.source.problems) out.push(`- ${p}`);
  return out;
}

// src/findings.ts
import fs13 from "fs";
import path16 from "path";
import YAML10, { isNode, isSeq as isSeq3, LineCounter as LineCounter4 } from "yaml";
import { z as z8 } from "zod";
var FINDINGS_FILENAME = "findings.yaml";
var FINDING_SEVERITIES = ["blocker", "high", "medium", "low"];
var FINDING_STATUSES = ["open", "fixed", "accepted", "rejected"];
var FINDING_ID_RE = /^H-\d{3,}$/;
var stringOrDateSchema2 = z8.union([
  z8.string().min(1),
  z8.date().transform((d) => d.toISOString().slice(0, 10))
]);
function createFindingSchema(locale) {
  const v = getStrings(locale).findings.validation;
  return z8.object({
    id: z8.string().regex(FINDING_ID_RE, v.invalidId),
    legacyId: z8.string().min(1).optional(),
    title: z8.string().min(1),
    severity: z8.enum(FINDING_SEVERITIES),
    where: z8.string().min(1),
    found: z8.object({
      date: stringOrDateSchema2,
      by: z8.string().min(1).optional()
    }),
    status: z8.enum(FINDING_STATUSES),
    fix: z8.object({
      ref: z8.string().min(1).optional(),
      commit: z8.string({
        error: (issue) => issue.input === void 0 ? void 0 : v.commitMustBeQuoted
      }).min(1).optional()
    }).optional(),
    verified: z8.object({
      date: stringOrDateSchema2,
      method: z8.string().min(1)
    }).optional(),
    note: z8.string().optional(),
    /** The one way around it while it is open; documents cite it instead of writing their own. */
    workaround: z8.string().min(1).optional(),
    /** Document types (or custom ids) that have to mention it. */
    affects: z8.array(z8.string().min(1)).optional()
  }).superRefine((finding, ctx) => {
    if (finding.status === "fixed") {
      if (!finding.fix) {
        ctx.addIssue({
          code: z8.ZodIssueCode.custom,
          path: ["fix"],
          message: v.fixRequiredWhenFixed
        });
      } else if (!finding.fix.commit) {
        ctx.addIssue({
          code: z8.ZodIssueCode.custom,
          path: ["fix", "commit"],
          message: v.fixCommitRequiredWhenFixed
        });
      }
    }
  });
}
var defaultFindingSchema = createFindingSchema("es");
var FindingsError = class extends Error {
  constructor(findingsPath, message) {
    super(`Invalid findings (${findingsPath}): ${message}`);
    this.findingsPath = findingsPath;
    this.name = "FindingsError";
  }
  findingsPath;
};
function getLineForPath(doc, lineCounter, issuePath) {
  for (let len = issuePath.length; len >= 0; len--) {
    const subPath = issuePath.slice(0, len);
    const node = subPath.length === 0 ? doc.contents : doc.getIn(subPath, true);
    if (isNode(node) && node.range) {
      return lineCounter.linePos(node.range[0]).line;
    }
  }
  return void 0;
}
function loadFindings(findingsPath, locale = "es") {
  const resolved = path16.resolve(findingsPath);
  if (!fs13.existsSync(resolved)) {
    return [];
  }
  const v = getStrings(locale).findings.validation;
  const content = fs13.readFileSync(resolved, "utf8");
  const lineCounter = new LineCounter4();
  const doc = YAML10.parseDocument(content, { lineCounter });
  if (doc.errors.length > 0) {
    const first = doc.errors[0];
    const line = first.linePos?.[0]?.line;
    throw new FindingsError(resolved, v.yamlParseError(first.message, line));
  }
  if (doc.contents === null) {
    return [];
  }
  if (!isSeq3(doc.contents)) {
    throw new FindingsError(resolved, v.mustBeSequence);
  }
  const raw = doc.toJS();
  if (!Array.isArray(raw)) {
    throw new FindingsError(resolved, v.mustBeSequence);
  }
  const listSchema = z8.array(createFindingSchema(locale)).superRefine((items, ctx) => {
    const seen = /* @__PURE__ */ new Map();
    items.forEach((item, idx) => {
      if (seen.has(item.id)) {
        ctx.addIssue({
          code: z8.ZodIssueCode.custom,
          path: [idx, "id"],
          message: v.duplicateId(item.id, seen.get(item.id))
        });
      } else {
        const firstLine = getLineForPath(doc, lineCounter, [idx, "id"]);
        seen.set(item.id, firstLine);
      }
    });
  });
  const parsed = listSchema.safeParse(raw);
  if (!parsed.success) {
    const details = parsed.error.issues.map((issue) => {
      const line = getLineForPath(doc, lineCounter, issue.path);
      const field = issue.path.length > 0 ? issue.path.join(".") : "<root>";
      const prefix = line !== void 0 ? `L${line} ` : "";
      return `  - ${prefix}${field}: ${issue.message}`;
    }).join("\n");
    throw new FindingsError(resolved, v.validationFailed(details));
  }
  return parsed.data;
}
function summarizeFindings(findings) {
  const summary = {
    total: findings.length,
    open: 0,
    fixed: 0,
    accepted: 0,
    rejected: 0,
    openBySeverity: {
      blocker: 0,
      high: 0,
      medium: 0,
      low: 0
    }
  };
  for (const f of findings) {
    summary[f.status]++;
    if (f.status === "open") {
      summary.openBySeverity[f.severity]++;
    }
  }
  return summary;
}

// src/review.ts
import { createHash as createHash3, randomBytes as randomBytes2 } from "crypto";
import fs16 from "fs";
import path19 from "path";
import YAML11, { isMap as isMap5, isSeq as isSeq4, YAMLMap as YAMLMap2, YAMLSeq as YAMLSeq2 } from "yaml";
import { z as z10 } from "zod";

// src/results.ts
import { execFileSync as execFileSync5, spawn as spawn3 } from "child_process";
import fs14 from "fs";
import path17 from "path";
import { z as z9 } from "zod";
var RESULTS_DIRNAME = "results";
var RESULT_FORMATS = ["junit", "vitest", "jest", "playwright"];
var MAX_STORED_FAILURES = 50;
var MAX_FAILURE_MESSAGE_CHARS = 500;
var RESULT_SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
var testFailureSchema = z9.object({
  suite: z9.string(),
  name: z9.string(),
  message: z9.string()
});
var storedTestResultSchema = z9.object({
  name: z9.string().regex(RESULT_SLUG_RE),
  sourceFile: z9.string().min(1),
  format: z9.enum(RESULT_FORMATS),
  total: z9.number().int().nonnegative(),
  passed: z9.number().int().nonnegative(),
  failed: z9.number().int().nonnegative(),
  skipped: z9.number().int().nonnegative(),
  files: z9.number().int().nonnegative().optional(),
  durationMs: z9.number().int().nonnegative().optional(),
  /** Test suites that could not run at all (syntax error, missing module...); each one is counted as a failure. */
  suiteErrors: z9.number().int().positive().optional(),
  commit: z9.string().min(1),
  dirty: z9.boolean(),
  dirtyFiles: z9.array(z9.string()).max(20).optional(),
  importedAt: z9.string().min(1),
  /** How the result was produced: `handover test` ran the command itself; `import` was imported by hand. */
  runner: z9.enum(["import", "handover test"]).optional(),
  command: z9.string().optional(),
  exitCode: z9.number().int().nullable().optional(),
  startedAt: z9.string().optional(),
  /** Wall-clock duration of the whole test command (not just the test time in the report). */
  runDurationMs: z9.number().int().nonnegative().optional(),
  /** Up to 50 failure details (message trimmed to 500 chars and redacted). */
  failures: z9.array(testFailureSchema).optional()
});
function decodeXmlEntities(text3) {
  return text3.replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCodePoint(Number.parseInt(hex, 16))).replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(Number.parseInt(dec, 10))).replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");
}
function normalizeFailureMessage(raw) {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  const redacted = redactCommand(trimmed);
  return redacted.length > MAX_FAILURE_MESSAGE_CHARS ? redacted.slice(0, MAX_FAILURE_MESSAGE_CHARS) : redacted;
}
var ResultsError = class extends Error {
  constructor(message) {
    super(message);
    this.name = "ResultsError";
  }
};
function isValidResultName(name) {
  return RESULT_SLUG_RE.test(name);
}
function formatResultDate(iso, locale) {
  let ymd = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!ymd) {
    const parsed = new Date(iso);
    if (!Number.isNaN(parsed.getTime())) {
      ymd = /^(\d{4})-(\d{2})-(\d{2})/.exec(parsed.toISOString());
    }
  }
  if (!ymd) {
    return iso;
  }
  const [, year, month, day] = ymd;
  return locale === "es" ? `${day}/${month}/${year}` : `${year}-${month}-${day}`;
}
function isRecord2(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function parseXmlAttributes(rawAttrs) {
  const attrs = {};
  const attrRe = /([A-Za-z_][\w:.-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
  let match;
  while ((match = attrRe.exec(rawAttrs)) !== null) {
    attrs[match[1]] = match[2] ?? match[3] ?? "";
  }
  return attrs;
}
function parseNonNegIntAttr(attrs, key) {
  const raw = attrs[key];
  if (raw === void 0 || raw.trim() === "") return void 0;
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0) return void 0;
  return Math.round(n);
}
function parseNonNegFloatAttr(attrs, key) {
  const raw = attrs[key];
  if (raw === void 0 || raw.trim() === "") return void 0;
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0) return void 0;
  return n;
}
function parseJunitXml(content, sourceFile, locale) {
  const cdataBlocks = [];
  const stripped = content.replace(/<!--[\s\S]*?-->/g, "").replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, (_, body) => {
    const idx = cdataBlocks.length;
    cdataBlocks.push(body);
    return `\0CDATA_${idx}\0`;
  }).replace(/<\?[\s\S]*?\?>/g, "");
  const restoreCdata = (text3) => text3.replace(/\u0000CDATA_(\d+)\u0000/g, (_, idx) => cdataBlocks[Number(idx)] ?? "");
  const tagRe = /<(\/?)(testsuites|testsuite|testcase|failure|error|skipped)\b((?:"[^"]*"|'[^']*'|[^>"'])*)>/gi;
  const stack = [];
  let seenAnySuite = false;
  let rootTestsuitesAttrs;
  let total = 0;
  let failures = 0;
  let errors = 0;
  let skipped = 0;
  let leafSuites = 0;
  let totalTimeSec = 0;
  let hasTime = false;
  const failureDetails = [];
  let currentTestCase = null;
  const accumulateLeaf = (frame) => {
    leafSuites++;
    const testsAttr = parseNonNegIntAttr(frame.attrs, "tests");
    const failuresAttr = parseNonNegIntAttr(frame.attrs, "failures");
    const errorsAttr = parseNonNegIntAttr(frame.attrs, "errors");
    const skippedAttr = parseNonNegIntAttr(frame.attrs, "skipped");
    const timeAttr = parseNonNegFloatAttr(frame.attrs, "time");
    if (testsAttr !== void 0) {
      total += testsAttr;
      failures += failuresAttr ?? frame.failureCount;
      errors += errorsAttr ?? frame.errorCount;
      skipped += skippedAttr ?? frame.skippedCount;
    } else {
      total += frame.caseCount;
      failures += frame.failureCount;
      errors += frame.errorCount;
      skipped += frame.skippedCount;
    }
    if (timeAttr !== void 0) {
      totalTimeSec += timeAttr;
      hasTime = true;
    }
  };
  const accumulateDirectCases = (frame) => {
    total += frame.caseCount;
    failures += frame.failureCount;
    errors += frame.errorCount;
    skipped += frame.skippedCount;
  };
  let match;
  while ((match = tagRe.exec(stripped)) !== null) {
    const isClosing = match[1] === "/";
    const tagName = match[2].toLowerCase();
    const rawTail = match[3] ?? "";
    const isSelfClosing = !isClosing && rawTail.trimEnd().endsWith("/");
    const attrs = isClosing ? {} : parseXmlAttributes(rawTail);
    if (tagName === "testsuites") {
      if (!isClosing && !rootTestsuitesAttrs) {
        rootTestsuitesAttrs = attrs;
      }
      continue;
    }
    if (tagName === "testsuite") {
      if (!isClosing) {
        seenAnySuite = true;
        if (stack.length > 0) {
          stack[stack.length - 1].hasChildSuite = true;
        }
        const frame = {
          attrs,
          hasChildSuite: false,
          caseCount: 0,
          failureCount: 0,
          errorCount: 0,
          skippedCount: 0
        };
        if (isSelfClosing) {
          accumulateLeaf(frame);
        } else {
          stack.push(frame);
        }
      } else {
        const frame = stack.pop();
        if (frame) {
          if (frame.hasChildSuite) {
            accumulateDirectCases(frame);
          } else {
            accumulateLeaf(frame);
          }
        }
      }
      continue;
    }
    const current = stack[stack.length - 1];
    if (!current) {
      continue;
    }
    if (tagName === "testcase") {
      if (isClosing) {
        currentTestCase = null;
      } else {
        current.caseCount++;
        const suiteName = attrs.classname ?? current.attrs.name ?? "";
        currentTestCase = isSelfClosing ? null : { suite: decodeXmlEntities(suiteName), name: decodeXmlEntities(attrs.name ?? "") };
      }
    } else if (!isClosing && (tagName === "failure" || tagName === "error")) {
      if (tagName === "failure") current.failureCount++;
      else current.errorCount++;
      if (failureDetails.length < MAX_STORED_FAILURES) {
        let msg = attrs.message ? decodeXmlEntities(attrs.message) : "";
        if (!msg && !isSelfClosing) {
          const closeIdx = stripped.indexOf(`</`, match.index + match[0].length);
          if (closeIdx !== -1) {
            msg = decodeXmlEntities(restoreCdata(stripped.slice(match.index + match[0].length, closeIdx)));
          }
        }
        failureDetails.push({
          suite: currentTestCase?.suite ?? decodeXmlEntities(current.attrs.name ?? ""),
          name: currentTestCase?.name ?? "",
          message: normalizeFailureMessage(msg || tagName)
        });
      }
    } else if (!isClosing && tagName === "skipped") {
      current.skippedCount++;
    }
  }
  while (stack.length > 0) {
    const frame = stack.pop();
    if (frame.hasChildSuite) {
      accumulateDirectCases(frame);
    } else {
      accumulateLeaf(frame);
    }
  }
  if (!seenAnySuite) {
    if (!rootTestsuitesAttrs) {
      throw new ResultsError(getStrings(locale).results.unsupportedFormat(sourceFile));
    }
    total = parseNonNegIntAttr(rootTestsuitesAttrs, "tests") ?? 0;
    failures = parseNonNegIntAttr(rootTestsuitesAttrs, "failures") ?? 0;
    errors = parseNonNegIntAttr(rootTestsuitesAttrs, "errors") ?? 0;
    skipped = parseNonNegIntAttr(rootTestsuitesAttrs, "skipped") ?? 0;
    const t = parseNonNegFloatAttr(rootTestsuitesAttrs, "time");
    if (t !== void 0) {
      totalTimeSec = t;
      hasTime = true;
    }
  }
  const failed = failures + errors;
  const passed = Math.max(0, total - failed - skipped);
  return {
    format: "junit",
    total,
    passed,
    failed,
    skipped,
    ...seenAnySuite ? { files: leafSuites } : {},
    ...hasTime ? { durationMs: Math.round(totalTimeSec * 1e3) } : {},
    ...failureDetails.length > 0 ? { failures: failureDetails } : {}
  };
}
function countPlaywrightFiles(suites) {
  const fileSet = /* @__PURE__ */ new Set();
  const visit = (node) => {
    if (!isRecord2(node)) return;
    if (typeof node.file === "string" && node.file.trim().length > 0) {
      fileSet.add(node.file);
    }
    if (Array.isArray(node.suites)) {
      for (const child of node.suites) {
        visit(child);
      }
    }
  };
  for (const s2 of suites) {
    visit(s2);
  }
  return fileSet.size > 0 ? fileSet.size : suites.length;
}
function computeSuiteDurationMs(obj) {
  const testResults = obj.testResults;
  if (!Array.isArray(testResults) || testResults.length === 0) {
    return void 0;
  }
  let minStart = Infinity;
  let maxEnd = -Infinity;
  for (const item of testResults) {
    if (!isRecord2(item)) continue;
    if (typeof item.startTime === "number" && Number.isFinite(item.startTime)) {
      minStart = Math.min(minStart, item.startTime);
    }
    if (typeof item.endTime === "number" && Number.isFinite(item.endTime)) {
      maxEnd = Math.max(maxEnd, item.endTime);
    }
  }
  if (Number.isFinite(minStart) && Number.isFinite(maxEnd) && maxEnd >= minStart) {
    return Math.round(maxEnd - minStart);
  }
  return void 0;
}
function countBrokenSuites(raw) {
  let fromResults = 0;
  if (Array.isArray(raw.testResults)) {
    for (const item of raw.testResults) {
      if (!isRecord2(item)) continue;
      const assertions = Array.isArray(item.assertionResults) ? item.assertionResults.length : 0;
      if (assertions > 0) continue;
      const hasExecError = isRecord2(item.testExecError) || item.testExecError === true;
      const hasMessage = typeof item.message === "string" && item.message.trim() !== "";
      const hasFailure = typeof item.failureMessage === "string" && item.failureMessage.trim() !== "";
      if (hasExecError || hasFailure || hasMessage && item.status !== "passed") {
        fromResults++;
      }
    }
  }
  const runtime = typeof raw.numRuntimeErrorTestSuites === "number" && raw.numRuntimeErrorTestSuites > 0 ? Math.round(raw.numRuntimeErrorTestSuites) : 0;
  return Math.max(fromResults, runtime);
}
function parseJsonResults(content, sourceFile, locale) {
  let raw;
  try {
    raw = JSON.parse(content);
  } catch {
    throw new ResultsError(getStrings(locale).results.unsupportedFormat(sourceFile));
  }
  if (!isRecord2(raw)) {
    throw new ResultsError(getStrings(locale).results.unsupportedFormat(sourceFile));
  }
  if (isRecord2(raw.stats) && typeof raw.stats.expected === "number" && typeof raw.stats.unexpected === "number") {
    const expected = Math.max(0, Math.round(raw.stats.expected));
    const unexpected = Math.max(0, Math.round(raw.stats.unexpected));
    const skipped = typeof raw.stats.skipped === "number" ? Math.max(0, Math.round(raw.stats.skipped)) : 0;
    const flaky = typeof raw.stats.flaky === "number" ? Math.max(0, Math.round(raw.stats.flaky)) : 0;
    const passed = expected + flaky;
    const failed = unexpected;
    const total = passed + failed + skipped;
    const durationMs = typeof raw.stats.duration === "number" && Number.isFinite(raw.stats.duration) && raw.stats.duration >= 0 ? Math.round(raw.stats.duration) : void 0;
    const files = Array.isArray(raw.suites) && raw.suites.length > 0 ? countPlaywrightFiles(raw.suites) : void 0;
    const failureDetails = [];
    const visitPwSuite = (node, parentTitles) => {
      if (failureDetails.length >= MAX_STORED_FAILURES || !isRecord2(node)) return;
      const ownTitle = typeof node.title === "string" && node.title.trim() ? node.title.trim() : typeof node.file === "string" && node.file.trim() ? node.file.trim() : "";
      const nextTitles = ownTitle ? [...parentTitles, ownTitle] : parentTitles;
      if (Array.isArray(node.specs)) {
        for (const spec of node.specs) {
          if (failureDetails.length >= MAX_STORED_FAILURES || !isRecord2(spec)) break;
          const tests = Array.isArray(spec.tests) ? spec.tests : [];
          for (const test of tests) {
            if (failureDetails.length >= MAX_STORED_FAILURES || !isRecord2(test)) break;
            const results = Array.isArray(test.results) ? test.results : [];
            const failedResult = results.find(
              (r) => isRecord2(r) && (r.status === "failed" || r.status === "timedOut" || r.status === "interrupted")
            );
            const isUnexpected = test.status === "unexpected" || !test.status && Boolean(failedResult);
            if (!isUnexpected) continue;
            let rawMsg = "";
            if (isRecord2(failedResult)) {
              if (isRecord2(failedResult.error) && typeof failedResult.error.message === "string") {
                rawMsg = failedResult.error.message;
              } else if (Array.isArray(failedResult.errors)) {
                const firstErr = failedResult.errors.find((e) => isRecord2(e) && typeof e.message === "string");
                if (isRecord2(firstErr) && typeof firstErr.message === "string") rawMsg = firstErr.message;
              } else if (isRecord2(failedResult.error) && typeof failedResult.error.stack === "string") {
                rawMsg = failedResult.error.stack;
              }
            }
            const suiteLabel = nextTitles.join(" > ") || (typeof spec.file === "string" ? spec.file : "");
            failureDetails.push({
              suite: suiteLabel,
              name: typeof spec.title === "string" ? spec.title : "",
              message: normalizeFailureMessage(rawMsg || "unexpected")
            });
          }
        }
      }
      if (Array.isArray(node.suites)) {
        for (const child of node.suites) {
          visitPwSuite(child, nextTitles);
        }
      }
    };
    if (Array.isArray(raw.suites)) {
      for (const s2 of raw.suites) visitPwSuite(s2, []);
    }
    return {
      format: "playwright",
      total,
      passed,
      failed,
      skipped,
      ...files !== void 0 ? { files } : {},
      ...durationMs !== void 0 ? { durationMs } : {},
      ...failureDetails.length > 0 ? { failures: failureDetails } : {}
    };
  }
  if (typeof raw.numTotalTests === "number" && typeof raw.numPassedTests === "number" && typeof raw.numFailedTests === "number" && typeof raw.numPendingTests === "number") {
    const isJestExplicit = "numRuntimeErrorTestSuites" in raw || "openHandles" in raw || "wasInterrupted" in raw;
    const format = isJestExplicit ? "jest" : "numTodoTests" in raw ? "vitest" : "jest";
    const suiteErrors = countBrokenSuites(raw);
    const total = Math.max(0, Math.round(raw.numTotalTests)) + suiteErrors;
    const passed = Math.max(0, Math.round(raw.numPassedTests));
    const failed = Math.max(0, Math.round(raw.numFailedTests)) + suiteErrors;
    const pending = Math.max(0, Math.round(raw.numPendingTests));
    const todo = typeof raw.numTodoTests === "number" ? Math.max(0, Math.round(raw.numTodoTests)) : 0;
    const skipped = pending + todo;
    const files = typeof raw.numTotalTestSuites === "number" && Number.isFinite(raw.numTotalTestSuites) && raw.numTotalTestSuites >= 0 ? Math.round(raw.numTotalTestSuites) : void 0;
    const durationMs = computeSuiteDurationMs(raw);
    const failureDetails = [];
    if (Array.isArray(raw.testResults)) {
      for (const item of raw.testResults) {
        if (failureDetails.length >= MAX_STORED_FAILURES || !isRecord2(item)) break;
        const suiteName = typeof item.name === "string" ? item.name : "";
        const assertions = Array.isArray(item.assertionResults) ? item.assertionResults : [];
        let foundAssertionFailure = false;
        for (const a of assertions) {
          if (failureDetails.length >= MAX_STORED_FAILURES || !isRecord2(a)) break;
          if (a.status !== "failed") continue;
          foundAssertionFailure = true;
          const testName = typeof a.fullName === "string" && a.fullName.trim() ? a.fullName.trim() : typeof a.title === "string" ? a.title : "";
          const msg = Array.isArray(a.failureMessages) ? a.failureMessages.filter((m) => typeof m === "string").join("\n") : typeof a.failureMessage === "string" ? a.failureMessage : "";
          failureDetails.push({
            suite: suiteName,
            name: testName,
            message: normalizeFailureMessage(msg || "failed")
          });
        }
        if (!foundAssertionFailure && assertions.length === 0 && failureDetails.length < MAX_STORED_FAILURES) {
          const hasExecError = isRecord2(item.testExecError) || item.testExecError === true;
          const msg = typeof item.message === "string" && item.message.trim() ? item.message : typeof item.failureMessage === "string" && item.failureMessage.trim() ? item.failureMessage : "";
          if (hasExecError || msg && item.status !== "passed") {
            failureDetails.push({
              suite: suiteName,
              name: suiteName,
              message: normalizeFailureMessage(msg || "Suite failed to load")
            });
          }
        }
      }
    }
    return {
      format,
      total,
      passed,
      failed,
      skipped,
      ...files !== void 0 ? { files } : {},
      ...durationMs !== void 0 ? { durationMs } : {},
      ...suiteErrors > 0 ? { suiteErrors } : {},
      ...failureDetails.length > 0 ? { failures: failureDetails } : {}
    };
  }
  throw new ResultsError(getStrings(locale).results.unsupportedFormat(sourceFile));
}
function parseTestResults(content, sourceFile, locale = "es") {
  const trimmed = content.replace(/^\uFEFF/, "").trimStart();
  if (trimmed.startsWith("<")) {
    return parseJunitXml(trimmed, sourceFile, locale);
  }
  if (trimmed.startsWith("{")) {
    return parseJsonResults(trimmed, sourceFile, locale);
  }
  throw new ResultsError(getStrings(locale).results.unsupportedFormat(sourceFile));
}
function readGitInfo2(repoDir, locale = "es", excludeDir) {
  try {
    return readGitInfo(repoDir, locale, excludeDir);
  } catch (err) {
    if (err instanceof GitRepoError) {
      throw new ResultsError(err.message);
    }
    throw err;
  }
}
var GLOB_CHARS = /[*?]/;
function globToRegExp3(pattern) {
  let re = "";
  for (let i = 0; i < pattern.length; i++) {
    const c = pattern[i];
    if (c === "*") {
      if (pattern[i + 1] === "*") {
        i++;
        if (pattern[i + 1] === "/") {
          i++;
          re += "(?:.*/)?";
        } else {
          re += ".*";
        }
      } else {
        re += "[^/]*";
      }
    } else if (c === "?") {
      re += "[^/]";
    } else {
      re += c.replace(/[.+^${}()|[\]\\]/g, "\\$&");
    }
  }
  return new RegExp(`^${re}$`);
}
function walkFiles2(dir) {
  const out = [];
  let entries = [];
  try {
    entries = fs14.readdirSync(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const e of entries) {
    const full = path17.join(dir, e.name);
    if (e.isDirectory()) out.push(...walkFiles2(full));
    else if (e.isFile()) out.push(full);
  }
  return out;
}
function resolveReportFiles(spec, cwd = process.cwd()) {
  const abs = path17.resolve(cwd, spec);
  if (!GLOB_CHARS.test(spec)) {
    try {
      const st = fs14.statSync(abs);
      if (st.isFile()) return [abs];
      if (st.isDirectory()) {
        return walkFiles2(abs).filter((f) => f.toLowerCase().endsWith(".xml")).sort();
      }
    } catch {
    }
    return [];
  }
  const norm = abs.replace(/\\/g, "/");
  const parts = norm.split("/");
  const firstGlob = parts.findIndex((seg) => GLOB_CHARS.test(seg));
  const baseDir = parts.slice(0, firstGlob).join("/") || "/";
  const rest = parts.slice(firstGlob).join("/");
  const re = globToRegExp3(rest);
  return walkFiles2(baseDir.length === 2 && baseDir.endsWith(":") ? `${baseDir}/` : baseDir).filter((f) => re.test(path17.relative(baseDir, f).replace(/\\/g, "/"))).sort();
}
function parseTestResultFiles(files, label, locale = "es") {
  if (files.length === 1) return parseTestResults(fs14.readFileSync(files[0], "utf8"), label, locale);
  const parts = files.map((f) => parseTestResults(fs14.readFileSync(f, "utf8"), path17.basename(f), locale));
  if (parts.some((c) => c.format !== "junit")) {
    throw new ResultsError(getStrings(locale).results.unsupportedFormat(label));
  }
  const sum = (pick) => parts.reduce((n, c) => n + (pick(c) ?? 0), 0);
  const hasTime = parts.some((c) => c.durationMs !== void 0);
  const suiteErrors = sum((c) => c.suiteErrors);
  const failures = [];
  for (const part of parts) {
    if (!part.failures) continue;
    for (const f of part.failures) {
      if (failures.length >= MAX_STORED_FAILURES) break;
      failures.push(f);
    }
  }
  return {
    format: "junit",
    total: sum((c) => c.total),
    passed: sum((c) => c.passed),
    failed: sum((c) => c.failed),
    skipped: sum((c) => c.skipped),
    files: sum((c) => c.files),
    ...hasTime ? { durationMs: sum((c) => c.durationMs) } : {},
    ...suiteErrors > 0 ? { suiteErrors } : {},
    ...failures.length > 0 ? { failures } : {}
  };
}
function importTestResults(options) {
  const locale = options.locale ?? "es";
  const rStrings = getStrings(locale).results;
  if (!isValidResultName(options.name)) {
    throw new ResultsError(rStrings.invalidSlug(options.name));
  }
  const resolvedFile = path17.resolve(options.filePath);
  const reportFiles = options.files ?? resolveReportFiles(options.filePath);
  if (reportFiles.length === 0) {
    throw new ResultsError(rStrings.fileNotFound(resolvedFile));
  }
  const isSingleFile = reportFiles.length === 1 && !GLOB_CHARS.test(options.filePath) && reportFiles[0] === resolvedFile;
  const sourceFile = isSingleFile ? path17.basename(resolvedFile) : `${path17.basename(resolvedFile) || resolvedFile}${GLOB_CHARS.test(options.filePath) ? "" : "/"} (${reportFiles.length} files)`;
  const counts = parseTestResultFiles(reportFiles, sourceFile, locale);
  let git2;
  if (options.git) {
    git2 = options.git;
  } else if (options.commit) {
    let full = null;
    if (!options.commit.startsWith("-")) {
      try {
        full = execFileSync5("git", ["rev-parse", "--verify", `${options.commit}^{commit}`], {
          cwd: path17.resolve(options.repoDir),
          encoding: "utf8",
          stdio: ["ignore", "pipe", "ignore"]
        }).trim();
      } catch {
        full = null;
      }
    }
    if (!full) throw new ResultsError(rStrings.commitNotFound(options.commit, options.repoDir));
    git2 = { commit: full, dirty: false };
  } else {
    git2 = readGitInfo2(options.repoDir, locale, options.packageDir);
  }
  const result = {
    name: options.name,
    sourceFile,
    format: counts.format,
    total: counts.total,
    passed: counts.passed,
    failed: counts.failed,
    skipped: counts.skipped,
    ...counts.files !== void 0 ? { files: counts.files } : {},
    ...counts.durationMs !== void 0 ? { durationMs: counts.durationMs } : {},
    ...counts.suiteErrors ? { suiteErrors: counts.suiteErrors } : {},
    commit: git2.commit,
    dirty: git2.dirty,
    ...git2.dirtyFiles && git2.dirtyFiles.length > 0 ? { dirtyFiles: git2.dirtyFiles } : {},
    importedAt: options.importedAt ?? (/* @__PURE__ */ new Date()).toISOString(),
    runner: options.run ? "handover test" : "import",
    ...options.run ? {
      command: options.run.command,
      exitCode: options.run.exitCode,
      startedAt: options.run.startedAt,
      runDurationMs: Math.max(0, Math.round(options.run.durationMs))
    } : {},
    ...counts.failures && counts.failures.length > 0 ? { failures: counts.failures.slice(0, MAX_STORED_FAILURES) } : {}
  };
  const resultsDir = path17.join(path17.resolve(options.packageDir), RESULTS_DIRNAME);
  fs14.mkdirSync(resultsDir, { recursive: true });
  const outPath = path17.join(resultsDir, `${options.name}.json`);
  fs14.writeFileSync(outPath, `${JSON.stringify(result, null, 2)}
`, "utf8");
  return { outPath, result };
}
function loadAllResults(packageDir, locale = "es") {
  const resultsDir = path17.join(path17.resolve(packageDir), RESULTS_DIRNAME);
  if (!fs14.existsSync(resultsDir) || !fs14.statSync(resultsDir).isDirectory()) {
    return [];
  }
  const rStrings = getStrings(locale).results;
  const files = fs14.readdirSync(resultsDir, { withFileTypes: true }).filter((e) => e.isFile() && e.name.toLowerCase().endsWith(".json")).map((e) => e.name).sort((a, b) => a < b ? -1 : a > b ? 1 : 0);
  const results = [];
  for (const name of files) {
    const filePath = path17.join(resultsDir, name);
    let raw;
    try {
      raw = JSON.parse(fs14.readFileSync(filePath, "utf8"));
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      throw new ResultsError(rStrings.invalidStoredFile(filePath, msg));
    }
    const parsed = storedTestResultSchema.safeParse(raw);
    if (!parsed.success) {
      const details = parsed.error.issues.map((i) => `${i.path.join(".") || "<root>"}: ${i.message}`).join("; ");
      throw new ResultsError(rStrings.invalidStoredFile(filePath, details));
    }
    results.push(parsed.data);
  }
  return results;
}
function quoteShellArg(arg) {
  if (arg !== "" && !/[\s"'`$&|<>^;()]/.test(arg)) return arg;
  return `"${arg.replace(/"/g, '\\"')}"`;
}
function formatCommandLine(command) {
  if (command.length === 1) return command[0];
  return command.map(quoteShellArg).join(" ");
}
function resolveWindowsExecutable(file, cwd, env = process.env) {
  const exts = (env.PATHEXT ?? ".COM;.EXE;.BAT;.CMD").split(";").filter(Boolean);
  const hasExt = exts.some((e) => file.toLowerCase().endsWith(e.toLowerCase()));
  const hasDir = /[\\/]/.test(file);
  const dirs = hasDir ? [""] : (env.PATH ?? env.Path ?? "").split(";").filter(Boolean);
  const names = hasExt ? [file, ...exts.map((e) => file + e)] : exts.map((e) => file + e);
  for (const dir of dirs) {
    for (const name of names) {
      const candidate = path17.resolve(cwd, dir, name);
      try {
        if (fs14.statSync(candidate).isFile()) return candidate;
      } catch {
      }
    }
  }
  return file;
}
var CMD_META = /([()\][%!^"`<>&|;, *?])/g;
function cmdEscapeMeta(arg, twice) {
  let out = arg.replace(CMD_META, "^$1");
  if (twice) out = out.replace(CMD_META, "^$1");
  return out;
}
function escapeCmdArgument(arg, twice) {
  let out = `${arg}`;
  out = out.replace(/(\\*)"/g, '$1$1\\"');
  out = out.replace(/(\\*)$/, "$1$1");
  out = `"${out}"`;
  return cmdEscapeMeta(out, twice);
}
function buildSpawnPlan(argv, cwd, platform = process.platform, env = process.env) {
  if (platform !== "win32") return { file: argv[0], args: argv.slice(1), verbatim: false };
  const exe = resolveWindowsExecutable(argv[0], cwd, env);
  if (!/\.(cmd|bat)$/i.test(exe)) return { file: exe, args: argv.slice(1), verbatim: false };
  const twice = /node_modules[\\/]\.bin[\\/][^\\/]+\.(cmd|bat)$/i.test(exe);
  const normalized = path17.normalize(exe);
  const line = [cmdEscapeMeta(normalized, false), ...argv.slice(1).map((a) => escapeCmdArgument(a, twice))].join(" ");
  return {
    file: env.ComSpec ?? process.env.ComSpec ?? "cmd.exe",
    args: ["/d", "/s", "/c", `"${line}"`],
    verbatim: true
  };
}
function runCommand(command, cwd) {
  return new Promise((resolve2) => {
    const child = command.length === 1 ? spawn3(command[0], { cwd, shell: true, stdio: "inherit" }) : (() => {
      const plan = buildSpawnPlan(command, cwd);
      return spawn3(plan.file, plan.args, {
        cwd,
        shell: false,
        stdio: "inherit",
        windowsVerbatimArguments: plan.verbatim
      });
    })();
    const untrack = trackProcess(child.pid);
    child.on("error", (error) => {
      untrack();
      resolve2({ exitCode: null, error });
    });
    child.on("close", (code) => {
      untrack();
      resolve2({ exitCode: code });
    });
  });
}
async function runTestCommand(options) {
  const locale = options.locale ?? "es";
  const rStrings = getStrings(locale).results;
  if (!isValidResultName(options.name)) {
    throw new ResultsError(rStrings.invalidSlug(options.name));
  }
  if (options.command.length === 0) throw new ResultsError(rStrings.testCommandRequired);
  if (!options.report) throw new ResultsError(rStrings.testReportRequired);
  const repoDir = path17.resolve(options.repoDir);
  const git2 = readGitInfo2(repoDir, locale, options.packageDir);
  if (git2.dirty && !options.allowDirty) {
    throw new ResultsError(rStrings.testDirtyTree(git2.dirtyFiles ?? []));
  }
  const cwd = path17.resolve(options.cwd ?? repoDir);
  const reportPath = path17.resolve(cwd, options.report);
  const commandLine = formatCommandLine(options.command);
  options.onStart?.(commandLine, cwd);
  if (!GLOB_CHARS.test(options.report)) fs14.mkdirSync(path17.dirname(reportPath), { recursive: true });
  const started = Date.now();
  const startedAt = new Date(started).toISOString();
  const run2 = await runCommand(options.command, cwd);
  if (run2.error) throw new ResultsError(rStrings.testSpawnError(run2.error.message));
  const durationMs = Date.now() - started;
  const found = resolveReportFiles(options.report, cwd);
  const fresh = found.filter((f) => fs14.statSync(f).mtimeMs >= started - 2e3);
  if (fresh.length === 0) throw new ResultsError(rStrings.testReportMissing(reportPath, run2.exitCode, cwd));
  if (fresh.length < found.length) {
    options.onWarn?.(rStrings.testStaleReportsIgnored(found.length - fresh.length, reportPath));
  }
  const after = readGitInfo2(repoDir, locale).commit;
  if (after !== git2.commit) {
    throw new ResultsError(rStrings.testHeadChanged(git2.commit.slice(0, 7), after.slice(0, 7)));
  }
  const { outPath, result } = importTestResults({
    packageDir: options.packageDir,
    name: options.name,
    filePath: reportPath,
    files: fresh,
    repoDir,
    locale,
    git: git2,
    run: { command: commandLine, exitCode: run2.exitCode, startedAt, durationMs }
  });
  return { outPath, result, exitCode: run2.exitCode, commandLine };
}

// src/ui/api/file.ts
import { createHash as createHash2 } from "crypto";
import fs15 from "fs";
import path18 from "path";
var MAX_FILE_BYTES2 = 5 * 1024 * 1024;
var MAX_CONTEXT_LINES = 50;
var ALLOWED_ENV_SUFFIX_RE = /\.(?:example|sample|template)$/i;
var FileApiError = class extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
    this.name = "FileApiError";
  }
  status;
};
function normalizeForCompare(p) {
  const resolved = path18.resolve(p);
  return process.platform === "win32" ? resolved.toLowerCase() : resolved;
}
function isInsideDir(rootDir, candidatePath) {
  const normRoot = normalizeForCompare(rootDir);
  const normCandidate = normalizeForCompare(candidatePath);
  if (normCandidate === normRoot) return true;
  const prefix = normRoot.endsWith(path18.sep) ? normRoot : `${normRoot}${path18.sep}`;
  return normCandidate.startsWith(prefix);
}
function isAbsoluteLike(rawPath) {
  return path18.isAbsolute(rawPath) || rawPath.startsWith("/") || rawPath.startsWith("\\") || /^[A-Za-z]:/.test(rawPath);
}
function isDeniedSecretPath(filePath) {
  const base = path18.basename(filePath.replace(/\\/g, "/")).toLowerCase();
  if (!base) return false;
  if (base === ".env") return true;
  if (base.startsWith(".env.")) return !ALLOWED_ENV_SUFFIX_RE.test(base);
  if (base.endsWith(".pem") || base.endsWith(".key")) return true;
  if (base.startsWith("id_rsa") || base.startsWith("id_ed25519") || base.startsWith("id_ecdsa") || base.startsWith("id_dsa")) {
    return true;
  }
  return false;
}
function resolveRepoFile(repoDir, reqPath, locale) {
  const s2 = getStrings(locale).ui;
  if (!reqPath || reqPath.includes("\0") || isAbsoluteLike(reqPath)) {
    throw new FileApiError(403, s2.pathDenied);
  }
  let realRepo;
  try {
    realRepo = fs15.realpathSync.native(path18.resolve(repoDir));
  } catch {
    throw new FileApiError(404, s2.fileNotFound);
  }
  const candidate = path18.resolve(realRepo, reqPath);
  if (!isInsideDir(realRepo, candidate) || isDeniedSecretPath(reqPath)) {
    throw new FileApiError(403, s2.pathDenied);
  }
  let realTarget;
  try {
    realTarget = fs15.realpathSync.native(candidate);
  } catch (err) {
    const code = err.code;
    if (code === "ENOENT" || code === "ENOTDIR") {
      throw new FileApiError(404, s2.fileNotFound);
    }
    throw new FileApiError(403, s2.pathDenied);
  }
  if (!isInsideDir(realRepo, realTarget) || isDeniedSecretPath(realTarget)) {
    throw new FileApiError(403, s2.pathDenied);
  }
  let stat;
  try {
    stat = fs15.statSync(realTarget);
  } catch {
    throw new FileApiError(404, s2.fileNotFound);
  }
  if (!stat.isFile()) {
    throw new FileApiError(403, s2.pathDenied);
  }
  if (stat.size > MAX_FILE_BYTES2) {
    throw new FileApiError(413, s2.fileTooLarge);
  }
  const relPath = path18.relative(realRepo, realTarget).replace(/\\/g, "/");
  return { realPath: realTarget, relPath };
}
function readRepoFileSnippet(options) {
  const { repoDir, packageDir, reqPath, locale } = options;
  let resolved;
  try {
    resolved = resolveRepoFile(repoDir, reqPath, locale);
  } catch (err) {
    if (err instanceof FileApiError && err.status === 404 && packageDir && path18.resolve(packageDir) !== path18.resolve(repoDir)) {
      resolved = resolveRepoFile(packageDir, reqPath, locale);
    } else {
      throw err;
    }
  }
  const { realPath, relPath } = resolved;
  const context = Math.max(0, Math.min(MAX_CONTEXT_LINES, options.context));
  const raw = fs15.readFileSync(realPath, "utf8");
  const allLines = raw.split(/\r?\n/);
  const totalLines = allLines.length;
  const targetLine = Math.max(1, Math.min(Math.max(1, totalLines), options.line));
  const startLine = Math.max(1, targetLine - context);
  const endLine = Math.min(totalLines, targetLine + context);
  const lines = totalLines === 0 ? [] : allLines.slice(startLine - 1, endLine);
  const targetText = totalLines === 0 ? "" : allLines[targetLine - 1] ?? "";
  const sha256 = createHash2("sha256").update(targetText, "utf8").digest("hex");
  return {
    file: relPath,
    startLine,
    lines,
    sha256
  };
}
function parseFileQuery(searchParams, locale) {
  const s2 = getStrings(locale).ui;
  const reqPath = searchParams.get("path");
  if (!reqPath) {
    throw new FileApiError(400, s2.invalidQuery("path"));
  }
  const lineRaw = searchParams.get("line");
  let line = 1;
  if (lineRaw !== null && lineRaw !== "") {
    if (!/^\d+$/.test(lineRaw) || Number(lineRaw) < 1) {
      throw new FileApiError(400, s2.invalidQuery("line"));
    }
    line = Number(lineRaw);
  }
  const contextRaw = searchParams.get("context");
  let context = 3;
  if (contextRaw !== null && contextRaw !== "") {
    if (!/^\d+$/.test(contextRaw)) {
      throw new FileApiError(400, s2.invalidQuery("context"));
    }
    context = Number(contextRaw);
  }
  return { reqPath, line, context };
}

// src/review.ts
var REVIEW_FILENAME = "review.yaml";
var reviewKindSchema = z10.enum(["answer", "comment", "edit-request"]);
var reviewStatusSchema = z10.enum(["open", "resolved", "dismissed"]);
var reviewTargetSchema = z10.object({
  document: z10.string().nullable(),
  file: z10.string().nullable(),
  line: z10.number().int().min(1).nullable(),
  sha256: z10.string().nullable(),
  lineEnd: z10.number().int().min(1).nullable().optional(),
  quote: z10.string().trim().max(500).nullable().optional(),
  finding: z10.string().regex(/^H-\d{3,}$/).nullable().optional()
}).superRefine((val, ctx) => {
  if (val.lineEnd !== void 0 && val.lineEnd !== null) {
    if (val.line === null) {
      ctx.addIssue({
        code: z10.ZodIssueCode.custom,
        path: ["lineEnd"],
        message: "lineEnd requires line"
      });
    } else if (val.lineEnd < val.line) {
      ctx.addIssue({
        code: z10.ZodIssueCode.custom,
        path: ["lineEnd"],
        message: "lineEnd must be greater than or equal to line"
      });
    }
  }
});
var dueSchema = z10.string().regex(/^(\d{4}-\d{2}-\d{2}|open)$/);
var reviewItemSchema = z10.object({
  id: z10.string().regex(/^R-\d{4,}$/),
  kind: reviewKindSchema,
  status: reviewStatusSchema,
  target: reviewTargetSchema,
  prompt: z10.string().min(1),
  reply: z10.string().nullable(),
  createdAt: z10.string().min(1),
  resolvedAt: z10.string().nullable(),
  resolution: z10.string().nullable(),
  decision: z10.enum(["agent", "person"]).optional(),
  due: dueSchema.optional()
});
var reviewFileSchema = z10.object({
  items: z10.array(reviewItemSchema).default([])
});
var newReviewRequestSchema = z10.object({
  kind: reviewKindSchema,
  target: reviewTargetSchema,
  prompt: z10.string().trim().min(1),
  reply: z10.string().optional(),
  inboxId: z10.string().optional(),
  decision: z10.enum(["agent", "person"]).optional(),
  due: dueSchema.optional()
});
var patchReviewRequestSchema = z10.object({
  status: reviewStatusSchema,
  resolution: z10.string().nullable().optional()
});
var ReviewValidationError = class extends Error {
  constructor(message) {
    super(message);
    this.name = "ReviewValidationError";
  }
};
var ReviewNotFoundError = class extends Error {
  constructor(message) {
    super(message);
    this.name = "ReviewNotFoundError";
  }
};
var ReviewConflictError = class extends Error {
  constructor(message, current, etag) {
    super(message);
    this.current = current;
    this.etag = etag;
    this.name = "ReviewConflictError";
  }
  current;
  etag;
};
function sha256Text(text3) {
  return createHash3("sha256").update(text3, "utf8").digest("hex");
}
function normalizeEtag(header) {
  if (!header) return null;
  let value = header.trim();
  if (!value) return null;
  if (value.startsWith("W/") || value.startsWith("w/")) {
    value = value.slice(2).trim();
  }
  if (value.startsWith('"') && value.endsWith('"') && value.length >= 2) {
    value = value.slice(1, -1);
  }
  return value || null;
}
function reviewFilePath(pkgDir) {
  return path19.join(path19.resolve(pkgDir), REVIEW_FILENAME);
}
function readRawReview(pkgDir) {
  const filePath = reviewFilePath(pkgDir);
  if (!fs16.existsSync(filePath)) {
    return { exists: false, raw: "", etag: sha256Text("") };
  }
  const buf = fs16.readFileSync(filePath);
  return {
    exists: true,
    raw: buf.toString("utf8"),
    etag: createHash3("sha256").update(buf).digest("hex")
  };
}
function parseReviewDoc(raw, locale) {
  const ui = getStrings(locale).ui;
  if (!raw.trim()) {
    const doc2 = YAML11.parseDocument("items:\n");
    return { doc: doc2, items: [] };
  }
  const doc = YAML11.parseDocument(raw);
  if (doc.errors.length > 0) {
    throw new ReviewValidationError(ui.reviewInvalidBody(doc.errors.map((e) => e.message).join("; ")));
  }
  const js = doc.toJS() ?? {};
  const parsed = reviewFileSchema.safeParse(js);
  if (!parsed.success) {
    const details = parsed.error.issues.map((i) => `${i.path.join(".") || "<root>"}: ${i.message}`).join("; ");
    throw new ReviewValidationError(ui.reviewInvalidBody(details));
  }
  return { doc, items: parsed.data.items };
}
function writeDocAtomic(filePath, doc) {
  const dir = path19.dirname(filePath);
  fs16.mkdirSync(dir, { recursive: true });
  const content = doc.toString({ lineWidth: 0 });
  const tmpPath = path19.join(dir, `.review.${process.pid}.${randomBytes2(6).toString("hex")}.tmp`);
  try {
    fs16.writeFileSync(tmpPath, content, "utf8");
    fs16.renameSync(tmpPath, filePath);
  } catch (err) {
    try {
      if (fs16.existsSync(tmpPath)) fs16.unlinkSync(tmpPath);
    } catch {
    }
    throw err;
  }
  return sha256Text(content);
}
function normalizeForQuoteMatch(text3) {
  return text3.replace(/\s+/g, " ").trim();
}
function inlinesToText(inlines) {
  return inlines.map((n) => n.text).join("");
}
function buildRenderedTextIndex(parsed, mapLine) {
  const byLine = /* @__PURE__ */ new Map();
  const allParts = [];
  const pushAt = (rawLine, text3) => {
    const norm = normalizeForQuoteMatch(text3);
    if (!norm) return;
    if (rawLine === void 0 || rawLine < 1) {
      if (!mapLine) allParts.push(norm);
      return;
    }
    if (mapLine) {
      const mapped = mapLine(rawLine);
      if (!mapped || !mapped.line || mapped.line < 1) return;
      allParts.push(norm);
      const list2 = byLine.get(mapped.line);
      if (list2) list2.push(norm);
      else byLine.set(mapped.line, [norm]);
      return;
    }
    allParts.push(norm);
    const list = byLine.get(rawLine);
    if (list) list.push(norm);
    else byLine.set(rawLine, [norm]);
  };
  if (parsed.cover.title) pushAt(void 0, parsed.cover.title);
  if (parsed.cover.subtitle) pushAt(void 0, parsed.cover.subtitle);
  for (const entry2 of parsed.cover.metadata) {
    pushAt(entry2.line, inlinesToText(entry2.inlines));
  }
  for (const block of parsed.blocks) {
    if (block.type === "heading") {
      pushAt(block.line, block.text);
    } else if (block.type === "paragraph" || block.type === "list_item" || block.type === "callout" || block.type === "figure") {
      pushAt(block.line, inlinesToText(block.inlines));
    } else if (block.type === "code_block") {
      pushAt(block.line, block.lines.join(" "));
    } else if (block.type === "table") {
      const cap = block.captionInlines && block.captionInlines.length > 0 ? inlinesToText(block.captionInlines) : block.caption ?? "";
      if (cap) {
        if (block.captionLine && block.captionLine !== block.line) {
          pushAt(block.captionLine, cap);
        }
        pushAt(block.line, cap);
      }
      pushAt(block.line, block.headers.map((c) => inlinesToText(c.inlines)).join(" "));
      for (let rIdx = 0; rIdx < block.rows.length; rIdx++) {
        const rowText = block.rows[rIdx].map((c) => inlinesToText(c.inlines)).join(" ");
        pushAt(block.rowLines?.[rIdx] ?? block.line, rowText);
      }
    }
  }
  return {
    byLine,
    wholeText: normalizeForQuoteMatch(allParts.join(" "))
  };
}
function quoteMatchesIndex(index, needle, startLine, endLine) {
  if (startLine !== null && endLine !== null && endLine >= startLine) {
    const rangeParts = [];
    for (let l = startLine; l <= endLine; l++) {
      const entries = index.byLine.get(l);
      if (entries) rangeParts.push(...entries);
    }
    const rangeText = normalizeForQuoteMatch(rangeParts.join(" "));
    if (rangeText.includes(needle)) return true;
  }
  return index.wholeText.includes(needle);
}
function safeLoad(fn, fallback) {
  try {
    return fn();
  } catch {
    return fallback;
  }
}
function loadPreparedDoc(pkgDir, docType, locale) {
  try {
    const pkg = loadPackage(pkgDir);
    const doc = pkg.documents.find((d) => d.type === docType);
    if (!doc) return null;
    const source = loadDocumentSource(doc.dir, doc.relDir);
    if (!source) return null;
    const findings = pkg.mode === "manifest" ? safeLoad(() => loadFindings(path19.join(pkg.dir, FINDINGS_FILENAME), locale), []) : [];
    const results = pkg.mode === "manifest" ? safeLoad(() => loadAllResults(pkg.dir, locale), []) : [];
    const dependencies = pkg.mode === "manifest" ? safeLoad(() => loadDependenciesData(pkg.dir, locale), null) : null;
    const dependencyNotes = pkg.mode === "manifest" ? safeLoad(() => loadDependenciesNotes(pkg.dir, locale), void 0) : void 0;
    const schema = pkg.mode === "manifest" ? safeLoad(() => loadSchemaData(pkg.dir, locale), null) : null;
    const schemaNotes = pkg.mode === "manifest" ? safeLoad(() => loadSchemaNotes(pkg.dir, locale), void 0) : void 0;
    const api = pkg.mode === "manifest" ? safeLoad(() => loadApiData(pkg.dir, locale), null) : null;
    const apiNotes = pkg.mode === "manifest" ? safeLoad(() => loadApiNotes(pkg.dir, locale), void 0) : void 0;
    const prepared = prepareDocument(pkg, doc, source, {
      findings,
      results,
      dependencies,
      dependencyNotes,
      schema,
      schemaNotes,
      api,
      apiNotes
    });
    return { parsed: prepared.parsed, mapLine: source.mapLine };
  } catch {
    return null;
  }
}
function isReviewItemOutdated(item, pkgDir, locale, repoDir, docCache) {
  const { file, line, lineEnd, sha256, quote, document } = item.target;
  const trimmedQuote = quote?.trim() ?? "";
  const hasQuote = trimmedQuote.length > 0;
  if (!file) return false;
  if (!hasQuote && (line === null || !sha256)) return false;
  if (isDeniedSecretPath(file)) return false;
  const roots = [pkgDir];
  if (repoDir && path19.resolve(repoDir) !== path19.resolve(pkgDir)) {
    roots.push(repoDir);
  }
  let resolvedPath = null;
  for (const root of roots) {
    try {
      resolvedPath = resolveRepoFile(root, file, locale).realPath;
      break;
    } catch {
      continue;
    }
  }
  if (!resolvedPath) return true;
  try {
    const raw = fs16.readFileSync(resolvedPath, "utf8");
    if (hasQuote) {
      const needle = normalizeForQuoteMatch(trimmedQuote);
      const startLine = line;
      const endLine = line !== null ? lineEnd ?? line : null;
      if (!/\.md$/i.test(file)) {
        const lines2 = raw.split(/\r?\n/);
        if (startLine !== null && endLine !== null) {
          const rangeText = normalizeForQuoteMatch(lines2.slice(startLine - 1, endLine).join(" "));
          if (rangeText.includes(needle)) return false;
        }
        return !normalizeForQuoteMatch(raw).includes(needle);
      }
      const rawIndex = buildRenderedTextIndex(parseManual(raw));
      if (quoteMatchesIndex(rawIndex, needle, startLine, endLine)) return false;
      if (document && (raw.includes("{{") || raw.includes("[["))) {
        let preparedEntry;
        if (docCache && docCache.has(document)) {
          preparedEntry = docCache.get(document) ?? null;
        } else {
          preparedEntry = loadPreparedDoc(pkgDir, document, locale);
          docCache?.set(document, preparedEntry);
        }
        if (preparedEntry) {
          const pkgRelFile = path19.relative(pkgDir, resolvedPath).replace(/\\/g, "/");
          const normFile = file.replace(/\\/g, "/").replace(/^\.\//, "");
          const resolvedIndex = buildRenderedTextIndex(preparedEntry.parsed, (l) => {
            const loc = preparedEntry.mapLine(l);
            const locFile = loc.file.replace(/\\/g, "/");
            return locFile === pkgRelFile || locFile === normFile ? loc : null;
          });
          if (quoteMatchesIndex(resolvedIndex, needle, startLine, endLine)) return false;
        }
      }
      return true;
    }
    const lines = raw.split(/\r?\n/);
    if (line === null || !sha256) return false;
    if (line < 1 || line > lines.length) return true;
    const currentHash = sha256Text(lines[line - 1] ?? "");
    return currentHash !== sha256;
  } catch {
    return true;
  }
}
function withOutdatedFlag(items, pkgDir, locale, repoDir) {
  const docCache = /* @__PURE__ */ new Map();
  return items.map((item) => ({
    ...item,
    outdated: isReviewItemOutdated(item, pkgDir, locale, repoDir, docCache)
  }));
}
function readDecisions(pkgDir, locale) {
  const { items } = parseReviewDoc(readRawReview(pkgDir).raw, locale);
  return Object.fromEntries(
    items.flatMap((i) => i.status === "open" && i.decision && i.target.finding ? [[i.target.finding, { by: i.decision, due: i.due }]] : [])
  );
}
function loadReviewFile(pkgDir, locale, repoDir) {
  const { exists, raw, etag } = readRawReview(pkgDir);
  const { items } = parseReviewDoc(raw, locale);
  return {
    items: withOutdatedFlag(items, pkgDir, locale, repoDir),
    etag,
    exists
  };
}
function nextReviewId(items) {
  let max = 0;
  for (const item of items) {
    const match = /^R-(\d+)$/.exec(item.id);
    if (match) {
      const n = Number(match[1]);
      if (Number.isFinite(n) && n > max) max = n;
    }
  }
  return `R-${String(max + 1).padStart(4, "0")}`;
}
function addReviewItem(options) {
  const { pkgDir, request, locale, repoDir } = options;
  const { raw } = readRawReview(pkgDir);
  const { doc, items } = parseReviewDoc(raw, locale);
  const trimmedQuote = request.target.quote?.trim();
  const newItem = {
    id: nextReviewId(items),
    kind: request.kind,
    status: "open",
    target: {
      document: request.target.document,
      file: request.target.file ? request.target.file.replace(/\\/g, "/") : null,
      line: request.target.line,
      sha256: request.target.sha256,
      ...request.target.lineEnd !== void 0 && request.target.lineEnd !== null ? { lineEnd: request.target.lineEnd } : {},
      ...trimmedQuote ? { quote: trimmedQuote } : {},
      ...request.target.finding ? { finding: request.target.finding } : {}
    },
    prompt: request.prompt,
    reply: request.reply !== void 0 ? request.reply : null,
    createdAt: (/* @__PURE__ */ new Date()).toISOString(),
    resolvedAt: null,
    resolution: null,
    ...request.decision ? { decision: request.decision } : {},
    ...request.decision && request.due ? { due: request.due } : {}
  };
  if (request.target.finding) dismissInDoc(doc, items, request.target.finding);
  if (!isMap5(doc.contents)) {
    doc.contents = new YAMLMap2();
  }
  const existingSeq = doc.get("items", true);
  if (!isSeq4(existingSeq)) {
    doc.set("items", new YAMLSeq2());
  } else if (existingSeq.items.length === 0) {
    existingSeq.flow = false;
  }
  doc.addIn(["items"], doc.createNode(newItem));
  const etag = writeDocAtomic(reviewFilePath(pkgDir), doc);
  const itemWithFlag = {
    ...newItem,
    outdated: isReviewItemOutdated(newItem, pkgDir, locale, repoDir)
  };
  return { item: itemWithFlag, etag };
}
function dismissInDoc(doc, items, findingId) {
  let count = 0;
  items.forEach((item, idx) => {
    if (item.status !== "open" || item.target.finding !== findingId) return;
    doc.setIn(["items", idx, "status"], "dismissed");
    count += 1;
  });
  return count;
}
function dismissDecisions(pkgDir, findingId, locale) {
  const { raw } = readRawReview(pkgDir);
  const { doc, items } = parseReviewDoc(raw, locale);
  if (dismissInDoc(doc, items, findingId) > 0) writeDocAtomic(reviewFilePath(pkgDir), doc);
}
function updateReviewItem(options) {
  const { pkgDir, id, status, resolution, expectedEtag, requireEtag, locale, repoDir } = options;
  const ui = getStrings(locale).ui;
  const { raw, etag: currentEtag } = readRawReview(pkgDir);
  const { doc, items } = parseReviewDoc(raw, locale);
  if (requireEtag) {
    const normalized = normalizeEtag(expectedEtag ?? void 0);
    if (!normalized || normalized !== currentEtag) {
      throw new ReviewConflictError(
        ui.reviewConflict,
        withOutdatedFlag(items, pkgDir, locale, repoDir),
        currentEtag
      );
    }
  } else if (expectedEtag !== void 0) {
    const normalized = normalizeEtag(expectedEtag ?? void 0);
    if (normalized !== currentEtag) {
      throw new ReviewConflictError(
        ui.reviewConflict,
        withOutdatedFlag(items, pkgDir, locale, repoDir),
        currentEtag
      );
    }
  }
  const idx = items.findIndex((item) => item.id === id);
  if (idx === -1) {
    throw new ReviewNotFoundError(ui.reviewNotFound(id));
  }
  const resolvedAt = status === "resolved" ? (/* @__PURE__ */ new Date()).toISOString() : status === "open" ? null : items[idx].resolvedAt;
  const nextResolution = resolution !== void 0 ? resolution : items[idx].resolution;
  doc.setIn(["items", idx, "status"], status);
  doc.setIn(["items", idx, "resolvedAt"], resolvedAt);
  if (resolution !== void 0) {
    doc.setIn(["items", idx, "resolution"], nextResolution);
  }
  const etag = writeDocAtomic(reviewFilePath(pkgDir), doc);
  const updated = {
    ...items[idx],
    status,
    resolvedAt,
    resolution: nextResolution
  };
  return {
    item: {
      ...updated,
      outdated: isReviewItemOutdated(updated, pkgDir, locale, repoDir)
    },
    etag
  };
}

// src/plan-blocks.ts
var questionMarker = (question, locale) => `[${locale === "en" ? "to be confirmed" : "por confirmar"}: ${question}]`;
function planTables(name, args, delivery, locale, text3) {
  const part = partOfBlock(name);
  if (!part) return null;
  const channelsOnly = part === "support" && /^(canales|channels)$/i.test(args ?? "");
  if (args && !channelsOnly) return "bad-args";
  const strings = getStrings(locale);
  const b = strings.blocks.plan;
  const l = b.labels;
  const plan = delivery.plan ?? {};
  const internal = delivery.internal === true;
  const words = planWords(locale, internal);
  const ask = (key) => questionMarker(words.questions[key], locale);
  const pair = (caption, rows2) => ({ caption, headers: [...b.pair], rows: rows2 });
  const need = (label, value, key) => [label, value ? text3(value) : ask(key)];
  const may = (label, value) => value ? [[label, text3(value)]] : [];
  switch (part) {
    case "destination": {
      const d = plan.destination;
      if (!d || d === "unknown") return [pair(b.destination, [[l.destination, ask("destination.type")]])];
      const hosted = HOSTED.includes(d.type);
      return [
        pair(b.destination, [
          [l.destination, words.destinations[d.type]],
          ...d.type === "cloud" ? [need(l.service, d.service, "destination.service")] : may(l.service, d.service),
          ...may(l.system, d.system),
          ...hosted ? [need(l.domain, d.domain, "destination.domain")] : may(l.domain, d.domain),
          ...may(l.https, d.https),
          ...hosted ? [need(l.operator, d.operator, "destination.operator")] : may(l.operator, d.operator),
          ...may(l.distribution, d.distribution)
        ])
      ];
    }
    case "temporary": {
      const t = plan.temporary;
      if (t === "none") return [pair(b.temporary, [[b.temporary, b.noTemporary]])];
      if (!t || t === "unknown") return [pair(b.temporary, [[b.temporary, internal ? strings.plan.internal.notApplicable : ask("temporary")]])];
      const env = temporaryEnvironment(delivery.environments);
      return [
        pair(b.temporary, [
          ...may(l.platform, t.platform),
          need(l.url, env?.url, "temporary.url"),
          need(l.until, t.until, "temporary.until"),
          [l.moveData, t.moveData ? b.moveData[t.moveData] : ask("temporary.moveData")]
        ])
      ];
    }
    case "handover":
      return [pair(b.scope, [[l.scope, plan.handover && plan.handover !== "unknown" ? strings.plan.scopes[plan.handover] : internal ? strings.plan.internal.notApplicable : ask("handover")]])];
    case "accounts": {
      const a = plan.accounts;
      const rows2 = a === "none" ? [[b.noAccounts, "\u2014", "\u2014"]] : !a || a === "unknown" || a.length === 0 ? [[ask("accounts"), "\u2014", "\u2014"]] : a.map((r) => [text3(r.service), r.owner ? text3(r.owner) : ask("accounts.owner"), r.payer ? text3(r.payer) : ask("accounts.payer")]);
      return [{ caption: b.accounts, headers: [...b.accountHeaders], rows: rows2 }];
    }
    case "support": {
      const s2 = plan.support && plan.support !== "unknown" ? plan.support : {};
      const c = supportContact(delivery.contacts);
      const reach = c && (c.email || c.phone) ? [c.name, c.email, c.phone].filter(Boolean).join(", ") : void 0;
      const extra = (label, value, key) => internal ? may(label, value) : [need(label, value, key)];
      const channels = [need(l.contact, reach, "support.contact"), ...extra(l.hours, s2.hours, "support.hours"), ...extra(l.response, s2.response, "support.response")];
      if (channelsOnly) return [pair(b.channels, channels)];
      return [
        pair(internal ? strings.plan.internal.supportCaption : b.support, [
          ...extra(l.duration, s2.duration, "support.duration"),
          ...extra(l.start, s2.start, "support.start"),
          ...extra(l.covered, s2.covered, "support.covered"),
          ...extra(l.excluded, s2.excluded, "support.excluded"),
          ...channels
        ])
      ];
    }
    case "acceptance": {
      const a = plan.acceptance && plan.acceptance !== "unknown" ? plan.acceptance : {};
      const rep = delivery.client.representative;
      return [
        pair(b.where, [need(l.where, a.where, "acceptance.where"), need(l.from, a.from, "acceptance.from"), ...may(l.to, a.to)]),
        {
          caption: b.testers,
          headers: [...b.testerHeaders],
          rows: [
            ...rep ? [[b.coordination, text3(rep.name), rep.role ? text3(rep.role) : "\u2014"]] : [],
            ...a.testers?.length ? a.testers.map((t) => [b.tester, text3(t.name), t.role ? text3(t.role) : "\u2014"]) : [[b.tester, ask("acceptance.testers"), "\u2014"]],
            [b.support_, text3(delivery.provider.name), b.supportRole]
          ]
        }
      ];
    }
  }
}

// src/diagrams/er.ts
var ER_MAX_TABLES = 25;
var ER_PACK_TABLES = 12;
var ER_SPLIT_TABLES = 12;
function slug(text3) {
  const s2 = text3.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  return s2 || "grupo";
}
function entityName(table, multiSchema) {
  const raw = multiSchema ? `${table.schema}_${table.name}` : table.name;
  const clean2 = raw.replace(/[^A-Za-z0-9_]/g, "_");
  return /^[0-9]/.test(clean2) ? `t_${clean2}` : clean2;
}
var TYPE_ALIASES = {
  "character varying": "varchar",
  varchar: "varchar",
  character: "char",
  char: "char",
  bpchar: "char",
  "timestamp with time zone": "timestamptz",
  timestamptz: "timestamptz",
  "timestamp without time zone": "timestamp",
  "time with time zone": "timetz",
  "time without time zone": "time",
  "double precision": "float8",
  real: "float4",
  integer: "int",
  int4: "int",
  smallint: "smallint",
  int2: "smallint",
  int8: "bigint",
  boolean: "bool",
  decimal: "numeric",
  array: "array",
  "user-defined": "enum"
};
function attrType(type) {
  let rest = type.trim().toLowerCase();
  let arrays = "";
  const arr2 = /((?:\[\d*\])+)$/.exec(rest);
  if (arr2) {
    arrays = "[]".repeat(arr2[1].split("[").length - 1);
    rest = rest.slice(0, arr2.index).trim();
  }
  const m = /^([^(]*)\(([^)]*)\)(.*)$/.exec(rest);
  const head = (m ? m[1] : rest).trim();
  const args = (m?.[2] ?? "").replace(/\s+/g, "");
  const tail = (m?.[3] ?? "").trim();
  const full = tail ? `${head} ${tail}` : head;
  const alias = TYPE_ALIASES[full] ?? TYPE_ALIASES[head];
  const root = (alias ?? full).replace(/\s+/g, "_").replace(/[^a-z0-9_]/g, "") || "text";
  const keepArgs = /^(varchar|char|numeric)$/.test(root) && /^\d+(,\d+)?$/.test(args);
  return `${root}${keepArgs ? `(${args})` : ""}${arrays}`;
}
function keyColumns(table) {
  const keys = /* @__PURE__ */ new Map();
  const add = (col, k) => {
    const set = keys.get(col) ?? /* @__PURE__ */ new Set();
    set.add(k);
    keys.set(col, set);
  };
  for (const c of table.constraints) {
    if (c.kind === "primary") c.columns.forEach((col) => add(col, "PK"));
    if (c.kind === "foreign") c.columns.forEach((col) => add(col, "FK"));
  }
  return keys;
}
function relationsAmong(tables, all) {
  const inSet = new Set(tables.map(qualifiedTableName));
  const out = [];
  for (const child of tables) {
    for (const k of child.constraints) {
      if (k.kind !== "foreign" || !k.references) continue;
      const parent = resolveSchemaTable(all, k.references.table).table;
      if (!parent || !inSet.has(qualifiedTableName(parent))) continue;
      if (qualifiedTableName(parent) === qualifiedTableName(child)) continue;
      out.push([child, parent]);
    }
  }
  return out;
}
function buildErSource(tables, all) {
  const multi = hasMultipleSchemas({ tables: all });
  const inSet = new Set(tables.map(qualifiedTableName));
  const lines = ["erDiagram"];
  const sorted = [...tables].sort((a, b) => qualifiedTableName(a).localeCompare(qualifiedTableName(b)));
  for (const t of sorted) {
    const keys = keyColumns(t);
    const name = entityName(t, multi);
    const attrs = t.columns.filter((c) => keys.has(c.name));
    if (attrs.length === 0) {
      lines.push(`  ${name} {`, "  }");
      continue;
    }
    lines.push(`  ${name} {`);
    for (const c of attrs) {
      const k = [...keys.get(c.name) ?? []].sort().join(", ");
      lines.push(`    ${attrType(c.type)} ${c.name.replace(/[^A-Za-z0-9_]/g, "_")} ${k}`);
    }
    lines.push("  }");
  }
  for (const child of sorted) {
    for (const k of child.constraints) {
      if (k.kind !== "foreign" || !k.references) continue;
      const parent = resolveSchemaTable(all, k.references.table).table;
      if (!parent || !inSet.has(qualifiedTableName(parent))) continue;
      const nullable = k.columns.some((col) => child.columns.find((c) => c.name === col)?.nullable);
      const left = nullable ? "|o" : "||";
      const label = k.columns.join(", ").replace(/"/g, "'");
      lines.push(
        `  ${entityName(parent, multi)} ${left}--o{ ${entityName(child, multi)} : "${label}"`
      );
    }
  }
  return `${lines.join("\n")}
`;
}
function diagramFor(relPath, title, tables, all) {
  const related = /* @__PURE__ */ new Set();
  for (const [child, parent] of relationsAmong(tables, all)) {
    related.add(qualifiedTableName(child));
    related.add(qualifiedTableName(parent));
  }
  const drawn = tables.filter((t) => related.has(qualifiedTableName(t)));
  const unrelated = tables.filter((t) => !related.has(qualifiedTableName(t))).map((t) => displayName2(t, all)).sort();
  if (drawn.length === 0) return { unrelated };
  return { relPath, title, source: buildErSource(drawn, all), unrelated };
}
function displayName2(t, all) {
  return hasMultipleSchemas({ tables: all }) ? qualifiedTableName(t) : t.name;
}
function connectedComponents(all) {
  const byName = new Map(all.map((t) => [qualifiedTableName(t), t]));
  const adj = new Map(all.map((t) => [qualifiedTableName(t), /* @__PURE__ */ new Set()]));
  for (const [child, parent] of relationsAmong(all, all)) {
    adj.get(qualifiedTableName(child)).add(qualifiedTableName(parent));
    adj.get(qualifiedTableName(parent)).add(qualifiedTableName(child));
  }
  const seen = /* @__PURE__ */ new Set();
  const components = [];
  const isolated = [];
  const names = [...byName.keys()].sort();
  for (const start of names) {
    if (seen.has(start)) continue;
    const members = [];
    const queue = [start];
    seen.add(start);
    while (queue.length > 0) {
      const cur = queue.shift();
      members.push(cur);
      for (const n of [...adj.get(cur)].sort()) {
        if (!seen.has(n)) {
          seen.add(n);
          queue.push(n);
        }
      }
    }
    if (members.length === 1) {
      isolated.push(byName.get(members[0]));
      continue;
    }
    const hubName = [...members].sort(
      (a, b) => adj.get(b).size - adj.get(a).size || a.localeCompare(b)
    )[0];
    const ordered = [];
    const visited = /* @__PURE__ */ new Set([hubName]);
    const q = [hubName];
    while (q.length > 0) {
      const cur = q.shift();
      ordered.push(cur);
      for (const n of [...adj.get(cur)].sort()) {
        if (!visited.has(n)) {
          visited.add(n);
          q.push(n);
        }
      }
    }
    components.push({ tables: ordered.map((n) => byName.get(n)), hub: byName.get(hubName) });
  }
  components.sort((a, b) => b.tables.length - a.tables.length || qualifiedTableName(a.hub).localeCompare(qualifiedTableName(b.hub)));
  return { components, isolated };
}
function autoGroups(all) {
  const { components, isolated } = connectedComponents(all);
  const pieces = [];
  for (const c of components) {
    const hub = displayName2(c.hub, all);
    if (c.tables.length <= ER_SPLIT_TABLES) {
      pieces.push({ title: hub, tables: c.tables });
      continue;
    }
    const parts = Math.ceil(c.tables.length / ER_SPLIT_TABLES);
    const size = Math.ceil(c.tables.length / parts);
    for (let i = 0; i < parts; i++) {
      pieces.push({ title: `${hub} (${i + 1})`, tables: c.tables.slice(i * size, (i + 1) * size) });
    }
  }
  const groups = [];
  for (const p of pieces) {
    const bin = p.tables.length >= ER_PACK_TABLES ? void 0 : groups.find((g) => g.tables.length < ER_PACK_TABLES && g.tables.length + p.tables.length <= ER_PACK_TABLES);
    if (bin) {
      bin.tables.push(...p.tables);
      bin.titles.push(p.title);
    } else {
      groups.push({ title: p.title, tables: [...p.tables], titles: [p.title] });
    }
  }
  return {
    groups: groups.map((g) => ({
      title: g.titles.length <= 3 ? g.titles.join(", ") : `${g.titles.slice(0, 3).join(", ")}\u2026`,
      tables: g.tables
    })),
    isolated
  };
}
function planErDiagrams(data, notes) {
  if (data.tables.length === 0) return { diagrams: [] };
  const rel = (name) => `${DIAGRAM_DIRNAME}/er-${name}.mmd`;
  if (data.tables.length <= ER_MAX_TABLES) {
    const d = diagramFor(rel("completo"), null, data.tables, data.tables);
    if ("source" in d) return { diagrams: [d] };
    return { diagrams: [], unrelated: d.unrelated };
  }
  const diagrams = [];
  const used = /* @__PURE__ */ new Set();
  const taken = /* @__PURE__ */ new Set();
  const add = (title, tables) => {
    let name = slug(title);
    while (used.has(name)) name += "-2";
    used.add(name);
    const d = diagramFor(rel(name), title, tables, data.tables);
    if ("source" in d) {
      diagrams.push(d);
      return d.unrelated;
    }
    used.delete(name);
    return d.unrelated;
  };
  for (const g of notes.groups) {
    const tables = [];
    for (const ref of g.tables) {
      const t = resolveSchemaTable(data.tables, ref).table;
      if (t && !tables.includes(t)) tables.push(t);
    }
    if (tables.length === 0) continue;
    tables.forEach((t) => taken.add(qualifiedTableName(t)));
    add(g.title, tables);
  }
  if (taken.size > 0) return { diagrams };
  const auto = autoGroups(data.tables);
  for (const g of auto.groups) add(g.title, g.tables);
  return {
    diagrams,
    autoGrouped: { tables: data.tables.length, groups: diagrams.length },
    unrelated: auto.isolated.map((t) => displayName2(t, data.tables)).sort()
  };
}

// src/diagrams/flow/document.ts
import fs17 from "fs";
import path20 from "path";

// src/diagrams/flow/schema.ts
import YAML12 from "yaml";
import { z as z11 } from "zod";

// src/diagrams/flow/strings.ts
var es2 = {
  image: { screen: "Pantalla", end: "Fin", result: "Resultado", role: "Rol", goal: "Objetivo" },
  table: {
    caption: (title) => `Pasos: ${title}`,
    headers: { n: "N.\xBA", who: "Qui\xE9n", what: "Qu\xE9 hace", screen: "Pantalla", section: "Apartado" },
    goTo: (n, back) => back ? `vuelve al paso ${n}` : `sigue en el paso ${n}`,
    ends: (text3) => `termina: ${text3}`,
    result: (text3) => `Resultado: ${text3}`,
    otherDocument: (code, number) => `${code}, apartado ${number}`
  },
  errors: {
    heading: (file) => `El flujo "${file}" no es v\xE1lido:`,
    yaml: (detail) => `YAML mal escrito: ${detail}`,
    root: () => "archivo",
    kind: () => 'tipo debe ser "roles" o "recorrido"',
    step: (n) => `paso ${n}`,
    missing: () => "falta este dato",
    type: (expected) => `debe ser ${expected}`,
    atLeast: (n, unit) => `como m\xEDnimo ${n} ${unit}`,
    atMost: (n, unit) => `como m\xE1ximo ${n} ${unit}`,
    unknownKey: (keys) => `clave no reconocida: ${keys}`,
    units: { items: "elementos", chars: "caracteres" },
    types: { string: "texto", number: "un n\xFAmero", array: "una lista", object: "un bloque con claves", int: "un n\xFAmero entero" },
    range: () => "fuera del rango permitido",
    duplicateRole: (role) => `el rol "${role}" est\xE1 repetido`,
    unknownRole: (role, roles) => `el rol "${role}" no est\xE1 en "roles" (${roles})`,
    unusedRole: (role) => `el rol "${role}" no hace ning\xFAn paso: qu\xEDtelo o agregue su paso`,
    goOut: (n, max) => `"ir: ${n}" no existe: los pasos van de 1 a ${max}`,
    goSelf: () => "una respuesta no puede volver al mismo paso",
    goOrEnd: () => 'cada respuesta necesita "ir" (n\xFAmero de paso) o "fin" (texto), solo uno de los dos',
    unreachable: (n) => `ning\xFAn camino llega al paso ${n}`,
    boxOut: () => "el recuadro se sale de la imagen (x + ancho e y + alto no pueden pasar de 100)",
    captureOutside: (p) => `la captura "${p}" debe estar en la carpeta assets/ del documento`,
    captureMissing: (p) => `no existe la captura "${p}" (t\xF3mela con handover recapture)`,
    captureNotImage: (p) => `la captura "${p}" no es una imagen PNG o JPEG`,
    markOutsideCrop: () => 'el lugar marcado queda fuera del "recorte"',
    outsidePackage: (p) => `el flujo "${p}" est\xE1 fuera del paquete de entrega`,
    sectionMissing: (anchor2, doc) => `"seccion: ${anchor2}" no existe: ning\xFAn t\xEDtulo de ${doc} tiene el ancla {#${anchor2}}`,
    tooTall: (detail) => `no cabe en la p\xE1gina con letra legible (${detail}): divida el flujo en dos o acorte los textos`
  }
};
var en2 = {
  image: { screen: "Screen", end: "End", result: "Result", role: "Role", goal: "Goal" },
  table: {
    caption: (title) => `Steps: ${title}`,
    headers: { n: "No.", who: "Who", what: "What they do", screen: "Screen", section: "Section" },
    goTo: (n, back) => back ? `back to step ${n}` : `continues at step ${n}`,
    ends: (text3) => `ends: ${text3}`,
    result: (text3) => `Result: ${text3}`,
    otherDocument: (code, number) => `${code}, section ${number}`
  },
  errors: {
    heading: (file) => `Flow "${file}" is not valid:`,
    yaml: (detail) => `malformed YAML: ${detail}`,
    root: () => "file",
    kind: () => 'tipo must be "roles" or "recorrido"',
    step: (n) => `step ${n}`,
    missing: () => "this value is missing",
    type: (expected) => `must be ${expected}`,
    atLeast: (n, unit) => `at least ${n} ${unit}`,
    atMost: (n, unit) => `at most ${n} ${unit}`,
    unknownKey: (keys) => `unknown key: ${keys}`,
    units: { items: "items", chars: "characters" },
    types: { string: "text", number: "a number", array: "a list", object: "a block with keys", int: "a whole number" },
    range: () => "out of the allowed range",
    duplicateRole: (role) => `role "${role}" is repeated`,
    unknownRole: (role, roles) => `role "${role}" is not listed in "roles" (${roles})`,
    unusedRole: (role) => `role "${role}" has no step: remove it or add its step`,
    goOut: (n, max) => `"ir: ${n}" does not exist: steps go from 1 to ${max}`,
    goSelf: () => "an answer cannot go back to its own step",
    goOrEnd: () => 'each answer needs "ir" (step number) or "fin" (text), exactly one of them',
    unreachable: (n) => `no path reaches step ${n}`,
    boxOut: () => "the box leaves the image (x + ancho and y + alto cannot exceed 100)",
    captureOutside: (p) => `screenshot "${p}" must be inside the assets/ folder of the document`,
    captureMissing: (p) => `screenshot "${p}" does not exist (take it with handover recapture)`,
    captureNotImage: (p) => `screenshot "${p}" is not a PNG or JPEG image`,
    markOutsideCrop: () => 'the marked place falls outside "recorte"',
    outsidePackage: (p) => `flow "${p}" is outside the delivery package`,
    sectionMissing: (anchor2, doc) => `"seccion: ${anchor2}" does not exist: no heading of ${doc} has the anchor {#${anchor2}}`,
    tooTall: (detail) => `it does not fit the page with legible text (${detail}): split the flow in two or shorten the texts`
  }
};
function flowStrings(locale) {
  return locale === "en" ? en2 : es2;
}

// src/diagrams/flow/schema.ts
var FLOW_LIMITS = { roles: [2, 5], rolesSteps: [3, 8], screenSteps: [3, 6] };
var FlowError = class extends Error {
  constructor(problems) {
    super(problems.join("\n"));
    this.problems = problems;
    this.name = "FlowError";
  }
  problems;
};
var text2 = (max) => z11.string().trim().min(1).max(max);
var percent = z11.number().min(0).max(100);
var box = z11.object({ x: percent, y: percent, ancho: z11.number().gt(0).max(100), alto: z11.number().gt(0).max(100) }).strict();
var anchor = z11.string().trim().min(1).max(80);
var rolesSchema = z11.object({
  tipo: z11.literal("roles"),
  titulo: text2(90),
  roles: z11.array(text2(30)).min(FLOW_LIMITS.roles[0]).max(FLOW_LIMITS.roles[1]),
  pasos: z11.array(
    z11.object({
      rol: text2(30),
      accion: text2(80),
      pantalla: text2(50).optional(),
      seccion: anchor.optional(),
      pregunta: z11.object({
        texto: text2(60),
        respuestas: z11.array(z11.object({ texto: text2(40), ir: z11.number().int().optional(), fin: text2(60).optional() }).strict()).min(2).max(2)
      }).strict().optional()
    }).strict()
  ).min(FLOW_LIMITS.rolesSteps[0]).max(FLOW_LIMITS.rolesSteps[1]),
  fin: text2(60).optional()
}).strict();
var screensSchema = z11.object({
  tipo: z11.literal("recorrido"),
  titulo: text2(90),
  rol: text2(30),
  objetivo: text2(120),
  pasos: z11.array(
    z11.object({
      captura: text2(260),
      pantalla: text2(50),
      accion: text2(90),
      seccion: anchor.optional(),
      recorte: box.optional(),
      marca: box.optional()
    }).strict()
  ).min(FLOW_LIMITS.screenSteps[0]).max(FLOW_LIMITS.screenSteps[1]),
  resultado: text2(200)
}).strict();
function fieldPath(parts, s2) {
  const out = [];
  for (let i = 0; i < parts.length; i++) {
    if (parts[i] === "pasos" && typeof parts[i + 1] === "number") {
      out.push(s2.errors.step(parts[i + 1] + 1));
      i++;
    } else if (typeof parts[i] === "number") {
      out.push(`#${parts[i] + 1}`);
    } else out.push(String(parts[i]));
  }
  return out.join(", ") || s2.errors.root();
}
function valueAt(raw, parts) {
  return parts.reduce((v, k) => v && typeof v === "object" ? v[k] : void 0, raw);
}
function describe(issue, raw, s2) {
  const e = s2.errors;
  let message;
  if (issue.code === "invalid_type") {
    message = valueAt(raw, issue.path) === void 0 ? e.missing() : e.type(e.types[issue.expected] ?? issue.expected);
  } else if (issue.code === "too_small" || issue.code === "too_big") {
    if (issue.origin === "array" || issue.origin === "string") {
      const unit = issue.origin === "array" ? e.units.items : e.units.chars;
      message = issue.code === "too_small" ? e.atLeast(Number(issue.minimum), unit) : e.atMost(Number(issue.maximum), unit);
    } else message = e.range();
  } else if (issue.code === "unrecognized_keys") {
    message = e.unknownKey(issue.keys.join(", "));
  } else message = issue.message;
  return `  - ${fieldPath(issue.path, s2)}: ${message}`;
}
function checkRoles(flow, s2) {
  const e = s2.errors;
  const out = [];
  const at = (parts, message) => out.push(`  - ${fieldPath(parts, s2)}: ${message}`);
  flow.roles.forEach((role, i) => {
    if (flow.roles.indexOf(role) !== i) at(["roles", i], e.duplicateRole(role));
    else if (!flow.pasos.some((p) => p.rol === role)) at(["roles", i], e.unusedRole(role));
  });
  const n = flow.pasos.length;
  flow.pasos.forEach((step, i) => {
    if (!flow.roles.includes(step.rol)) at(["pasos", i, "rol"], e.unknownRole(step.rol, flow.roles.join(", ")));
    step.pregunta?.respuestas.forEach((answer, a) => {
      const where = ["pasos", i, "pregunta", "respuestas", a];
      if (answer.ir === void 0 === (answer.fin === void 0)) at(where, e.goOrEnd());
      else if (answer.ir !== void 0 && (answer.ir < 1 || answer.ir > n)) at(where, e.goOut(answer.ir, n));
      else if (answer.ir === i + 1) at(where, e.goSelf());
    });
  });
  if (out.length > 0) return out;
  const seen = /* @__PURE__ */ new Set([0]);
  const queue = [0];
  while (queue.length > 0) {
    const i = queue.shift();
    for (const next of nextSteps(flow, i)) {
      if (!seen.has(next)) {
        seen.add(next);
        queue.push(next);
      }
    }
  }
  for (let i = 0; i < n; i++) if (!seen.has(i)) at(["pasos", i], e.unreachable(i + 1));
  return out;
}
function nextSteps(flow, i) {
  const q = flow.pasos[i].pregunta;
  if (q) return q.respuestas.flatMap((a) => a.ir === void 0 ? [] : [a.ir - 1]);
  return i + 1 < flow.pasos.length ? [i + 1] : [];
}
function checkScreens(flow, s2) {
  const out = [];
  flow.pasos.forEach((step, i) => {
    for (const key of ["recorte", "marca"]) {
      const b = step[key];
      if (b && (b.x + b.ancho > 100.001 || b.y + b.alto > 100.001)) {
        out.push(`  - ${fieldPath(["pasos", i, key], s2)}: ${s2.errors.boxOut()}`);
      }
    }
  });
  return out;
}
function parseFlow(source, locale) {
  const s2 = flowStrings(locale);
  let raw;
  try {
    raw = YAML12.parse(source.replace(/^\uFEFF/, ""));
  } catch (err) {
    throw new FlowError([`  - ${s2.errors.yaml(err.message.split("\n")[0])}`]);
  }
  const tipo = raw && typeof raw === "object" ? raw.tipo : void 0;
  if (tipo !== "roles" && tipo !== "recorrido") throw new FlowError([`  - ${s2.errors.kind()}`]);
  const parsed = (tipo === "roles" ? rolesSchema : screensSchema).safeParse(raw);
  if (!parsed.success) throw new FlowError(parsed.error.issues.map((issue) => describe(issue, raw, s2)));
  const flow = parsed.data;
  const problems = flow.tipo === "roles" ? checkRoles(flow, s2) : checkScreens(flow, s2);
  if (problems.length > 0) throw new FlowError(problems);
  return flow;
}

// src/diagrams/flow/document.ts
function isFlowSource(filePath) {
  return diagramKind(filePath) === "flow";
}
function flowFigures(docDir, parsed) {
  return parsed.blocks.flatMap(
    (block) => block.type !== "figure" ? [] : block.images.filter((img) => isFlowSource(img.path)).map((img) => ({ source: resolveFigureSourcePath(docDir, img.path), path: img.path, caption: block.caption, line: block.line }))
  );
}
function completenessSources(pkgDir, docDir, markdownFiles, parsed) {
  return [...markdownFiles.map((f) => path20.resolve(pkgDir, f)), ...flowFigures(docDir, parsed).map((f) => f.source)];
}
function flowInputs(docDir, parsed) {
  const out = /* @__PURE__ */ new Set();
  for (const figure of flowFigures(docDir, parsed)) {
    for (const capture of flowCaptures(figure.source)) {
      out.add(capture);
      out.add(`${capture}.mark.json`);
    }
  }
  return [...out];
}
function resolveFlowArg(docDir, arg) {
  return path20.resolve(docDir, /[\\/]/.test(arg) ? arg : path20.join("diagramas", arg));
}
function sectionTarget(flowSource, seccion) {
  const hash = seccion.indexOf("#");
  if (hash > 0) return { docKey: seccion.slice(0, hash), anchor: seccion.slice(hash + 1) };
  return { docKey: path20.basename(flowOwnerDir(flowSource)), anchor: seccion.replace(/^#/, "") };
}
function flowTable(spec, flowSource, locale, section) {
  const s2 = flowStrings(locale).table;
  const missing = [];
  const sectionText = (seccion) => {
    if (!seccion) return "";
    const target = sectionTarget(flowSource, seccion);
    const found = section(target);
    if (found.ok) return found.text;
    missing.push(target);
    return "";
  };
  const rows2 = spec.tipo === "roles" ? spec.pasos.map((step, i) => {
    let what = step.accion;
    if (step.pregunta) {
      const answers = step.pregunta.respuestas.map(
        (a) => `${a.texto}: ${a.ir === void 0 ? s2.ends(a.fin) : s2.goTo(a.ir, a.ir <= i)}.`
      );
      what += `
${step.pregunta.texto} ${answers.join(" ")}`;
    } else if (nextSteps(spec, i).length === 0 && spec.fin) what += `
${s2.ends(spec.fin)}`;
    return [String(i + 1), step.rol, what, step.pantalla ?? "", sectionText(step.seccion)];
  }) : spec.pasos.map((step, i) => [String(i + 1), spec.rol, step.accion, step.pantalla, sectionText(step.seccion)]);
  const headers = [s2.headers.n, s2.headers.who, s2.headers.what, s2.headers.screen, s2.headers.section];
  const keep = headers.map((_, c) => c < 3 || rows2.some((row) => row[c] !== ""));
  return {
    caption: s2.caption(spec.titulo),
    headers: headers.filter((_, c) => keep[c]),
    rows: rows2.map((row) => row.filter((_, c) => keep[c])),
    result: spec.tipo === "recorrido" ? s2.result(spec.resultado) : null,
    missing
  };
}
function missingSections(flowSource, locale, section) {
  let spec;
  try {
    spec = parseFlow(fs17.readFileSync(flowSource, "utf8"), locale);
  } catch {
    return [];
  }
  return spec.pasos.flatMap((step) => {
    if (!step.seccion) return [];
    const target = sectionTarget(flowSource, step.seccion);
    return section(target).ok ? [] : [target];
  });
}
function countFlowSteps(flowSource, locale) {
  try {
    return parseFlow(fs17.readFileSync(flowSource, "utf8"), locale).pasos.length;
  } catch {
    return null;
  }
}
function sectionBlocks(blocks, index) {
  let start = index;
  while (start >= 0 && blocks[start].type !== "heading") start--;
  const level = start >= 0 ? blocks[start].level : 1;
  let end = index + 1;
  while (end < blocks.length) {
    const block = blocks[end];
    if (block.type === "heading" && block.level <= level) break;
    end++;
  }
  return blocks.slice(Math.max(0, start), end);
}

// src/document.ts
var NUMBERED_MD_RE = /^\d+[-_].*\.md$/i;
var SINGLE_DOC_FALLBACKS = ["index.md", "manual.md"];
function listDocumentMarkdownFiles(docDir) {
  if (!fs18.existsSync(docDir) || !fs18.statSync(docDir).isDirectory()) {
    return [];
  }
  const fileNames = fs18.readdirSync(docDir, { withFileTypes: true }).filter((entry2) => entry2.isFile()).map((entry2) => entry2.name);
  const numbered = fileNames.filter((name) => NUMBERED_MD_RE.test(name)).sort((a, b) => a < b ? -1 : a > b ? 1 : 0);
  if (numbered.length > 0) {
    return numbered;
  }
  for (const fallback of SINGLE_DOC_FALLBACKS) {
    if (fileNames.includes(fallback)) {
      return [fallback];
    }
  }
  return [];
}
function loadDocumentSource(docDir, relDir) {
  const names = listDocumentMarkdownFiles(docDir);
  if (names.length === 0) {
    return null;
  }
  const normRelDir = relDir.replace(/\\/g, "/").replace(/\/+$/, "");
  const files = [];
  const allLines = [];
  const sourceMap = [];
  for (let fIdx = 0; fIdx < names.length; fIdx++) {
    const name = names[fIdx];
    const relFile = `${normRelDir}/${name}`;
    files.push(relFile);
    const raw = fs18.readFileSync(path21.join(docDir, name), "utf8");
    const normalized = raw.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
    const fileLines = normalized.split("\n");
    if (fIdx > 0) {
      allLines.push("");
      sourceMap.push({ file: relFile, line: 1 });
    }
    for (let lIdx = 0; lIdx < fileLines.length; lIdx++) {
      allLines.push(fileLines[lIdx]);
      sourceMap.push({ file: relFile, line: lIdx + 1 });
    }
  }
  return {
    markdown: allLines.join("\n"),
    files,
    sourceMap,
    mapLine: (line) => {
      if (line === void 0) {
        return { file: files[0] };
      }
      const mapped = sourceMap[line - 1];
      if (mapped) {
        return mapped;
      }
      return { file: files[0], line };
    }
  };
}
var REF_HEADING_NUM_RE = /^(\d+(?:\.\d+)*)\.?\s/;
function buildSectionResolver(pkg, doc, ast) {
  const own = path21.basename(doc.dir);
  const headings = (parsed, anchor2) => {
    const found = parsed.blocks.find((b) => b.type === "heading" && b.anchor === anchor2);
    if (!found || found.type !== "heading") return null;
    const m = REF_HEADING_NUM_RE.exec(found.text.trim());
    return { number: m ? m[1] : "", title: found.text.trim() };
  };
  return ({ docKey, anchor: anchor2 }) => {
    const missing = { ok: false, docKey, anchor: anchor2 };
    if (docKey === own || docKey === doc.type) {
      const found2 = headings(ast(), anchor2);
      return found2 ? { ok: true, text: found2.number || found2.title } : missing;
    }
    const other2 = pkg.documents.find((d) => d.type === docKey);
    if (!other2) return { ok: true, text: "" };
    const source = loadDocumentSource(other2.dir, other2.relDir);
    const found = source ? headings(parseManual(source.markdown), anchor2) : null;
    if (!found) return missing;
    const name = other2.code || other2.title;
    return { ok: true, text: found.number ? flowStrings(pkg.config.locale).table.otherDocument(name, found.number) : `${name}, ${found.title}` };
  };
}
function buildRefResolver(pkg) {
  const cache = /* @__PURE__ */ new Map();
  const anchorsOf = (doc) => {
    if (cache.has(doc.type)) return cache.get(doc.type);
    const src = loadDocumentSource(doc.dir, doc.relDir);
    let result = null;
    if (src) {
      result = /* @__PURE__ */ new Map();
      for (const block of parseManual(src.markdown).blocks) {
        if (block.type === "heading" && block.anchor && !result.has(block.anchor)) {
          const m = REF_HEADING_NUM_RE.exec(block.text.trim());
          result.set(block.anchor, m ? m[1] : "");
        }
      }
    }
    cache.set(doc.type, result);
    return result;
  };
  return (docKey, anchor2) => {
    const doc = pkg.documents.find((d) => d.type === docKey);
    if (!doc) return { ok: false, reason: pkg.excluded.some((d) => d.type === docKey) ? "excluded" : "doc" };
    const anchors = anchorsOf(doc);
    if (!anchors || !anchors.has(anchor2)) return { ok: false, reason: "anchor" };
    const number = anchors.get(anchor2);
    if (!number) return { ok: false, reason: "number" };
    return { ok: true, number, title: doc.title };
  };
}
function buildVariableContext(pkg, doc, findings = [], results = [], dependencies, dependencyNotes) {
  const locale = pkg.config.locale;
  const docsMap = {};
  if (pkg.mode === "manifest") {
    for (const d of pkg.documents) {
      docsMap[d.type] = {
        code: d.code,
        version: d.version,
        title: d.title
      };
    }
  }
  const summary = summarizeFindings(findings);
  const resultsMap = {};
  for (const r of results) {
    resultsMap[r.name] = {
      total: r.total,
      passed: r.passed,
      failed: r.failed,
      skipped: r.skipped,
      commit: r.commit.slice(0, 7),
      date: formatResultDate(r.importedAt, locale)
    };
  }
  const docIdx = pkg.documents.findIndex((d) => d.type === doc.type);
  return {
    locale,
    configFile: pkg.configFile,
    delivery: pkg.manifest?.delivery,
    doc: {
      type: doc.type,
      code: doc.code || void 0,
      version: doc.version,
      title: doc.title,
      ...docIdx >= 0 ? { index: docIdx } : {}
    },
    docs: docsMap,
    documents: pkg.mode === "manifest" ? pkg.documents : [],
    excludedDocs: pkg.excluded.map((d) => d.type),
    findings: {
      ...Object.fromEntries(findings.map((f) => [f.id, { title: f.title, ...f.workaround ? { workaround: f.workaround } : {} }])),
      total: summary.total,
      open: summary.open,
      fixed: summary.fixed
    },
    results: resultsMap,
    rawFindings: findings,
    rawResults: results,
    dependencies,
    dependencyNotes,
    resolveRef: buildRefResolver(pkg)
  };
}
var FORBIDDEN_PATH_KEYS = /* @__PURE__ */ new Set(["__proto__", "constructor", "prototype"]);
function withoutEmptyColumns(headers, rows2) {
  const keep = headers.map((_, i) => rows2.length === 0 || rows2.some((r) => r[i]?.trim()));
  return { headers: headers.filter((_, i) => keep[i]), rows: rows2.map((r) => r.filter((_, i) => keep[i])) };
}
function lookupDottedPath(root, parts) {
  let cur = root;
  for (const part of parts) {
    if (FORBIDDEN_PATH_KEYS.has(part)) {
      return void 0;
    }
    if (cur === null || cur === void 0 || typeof cur !== "object" || Array.isArray(cur)) {
      return void 0;
    }
    if (!Object.prototype.hasOwnProperty.call(cur, part)) {
      return void 0;
    }
    cur = cur[part];
  }
  if (typeof cur === "string" || typeof cur === "number" || typeof cur === "boolean") {
    return String(cur);
  }
  return void 0;
}
function resolveVariablePath(varPath, context) {
  const parts = varPath.split(".").map((p) => p.trim());
  if (parts.length === 0 || parts.some((p) => p.length === 0)) {
    return void 0;
  }
  const [head, ...rest] = parts;
  if (head === "doc") {
    if (!context.doc || rest.length === 0) return void 0;
    return lookupDottedPath(context.doc, rest);
  }
  if (head === "docs") {
    if (!context.docs || rest.length < 2) return void 0;
    const [docType, ...fieldParts] = rest;
    if (fieldParts.length !== 1) return void 0;
    const field = fieldParts[0];
    if (field !== "code" && field !== "version" && field !== "title") return void 0;
    return lookupDottedPath(context.docs, [docType, field]);
  }
  if (head === "findings") {
    if (!context.findings || rest.length === 0) return void 0;
    return lookupDottedPath(context.findings, rest);
  }
  if (head === "results") {
    if (!context.results || rest.length === 0) return void 0;
    return lookupDottedPath(context.results, rest);
  }
  if (!context.delivery) {
    return void 0;
  }
  if (varPath === "source.commitShort") return context.delivery.source?.commit?.slice(0, 7);
  return lookupDottedPath(context.delivery, parts);
}
function missingDocTypeForVariable(varPath, context) {
  if (!context.docs || !context.delivery) return void 0;
  const parts = varPath.split(".").map((p) => p.trim());
  if (parts.length !== 3 || parts[0] !== "docs") return void 0;
  const [, docType, field] = parts;
  if (field !== "code" && field !== "version" && field !== "title") return void 0;
  if (!isDocumentType(docType) && !context.excludedDocs?.includes(docType)) return void 0;
  if (Object.prototype.hasOwnProperty.call(context.docs, docType)) return void 0;
  return docType;
}
function fenceInfoHasVars(info) {
  return info.trim().split(/\s+/).slice(1).includes("vars");
}
function replaceVariablesOnLine(line, getLoc, context, locale, errors, commentState, rejectMultiline = false, inVarsFence = false) {
  const lintStrings = getStrings(locale).lint;
  let out = "";
  let i = 0;
  while (i < line.length) {
    if (commentState?.inComment) {
      const end = line.indexOf("-->", i);
      if (end === -1) {
        out += line.slice(i);
        return out;
      }
      out += line.slice(i, end + 3);
      commentState.inComment = false;
      i = end + 3;
      continue;
    }
    const ch = line[i];
    if (ch === "`" && !inVarsFence) {
      let tickEnd = i;
      while (tickEnd < line.length && line[tickEnd] === "`") tickEnd++;
      const tickCount = tickEnd - i;
      const tickStr = line.slice(i, tickEnd);
      let searchFrom = tickEnd;
      let closeIdx = -1;
      while (searchFrom < line.length) {
        const nextTick = line.indexOf("`", searchFrom);
        if (nextTick === -1) break;
        let runEnd = nextTick;
        while (runEnd < line.length && line[runEnd] === "`") runEnd++;
        if (runEnd - nextTick === tickCount) {
          closeIdx = nextTick;
          break;
        }
        searchFrom = runEnd;
      }
      if (closeIdx !== -1) {
        out += line.slice(i, closeIdx + tickCount);
        i = closeIdx + tickCount;
        continue;
      }
      out += tickStr;
      i = tickEnd;
      continue;
    }
    if (commentState && !inVarsFence && ch === "<" && line.startsWith("<!--", i)) {
      out += "<!--";
      commentState.inComment = true;
      i += 4;
      continue;
    }
    if (ch === "\\" && line[i + 1] === "{" && line[i + 2] === "{") {
      out += "{{";
      i += 3;
      continue;
    }
    if (ch === "{" && line[i + 1] === "{") {
      const closeIdx = line.indexOf("}}", i + 2);
      if (closeIdx !== -1) {
        const rawPath = line.slice(i + 2, closeIdx).trim();
        if (rawPath.startsWith("ref:")) {
          const hash = rawPath.indexOf("#");
          const docKey = (hash === -1 ? rawPath.slice(4) : rawPath.slice(4, hash)).trim();
          const anchor2 = hash === -1 ? "" : rawPath.slice(hash + 1).trim();
          const res = docKey && anchor2 && context.resolveRef ? context.resolveRef(docKey, anchor2) : { ok: false, reason: docKey ? "anchor" : "doc" };
          if (res.ok) {
            out += lintStrings.messages.refText(res.number, res.title);
          } else {
            const loc = getLoc();
            errors.push({
              file: loc.file,
              line: loc.line,
              path: rawPath,
              message: lintStrings.messages.unresolvedRef(rawPath, res.reason, docKey, anchor2)
            });
            out += line.slice(i, closeIdx + 2);
          }
          i = closeIdx + 2;
          continue;
        }
        if (rawPath.length > 0) {
          const resolved = resolveVariablePath(rawPath, context);
          if (resolved !== void 0) {
            if (rejectMultiline && /[\r\n]/.test(resolved)) {
              const loc = getLoc();
              errors.push({
                file: loc.file,
                line: loc.line,
                path: rawPath,
                message: lintStrings.messages.multilineVariableValue(rawPath)
              });
              out += line.slice(i, closeIdx + 2);
            } else {
              out += resolved;
            }
          } else {
            const loc = getLoc();
            const missingDocType = missingDocTypeForVariable(rawPath, context);
            errors.push({
              file: loc.file,
              line: loc.line,
              path: rawPath,
              message: missingDocType ? context.excludedDocs?.includes(missingDocType) ? lintStrings.messages.citesExcludedDoc(rawPath, missingDocType) : lintStrings.messages.unresolvedVariableMissingDoc(rawPath, missingDocType) : lintStrings.messages.unresolvedVariable(rawPath)
            });
            out += line.slice(i, closeIdx + 2);
          }
          i = closeIdx + 2;
          continue;
        }
      }
    }
    out += ch;
    i++;
  }
  return out;
}
function resolveFieldText(text3, fieldLabel, context, locale, errors) {
  if (!text3.includes("{{")) {
    return text3;
  }
  const target = errors ?? [];
  return replaceVariablesOnLine(text3, () => ({ file: fieldLabel }), context, locale, target);
}
function absentOptionalVariables(delivery) {
  if (!delivery) return [];
  const values = {
    "client.taxId": delivery.client.taxId,
    "client.address": delivery.client.address,
    "client.representative.name": delivery.client.representative?.name,
    "client.representative.role": delivery.client.representative?.role,
    "approver.name": delivery.approver?.name,
    "approver.role": delivery.approver?.role,
    "dates.signature": delivery.dates.signature
  };
  return Object.keys(values).filter((key) => values[key] === void 0);
}
function tidyAbsent(line, absent, notApplicable) {
  let out = line;
  for (const key of absent) {
    const token = String.raw`\{\{\s*${key.replace(/\./g, String.raw`\.`)}\s*\}\}`;
    if (!new RegExp(token).test(out)) continue;
    if (key === "dates.signature") {
      out = out.replace(new RegExp(token, "g"), "\u2026".repeat(10));
      continue;
    }
    out = out.replace(new RegExp(String.raw`[ \t]*\(${token}\)`, "g"), "").replace(new RegExp(String.raw`(?<=\.)[ \t]+[^.|:*{}]{1,40}:[ \t]*${token}\.?`, "g"), "").replace(new RegExp(String.raw`(?:[ \t]+—|,)[ \t]*${token}`, "g"), "").replace(new RegExp(String.raw`(?<=\|)[ \t]*${token}[ \t]*(?=\|)`, "g"), ` ${notApplicable} `).replace(new RegExp(token, "g"), notApplicable);
  }
  return out === line || !/^\s*\|/.test(out) ? out : out.replace(/\|[ \t]*(?=\|)/g, `| ${notApplicable} `);
}
var INTERNAL_NOT_APPLICABLE = ["client.taxId", "client.address", "client.representative.name", "client.representative.role", "approver.name", "approver.role"];
function declaredNotApplicable(delivery) {
  return /* @__PURE__ */ new Set([...delivery?.notApplicable ?? [], "dates.signature", ...delivery?.internal ? INTERNAL_NOT_APPLICABLE : []]);
}
function undecidedDeliveryData(delivery) {
  const declared = declaredNotApplicable(delivery);
  return absentOptionalVariables(delivery).filter((key) => !declared.has(key));
}
function resolveVariables(source, context, locale = "es") {
  const lines = source.markdown.split("\n");
  const errors = [];
  const outLines = [];
  let codeFenceChar = null;
  let codeFenceLen = 0;
  let fenceVars = false;
  const commentState = { inComment: false };
  const strings = getStrings(locale);
  const declared = declaredNotApplicable(context.delivery);
  const missing = absentOptionalVariables(context.delivery);
  const absent = missing.filter((key) => declared.has(key));
  const undecided = undecidedDeliveryData(context.delivery);
  const notApplicable = strings.lint.messages.notApplicable;
  const asked = (line) => undecided.reduce(
    (out, key) => out.replace(new RegExp(String.raw`\{\{\s*${key.replace(/\./g, String.raw`\.`)}\s*\}\}`, "g"), questionMarker(strings.plan.deliveryQuestions[key], locale)),
    line
  );
  const present = new Set((context.documents ?? []).map((d) => d.type));
  let keep = null;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!commentState.inComment) {
      const trimmed = line.trim();
      if (!codeFenceChar) {
        const opens = /^<!--\s*si-existe:\s*([\w-]+)\s*-->$/.exec(trimmed);
        const marker = opens ? "si" : /^<!--\s*(si-no|fin-si)\s*-->$/.exec(trimmed)?.[1];
        if (marker) {
          keep = opens ? present.has(opens[1]) : marker === "si-no" && keep !== null ? !keep : null;
          outLines.push("");
          continue;
        }
      }
      if (keep === false) {
        outLines.push("");
        continue;
      }
      const fenceMatch = /^(`{3,}|~{3,})/.exec(trimmed);
      if (fenceMatch) {
        const marker = fenceMatch[1];
        if (!codeFenceChar) {
          codeFenceChar = marker[0];
          codeFenceLen = marker.length;
          fenceVars = fenceInfoHasVars(trimmed.slice(marker.length));
        } else if (marker[0] === codeFenceChar && marker.length >= codeFenceLen && new RegExp(`^${codeFenceChar}{${codeFenceLen},}\\s*$`).test(trimmed)) {
          codeFenceChar = null;
          codeFenceLen = 0;
          fenceVars = false;
        }
        outLines.push(line);
        continue;
      }
    }
    if (codeFenceChar && !fenceVars) {
      outLines.push(line);
      continue;
    }
    const lineNum = i + 1;
    outLines.push(
      replaceVariablesOnLine(
        codeFenceChar ? line : tidyAbsent(asked(line), absent, notApplicable),
        () => {
          const loc = source.mapLine(lineNum);
          return { file: loc.file, line: loc.line ?? lineNum };
        },
        context,
        locale,
        errors,
        codeFenceChar ? { inComment: false } : commentState,
        true,
        Boolean(codeFenceChar)
      )
    );
  }
  return {
    markdown: outLines.join("\n"),
    errors
  };
}
function displaySqlType(type) {
  return type.replace(/^character varying/, "varchar").replace(/^character\b/, "char").replace(/^timestamp\((\d+)\) with time zone$/, "timestamptz($1)").replace(/^timestamp with time zone$/, "timestamptz").replace(/^timestamp without time zone$/, "timestamp").replace(/^time with time zone$/, "timetz").replace(/^time without time zone$/, "time").toUpperCase();
}
var SQL_IDENT = '(?:"(?:[^"]|"")*"|[a-z_][a-z0-9_]*)';
var SQL_TYPMOD = "(?:\\(\\s*\\d+(?:\\s*,\\s*\\d+)*\\s*\\))?";
var SQL_MULTI_WORD = "(?:\\s+(?:varying|precision|with(?:out)?\\s+time\\s+zone))?";
var SQL_CAST_RE = new RegExp(
  `('(?:[^']|'')*')::(?:${SQL_IDENT}\\.)?${SQL_IDENT}${SQL_TYPMOD}${SQL_MULTI_WORD}${SQL_TYPMOD}(?:\\[\\])*`,
  "gi"
);
function displaySqlDefault(expr) {
  return expr.replace(SQL_CAST_RE, "$1");
}
function parseColumnInlines(node, col) {
  for (const row of node.rows) {
    const cell = row[col];
    if (cell && cell.raw) cell.inlines = parseInline(cell.raw);
  }
}
function codeSpanInlines(text3) {
  const out = [];
  const re = /`([^`\n]+)`/g;
  let last = 0;
  let m;
  while (m = re.exec(text3)) {
    if (m.index > last) out.push({ type: "text", text: text3.slice(last, m.index) });
    out.push({ type: "code", text: m[1] });
    last = m.index + m[0].length;
  }
  if (last < text3.length) out.push({ type: "text", text: text3.slice(last) });
  return out;
}
function makeCell(text3, inlineCode = false) {
  return {
    raw: text3,
    inlines: !text3 ? [] : inlineCode ? codeSpanInlines(text3) : [{ type: "text", text: text3 }]
  };
}
function makeTableNode(line, caption, headers, rows2, rowHeightCm, inlineCode = false) {
  return {
    type: "table",
    caption,
    captionInlines: [{ type: "text", text: caption }],
    captionLine: line,
    headers: headers.map((h) => makeCell(h)),
    rows: rows2.map((row) => row.map((cell) => makeCell(cell, inlineCode))),
    ...rowHeightCm !== void 0 ? { rowHeightCm } : {},
    line
  };
}
var ACCEPTANCE_DOCUMENT_TYPE = "pruebas-aceptacion";
var ACCEPTANCE_BLOCKS = {
  REGISTRO_ACEPTACION: "log",
  ACCEPTANCE_LOG: "log",
  OBSERVACIONES_ACEPTACION: "observations",
  ACCEPTANCE_OBSERVATIONS: "observations",
  RESUMEN_ACEPTACION: "summary",
  ACCEPTANCE_SUMMARY: "summary"
};
var TRACEABILITY_BLOCKS = /* @__PURE__ */ new Set(["TRAZABILIDAD", "TRACEABILITY"]);
function parseFindingsFilter(args) {
  if (!args) {
    return "all";
  }
  const match = /^(estado|status)=([a-z]+)$/.exec(args.trim());
  if (!match) {
    return null;
  }
  const [, key, value] = match;
  if (key === "estado") {
    if (value === "abierto") return "open";
    if (value === "corregido") return "fixed";
    if (value === "todos") return "all";
    return null;
  }
  if (value === "open" || value === "fixed" || value === "all") {
    return value;
  }
  return null;
}
function parseDepsBlockArgs(rawArgs) {
  if (!rawArgs || !rawArgs.trim()) {
    return null;
  }
  const parts = rawArgs.trim().split(/\s+/);
  let mode;
  let licenses = [];
  let includeDev = false;
  for (const part of parts) {
    if (part === "resumen" || part === "summary") {
      if (mode) return null;
      mode = "summary";
      continue;
    }
    if (part === "directas" || part === "direct") {
      if (mode) return null;
      mode = "direct";
      continue;
    }
    const licMatch = /^(?:licencias|licenses)=(.+)$/.exec(part);
    if (licMatch) {
      if (mode) return null;
      const list = licMatch[1].split(",").map((s2) => s2.trim()).filter(Boolean);
      if (list.length === 0) return null;
      mode = "licenses";
      licenses = list;
      continue;
    }
    const devMatch = /^dev=(.+)$/i.exec(part);
    if (devMatch) {
      const val = devMatch[1].toLowerCase();
      if (val === "si" || val === "s\xED" || val === "yes" || val === "true") {
        includeDev = true;
      } else if (val === "no" || val === "false") {
        includeDev = false;
      } else {
        return null;
      }
      continue;
    }
    return null;
  }
  if (!mode) return null;
  if (mode === "licenses") return { kind: "licenses", licenses, includeDev };
  return { kind: mode, includeDev };
}
function formatFindingFix(finding, resolveFindingText, origIdx) {
  const ref = finding.fix?.ref ? resolveFindingText(finding.fix.ref, `findings[${origIdx}].fix.ref`) : void 0;
  const commit = finding.fix?.commit ? finding.fix.commit.slice(0, 7) : void 0;
  if (ref && commit) {
    return `${ref} (${commit})`;
  }
  if (ref) {
    return ref;
  }
  if (commit) {
    return commit;
  }
  return "\u2014";
}
function resolveDataBlocks(ast, source, context, varErrors) {
  const locale = context.locale ?? "es";
  const manifestFile = context.configFile ?? "handover.yaml";
  const strings = getStrings(locale);
  const bStrings = strings.blocks;
  const fStrings = strings.findings;
  const table = (line, caption, headers, rows2, rowHeightCm, inlineCode = false) => makeTableNode(
    line,
    caption,
    headers,
    rows2.length > 0 ? rows2 : [[bStrings.emptyBlock, ...headers.slice(1).map(() => "\u2014")]],
    rowHeightCm,
    inlineCode
  );
  const errors = [];
  const rManifest = (text3, fieldPath2) => resolveFieldText(text3, `${manifestFile} (${fieldPath2})`, context, locale, varErrors);
  const rFinding = (text3, fieldPath2) => resolveFieldText(text3, `findings.yaml (${fieldPath2})`, context, locale, varErrors);
  const pushError = (block, message) => {
    const loc = source.mapLine(block.line);
    errors.push({
      file: loc.file,
      line: loc.line ?? block.line,
      block: block.raw,
      message
    });
  };
  const expanded = [];
  for (const block of ast.blocks) {
    if (block.type !== "data_block") {
      expanded.push(block);
      continue;
    }
    const { name, args } = block;
    if (name === "FLUJO" || name === "FLOW") {
      const flow = context.flow;
      const errorsOf = flowStrings(locale).errors;
      if (!args || !flow) {
        pushError(block, bStrings.errors.unexpectedArgs(name, args ?? ""));
        continue;
      }
      const file = resolveFlowArg(flow.docDir, args);
      if (!isInside(flow.pkgDir, file)) {
        pushError(block, errorsOf.outsidePackage(args));
        continue;
      }
      if (!fs18.existsSync(file)) {
        pushError(block, strings.diagrams.sourceMissing(args));
        continue;
      }
      let listed;
      try {
        listed = flowTable(loadFlow(file, locale).spec, file, locale, flow.section);
      } catch (err) {
        if (!(err instanceof FlowError)) throw err;
        pushError(block, `${errorsOf.heading(args)}
${err.message}`);
        continue;
      }
      for (const target of listed.missing) pushError(block, `${args}: ${errorsOf.sectionMissing(target.anchor, target.docKey)}`);
      expanded.push({ ...table(block.line, listed.caption, listed.headers, listed.rows), flow: file });
      if (listed.result) expanded.push({ type: "paragraph", inlines: [{ type: "text", text: listed.result }], line: block.line });
      continue;
    }
    if (name === "ENTREGABLES" || name === "DELIVERABLES") {
      if (args) {
        pushError(block, bStrings.errors.unexpectedArgs(name, args));
        continue;
      }
      const rows2 = [];
      let idx = 1;
      const technicalDeliverables = context.delivery?.technicalDeliverables ?? [];
      for (let i = 0; i < technicalDeliverables.length; i++) {
        const td = technicalDeliverables[i];
        rows2.push([
          String(idx++),
          "\u2014",
          rManifest(td.name, `delivery.technicalDeliverables[${i}].name`),
          td.detail ? rManifest(td.detail, `delivery.technicalDeliverables[${i}].detail`) : ""
        ]);
      }
      const docs = context.documents ?? [];
      for (let i = 0; i < docs.length; i++) {
        const doc = docs[i];
        rows2.push([
          String(idx++),
          doc.code,
          rManifest(doc.title, `documents[${i}].title`),
          `v${doc.version}`
        ]);
      }
      expanded.push(
        table(block.line, bStrings.captions.deliverables, bStrings.headers.deliverables, rows2)
      );
      continue;
    }
    if (name === "HALLAZGOS" || name === "FINDINGS") {
      const filter = parseFindingsFilter(args);
      if (filter === null) {
        pushError(block, bStrings.errors.invalidFilterArg(block.raw));
        continue;
      }
      const allFindings = (context.rawFindings ?? []).map((finding, origIdx) => ({
        finding,
        origIdx
      }));
      const filtered = filter === "all" ? allFindings : allFindings.filter(({ finding }) => finding.status === filter);
      const caption = filter === "open" ? bStrings.captions.findingsOpen : filter === "fixed" ? bStrings.captions.findingsFixed : bStrings.captions.findingsAll;
      const rows2 = filtered.map(({ finding, origIdx }) => [
        finding.legacyId ? `${finding.id}
${rFinding(finding.legacyId, `findings[${origIdx}].legacyId`)}` : finding.id,
        finding.workaround && (finding.status === "open" || finding.status === "accepted") ? `${rFinding(finding.title, `findings[${origIdx}].title`)}
${bStrings.plan.workaround(rFinding(finding.workaround, `findings[${origIdx}].workaround`))}` : rFinding(finding.title, `findings[${origIdx}].title`),
        fStrings.severities[finding.severity],
        finding.verified ? `${fStrings.statuses[finding.status]}
${fStrings.verifiedLabel}: ${finding.verified.date}` : fStrings.statuses[finding.status],
        formatFindingFix(finding, rFinding, origIdx)
      ]);
      expanded.push(table(block.line, caption, bStrings.headers.findings, rows2, void 0, true));
      continue;
    }
    if (name === "ACUERDOS_HALLAZGOS" || name === "FINDING_AGREEMENTS") {
      if (args) {
        pushError(block, bStrings.errors.unexpectedArgs(name, args));
        continue;
      }
      const a = bStrings.agreements;
      const asked = /* @__PURE__ */ new Set();
      const once = (question) => asked.has(question) ? a.pending : (asked.add(question), questionMarker(question, locale));
      const rows2 = (context.rawFindings ?? []).flatMap((finding, origIdx) => {
        if (finding.status !== "open" && finding.status !== "accepted") return [];
        const toFix = finding.status === "open" ? context.decisions?.[finding.id] : void 0;
        const handling = finding.status === "accepted" ? a.accepted : toFix ? a.fix : once(a.undecidedQuestion);
        return [[
          finding.id,
          rFinding(finding.title, `findings[${origIdx}].title`),
          handling,
          toFix ? context.delivery?.provider?.name ?? a.provider : "\u2014",
          !toFix ? "\u2014" : toFix.due === "open" ? a.toAgree : toFix.due ?? once(a.deadlineQuestion)
        ]];
      });
      if (rows2.length === 0) expanded.push({ type: "paragraph", inlines: [{ type: "text", text: a.none }], line: block.line });
      else expanded.push(table(block.line, a.caption, a.headers, rows2, void 0, true));
      continue;
    }
    if (name === "DOCUMENTOS" || name === "DOCUMENTS") {
      if (args) {
        pushError(block, bStrings.errors.unexpectedArgs(name, args));
        continue;
      }
      const currentType = context.doc?.type;
      const docs = context.documents ?? [];
      const rows2 = [];
      for (let i = 0; i < docs.length; i++) {
        const d = docs[i];
        if (currentType && d.type === currentType) {
          continue;
        }
        rows2.push([
          d.code,
          rManifest(d.title, `documents[${i}].title`),
          `v${d.version}`,
          strings.documentStatuses[d.status]
        ]);
      }
      expanded.push(
        table(block.line, bStrings.captions.documents, bStrings.headers.documents, rows2)
      );
      continue;
    }
    if (name === "MANUALES" || name === "MANUALS") {
      if (args) {
        pushError(block, bStrings.errors.unexpectedArgs(name, args));
        continue;
      }
      const manuals = (context.documents ?? []).filter(isUserManual);
      const m = bStrings.manuals;
      const sentence = (text3) => {
        expanded.push({ type: "paragraph", inlines: [{ type: "text", text: text3 }], line: block.line });
      };
      if (manuals.length === 0) sentence(m.none);
      else if (manuals.length === 1) sentence(m.one(manuals[0].title, manuals[0].code, manuals[0].version));
      else {
        sentence(m.several);
        const rows2 = manuals.map((d) => [d.code, d.title, `v${d.version}`]);
        expanded.push(table(block.line, m.caption, m.headers, rows2));
      }
      continue;
    }
    if (name === "PRUEBAS" || name === "TESTS") {
      if (args) {
        pushError(block, bStrings.errors.unexpectedArgs(name, args));
        continue;
      }
      const rawResults = context.rawResults ?? [];
      const includeFiles = rawResults.some((r) => r.files !== void 0);
      const headers = includeFiles ? bStrings.headers.testsWithFiles : bStrings.headers.tests;
      const rows2 = rawResults.map((r) => {
        const base = [
          r.name,
          String(r.total),
          String(r.passed),
          String(r.failed),
          String(r.skipped),
          r.commit.slice(0, 7),
          formatResultDate(r.importedAt, locale)
        ];
        if (includeFiles) {
          base.splice(1, 0, r.files !== void 0 ? String(r.files) : "\u2014");
        }
        return base;
      });
      expanded.push(
        table(block.line, bStrings.captions.tests, headers, rows2)
      );
      continue;
    }
    if (name === "CONTACTOS" || name === "CONTACTS") {
      if (args) {
        pushError(block, bStrings.errors.unexpectedArgs(name, args));
        continue;
      }
      const contacts = context.delivery?.contacts ?? [];
      const rows2 = contacts.map((c, i) => [
        rManifest(c.role, `delivery.contacts[${i}].role`),
        rManifest(c.name, `delivery.contacts[${i}].name`),
        c.phone ? rManifest(c.phone, `delivery.contacts[${i}].phone`) : "",
        c.email ? rManifest(c.email, `delivery.contacts[${i}].email`) : ""
      ]);
      const shown = withoutEmptyColumns(bStrings.headers.contacts, rows2);
      expanded.push(table(block.line, bStrings.captions.contacts, shown.headers, shown.rows));
      continue;
    }
    if (name === "ENTORNOS" || name === "ENVIRONMENTS") {
      if (args) {
        pushError(block, bStrings.errors.unexpectedArgs(name, args));
        continue;
      }
      const environments = context.delivery?.environments ?? [];
      const rows2 = environments.map((env, i) => [
        rManifest(env.name, `delivery.environments[${i}].name`),
        rManifest(env.url, `delivery.environments[${i}].url`),
        [env.temporary ? bStrings.plan.temporaryNote : "", env.note ? rManifest(env.note, `delivery.environments[${i}].note`) : ""].filter(Boolean).join(". ")
      ]);
      const shown = withoutEmptyColumns(bStrings.headers.environments, rows2);
      expanded.push(table(block.line, bStrings.captions.environments, shown.headers, shown.rows));
      continue;
    }
    if (name === "PARTES" || name === "PARTIES") {
      if (args) {
        pushError(block, bStrings.errors.unexpectedArgs(name, args));
        continue;
      }
      const rows2 = [];
      const delivery = context.delivery;
      const partyCell = (name2, taxId, address) => [name2, taxId ? `${bStrings.taxIdLabel}: ${taxId}` : "", address ?? ""].filter(Boolean).join("\n");
      if (delivery) {
        const rep = delivery.client.representative;
        rows2.push([
          partyCell(
            rManifest(delivery.client.organization, "delivery.client.organization"),
            delivery.client.taxId ? rManifest(delivery.client.taxId, "delivery.client.taxId") : void 0,
            delivery.client.address ? rManifest(delivery.client.address, "delivery.client.address") : void 0
          ),
          rep?.role ? rManifest(rep.role, "delivery.client.representative.role") : bStrings.defaultClientRole,
          rep ? rManifest(rep.name, "delivery.client.representative.name") : "",
          "",
          ""
        ]);
      }
      if (delivery?.provider) {
        const providerName = rManifest(delivery.provider.name, "delivery.provider.name");
        const providerParty = partyCell(
          providerName,
          delivery.provider.taxId ? rManifest(delivery.provider.taxId, "delivery.provider.taxId") : void 0,
          delivery.provider.address ? rManifest(delivery.provider.address, "delivery.provider.address") : void 0
        );
        if (delivery.provider.members.length > 0) {
          for (let i = 0; i < delivery.provider.members.length; i++) {
            const member = delivery.provider.members[i];
            rows2.push([
              i === 0 ? providerParty : providerName,
              bStrings.defaultProviderRole,
              rManifest(member, `delivery.provider.members[${i}]`),
              "",
              ""
            ]);
          }
        } else {
          rows2.push([providerParty, bStrings.defaultProviderRole, providerName, "", ""]);
        }
      }
      expanded.push(
        table(
          block.line,
          bStrings.captions.parties,
          bStrings.headers.parties,
          rows2,
          1.5
        )
      );
      continue;
    }
    const planned = context.delivery ? planTables(name, args, context.delivery, locale, (value) => rManifest(value, "delivery.plan")) : null;
    if (planned === "bad-args") {
      pushError(block, bStrings.errors.unexpectedArgs(name, args ?? ""));
      continue;
    }
    if (planned) {
      for (const t of planned) expanded.push(table(block.line, t.caption, t.headers, t.rows));
      continue;
    }
    if (name === "ENDPOINTS") {
      const ab = bStrings.api;
      const arg = (args ?? "").trim();
      const m = /^(?:|resumen|summary|(?:etiqueta|tag)=(.+))$/.exec(arg);
      if (!m) {
        pushError(block, bStrings.errors.invalidApiArg(block.raw));
        continue;
      }
      const notes = context.apiNotes ?? apiNotesSchema.parse({});
      const tagTitle = (tag) => notes.tags[tag]?.title?.trim() || tag || ab.untagged;
      const tagTable = (tag, ops) => {
        const node = table(
          block.line,
          ab.tagCaption(tagTitle(tag)),
          ab.headers,
          ops.map((op) => {
            const roles = operationRoles(op, notes);
            const access = op.security.length === 0 ? ab.public : roles.length > 0 ? roles.join(", ") : notes.authenticated?.trim() || ab.authenticated;
            const summary = operationSummary(op, notes) ?? ab.noSummary;
            return [op.method, op.path, access, op.deprecated ? `${summary} ${ab.deprecated}` : summary];
          })
        );
        parseColumnInlines(node, 3);
        for (const row of node.rows) if (row[2]) row[2].noBreak = true;
        return node;
      };
      const data = context.api;
      if (arg === "resumen" || arg === "summary") {
        const rows2 = data ? orderedTags(data, notes).map((t) => [tagTitle(t), String(operationsOfTag(data, t).length)]) : [];
        if (data) rows2.push([ab.total, String(data.operations.length)]);
        expanded.push(table(block.line, ab.summaryCaption, ab.summaryHeaders, rows2));
      } else if (m[1] !== void 0) {
        const wanted = m[1].trim();
        const tag = data ? orderedTags(data, notes).find((t) => t === wanted || tagTitle(t) === wanted) : void 0;
        if (data && tag === void 0) {
          pushError(block, bStrings.errors.unknownApiTag(wanted));
          continue;
        }
        expanded.push(tagTable(tag ?? wanted, data && tag !== void 0 ? operationsOfTag(data, tag) : []));
      } else if (!data) {
        expanded.push(tagTable("", []));
      } else {
        for (const t of orderedTags(data, notes)) expanded.push(tagTable(t, operationsOfTag(data, t)));
      }
      continue;
    }
    if (name === "ESQUEMA" || name === "SCHEMA") {
      const sb = bStrings.schema;
      const arg = (args ?? "").trim();
      const m = /^(resumen|summary|tablas|tables|funciones|functions|relaciones|relations|diagrama|diagram|(?:tabla|table)=([A-Za-z0-9_.]+))$/.exec(arg);
      if (!m) {
        pushError(block, bStrings.errors.invalidSchemaArg(block.raw));
        continue;
      }
      const data = context.schema ?? {
        extractor: "schema",
        source: { engine: "postgres", method: "container", migrate: null, serverVersion: "" },
        commit: "",
        dirty: false,
        extractedAt: "",
        tables: [],
        functions: []
      };
      if (context.schema?.source.method === "pglite" && !(ast.notices ?? []).some((n) => n.code === "schema-pglite")) {
        ast.notices = [
          ...ast.notices ?? [],
          { code: "schema-pglite", line: block.line, message: sb.pgliteNote(data.source.serverVersion) }
        ];
      }
      const notes = context.schemaNotes ?? schemaNotesSchema.parse({});
      const multiSchema = hasMultipleSchemas(data);
      const kind = m[1].split("=")[0];
      const columnsTable = (t) => {
        const node = table(
          block.line,
          sb.columnsCaption(displayTableName(t, multiSchema)),
          sb.columnsHeaders,
          t.columns.map((c) => [
            c.name,
            displaySqlType(c.type),
            c.nullable ? sb.yes : sb.no,
            c.default ? displaySqlDefault(c.default) : "\u2014",
            columnDescription(t, c.name, notes) ?? sb.noDescription
          ])
        );
        parseColumnInlines(node, 4);
        return node;
      };
      if (kind === "diagrama" || kind === "diagram") {
        const dg = strings.diagrams;
        const plan = planErDiagrams(data, notes);
        const note = (text3) => expanded.push({ type: "paragraph", inlines: [{ type: "italic", text: text3 }], line: block.line });
        if (plan.autoGrouped) {
          ast.notices = [
            ...ast.notices ?? [],
            {
              code: "er-auto-grouped",
              line: block.line,
              message: dg.erAutoGrouped(plan.autoGrouped.tables, plan.autoGrouped.groups)
            }
          ];
        }
        if (plan.diagrams.length === 0 && !plan.unrelated?.length) {
          note(dg.erEmpty);
        }
        for (const d of plan.diagrams) {
          context.generatedDiagrams = { ...context.generatedDiagrams ?? {}, [d.relPath]: d.source };
          const caption = dg.erCaption(d.title);
          expanded.push({
            type: "figure",
            caption,
            inlines: parseInline(caption),
            path: d.relPath,
            images: [{ path: d.relPath }],
            generated: true,
            line: block.line
          });
          if (d.unrelated.length > 0) note(dg.erUnrelated(d.unrelated));
        }
        if (plan.unrelated && plan.unrelated.length > 0) note(dg.erUnrelated(plan.unrelated));
      } else if (kind === "resumen" || kind === "summary") {
        const sum = summarizeSchema(data, notes);
        const r = sb.summaryRows;
        expanded.push(
          table(block.line, sb.summaryCaption, sb.summaryHeaders, [
            [r.tables, String(sum.tables)],
            [r.columns, String(sum.columns)],
            [r.foreignKeys, String(sum.foreignKeys)],
            [r.checks, String(sum.checks)],
            [r.indexes, String(sum.indexes)],
            [r.triggers, String(sum.triggers)],
            [r.functions, String(sum.functions)]
          ])
        );
      } else if (kind === "tabla" || kind === "table") {
        const resolved = resolveSchemaTable(data.tables, m[2]);
        if (!resolved.table) {
          if (resolved.ambiguous) pushError(block, bStrings.errors.ambiguousSchemaTable(m[2]));
          else if (context.schema) pushError(block, bStrings.errors.unknownSchemaTable(m[2]));
          else expanded.push(table(block.line, sb.columnsCaption(m[2]), sb.columnsHeaders, []));
          continue;
        }
        expanded.push(columnsTable(resolved.table));
      } else if (kind === "tablas" || kind === "tables") {
        const ordered = [];
        const seen = /* @__PURE__ */ new Set();
        const pushTable = (t) => {
          const key = qualifiedTableName(t);
          if (!seen.has(key)) {
            seen.add(key);
            ordered.push(t);
          }
        };
        for (const g of notes.groups) {
          for (const ref of g.tables) {
            const resolved = resolveSchemaTable(data.tables, ref);
            if (resolved.table) pushTable(resolved.table);
            else if (resolved.ambiguous) pushError(block, bStrings.errors.ambiguousSchemaTable(ref));
          }
        }
        const rest = data.tables.filter((t) => !seen.has(qualifiedTableName(t))).sort((a, b) => qualifiedTableName(a).localeCompare(qualifiedTableName(b)));
        for (const t of [...ordered, ...rest]) expanded.push(columnsTable(t));
      } else if (kind === "funciones" || kind === "functions") {
        const fnNode = table(
          block.line,
          sb.functionsCaption,
          sb.functionsHeaders,
          data.functions.map((f) => [
            f.name,
            f.arguments || "\u2014",
            f.returns,
            f.language,
            notes.functions[f.name]?.trim() || f.comment?.trim() || sb.noDescription
          ])
        );
        parseColumnInlines(fnNode, 4);
        expanded.push(fnNode);
      } else {
        const rows2 = [];
        for (const t of data.tables) {
          for (const k of t.constraints) {
            if (k.kind !== "foreign" || !k.references) continue;
            rows2.push([
              displayTableName(t, multiSchema),
              k.columns.join(", "),
              `${k.references.table} (${k.references.columns.join(", ")})`,
              k.name
            ]);
          }
        }
        expanded.push(table(block.line, sb.relationsCaption, sb.relationsHeaders, rows2));
      }
      continue;
    }
    if (name === "DEPENDENCIAS" || name === "DEPENDENCIES") {
      const parsedArgs = parseDepsBlockArgs(args);
      if (parsedArgs === null) {
        pushError(block, bStrings.errors.invalidDepsArg(block.raw));
        continue;
      }
      const allPackages = applyLicenseOverrides(context.dependencies?.packages ?? [], context.dependencyNotes?.licenses);
      const skippedOptionalCount = allPackages.filter(isSkippedOptional).length;
      const excludedWorkspaces = context.dependencies?.excludedWorkspaces ?? [];
      const installedPackages = allPackages.filter((p) => !isSkippedOptional(p));
      const packages = parsedArgs.includeDev ? installedPackages : installedPackages.filter((p) => !p.dev);
      const purposes = context.dependencyNotes?.purposes ?? {};
      const exceptions = context.dependencyNotes?.exceptions ?? {};
      const isDirect = (p) => p.direct || parsedArgs.includeDev && Object.values(p.declaredAs ?? {}).includes("dev");
      if (parsedArgs.kind === "summary") {
        const counts = /* @__PURE__ */ new Map();
        for (const p of packages) {
          const cur = counts.get(p.license) ?? { direct: 0, total: 0 };
          cur.total++;
          if (isDirect(p)) cur.direct++;
          counts.set(p.license, cur);
        }
        const sorted = [...counts.entries()].sort((a, b) => {
          if (b[1].total !== a[1].total) return b[1].total - a[1].total;
          return a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0;
        });
        let totalDirect = 0;
        let totalAll = 0;
        const rows3 = sorted.map(([license, c]) => {
          totalDirect += c.direct;
          totalAll += c.total;
          return [license, String(c.direct), String(c.total)];
        });
        if (rows3.length > 0) {
          rows3.push([
            bStrings.depsTotalLabel,
            String(totalDirect),
            String(totalAll)
          ]);
        }
        const caption = excludedWorkspaces.length > 0 ? bStrings.captions.depsSummaryExcluded(excludedWorkspaces) : bStrings.captions.depsSummary;
        expanded.push(
          table(
            block.line,
            caption,
            bStrings.headers.depsSummary,
            rows3
          )
        );
        if (skippedOptionalCount > 0) {
          expanded.push({
            type: "paragraph",
            inlines: [{ type: "italic", text: bStrings.depsSkippedOptionalFootnote(skippedOptionalCount) }],
            line: block.line
          });
        }
        continue;
      }
      if (parsedArgs.kind === "direct") {
        const directPkgs = packages.filter(isDirect);
        const withWorkspaces = directPkgs.some((p) => p.workspaces.length > 0);
        const rows3 = directPkgs.map((p) => {
          const purpose = lookupPackagePurpose(purposes, p.name, p.version) || "\u2014";
          return withWorkspaces ? [p.name, p.version, p.license, p.workspaces.length > 0 ? p.workspaces.join(", ") : "\u2014", purpose] : [p.name, p.version, p.license, purpose];
        });
        const headers = withWorkspaces ? [...bStrings.headers.depsDirect] : bStrings.headers.depsDirect.filter((_, i) => i !== 3);
        expanded.push(table(block.line, bStrings.captions.depsDirect, headers, rows3));
        continue;
      }
      const matched = packages.filter((p) => licenseMatchesAny(p.license, parsedArgs.licenses));
      const rows2 = matched.map((p) => {
        const kind = p.dev ? p.direct ? bStrings.depsKindDirectDev : bStrings.depsKindTransitiveDev : p.direct ? bStrings.depsKindDirectProd : bStrings.depsKindTransitiveProd;
        return [
          p.name,
          p.version,
          p.license,
          kind,
          p.workspaces.length > 0 ? p.workspaces.join(", ") : "\u2014",
          exceptions[p.name]?.trim() || "\u2014"
        ];
      });
      expanded.push(
        table(
          block.line,
          bStrings.captions.depsByLicense(parsedArgs.licenses.join(", ")),
          bStrings.headers.depsByLicense,
          rows2
        )
      );
      continue;
    }
    const acceptanceKind = ACCEPTANCE_BLOCKS[name];
    if (acceptanceKind) {
      if (args) {
        pushError(block, bStrings.errors.unexpectedArgs(name, args));
        continue;
      }
      const ab = bStrings.acceptance;
      const view = buildAcceptanceView(context.acceptance?.cases ?? [], context.acceptance?.data ?? { cases: {}, observations: [] });
      if (acceptanceKind === "log") {
        const rows2 = view.cases.map((c) => {
          const mark = (r) => c.result === r ? "\u2612" : "\u2610";
          const status = `${mark("pass")} ${ab.checks.pass} ${mark("fail")} ${ab.checks.fail} ${mark("na")} ${ab.checks.na}`;
          return [
            c.id,
            c.actual ?? "",
            status,
            [c.tester, c.date].filter(Boolean).join("\n"),
            [c.evidence, ...c.observations].filter(Boolean).join("\n")
          ];
        });
        expanded.push(makeTableNode(block.line, ab.logCaption, ab.logHeaders, rows2.length > 0 ? rows2 : [[bStrings.emptyBlock, "", "", "", ""]], 1.2));
      } else if (acceptanceKind === "observations") {
        const rows2 = view.observations.map((o) => [
          o.id,
          o.caseId,
          o.finding ? `${o.description}
${ab.findingRef(o.finding)}` : o.description,
          ab.severities[o.severity],
          o.action ?? "",
          ab.statuses[o.status]
        ]);
        expanded.push(makeTableNode(block.line, ab.obsCaption, ab.obsHeaders, rows2.length > 0 ? rows2 : [["OBS-001", "", "", "", "", ""]], 1.2));
      } else {
        const t = view.totals;
        const r = ab.summaryRows;
        expanded.push(
          table(block.line, ab.summaryCaption, ab.summaryHeaders, [
            [r.total, String(t.total)],
            [r.critical, String(t.critical)],
            [r.pass, String(t.pass)],
            [r.fail, String(t.fail)],
            [r.na, String(t.na)],
            [r.pending, String(t.pending)]
          ])
        );
      }
      continue;
    }
    if (TRACEABILITY_BLOCKS.has(name)) {
      if (args) {
        pushError(block, bStrings.errors.unexpectedArgs(name, args));
        continue;
      }
      const ab = bStrings.acceptance;
      const matrix = context.traceability;
      const rows2 = (matrix?.features ?? []).map((f) => {
        const casesText = f.caseIds.length > 0 ? f.caseIds.join(", ") : "\u2014";
        let manualText = "\u2014";
        if (f.manualRefs !== null) {
          const labels = [];
          const seenLabels = /* @__PURE__ */ new Set();
          for (const r of f.manualRefs) {
            const manuals = (context.documents ?? []).filter(isUserManual);
            const code = manuals.length > 1 ? manuals.find((d) => d.type === (r.document ?? "manual-usuario"))?.code : void 0;
            const label = r.missing || !r.heading ? ab.traceManualMissing : code ? `${r.heading} (${code})` : r.heading;
            if (!seenLabels.has(label)) {
              seenLabels.add(label);
              labels.push(label);
            }
          }
          manualText = labels.join("\n");
        }
        const counts = {
          total: f.cases.length,
          pass: f.cases.filter((c) => c.result === "pass").length,
          fail: f.cases.filter((c) => c.result === "fail").length,
          na: f.cases.filter((c) => c.result === "na").length,
          pending: f.cases.filter((c) => c.result === "pending").length
        };
        const findingsText = f.findingIds.length > 0 ? f.findingIds.join(", ") : "\u2014";
        return [
          f.name ? `${f.id}: ${f.name}` : f.id,
          casesText,
          manualText,
          ab.traceResult(counts),
          findingsText
        ];
      });
      expanded.push(
        table(
          block.line,
          ab.traceCaption,
          ab.traceHeaders,
          rows2.length > 0 ? rows2 : [[bStrings.emptyBlock, "", "", "", ""]]
        )
      );
      continue;
    }
    const factsBlock = renderFactsBlock(name, args, context.facts, locale, block.raw);
    if (factsBlock) {
      if (!factsBlock.ok) {
        pushError(block, factsBlock.error);
        continue;
      }
      const ft = factsBlock.table;
      for (const message of ft.notices) {
        ast.notices = [...ast.notices ?? [], { code: "facts-uncertain", line: block.line, message }];
      }
      expanded.push(table(block.line, ft.caption, ft.headers, ft.rows));
      continue;
    }
    pushError(block, bStrings.errors.unknownBlock(block.raw));
  }
  ast.blocks = expanded;
  ast.counts.tables = expanded.filter((b) => b.type === "table").length;
  ast.counts.figures = expanded.filter((b) => b.type === "figure").length;
  return errors;
}
function applyGeneratedCover(parsed, pkg, doc, context, varErrors) {
  if (pkg.mode !== "manifest" || !pkg.manifest) {
    return;
  }
  const locale = pkg.manifest.locale;
  const manifestFile = pkg.configFile;
  const docIdx = pkg.documents.findIndex((d) => d.type === doc.type);
  const docPathPrefix = docIdx >= 0 ? `documents[${docIdx}]` : `documents[${doc.type}]`;
  const rManifest = (text3, fieldPath2) => context ? resolveFieldText(text3, `${manifestFile} (${fieldPath2})`, context, locale, varErrors) : text3;
  if (!parsed.cover.title) {
    parsed.cover.title = rManifest(doc.title, `${docPathPrefix}.title`);
  }
  if (!parsed.cover.subtitle && pkg.manifest.delivery) {
    parsed.cover.subtitle = rManifest(pkg.manifest.delivery.product.name, "delivery.product.name");
  }
  if (parsed.cover.metadata.length > 0) {
    return;
  }
  const strings = getStrings(locale);
  const labels = strings.coverLabels;
  const delivery = pkg.manifest.delivery;
  const push = (key, value) => {
    parsed.cover.metadata.push({
      key,
      value,
      inlines: [{ type: "text", text: value }],
      line: 0
    });
  };
  push(labels.code, doc.code);
  push(labels.version, doc.version);
  push(labels.date, rManifest(delivery.dates.delivery, "delivery.dates.delivery"));
  if (doc.audience) {
    push(labels.audience, rManifest(doc.audience, `${docPathPrefix}.audience`));
  } else if (delivery.client.organization && !delivery.internal) {
    push(labels.audience, rManifest(delivery.client.organization, "delivery.client.organization"));
  }
  push(labels.preparedBy, rManifest(delivery.provider.name, "delivery.provider.name"));
  if (delivery.approver && !delivery.internal) {
    const approverName = rManifest(delivery.approver.name, "delivery.approver.name");
    const approverText = delivery.approver.role ? `${approverName} (${rManifest(delivery.approver.role, "delivery.approver.role")})` : approverName;
    push(labels.approvedBy, approverText);
  }
  push(labels.status, strings.documentStatuses[doc.status]);
  if (delivery.source?.commit) {
    push(labels.commit, rManifest(delivery.source.commit, "delivery.source.commit"));
  }
}
function prepareDocument(pkg, doc, source, data) {
  const locale = pkg.config.locale;
  const context = buildVariableContext(
    pkg,
    doc,
    data.findings,
    data.results,
    data.dependencies ?? void 0,
    data.dependencyNotes
  );
  const schemaData = data.schema !== void 0 ? data.schema : loadSchemaData(pkg.dir, locale);
  if (schemaData) {
    context.schema = schemaData;
    context.schemaNotes = data.schemaNotes ?? loadSchemaNotes(pkg.dir, locale);
  }
  const apiData = data.api !== void 0 ? data.api : loadApiData(pkg.dir, locale);
  if (apiData) {
    context.api = apiData;
    context.apiNotes = data.apiNotes ?? loadApiNotes(pkg.dir, locale);
  }
  let factsData = null;
  try {
    factsData = data.facts !== void 0 ? data.facts : loadFactsData(pkg.dir);
  } catch {
    factsData = null;
  }
  if (factsData) context.facts = factsData;
  try {
    context.decisions = readDecisions(pkg.dir, locale);
  } catch {
  }
  const { markdown: resolvedMarkdown, errors: varErrors } = resolveVariables(source, context, locale);
  const parsed = parseManual(resolvedMarkdown);
  const acceptanceCases = doc.type === ACCEPTANCE_DOCUMENT_TYPE ? extractAcceptanceCases(parsed.blocks) : [];
  if (doc.type === ACCEPTANCE_DOCUMENT_TYPE) {
    let acceptanceData = null;
    try {
      acceptanceData = data.acceptance !== void 0 ? data.acceptance : loadAcceptance(pkg.dir).data;
    } catch {
      acceptanceData = null;
    }
    context.acceptance = { cases: acceptanceCases, data: acceptanceData ?? { cases: {}, observations: [] } };
  }
  const usesTrace = parsed.blocks.some((b) => b.type === "data_block" && TRACEABILITY_BLOCKS.has(b.name));
  if (usesTrace) {
    context.traceability = buildTraceability(pkg, {
      ...doc.type === ACCEPTANCE_DOCUMENT_TYPE ? { sourceMarkdown: source.markdown } : {},
      acceptance: doc.type === ACCEPTANCE_DOCUMENT_TYPE ? context.acceptance?.data ?? null : data.acceptance
    });
  }
  const section = buildSectionResolver(pkg, doc, () => parsed);
  context.flow = { docDir: doc.dir, pkgDir: pkg.dir, section };
  const blockErrors = resolveDataBlocks(parsed, source, context, varErrors);
  const listed = new Set(parsed.blocks.flatMap((b) => b.type === "table" && b.flow ? [b.flow] : []));
  for (const figure of flowFigures(doc.dir, parsed)) {
    if (listed.has(figure.source) || !fs18.existsSync(figure.source)) continue;
    for (const target of missingSections(figure.source, locale, section)) {
      const at = source.mapLine(figure.line);
      blockErrors.push({
        file: at.file,
        line: at.line ?? figure.line,
        block: figure.path,
        message: `${figure.path}: ${flowStrings(locale).errors.sectionMissing(target.anchor, target.docKey)}`
      });
    }
  }
  applyGeneratedCover(parsed, pkg, doc, context, varErrors);
  const varIssues = varErrors.map((err) => ({
    code: "unresolved-variable",
    file: err.file,
    line: err.line,
    message: err.message
  }));
  const blockIssues = blockErrors.map((err) => ({
    code: "invalid-block",
    file: err.file,
    line: err.line,
    message: err.message
  }));
  return { resolvedMarkdown, parsed, varIssues, blockIssues, generatedDiagrams: context.generatedDiagrams ?? {}, acceptanceCases };
}

// src/shared-images.ts
function normalizeImagePath(p) {
  const resolved = path22.resolve(p);
  return process.platform === "win32" ? resolved.toLowerCase() : resolved;
}
function assetOwnerDir(imagePath) {
  let dir = path22.dirname(path22.resolve(imagePath));
  while (path22.dirname(dir) !== dir) {
    if (path22.basename(dir).toLowerCase() === "assets") return path22.dirname(dir);
    dir = path22.dirname(dir);
  }
  return null;
}
function imagesUsedBySiblings(docDir) {
  const used = /* @__PURE__ */ new Set();
  const own = normalizeImagePath(docDir);
  const prefix = normalizeImagePath(path22.join(docDir, "assets")) + path22.sep;
  const parent = path22.dirname(path22.resolve(docDir));
  for (const entry2 of fs19.readdirSync(parent, { withFileTypes: true })) {
    const dir = path22.join(parent, entry2.name);
    if (!entry2.isDirectory() || normalizeImagePath(dir) === own) continue;
    let markdown;
    try {
      markdown = loadDocumentSource(dir, entry2.name)?.markdown;
    } catch {
      continue;
    }
    if (!markdown) continue;
    for (const block of parseManual(markdown).blocks) {
      if (block.type !== "figure") continue;
      for (const img of block.images) {
        const abs = normalizeImagePath(resolveFigureImagePath(dir, img.path));
        if (abs.startsWith(prefix)) used.add(abs);
      }
    }
  }
  return used;
}

// src/diagrams/flow/sources.ts
var markPath = (imagePath) => `${imagePath}.mark.json`;
var sha = (data) => createHash4("sha256").update(data).digest("hex");
function writeMark(imagePath, box2) {
  if (!box2) {
    fs20.rmSync(markPath(imagePath), { force: true });
    return;
  }
  const round = (n) => Math.round(n * 1e3) / 1e3;
  const mark = { x: round(box2.x), y: round(box2.y), width: round(box2.width), height: round(box2.height) };
  fs20.writeFileSync(markPath(imagePath), `${JSON.stringify({ imageSha256: sha(fs20.readFileSync(imagePath)), mark }, null, 2)}
`, "utf8");
}
function readMark(imagePath) {
  try {
    const raw = JSON.parse(fs20.readFileSync(markPath(imagePath), "utf8"));
    const m = raw.mark;
    if (!m || ![m.x, m.y, m.width, m.height].every((n) => Number.isFinite(n))) return { box: null, outdated: false };
    if (raw.imageSha256 !== sha(fs20.readFileSync(imagePath))) return { box: null, outdated: true };
    return { box: { x: m.x, y: m.y, ancho: m.width, alto: m.height }, outdated: false };
  } catch {
    return { box: null, outdated: false };
  }
}
function flowOwnerDir(sourcePath) {
  const dir = path23.dirname(path23.resolve(sourcePath));
  return path23.basename(dir).toLowerCase() === "diagramas" ? path23.dirname(dir) : dir;
}
function isInside(root, target) {
  const real = (p) => {
    try {
      return fs20.realpathSync.native(p);
    } catch {
      return path23.resolve(p);
    }
  };
  const rel = path23.relative(real(root), real(target));
  return rel === "" || !rel.startsWith("..") && !path23.isAbsolute(rel);
}
function resolveCapture(sourcePath, capture) {
  const owner = flowOwnerDir(sourcePath);
  const bare = !/[\\/]/.test(capture);
  return path23.resolve(owner, bare ? path23.join("assets", capture) : capture);
}
function flowCaptures(sourcePath) {
  try {
    const raw = YAML13.parse(fs20.readFileSync(sourcePath, "utf8"));
    if (!Array.isArray(raw?.pasos)) return [];
    return raw.pasos.flatMap((p) => {
      const c = p && typeof p === "object" ? p.captura : void 0;
      return typeof c === "string" && c.trim() ? [resolveCapture(sourcePath, c.trim())] : [];
    });
  } catch {
    return [];
  }
}
function loadFlow(sourcePath, locale) {
  const spec = parseFlow(fs20.readFileSync(sourcePath, "utf8"), locale);
  if (spec.tipo !== "recorrido") return { spec, screens: [] };
  const s2 = flowStrings(locale);
  const ownerDir = flowOwnerDir(sourcePath);
  const assets = path23.join(ownerDir, "assets");
  const docsParent = path23.dirname(ownerDir);
  const problems = [];
  const screens = [];
  spec.pasos.forEach((step, i) => {
    const file = resolveCapture(sourcePath, step.captura);
    const fail = (message) => problems.push(`  - ${s2.errors.step(i + 1)}: ${message}`);
    const siblingOwner = assetOwnerDir(file);
    const allowedSibling = siblingOwner !== null && isInside(docsParent, siblingOwner) && isInside(path23.join(siblingOwner, "assets"), file);
    if (!isInside(assets, file) && !allowedSibling) return fail(s2.errors.captureOutside(step.captura));
    if (!fs20.existsSync(file)) return fail(s2.errors.captureMissing(step.captura));
    let size;
    try {
      size = imageSize(fs20.readFileSync(file));
    } catch {
      return fail(s2.errors.captureNotImage(step.captura));
    }
    if (!size.width || !size.height || size.type !== "png" && size.type !== "jpg") return fail(s2.errors.captureNotImage(step.captura));
    const recorded = readMark(file);
    const mark = recorded.box ?? step.marca ?? null;
    const crop = step.recorte;
    if (mark && crop) {
      const cx = mark.x + mark.ancho / 2;
      const cy = mark.y + mark.alto / 2;
      if (cx < crop.x || cx > crop.x + crop.ancho || cy < crop.y || cy > crop.y + crop.alto) return fail(s2.errors.markOutsideCrop());
    }
    screens.push({ ...step, file, width: size.width, height: size.height, mark, markOutdated: recorded.outdated });
  });
  if (problems.length > 0) throw new FlowError(problems);
  return { spec, screens };
}
function hashFlowSource(sourcePath) {
  const parts = [fs20.readFileSync(sourcePath, "utf8").replace(/\r\n?/g, "\n")];
  for (const file of flowCaptures(sourcePath)) {
    parts.push(path23.basename(file), fs20.existsSync(file) ? sha(fs20.readFileSync(file)) : "missing");
    if (fs20.existsSync(markPath(file))) parts.push(fs20.readFileSync(markPath(file), "utf8").replace(/\r\n?/g, "\n"));
  }
  return sha(parts.join("\0"));
}

// src/diagrams/paths.ts
var DIAGRAM_SCALE = 2;
var DIAGRAM_DIRNAME = "diagramas";
function diagramKind(filePath) {
  const lower = filePath.toLowerCase();
  if (lower.endsWith(".mmd")) return "mermaid";
  if (lower.endsWith(".drawio")) return "drawio";
  if (lower.endsWith(".flujo.yaml")) return "flow";
  return null;
}
function isDiagramSource(filePath) {
  return diagramKind(filePath) !== null;
}
function diagramPngPath(sourcePath, variant = "portrait") {
  return variant === "wide" && diagramKind(sourcePath) === "flow" ? `${sourcePath}.wide.png` : `${sourcePath}.png`;
}
function diagramMetaPath(sourcePath, variant = "portrait") {
  return `${diagramPngPath(sourcePath, variant)}.json`;
}
function hashDiagramText(content) {
  return createHash5("sha256").update(content.replace(/\r\n?/g, "\n"), "utf8").digest("hex");
}
function hashDiagramSource(sourcePath) {
  if (diagramKind(sourcePath) === "flow") return hashFlowSource(sourcePath);
  return hashDiagramText(fs21.readFileSync(sourcePath, "utf8"));
}
function readDiagramMeta(sourcePath, variant = "portrait") {
  try {
    const raw = JSON.parse(fs21.readFileSync(diagramMetaPath(sourcePath, variant), "utf8"));
    if (typeof raw.sourceSha256 !== "string") return null;
    return {
      sourceSha256: raw.sourceSha256,
      renderer: typeof raw.renderer === "string" ? raw.renderer : "",
      scale: typeof raw.scale === "number" ? raw.scale : DIAGRAM_SCALE
    };
  } catch {
    return null;
  }
}
function diagramState(sourcePath, variant = "portrait") {
  if (!fs21.existsSync(diagramPngPath(sourcePath, variant))) return "missing";
  const meta = readDiagramMeta(sourcePath, variant);
  if (!meta) return "stale";
  return meta.sourceSha256 === hashDiagramSource(sourcePath) ? "fresh" : "stale";
}

// src/manual/parse.ts
var META_RE = /^\*\*(.+?):\*\*\s*(.+)$/;
var LOOKUP_MARKER_RE = /^(?:Tipo:\s*consulta|Type:\s*lookup)$/i;
var HEADING_RE = /^(#{1,6})\s+(.*?)(?:\s*\{#([\w-]+)\})?$/;
var NUM_LIST_RE = /^(\s*)(\d+)\.\s+(.*)$/;
var BUL_LIST_RE = /^(\s*)[-*]\s+(.*)$/;
var IMG_RE = /^!\[(.*?)\]\((.+?)\)\s*$/;
var IMG_ROW_RE = /^(?:!\[[^\]]*\]\([^()]+\)\s*){2,}$/;
var IMG_ROW_ITEM_RE = /!\[([^\]]*)\]\(([^()]+)\)/g;
var CALLOUT_RE = /^>\s*\*\*([^:*]+):\*\*\s*(.*)$/;
var TABLE_CAPTION_RE = /^(?:Tabla|Table):\s*(.+)$/;
var TABLE_SEP_RE = /^\|?[\s:|-]+\|?$/;
var DATA_BLOCK_RE = /^\[\[([A-Za-zÀ-ÿ0-9_-]+)(?:\s+(.+?))?\]\]$/;
var UNICODE_WS_RE = /\s/;
var UNICODE_PUNCT_RE = /[\p{P}\p{S}]/u;
function isLeftFlanking(text3, start, end) {
  const before = start === 0 ? " " : text3[start - 1];
  const after = end >= text3.length ? " " : text3[end];
  if (UNICODE_WS_RE.test(after)) return false;
  if (!UNICODE_PUNCT_RE.test(after)) return true;
  return UNICODE_WS_RE.test(before) || UNICODE_PUNCT_RE.test(before);
}
function isRightFlanking(text3, start, end) {
  const before = start === 0 ? " " : text3[start - 1];
  const after = end >= text3.length ? " " : text3[end];
  if (UNICODE_WS_RE.test(before)) return false;
  if (!UNICODE_PUNCT_RE.test(before)) return true;
  return UNICODE_WS_RE.test(after) || UNICODE_PUNCT_RE.test(after);
}
function unescapeAsterisks(text3) {
  return text3.replace(/\\\*/g, "*");
}
function findClosingAsterisks(text3, from, count) {
  let j = from;
  while (j < text3.length) {
    const ch = text3[j];
    if (ch === "\\" && text3[j + 1] === "*") {
      j += 2;
      continue;
    }
    if (ch === "`") {
      const closeTick = text3.indexOf("`", j + 1);
      if (closeTick !== -1) {
        j = closeTick + 1;
        continue;
      }
    }
    if (ch === "*") {
      let runEnd = j;
      while (runEnd < text3.length && text3[runEnd] === "*") runEnd++;
      const runLen = runEnd - j;
      if (count === 2 && runLen >= 2 && isRightFlanking(text3, j, j + 2)) {
        return j;
      }
      if (count === 1 && runLen === 1 && isRightFlanking(text3, j, j + 1)) {
        return j;
      }
      j = runEnd;
      continue;
    }
    j++;
  }
  return -1;
}
function matchLink(text3, start) {
  if (text3[start] !== "[") return null;
  let closeBracket = -1;
  for (let j = start + 1; j < text3.length; j++) {
    if (text3[j] === "\\" && j + 1 < text3.length) {
      j++;
      continue;
    }
    if (text3[j] === "]") {
      closeBracket = j;
      break;
    }
  }
  if (closeBracket === -1 || text3[closeBracket + 1] !== "(") return null;
  let depth = 1;
  let closeParen = -1;
  for (let j = closeBracket + 2; j < text3.length; j++) {
    const ch = text3[j];
    if (ch === "(") depth++;
    else if (ch === ")") {
      depth--;
      if (depth === 0) {
        closeParen = j;
        break;
      }
    }
  }
  if (closeParen === -1) return null;
  const label = unescapeAsterisks(text3.slice(start + 1, closeBracket));
  const url = text3.slice(closeBracket + 2, closeParen).trim();
  if (!url) return null;
  return { label, url, end: closeParen + 1 };
}
function unescapeBraces(text3) {
  return text3.replace(/\\\{\{/g, "{{");
}
function emphasisNodes(inner, kind) {
  const out = [];
  const re = /`([^`]+)`/g;
  let last = 0;
  let m;
  while ((m = re.exec(inner)) !== null) {
    if (m.index > last) out.push({ type: kind, text: unescapeAsterisks(inner.slice(last, m.index)) });
    out.push({ type: "code", text: unescapeBraces(m[1]), ...kind === "bold" ? { bold: true } : { italic: true } });
    last = m.index + m[0].length;
  }
  if (last < inner.length) out.push({ type: kind, text: unescapeAsterisks(inner.slice(last)) });
  return out.length > 0 ? out : [{ type: kind, text: unescapeAsterisks(inner) }];
}
function parseInline(text3) {
  const nodes = [];
  let textBuf = "";
  const flushText = () => {
    if (textBuf) {
      nodes.push({ type: "text", text: textBuf });
      textBuf = "";
    }
  };
  let i = 0;
  while (i < text3.length) {
    const ch = text3[i];
    if (ch === "\\" && text3[i + 1] === "*") {
      textBuf += "*";
      i += 2;
      continue;
    }
    if (ch === "`") {
      const closeTick = text3.indexOf("`", i + 1);
      if (closeTick !== -1) {
        flushText();
        nodes.push({ type: "code", text: unescapeBraces(text3.slice(i + 1, closeTick)) });
        i = closeTick + 1;
        continue;
      }
      textBuf += ch;
      i++;
      continue;
    }
    if (ch === "[") {
      const link = matchLink(text3, i);
      if (link) {
        flushText();
        nodes.push({ type: "link", text: link.label, url: link.url });
        i = link.end;
        continue;
      }
      textBuf += ch;
      i++;
      continue;
    }
    if (ch === "*") {
      let runEnd = i;
      while (runEnd < text3.length && text3[runEnd] === "*") runEnd++;
      const runLen = runEnd - i;
      if (runLen >= 2 && isLeftFlanking(text3, i, i + 2)) {
        const closeIdx = findClosingAsterisks(text3, i + 2, 2);
        if (closeIdx !== -1 && closeIdx > i + 2) {
          flushText();
          nodes.push(...emphasisNodes(text3.slice(i + 2, closeIdx), "bold"));
          i = closeIdx + 2;
          continue;
        }
      }
      if (runLen === 1 && isLeftFlanking(text3, i, i + 1)) {
        const closeIdx = findClosingAsterisks(text3, i + 1, 1);
        if (closeIdx !== -1 && closeIdx > i + 1) {
          flushText();
          nodes.push(...emphasisNodes(text3.slice(i + 1, closeIdx), "italic"));
          i = closeIdx + 1;
          continue;
        }
      }
      textBuf += text3.slice(i, runEnd);
      i = runEnd;
      continue;
    }
    textBuf += ch;
    i++;
  }
  flushText();
  return nodes;
}
function parseFigureImages(rawSpec, lineNum, problems) {
  const parts = rawSpec.split("|").map((p) => p.trim()).filter(Boolean);
  return parts.map((part) => {
    const atIdx = part.indexOf("@");
    if (atIdx === -1) {
      return { path: part };
    }
    const imgPath = part.slice(0, atIdx).trim();
    const cropSpec = part.slice(atIdx + 1).trim();
    const coords = cropSpec.split(",").map((s2) => Number(s2.trim()));
    if (coords.length !== 4 || coords.some((n) => !Number.isFinite(n)) || coords[0] < 0 || coords[1] < 0 || coords[2] > 100 || coords[3] > 100 || coords[0] >= coords[2] || coords[1] >= coords[3]) {
      problems.push({
        line: lineNum,
        message: `Invalid crop specification "${cropSpec}" for image "${imgPath}". Expected "@x1,y1,x2,y2" percentages with 0 <= x1 < x2 <= 100 and 0 <= y1 < y2 <= 100.`
      });
      return { path: imgPath };
    }
    return {
      path: imgPath,
      crop: {
        x1: coords[0],
        y1: coords[1],
        x2: coords[2],
        y2: coords[3]
      }
    };
  });
}
function resolveFigureImagePath(manualDir, imagePath, variant = "portrait") {
  const source = resolveFigureSourcePath(manualDir, imagePath);
  return isDiagramSource(source) ? diagramPngPath(source, variant) : source;
}
function resolveFigureSourcePath(manualDir, imagePath) {
  const direct = path24.resolve(manualDir, imagePath);
  if (fs22.existsSync(direct)) {
    return direct;
  }
  const hasDirPart = imagePath.includes("/") || imagePath.includes("\\");
  if (!hasDirPart && !path24.isAbsolute(imagePath)) {
    const inAssets = path24.resolve(manualDir, "assets", imagePath);
    if (fs22.existsSync(inAssets)) {
      return inAssets;
    }
  }
  return direct;
}
function collectInternalLinks(inlines, line, target) {
  for (const node of inlines) {
    if (node.type === "link" && node.url.startsWith("#")) {
      target.push({ id: node.url.slice(1), line });
    }
  }
}
function splitTableRow(row) {
  let trimmed = row.trim();
  if (trimmed.startsWith("|")) trimmed = trimmed.slice(1);
  if (trimmed.endsWith("|")) trimmed = trimmed.slice(0, -1);
  return trimmed.split("|").map((cell) => cell.trim().replace(/¦/g, "|"));
}
function isBodyStart(trimmed) {
  return trimmed.startsWith("## ") || /^(`{3,}|~{3,})/.test(trimmed) || trimmed === "[[TOC]]" || trimmed === "[[FIGURAS]]" || trimmed === "[[FIGURES]]" || trimmed === "[[TABLAS]]" || trimmed === "[[TABLES]]" || DATA_BLOCK_RE.test(trimmed);
}
function parseManual(markdown) {
  const lines = markdown.replace(/\r\n/g, "\n").replace(/\r/g, "\n").split("\n");
  const problems = [];
  const blocks = [];
  const cover = {
    title: "",
    subtitle: "",
    metadata: []
  };
  const anchorLines = /* @__PURE__ */ new Map();
  const internalLinks = [];
  let i = 0;
  while (i < lines.length && !isBodyStart(lines[i].trim())) {
    const lineNum = i + 1;
    const trimmed = lines[i].trim();
    if (trimmed.startsWith("# ")) {
      const value = trimmed.slice(2).trim();
      if (!cover.title) {
        cover.title = value;
      } else if (!cover.subtitle) {
        cover.subtitle = value;
      } else {
        problems.push({
          line: lineNum,
          message: 'Unexpected extra "# " heading in cover (only title and subtitle are supported).'
        });
      }
    } else {
      const metaMatch = META_RE.exec(trimmed);
      if (metaMatch) {
        const key = metaMatch[1].trim();
        const value = metaMatch[2].trim();
        const inlines = parseInline(value);
        collectInternalLinks(inlines, lineNum, internalLinks);
        cover.metadata.push({
          key,
          value,
          inlines,
          line: lineNum
        });
      }
    }
    i++;
  }
  let paraBuf = [];
  let paraStartLine = 0;
  let pendingTableCaption = null;
  const flushPara = () => {
    if (paraBuf.length > 0) {
      const joined = paraBuf.map((s2) => s2.trim()).join(" ");
      const inlines = parseInline(joined);
      collectInternalLinks(inlines, paraStartLine, internalLinks);
      blocks.push({
        type: "paragraph",
        inlines,
        line: paraStartLine
      });
      paraBuf = [];
      paraStartLine = 0;
    }
  };
  const warnDanglingTableCaption = () => {
    if (pendingTableCaption) {
      problems.push({
        line: pendingTableCaption.line,
        message: `Table caption "${pendingTableCaption.text}" is not followed by a Markdown table.`
      });
      pendingTableCaption = null;
    }
  };
  while (i < lines.length) {
    const raw = lines[i];
    const trimmed = raw.trim();
    const lineNum = i + 1;
    if (!trimmed || trimmed === "---") {
      flushPara();
      i++;
      continue;
    }
    if (trimmed === "<!-- salto -->" || trimmed === "<!-- pagebreak -->") {
      flushPara();
      warnDanglingTableCaption();
      blocks.push({ type: "page_break", line: lineNum });
      i++;
      continue;
    }
    if (trimmed.startsWith("<!--")) {
      flushPara();
      const startLine = lineNum;
      while (i < lines.length && !lines[i].includes("-->")) {
        i++;
      }
      if (i >= lines.length) {
        problems.push({ line: startLine, message: "Unclosed HTML comment." });
        break;
      }
      i++;
      continue;
    }
    if (trimmed === "[[TOC]]") {
      flushPara();
      warnDanglingTableCaption();
      blocks.push({ type: "toc", line: lineNum });
      i++;
      continue;
    }
    if (trimmed === "[[FIGURAS]]" || trimmed === "[[FIGURES]]") {
      flushPara();
      warnDanglingTableCaption();
      blocks.push({ type: "list_of_figures", line: lineNum });
      i++;
      continue;
    }
    if (trimmed === "[[TABLAS]]" || trimmed === "[[TABLES]]") {
      flushPara();
      warnDanglingTableCaption();
      blocks.push({ type: "list_of_tables", line: lineNum });
      i++;
      continue;
    }
    const dataBlockMatch = DATA_BLOCK_RE.exec(trimmed);
    if (dataBlockMatch) {
      flushPara();
      warnDanglingTableCaption();
      blocks.push({
        type: "data_block",
        name: dataBlockMatch[1],
        args: dataBlockMatch[2]?.trim() || void 0,
        raw: trimmed,
        line: lineNum
      });
      i++;
      continue;
    }
    const fenceMatch = /^(`{3,}|~{3,})/.exec(trimmed);
    if (fenceMatch) {
      flushPara();
      warnDanglingTableCaption();
      const fenceMarker = fenceMatch[1];
      const fenceChar = fenceMarker[0];
      const fenceLen = fenceMarker.length;
      const closeFenceRe = new RegExp(`^${fenceChar}{${fenceLen},}\\s*$`);
      const language = trimmed.slice(fenceLen).trim().split(/\s+/)[0] || void 0;
      const codeLines = [];
      const startLine = lineNum;
      i++;
      let closed = false;
      while (i < lines.length) {
        if (closeFenceRe.test(lines[i].trim())) {
          closed = true;
          i++;
          break;
        }
        codeLines.push(lines[i].trimEnd());
        i++;
      }
      if (!closed) {
        problems.push({ line: startLine, message: "Unclosed fenced code block." });
      }
      blocks.push({
        type: "code_block",
        lines: codeLines,
        language,
        line: startLine
      });
      continue;
    }
    const tableCapMatch = TABLE_CAPTION_RE.exec(trimmed);
    if (tableCapMatch) {
      flushPara();
      warnDanglingTableCaption();
      pendingTableCaption = { text: tableCapMatch[1].trim(), line: lineNum };
      i++;
      continue;
    }
    if (paraBuf.length === 0 && LOOKUP_MARKER_RE.test(trimmed)) {
      const prev = blocks[blocks.length - 1];
      if (prev && prev.type === "heading" && !prev.lookup) {
        prev.lookup = true;
        i++;
        continue;
      }
    }
    const headingMatch = HEADING_RE.exec(trimmed);
    if (headingMatch) {
      flushPara();
      warnDanglingTableCaption();
      const hashes = headingMatch[1].length;
      const text3 = headingMatch[2].trim();
      const anchor2 = headingMatch[3] || void 0;
      if (hashes >= 2 && hashes <= 4) {
        if (anchor2) {
          const prevLine = anchorLines.get(anchor2);
          if (prevLine !== void 0) {
            problems.push({
              line: lineNum,
              message: `Duplicate heading anchor "#${anchor2}" (already defined on line ${prevLine}).`
            });
          } else {
            anchorLines.set(anchor2, lineNum);
          }
        }
        blocks.push({
          type: "heading",
          level: hashes,
          text: text3,
          anchor: anchor2,
          line: lineNum
        });
      } else {
        problems.push({
          line: lineNum,
          ...hashes >= 5 ? { code: "heading-level-unsupported" } : {},
          message: `Unsupported heading level ${hashes} ("${trimmed}"). Use ##, ###, or #### in body.`
        });
      }
      i++;
      continue;
    }
    if (IMG_ROW_RE.test(trimmed)) {
      flushPara();
      warnDanglingTableCaption();
      const rowId = lineNum;
      for (const item of trimmed.matchAll(IMG_ROW_ITEM_RE)) {
        const caption = item[1].trim();
        const imgPath = item[2].trim();
        if (!caption) {
          problems.push({ line: lineNum, message: `Figure "${imgPath}" is missing a caption.` });
        }
        const images = parseFigureImages(imgPath, lineNum, problems);
        const inlines = parseInline(caption);
        collectInternalLinks(inlines, lineNum, internalLinks);
        blocks.push({ type: "figure", caption, inlines, path: imgPath, images, rowId, line: lineNum });
      }
      i++;
      continue;
    }
    const imgMatch = IMG_RE.exec(trimmed);
    if (imgMatch) {
      flushPara();
      warnDanglingTableCaption();
      const caption = imgMatch[1].trim();
      const imgPath = imgMatch[2].trim();
      if (!caption) {
        problems.push({
          line: lineNum,
          message: `Figure "${imgPath}" is missing a caption.`
        });
      }
      const images = parseFigureImages(imgPath, lineNum, problems);
      const inlines = parseInline(caption);
      collectInternalLinks(inlines, lineNum, internalLinks);
      blocks.push({
        type: "figure",
        caption,
        inlines,
        path: imgPath,
        images,
        line: lineNum
      });
      i++;
      continue;
    }
    if (trimmed.startsWith(">")) {
      flushPara();
      warnDanglingTableCaption();
      const callMatch = CALLOUT_RE.exec(trimmed);
      if (!callMatch) {
        problems.push({
          line: lineNum,
          message: 'Unsupported blockquote syntax. Expected "> **Nota|Importante|Atenci\xF3n|Consejo:** text" (or Note|Important|Caution|Tip).'
        });
        i++;
        continue;
      }
      const keyword = callMatch[1].trim();
      const kind = parseCalloutKeyword(keyword);
      if (!kind) {
        problems.push({
          line: lineNum,
          message: `Unknown callout keyword "${keyword}". Allowed: Nota, Importante, Atenci\xF3n, Consejo (or Note, Important, Caution, Tip).`
        });
        i++;
        continue;
      }
      const parts = [callMatch[2].trim()];
      i++;
      while (i < lines.length && lines[i].trim().startsWith(">") && !CALLOUT_RE.test(lines[i].trim())) {
        const cont = lines[i].trim().replace(/^>\s?/, "").trim();
        if (cont) parts.push(cont);
        i++;
      }
      const inlines = parseInline(parts.filter(Boolean).join(" "));
      collectInternalLinks(inlines, lineNum, internalLinks);
      blocks.push({
        type: "callout",
        kind,
        inlines,
        line: lineNum
      });
      continue;
    }
    if (trimmed.startsWith("|")) {
      flushPara();
      const tableStartLine = lineNum;
      const rawRows = [];
      const rowLineNums = [];
      while (i < lines.length && lines[i].trim().startsWith("|")) {
        rawRows.push(lines[i].trim());
        rowLineNums.push(i + 1);
        i++;
      }
      if (rawRows.length < 2 || !TABLE_SEP_RE.test(rawRows[1])) {
        problems.push({
          line: tableStartLine,
          message: "Malformed Markdown table: expected a header row followed by a separator row (|---|)."
        });
        pendingTableCaption = null;
        continue;
      }
      const headerCells = splitTableRow(rawRows[0]).map((cell) => {
        const inlines = parseInline(cell);
        collectInternalLinks(inlines, rowLineNums[0], internalLinks);
        return { raw: cell, inlines };
      });
      const bodyRows = rawRows.slice(2).map((r, rIdx) => {
        const split = splitTableRow(r);
        const rLine = rowLineNums[rIdx + 2];
        return headerCells.map((_, colIdx) => {
          const cell = split[colIdx] ?? "";
          const inlines = parseInline(cell);
          collectInternalLinks(inlines, rLine, internalLinks);
          return { raw: cell, inlines };
        });
      });
      const caption = pendingTableCaption?.text;
      const captionLine = pendingTableCaption?.line;
      const captionInlines = caption ? parseInline(caption) : void 0;
      if (captionInlines) {
        collectInternalLinks(captionInlines, captionLine ?? tableStartLine, internalLinks);
      }
      pendingTableCaption = null;
      blocks.push({
        type: "table",
        caption,
        captionInlines,
        captionLine,
        headers: headerCells,
        rows: bodyRows,
        rowLines: rowLineNums.slice(2),
        line: tableStartLine
      });
      continue;
    }
    const numMatch = NUM_LIST_RE.exec(raw);
    const bulMatch = !numMatch ? BUL_LIST_RE.exec(raw) : null;
    if (numMatch || bulMatch) {
      flushPara();
      warnDanglingTableCaption();
      const ordered = Boolean(numMatch);
      const leadingSpaces = (numMatch ? numMatch[1] : bulMatch[1]).length;
      const rawLevel = Math.floor(leadingSpaces / 2);
      if (rawLevel > 1) {
        problems.push({
          line: lineNum,
          message: `List nesting level ${rawLevel + 1} exceeds maximum supported depth of 2 levels.`
        });
      }
      const level = rawLevel >= 1 ? 1 : 0;
      const text3 = (numMatch ? numMatch[3] : bulMatch[2]).trim();
      const inlines = parseInline(text3);
      collectInternalLinks(inlines, lineNum, internalLinks);
      blocks.push({
        type: "list_item",
        ordered,
        number: numMatch ? Number.parseInt(numMatch[2], 10) : void 0,
        level,
        inlines,
        line: lineNum
      });
      i++;
      continue;
    }
    warnDanglingTableCaption();
    if (paraBuf.length === 0) {
      paraStartLine = lineNum;
    }
    paraBuf.push(trimmed);
    i++;
  }
  flushPara();
  warnDanglingTableCaption();
  for (const link of internalLinks) {
    if (!link.id || !anchorLines.has(link.id)) {
      problems.push({
        line: link.line,
        message: `Internal link "#${link.id}" points to a non-existent heading anchor.`
      });
    }
  }
  const counts = {
    // Only numbered top-level chapters ("1. Intro"); indexes, annexes and front matter are not counted.
    chapters: blocks.filter((b) => b.type === "heading" && b.level === 2 && /^\d+(?:\.\d+)*\.?\s/.test(b.text.trim())).length,
    figures: blocks.filter((b) => b.type === "figure").length,
    tables: blocks.filter((b) => b.type === "table").length,
    callouts: blocks.filter((b) => b.type === "callout").length
  };
  return { cover, blocks, problems, counts };
}

// src/png-density.ts
import fs23 from "fs";
var CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 3988292384 ^ c >>> 1 : c >>> 1;
  return c >>> 0;
});
function crc32(bytes) {
  let c = 4294967295;
  for (const b of bytes) c = CRC_TABLE[(c ^ b) & 255] ^ c >>> 8;
  return (c ^ 4294967295) >>> 0;
}
var BASE_DPI = 96;
var PNG_SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
var METERS_PER_INCH = 0.0254;
function pngPixelRatio(buffer) {
  if (buffer.length < 16 || !buffer.subarray(0, 8).equals(PNG_SIGNATURE)) return 1;
  let offset = 8;
  while (offset + 8 <= buffer.length) {
    const length = buffer.readUInt32BE(offset);
    const type = buffer.toString("latin1", offset + 4, offset + 8);
    if (type === "pHYs" && length >= 9) {
      const ppm = buffer.readUInt32BE(offset + 8);
      const unit = buffer[offset + 16];
      if (unit !== 1 || ppm === 0) return 1;
      const ratio = ppm * METERS_PER_INCH / BASE_DPI;
      return ratio > 1.05 ? ratio : 1;
    }
    if (type === "IDAT" || type === "IEND") return 1;
    offset += 12 + length;
  }
  return 1;
}
function withPixelRatio(buffer, ratio) {
  if (!buffer.subarray(0, 8).equals(PNG_SIGNATURE)) return buffer;
  const chunks = [buffer.subarray(0, 8)];
  let offset = 8;
  let inserted = false;
  const ppm = Math.round(BASE_DPI * ratio / METERS_PER_INCH);
  const data = Buffer.alloc(9);
  data.writeUInt32BE(ppm, 0);
  data.writeUInt32BE(ppm, 4);
  data[8] = 1;
  const typeAndData = Buffer.concat([Buffer.from("pHYs", "latin1"), data]);
  const chunk = Buffer.alloc(12 + 9);
  chunk.writeUInt32BE(9, 0);
  typeAndData.copy(chunk, 4);
  chunk.writeUInt32BE(crc32(typeAndData), 17);
  while (offset + 8 <= buffer.length) {
    const length = buffer.readUInt32BE(offset);
    const type = buffer.toString("latin1", offset + 4, offset + 8);
    const end = offset + 12 + length;
    if (type === "pHYs") {
      offset = end;
      continue;
    }
    if (!inserted && type === "IDAT") {
      chunks.push(chunk);
      inserted = true;
    }
    chunks.push(buffer.subarray(offset, end));
    offset = end;
  }
  return Buffer.concat(chunks);
}
function setFilePixelRatio(file, ratio) {
  fs23.writeFileSync(file, withPixelRatio(fs23.readFileSync(file), ratio));
}

export {
  getStrings,
  planWords,
  handoverConfigSchema,
  ConfigError,
  loadConfig,
  ACCEPTANCE_FILENAME,
  OBSERVATION_SEVERITIES,
  OBSERVATION_STATUSES,
  acceptanceFileSchema,
  AcceptanceError,
  sha256Buffer,
  acceptancePath,
  parseAcceptanceText,
  loadAcceptance,
  buildAcceptanceView,
  PLAN_PARTS,
  DESTINATIONS,
  supportContact,
  temporaryEnvironment,
  partStatus,
  PART_DOCUMENTS,
  partOfBlock,
  REVISE_PREFIX,
  TOOL_ENV_VARS,
  setConfiguredTools,
  resolveToolOverride,
  homeDir,
  installHint,
  MANIFEST_FILENAME,
  LEGACY_CONFIG_FILENAME,
  DOCUMENT_TYPES,
  CUSTOM_DOCUMENT_TYPE,
  MANUAL_VIEWS,
  isManualView,
  DOCUMENT_CATALOG,
  isDocumentType,
  isUserManual,
  documentKind,
  resolveDocumentEntry,
  customDocumentProblems,
  getDocumentOutputFilename,
  DEFAULT_ATTENTION_LICENSES,
  createManifestSchema,
  hasPackageManifest,
  loadPackage,
  addDocumentToManifest,
  setManualFields,
  setDocumentIncluded,
  DEFAULT_MANIFEST_YAML,
  buildManifestYamlFromLegacy,
  DIAGRAM_SCALE,
  DIAGRAM_DIRNAME,
  diagramKind,
  isDiagramSource,
  diagramPngPath,
  diagramMetaPath,
  hashDiagramText,
  hashDiagramSource,
  readDiagramMeta,
  diagramState,
  resolveFigureImagePath,
  resolveFigureSourcePath,
  parseManual,
  buildTraceability,
  readGitInfo,
  sameCodeTree,
  vendorOf,
  matchesPackagePattern,
  groupUnresolvedLicenses,
  DATA_DIRNAME,
  DEPENDENCIES_FILENAME,
  DEPENDENCIES_REL_PATH,
  NOTES_DIRNAME,
  DEPENDENCIES_NOTES_FILENAME,
  DEPENDENCIES_NOTES_REL_PATH,
  dependenciesDataSchema,
  dependenciesNotesSchema,
  lookupPackagePurpose,
  applyLicenseOverrides,
  DependenciesError,
  isSkippedOptional,
  normalizeLicense,
  isAttentionLicense,
  mostlyUnlicensed,
  summarizeDependencies,
  extractDependencies,
  refreshSbomExports,
  loadDependenciesData,
  loadDependenciesNotes,
  isProcessAlive,
  killProcessTree,
  trackProcess,
  ensureProcessGone,
  onProcessExit,
  runTracked,
  spawnTrackedStream,
  SCHEMA_REL_PATH,
  SCHEMA_NOTES_REL_PATH,
  schemaNotesSchema,
  schemaNeedsDocker,
  extractSchema,
  loadSchemaData,
  loadSchemaNotes,
  qualifiedTableName,
  hasMultipleSchemas,
  displayTableName,
  resolveSchemaTable,
  columnDescription,
  tableDescription,
  API_REL_PATH,
  API_NOTES_REL_PATH,
  apiNotesSchema,
  extractApi,
  loadApiData,
  loadApiNotes,
  operationKey,
  operationSummary,
  listRepoFiles,
  readText,
  valueLooksSecret,
  redactCommand,
  getFactsStrings,
  FACTS_REL_PATH,
  CONTEXT_REL_PATH,
  FACTS_BLOCK_NAMES,
  FactsError,
  extractFacts,
  loadFactsData,
  countUncertain,
  uncertainLines,
  FINDINGS_FILENAME,
  FINDING_STATUSES,
  createFindingSchema,
  FindingsError,
  loadFindings,
  summarizeFindings,
  RESULTS_DIRNAME,
  MAX_STORED_FAILURES,
  storedTestResultSchema,
  ResultsError,
  formatResultDate,
  importTestResults,
  loadAllResults,
  runCommand,
  runTestCommand,
  FileApiError,
  isDeniedSecretPath,
  readRepoFileSnippet,
  parseFileQuery,
  REVIEW_FILENAME,
  newReviewRequestSchema,
  patchReviewRequestSchema,
  ReviewValidationError,
  ReviewNotFoundError,
  ReviewConflictError,
  sha256Text,
  normalizeEtag,
  readDecisions,
  loadReviewFile,
  addReviewItem,
  dismissDecisions,
  updateReviewItem,
  flowStrings,
  FlowError,
  parseFlow,
  isFlowSource,
  flowFigures,
  completenessSources,
  flowInputs,
  countFlowSteps,
  sectionBlocks,
  listDocumentMarkdownFiles,
  loadDocumentSource,
  buildVariableContext,
  undecidedDeliveryData,
  resolveVariables,
  prepareDocument,
  normalizeImagePath,
  assetOwnerDir,
  imagesUsedBySiblings,
  writeMark,
  isInside,
  flowCaptures,
  loadFlow,
  pngPixelRatio,
  setFilePixelRatio
};
