# handover ui: arquitectura y contrato

`handover ui [--dir docs/handover] [--port 0] [--no-open]` levanta un servidor local y abre el navegador.
El diseño visual está en `DESIGN.md`.

Sin paquete, el servidor arranca igual en **modo inicio**: solo responden `/api/setup` y `/api/events`; el resto de la API devuelve 409. Al crear el paquete, la misma sesión pasa al modo normal.

## Piezas

| Pieza | Dónde | Tecnología |
|---|---|---|
| Servidor | `src/ui/server.ts`, `src/ui/api/*.ts` | `node:http`, sin dependencias nuevas de producción. Reutiliza los módulos del kit (check, status, lint, findings, results, layout) en proceso, no llama al CLI |
| Interfaz | `ui/` (fuente), compilada a `dist/ui/` | Preact + Vite (solo dependencias de desarrollo). El PDF se dibuja con `pdfjs-dist`, que se carga solo al mostrar uno. Fuentes empaquetadas con `@fontsource` (sin CDN) |
| Protocolo humano-agente | `docs/handover/review.yaml` | YAML versionado en git, lo leen el agente y la interfaz |

## Seguridad (obligatoria, con pruebas)

- Escucha solo en `127.0.0.1`. Puerto aleatorio por defecto.
- **Token de sesión:** se genera uno al arrancar y se imprime en la URL (`/?t=<token>`). La primera carga lo cambia por una cookie `HttpOnly; SameSite=Strict`, y toda llamada a `/api` sin esa cookie responde 401.
- **Cabeceras:** se valida `Host` (`127.0.0.1:<puerto>` o `localhost:<puerto>`) contra el *DNS rebinding*, y `Origin` en todo POST/PUT. CSP `default-src 'self'`, sin scripts externos.
- **Rutas:** toda lectura de archivos se resuelve dentro del repositorio. Se rechazan `..`, rutas absolutas ajenas y enlaces que salgan. Nunca se sirven `.env*` reales, `*.pem`, `*.key` ni `id_*`.
- **Secretos:** nunca se muestra el valor de una variable de entorno, solo si está definida. Las salidas de los comandos pasan por la redacción del kit.
- **Escrituras:** solo en `handover.yaml` (la interfaz, únicamente los campos permitidos de `delivery`), `findings.yaml`, `notes/*.yaml` y `review.yaml`. Usan la API de documentos de `yaml`, que conserva los comentarios, y escriben en un archivo temporal que luego se renombra. La concurrencia es optimista: cada GET devuelve un `etag` (sha256 del archivo) y la escritura exige `If-Match`; si no coincide, responde 409 con el contenido actual.
- **Acciones:** lista permitida (`sync`, `build <tipo>`, `check`, `lint`, `diagrams`, `extract facts` y `new <tipo>`), ejecutadas con `runTracked`/`spawn` y argumentos en arreglo, nunca por la shell. Una sola acción a la vez por paquete.

## API

Todas las respuestas son JSON. Los tipos están en `src/ui/contract.ts`, compartido por el servidor y la interfaz.

