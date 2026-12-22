# handover ui: dirección de diseño

## Tema, público y tarea

- **Tema:** un expediente de entrega de software, foliado y anclado a un commit. Cada documento, prueba y dato vale solo si corresponde al commit entregado.
- **Público:** quien prepara la entrega (desarrollador, líder técnico, consultor) y, en el modo aceptación, el cliente que la recibe.
- **Tarea principal:** responder en segundos «¿puedo entregar?» y, si no, «¿qué falta y a quién le toca resolverlo?».

El vocabulario sale de ese mundo: expediente, folio, sello, acta, conformidad, observación, visto bueno, anotación al margen. La interfaz usa esas palabras porque el usuario ya las usa con su cliente.

## Concepto: el expediente foliado

Tres zonas, como un expediente abierto sobre la mesa:

```
┌───────────────┬──────────────────────────────────────┬───────────────────┐
│  SELLO        │  HOJA                                 │  MARGEN           │
│  (commit,     │  Veredicto en una frase               │  Anotación del    │
│   estado)     │                                       │  elemento elegido │
│               │  Lo que falta, por responsable:       │  ─ archivo:línea  │
│  Folios       │   · te toca a ti                      │  ─ fragmento      │
│  1 MU-001  ●  │   · le toca al agente                 │  ─ respuesta o    │
│  2 MT-001  ◐  │   · lo resuelve el kit (botón)        │    acción         │
│  3 DD-001  ●  │                                       │                   │
│  …            │  Folios del acta (filas, no tarjetas) │                   │
│  Bandeja  23  │                                       │                   │
└───────────────┴──────────────────────────────────────┴───────────────────┘
   lomo 264px         columna de lectura ≤ 760px            margen 300px
```

- **Lomo (izquierda):** el sello y los folios en el orden del acta. La numeración está justificada: es el orden real de los documentos en el acta.
- **Hoja (centro):** alineada a la izquierda, columna de lectura de menos de 80 caracteres. Filas con un margen de estado a la izquierda, no tarjetas.
- **Margen (derecha):** las anotaciones al margen de un expediente. Al elegir una fila, su detalle aparece en el margen, a la altura de la fila: el origen `archivo:línea`, el fragmento de código o de texto y la respuesta o acción. Reemplaza a los cajones y modales.

## Lo memorable: el sello

Un sello circular de tinta violeta, como los sellos notariales. El borde lleva el commit entregado, la fecha y el producto; el centro, el estado.

- **Listo para entregar:** tinta violeta, impresión limpia.
- **Con observaciones:** violeta, con el número de observaciones.
- **Bloqueado:** lacre rojo.
- **El commit actual no es el entregado:** el sello se ve con una segunda impresión desplazada y girada, como un sello mal estampado. El desalineamiento comunica la deriva sin texto extra, y el detalle está en el margen.

Es el único elemento atrevido. Todo lo demás es sobrio.

## Paleta

| Nombre | Hex | Uso |
|---|---|---|
| Papel | `#F1F2EE` | Fondo. Blanco frío de papel bond, no crema |
| Hoja | `#FBFBF9` | Superficie de la hoja central |
| Tinta | `#1C2433` | Texto. Azul-negro de tinta ferrogálica |
| Grafito | `#5D6675` | Texto secundario y líneas |
| Sello violeta | `#4A3AA8` | Acento, sello, foco, acciones principales |
| Lacre | `#9E1B32` | Bloqueos y errores |
| Visto bueno | `#23704F` | Vigente, verificado |
| Ocre | `#8F6410` | Desactualizado, avisos |

## Tipografía

- **Schibsted Grotesk:** toda la interfaz. Una grotesca de redacción, sólida y con carácter, legible en tamaños chicos. Se usan cifras tabulares en códigos y conteos.
- **IBM Plex Mono:** solo para lo que de verdad es código: hashes, rutas, `archivo:línea`, comandos.
- **Escala (base 15px, razón 1.25):** 12 / 15 / 18.75 / 23.4 / 29.3. Interlineado de 1.5 en el texto y de 1.2 en los títulos.
- **Sin etiquetas en mayúsculas ni sobretítulos.** Las únicas mayúsculas espaciadas están en el borde del sello, porque así son los sellos.

