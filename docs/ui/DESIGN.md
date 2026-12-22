# handover ui: dirección de diseño

## Tema, público y tarea

- **Tema:** los documentos de una entrega de software. Lo importante en pantalla es el documento, no la interfaz.
- **Público:** quien prepara la entrega (desarrollador, líder técnico, consultor) y, en Aceptación, el cliente.
- **Tarea principal:** saber qué sigue y hacerlo ahí mismo: responder, leer y comentar, compilar, registrar la aceptación.

## Concepto: la mesa de revisión

Un escritorio gris con páginas blancas encima. Sobre las páginas solo hay dos colores con significado:

- **Azul de bolígrafo:** lo que hace la persona (responder, comentar, la acción principal, lo elegido).
- **Amarillo de resaltador:** lo señalado en el texto (pasajes comentados y preguntas `[por confirmar: ¿…?]`; las marcas sin pregunta van en rojo, porque las corrige el agente).

Verde, rojo y ámbar quedan para el estado (vigente, error, atención) y siempre van con texto o con una forma distinta.

La versión 2.8 usaba un sello, un lomo y tres columnas fijas («expediente foliado»). Se descartó: el adorno ocupaba el lugar del documento y las columnas no se adaptaban a la ventana. No recuperar esos elementos.

## La pieza propia: las banderitas

Como las etiquetas adhesivas de «firme aquí», cada cosa por resolver asoma por el borde de su página, en el punto exacto del documento.

- **Amarilla (?)**: la responde la persona. **Roja (!)**: la corrige el agente. **Azul**: es una nota de la persona.
- En Entrega asoman por la portada: se ve cuánto falta, dónde y de quién depende. En el lector están a la altura del pasaje y se recorren con N y Mayús+N.
- Al responder, la banderita se despega. Es el único movimiento con carácter de la interfaz.
- El color nunca va solo: lleva signo, nombre accesible y leyenda. No usar banderitas como adorno.

## Reglas de disposición

- Barra lateral (se pliega y se redimensiona), contenido y, **solo si hay algo que mostrar**, un panel derecho redimensionable. Los anchos se recuerdan en el navegador.
- Cada zona se desplaza por su cuenta. La página nunca se desborda en horizontal.
- Hasta 1180 px el detalle se abre bajo la fila en lugar de en un panel. Hasta 760 px la barra lateral es un cajón.
- Un comentario o una respuesta corta se escribe en un globo junto al texto, no en una columna.
- En los detalles, primero el campo o la acción y después el contexto.
- Contenido alineado a la izquierda. El texto de lectura no pasa de unos 80 caracteres por línea.

## Pantallas

| Pantalla | Pregunta que contesta |
|---|---|
| Inicio (sin paquete) | ¿Qué se va a crear y dónde? |
| Entrega | ¿Qué sigue? Camino de siete pasos (empieza en «Decidir») y los documentos con su portada real |
| Por resolver | ¿Qué depende de mí, del agente o del kit? |
| Documento | Texto para comentar y responder; PDF para ver lo que recibirá el cliente |
| Hallazgos y pruebas | ¿Qué falla y qué lo demuestra? |
| Datos de la entrega | ¿Quién es el cliente, quién aprueba, quién entrega y cuándo? Un formulario que se guarda por partes |
| Datos y licencias | ¿Qué fila falta describir? |
| Capturas y diagramas | ¿Está vigente, dónde aparece y cómo se genera? |
| Aceptación | ¿Qué probó el cliente y qué falta para firmar? |
| Herramientas | ¿Qué falta instalar en este equipo y para qué? |

Un documento que sigue con el texto de la plantilla no genera errores ni preguntas para la persona: se muestra como «Sin escribir» y la acción es copiar el encargo para el agente.

## Lo que decide la persona

Todo lo que necesita a la persona está en la interfaz. Un hallazgo grave abierto pregunta «¿Qué hacemos con esto?» con cuatro salidas excluyentes (que lo corrija el agente, lo corrijo yo, entregar así, no es un problema). Se cuentan aparte decisiones, datos y preguntas, y la cuenta va en el título de la pestaña. La actividad del agente se infiere de los archivos y se dice así («parece estar trabajando»), sin fingir una conexión.

Dejar un documento fuera de la entrega es un solo concepto (no hay «pausar» ni «borrar»): sus archivos se conservan y queda en el grupo plegado «Fuera de la entrega», con «Volver a incluir». Una plantilla sale al momento y se puede deshacer; un documento escrito, o uno del que dependen otras cosas, pide confirmar y dice qué deja de funcionar.

Nada se envía solo al agente. Mientras haya respuestas, comentarios o correcciones aprobadas sin aplicar, una franja al pie (no tapa ni toma el foco) lo dice y ofrece copiar el aviso para la conversación abierta o el encargo completo.

El titular y el paso abierto coinciden: con documentos sin escribir y sin decisiones pendientes se habla de escribir. Un dato opcional sin contestar dice «Sin responder» y admite «No aplica».

## Color

Definidos en `ui/src/estilos.css` con `light-dark()`; el tema sigue al sistema o se fija desde la barra lateral.

| Nombre | Claro | Oscuro | Uso |
|---|---|---|---|
| `--mesa` | `#E6E9ED` | `#14171B` | Fondo |
| `--hoja` | `#FFFFFF` | `#1D2126` | Páginas y superficies |
| `--tinta` | `#171B21` | `#E8EBEF` | Texto |
| `--gris` | `#555E6B` | `#A3ACB8` | Texto secundario |
| `--azul` | `#1F3FC4` | `#9DB2FF` | Lo que hace la persona, foco |
| `--marcador` | `#FFE98A` | `#6A5710` | Lo señalado en el texto |
| `--verde`, `--rojo`, `--ambar` | `#176B45`, `#B3261E`, `#825300` | `#6CCB9B`, `#FF9C93`, `#F0BE62` | Estado |

## Tipografía

Instrument Sans variable para todo; IBM Plex Mono solo para código, rutas y commits. Ambas empaquetadas, sin CDN.

## Movimiento

- Solo para responder a una acción, con `transform` u `opacity` y menos de 200 ms.
- Nada que se abra con el teclado se anima.
- `prefers-reduced-motion` quita las transiciones.

## Redacción

- Segunda persona, verbos concretos y la misma palabra en el botón y en su resultado.
- Los errores dicen qué pasó, qué no se guardó y cómo seguir.
- Sin rótulos en mayúsculas, sin puntos medios para unir datos y sin flechas decorativas.
