# handover-kit

[![CI](https://github.com/csalhuaa/handover-kit/actions/workflows/ci.yml/badge.svg)](https://github.com/csalhuaa/handover-kit/actions/workflows/ci.yml)

Kit para preparar, con un agente de IA, el **paquete formal de entrega de un software** al cliente: manual de usuario, manual de despliegue, informe de verificación, acta de entrega y documentos complementarios. Los documentos salen en Word y PDF, son coherentes entre sí y se verifican contra el repositorio antes de firmar.

Nace de dos entregas reales: un manual de 119 páginas con 130 figuras y un paquete de 10 documentos. En las dos aparecieron los mismos problemas:

- datos que se contradecían entre documentos (commit, conteo de pruebas, estado de los defectos);
- pendientes sin cerrar al firmar;
- capturas que nadie podía volver a tomar.

El kit los resuelve así:

- **Una sola fuente de datos.** `handover.yaml` guarda el producto, el commit entregado, las partes, los contactos y la lista de documentos. Los documentos citan esos datos con `{{variables}}` y `[[bloques]]`.
- **Hallazgos y pruebas reales.** `findings.yaml` registra los defectos encontrados durante la entrega. `handover results import` importa los resultados reales de las pruebas junto con su commit.
- **Verificación antes de firmar.** `handover check` impide entregar resultados de otro commit, correcciones que no están en la versión entregada, documentos desactualizados o pendientes sin resolver.
- **Capturas repetibles.** Cada captura tiene una receta de Playwright, así que `handover recapture` las actualiza en la siguiente versión.
- **Skills para el agente.** `skills/` define el proceso completo (`entrega`) y las guías específicas por documento.

## Instalación

### Requisitos

- **Node.js ≥ 22.**
- **PDF:** Microsoft Word (Windows), que actualiza índices y marcadores, o LibreOffice.
- **Capturas:** Playwright Chromium (`npx playwright install chromium`).
- **Esquema de base de datos (`extract schema`):** nada que instalar por defecto (`schema.engine: pglite`, un Postgres embebido en Node). Docker solo si eliges `schema.engine: docker`; `psql` solo con `schema.urlEnv`.

Comprueba tu entorno con `handover doctor`: indica qué falta y cómo resolverlo. Después, `handover init` pre-rellena `handover.yaml` con lo que el repositorio ya sabe (nombre y versión del producto, remoto sin credenciales, commit sugerido y pistas del stack) y lista lo que aún debes aportar.

### Claude Code (plugin)

```text
/plugin marketplace add csalhuaa/handover-kit
/plugin install handover-kit@csalhuaa-handover
```

Además, instala el CLI para que el agente pueda ejecutar `handover`. El repositorio es privado: necesitas acceso a él y git configurado con tus credenciales de GitHub (SSH o `gh auth login`):

```bash
npm i -g github:csalhuaa/handover-kit#dist
```

La rama `dist` la publica la integración continua con el CLI ya compilado en cada cambio de `main` que pasa las pruebas; no hace falta pnpm ni compilar nada. Para actualizar, repite el mismo comando.

### Antigravity (plugin)

Desde un clon limpio del repositorio (o de la rama `dist`):

```bash
agy plugin install <ruta-al-repo>
```

Al instalarlo, las 12 skills quedan disponibles automáticamente en cualquier repositorio. Igual que en Claude Code, instala también el CLI (`npm i -g github:csalhuaa/handover-kit#dist`) para que el agente pueda ejecutar `handover`.

### Solo el CLI

```bash
npm i -g github:csalhuaa/handover-kit#dist
handover --version
```

O sin instalación global: `npx -y github:csalhuaa/handover-kit#dist <comando>`.

Para desarrollar el kit: clona el repositorio, `pnpm install`, `pnpm build` y `npm link`.

### Otros agentes

Copia la carpeta `skills/` dentro del directorio de skills de tu agente. Cada skill es Markdown plano con frontmatter YAML (`name` y `description`), listo para cargarse sin pasos adicionales.

## Empezar

En Claude Code, dentro del repositorio que vas a entregar:

```text
/handover-kit:entrega
```

1. El agente abre la interfaz local (`handover ui --agent`) antes de crear nada y te da el enlace.
2. Ahí eliges los documentos, creas el paquete y tomas las decisiones que sepas.
3. Vuelves al chat y escribes «listo»: el agente lee el paquete y trabaja solo en esos documentos.

Si ya nombraste los documentos en el chat («prepara el manual de despliegue y el acta»), el agente los crea con `handover init --docs manual-despliegue,acta-entrega` sin volver a preguntar, y abre la interfaz para las decisiones. Sin navegador (equipo remoto o sin pantalla), te pregunta los documentos en el chat.

## Desde cero

Lo mismo, paso a paso y a mano, con el CLI.

1. **Inicializa el paquete** en la raíz del proyecto (crea `docs/handover/` con `handover.yaml` y la plantilla de `manual-usuario`):

   ```bash
   handover init
   ```

   Completa la sección `delivery:` en `docs/handover/handover.yaml` (producto, partes, contactos, entornos, fecha de entrega y `delivery.source.commit` entre comillas).

2. **Agrega los documentos que necesites** del catálogo:

   ```bash
   handover new manual-despliegue
   handover new informe-verificacion
   handover new acta-entrega
   ```

   En una app móvil sin servidor propio, el manual de despliegue sale en su variante móvil (cuentas, clave de firma, compilación, publicación, instalación y reversión). Se elige a mano con `--variant servidor|movil`; solo cambia un manual que nadie ha escrito todavía.

3. **Sincroniza los datos verificables** desde el commit entregado. `sync` vuelve a extraer solo lo que falta o cambió (dependencias, esquema, API y los [hechos del repositorio](#hechos-del-repositorio-y-contexto-para-agentes)), sugiere la configuración de lo que detecta sin configurar (con el fragmento exacto de `handover.yaml`), omite el esquema con aviso solo si has elegido `schema.engine: docker` y Docker no está disponible, y avisa de los resultados de pruebas de otro commit:

   ```bash
   handover sync              # --dry-run para ver qué haría, --force para re-extraer, --only/--skip para elegir
   ```

   Si tras fijar el commit entregas otro posterior (por ejemplo un arreglo fuera de `docs/handover`), `handover set-commit [<ref>]` (por defecto `HEAD`) actualiza `delivery.source.commit` conservando los comentarios del manifiesto, se niega si hay cambios sin confirmar fuera del paquete y lista los datos y resultados que quedaron desactualizados. `handover --version` muestra, en una compilación local, el commit y la fecha de compilación para distinguir una instalación obsoleta.

   Los comandos `handover extract dependencies|schema|api|facts` siguen disponibles como uso avanzado (por ejemplo para exportar SBOM con `--spdx` y `--cyclonedx`, o `extract api --from openapi.yaml`).

4. **Importa los resultados de pruebas** del commit entregado (JUnit XML, Vitest JSON, Jest JSON o Playwright JSON). Las pruebas deben ejecutarse sobre el commit entregado: el comando registra el commit actual del repositorio y lo muestra al terminar. Si los resultados se produjeron en otro checkout, atribúyelos explícitamente con `--commit <sha>`:

   ```bash
   handover results import backend junit.xml
   handover results import backend junit.xml --commit <sha>
   ```

   `results import` y `handover test --report` aceptan un archivo, una **carpeta** o un **glob** (`build/test-results/testDebugUnitTest` o `"build/test-results/**/TEST-*.xml"`): Gradle escribe un `TEST-*.xml` por clase y handover los suma (`files` = número de suites). Con `handover test`, los archivos anteriores al inicio de la ejecución se ignoran con un aviso (y si todos son antiguos, falla).

   **Recomendado: deja que `handover test` ejecute las pruebas.** Así la procedencia es real y no depende de un archivo importado a mano: el comando exige que el árbol de trabajo esté limpio fuera de `docs/handover/` (o `--allow-dirty`, que marca el resultado como dirty), ejecuta tu comando mostrando su salida, y al terminar importa el informe que escribió, atado al commit actual (`HEAD`):

   ```bash
   handover test backend --report reports/junit.xml -- pnpm exec vitest run --reporter=junit --outputFile=reports/junit.xml
   ```

   Con varios argumentos después de `--` el comando se ejecuta **sin shell** (los argumentos con espacios, comillas, `$VAR`, `;`, `&` o `|` llegan tal cual; en Windows los `.cmd` como `pnpm.cmd` se invocan con `cmd.exe` escapando cada argumento). Un único argumento se interpreta como línea de shell completa (`"pnpm build && pnpm test"`). El comando de pruebas va después de `--` y debe escribir el informe en la ruta de `--report` (relativa a `--cwd`, por defecto la raíz del repositorio); un informe antiguo no se acepta, y la carpeta del informe se crea si no existe. Las suites que no llegan a ejecutarse (por ejemplo, un módulo sin compilar) cuentan como fallidas. El informe se escribe dentro del repositorio, así que agrega su carpeta (por ejemplo `reports/`) a `.gitignore`: de lo contrario la siguiente ejecución verá el árbol como sucio. Un código de salida distinto de cero no impide registrar el resultado (las pruebas fallidas también son resultados), pero `handover test` termina con error. `results/<nombre>.json` guarda `runner: "handover test"`, `command`, `exitCode`, `startedAt` y `runDurationMs`; lo importado a mano queda con `runner: "import"` y `handover check --final` avisa (`result-unverified-provenance`) de que su procedencia no está verificada.

   Después puedes hacer commit de la documentación (`docs/handover/`) por separado: los commits que solo tocan esa carpeta no invalidan los datos ni los resultados. Cualquier cambio fuera de ella sí los invalida.

5. **Compila todos los documentos** a Word (`.docx`) y PDF (usa `--no-pdf` si solo necesitas `.docx`; lo que no cambió se deja como está, salvo con `--force`):

   ```bash
   handover build --all
   ```

6. **Verifica consistencia antes de firmar** (con `--final` exige que no queden pendientes ni marcadores sin completar; cada problema evidente indica el comando que lo corrige con `→`):

   ```bash
   handover check --final
   handover check --brief             # resumen compacto: una línea por documento y totales
   handover check --json              # salida JSON (rule, severity, document, file, line, message, hint)
   handover check --layout [<tipo>]   # señala páginas/lugares de maquetación a revisar (.docx y PDF si existe)
   ```

   Tras `handover build`, ejecuta `handover check --layout` para identificar tablas anchas, celdas con texto largo sin salto, imágenes fuera de tamaño o muy pequeñas y (cuando hay PDF y `pdftotext` en el `PATH`) encabezados huérfanos, páginas casi vacías y tablas largas repartidas. `--layout` solo apunta a qué páginas mirar y no aprueba el documento: revisa siempre las páginas marcadas, la portada y el índice. Usa `--brief` en revisiones rutinarias.

7. **Revisa el estado general** del paquete, hallazgos, resultados y datos extraídos:

   ```bash
   handover status
   ```

## Referencia de handover.yaml

```yaml
locale: es                      # es | en
brand:
  primaryColor: "#1F3A5F"       # hex de 6 dígitos: títulos y encabezados de tabla
  logo: assets/logo.png         # relativa a docs/handover/
  font: Calibri
  referenceDoc: assets/plantilla.docx   # relativa a docs/handover/
  referenceHeaders: true        # copia encabezados y pies de la plantilla (por defecto true con referenceDoc)
  tableHeaderColor: "#1F3A5F"   # relleno del encabezado de tabla (opcional)
delivery:
  codePrefix: PROY              # códigos automáticos PROY-MU-001
  product: { name: "…", version: "1.0" }
  source:
    repo: ../..                 # relativa a docs/handover/
    commit: "abc1234"           # entre comillas
    branch: main
  client:
    organization: "…"
    representative: { name: "…", role: "…" }
    taxId: "…"                  # opcional: RUC/NIF y domicilio, se muestran en [[PARTES]]
    address: "…"
  approver: { name: "…", role: "…" }
  provider:
    name: "…"
    members: ["Nombre (Rol)"]   # lista de textos
  contacts: []                  # lista de contactos de soporte
  environments: []              # lista de entornos entregados (nombre, URL)
  dates: { delivery: "2026-12-19", signature: "2026-12-20" }
documents:                      # el orden es el del acta de entrega
  - { type: manual-usuario, version: "1.0", status: draft }   # status: draft | review | final
dependencies:
  attention: [GPL-3.0-only]
  exclude: [apps/mobile]
  sbom: build/reports/cyclonedx/bom.json   # SBOM CycloneDX o SPDX (JSON), relativo al repositorio; una ruta o una lista
  sbomCommand: ["gradlew", "--no-daemon", "--init-script", "{kit}/scripts/cyclonedx-init.gradle", "cyclonedxBom"]   # lo ejecuta `handover sync` en el repositorio antes de leer el SBOM (texto = línea de shell; lista = argv sin shell). {kit} = carpeta del paquete instalado; `gradlew` elige gradlew.bat (Windows) o ./gradlew
schema:
  engine: pglite                # pglite (defecto) | docker | url | sqlite | mysql
  migrate: "npx prisma migrate deploy"   # comando propio del proyecto (postgres, mysql con contenedor)
  env: { DATABASE_URL: "{url}" }
  # serverVersion: "16"         # versión de producción que se declara (pglite informa la suya)
  # image: postgres:16-alpine   # engine: docker (mysql: por defecto mysql:8)
  # urlEnv: DATABASE_URL        # engine: url o mysql: variable con la URL de una base existente
  # database: app/data/app.db   # engine: sqlite: archivo de base de datos (solo lectura)
  # sql: [db/schema/*.sql]      # engine: sqlite: archivos SQL, aplicados en orden a una base en memoria
  # room: app                   # engine: sqlite: módulo Android Room (JSON exportado o *_Impl compilado)
  # schemas: [public]           # MySQL: nombres de base de datos
  # excludeTables: []
tools:                          # rutas de herramientas externas (opcional; HANDOVER_DRAWIO / HANDOVER_SOFFICE ganan)
  drawio: C:/Program Files/draw.io/draw.io.exe
  soffice: C:/Program Files/LibreOffice/program/soffice.exe
api: { openapi: openapi.yaml, basePath: /api }   # archivo (relativo al repositorio) o URL
facts:                          # opcional: extracción de hechos del repositorio (data/facts.json)
  codeEnv: true                 # lectura heurística de process.env.X, os.getenv... en el código (defecto: true)
  migrations: [infra/db]        # carpetas de migraciones adicionales (relativas al repositorio)
  exclude: [vendor, examples]   # prefijos de ruta que nunca se escanean
  compose: [infra/prod/*.yml]  # opcional: globs de los compose que se leen (por defecto, todos)
pdf: { engine: auto }           # auto | word | libreoffice | docker | none (image: imagen para docker)
```

Rutas: `api.openapi`, `dependencies.sbom`, `schema.database`, `schema.sql` y `schema.room` son relativas al **repositorio** (`tools.*` se resuelve respecto a `docs/handover/` si es relativa); `brand.logo` y `brand.referenceDoc` son relativas a **`docs/handover/`**. Con `brand.referenceDoc` se heredan estilos, tamaño de página y márgenes del documento de referencia, pero el color de los encabezados de tabla sale de `brand.tableHeaderColor` o, si no se indica, del color del estilo `Heading1` de la plantilla (y en último término de `brand.primaryColor`).

## Hechos del repositorio y contexto para agentes

Muchos datos de una entrega son listas repetitivas que el agente tendría que volver a descubrir en cada documento (variables de entorno, servicios de compose, migraciones, scripts, commits desde la entrega anterior). El kit las extrae **una vez**, de forma literal y con procedencia, y las inserta en los documentos con bloques:

```bash
handover extract facts     # escribe data/facts.json y lista los hechos ambiguos (o lo hace handover sync)
handover context           # resumen compacto (< 150 líneas) para agentes; también en data/context.md
handover context --refresh # vuelve a extraer los hechos antes
```

| Bloque | Qué inserta | Filtros |
|---|---|---|
| `[[VARIABLES]]` | Variable, servicio, requerida, valor por defecto, valor de ejemplo | `servicio=api`, `requeridas`, `archivo=<ruta\|glob>` (solo esos compose y `.env.example`; la ambigüedad se recalcula), `origen=si`, `codigo=si` (variables leídas solo en código, marcadas «heurístico») |
| `[[SERVICIOS]]` | Servicios de docker compose: imagen o build, puertos, volúmenes, `depends_on` (con condición), healthcheck, reinicio y usuario | `archivo=<ruta\|glob>`, `origen=si` |
| `[[MIGRACIONES]]` | Archivos de migración por carpeta, con su número literal y orden | `origen=si` |
| `[[SCRIPTS]]` | Scripts de todos los `package.json` (workspaces), objetivos de Makefile, justfile y Taskfile | `tipo=npm\|make\|just\|task`, `origen=si` |
| `[[CAMBIOS]]` | Commits entre `delivery.previousCommit` (o la última etiqueta) y `delivery.source.commit`, agrupados por tipo de Conventional Commits; los mensajes sin convenio van a «otros» sin modificar; los merge commits no se listan | `tipos=feat,fix,perf,security,refactor,docs,chore,other`, `max=<n>` (por defecto 60 filas; el resto se resume en una fila final «y N cambios más; lista completa: git log <rango>») |

`origen=si` añade una columna con `archivo:línea`. La entrega anterior se declara en `delivery.previousCommit` de `handover.yaml` (en una primera entrega, `root` toma todo el historial hasta el commit entregado); sin ella se usa la última etiqueta anterior al commit entregado, y si no hay ninguna `[[CAMBIOS]]` queda vacío con un aviso (no se adivina el rango).

### Reglas de rigor

El extractor **lista lo que está escrito literalmente y nunca infiere significado**; el significado, el porqué y los procedimientos los redacta el agente alrededor de las tablas.

- **Procedencia:** cada hecho lleva `archivo:línea`.
- **Ambigüedad explícita:** un hecho se marca `uncertain` con su razón cuando una variable está definida en varios sitios con valores distintos (incluidos `.env.example` frente a `.env.production.example`), cuando su valor se interpola o se calcula en tiempo de ejecución (`${A}-${B}`, `A: ${B:-x}`), cuando un servicio usa `extends`, está en un perfil, `include`, o se define en varios archivos compose del mismo directorio, o cuando hay números de migración duplicados (los pares `.up.sql`/`.down.sql` no cuentan) o no se puede delimitar el rango de cambios. Los bloques muestran esas celdas como `[por confirmar]` y `handover lint` avisa con la razón; nunca se muestra un valor seguro. `${X:-d}` escrito para la propia variable `X` sí registra `d` como valor por defecto (es lo que dice el texto); el valor de otra variable construido con ella queda ambiguo.
- **Secretos:** nunca se guardan valores de variables cuyo nombre contenga `PASS`, `SECRET`, `TOKEN`, `KEY`, `PRIVATE`, `CREDENTIAL`, `PWD` o `SALT`, ni de valores con forma de clave, token o URL con credenciales; solo se guarda si hay valor por defecto/ejemplo («valor oculto»). Los comandos de scripts y CI se redactan con el mismo criterio (mejor esfuerzo: revise `data/facts.json` antes de publicarlo). Los archivos `.env` reales nunca se leen, solo los `*.example`, `*.sample` y `*.template`.
- **Heurística marcada:** las lecturas en código (`process.env.X`, `os.environ[...]`, `os.getenv`, `System.getenv`, `Environment.GetEnvironmentVariable`, `${X}` de Spring) solo prueban que existe una lectura literal; aparecen con `codigo=si` y se marcan «heurístico». Se desactivan con `facts.codeEnv: false`.
- **Atado al commit:** como los demás datos extraídos, `facts.json` guarda el commit del que sale; `handover check` avisa si falta (`facts-missing`), si se extrajo con cambios sin confirmar o de otro commit que el entregado (la comparación ignora los commits que solo tocan `docs/handover`), y cuántos hechos ambiguos hay (`facts-uncertain`). Cambiar `delivery.previousCommit` no cambia el commit: use `handover sync --force --only facts`.
- **El agente verifica:** las skills `entrega`, `manual-despliegue`, `manual-tecnico` y `notas-version` obligan a contrastar con el código una muestra de los hechos extraídos (al menos los 5 más importantes y todos los ambiguos) y a informar de las discrepancias como defectos del kit.

`handover context` no sustituye a leer el código: es el punto de partida compartido (producto, pistas de stack por archivos presentes, servicios, número de variables/migraciones/endpoints/tablas/dependencias, resultados de pruebas, hallazgos abiertos, estado de los documentos y lista de hechos por confirmar) para que cada agente que redacta un documento no vuelva a explorar el repositorio.

## Interfaz local (handover ui)

`handover ui` abre en el navegador una vista del paquete, servida solo en tu máquina (`127.0.0.1`, con un token de sesión):

- **Empezar desde cero:** si el repositorio no tiene paquete, la primera pantalla lo crea. Propone nombre, versión y siglas a partir del repositorio, y eliges los documentos.
- **Entrega:** qué está hecho y qué sigue (escribir, responder, corregir, compilar, probar, firmar), con las mismas reglas que `handover check`, y cada documento con su portada y su descarga en Word y PDF.
- **Encargo para el agente:** los documentos los escribe tu agente. La interfaz arma el texto con lo que falta escribir, tus respuestas y tus comentarios; lo copias y lo pegas en el agente. Es uno solo, el mismo en todas las pantallas, y funciona aunque el kit no esté instalado: indica cómo ejecutarlo y dónde leer las skills.
- **Datos y licencias:** dependencias, tablas y endpoints que faltan describir. Las licencias que no se pudieron leer se deciden una vez por proveedor (`licenses: "com.acme.*"` en `notes/dependencies.yaml`).
- **Herramientas:** Word o LibreOffice, Chromium, draw.io, adb, Docker y git, con su estado, si esta entrega las necesita y cómo instalarlas. No instala nada.
- **Por resolver:** los datos que solo tú conoces. Tu respuesta queda en `docs/handover/review.yaml` y pasa a la siguiente pregunta.
- **Documento:** en **Texto** seleccionas un pasaje y lo comentas (tecla C), o pulsas una pregunta resaltada para responderla. Las banderitas del borde señalan lo que falta (amarillas, tuyas; rojas, del agente) y se recorren con la tecla N. En **PDF** ves el archivo que recibirá el cliente.
- **Capturas y diagramas:** visor con zoom, pantalla completa, dónde aparece cada imagen, la fuente del diagrama y un campo para pedir un cambio.
- **Aceptación:** el cliente marca cada caso (Conforme, No conforme, No aplica), abre una observación en los no conformes y puede registrarla como hallazgo. Todo queda en `docs/handover/acceptance.yaml`; los bloques `[[TRAZABILIDAD]]` (también usable en `informe-verificacion`), `[[REGISTRO_ACEPTACION]]`, `[[OBSERVACIONES_ACEPTACION]]` y `[[RESUMEN_ACEPTACION]]` lo llevan al papel, y `handover check` avisa de casos sin ejecutar, trazabilidad inconsistente (`trace-*`) y, con `--final`, de casos o observaciones críticas o referencias faltantes sin cerrar.
- **Buscar (Ctrl+K):** cualquier pantalla, apartado, pendiente, hallazgo o acción.
- Se actualiza sola cuando el agente o tú cambian archivos.

El agente consulta las respuestas con `handover review list --open` y las cierra con `handover review resolve <id> --note "…"`. La interfaz nunca muestra valores de secretos, no lee fuera del repositorio ni sirve archivos `.env`, y solo edita `handover.yaml`, `findings.yaml`, `notes/*.yaml` y `review.yaml`.

Antes de escribir, la pantalla «Decisiones» recoge dónde usará el cliente el sistema, qué recibe, las cuentas y costos, la garantía, el soporte y las pruebas de aceptación (`delivery.plan` en `handover.yaml`, siempre opcional). Los documentos imprimen esas respuestas y, lo que falte, como pregunta.

```bash
handover ui            # abre el navegador
handover ui --no-open  # solo imprime la dirección
handover ui --agent    # la deja en segundo plano y devuelve la terminal (lo usa el agente)
handover ui --stop     # detiene la interfaz abierta de este paquete
```

## Estructura

```text
docs/handover/
├── handover.yaml          # marca, app, datos de la entrega, lista de documentos
├── findings.yaml          # hallazgos (defectos encontrados durante la entrega)
├── acceptance.yaml        # opcional: resultados de la aceptación (los llena el cliente en handover ui)
├── results/               # resultados de pruebas importados, con su commit
├── data/                  # datos extraídos (dependencies.json, schema.json, api.json, facts.json, context.md)
└── documents/
    └── manual-usuario/    # uno o varios .md (00-portada.md, 01-…), assets/, captures/, dist/
```

Las salidas se llaman como en una entrega real: `dist/PROY-MU-001 Manual de usuario v1.1.pdf`.

## Catálogo de documentos

| Núcleo | Recomendados |
|---|---|
| Manual de usuario · Manual de despliegue y operación · Informe de verificación funcional · Acta de entrega y conformidad | Pruebas de aceptación · Notas de versión · Manual técnico · Diccionario de datos · Dependencias y licencias · Guías rápidas · Guía visual |

Las estructuras toman como base ISO/IEC/IEEE 26514 y los productos de trabajo de ISO/IEC 29110; el informe de verificación y las pruebas de aceptación se basan en ISO/IEC/IEEE 29119-3. El kit no certifica cumplimiento.

### Documentos personalizados

Si el contrato exige un documento que no está en el catálogo (plan de capacitación, manual de seguridad, plan de continuidad), créelo sin tocar código:

```bash
handover new personalizado --id plan-capacitacion --title "Plan de capacitación" --code PC
```

Esto agrega a `handover.yaml` la entrada `{ type: personalizado, id: plan-capacitacion, title: ..., code: PC }` (opcional `chapterPageBreak: false`) y crea `documents/plan-capacitacion/manual.md` desde una plantilla genérica. El `id` (minúsculas con guiones, único y distinto de los tipos del catálogo) hace de carpeta y de clave: `handover build plan-capacitacion`, `{{docs.plan-capacitacion.code}}`, `[[DOCUMENTOS]]` y `check` lo tratan como a cualquier otro documento. El código resultante es `<PREFIJO>-PC-001`.

### Vista del manual y varias aplicaciones

Los manuales de usuario se separan por personas y tareas, no por tamaño de pantalla. Cada manual dice qué vista muestra (`view` en su entrada de `handover.yaml`):

| `view` | Qué muestra |
|---|---|
| sin `view` o `computer` | Solo computadora. Es lo que ocurre si no se dice nada. |
| `phone` | Capturas tomadas en un teléfono emulado. |
| `computer-phone` | Computadora y, además, el celular solo donde cambia, con la sección «Uso desde el celular». |

```bash
handover init --docs manual-usuario --view computer-phone
handover manual manual-usuario --view phone     # la cambia y dice qué capturas repetir
handover new manual-usuario --id manual-movil --code MUM --title "Manual de usuario: aplicación móvil" --view phone --app "aplicación móvil"
```

Si la interfaz detecta una aplicación web y una móvil en el repositorio, pregunta si las usan las mismas personas para las mismas tareas; con «No» propone un manual por aplicación, cada uno con su código y su carpeta. Guía para redactarlos: `handover guide manual-devices`.

## Formato Markdown

- **Portada:** dos líneas `#` (título y subtítulo) y líneas `**Clave:** valor`. Si se omiten, se genera desde el manifiesto.
- **Índices:** `[[TOC]]`, `[[FIGURAS]]`, `[[TABLAS]]`.
- **Títulos:** `##`, `###` y `####`. `{#ancla}` al final de un título lo vuelve destino de `[texto](#ancla)`. Los enlaces externos usan `[texto](https://…)`.
- **Figuras:** `![pie](assets/a.png)` (o un diagrama fuente `.mmd`/`.drawio`, ver [Diagramas](#diagramas)), varias lado a lado bajo un solo pie con `a.png|b.png`, o varias figuras con su propio pie y número en una fila sin bordes escribiendo las imágenes en la misma línea (`![Inicio](assets/a.png) ![Detalle](assets/b.png)`), recorte con `a.png@x1,y1,x2,y2`. Las capturas verticales (de teléfono) se limitan a 11 cm de alto para no ocupar una página completa.
- **Tablas:** `Tabla: título` antes de una tabla con `|`. Un `|` dentro de una celda se escribe `¦`.
- **Avisos:** `> **Nota|Importante|Atención|Consejo:** …`.
- **Bloques de código:** entre tres comillas invertidas (```). Un asterisco literal se escribe `\*`.
- **Variables:** `{{product.name}}`, `{{source.commit}}`, `{{doc.code}}`, `{{docs.<tipo>.version}}`, `{{results.<nombre>.passed}}`, `{{findings.open}}`.
- **Bloques:** `[[ENTREGABLES]]`, `[[DOCUMENTOS]]`, `[[HALLAZGOS estado=abierto|corregido|todos]]`, `[[PRUEBAS]]`, `[[CONTACTOS]]`, `[[ENTORNOS]]`, `[[PARTES]]`, `[[DEPENDENCIAS resumen|directas|licencias=A,B]]` (opcional: `dev=si`), `[[ESQUEMA resumen|tablas|tabla=<nombre>|relaciones|diagrama|funciones]]`, `[[ENDPOINTS resumen|etiqueta=<nombre>]]` (o sin argumentos), y los de hechos del repositorio `[[VARIABLES]]`, `[[SERVICIOS]]`, `[[MIGRACIONES]]`, `[[SCRIPTS]]` y `[[CAMBIOS]]` (ver [Hechos del repositorio](#hechos-del-repositorio-y-contexto-para-agentes)).

### Formato del cliente (plantilla Word)

Si el cliente exige su propia plantilla `.docx` o `.dotx`, puedes indicarla en `brand.referenceDoc` dentro de `handover.yaml` (ruta relativa a `docs/handover/`):

```yaml
brand:
  primaryColor: "#1F3A5F"
  font: Calibri
  referenceDoc: assets/plantilla-cliente.docx
```

- Se reutilizan los estilos (`Normal`, `Heading1`–`Heading3`, `Title`, `TOC`, tablas, pies, etc.), el tema (si existe) y el tamaño de página y márgenes (`w:pgSz`, `w:pgMar`) de la plantilla de referencia.
- Sin `referenceDoc`, `brand.primaryColor` y `brand.font` siguen siendo los valores por defecto. Si se configuran ambos, `referenceDoc` prevalece para los estilos; `brand.primaryColor` se conserva para los enlaces y el título de portada.
- **Encabezados y pies:** se copian los de la plantilla (por defecto, primera página y pares si existen), con sus imágenes (logotipos) y campos como `PAGE`. Se aplican al cuerpo del documento; la portada solo los lleva si la plantilla usa «primera página distinta» (`titlePg`), en cuyo caso recibe el encabezado y pie de primera página. Si la plantilla no define encabezado o pie, se usan los propios (título del documento y «Página N»). `referenceHeaders: false` desactiva la copia.
- **Color del encabezado de tabla:** `brand.tableHeaderColor`; si no se indica, con plantilla se usa el color del estilo `Heading1` de la plantilla (si define uno) y si no `brand.primaryColor`; sin plantilla, `brand.primaryColor`. El texto del encabezado pasa a oscuro si el relleno es claro.

## Diagramas

Los diagramas se escriben como fuente de texto dentro del documento (`documents/<tipo>/diagramas/<nombre>.mmd` para Mermaid, `.drawio` para draw.io) y se citan como una imagen: `![Arquitectura de despliegue](diagramas/arquitectura.drawio)`.

- **Mermaid** (flujos, secuencias, estados, entidad-relación): se dibuja con el Chromium de Playwright y el paquete `mermaid` incluido; no necesita red ni instalar nada más. El tema usa `brand.primaryColor` y `brand.font`.
- **draw.io** (arquitectura y despliegue con íconos): se dibuja con draw.io desktop si está instalado (`draw.io` en el PATH, `C:\Program Files\draw.io`, `/Applications/draw.io.app`, `/opt/drawio`). `handover doctor` indica si se encontró.

Cada diagrama se dibuja a PNG con doble resolución junto a su fuente (`arquitectura.drawio.png`) con un archivo `arquitectura.drawio.png.json` que guarda el hash de la fuente. **Confirme (commit) ambos junto con la fuente**: quien no tenga las herramientas puede compilar igual, porque `handover build` usa el PNG cuando su hash coincide con la fuente y solo dibuja de nuevo si cambió.

```bash
handover diagrams            # dibuja los diagramas nuevos o modificados
handover diagrams --force    # los dibuja todos de nuevo
handover diagrams --prune    # borra los diagramas entidad-relación generados que ya no se usan
```

`handover build` también dibuja los diagramas desactualizados. Si no puede (falta draw.io desktop o Chromium) y existe un PNG anterior, lo usa y avisa; si no existe, falla con el motivo. `handover check` reporta `diagram-stale` (error con `--final`) cuando un PNG no corresponde a su fuente.

El diccionario de datos genera solo su diagrama entidad-relación con `[[ESQUEMA diagrama]]` (solo columnas clave; con más de 25 tablas, uno por grupo de `docs/handover/notes/schema.yaml`; si no hay grupos, los arma solo por claves foráneas y `handover check` avisa con `er-auto-grouped`; las tablas sin relaciones se listan bajo la figura en lugar de dibujarse).

Las notas del diccionario viven en `docs/handover/notes/schema.yaml` (junto a `data/schema.json`), **no** dentro de `documents/<tipo>/`. Ejemplo completo:

```yaml
# docs/handover/notes/schema.yaml
groups:
  - title: Personas y acceso
    description: Usuarios, roles y sesiones.   # opcional
    tables: [usuarios, roles, usuarios_roles, sesiones]
  - title: Documentos
    tables: [documentos, documentos_transiciones, adjuntos]
tables:
  usuarios:
    description: Personas que ingresan al sistema.
    columns:
      estado: "activo, suspendido o baja; un usuario de baja no puede iniciar sesión."
      ultimo_acceso: "Fecha y hora UTC del último inicio de sesión; null si nunca ingresó."
functions:
  fn_auditar: "Registra en auditoria cada cambio; la usan los disparadores de documentos."
undocumented:
  - usuarios.legacy_flag
```

`groups` fija el orden de las tablas y los diagramas por área; `tables.<tabla>.columns.<columna>` y `description` explican el significado; lo no listado queda como "Sin descripción" salvo que figure en `undocumented`.

## Flujos visuales

Para quien nunca vio el sistema: un archivo `diagramas/<nombre>.flujo.yaml` dibuja, sin notación técnica, «quién hace qué» (`tipo: roles`, un carril por rol, de 3 a 8 pasos) o «por qué pantallas paso» (`tipo: recorrido`, de 3 a 6 capturas reales con el lugar donde pulsar resaltado, que sale de `mark` en la receta de captura). Se usa como cualquier figura (`![Cómo se atiende un pedido](diagramas/pedido.flujo.yaml)`), se dibuja con `handover diagrams` y `[[FLUJO diagramas/pedido.flujo.yaml]]` imprime los mismos pasos en una tabla, desde la misma fuente. Formato, cuándo usarlos y la prueba de los 5 segundos: `handover guide user-flows`. Los carriles se inspiran en BPMN (ISO/IEC 19510) y en los *wireflows*; el kit no afirma conformidad con ninguno.

El documento opcional **Guía visual** (`guia-visual`) reúne estos dibujos en A4 apaisado, casi sin texto. Reutiliza los flujos y capturas del manual de usuario por ruta relativa (`../manual-usuario/diagramas/...`), y `handover build guia-visual` escribe además cada dibujo como imagen suelta en `dist/imagenes/`, con título, producto y versión, para diapositivas o chat.

## Capturas (recapture)

Cada captura del manual de usuario tiene una receta de Playwright en `documents/manual-usuario/captures/`; `handover recapture` las vuelve a tomar en la siguiente versión.

```yaml
# docs/handover/handover.yaml
app:
  baseUrl: http://localhost:3000
  viewport: { width: 1366, height: 800 }
  roles:
    - { id: supervisor, name: Supervisor, userEnv: APP_SUP_USER, passwordEnv: APP_SUP_PASS }
```

- **Credenciales:** solo en las variables de entorno que nombran `userEnv` y `passwordEnv`; nunca en archivos ni escritas con herramientas que repitan el valor.
- **`captures/_login.capture.mjs`:** exporta `async function login(page, { user, password })`; el comando la ejecuta con las credenciales del rol. Es un ejemplo que hay que adaptar a la pantalla de acceso real. Sin acceso (aplicación sin login), se omite `role`.
- **Receta** (`captures/<área>.capture.mjs`, `export default { role, shots: [...] }`): cada captura admite `name`, `path`, `before(page)`, `clip` (`{ locator, padding? }`), `mask` (lista de selectores a cubrir), `maskColor`, `timeout` (ms), `fullPage` y `waitMs`.
- **Estado de la sesión:** cada captura usa un contexto de navegador nuevo; se restaura `sessionStorage` y, si el acceso no produjo sesión, el rol falla.
- **Auxiliares:** los archivos de `captures/` que no terminan en `.capture.mjs` (por ejemplo `_app.mjs`) no son recetas y las recetas pueden importarlos (`irA`, `abrir`…). En aplicaciones de una sola página sin rutas, use `path: '/'` y navegue en `before`.
- **`--only <nombre>`:** vuelve a tomar solo esa receta o captura.
- **Celular:** `device: 'movil'` (en la receta o en una captura) usa un teléfono emulado de Playwright (ancho, toque, escala y agente de usuario); `device: 'computadora'` pide lo contrario. En un manual con `view: phone` es lo que se usa por defecto. Es el navegador del teléfono emulado, no una aplicación nativa.
- **`captures/static.txt`:** imágenes que no salen de la aplicación (diagramas, logos, capturas manuales de estados irrepetibles), un nombre de archivo por línea.

### Android (adb)

Para aplicaciones móviles Android (nativas, React Native/Expo o Flutter), `handover recapture` también admite recetas con `platform: 'android'` controladas únicamente mediante `adb` (Android SDK platform-tools), sin Playwright ni Appium.

- **Requisitos:** `adb` instalado y un emulador o dispositivo conectado con depuración USB habilitada. Resolución de `adb` en orden: `app.android.adb` > variable de entorno `HANDOVER_ADB` > `ANDROID_HOME` / `ANDROID_SDK_ROOT` (`platform-tools`) > `PATH`. `handover doctor` muestra la ruta detectada, su origen y los dispositivos conectados.
- **Configuración** en `docs/handover/handover.yaml`:

```yaml
app:
  # baseUrl solo es obligatorio si hay recetas web
  roles:
    - { id: tecnico, name: Técnico, userEnv: APP_TEC_USER, passwordEnv: APP_TEC_PASS }
  android:
    package: com.ejemplo.app       # obligatorio
    activity: .MainActivity        # opcional (si se omite junto con launchUrl usa monkey)
    # launchUrl: exp://localhost:8090  # opcional (alternativa a activity, p. ej. Expo)
    # serial: emulator-5554        # opcional si hay varios dispositivos conectados
    # adb: C:/Android/platform-tools/adb.exe  # opcional
    # reverse: [8090, 3000]        # opcional: adb reverse tcp:P tcp:P (se limpia al terminar)
    # timezone: America/Lima       # opcional (requiere root en emulador; si falla se ignora)
    demoMode: true                 # por defecto true: barra de estado limpia (09:00, batería 100%, sin notificaciones)
```

- **Receta** (`captures/<área>.capture.mjs`):

```js
export default {
  platform: 'android',
  role: 'tecnico',          // opcional
  timeout: 15000,           // opcional (ms para waitFor/tap y el login del rol; por defecto 20000)
  // fresh: false,          // opcional: no reiniciar la app antes de este archivo (por defecto sí)
  maskColor: '#9ca3af',     // opcional
  shots: [
    {
      name: 'android-inicio',
      async steps(device) {
        await device.launch();
        await device.waitFor('Inicio');
      },
      waitMs: 500,
    },
    {
      name: 'android-detalle-recorte',
      async steps(device) {
        await device.tap('Ver pedido#2');   // #n es base 1; options.index es base 0
        await device.scroll('down');
      },
      crop: { text: 'Resumen', padding: 16 }, // solo el nodo coincidente; con container: true recorta la tarjeta clicable que lo contiene. O { x, y, width, height }
      mask: ['[100,200][500,260]', 'DNI'],    // texto del dump o bounds [x1,y1][x2,y2] o { x, y, width, height }
    },
  ],
};
```

- **Objeto `device`:** `launch({ fresh? })`, `resetApp()` (detiene la app con `am force-stop` y la abre de nuevo; nunca borra datos), `dump()` (nodos XML de `uiautomator`; reintenta si la pantalla devuelve `null root node` o vacío y falla con un error claro), `waitFor(objetivo, { index?, timeout? })`, `tap(objetivo, { index?, timeout? })`, `tapXY(x, y)`, `type(texto, { sensitive?, clear? })`, `clearText()`, `hideKeyboard()` (solo si el teclado está visible), `back()`, `scroll('down' | 'up')`, `key(código)` y `draw(puntos)` (gestos `motionevent` para firmas).
- **Objetivos (`objetivo`):** texto o `content-desc` (exacto, luego prefijo, luego contiene), expresión regular, `Texto#n` (n-ésimo, base 1) o `id:com.app:id/fab` (resource-id; también vale la forma corta `id:fab`). Si varios nodos coinciden se prefiere el clicable; si el texto coincidente no es clicable se toca el centro de su ancestro clicable más cercano (por ejemplo la tarjeta).
- **Escribir texto:** `adb input text` solo admite ASCII; un texto con tildes u otros caracteres no ASCII produce un error que lista los caracteres (no se pierden en silencio). Use `type(texto, { clear: true })` para vaciar antes el campo enfocado.
- **Escribir recetas con `--dump`:** `handover recapture --dump` imprime los nodos de la pantalla actual del dispositivo (texto, `content-desc`, `resource-id`, `clickable` y `bounds`) para elegir los objetivos de `tap`, `crop` y `mask`.
- **Estado de la app y pantalla:** antes de todo, `setup` despierta la pantalla (`keyevent 224`), cierra el bloqueo (`wm dismiss-keyguard`) y verifica `mWakefulness=Awake` (una pantalla dormida da capturas negras y `null root node`). Cada rol empieza con la app reiniciada y también cada archivo de receta, salvo `fresh: false` en la receta; los datos y la sesión de la app se conservan (nunca `pm clear`).
- **Barra de estado:** el modo demo fija además la red (`wifi` y `mobile` con nivel 4, sin tipo de datos) para que sea consistente.
- **Login por rol:** `captures/_login.android.mjs` exporta `async function login(device, { user, password })`. Las credenciales vienen de las variables `userEnv`/`passwordEnv` y la contraseña nunca se imprime ni se incluye en mensajes de error.
- **Limpieza:** al finalizar (incluso si falla alguna captura), se sale del modo demo (`command exit`) y se eliminan los mapeos `adb reverse` agregados.

Otras opciones del formato Markdown: un procedimiento de solo lectura se marca con la línea `Tipo: consulta` justo bajo el título y solo lleva pasos y resultado; `{{ref:<tipo>#<ancla>}}` cita otro documento del paquete y se muestra como «apartado n.n del <título>»; un hallazgo de `findings.yaml` confirmado por ejecución lleva `verified: { date, method }`. No se admiten títulos `#####`.

## Skills

| Skill | Qué cubre |
|---|---|
| `entrega` | Orquesta el paquete formal completo de entrega, en orden, verificado contra el repositorio. |
| `manual-usuario` | Crea o actualiza el manual de usuario con capturas reales y recetas de Playwright. |
| `manual-despliegue` | Escribe y verifica el manual de despliegue y operación ejecutando cada procedimiento. |
| `informe-verificacion` | Redacta el informe de verificación funcional (estructura basada en ISO/IEC/IEEE 29119-3) a partir de resultados importados y hallazgos. |
| `acta-entrega` | Prepara el acta de entrega y conformidad lista para firmar con partes, entregables y observaciones. |
| `manual-tecnico` | Documenta arquitectura, flujos, convenciones y catálogo de endpoints extraído del OpenAPI. |
| `diccionario-datos` | Genera el diccionario de datos a partir del esquema real extraído al aplicar migraciones. |
| `dependencias-licencias` | Inventaría dependencias, licencias y SBOM (SPDX y CycloneDX) desde el commit entregado. |
| `pruebas-aceptacion` | Deriva el plan y los casos de aceptación del manual de usuario; el cliente los ejecuta y firma. |
| `notas-version` | Redacta las notas de versión para el cliente desde el historial de Git, los PR y los hallazgos. |
| `guias-rapidas` | Condensa el manual de usuario en guías de una o dos páginas por rol, con sus mismas capturas. |
| `guia-visual` | Guía apaisada casi sin texto: quién hace qué y por qué pantallas pasa cada rol, con imágenes sueltas. |

### Guías para agentes (`handover guide`)

Las skills solo llevan lo que toda ejecución necesita (reglas, orden, comandos de la ruta principal, listas de «nunca»). El detalle de los casos poco frecuentes (stacks que no son Node y generadores de SBOM, motores de esquema, sintaxis de recetas de capturas, diagramas, formato de `findings.yaml`, protocolo de `review.yaml`, qué revisa `check --layout`…) vive en `guide/<tema>.md`, dentro del paquete, y el agente lo lee solo cuando le toca:

```bash
handover guide            # lista los temas con una línea de descripción
handover guide sbom       # imprime el Markdown de un tema
```

Un tema desconocido devuelve error (código 1) y lista los temas disponibles. Las guías están en inglés, igual que las skills. Cada skill remite a su tema con una línea («`handover guide <tema>`»).

## Compatibilidad

El CLI es TypeScript puro (Node ≥ 22) y se prueba en CI en Linux, Windows y macOS. Generar el `.docx` no necesita ninguna herramienta externa; lo demás es opcional.

### Qué funciona según el stack del proyecto

El kit no depende del lenguaje del proyecto entregado (Kotlin, Python, Node, Java, Go, .NET…): documenta lo que se extrae de forma verificable y el resto lo redacta el agente a partir del código.

| Área | Qué soporta | Notas |
|---|---|---|
| Documentos, formato y PDF | Cualquier proyecto | Independiente del lenguaje |
| Pruebas | Cualquier runner que produzca **JUnit XML** (`handover test` / `results import`) | JUnit, pytest, Vitest, Gradle, Maven, dotnet… |
| API | **OpenAPI** (archivo o URL) de cualquier lenguaje | `api.openapi` |
| Hechos del repositorio | Variables (`.env.example`, docker compose, lecturas en código), servicios compose, scripts (package.json, Makefile, justfile, Taskfile), migraciones (Prisma, Flyway, Alembic, Rails, `migrations/`…), CI (GitHub Actions, GitLab CI) y commits | `handover extract facts`, `handover sync` |
| Dependencias | Node: lockfile (`pnpm-lock.yaml`, `package-lock.json`, `yarn.lock`) de forma nativa. **Cualquier otro ecosistema** (Gradle/Android, Maven, Python, Go, .NET, Rust…) mediante un SBOM **CycloneDX o SPDX** en JSON | `dependencies.sbom`, `dependencies.sbomCommand` o `handover extract dependencies --from <archivo>`; el generador depende del ecosistema, `handover init` y `handover sync` sugieren el comando |
| Esquema de datos | **PostgreSQL** (`pglite`, `docker` o `url`), **SQLite** (`database` archivo, `sql` archivos o `room` Android Room) y **MySQL** (`url`/`urlEnv` o contenedor `docker` con `migrate`) | `schema.engine: sqlite` o `mysql`; imagen MySQL por defecto `mysql:8` |
| Capturas | **Web** con Playwright; **Android** con `adb` (emulador o dispositivo) | `platform: 'android'` en la receta; no hay iOS |
| Diagramas | Mermaid (incluido) y draw.io | draw.io desktop opcional |

Generadores de SBOM por ecosistema (lo que propone el kit; se ejecutan desde la raíz del repositorio):

| Ecosistema | Generador | Salida habitual |
|---|---|---|
| Gradle (Kotlin/Java/Android) | init script incluido `scripts/cyclonedx-init.gradle` (`./gradlew --no-daemon --init-script <ruta> cyclonedxBom`; no modifica el proyecto; Gradle 8.4+ y Java 8+) | `build/reports/cyclonedx/bom.json` |
| Maven | `mvn org.cyclonedx:cyclonedx-maven-plugin:makeAggregateBom` | `target/bom.json` |
| Python | `cyclonedx-py` (`pip install cyclonedx-bom`) | `sbom.json` |
| Go | `cyclonedx-gomod` | `sbom.json` |
| .NET | `dotnet-CycloneDX` | `sbom.json` |
| Rust | `cargo-cyclonedx` | junto a cada `Cargo.toml` |
| Otros | `cdxgen` o `syft` | `sbom.json` |

Guarde el SBOM generado en una carpeta ignorada por git (`build/`, `target/`) para no ensuciar el árbol. Con licencias `NOASSERTION` (por ejemplo, POMs inaccesibles de un repositorio Maven privado) hay que resolverlas a mano con la fuente.

### PDF según el sistema

| Sistema | `.docx`, `lint`, `check`, `sync` | PDF con Word | PDF con LibreOffice | PDF con Docker |
|---|---|---|---|---|
| Windows | sí | sí (Word instalado) | sí | sí (`pdf.engine: docker`) |
| Linux | sí | no | sí (`apt install libreoffice-writer python3-uno`) | sí (`pdf.engine: docker`) |
| macOS | sí | no | sí (`brew install --cask libreoffice`) | sí (`pdf.engine: docker`) |

Sin ningún motor de PDF, `handover build` genera igualmente el `.docx`, termina con éxito e imprime cómo obtener el PDF. `handover check --final` exige el PDF de cada documento (`pdf-missing`) salvo con `pdf.engine: none`. `pdf.engine: docker` exige `pdf.image`: no hay imagen oficial de LibreOffice, así que indica una en la que tu organización confíe y que tenga `soffice` en el PATH (para actualizar índices y números de página, usa una con `python3-uno`, por ejemplo una imagen basada en Debian con `libreoffice` y `python3-uno`). `handover doctor` muestra qué hay disponible.

## Herramientas opcionales

**El kit nunca instala nada.** `handover doctor` solo diagnostica y muestra el comando de instalación; el agente (skill `entrega`) debe pedir permiso al usuario antes de instalar cualquier cosa. Solo Node 22+ y git son obligatorios.

| Herramienta | Para qué | Instalación |
|---|---|---|
| Microsoft Word (Windows) | PDF con índices y campos actualizados; `auto` lo usa primero en Windows | Instalado por el usuario |
| LibreOffice (`soffice`) | PDF; actualiza índices y números de página mediante su Python con UNO (en Linux requiere `python3-uno`; sin él el PDF sale sin números de página en el índice y se avisa) | Windows: `winget install --id TheDocumentFoundation.LibreOffice -e`<br>macOS: `brew install --cask libreoffice`<br>Linux: `sudo apt install libreoffice-writer python3-uno` |
| draw.io desktop | Diagramas `.drawio` (sin él se usa el PNG ya confirmado en git) | Windows: `winget install --id JGraph.Draw -e`<br>macOS: `brew install --cask drawio`<br>Linux: `sudo snap install drawio` |
| Playwright Chromium | `handover recapture` web y diagramas Mermaid | `npx playwright install chromium` |
| `adb` (Android SDK platform-tools) | Capturas de apps Android (`platform: 'android'`) | Instalar platform-tools del Android SDK (o Android Studio); `doctor` muestra la ruta, el origen y los dispositivos |
| Docker | `pdf.engine: docker`, `schema.engine: docker` y MySQL con contenedor | Solo si se pide de forma explícita; `auto` nunca usa Docker |

Rutas personalizadas (si la herramienta no está en el PATH ni en una ubicación conocida):

| Herramienta | Variable de entorno (gana) | `handover.yaml` |
|---|---|---|
| draw.io | `HANDOVER_DRAWIO` | `tools.drawio` |
| LibreOffice | `HANDOVER_SOFFICE` | `tools.soffice` |
| adb | `HANDOVER_ADB` | `app.android.adb` |

Una ruta explícita que no existe se informa como inválida en `handover doctor` y no se reemplaza en silencio por la detección automática. Para `adb` el orden es `app.android.adb` > `HANDOVER_ADB` > `ANDROID_HOME`/`ANDROID_SDK_ROOT` > `PATH`.

## Desarrollo

```bash
pnpm install
pnpm build
pnpm typecheck
pnpm test
```

Especificaciones: `specs/v2/`.