## Principios

1. **El estado se lee antes que el texto:** el sello, el margen de estado de cada fila y el color de los folios.
2. **Cada pendiente tiene un responsable:** tú, el agente o el kit. Lo que puede resolver el kit lleva su botón.
3. **Todo dato muestra su origen** (`archivo:línea`, commit). Nada aparece sin procedencia.
4. **Un solo momento de movimiento:** el sello se estampa al cargar. El resto del movimiento solo responde a acciones del usuario. Se respeta `prefers-reduced-motion`.
5. **Mínimos de calidad:** foco visible (anillo violeta), contraste AA, uso desde 360px (en móvil el lomo se vuelve una barra superior y el margen pasa bajo la fila) y teclado completo.

## Revisión contra lo genérico

- **Crema, serif y terracota:** descartados. Papel frío, grotesca y violeta notarial.
- **Diario con filetes finos y columnas densas:** descartado. Tres zonas con anotaciones al margen y una columna de lectura holgada.
- **Kit de tarjetas SaaS:** descartado. Filas con margen de estado; el radio de 6px solo en los controles.
- **Sobretítulos, puntos medios y flechas en botones:** fuera. Los botones dicen la acción («Recompilar el documento»).
- **Monoespaciada para etiquetas:** solo en datos que son código.

## Pantallas de la v1 (segunda parte)

Las cuatro reutilizan el lomo, la hoja y el margen. Ninguna introduce un componente nuevo si una fila con margen de estado sirve.

### Hallazgos y pruebas

- **Hoja, primera sección «Hallazgos»:** un registro, una fila por hallazgo, ordenado por gravedad y luego por estado (los abiertos primero).
  - **Margen de estado por gravedad:** lacre sólido = bloqueante, lacre a medio tono = alta, ocre = media, grafito = baja.
  - **Contenido de la fila:** identificador (`H-003`), título y estado en texto llano. Si hay corrección, va el commit y si está incluido en la entrega: «Corregido en `4f2a1c9`, incluido en la entrega» en verde visto bueno, o «Corregido en `4f2a1c9`, no está en la entrega» en lacre.
- **Margen:** descripción, nota y verificación (fecha y método) del hallazgo. Debajo, un editor corto con estado, commit de la corrección y nota, y el botón «Guardar cambios». Si el archivo cambió mientras lo editabas, se avisa sin perder lo escrito.
- **Hoja, segunda sección «Pruebas»:** una fila por suite.
  - **Recuento:** «1128 de 1128 pasaron», con una barra fina proporcional dentro de la fila (verde visto bueno, lacre para las fallidas). Es el único gráfico de la pantalla.
  - **Procedencia como sello pequeño en línea:** «Ejecutada por el kit» en violeta, «Importada a mano» con borde grafito. Ocre si es de otro commit que la entrega o si el árbol estaba sucio.
  - **Margen:** el comando, el commit y las primeras fallas, con su mensaje en monoespaciada.

### Evidencia visual

- **Hoja de contactos** de fotografía: miniaturas en una cuadrícula agrupada por documento, sin tarjetas. Cada imagen con su nombre de archivo debajo y una marca en la esquina (vigente, desactualizada, falta).
- **Filtro por defecto «Requieren atención»:** desactualizadas, sin receta, huérfanas. Si no hay ninguna, un estado vacío que lo dice y ofrece ver todas.
- **Margen:** la vista grande, el origen (receta o archivo del diagrama) y la acción.
  - Diagramas: «Regenerar diagramas», como acción del kit.
  - Capturas: el comando `handover recapture --only <nombre>` para copiar. Necesita las credenciales de prueba del entorno, así que no se ejecuta desde la interfaz.

### Datos y licencias

- **Tres secciones en la misma hoja** (Dependencias, Esquema, API), con un índice corto arriba. No son pestañas que oculten contenido.
- **Filtro inicial «Necesitan atención»:** sin licencia, sin propósito, tablas o endpoints sin describir. Hay buscador de texto.
- **Tabla densa:** filas de 36px, monoespaciada solo en nombres de paquetes, versiones y rutas. El margen de estado marca las filas que necesitan atención.
- **Margen:** el detalle de la fila y su campo editable (propósito, descripción o resumen), que escribe en `notes/*.yaml` con «Guardar». Las licencias `NOASSERTION` explican cómo registrarlas en `licenses`.

