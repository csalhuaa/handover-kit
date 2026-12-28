# Cambios

Formato basado en [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/). El proyecto sigue [versionado semántico](https://semver.org/lang/es/).

## [2.19.0] - 2026-12-28

### Añadido

- Entrega para el propio equipo en la interfaz: «¿Para quién es?» al crear el paquete, sin datos del cliente, garantía ni firmas. En el CLI, `handover init --internal`.
- `handover stamp <documento>`: anota en `prueba-lectura.yaml` y `completitud.yaml` la huella de lo revisado, para saber si cambió después.
- `handover skills install --force`, y avisos `completeness-invalid` y `reading-test-invalid`.
- `docs/referencia.md`, con el detalle que antes ocupaba el README.
- Prueba en CI de la instalación limpia del paquete npm, en Windows y Linux.

### Cambiado

- `handover skills install` ya no reemplaza una skill ajena con el mismo nombre ni escribe a través de enlaces: lo avisa. Con `--force` guarda antes una copia fuera de la carpeta de skills. Un agente mal escrito en `--target` es un error.
- macOS deja de probarse en CI.

### Corregido

- Los avisos de prueba de lectura y de auditoría desactualizadas comparaban fechas de archivo, que cambian al clonar; además, `completeness-stale` nunca veía los cambios del texto.
- Un registro de auditoría con YAML inválido o con huecos escritos de otra forma se ignoraba en silencio.
- `handover --help` no mostraba `skills install` ni `diagrams --check`.
- La guía visual creaba su propia carpeta `captures/` aunque el paquete tuviera manual de usuario.
- La compilación fallaba si estaba abierta la copia `.ANTERIOR`, y no avisaba si no podía apartar la salida vieja.

## [2.18.1] - 2026-12-27

### Añadido

- Instalador universal de skills `handover skills install` (soporta `--target agents|claude|codex|antigravity|all|<ruta>` y `--local`).

### Cambiado

- Documentación e interfaz actualizadas para el repositorio público `csalhuaa/handover-kit` y la instalación desde npm.

## [2.18.0] - 2026-12-27

### Añadido

- Capturas de computadora a doble resolución (`2×`) por defecto, configurable con `app.viewport.scale` (1–4). Los PNG guardan su densidad (`pHYs`) para mantener el mismo tamaño impreso en Word/PDF.
- Respaldo automático a Chrome o Edge instalado en el sistema cuando falta el Chromium de Playwright.
- Modo interno (`delivery.internal: true`): omite datos de cliente, aprobador y firmas, y hace opcional el bloque «Quién» (también con un único rol).
- Avisos en `handover check`: `pdf-stale`, `reading-test-missing`/`reading-test-stale` (para `guia-visual` con `prueba-lectura.yaml`) y auditoría de completitud con agente independiente (`completeness-missing`, `completeness-stale`, `completeness-gap`, `handover guide completeness`).
- Validación temprana de flujos con `handover diagrams --check` (sin abrir navegador), tabla de límites exactos en `handover guide user-flows` y mejor ubicación de números en dibujos.
- Guía visual independiente: `handover new guia-visual` crea `captures/` si no existe manual, `handover recapture` admite recapturar un manual excluido, y los flujos pueden referenciar capturas de documentos hermanos.
- Plugin de Antigravity (`.antigravity-plugin/plugin.json`).

### Cambiado

- El paquete npm pasa a publicarse como `handover-docs` (el comando CLI sigue siendo `handover`).
- Si falla la compilación, las salidas anteriores (`.docx`/`.pdf`) se renombran a `.ANTERIOR.*` para que no se confundan con las nuevas.
- Solo `[por confirmar: …]` entre corchetes cuenta como marcador pendiente; el texto plano «Por confirmar» ya no genera falsos avisos.

## [2.17.0] - 2026-12-25

### Añadido

- Vista de cada manual de usuario (`view` en `handover.yaml`): computadora (por defecto), celular, o computadora y celular solo donde cambia. Se elige en la interfaz, con `init --view` o con el comando nuevo `handover manual <id>`, que además dice qué capturas repetir.
- Capturas web en un teléfono emulado (`device: 'movil'` en la receta o en la captura), con inicio de sesión, `mark`, `clip` y `mask`.
- Varios manuales de usuario en un paquete, uno por aplicación, con su identificador, título, código y carpeta; las referencias `{{ref:...}}`, la trazabilidad, el acta y la guía visual (`[[MANUALES]]`) los conocen.
- Detección de aplicación web y móvil en el repositorio; la interfaz pregunta si las usan las mismas personas antes de proponer un manual por aplicación, sin crear el segundo por su cuenta.
- Guía `handover guide manual-devices`.

### Cambiado

- Los recorridos hechos con capturas de celular usan marcos angostos, hasta cuatro por fila.

### Corregido

- El botón «Crear el paquete» ya no sobresale en pantallas angostas.

## [2.16.0] - 2026-12-25

### Añadido

- Flujos visuales (`diagramas/<nombre>.flujo.yaml`): «quién hace qué» por carriles (2 a 5 roles, 3 a 8 pasos, preguntas con dos respuestas) y «por qué pantallas paso» (3 a 6 capturas reales numeradas). Validación con mensajes en español e inglés, caché y detección de imagen desactualizada como los demás diagramas, incluidas las capturas usadas.
- `mark` en las recetas de captura: registra dónde pulsar junto a la captura, sin dibujar sobre ella.
- `[[FLUJO archivo]]` (`[[FLOW ...]]`): los mismos pasos en una tabla, con el apartado real de cada `seccion`.
- Documento opcional «Guía visual» (`guia-visual`, sigla GV): A4 apaisado, casi sin texto, con imágenes sueltas en `dist/imagenes/` descargables desde la interfaz. Skill `guia-visual`.
- Guía `handover guide user-flows`.
- Una figura puede usar la captura de otro documento del paquete (`../manual-usuario/assets/x.png`), sin copiarla: una sola recaptura deja desactualizados todos los documentos que la muestran, y lint y la vista de evidencia cuentan su uso entre documentos. `check` avisa con `copy-outdated` de las copias antiguas; una imagen fuera del paquete da el aviso `image-outside-package`.
- Avisos de lint `flow-without-text` y `flow-mark-outdated`; error `flow-invalid`.

### Cambiado

- Las plantillas y skills del manual de usuario y de las guías rápidas explican cuándo dibujar un flujo.

## [2.15.0] - 2026-12-22

### Añadido

- Un solo inicio: la skill `entrega` abre la interfaz antes de crear nada; la persona elige los documentos, crea el paquete, decide lo que sabe y escribe «listo» en el chat. Si ya nombró los documentos, se respetan.
- `handover ui --agent`: deja la interfaz en segundo plano y devuelve la terminal; si ya hay una del mismo paquete, la reutiliza. Se cierra tras 4 horas sin navegador ni peticiones. `handover ui --stop` la detiene. La sesión se anota en una carpeta del usuario, fuera del repositorio (`HANDOVER_STATE_DIR` la cambia).
- `handover init --docs <tipo,tipo>`: crea el paquete con exactamente esos documentos, también sin manual de usuario. No sobrescribe un paquete existente.
- En la pantalla de inicio, «Marcar todos» y «Solo los habituales».

### Cambiado

- Si ya hay una interfaz abierta del paquete, `handover ui` la reutiliza en lugar de abrir otra.
- Con la interfaz abierta por el agente, las pantallas piden volver al chat y escribir «listo»; copiar el encargo queda como segunda opción.

## [2.14.1] - 2026-12-22

### Corregido

- Un documento que imprime un dato de la entrega sin completar (también en su portada) ya no aparece como «Vigente»: la ficha dice «Compilado, faltan N datos de la entrega» con un enlace al formulario, y la barra lateral y las banderitas de la portada lo cuentan. En «Por resolver» el dato sigue contando una sola vez y nunca va al encargo del agente.
- Dentro del documento esos huecos ya no salen en rojo como «Marcador de plantilla sin completar»: son banderitas amarillas «Falta un dato de la entrega: …», una entrada por dato con sus lugares, que abren el formulario en ese campo. Las preguntas que imprimen los bloques del kit llevan a la ficha o a «Decisiones». El texto de plantilla escrito en el propio documento sigue en rojo.
- `check` atribuye `<AAAA-MM-DD>` y `<Cargo>` al campo que cita cada línea, y cuenta los datos de la portada entre los documentos que los citan.

### Cambiado

- «Vigente» ahora es «Al día» en las fichas de documento y en las capturas y diagramas. Tras cambiar solo datos de la entrega, el documento compilado dice «Desactualizado: cambió un dato de la entrega» (desde los compilados con esta versión).

## [2.14.0] - 2026-12-22

### Añadido

- «Decisiones», antes de escribir: destino, entorno temporal, qué se entrega, cuentas y costos, garantía y soporte, y pruebas de aceptación. Se guardan en `delivery.plan` (opcional) y «Todavía no lo sé» es una respuesta. Es el primer paso del camino, «Decidir». Cambiar el destino anota qué documentos escritos revisar.
- Bloques `[[DESTINO]]`, `[[ENTORNO_TEMPORAL]]`, `[[ALCANCE_ENTREGA]]`, `[[CUENTAS]]`, `[[SOPORTE]]`, `[[PLAN_ACEPTACION]]` y `[[ACUERDOS_HALLAZGOS]]` (el acta toma el manejo acordado de las decisiones sobre hallazgos).
- «Revisar el sistema primero»: sin nada escrito, el encargo principal es probar el producto, registrar los hallazgos y detenerse; «Escribir directamente» queda como segunda opción. Todo encargo de escritura termina con una revisión cruzada.
- En `findings.yaml`, `affects` (documentos que deben citar el hallazgo; `check` avisa si no lo hacen) y `workaround` (una sola solución temporal, que los documentos citan).
- Un pendiente «N hallazgos graves sin decidir», que se deciden uno tras otro o se aceptan varios a la vez con un motivo común.
- Guías `workflow` y `plan`.
- «Fecha prevista» (opcional) al decidir que un hallazgo se corrige; `[[ACUERDOS_HALLAZGOS]]` la imprime, o «Por acordar» si se marcó así. `check` avisa una vez de lo que el acta todavía preguntaría (`agreement-pending`). Los hallazgos medios y bajos también se pueden decidir.
- «Seguir sin decidir» en la portada (se puede deshacer). Las preguntas escritas en los documentos que una decisión ya responde pasan al encargo del agente.

### Cambiado

- Un dato opcional ausente ya no imprime «No aplica» por sí solo: hay que declararlo (queda en `delivery.notApplicable`); si no, sale como pregunta y `check` lo avisa (error al finalizar). Los manifiestos donde se marcó «No aplica» con 2.13.0 deben marcarlo de nuevo.
- Los marcadores que vienen de `handover.yaml` ya no cuentan como pendientes de cada documento; `check` los resume en una línea y sigue fallando con `--final`.
- El propósito de las dependencias solo se pide si un documento lo imprime, y en la interfaz es un solo pendiente.
- Un paquete nuevo compila con cualquier combinación de documentos: las plantillas solo citan otro documento si está en el paquete.
- En «Por resolver», lo tuyo empieza por los bloqueantes, los graves sin decidir y los datos de la entrega.
- Un documento de texto fijo y bloques cuenta como escrito cuando se llenan sus huecos.
- Las plantillas de acta, despliegue, pruebas, manual de usuario y guías rápidas usan los bloques nuevos. Un documento creado con la plantilla anterior y sin redactar puede pasar a contarse como escrito.
- En el teléfono, el aviso al agente pliega la segunda opción en «Más opciones».

## [2.13.0] - 2026-12-22

### Añadido

- Los hallazgos abiertos bloqueantes y altos se deciden en la interfaz («¿Qué hacemos con esto?»): que lo corrija el agente, lo corrijo yo, entregar así como limitación conocida o no es un problema. El encargo lleva aparte los que aprobaste corregir en el código.
- «Datos de la entrega»: un solo formulario para los marcadores de `handover.yaml`, que se guarda por partes y conserva los comentarios.
- Aviso de actividad en la portada y la barra lateral, deducido de los cambios en los archivos del paquete.
- Aviso al pie con las respuestas, comentarios y correcciones aprobadas que el agente todavía no ha aplicado, con un texto para copiar a la conversación abierta. Nada se envía solo.
- «No aplica» en los datos opcionales de la entrega: se quita la clave de `handover.yaml`, deja de contar como falta y los documentos no dejan rótulos sueltos; sin fecha de firma, el acta deja la línea en blanco para el cliente.
- La pestaña del navegador muestra cuántas cosas dependen de ti.
- «Dejar fuera de la entrega» y «Volver a incluir» en Entrega y en la vista del documento, y los comandos `handover exclude <tipo>` e `include <tipo>` (`included: false` en `documents`). Un documento fuera conserva sus archivos, no se revisa ni se compila y no renumera a los demás; si otro lo cita, `check` lo dice.

### Cambiado

- La portada y el camino distinguen decisiones, datos y preguntas.
- Con documentos sin escribir y sin decisiones pendientes, el titular habla de escribir, igual que el paso abierto; los errores que impiden entregar se ven también cuando el titular es «Te toca a ti».
- Crear el paquete desde la interfaz no se toma por actividad del agente.
- `[[PARTES]]` incluye la fila de firma del cliente aunque no haya representante nombrado.
- Las skills y las guías indican que todo lo que necesite a la persona va en el paquete, y que el código del producto solo se cambia por hallazgos aprobados.

## [2.12.1] - 2026-12-22

### Corregido

- El paquete nuevo anota la rama real del repositorio, no siempre `main`.
- Con el commit entregado sin fijar, el aviso dice cuándo y cómo fijarlo en vez de «no existe en el repositorio».

## [2.12.0] - 2026-12-22

### Añadido

- **Licencias por proveedor.** En `notes/dependencies.yaml`, `licenses` admite patrones (`com.acme.*`, `@acme/*`). Un patrón solo completa las licencias que no se pudieron leer; una clave exacta manda sobre él.
- «Datos y licencias» agrupa esas dependencias en un pendiente por proveedor, donde se registra la licencia y dónde se comprobó.
- **Pantalla Herramientas:** estado de Word o LibreOffice, Chromium, draw.io, adb, Docker, git y Node, si esta entrega los necesita y cómo instalar lo que falta.
- El encargo para el agente funciona sin instalar el kit: indica el comando `node …/dist/cli.js` y dónde leer las skills.
- **Manual de despliegue para apps móviles sin servidor:** cuentas y titulares, clave de firma, configuración, compilación, publicación, instalación, prueba de humo, reversión, datos en servicios externos y seguridad. Se elige solo y se puede forzar con `handover new manual-despliegue --variant servidor|movil`, que solo cambia un manual sin escribir.
- `handover guide findings`: formato de `findings.yaml`.
- `handover check` avisa si un documento usa `[[HALLAZGOS]]` y no existe `findings.yaml`.

### Cambiado

- El aviso `deps-noassertion` resume por proveedor y dice qué hacer.
- El encargo empieza por `handover doctor`, tiene un paso propio para las licencias y explica que es uno solo.
- «Necesitan atención» ya no lista las licencias sin leer de dependencias de desarrollo, igual que `handover check`.
- `handover check` resume en una línea cada documento sin escribir y dice cuántos quedan; `--json` y `--final` no cambian.
- Los avisos agrupados nombran todos sus archivos y, si solo quedaría uno oculto, se muestran todos. `build` dice de qué documento es cada lista.
- Guías y skills: una sola regla para lo que nadie ejecutó, para el tamaño de los diagramas (5 o 6 nodos, nunca más de 8) y para buscar licencias (primero el POM, sin credenciales). El encargo distingue las comprobaciones de las preguntas.

### Corregido

- Los SBOM en SPDX y CycloneDX no incluían las licencias registradas a mano.
- La plantilla ya no afirma que la restauración de respaldos está probada.
- `handover context` ejecutado dentro de la carpeta del paquete ya no busca `docs/handover/docs/handover`.
- `check --layout` ya no marca el commit completo que inserta el propio kit.

## [2.11.0] - 2026-12-22

### Añadido

- **Preguntas que se entienden solas.** Lo que solo sabe una persona se escribe como pregunta completa, `[por confirmar: ¿Cuánto dura la garantía?]`; lo que falta comprobar, `[por verificar: qué falta]`. Un `[por confirmar]` sin explicación ya no llega a la persona: es trabajo del agente (`handover guide markers`).
- La interfaz muestra la pregunta tal cual, agrupa la misma pregunta repetida en varios documentos y ofrece las respuestas rápidas «No aplica» y «Lo define el cliente».
- `handover review resolve` no cierra una respuesta mientras la misma pregunta siga escrita en algún documento.
- **Documentos Word rediseñados** (sin plantilla propia): portada nueva, producto y título en el encabezado, código, versión y «Página X de Y» en el pie, casillas de verificación reales.
- `handover build --all` deja como está lo que no cambió; `--force` lo compila todo.
- `{{source.commitShort}}` para citar el commit en el texto.
- Avisos nuevos: enlaces a anclas que no existen (`broken-anchor`) y hallazgos abiertos sin acuerdo en el acta (`finding-without-agreement`).

### Cambiado

- El ancho de las columnas se reparte para que la tabla ocupe menos y no parta palabras; las columnas sin ningún dato no se imprimen.
- El manual técnico y las pruebas de aceptación ya no empiezan cada capítulo en una página nueva (`chapterPageBreak: true` lo recupera).
- Las plantillas ya no mencionan al cliente archivos ni comandos internos del kit.
- Los errores de `handover.yaml` salen en el idioma del paquete.
- Los comandos arrancan unas tres veces más rápido, y Word tarda menos de la mitad en generar cada PDF.

### Corregido

- **Los casos de prueba escritos como apartados no se leían** y daban errores falsos de trazabilidad.
- Página en blanco cuando una tabla terminaba justo antes de un capítulo, y última línea del índice sola en una página.
- Cambiar `findings.yaml` o los datos extraídos ya no marca como desactualizados documentos que no los usan; registrar la aceptación o cambiar un apartado citado desde otro documento, sí.
- Si falla la conversión a PDF, no queda el PDF anterior como si fuera el nuevo.
- Los procedimientos de hasta tres pasos ya no exigen «Antes de empezar» ni «Si algo falla».
- Los marcadores dentro de comentarios HTML no cuentan como pendientes.

### Seguridad

- `zod` 4.6.6 (GHSA-mrhx-c7xc-m3w5).

## [2.10.0] - 2026-12-22

### Añadido

- **Banderitas:** cada cosa por resolver asoma por el borde de su página, en la portada y en el lector, con un color según quién la resuelve. Se recorren con N y Mayús+N y se despegan al responder.
- La siguiente pregunta se contesta en la misma pantalla de Entrega.
- La barra lateral muestra cuántas cosas faltan en cada documento y de quién dependen.

### Corregido

- **El tema claro u oscuro elegido a mano no cambiaba los colores**: el compilador reescribía `light-dark()` y solo mandaba el tema del sistema.
- **Los avisos `[por confirmar]` llevaban todos al primero del documento.** Ahora cada uno va al suyo, muestra su frase y abre el campo para responder.
- El texto saltaba al cargar las imágenes y dejaba el destino fuera de la vista.

## [2.9.0] - 2026-12-22

### Añadido

- **`handover ui` arranca sin paquete.** Antes terminaba con un error; ahora muestra una pantalla que lo crea con los datos del repositorio. También se agregan documentos desde la interfaz.
- **Vista del PDF compilado** y descarga del Word y del PDF de cada documento.
- **Visor de capturas y diagramas** con zoom, pantalla completa, dónde aparece cada imagen, la fuente del diagrama y un campo para pedir cambios.
- **Encargo para el agente:** texto listo para copiar con lo que falta escribir, corregir y aplicar.
- **Buscador (Ctrl+K)**, tema claro u oscuro y paneles que se redimensionan y se pliegan.
- API: `GET` y `POST /api/setup`, descargas en `/api/asset`, acción `new` y uso de cada imagen en `/api/evidence`.

### Cambiado

- **Interfaz rediseñada por completo.** El sello, el lomo y la columna fija de anotaciones desaparecen: los documentos ocupan el centro y los comentarios se escriben junto al texto.
- Los documentos que siguen con la plantilla se muestran como «Sin escribir», sin contar sus huecos como preguntas para la persona.
- Abrir un documento ya no repite la revisión completa del paquete: en el paquete de prueba más grande pasó de unos 1,9 s a menos de 0,1 s.

### Corregido

- La palabra «todo» se resaltaba como si fuera una marca `TODO`.

## [2.8.0] - 2026-12-21

### Añadido

- **Interfaz local `handover ui`.** Servidor solo en `127.0.0.1`, con acceso por token y escritura atómica que conserva los comentarios del YAML. Pantallas:
  - **Mesa de entrega:** sello de la entrega con el commit en el borde, un folio por documento con su vigencia y acciones del kit con salida en vivo.
  - **Bandeja:** pendientes del agente con su fragmento; las respuestas se guardan en `review.yaml`.
  - **Hallazgos y pruebas:** los hallazgos se editan desde la pantalla; cada suite muestra su procedencia y sus primeras fallas.
  - **Evidencia visual:** capturas y diagramas, con las desactualizadas, las huérfanas y las que no tienen receta primero.
  - **Datos y licencias:** se puede escribir el propósito o la descripción que falta y se guarda en `notes/*.yaml`.
  - **Lector de documentos:** el documento resuelto, con su índice y los avisos del lint.
  - **Aceptación y acta:** el cliente registra la ejecución de los casos PA, abre observaciones y las convierte en hallazgos, y ve lo que falta para firmar.
- **`review.yaml`**, con `handover review list` y `handover review resolve`. Regla `review-open`: aviso, y error con `--final`.
- **`acceptance.yaml`**, con los bloques `[[REGISTRO_ACEPTACION]]`, `[[OBSERVACIONES_ACEPTACION]]` y `[[RESUMEN_ACEPTACION]]`. Sin registro, imprimen el formulario en papel.
  - Reglas `acceptance-unknown-case` y `acceptance-pending`.
  - Regla `acceptance-critical-failed`, solo con `--final`.
- **Hechos del repositorio** (`handover extract facts`, `data/facts.json`): variables, servicios, migraciones, scripts y cambios, cada uno con `archivo:línea`. Lo dudoso queda marcado y nunca se guardan valores secretos.
  - Bloques `[[VARIABLES]]`, `[[SERVICIOS]]` (con `archivo=`), `[[MIGRACIONES]]`, `[[SCRIPTS]]` y `[[CAMBIOS]]` (con `max=`).
  - Opción de manifiesto `facts.compose`.
  - `delivery.previousCommit`, que admite `root`.
- **`handover context`:** escribe `data/context.md`, el resumen inicial del proyecto para el agente.
- **`handover check`:**
  - `--layout` revisa la maquetación en el `.docx` y en el PDF;
  - `--brief` y `--json` dan resultados compactos;
  - reglas `facts-missing`, `facts-uncertain` y `data-commit-mismatch`.
- **`handover guide [tema]`:** guías con el detalle de los casos poco frecuentes.
- **`handover diagrams [tipo]`:** regenera solo los diagramas de un documento.
- **Lint `diagram-too-dense`:** avisa con más de 8 nodos o más de 6 entidades.
- **Acta:** la plantilla usa `{{client.taxId}}` y `{{client.address}}`.

### Cambiado

- **Skills más cortas:** la de entrega pasa a 8 KB y las de documento a 6 KB o menos, sin perder reglas. La de entrega indica un agente por documento y revisar solo las páginas que señala `check --layout`.
- **Directorio del paquete:** `handover` busca el `handover.yaml` más cercano, así que también funciona desde dentro de `docs/handover`.
- **Marcadores `[por confirmar]`:** el lint da un aviso por documento con el total y las primeras ubicaciones. `check --final` sigue dando un error por cada uno.
- **Tablas altas:** las tablas de filas altas ya no se mantienen unidas a la fuerza.
- **Capítulos:** el salto de página va en el propio título del capítulo.
- **Guía de pruebas:** llama directamente a vitest o jest, porque pnpm 11 no les pasa los argumentos.
- **Gradle:** la generación del SBOM usa `--no-daemon`.

### Corregido

- **Procesos externos:** Word, LibreOffice, draw.io, pdftotext, contenedores efímeros, el daemon de Gradle y el servidor adb se cierran siempre, también ante un timeout o Ctrl+C. Antes quedaban instancias de `WINWORD.EXE` huérfanas.
- **Rutas en celdas:** las rutas del repositorio en tablas se parten por `/` en vez de a mitad de palabra.
- **`.drawio` inválidos:** se rechazan indicando línea y columna, y una imagen en blanco se detecta sin sobrescribir la anterior.
- **Variables con interpolación anidada:** se guardan completas.
- **Variables requeridas con `:?`:** salen como requeridas.
- **Referencias a otros documentos:** citar una sección de otro documento ya no se marca como referencia rota.

## [2.7.0]

Soporte de Kotlin/Android: SBOM portable con el script de inicio de Gradle, licencias manuales, Room y capturas por adb.