| Método y ruta | Devuelve o hace |
|---|---|
| `GET /api/setup` | Si hay paquete, datos del repositorio, valores sugeridos, catálogo de documentos y cómo ejecutar el kit (`kit`) |
| `GET /api/tools` | Herramientas externas (las comprobaciones de `handover doctor`), si esta entrega las necesita y cómo instalarlas; `?refresh=1` vuelve a comprobar. Nunca instala |
| `POST /api/setup` | Crea el paquete con nombre, versión, cliente, siglas y documentos (409 si ya existe) |
| `GET /api/documents/:tipo` | Documento resuelto en HTML, índice, avisos, vigencia y enlaces al Word y al PDF. La vigencia sale de la revisión en caché |
| `GET /api/asset?path=&download=1` | Imagen, PDF o Word del paquete. El Word siempre se descarga |
| `GET /api/state` | Sello, producto, commit entregado y `HEAD`, `sameCodeTree`, folios (orden del acta, código, título, versión, estado, último build, vigencia, pendientes), conteos de cada sección y `checkedAt` |
| `GET /api/inbox` | Pendientes agrupados por responsable: `human`, `agent` o `kit` (ver abajo). Cada uno con `id` estable, `document`, `file`, `line`, `excerpt`, `title`, `detail` y `action` si lo resuelve el kit |
| `GET /api/file?path=&line=&context=3` | Fragmento del archivo con su número de línea (dentro del repositorio, con las restricciones de arriba) |
| `POST /api/review` | Agrega un elemento a `review.yaml`: respuesta, comentario o pedido de cambio |
| `PATCH /api/review/:id` | Cambia el estado de un elemento (`open`, `resolved`, `dismissed`) |
| `GET /api/findings` · `PATCH /api/findings/:id` | Hallazgos y su edición (valida `fix.commit` como hoy lo hace el kit). Al dejar de estar `open`, se descartan las decisiones abiertas sobre él |
| `GET /api/plan` · `PATCH /api/plan` (`If-Match`) | Decisiones de la entrega (`delivery.plan`), una parte por petición; rechaza valores que parezcan credenciales. Un cambio de destino deja notas de revisión en `review.yaml`. |
| `GET /api/delivery` · `PATCH /api/delivery` | Datos de la entrega: lista cerrada de campos bajo `delivery` (cliente, aprobador, proveedor, fechas, producto y siglas). `If-Match` con el etag de `handover.yaml`; reescribe solo cada valor y conserva comentarios. Vacío devuelve el marcador de la plantilla |
| `PATCH /api/delivery` con `notApplicable` | Quita la clave de un dato opcional cortando sus líneas; las variables ausentes se redactan sin rótulos sueltos y la fecha de firma queda como línea en blanco |
| `GET /api/documents` · `PATCH /api/documents/:tipo` | Documentos dentro y fuera de la entrega (`included`), con quién los cita; el cambio exige `If-Match` con el sha256 de handover.yaml y edita solo esa entrada |
| `GET /api/activity` | Archivos del paquete cambiados en los últimos 10 minutos que no escribió la interfaz (por fecha de modificación). Es una inferencia, no una conexión con el agente |
| `GET /api/results` | Resultados de pruebas con procedencia (`runner`, `commit`, `dirty`) |
| `GET /api/evidence` | Capturas y diagramas con vigencia, recetas faltantes y huérfanas, dónde se usa cada uno (`usedIn`) y la fuente de los diagramas |
| `GET /api/data/:kind?q=&page=` | `dependencies`, `schema`, `api` o `facts`, paginado |
| `POST /api/actions` `{name, args}` | Lanza una acción permitida y devuelve `{runId}` |
| `GET /api/actions/:runId/stream` | SSE con la salida en vivo y el código de salida |
| `GET /api/events` | SSE: avisa cuando cambian archivos del paquete o del repositorio, con un retardo de 300 ms para agrupar cambios. La interfaz vuelve a pedir lo afectado |

### Quién resuelve cada pendiente

- **`human`:** marcadores `[por confirmar]`, `TBD` y `TODO`, campos de ejemplo del manifiesto (los que cubre el formulario son un solo pendiente, «Datos de la entrega»), hallazgos bloqueantes por decidir, dependencias sin licencia (`NOASSERTION`) o sin propósito, tablas y endpoints sin describir, y hechos inciertos (`facts-uncertain`).
- **`agent`:** avisos de lint sobre el contenido (procedimientos incompletos, imágenes sin receta, referencias rotas), pedidos de cambio y comentarios abiertos en `review.yaml`.
- **`kit`:** avisos de `check` que tienen un comando `fix` (documento o PDF desactualizado, diagramas viejos, datos de otro commit). Se ofrecen como botón.

Los marcadores repetidos con el mismo texto en la misma tabla se agrupan en un pendiente («5 en este folio»).

## review.yaml

```yaml
items:
  - id: R-0001
    kind: answer            # answer | comment | edit-request
    status: open            # open | resolved | dismissed
    target: { document: pruebas-aceptacion, file: documents/pruebas-aceptacion/manual.md, line: 53, sha256: <del fragmento> }
    prompt: Falta el nombre del probador de flujos públicos
    reply: Ana Pérez, analista de QA
    createdAt: 2026-12-21T10:40:00-05:00
    resolvedAt: null
    resolution: null        # lo llena el agente: qué cambió (archivo, commit)
```

- **Decisiones sobre hallazgos:** un elemento con `target.finding: H-001`, `file: findings.yaml`, `line: null` y `decision: agent` (la persona aprobó que el agente lo corrija en el código) o `decision: person` (lo corrige ella). `prompt` es el título y `reply`, el comentario. Una decisión nueva descarta la anterior. «Entregar así» y «No es un problema» no crean elemento: cambian `status` y `note` en `findings.yaml`. Solo las decisiones `agent` de hallazgos abiertos cuentan en `review-open`. Los `review.yaml` anteriores siguen siendo válidos.
- **Aviso de desactualización:** si el `sha256` del fragmento ya no coincide con el archivo, la interfaz lo marca como «el texto cambió desde la anotación».
- **Lectura por el agente:** el agente lo consulta con `handover review list --open`, aplica los cambios y los cierra con `handover review resolve R-0001 --note "…"`. Las skills lo indican antes de editar.
- **Revisión de la entrega:** `check` avisa de las respuestas abiertas sin aplicar (`review-open`).

## Construcción

- `pnpm build` compila la interfaz (`vite build --outDir dist/ui`) y el CLI (`tsup`).
- `handover ui` sirve `dist/ui` y responde con `index.html` a las rutas de la interfaz.
- Las pruebas del servidor (vitest) cubren la seguridad, el contrato y la concurrencia. Las de la interfaz usan Playwright contra un paquete de ejemplo.
