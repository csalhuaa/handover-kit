# Cambios

Formato basado en [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/). El proyecto sigue [versionado semántico](https://semver.org/lang/es/).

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