### Expediente (lector de un documento)

- Se entra desde un folio del lomo.
- **Hoja:** el documento resuelto, con variables, bloques y referencias ya expandidos, en una columna de unos 70 caracteres. Texto del documento en Schibsted Grotesk a 16px con interlineado de 1.6; las tablas se ven como en Word, con su pie.
- **Margen:** el índice del documento (enlaces a los anclajes) y debajo los avisos del lint con su línea. Al elegir un aviso, la hoja se desplaza al pasaje.
- **Encabezado de la hoja:** código, versión, estado, vigencia del build y «Abrir el PDF» si existe.
- **Comentarios anclados:** al elegir texto de la hoja aparece un botón «Comentar» junto al final de la selección (o la tecla C). Va en posición absoluta, así que la hoja no se mueve. El formulario se abre en el margen, no en un modal: la cita (hasta 500 caracteres; si es más larga no se guarda y se pide elegir menos), un cuadro de texto y «Guardar comentario» o «Cancelar». El pasaje de cada comentario abierto lleva un subrayado violeta de sello; si el texto ya no se encuentra, el bloque lleva una marca violeta en el margen izquierdo. Bajo el índice, la lista «Comentarios» muestra la cita, la nota y el estado; los resueltos van plegados en «Resueltos (N)» con la nota del agente, y los desactualizados dicen «El texto cambió desde el comentario». Al elegir un comentario, la hoja va a su pasaje y lo deja marcado con el foco. No añade colores ni tipografías: usa el violeta, el ocre y el visto bueno de siempre.

### Aceptación y acta

Es la pantalla del cliente. La usa quien ejecuta las pruebas de aceptación, a veces junto al proveedor, a veces solo. El vocabulario es el del documento impreso: Conforme, No conforme, No aplica.

- **Hoja, «Registro de ejecución»:** los casos agrupados por la sección del documento (5.1, 5.2…), en el orden del documento, porque el orden importa: un caso depende de los anteriores.
  - **Fila:** identificador, objetivo y la marca «Crítico» en texto, nunca solo color. A la derecha, tres botones segmentados (Conforme, No conforme, No aplica) que guardan con un clic.
  - **Margen de estado:** verde visto bueno = conforme, lacre = no conforme, grafito = no aplica, sin margen = pendiente.
  - **Encima de la hoja:** el recuento en una línea, «22 de 35 ejecutados, 20 de 22 críticos conformes», con la barra fina que ya usan las pruebas.
  - **Filtro inicial «Pendientes».** Al terminar, un estado vacío que lo dice y lleva al acta.
- **Margen del caso:** pasos y resultado esperado del documento, y debajo lo que llena el cliente: resultado real, probador, fecha (hoy por defecto) y evidencia.
  - «No conforme» abre el formulario de observación con descripción y criticidad; la observación queda ligada al caso (OBS-001).
  - Una observación se puede «Registrar como hallazgo», que la copia a `findings.yaml` para que el proveedor la corrija.
- **Sección «Trazabilidad»,** entre el registro y el acta: una fila por característica `CP-xx` con margen de estado (verde visto bueno = cubierta, lacre = fallida, ocre = parcial, grafito = sin casos), sus casos como botones que abren el caso en el registro, el apartado del manual enlazado al expediente (`[por confirmar]` en ocre si falta el ancla) y los hallazgos vinculados.
  - Debajo, las inconsistencias detectadas entre las secciones 4 y 5, una por línea con su arreglo.
- **Sección «Acta»,** debajo del registro en la misma hoja: la lista de lo que falta para firmar, tomada de `check --final`, una condición por línea con su arreglo («Completar el domicilio del cliente en handover.yaml»).
  - El criterio de aceptación se enuncia en una frase: se cumple o no, y por qué.
  - Cuando la lista queda vacía, el sello de la mesa pasa a su versión «Lista para firmar». Es el único momento celebratorio de la interfaz: una sola impresión del sello, sin confeti.
