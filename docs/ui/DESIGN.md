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
